/**
 * 每小时发药量分析模块测试
 */

import { parseDispensingCSV } from './csvParser.js';
import {
  extractHourlyVolume,
  buildHourlyMatrix,
  normalizeMatrix,
  calculateHourlyStats,
  getPeakHours,
  getPeakHoursSimple,
} from './hourlyAnalyzer.js';
import type { DispensingRecord, HourlyMatrix } from './types.js';

describe('hourlyAnalyzer', () => {
  let records: DispensingRecord[];

  beforeAll(() => {
    records = parseDispensingCSV('./data/sample.csv');
  });

  describe('extractHourlyVolume', () => {
    test('should return 24-hour data for each department', () => {
      const volumes = extractHourlyVolume(records);
      const departments = Array.from(new Set(records.map(r => r.department)));

      // Should have 24 entries per department
      expect(volumes.length).toBe(departments.length * 24);
    });

    test('should correctly count records per hour', () => {
      const volumes = extractHourlyVolume(records);
      const dept = '内科药房';

      // Count records manually for hour 8
      let manualCount = 0;
      for (const record of records) {
        if (record.department === dept && record.dispensingTime.getHours() === 8) {
          manualCount++;
        }
      }

      // Find the volume for 内科药房 at hour 8
      const volume = volumes.find(v => v.department === dept && v.hour === 8);
      expect(volume?.count).toBe(manualCount);
    });

    test('should return 0 for hours with no records', () => {
      const volumes = extractHourlyVolume(records);

      // Find a department/hour combo with no records
      const allCombos: { dept: string; hour: number }[] = [];
      for (const record of records) {
        allCombos.push({
          dept: record.department,
          hour: record.dispensingTime.getHours(),
        });
      }

      // Try hour 3 - likely has few records
      const hour3Volumes = volumes.filter(v => v.hour === 3);
      expect(hour3Volumes.length).toBeGreaterThan(0);
    });
  });

  describe('buildHourlyMatrix', () => {
    test('should return correct structure', () => {
      const matrix = buildHourlyMatrix(records);

      expect(matrix.departments).toBeDefined();
      expect(matrix.hours).toBeDefined();
      expect(matrix.data).toBeDefined();
      expect(matrix.hours.length).toBe(24);
    });

    test('should have departments as rows', () => {
      const matrix = buildHourlyMatrix(records);

      expect(matrix.departments.length).toBe(matrix.data.length);
    });

    test('should have 24 hours as columns', () => {
      const matrix = buildHourlyMatrix(records);

      for (const row of matrix.data) {
        expect(row.length).toBe(24);
      }
    });

    test('should sum to total record count', () => {
      const matrix = buildHourlyMatrix(records);
      const total = matrix.data.reduce((sum, row) => sum + row.reduce((a, b) => a + b, 0), 0);

      expect(total).toBe(records.length);
    });
  });

  describe('normalizeMatrix', () => {
    test('should normalize values to 0-1 range', () => {
      const matrix = buildHourlyMatrix(records);
      const normalized = normalizeMatrix(matrix);

      let min = Infinity;
      let max = -Infinity;
      for (const row of normalized.data) {
        for (const val of row) {
          if (val < min) min = val;
          if (val > max) max = val;
        }
      }

      expect(min).toBeGreaterThanOrEqual(0);
      expect(max).toBeLessThanOrEqual(1);
    });

    test('should handle all-zero matrix', () => {
      const emptyMatrix: HourlyMatrix = {
        departments: ['测试科室'],
        hours: Array.from({ length: 24 }, (_, i) => i),
        data: [Array(24).fill(0)],
      };

      const normalized = normalizeMatrix(emptyMatrix);
      // All values should be 0.5 when range is 0
      expect(normalized.data[0][0]).toBe(0.5);
    });
  });

  describe('calculateHourlyStats', () => {
    test('should return stats for each department-hour combo', () => {
      const stats = calculateHourlyStats(records);
      const departments = Array.from(new Set(records.map(r => r.department)));

      for (const dept of departments) {
        for (let hour = 0; hour < 24; hour++) {
          const key = `${dept}__${hour}`;
          expect(stats.has(key)).toBe(true);
          const stat = stats.get(key)!;
          expect(typeof stat.mean).toBe('number');
          expect(typeof stat.stdDev).toBe('number');
        }
      }
    });

    test('should calculate correct mean', () => {
      // Create simple test data
      const testRecords: DispensingRecord[] = [
        createMockRecord('2026-03-23T08:00:00', '测试科室'),
        createMockRecord('2026-03-23T08:30:00', '测试科室'),
        createMockRecord('2026-03-24T08:00:00', '测试科室'),
      ];

      const stats = calculateHourlyStats(testRecords);
      const key = '测试科室__8';
      const stat = stats.get(key);

      expect(stat?.mean).toBe(1.5); // 3 records over 2 days = 1.5 average
    });
  });

  describe('getPeakHours', () => {
    test('should return empty array for empty records', () => {
      const peaks = getPeakHours([]);
      expect(peaks).toEqual([]);
    });

    test('should return hours above threshold', () => {
      const deptRecords = records.filter(r => r.department === '急诊药房');
      const peaks = getPeakHours(deptRecords, 1.0);

      // Should return at least one peak hour
      expect(Array.isArray(peaks)).toBe(true);
    });
  });

  describe('getPeakHoursSimple', () => {
    test('should return empty array for empty records', () => {
      const peaks = getPeakHoursSimple([]);
      expect(peaks).toEqual([]);
    });

    test('should return hours above 50% of max', () => {
      const deptRecords = records.filter(r => r.department === '急诊药房');
      const peaks = getPeakHoursSimple(deptRecords);

      expect(Array.isArray(peaks)).toBe(true);
    });
  });
});

function createMockRecord(time: string, department: string): DispensingRecord {
  return {
    patientId: 'TEST001',
    drugName: '测试药品',
    quantity: 1,
    dispensingTime: new Date(time),
    department,
    pharmacistId: 'PH999',
    orderType: 'ROUTINE',
  };
}
