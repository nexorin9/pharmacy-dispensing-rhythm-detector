import { parseDispensingCSV, validateRecords } from './csvParser.js';
import { resolve, join } from 'path';
import { writeFileSync, unlinkSync } from 'fs';
import os from 'os';

describe('CSV Parser', () => {
  const sampleCSVPath = resolve('./data/sample.csv');

  test('should parse sample.csv correctly', () => {
    const records = parseDispensingCSV(sampleCSVPath);

    expect(records.length).toBe(200);
    expect(records[0].patientId).toBe('P001');
    expect(records[0].drugName).toBe('阿莫西林胶囊');
    expect(records[0].quantity).toBe(2);
    expect(records[0].department).toBe('内科药房');
    expect(records[0].pharmacistId).toBe('PH001');
    expect(records[0].orderType).toBe('ROUTINE');
  });

  test('should have valid date for each record', () => {
    const records = parseDispensingCSV(sampleCSVPath);

    records.forEach((record, _index) => {
      expect(record.dispensingTime instanceof Date).toBe(true);
      expect(isNaN(record.dispensingTime.getTime())).toBe(false);
    });
  });

  test('should have valid orderType for each record', () => {
    const records = parseDispensingCSV(sampleCSVPath);

    records.forEach((record) => {
      expect(['STAT', 'ROUTINE']).toContain(record.orderType);
    });
  });

  test('should have all required departments', () => {
    const records = parseDispensingCSV(sampleCSVPath);
    const departments = new Set(records.map(r => r.department));

    expect(departments.has('内科药房')).toBe(true);
    expect(departments.has('外科药房')).toBe(true);
    expect(departments.has('儿科药房')).toBe(true);
    expect(departments.has('急诊药房')).toBe(true);
    expect(departments.size).toBe(4);
  });

  test('should have positive quantities', () => {
    const records = parseDispensingCSV(sampleCSVPath);

    records.forEach((record) => {
      expect(record.quantity).toBeGreaterThan(0);
    });
  });

  test('should validate records correctly', () => {
    const records = parseDispensingCSV(sampleCSVPath);
    const result = validateRecords(records);

    expect(result.valid).toBe(true);
    expect(result.errors.length).toBe(0);
  });

  test('should detect all records with same timestamp', () => {
    const singleRecord = [{
      patientId: 'P001',
      drugName: '阿莫西林胶囊',
      quantity: 2,
      dispensingTime: new Date('2026-03-23T08:15:00'),
      department: '内科药房',
      pharmacistId: 'PH001',
      orderType: 'ROUTINE' as const
    }];

    const result = validateRecords(singleRecord);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain('All records have the same timestamp');
  });

  test('should reject invalid orderType', () => {
    const tempFile = join(os.tmpdir(), 'test_invalid_ordertype.csv');
    writeFileSync(tempFile, 'patientId,drugName,quantity,dispensingTime,department,pharmacistId,orderType\nP001,阿莫西林胶囊,2,2026-03-23T08:15:00,内科药房,PH001,INVALID\n');

    expect(() => parseDispensingCSV(tempFile)).toThrow('invalid orderType');

    unlinkSync(tempFile);
  });

  test('should reject invalid date format', () => {
    const tempFile = join(os.tmpdir(), 'test_invalid_date.csv');
    writeFileSync(tempFile, 'patientId,drugName,quantity,dispensingTime,department,pharmacistId,orderType\nP001,阿莫西林胶囊,2,invalid-date,内科药房,PH001,ROUTINE\n');

    expect(() => parseDispensingCSV(tempFile)).toThrow('invalid date format');

    unlinkSync(tempFile);
  });

  test('should reject missing fields', () => {
    const tempFile = join(os.tmpdir(), 'test_missing_fields.csv');
    writeFileSync(tempFile, 'patientId,drugName,quantity,dispensingTime,department,pharmacistId,orderType\nP001,阿莫西林胶囊,2,2026-03-23T08:15:00,内科药房\n');

    expect(() => parseDispensingCSV(tempFile)).toThrow('insufficient fields');

    unlinkSync(tempFile);
  });
});
