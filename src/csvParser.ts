import { parse } from 'csv-parse';
import { readFileSync } from 'fs';
import type { DispensingRecord } from './types.js';

/**
 * 验证日期格式
 */
function isValidDate(dateStr: string): boolean {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
}

/**
 * 验证 orderType
 */
function isValidOrderType(type: string): type is 'STAT' | 'ROUTINE' {
  return type === 'STAT' || type === 'ROUTINE';
}

/**
 * 解析CSV文件为发药记录数组
 */
export function parseDispensingCSV(inputPath: string): DispensingRecord[] {
  const fileContent = readFileSync(inputPath, 'utf-8');

  if (!fileContent || fileContent.trim() === '') {
    throw new Error('CSV文件为空，请检查文件内容');
  }

  const records: DispensingRecord[] = [];
  const lines = fileContent.trim().split('\n');

  // Check header
  if (lines.length < 2 || !lines[0].includes('patientId')) {
    throw new Error('CSV文件格式错误：缺少表头或无有效数据行');
  }

  // Skip header row
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const parts = line.split(',');
    if (parts.length < 7) {
      throw new Error(`CSV line ${i + 1}: insufficient fields (expected 7, got ${parts.length})`);
    }

    const [patientId, drugName, quantityStr, dispensingTime, department, pharmacistId, orderType] = parts;

    // Validate required fields
    if (!patientId || !drugName || !dispensingTime || !department || !pharmacistId || !orderType) {
      throw new Error(`CSV line ${i + 1}: missing required field`);
    }

    // Validate date format
    if (!isValidDate(dispensingTime)) {
      throw new Error(`CSV line ${i + 1}: invalid date format "${dispensingTime}"`);
    }

    // Validate quantity
    const quantity = parseInt(quantityStr, 10);
    if (isNaN(quantity) || quantity <= 0) {
      throw new Error(`CSV line ${i + 1}: invalid quantity "${quantityStr}"`);
    }

    // Validate orderType enum
    if (!isValidOrderType(orderType)) {
      throw new Error(`CSV line ${i + 1}: invalid orderType "${orderType}" (must be STAT or ROUTINE)`);
    }

    records.push({
      patientId: patientId.trim(),
      drugName: drugName.trim(),
      quantity,
      dispensingTime: new Date(dispensingTime),
      department: department.trim(),
      pharmacistId: pharmacistId.trim(),
      orderType,
    });
  }

  return records;
}

/**
 * 验证发药记录数组
 */
export function validateRecords(records: DispensingRecord[]): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (records.length === 0) {
    errors.push('No records found in data');
    return { valid: false, errors };
  }

  // Check for records with same timestamp
  const timeSet = new Set(records.map(r => r.dispensingTime.getTime()));
  if (timeSet.size === 1) {
    errors.push('All records have the same timestamp');
  }

  // Check for empty departments
  const emptyDepts = records.filter(r => !r.department);
  if (emptyDepts.length > 0) {
    errors.push(`Found ${emptyDepts.length} records with empty department`);
  }

  return { valid: errors.length === 0, errors };
}
