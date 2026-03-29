import type { DispensingRecord, ShiftType } from './types.js';

/**
 * 班次分类函数
 * 08:00-16:00 为 day
 * 16:00-24:00 为 afternoon
 * 00:00-08:00 为 night
 */
export function classifyShift(date: Date): ShiftType {
  const hour = date.getHours();
  if (hour >= 8 && hour < 16) {
    return 'day';
  } else if (hour >= 16 && hour < 24) {
    return 'afternoon';
  } else {
    return 'night';
  }
}

/**
 * 获取日期字符串（YYYY-MM-DD）
 */
export function getDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * 按科室分组聚合
 */
export function groupByDepartment(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const dept = record.department;
    if (!result.has(dept)) {
      result.set(dept, []);
    }
    result.get(dept)!.push(record);
  }
  return result;
}

/**
 * 按班次分组聚合
 */
export function groupByShift(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const shift = classifyShift(record.dispensingTime);
    const key = shift;
    if (!result.has(key)) {
      result.set(key, []);
    }
    result.get(key)!.push(record);
  }
  return result;
}

/**
 * 按日期分组聚合
 */
export function groupByDate(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const dateStr = getDateString(record.dispensingTime);
    if (!result.has(dateStr)) {
      result.set(dateStr, []);
    }
    result.get(dateStr)!.push(record);
  }
  return result;
}

/**
 * 按科室+日期组合分组
 */
export function groupByDeptDate(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const dateStr = getDateString(record.dispensingTime);
    const key = `${record.department}__${dateStr}`;
    if (!result.has(key)) {
      result.set(key, []);
    }
    result.get(key)!.push(record);
  }
  return result;
}

/**
 * 按科室+班次组合分组
 */
export function groupByDeptShift(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const shift = classifyShift(record.dispensingTime);
    const key = `${record.department}__${shift}`;
    if (!result.has(key)) {
      result.set(key, []);
    }
    result.get(key)!.push(record);
  }
  return result;
}

/**
 * 获取某日期+班次的唯一键
 */
export function getDeptShiftKey(department: string, date: Date, shift: ShiftType): string {
  return `${department}__${getDateString(date)}__${shift}`;
}

/**
 * 按科室+日期+班次组合分组
 */
export function groupByDeptShiftDate(records: DispensingRecord[]): Map<string, DispensingRecord[]> {
  const result = new Map<string, DispensingRecord[]>();
  for (const record of records) {
    const shift = classifyShift(record.dispensingTime);
    const key = getDeptShiftKey(record.department, record.dispensingTime, shift);
    if (!result.has(key)) {
      result.set(key, []);
    }
    result.get(key)!.push(record);
  }
  return result;
}
