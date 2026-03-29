/**
 * 每小时发药量分析模块
 * 用于计算每小时发药量分布，生成热力图数据结构
 */

import type { DispensingRecord, HourlyVolume, HourlyMatrix, NormalizedMatrix } from './types.js';
import { groupByDepartment } from './shiftAggregator.js';

/**
 * 从发药记录中提取每小时发药量
 * 返回24小时数据，每条记录包含小时、计数和科室
 */
export function extractHourlyVolume(records: DispensingRecord[]): HourlyVolume[] {
  const volumeMap = new Map<string, number>();

  for (const record of records) {
    const hour = record.dispensingTime.getHours();
    const key = `${record.department}__${hour}`;
    volumeMap.set(key, (volumeMap.get(key) || 0) + 1);
  }

  const departments = new Set(records.map(r => r.department));
  const result: HourlyVolume[] = [];

  for (const dept of departments) {
    for (let hour = 0; hour < 24; hour++) {
      const key = `${dept}__${hour}`;
      result.push({
        hour,
        count: volumeMap.get(key) || 0,
        department: dept,
      });
    }
  }

  return result;
}

/**
 * 构建科室×小时矩阵
 * 用于ECharts热力图
 */
export function buildHourlyMatrix(records: DispensingRecord[]): HourlyMatrix {
  const departments = Array.from(new Set(records.map(r => r.department))).sort();
  const hours = Array.from({ length: 24 }, (_, i) => i);
  const data: number[][] = [];

  // Initialize data matrix with zeros
  for (const dept of departments) {
    const row: number[] = [];
    for (let h = 0; h < 24; h++) {
      row.push(0);
    }
    data.push(row);
  }

  // Fill in the counts
  for (const record of records) {
    const deptIndex = departments.indexOf(record.department);
    const hour = record.dispensingTime.getHours();
    if (deptIndex >= 0) {
      data[deptIndex][hour]++;
    }
  }

  return { departments, hours, data };
}

/**
 * 归一化矩阵（0-1归一化）
 */
export function normalizeMatrix(matrix: HourlyMatrix): NormalizedMatrix {
  const { departments, hours, data } = matrix;

  // Find min and max values
  let min = Infinity;
  let max = -Infinity;

  for (const row of data) {
    for (const val of row) {
      if (val < min) min = val;
      if (val > max) max = val;
    }
  }

  // Normalize to 0-1 range
  const range = max - min;
  const normalizedData: number[][] = [];

  if (range === 0) {
    // All values are the same, set to 0.5
    for (const row of data) {
      normalizedData.push(row.map(() => 0.5));
    }
  } else {
    for (const row of data) {
      normalizedData.push(row.map(val => (val - min) / range));
    }
  }

  return { departments, hours, data: normalizedData };
}

/**
 * 计算各科室每小时的平均发药量和标准差
 * 返回一个Map，key为"科室__小时"格式
 */
export function calculateHourlyStats(
  records: DispensingRecord[]
): Map<string, { mean: number; stdDev: number }> {
  const deptRecords = groupByDepartment(records);
  const stats = new Map<string, { mean: number; stdDev: number }>();

  for (const [dept, deptRecs] of deptRecords) {
    for (let hour = 0; hour < 24; hour++) {
      // Get counts for this department at this hour across all days
      const hourlyCounts: number[] = [];
      const dailyMap = new Map<string, number>();

      for (const record of deptRecs) {
        const recordHour = record.dispensingTime.getHours();
        if (recordHour === hour) {
          const dateStr = record.dispensingTime.toISOString().split('T')[0];
          dailyMap.set(dateStr, (dailyMap.get(dateStr) || 0) + 1);
        }
      }

      for (const count of dailyMap.values()) {
        hourlyCounts.push(count);
      }

      if (hourlyCounts.length > 0) {
        const mean = hourlyCounts.reduce((a, b) => a + b, 0) / hourlyCounts.length;
        const variance =
          hourlyCounts.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) /
          hourlyCounts.length;
        const stdDev = Math.sqrt(variance);

        stats.set(`${dept}__${hour}`, { mean, stdDev });
      } else {
        stats.set(`${dept}__${hour}`, { mean: 0, stdDev: 0 });
      }
    }
  }

  return stats;
}

/**
 * 识别峰值时段
 * 返回小时内数组，表示高峰时段
 * 使用统计方法：超过平均值+1个标准差的时段为峰值
 */
export function getPeakHours(
  deptRecords: DispensingRecord[],
  threshold: number = 1.0
): number[] {
  if (deptRecords.length === 0) {
    return [];
  }

  // Count records per hour
  const hourCounts = new Array(24).fill(0);
  for (const record of deptRecords) {
    const hour = record.dispensingTime.getHours();
    hourCounts[hour]++;
  }

  // Calculate mean and std dev
  const mean = hourCounts.reduce((a, b) => a + b, 0) / 24;
  const variance = hourCounts.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / 24;
  const stdDev = Math.sqrt(variance);

  // Find peak hours (above mean + threshold * stdDev)
  const peakHours: number[] = [];
  const thresholdValue = mean + threshold * stdDev;

  for (let hour = 0; hour < 24; hour++) {
    if (hourCounts[hour] > thresholdValue) {
      peakHours.push(hour);
    }
  }

  return peakHours;
}

/**
 * 获取某科室的峰值时段（简化版）
 */
export function getPeakHoursSimple(deptRecords: DispensingRecord[]): number[] {
  if (deptRecords.length === 0) {
    return [];
  }

  // Count records per hour
  const hourCounts = new Array(24).fill(0);
  for (const record of deptRecords) {
    const hour = record.dispensingTime.getHours();
    hourCounts[hour]++;
  }

  // Find max count
  const maxCount = Math.max(...hourCounts);
  if (maxCount === 0) {
    return [];
  }

  // Return hours where count is above 50% of max
  const peakHours: number[] = [];
  for (let hour = 0; hour < 24; hour++) {
    if (hourCounts[hour] >= maxCount * 0.5) {
      peakHours.push(hour);
    }
  }

  return peakHours;
}
