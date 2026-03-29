/**
 * 增强的数据校验模块
 * 处理边界情况、日期范围检查、科室字段校验等
 */

import type { DispensingRecord } from './types.js';

export interface ValidationWarning {
  code: string;
  message: string;
  severity: 'warning' | 'error';
  count?: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationWarning[];
  warnings: ValidationWarning[];
}

/**
 * 已知科室列表（可扩展）
 */
const KNOWN_DEPARTMENTS = [
  '内科药房',
  '外科药房',
  '儿科药房',
  '急诊药房',
  '妇科药房',
  '骨科药房',
  '眼科药房',
  '皮肤科药房',
  '中药房',
  '静脉配置中心',
];

/**
 * 检查日期是否在合理范围内
 */
function isDateInReasonableRange(date: Date): boolean {
  const now = new Date();
  const oneYearAgo = new Date(now.getFullYear() - 1, now.getMonth(), now.getDate());
  const oneYearLater = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());
  return date >= oneYearAgo && date <= oneYearLater;
}

/**
 * 检查是否有未来日期
 */
function hasFutureDates(records: DispensingRecord[]): boolean {
  const now = new Date();
  return records.some(r => r.dispensingTime > now);
}

/**
 * 检查日期跨度是否合理
 */
function getDateRange(records: DispensingRecord[]): { start: Date; end: Date; spanDays: number } | null {
  if (records.length === 0) return null;

  let earliest = records[0].dispensingTime;
  let latest = records[0].dispensingTime;

  for (const record of records) {
    if (record.dispensingTime < earliest) earliest = record.dispensingTime;
    if (record.dispensingTime > latest) latest = record.dispensingTime;
  }

  const spanMs = latest.getTime() - earliest.getTime();
  const spanDays = Math.floor(spanMs / (1000 * 60 * 60 * 24));

  return { start: earliest, end: latest, spanDays };
}

/**
 * 检查单条记录情况
 */
function checkSingleRecord(records: DispensingRecord[]): ValidationWarning | null {
  if (records.length === 1) {
    return {
      code: 'SINGLE_RECORD',
      message: '数据仅包含1条记录，统计结果可能不具有代表性，建议至少50条记录进行分析',
      severity: 'warning',
    };
  }
  return null;
}

/**
 * 检查所有记录是否在同一时间戳
 */
function checkAllSameTimestamp(records: DispensingRecord[]): ValidationWarning | null {
  if (records.length <= 1) return null;

  const timeSet = new Set(records.map(r => r.dispensingTime.getTime()));
  if (timeSet.size === 1) {
    return {
      code: 'ALL_SAME_TIMESTAMP',
      message: '所有记录的时间戳完全相同，无法分析时间序列特征',
      severity: 'error',
    };
  }
  return null;
}

/**
 * 检查空科室记录
 */
function checkEmptyDepartment(records: DispensingRecord[]): ValidationWarning | null {
  const emptyDeptRecords = records.filter(r => !r.department || r.department.trim() === '');
  if (emptyDeptRecords.length > 0) {
    return {
      code: 'EMPTY_DEPARTMENT',
      message: `发现 ${emptyDeptRecords.length} 条记录的科室字段为空，已忽略这些记录`,
      severity: 'warning',
      count: emptyDeptRecords.length,
    };
  }
  return null;
}

/**
 * 检查未知科室
 */
function checkUnknownDepartments(records: DispensingRecord[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];
  const departments = new Set(records.map(r => r.department.trim()));
  const unknownDepts = [...departments].filter(d => !KNOWN_DEPARTMENTS.includes(d));

  if (unknownDepts.length > 0) {
    warnings.push({
      code: 'UNKNOWN_DEPARTMENTS',
      message: `发现未知科室: ${unknownDepts.join(', ')}。如需添加到已知科室列表，请联系开发者`,
      severity: 'warning',
    });
  }
  return warnings;
}

/**
 * 检查日期范围
 */
function checkDateRange(records: DispensingRecord[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  // 检查是否有未来日期
  if (hasFutureDates(records)) {
    warnings.push({
      code: 'FUTURE_DATES',
      message: '数据中存在未来日期，可能为测试数据或时钟错误',
      severity: 'warning',
    });
  }

  // 检查日期跨度
  const range = getDateRange(records);
  if (range) {
    if (range.spanDays === 0) {
      warnings.push({
        code: 'SINGLE_DAY_DATA',
        message: '数据仅包含单日记录，无法分析日间趋势',
        severity: 'warning',
      });
    } else if (range.spanDays > 365) {
      warnings.push({
        code: 'LONG_DATE_SPAN',
        message: `数据时间跨度达到 ${range.spanDays} 天（${Math.floor(range.spanDays / 30)} 个月），可能存在数据质量问题`,
        severity: 'warning',
      });
    } else if (range.spanDays > 30) {
      warnings.push({
        code: 'LONG_DATE_SPAN',
        message: `数据时间跨度为 ${range.spanDays} 天，建议检查是否存在异常数据`,
        severity: 'warning',
      });
    }
  }

  // 检查日期是否在合理范围
  const outOfRange = records.filter(r => !isDateInReasonableRange(r.dispensingTime));
  if (outOfRange.length > 0) {
    warnings.push({
      code: 'DATE_OUT_OF_RANGE',
      message: `发现 ${outOfRange.length} 条记录的日期超出合理范围（近1年内或1年后），已保留这些记录但建议检查`,
      severity: 'warning',
      count: outOfRange.length,
    });
  }

  return warnings;
}

/**
 * 检查STAT/Routine比例分布
 */
function checkOrderTypeDistribution(records: DispensingRecord[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  if (records.length === 0) return warnings;

  const statCount = records.filter(r => r.orderType === 'STAT').length;
  const statRatio = statCount / records.length;

  if (statRatio === 0) {
    warnings.push({
      code: 'NO_STAT_RECORDS',
      message: '数据中无STAT（紧急）医嘱，比例为0%，请确认是否为正常数据',
      severity: 'warning',
    });
  } else if (statRatio > 0.5) {
    warnings.push({
      code: 'HIGH_STAT_RATIO',
      message: `STAT医嘱比例异常偏高（${(statRatio * 100).toFixed(1)}%），通常急诊药房比例较高，请确认数据来源`,
      severity: 'warning',
    });
  }

  return warnings;
}

/**
 * 检查发药数量分布
 */
function checkQuantityDistribution(records: DispensingRecord[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  if (records.length === 0) return warnings;

  const quantities = records.map(r => r.quantity);
  const avgQty = quantities.reduce((a, b) => a + b, 0) / quantities.length;
  const maxQty = Math.max(...quantities);
  const minQty = Math.min(...quantities);

  if (maxQty > avgQty * 10) {
    warnings.push({
      code: 'EXTREME_QUANTITY',
      message: `最大发药数量（${maxQty}）远超平均值（${avgQty.toFixed(1)}），存在异常值`,
      severity: 'warning',
    });
  }

  if (minQty === maxQty && records.length > 10) {
    warnings.push({
      code: 'UNIFORM_QUANTITY',
      message: `所有记录的发药数量都相同（${minQty}），可能存在数据质量问题`,
      severity: 'warning',
    });
  }

  return warnings;
}

/**
 * 检查发药时间间隔
 */
function checkTimeIntervals(records: DispensingRecord[]): ValidationWarning[] {
  const warnings: ValidationWarning[] = [];

  if (records.length < 2) return warnings;

  // 按时间排序
  const sorted = [...records].sort((a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime());

  const intervals: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    intervals.push((sorted[i].dispensingTime.getTime() - sorted[i - 1].dispensingTime.getTime()) / 1000);
  }

  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  const maxInterval = Math.max(...intervals);

  // 如果最大间隔超过平均值的50倍，认为有异常
  if (avgInterval > 0 && maxInterval > avgInterval * 50) {
    warnings.push({
      code: 'LARGE_TIME_GAP',
      message: `检测到发药间隔异常：最大间隔 ${formatInterval(maxInterval)}，平均间隔 ${formatInterval(avgInterval)}，建议检查是否存在数据缺失`,
      severity: 'warning',
    });
  }

  return warnings;
}

/**
 * 格式化时间间隔
 */
function formatInterval(seconds: number): string {
  if (seconds < 60) return `${seconds.toFixed(0)}秒`;
  if (seconds < 3600) return `${(seconds / 60).toFixed(0)}分钟`;
  return `${(seconds / 3600).toFixed(1)}小时`;
}

/**
 * 综合数据验证
 */
export function validateData(records: DispensingRecord[]): ValidationResult {
  const errors: ValidationWarning[] = [];
  const warnings: ValidationWarning[] = [];

  // 空数据检查 - 这是错误
  if (records.length === 0) {
    errors.push({
      code: 'EMPTY_DATA',
      message: '数据为空，无法进行分析。请检查CSV文件是否包含有效数据',
      severity: 'error',
    });
    return { valid: false, errors, warnings };
  }

  // 边界情况检查
  const singleRecordWarning = checkSingleRecord(records);
  if (singleRecordWarning) warnings.push(singleRecordWarning);

  const sameTimestampError = checkAllSameTimestamp(records);
  if (sameTimestampError) {
    if (sameTimestampError.severity === 'error') {
      errors.push(sameTimestampError);
    } else {
      warnings.push(sameTimestampError);
    }
  }

  const emptyDeptWarning = checkEmptyDepartment(records);
  if (emptyDeptWarning) warnings.push(emptyDeptWarning);

  // 日期范围检查
  warnings.push(...checkDateRange(records));

  // 未知科室检查
  warnings.push(...checkUnknownDepartments(records));

  // 医嘱类型分布检查
  warnings.push(...checkOrderTypeDistribution(records));

  // 发药数量分布检查
  warnings.push(...checkQuantityDistribution(records));

  // 时间间隔检查
  warnings.push(...checkTimeIntervals(records));

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * 过滤无效记录
 */
export function filterValidRecords(records: DispensingRecord[]): DispensingRecord[] {
  return records.filter(r => {
    // 过滤空科室
    if (!r.department || r.department.trim() === '') return false;
    // 过滤无效日期
    if (isNaN(r.dispensingTime.getTime())) return false;
    return true;
  });
}

/**
 * 格式化验证结果为友好消息
 */
export function formatValidationMessages(result: ValidationResult): string[] {
  const messages: string[] = [];

  if (result.errors.length > 0) {
    messages.push('【错误】');
    for (const err of result.errors) {
      messages.push(`  ${err.code}: ${err.message}`);
    }
  }

  if (result.warnings.length > 0) {
    messages.push('【警告】');
    for (const warn of result.warnings) {
      messages.push(`  ${warn.code}: ${warn.message}`);
    }
  }

  return messages;
}

/**
 * 检查数据是否足以进行分析
 */
export function isDataSufficient(records: DispensingRecord[]): { sufficient: boolean; message: string } {
  if (records.length === 0) {
    return { sufficient: false, message: '无有效数据' };
  }
  if (records.length < 10) {
    return { sufficient: false, message: `数据量过少（${records.length}条），建议至少10条记录` };
  }
  if (records.length < 50) {
    return { sufficient: true, message: `数据量较少（${records.length}条），统计结果可能不够准确` };
  }
  return { sufficient: true, message: `数据量充足（${records.length}条）` };
}
