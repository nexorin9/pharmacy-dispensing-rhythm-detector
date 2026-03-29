/**
 * 指纹生成器测试
 */

import { describe, it, expect } from '@jest/globals';
import type { DispensingRecord } from './types.js';
import {
  calculateStability,
  calculateIntensity,
  calculatePeakConc,
  calculateNightActivity,
  calculateRawMetrics,
  normalizeMetrics,
  generateSingleFingerprint,
  generateFingerprints,
  generateFingerprintsFromRecords,
} from './fingerprintGenerator.js';

/**
 * 创建测试用发药记录
 */
function createTestRecord(overrides: Partial<DispensingRecord> = {}): DispensingRecord {
  const now = new Date('2026-03-30T10:00:00');
  return {
    patientId: 'P001',
    drugName: '阿莫西林',
    quantity: 1,
    dispensingTime: now,
    department: '内科药房',
    pharmacistId: 'D001',
    orderType: 'ROUTINE',
    ...overrides,
  };
}

/**
 * 创建指定时间的记录
 */
function createRecordAtTime(hour: number, minute: number = 0): DispensingRecord {
  return createTestRecord({
    dispensingTime: new Date(`2026-03-30T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`),
  });
}

describe('calculateStability', () => {
  it('should return 50 for empty records', () => {
    expect(calculateStability([])).toBe(50);
  });

  it('should return 50 for single record', () => {
    expect(calculateStability([createTestRecord()])).toBe(50);
  });

  it('should return high stability for consistent intervals', () => {
    // Records at regular 60-second intervals
    const records = [
      createRecordAtTime(10, 0),
      createRecordAtTime(10, 1),
      createRecordAtTime(10, 2),
      createRecordAtTime(10, 3),
    ];
    // Set exact 60-second intervals
    records[0].dispensingTime = new Date('2026-03-30T10:00:00');
    records[1].dispensingTime = new Date('2026-03-30T10:01:00');
    records[2].dispensingTime = new Date('2026-03-30T10:02:00');
    records[3].dispensingTime = new Date('2026-03-30T10:03:00');

    const stability = calculateStability(records);
    expect(stability).toBeGreaterThan(80); // Very consistent = high stability
  });

  it('should return low stability for irregular intervals', () => {
    // Records with irregular intervals
    const records = [
      createTestRecord({ dispensingTime: new Date('2026-03-30T10:00:00') }),
      createTestRecord({ dispensingTime: new Date('2026-03-30T10:05:00') }), // 5 min gap
      createTestRecord({ dispensingTime: new Date('2026-03-30T10:05:30') }), // 30 sec gap
      createTestRecord({ dispensingTime: new Date('2026-03-30T10:10:00') }), // 4.5 min gap
    ];

    const stability = calculateStability(records);
    expect(stability).toBeLessThan(50); // Irregular = low stability
  });
});

describe('calculateIntensity', () => {
  it('should return 0 for empty records', () => {
    expect(calculateIntensity([])).toBe(0);
  });

  it('should return low intensity for few records across many days', () => {
    const records = [
      createTestRecord({ dispensingTime: new Date('2026-03-01T10:00:00') }),
      createTestRecord({ dispensingTime: new Date('2026-03-15T10:00:00') }),
      createTestRecord({ dispensingTime: new Date('2026-03-30T10:00:00') }),
    ];

    const intensity = calculateIntensity(records);
    expect(intensity).toBeLessThan(20);
  });

  it('should return non-zero intensity for records on same day', () => {
    // Create multiple records on the exact same day using explicit timestamps
    const sameDay = new Date('2026-03-15T10:00:00');
    const records: DispensingRecord[] = [];

    for (let i = 0; i < 30; i++) {
      const record = createTestRecord();
      // Add 5 minutes between each record
      record.dispensingTime = new Date(sameDay.getTime() + i * 5 * 60 * 1000);
      records.push(record);
    }

    const intensity = calculateIntensity(records);
    // 30 records on same day = 30/day
    // Should be > 0 since 30 > minExpected (10)
    expect(intensity).toBeGreaterThan(0);
  });
});

describe('calculatePeakConc', () => {
  it('should return 0 for empty records', () => {
    expect(calculatePeakConc([])).toBe(0);
  });

  it('should return 100 when all records are in peak hours', () => {
    const records = [
      createRecordAtTime(10), // Peak
      createRecordAtTime(11), // Peak
      createRecordAtTime(14), // Peak
      createRecordAtTime(15), // Peak
    ];

    const peakConc = calculatePeakConc(records);
    expect(peakConc).toBe(100);
  });

  it('should return 0 when no records are in peak hours', () => {
    const records = [
      createRecordAtTime(2),  // Night
      createRecordAtTime(3),  // Night
      createRecordAtTime(20), // Evening
      createRecordAtTime(21), // Evening
    ];

    const peakConc = calculatePeakConc(records);
    expect(peakConc).toBe(0);
  });

  it('should return 50 when half of records are in peak hours', () => {
    const records = [
      createRecordAtTime(10), // Peak
      createRecordAtTime(3),  // Non-peak
    ];

    const peakConc = calculatePeakConc(records);
    expect(peakConc).toBe(50);
  });
});

describe('calculateNightActivity', () => {
  it('should return 0 for empty records', () => {
    expect(calculateNightActivity([])).toBe(0);
  });

  it('should return 100 when all records are at night (00:00-08:00)', () => {
    const records = [
      createRecordAtTime(1),
      createRecordAtTime(2),
      createRecordAtTime(3),
      createRecordAtTime(5),
      createRecordAtTime(7),
    ];

    const nightActivity = calculateNightActivity(records);
    expect(nightActivity).toBe(100);
  });

  it('should return 0 when no records are at night', () => {
    const records = [
      createRecordAtTime(10),
      createRecordAtTime(14),
      createRecordAtTime(18),
      createRecordAtTime(20),
    ];

    const nightActivity = calculateNightActivity(records);
    expect(nightActivity).toBe(0);
  });

  it('should return ~33 when about 10% of records are at night', () => {
    const records = [
      // 1 night record out of ~10
      createRecordAtTime(2),  // Night
      createRecordAtTime(10), // Day
      createRecordAtTime(11), // Day
      createRecordAtTime(14), // Day
      createRecordAtTime(15), // Day
      createRecordAtTime(16), // Day
      createRecordAtTime(17), // Day
      createRecordAtTime(18), // Day
      createRecordAtTime(19), // Day
      createRecordAtTime(20), // Day
    ];

    const nightActivity = calculateNightActivity(records);
    expect(nightActivity).toBeCloseTo(33.33, 0);
  });
});

describe('calculateRawMetrics', () => {
  it('should calculate all metrics for a department', () => {
    const records = [
      createRecordAtTime(10),
      createRecordAtTime(10),
      createRecordAtTime(10),
    ];

    const metrics = calculateRawMetrics(records);

    expect(metrics).toHaveProperty('rhythmStability');
    expect(metrics).toHaveProperty('workIntensity');
    expect(metrics).toHaveProperty('statRatio');
    expect(metrics).toHaveProperty('peakConcentration');
    expect(metrics).toHaveProperty('nightActivity');

    expect(typeof metrics.rhythmStability).toBe('number');
    expect(typeof metrics.workIntensity).toBe('number');
    expect(typeof metrics.statRatio).toBe('number');
    expect(typeof metrics.peakConcentration).toBe('number');
    expect(typeof metrics.nightActivity).toBe('number');
  });
});

describe('normalizeMetrics', () => {
  it('should return original metrics for single department', () => {
    const metrics = [{
      rhythmStability: 50,
      workIntensity: 60,
      statRatio: 10,
      peakConcentration: 70,
      nightActivity: 30,
    }];

    const normalized = normalizeMetrics(metrics, true);
    expect(normalized).toEqual(metrics);
  });

  it('should normalize metrics across multiple departments', () => {
    const metrics = [
      { rhythmStability: 30, workIntensity: 20, statRatio: 10, peakConcentration: 50, nightActivity: 20 },
      { rhythmStability: 60, workIntensity: 40, statRatio: 20, peakConcentration: 70, nightActivity: 40 },
      { rhythmStability: 90, workIntensity: 60, statRatio: 30, peakConcentration: 90, nightActivity: 60 },
    ];

    const normalized = normalizeMetrics(metrics, true);

    // Check that values are normalized to 0-100 range
    for (const m of normalized) {
      expect(m.rhythmStability).toBeGreaterThanOrEqual(0);
      expect(m.rhythmStability).toBeLessThanOrEqual(100);
      expect(m.workIntensity).toBeGreaterThanOrEqual(0);
      expect(m.workIntensity).toBeLessThanOrEqual(100);
    }

    // Check that min/max are preserved
    expect(normalized[0].rhythmStability).toBe(0);   // Min
    expect(normalized[2].rhythmStability).toBe(100); // Max
    expect(normalized[0].workIntensity).toBe(0);
    expect(normalized[2].workIntensity).toBe(100);
  });
});

describe('generateSingleFingerprint', () => {
  it('should generate fingerprint with correct department name', () => {
    const records = [
      createRecordAtTime(10),
      createRecordAtTime(10),
    ];

    const fingerprint = generateSingleFingerprint(records, '内科药房');

    expect(fingerprint.department).toBe('内科药房');
    expect(fingerprint.metrics).toBeDefined();
    expect(fingerprint.metrics.rhythmStability).toBeGreaterThanOrEqual(0);
    expect(fingerprint.metrics.workIntensity).toBeGreaterThanOrEqual(0);
  });
});

describe('generateFingerprints', () => {
  it('should generate fingerprints for all departments in map', () => {
    const deptRecordsMap = new Map<string, DispensingRecord[]>();
    deptRecordsMap.set('内科药房', [createRecordAtTime(10), createRecordAtTime(10)]);
    deptRecordsMap.set('外科药房', [createRecordAtTime(14), createRecordAtTime(14)]);
    deptRecordsMap.set('儿科药房', [createRecordAtTime(9), createRecordAtTime(9)]);

    const fingerprints = generateFingerprints(deptRecordsMap);

    expect(fingerprints.length).toBe(3);
    const deptNames = fingerprints.map(f => f.department).sort();
    // '儿科药房' < '内科药房' < '外科药房' in Unicode
    expect(deptNames).toEqual(['儿科药房', '内科药房', '外科药房']);
  });

  it('should skip departments with no records', () => {
    const deptRecordsMap = new Map<string, DispensingRecord[]>();
    deptRecordsMap.set('内科药房', [createRecordAtTime(10)]);
    deptRecordsMap.set('外科药房', []); // Empty

    const fingerprints = generateFingerprints(deptRecordsMap);

    expect(fingerprints.length).toBe(1);
    expect(fingerprints[0].department).toBe('内科药房');
  });
});

describe('generateFingerprintsFromRecords', () => {
  it('should generate fingerprints from flat record array', () => {
    const records: DispensingRecord[] = [
      { ...createRecordAtTime(10), department: '内科药房' },
      { ...createRecordAtTime(11), department: '内科药房' },
      { ...createRecordAtTime(14), department: '外科药房' },
    ];

    const fingerprints = generateFingerprintsFromRecords(records);

    expect(fingerprints.length).toBe(2);

    const internalFingerprint = fingerprints.find(f => f.department === '内科药房');
    expect(internalFingerprint).toBeDefined();

    const surgeryFingerprint = fingerprints.find(f => f.department === '外科药房');
    expect(surgeryFingerprint).toBeDefined();
  });
});
