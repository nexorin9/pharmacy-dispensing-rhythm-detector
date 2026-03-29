import type { ChangePoint, ChangePointType, DispensingRecord } from './types.js';

/**
 * 计算数组的方差
 */
function variance(data: number[]): number {
  if (data.length <= 1) return 0;
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const squaredDiffs = data.map(x => (x - mean) ** 2);
  return squaredDiffs.reduce((a, b) => a + b, 0) / data.length;
}

/**
 * 计算片段的cost function (基于方差的log-likelihood)
 * cost(s, e) = (e-s) * log(var(data[s:e])) * penalty_factor
 */
function segmentCost(data: number[], start: number, end: number, penaltyFactor: number = 1): number {
  const segment = data.slice(start, end);
  if (segment.length <= 1) return 0;
  const v = variance(segment);
  if (v === 0) return 0;
  return (end - start) * Math.log(v) * penaltyFactor;
}

/**
 * PELT 变点检测核心算法
 * @param data - 输入的时间序列数据
 * @param penalty - 惩罚因子，默认 1.5
 * @returns 变点位置索引数组
 */
export function peltChangePoint(data: number[], penalty: number = 1.5): number[] {
  const n = data.length;
  if (n < 3) return [];

  // 预处理：计算累积和与累积平方和，用于O(1)方差的计算
  const prefixSum: number[] = new Array(n + 1).fill(0);
  const prefixSqSum: number[] = new Array(n + 1).fill(0);
  for (let i = 0; i < n; i++) {
    prefixSum[i + 1] = prefixSum[i] + data[i];
    prefixSqSum[i + 1] = prefixSqSum[i] + data[i] * data[i];
  }

  // 快速计算区间方差
  const segmentVariance = (start: number, end: number): number => {
    const len = end - start;
    if (len <= 1) return 0;
    const sum = prefixSum[end] - prefixSum[start];
    const sqSum = prefixSqSum[end] - prefixSqSum[start];
    const mean = sum / len;
    return (sqSum - 2 * mean * sum + len * mean * mean) / len;
  };

  // 计算片段cost
  const cost = (s: number, e: number): number => {
    const v = segmentVariance(s, e);
    if (v === 0) return 0;
    return (e - s) * Math.log(v) * penalty;
  };

  // PELT 动态规划
  // F[t] = min_{s < t} (F[s] + cost(s, t))
  const F: number[] = new Array(n + 1).fill(0);
  F[0] = -penalty; // 初始值

  // R: 候选分割点集合（索引）
  const R: number[] = [0];
  // CP: 变点位置
  const cps: number[] = [];

  // 记录每个位置的最优前驱
  const predecessor: number[] = new Array(n + 1).fill(-1);

  for (let t = 1; t <= n; t++) {
    let minCost = Infinity;
    let bestS = 0;

    // 在R中找到最优分割点
    for (const s of R) {
      const c = F[s] + cost(s, t);
      if (c < minCost) {
        minCost = c;
        bestS = s;
      }
    }

    F[t] = minCost;

    // 更新R：移除不会在未来成为最优的点
    const newR: number[] = [t];
    for (const s of R) {
      if (s < t) {
        // 检查s是否可能成为未来某个点的最优分割
        // 如果F[s] + cost(s, t) > F[t]，则s不应该保留
        // 但更准确的做法是：如果s不能击败当前的bestS，则移除
        const c = F[s] + cost(s, t);
        if (c <= minCost + penalty * 0.1) { // 保留有竞争力的点
          newR.push(s);
        }
      }
    }
    R.length = 0;
    R.push(...newR.sort((a, b) => a - b));

    // 记录变点（如果当前分割点与前驱差距大于1，则有变点）
    if (bestS > 0 && t - bestS > 1) {
      predecessor[t] = bestS;
    }
  }

  // 回溯找到所有变点
  let current = n;
  while (predecessor[current] > 0) {
    cps.unshift(predecessor[current]);
    current = predecessor[current];
  }

  return cps;
}

/**
 * Binary Segmentation 加速的 PELT
 * 先用 PELT 找到粗略变点，再用二分搜索细化
 */
export function peltWithBinarySegmentation(data: number[], penalty: number = 1.5): number[] {
  const n = data.length;
  if (n < 10) return peltChangePoint(data, penalty);

  // 第一遍：PELT找到初步变点
  let cps = peltChangePoint(data, penalty);

  if (cps.length === 0) return [];

  // 迭代细化每个分段
  const refineSegment = (start: number, end: number): number[] => {
    if (end - start < 10) return [];
    const segment = data.slice(start, end);
    const subCps = peltChangePoint(segment, penalty);
    return subCps.map(cp => cp + start).filter(cp => cp > start && cp < end);
  };

  const allCps: number[] = [];
  let prevEnd = 0;

  for (const cp of cps) {
    // 细化前一段
    const refined = refineSegment(prevEnd, cp);
    allCps.push(...refined);
    prevEnd = cp;
  }

  // 细化最后一段
  const lastRefined = refineSegment(prevEnd, n);
  allCps.push(...lastRefined);

  // 合并并排序
  allCps.push(...cps);
  return [...new Set(allCps)].sort((a, b) => a - b);
}

/**
 * 滑动窗口方差检测
 * @param data - 输入数据
 * @param windowSize - 窗口大小，默认 5
 * @returns 每个位置的滑动窗口方差
 */
export function slidingWindowVariance(data: number[], windowSize: number = 5): number[] {
  const n = data.length;
  if (n < windowSize) {
    return new Array(n).fill(0);
  }

  const result: number[] = new Array(n);

  // 计算第一个窗口的方差
  result[windowSize - 1] = variance(data.slice(0, windowSize));

  // 滑动计算后续窗口方差（使用Welford算法增量计算）
  for (let i = windowSize; i < n; i++) {
    // 使用简化的增量方法
    const start = i - windowSize + 1;
    result[i] = variance(data.slice(start, i + 1));
  }

  // 前面的位置方差设为0
  for (let i = 0; i < windowSize - 1; i++) {
    result[i] = 0;
  }

  return result;
}

/**
 * 基于滑动窗口方差检测变点（简化版本）
 * @param data - 输入数据
 * @param windowSize - 窗口大小
 * @param threshold - 方差变化阈值
 * @returns 变点位置数组
 */
export function varianceChangePoint(
  data: number[],
  windowSize: number = 5,
  threshold: number = 2.0
): number[] {
  const variances = slidingWindowVariance(data, windowSize);
  const n = variances.length;

  if (n < windowSize * 2) return [];

  // 计算方差的均值和标准差
  const validVariances = variances.filter(v => v > 0);
  if (validVariances.length === 0) return [];

  const meanVar = validVariances.reduce((a, b) => a + b, 0) / validVariances.length;
  const stdVar = Math.sqrt(validVariances.map(v => (v - meanVar) ** 2).reduce((a, b) => a + b, 0) / validVariances.length);

  const cps: number[] = [];

  for (let i = windowSize; i < n - windowSize; i++) {
    // 检查当前位置是否是变点（方差发生显著变化）
    const localBefore = variances.slice(i - windowSize, i);
    const localAfter = variances.slice(i, i + windowSize);

    const meanBefore = localBefore.reduce((a, b) => a + b, 0) / windowSize;
    const meanAfter = localAfter.reduce((a, b) => a + b, 0) / windowSize;

    // 如果方差变化超过阈值
    if (meanBefore > 0 && Math.abs(meanAfter - meanBefore) / meanBefore > threshold) {
      // 检查是否与已有变点太近
      const tooClose = cps.some(cp => Math.abs(cp - i) < windowSize);
      if (!tooClose) {
        cps.push(i);
      }
    }
  }

  return cps;
}

/**
 * 将变点索引（小时桶索引）映射为完整的变点信息
 * @param records - 发药记录（按时间排序）
 * @param changePointIndices - 变点索引数组（小时桶索引）
 * @param intervalMinutes - 时间间隔（分钟），默认60
 * @returns 完整的变点信息数组
 */
export function getChangePointTimestamps(
  records: DispensingRecord[],
  changePointIndices: number[],
  intervalMinutes: number = 60
): ChangePoint[] {
  if (records.length === 0 || changePointIndices.length === 0) return [];

  // 获取记录的时间范围
  const sortedRecords = [...records].sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );
  const startTime = sortedRecords[0].dispensingTime.getTime();
  const intervalMs = intervalMinutes * 60 * 1000;

  return changePointIndices.map((bucketIndex) => {
    // 将桶索引转换为实际时间戳
    const timestamp = new Date(startTime + bucketIndex * intervalMs);

    // 找到最接近该时间的记录（用于分类）
    const nearestRecord = findNearestRecord(sortedRecords, timestamp);
    const nearestIndex = sortedRecords.indexOf(nearestRecord);

    const type = classifyPhaseTransition(nearestIndex, records);

    let description = '';
    switch (type) {
      case 'sudden_spike':
        description = `突发高峰：发药量从${getAvgCountBefore(records, nearestIndex)}突增至${getAvgCountAfter(records, nearestIndex)}`;
        break;
      case 'gradual_drift':
        description = '渐变漂移：发药节奏逐渐变化';
        break;
      case 'recovery':
        description = '恢复常态：发药节奏恢复到正常水平';
        break;
    }

    return {
      index: bucketIndex,
      timestamp,
      type,
      description
    };
  });
}

/**
 * 找到最接近目标时间的记录
 */
function findNearestRecord(records: DispensingRecord[], target: Date): DispensingRecord {
  let nearest = records[0];
  let minDiff = Math.abs(records[0].dispensingTime.getTime() - target.getTime());

  for (const record of records) {
    const diff = Math.abs(record.dispensingTime.getTime() - target.getTime());
    if (diff < minDiff) {
      minDiff = diff;
      nearest = record;
    }
  }

  return nearest;
}

/**
 * 获取变点前的平均发药量
 */
function getAvgCountBefore(records: DispensingRecord[], index: number, window: number = 5): string {
  const start = Math.max(0, index - window);
  const end = index;
  if (end - start === 0) return 'N/A';

  // 按小时聚合
  const hourlyMap = new Map<number, number>();
  for (let i = start; i < end; i++) {
    const hour = records[i].dispensingTime.getHours();
    hourlyMap.set(hour, (hourlyMap.get(hour) || 0) + 1);
  }
  const avg = Array.from(hourlyMap.values()).reduce((a, b) => a + b, 0) / hourlyMap.size;
  return avg.toFixed(1);
}

/**
 * 获取变点后的平均发药量
 */
function getAvgCountAfter(records: DispensingRecord[], index: number, window: number = 5): string {
  const start = index;
  const end = Math.min(records.length, index + window);
  if (end - start === 0) return 'N/A';

  // 按小时聚合
  const hourlyMap = new Map<number, number>();
  for (let i = start; i < end; i++) {
    const hour = records[i].dispensingTime.getHours();
    hourlyMap.set(hour, (hourlyMap.get(hour) || 0) + 1);
  }
  const avg = Array.from(hourlyMap.values()).reduce((a, b) => a + b, 0) / hourlyMap.size;
  return avg.toFixed(1);
}

/**
 * 分类相变类型
 * @param changePointIndex - 变点索引
 * @param records - 完整的发药记录
 * @returns 相变类型
 */
export function classifyPhaseTransition(
  changePointIndex: number,
  records: DispensingRecord[]
): ChangePointType {
  const windowSize = 5;
  const startBefore = Math.max(0, changePointIndex - windowSize);
  const endBefore = changePointIndex;
  const startAfter = changePointIndex;
  const endAfter = Math.min(records.length, changePointIndex + windowSize);

  // 计算前后的平均发药间隔
  const intervalsBefore = getIntervalsInRange(records, startBefore, endBefore);
  const intervalsAfter = getIntervalsInRange(records, startAfter, endAfter);

  if (intervalsBefore.length === 0 || intervalsAfter.length === 0) {
    return 'gradual_drift';
  }

  const avgIntervalBefore = intervalsBefore.reduce((a, b) => a + b, 0) / intervalsBefore.length;
  const avgIntervalAfter = intervalsAfter.reduce((a, b) => a + b, 0) / intervalsAfter.length;

  // 如果间隔突然变小（发药变快），可能是突发高峰
  if (avgIntervalAfter < avgIntervalBefore * 0.5) {
    return 'sudden_spike';
  }

  // 如果间隔突然变大（发药变慢），可能是恢复或异常
  if (avgIntervalAfter > avgIntervalBefore * 1.5) {
    // 检查是从高峰恢复还是持续变慢
    if (changePointIndex > 0) {
      const prevStart = Math.max(0, changePointIndex - windowSize * 2);
      const prevEnd = startBefore;
      const prevIntervals = getIntervalsInRange(records, prevStart, prevEnd);
      if (prevIntervals.length > 0) {
        const prevAvg = prevIntervals.reduce((a, b) => a + b, 0) / prevIntervals.length;
        // 如果之前也慢，现在更慢，则是持续异常；否则是恢复
        if (avgIntervalAfter > prevAvg * 1.3) {
          return 'gradual_drift';
        }
      }
    }
    return 'recovery';
  }

  return 'gradual_drift';
}

/**
 * 获取指定范围内的发药间隔（秒）
 */
function getIntervalsInRange(
  records: DispensingRecord[],
  start: number,
  end: number
): number[] {
  if (end - start < 2) return [];

  const intervals: number[] = [];
  // 按时间排序
  const sortedRange = records.slice(start, end).sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );

  for (let i = 1; i < sortedRange.length; i++) {
    const diff = (sortedRange[i].dispensingTime.getTime() - sortedRange[i - 1].dispensingTime.getTime()) / 1000;
    intervals.push(diff);
  }

  return intervals;
}

/**
 * 对记录按时间排序并提取发药量时间序列
 * @param records - 发药记录
 * @returns 每小时发药量数组
 */
export function extractVolumeTimeSeries(
  records: DispensingRecord[],
  intervalMinutes: number = 60
): number[] {
  if (records.length === 0) return [];

  const sortedRecords = [...records].sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );

  const startTime = sortedRecords[0].dispensingTime.getTime();
  const endTime = sortedRecords[sortedRecords.length - 1].dispensingTime.getTime();
  const intervalMs = intervalMinutes * 60 * 1000;

  const buckets: Map<number, number> = new Map();

  for (const record of sortedRecords) {
    const bucket = Math.floor((record.dispensingTime.getTime() - startTime) / intervalMs);
    buckets.set(bucket, (buckets.get(bucket) || 0) + 1);
  }

  const numBuckets = Math.ceil((endTime - startTime) / intervalMs) + 1;
  const result: number[] = new Array(numBuckets).fill(0);

  for (const [bucket, count] of buckets) {
    if (bucket >= 0 && bucket < numBuckets) {
      result[bucket] = count;
    }
  }

  return result;
}

/**
 * 综合变点检测（使用多种方法）
 * @param records - 发药记录
 * @param sensitivity - 灵敏度（越高越敏感），默认 1.5
 * @returns 变点信息数组
 */
export function detectChangePoints(
  records: DispensingRecord[],
  sensitivity: number = 1.5
): ChangePoint[] {
  if (records.length < 10) return [];

  // 提取时间序列
  const timeSeries = extractVolumeTimeSeries(records, 60);

  if (timeSeries.length < 10) return [];

  // 使用 PELT 检测变点
  const peltCps = peltChangePoint(timeSeries, sensitivity);

  // 使用方差检测作为补充
  const varCps = varianceChangePoint(timeSeries, 5, sensitivity);

  // 合并结果
  const allCps = [...new Set([...peltCps, ...varCps])].sort((a, b) => a - b);

  // 过滤太近的变点
  const filteredCps: number[] = [];
  for (const cp of allCps) {
    if (filteredCps.length === 0 || cp - filteredCps[filteredCps.length - 1] > 3) {
      filteredCps.push(cp);
    }
  }

  return getChangePointTimestamps(records, filteredCps);
}
