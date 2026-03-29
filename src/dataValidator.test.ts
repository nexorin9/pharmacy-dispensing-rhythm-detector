import { validateData, filterValidRecords, isDataSufficient, formatValidationMessages } from './dataValidator.js';
import type { DispensingRecord } from './types.js';

describe('Data Validator', () => {
  describe('validateData', () => {
    test('空数据应返回错误', () => {
      const result = validateData([]);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.code === 'EMPTY_DATA')).toBe(true);
    });

    test('单条记录应返回警告', () => {
      const singleRecord: DispensingRecord[] = [{
        patientId: 'P001',
        drugName: '阿莫西林胶囊',
        quantity: 2,
        dispensingTime: new Date('2026-03-23T08:15:00'),
        department: '内科药房',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE',
      }];
      const result = validateData(singleRecord);
      expect(result.valid).toBe(true);
      expect(result.warnings.some(w => w.code === 'SINGLE_RECORD')).toBe(true);
    });

    test('所有记录同一时间戳应返回错误', () => {
      const sameTimeRecords: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬片',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '外科药房',
          pharmacistId: 'PH002',
          orderType: 'STAT',
        },
      ];
      const result = validateData(sameTimeRecords);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.code === 'ALL_SAME_TIMESTAMP')).toBe(true);
    });

    test('空科室记录应返回警告', () => {
      const recordsWithEmptyDept: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬片',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:30:00'),
          department: '内科药房',
          pharmacistId: 'PH002',
          orderType: 'STAT',
        },
      ];
      const result = validateData(recordsWithEmptyDept);
      expect(result.warnings.some(w => w.code === 'EMPTY_DEPARTMENT')).toBe(true);
    });

    test('未知科室应返回警告', () => {
      const recordsWithUnknownDept: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '未知科室',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
      ];
      const result = validateData(recordsWithUnknownDept);
      expect(result.warnings.some(w => w.code === 'UNKNOWN_DEPARTMENTS')).toBe(true);
    });

    test('未来日期应返回警告', () => {
      const recordsWithFutureDate: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2030-03-23T08:15:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
      ];
      const result = validateData(recordsWithFutureDate);
      expect(result.warnings.some(w => w.code === 'FUTURE_DATES')).toBe(true);
    });

    test('无STAT记录应返回警告', () => {
      const recordsNoStat: DispensingRecord[] = Array.from({ length: 10 }, (_, i) => ({
        patientId: `P${i.toString().padStart(3, '0')}`,
        drugName: '阿莫西林胶囊',
        quantity: 2,
        dispensingTime: new Date(`2026-03-${(i % 28 + 1).toString().padStart(2, '0')}T08:${i.toString().padStart(2, '0')}:00`),
        department: '内科药房',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE' as const,
      }));
      const result = validateData(recordsNoStat);
      expect(result.warnings.some(w => w.code === 'NO_STAT_RECORDS')).toBe(true);
    });

    test('正常数据应返回valid', () => {
      const normalRecords: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬片',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:30:00'),
          department: '外科药房',
          pharmacistId: 'PH002',
          orderType: 'STAT',
        },
        {
          patientId: 'P003',
          drugName: '维生素C片',
          quantity: 3,
          dispensingTime: new Date('2026-03-23T09:00:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
      ];
      const result = validateData(normalRecords);
      expect(result.valid).toBe(true);
    });
  });

  describe('filterValidRecords', () => {
    test('应过滤空科室记录', () => {
      const records: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('2026-03-23T08:15:00'),
          department: '',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬片',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:30:00'),
          department: '内科药房',
          pharmacistId: 'PH002',
          orderType: 'STAT',
        },
      ];
      const filtered = filterValidRecords(records);
      expect(filtered.length).toBe(1);
      expect(filtered[0].patientId).toBe('P002');
    });

    test('应过滤无效日期记录', () => {
      const records: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林胶囊',
          quantity: 2,
          dispensingTime: new Date('invalid'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬片',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:30:00'),
          department: '外科药房',
          pharmacistId: 'PH002',
          orderType: 'STAT',
        },
      ];
      const filtered = filterValidRecords(records);
      expect(filtered.length).toBe(1);
      expect(filtered[0].patientId).toBe('P002');
    });
  });

  describe('isDataSufficient', () => {
    test('空数据应返回不充分', () => {
      const result = isDataSufficient([]);
      expect(result.sufficient).toBe(false);
    });

    test('少于10条应返回不充分', () => {
      const records: DispensingRecord[] = Array.from({ length: 5 }, (_, i) => ({
        patientId: `P${i}`,
        drugName: 'test',
        quantity: 1,
        dispensingTime: new Date(),
        department: 'test',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE' as const,
      }));
      const result = isDataSufficient(records);
      expect(result.sufficient).toBe(false);
    });

    test('10-50条应返回充分但有警告', () => {
      const records: DispensingRecord[] = Array.from({ length: 30 }, (_, i) => ({
        patientId: `P${i}`,
        drugName: 'test',
        quantity: 1,
        dispensingTime: new Date(),
        department: 'test',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE' as const,
      }));
      const result = isDataSufficient(records);
      expect(result.sufficient).toBe(true);
      expect(result.message).toContain('较少');
    });

    test('50条以上应返回充分', () => {
      const records: DispensingRecord[] = Array.from({ length: 60 }, (_, i) => ({
        patientId: `P${i}`,
        drugName: 'test',
        quantity: 1,
        dispensingTime: new Date(),
        department: 'test',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE' as const,
      }));
      const result = isDataSufficient(records);
      expect(result.sufficient).toBe(true);
      expect(result.message).toContain('充足');
    });
  });

  describe('formatValidationMessages', () => {
    test('应格式化错误和警告消息', () => {
      const result = validateData([]);
      const messages = formatValidationMessages(result);
      expect(messages.length).toBeGreaterThan(0);
      expect(messages[0]).toBe('【错误】');
    });
  });
});
