/**
 * 科室节奏指纹生成模块
 * 为每个科室生成多维节奏指纹雷达图数据
 */

import type { DispensingRecord, RhythmFingerprint, RhythmMetrics } from './types.js';
import { groupByDepartment, groupByShift, getDateString } from './shiftAggregator.js';
import { getIntervals, calcIntervalStats, calcStatRatio } from './statAnalyzer.js';

/**
 * 计算节奏稳定性指标（基于发药间隔方差）
 * 方差越小越稳定，返回 0-100
 */
export function calculateStability(deptRecords: DispensingRecord[]): number {
  if (deptRecords.length < 2) {
    return 50; // Default to medium stability for insufficient data
  }

  const intervals = getIntervals(deptRecords);
  if (intervals.length === 0) {
    return 50;
  }

  const stats = calcIntervalStats(intervals);
  // Coefficient of variation (CV) = std / mean
  // Lower CV means more stable
  const cv = stats.mean > 0 ? stats.std / stats.mean : 1;

  // Map CV to stability score (0-100)
  // CV of 0 = 100 stability, CV of 1+ = 0 stability
  const stability = Math.max(0, Math.min(100, (1 - cv) * 100));
  return stability;
}

/**
 * 计算工作强度指标（基于日均发药量）
 * 发药量越高强度越大，返回 0-100
 */
export function calculateIntensity(deptRecords: DispensingRecord[]): number {
  if (deptRecords.length === 0) {
    return 0;
  }

  // Get unique dates
  const dates = new Set<string>();
  for (const record of deptRecords) {
    dates.add(getDateString(record.dispensingTime));
  }

  const dayCount = dates.size;
  if (dayCount === 0) {
    return 0;
  }

  // Calculate daily average
  const dailyAvg = deptRecords.length / dayCount;

  // Normalize to 0-100 scale
  // Assuming a typical pharmacy dispenses 50-200 items per day per department as normal range
  // Adjust these thresholds based on expected data
  const minExpected = 10;
  const maxExpected = 200;

  const intensity = ((dailyAvg - minExpected) / (maxExpected - minExpected)) * 100;
  return Math.max(0, Math.min(100, intensity));
}

/**
 * 计算峰值集中度指标（基于峰值时段发药占比）
 * 工作越集中在峰值时段，集中度越高，返回 0-100
 */
export function calculatePeakConc(deptRecords: DispensingRecord[]): number {
  if (deptRecords.length === 0) {
    return 0;
  }

  // Define peak hours (10:00-11:30 and 14:00-16:00)
  const peakHours = new Set([10, 11, 14, 15, 16]);

  let peakCount = 0;
  for (const record of deptRecords) {
    const hour = record.dispensingTime.getHours();
    if (peakHours.has(hour)) {
      peakCount++;
    }
  }

  const peakRatio = peakCount / deptRecords.length;

  // Map peak ratio to concentration score
  // 0% peak = 0 concentration, 100% peak = 100 concentration
  return peakRatio * 100;
}

/**
 * 计算夜班活跃度指标（基于夜班发药占比）
 * 夜班发药越多活跃度越高，返回 0-100
 */
export function calculateNightActivity(deptRecords: DispensingRecord[]): number {
  if (deptRecords.length === 0) {
    return 0;
  }

  let nightCount = 0;
  for (const record of deptRecords) {
    const hour = record.dispensingTime.getHours();
    // Night shift: 00:00-08:00
    if (hour >= 0 && hour < 8) {
      nightCount++;
    }
  }

  const nightRatio = nightCount / deptRecords.length;

  // Map night ratio to activity score
  // Scale: 0% night = 0, 30%+ night = 100 (some pharmacies have high night activity)
  const activity = (nightRatio / 0.3) * 100;
  return Math.max(0, Math.min(100, activity));
}

/**
 * 计算原始指标（未归一化）
 */
export function calculateRawMetrics(deptRecords: DispensingRecord[]): RhythmMetrics {
  return {
    rhythmStability: calculateStability(deptRecords),
    workIntensity: calculateIntensity(deptRecords),
    statRatio: calcStatRatio(deptRecords) * 100, // Convert to 0-100 scale
    peakConcentration: calculatePeakConc(deptRecords),
    nightActivity: calculateNightActivity(deptRecords),
  };
}

/**
 * 归一化指标到 0-100 范围
 * 对于单科室数据，直接返回原始值
 * 对于多科室数据，进行 min-max 归一化
 */
export function normalizeMetrics(
  metrics: RhythmMetrics[],
  isMultiDepartment: boolean = true
): RhythmMetrics[] {
  if (!isMultiDepartment || metrics.length <= 1) {
    return metrics;
  }

  // Find min and max for each metric
  const keys: (keyof RhythmMetrics)[] = ['rhythmStability', 'workIntensity', 'statRatio', 'peakConcentration', 'nightActivity'];

  const mins: Record<string, number> = {};
  const maxs: Record<string, number> = {};

  for (const key of keys) {
    mins[key] = Math.min(...metrics.map(m => m[key]));
    maxs[key] = Math.max(...metrics.map(m => m[key]));
  }

  // Normalize each metric
  return metrics.map(m => {
    const normalized: RhythmMetrics = { ...m };
    for (const key of keys) {
      const range = maxs[key] - mins[key];
      if (range > 0) {
        (normalized as any)[key] = ((m[key] - mins[key]) / range) * 100;
      } else {
        (normalized as any)[key] = 50; // Default to middle if no variation
      }
    }
    return normalized;
  });
}

/**
 * 为单个科室生成节奏指纹
 */
export function generateSingleFingerprint(deptRecords: DispensingRecord[], department: string): RhythmFingerprint {
  const rawMetrics = calculateRawMetrics(deptRecords);

  return {
    department,
    metrics: rawMetrics,
  };
}

/**
 * 为所有科室生成节奏指纹
 */
export function generateFingerprints(deptRecordsMap: Map<string, DispensingRecord[]>): RhythmFingerprint[] {
  const fingerprints: RhythmFingerprint[] = [];

  for (const [department, records] of deptRecordsMap) {
    if (records.length > 0) {
      fingerprints.push(generateSingleFingerprint(records, department));
    }
  }

  // Normalize metrics across all departments for better comparison
  const normalizedMetrics = normalizeMetrics(
    fingerprints.map(f => f.metrics),
    fingerprints.length > 1
  );

  // Update fingerprints with normalized metrics
  for (let i = 0; i < fingerprints.length; i++) {
    fingerprints[i].metrics = normalizedMetrics[i];
  }

  return fingerprints;
}

/**
 * 从记录数组生成指纹（便捷函数）
 */
export function generateFingerprintsFromRecords(records: DispensingRecord[]): RhythmFingerprint[] {
  const deptRecordsMap = groupByDepartment(records);
  return generateFingerprints(deptRecordsMap);
}
