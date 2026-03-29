/**
 * STAT比例和发药间隔分析模块
 * 用于计算STAT vs routine比例、每班次平均发药间隔和方差
 */

import type { DispensingRecord, ShiftStats, ShiftType, AbnormalShift } from './types.js';
import { classifyShift, getDateString } from './shiftAggregator.js';

/**
 * 计算STAT比例（返回0-1比例）
 */
export function calcStatRatio(records: DispensingRecord[]): number {
  if (records.length === 0) {
    return 0;
  }
  const statCount = records.filter(r => r.orderType === 'STAT').length;
  return statCount / records.length;
}

/**
 * 获取发药间隔数组（返回相邻记录秒数差数组）
 * 按时间排序后计算相邻记录的时间差
 */
export function getIntervals(records: DispensingRecord[]): number[] {
  if (records.length < 2) {
    return [];
  }

  // Sort by dispensing time
  const sorted = [...records].sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );

  const intervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const diffMs = sorted[i].dispensingTime.getTime() - sorted[i - 1].dispensingTime.getTime();
    intervals.push(diffMs / 1000); // Convert to seconds
  }

  return intervals;
}

/**
 * 计算发药间隔统计量
 */
export function calcIntervalStats(intervals: number[]): { mean: number; std: number; median: number; p95: number } {
  if (intervals.length === 0) {
    return { mean: 0, std: 0, median: 0, p95: 0 };
  }

  // Calculate mean
  const sum = intervals.reduce((a, b) => a + b, 0);
  const mean = sum / intervals.length;

  // Calculate standard deviation
  const variance = intervals.reduce((acc, val) => acc + Math.pow(val - mean, 2), 0) / intervals.length;
  const std = Math.sqrt(variance);

  // Calculate median (sort a copy)
  const sorted = [...intervals].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;

  // Calculate P95 (95th percentile)
  const p95Index = Math.floor(intervals.length * 0.95);
  const p95 = sorted[p95Index] || sorted[sorted.length - 1];

  return { mean, std, median, p95 };
}

/**
 * 计算单个班次的统计数据
 */
function calcSingleShiftStats(records: DispensingRecord[], shift: ShiftType): ShiftStats {
  const intervals = getIntervals(records);
  const intervalStats = calcIntervalStats(intervals);
  const statRatio = calcStatRatio(records);

  return {
    shift,
    totalCount: records.length,
    statRatio,
    avgInterval: intervalStats.mean,
    intervalStdDev: intervalStats.std,
  };
}

/**
 * 按班次分别计算统计数据（day/afternoon/night各班次的statRatio和intervalStats）
 */
export function calcShiftStats(records: DispensingRecord[]): ShiftStats[] {
  const result: ShiftStats[] = [];

  for (const shift of ['day', 'afternoon', 'night'] as ShiftType[]) {
    const shiftRecords = records.filter(r => classifyShift(r.dispensingTime) === shift);
    result.push(calcSingleShiftStats(shiftRecords, shift));
  }

  return result;
}

/**
 * 按科室+班次+日期组合计算统计数据
 * 返回 Map：key 为 "科室__日期__班次"
 */
export function calcDeptShiftDateStats(
  records: DispensingRecord[]
): Map<string, { deptShiftDate: string; department: string; date: string; shift: ShiftType; stats: ShiftStats }> {
  const result = new Map<string, { deptShiftDate: string; department: string; date: string; shift: ShiftType; stats: ShiftStats }>();

  // Group by department first
  const deptMap = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const dept = record.department;
    if (!deptMap.has(dept)) {
      deptMap.set(dept, []);
    }
    deptMap.get(dept)!.push(record);
  }

  // For each department, group by date and shift
  for (const [dept, deptRecords] of deptMap) {
    const dateMap = new Map<string, DispensingRecord[]>();
    for (const record of deptRecords) {
      const dateStr = getDateString(record.dispensingTime);
      if (!dateMap.has(dateStr)) {
        dateMap.set(dateStr, []);
      }
      dateMap.get(dateStr)!.push(record);
    }

    for (const [dateStr, dateRecords] of dateMap) {
      for (const shift of ['day', 'afternoon', 'night'] as ShiftType[]) {
        const shiftRecords = dateRecords.filter(r => classifyShift(r.dispensingTime) === shift);
        if (shiftRecords.length > 0) {
          const key = `${dept}__${dateStr}__${shift}`;
          result.set(key, {
            deptShiftDate: key,
            department: dept,
            date: dateStr,
            shift,
            stats: calcSingleShiftStats(shiftRecords, shift),
          });
        }
      }
    }
  }

  return result;
}

/**
 * 检测异常STAT比例班次
 * 异常定义：某班次STAT比例超过全局平均的2倍，或超过0.5（50%）
 */
export function detectAbnormalStatRatio(
  deptShiftDateStats: Map<string, { stats: ShiftStats }>,
  sensitivity: number = 2.0
): AbnormalShift[] {
  const abnormalShifts: AbnormalShift[] = [];

  // Calculate global average STAT ratio across all shifts
  let totalStatCount = 0;
  let totalCount = 0;

  for (const entry of deptShiftDateStats.values()) {
    totalStatCount += entry.stats.statRatio * entry.stats.totalCount;
    totalCount += entry.stats.totalCount;
  }

  if (totalCount === 0) {
    return [];
  }

  const globalAvgStatRatio = totalStatCount / totalCount;
  const threshold = Math.min(globalAvgStatRatio * sensitivity, 0.5); // Cap at 50%

  // Find abnormal shifts
  for (const [key, entry] of deptShiftDateStats) {
    if (entry.stats.statRatio > threshold && entry.stats.totalCount > 0) {
      const parts = key.split('__');
      abnormalShifts.push({
        department: entry.stats.shift, // Will be overwritten below
        date: '',
        shift: entry.stats.shift,
        statRatio: entry.stats.statRatio,
        avgInterval: entry.stats.avgInterval,
      });

      // Re-parse the key correctly
      const [dept, date, shift] = key.split('__');
      abnormalShifts[abnormalShifts.length - 1].department = dept;
      abnormalShifts[abnormalShifts.length - 1].date = date;
      abnormalShifts[abnormalShifts.length - 1].shift = shift as ShiftType;
    }
  }

  return abnormalShifts;
}

/**
 * 检测发药间隔异常班次
 * 异常定义：某班次平均发药间隔超过全局平均的2倍
 */
export function detectAbnormalInterval(
  deptShiftDateStats: Map<string, { stats: ShiftStats }>,
  sensitivity: number = 2.0
): AbnormalShift[] {
  const abnormalShifts: AbnormalShift[] = [];

  // Calculate global average interval
  let totalIntervalSum = 0;
  let totalCount = 0;

  for (const entry of deptShiftDateStats.values()) {
    totalIntervalSum += entry.stats.avgInterval * entry.stats.totalCount;
    totalCount += entry.stats.totalCount;
  }

  if (totalCount === 0) {
    return [];
  }

  const globalAvgInterval = totalIntervalSum / totalCount;
  const threshold = globalAvgInterval * sensitivity;

  // Find abnormal shifts
  for (const [key, entry] of deptShiftDateStats) {
    if (entry.stats.avgInterval > threshold && entry.stats.totalCount > 0) {
      const [dept, date, shift] = key.split('__');
      abnormalShifts.push({
        department: dept,
        date,
        shift: shift as ShiftType,
        statRatio: entry.stats.statRatio,
        avgInterval: entry.stats.avgInterval,
      });
    }
  }

  return abnormalShifts;
}

/**
 * 综合检测所有异常班次
 */
export function detectAllAbnormalShifts(
  records: DispensingRecord[],
  sensitivity: number = 2.0
): AbnormalShift[] {
  const deptShiftDateStats = calcDeptShiftDateStats(records);

  const abnormalStatShifts = detectAbnormalStatRatio(deptShiftDateStats, sensitivity);
  const abnormalIntervalShifts = detectAbnormalInterval(deptShiftDateStats, sensitivity);

  // Combine and deduplicate
  const allAbnormal = new Map<string, AbnormalShift>();

  for (const shift of abnormalStatShifts) {
    const key = `${shift.department}__${shift.date}__${shift.shift}`;
    allAbnormal.set(key, shift);
  }

  for (const shift of abnormalIntervalShifts) {
    const key = `${shift.department}__${shift.date}__${shift.shift}`;
    if (allAbnormal.has(key)) {
      // Merge: keep the one with higher anomaly
      const existing = allAbnormal.get(key)!;
      const existingAnomaly = existing.statRatio * existing.avgInterval;
      const newAnomaly = shift.statRatio * shift.avgInterval;
      if (newAnomaly > existingAnomaly) {
        allAbnormal.set(key, shift);
      }
    } else {
      allAbnormal.set(key, shift);
    }
  }

  return Array.from(allAbnormal.values());
}