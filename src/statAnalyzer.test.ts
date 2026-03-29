import type { DispensingRecord } from './types.js';
import {
  calcStatRatio,
  getIntervals,
  calcIntervalStats,
  calcShiftStats,
  calcDeptShiftDateStats,
  detectAbnormalStatRatio,
  detectAbnormalInterval,
  detectAllAbnormalShifts,
} from './statAnalyzer.js';

function createRecord(
  hour: number,
  orderType: 'STAT' | 'ROUTINE' = 'ROUTINE',
  department: string = '内科药房'
): DispensingRecord {
  const date = new Date('2024-01-15');
  date.setHours(hour, 0, 0, 0);
  return {
    patientId: 'P001',
    drugName: '阿莫西林',
    quantity: 1,
    dispensingTime: date,
    department,
    pharmacistId: 'D001',
    orderType,
  };
}

describe('calcStatRatio', () => {
  test('should return 0 for empty array', () => {
    expect(calcStatRatio([])).toBe(0);
  });

  test('should return 0 for all ROUTINE records', () => {
    const records: DispensingRecord[] = [
      createRecord(9, 'ROUTINE'),
      createRecord(10, 'ROUTINE'),
      createRecord(11, 'ROUTINE'),
    ];
    expect(calcStatRatio(records)).toBe(0);
  });

  test('should return 1 for all STAT records', () => {
    const records: DispensingRecord[] = [
      createRecord(9, 'STAT'),
      createRecord(10, 'STAT'),
      createRecord(11, 'STAT'),
    ];
    expect(calcStatRatio(records)).toBe(1);
  });

  test('should return correct ratio for mixed records', () => {
    const records: DispensingRecord[] = [
      createRecord(9, 'STAT'),
      createRecord(10, 'ROUTINE'),
      createRecord(11, 'ROUTINE'),
      createRecord(12, 'ROUTINE'),
    ];
    expect(calcStatRatio(records)).toBe(0.25);
  });
});

describe('getIntervals', () => {
  test('should return empty array for single record', () => {
    const records = [createRecord(9)];
    expect(getIntervals(records)).toEqual([]);
  });

  test('should return empty array for empty array', () => {
    expect(getIntervals([])).toEqual([]);
  });

  test('should calculate correct intervals in seconds', () => {
    const record1 = createRecord(9);
    const record2 = createRecord(10);
    const record3 = createRecord(10, 'ROUTINE');

    record1.dispensingTime = new Date('2024-01-15T09:00:00');
    record2.dispensingTime = new Date('2024-01-15T10:30:00');
    record3.dispensingTime = new Date('2024-01-15T10:45:00');

    const intervals = getIntervals([record1, record2, record3]);
    expect(intervals.length).toBe(2);
    expect(intervals[0]).toBe(5400);
    expect(intervals[1]).toBe(900);
  });

  test('should sort records by time before calculating intervals', () => {
    const record1 = createRecord(11);
    const record2 = createRecord(9);
    const record3 = createRecord(10);

    record1.dispensingTime = new Date('2024-01-15T11:00:00');
    record2.dispensingTime = new Date('2024-01-15T09:00:00');
    record3.dispensingTime = new Date('2024-01-15T10:00:00');

    const intervals = getIntervals([record1, record2, record3]);
    expect(intervals.length).toBe(2);
    expect(intervals[0]).toBe(3600);
    expect(intervals[1]).toBe(3600);
  });
});

describe('calcIntervalStats', () => {
  test('should return zeros for empty array', () => {
    const stats = calcIntervalStats([]);
    expect(stats.mean).toBe(0);
    expect(stats.std).toBe(0);
    expect(stats.median).toBe(0);
    expect(stats.p95).toBe(0);
  });

  test('should calculate correct statistics', () => {
    const intervals = [10, 20, 30, 40, 50];
    const stats = calcIntervalStats(intervals);

    expect(stats.mean).toBe(30);
    expect(stats.std).toBeCloseTo(14.14, 1);
    expect(stats.median).toBe(30);
    expect(stats.p95).toBe(50);
  });

  test('should handle single value', () => {
    const stats = calcIntervalStats([100]);
    expect(stats.mean).toBe(100);
    expect(stats.std).toBe(0);
    expect(stats.median).toBe(100);
    expect(stats.p95).toBe(100);
  });

  test('should handle even number of values for median', () => {
    const intervals = [10, 20, 30, 40];
    const stats = calcIntervalStats(intervals);
    expect(stats.median).toBe(25);
  });
});

describe('calcShiftStats', () => {
  test('should calculate stats for all three shifts', () => {
    const records: DispensingRecord[] = [
      { ...createRecord(9, 'STAT'), orderType: 'STAT' },
      { ...createRecord(10, 'ROUTINE'), orderType: 'ROUTINE' },
      { ...createRecord(11, 'STAT'), orderType: 'STAT' },
      { ...createRecord(17, 'ROUTINE'), orderType: 'ROUTINE' },
      { ...createRecord(18, 'ROUTINE'), orderType: 'ROUTINE' },
      { ...createRecord(3, 'STAT'), orderType: 'STAT' },
    ];

    const stats = calcShiftStats(records);

    expect(stats.length).toBe(3);

    const dayStats = stats.find(s => s.shift === 'day');
    expect(dayStats?.totalCount).toBe(3);
    expect(dayStats?.statRatio).toBeCloseTo(2 / 3, 2);

    const afternoonStats = stats.find(s => s.shift === 'afternoon');
    expect(afternoonStats?.totalCount).toBe(2);
    expect(afternoonStats?.statRatio).toBe(0);

    const nightStats = stats.find(s => s.shift === 'night');
    expect(nightStats?.totalCount).toBe(1);
    expect(nightStats?.statRatio).toBe(1);
  });

  test('should return zero stats for shift with no records', () => {
    const records: DispensingRecord[] = [createRecord(10)];

    const stats = calcShiftStats(records);
    const afternoonStats = stats.find(s => s.shift === 'afternoon');
    const nightStats = stats.find(s => s.shift === 'night');

    expect(afternoonStats?.totalCount).toBe(0);
    expect(nightStats?.totalCount).toBe(0);
  });
});

describe('calcDeptShiftDateStats', () => {
  test('should group by department, date, and shift', () => {
    const records: DispensingRecord[] = [
      { ...createRecord(9, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-15T09:00:00') },
      { ...createRecord(10, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T10:00:00') },
      { ...createRecord(17, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-15T17:00:00') },
      { ...createRecord(9, 'ROUTINE', '外科药房'), dispensingTime: new Date('2024-01-15T09:00:00') },
    ];

    const stats = calcDeptShiftDateStats(records);

    expect(stats.size).toBeGreaterThanOrEqual(3);

    const internalMedDay = stats.get('内科药房__2024-01-15__day');
    expect(internalMedDay).toBeDefined();
    expect(internalMedDay?.stats.totalCount).toBe(2);
    expect(internalMedDay?.stats.statRatio).toBe(0.5);
  });
});

describe('detectAbnormalStatRatio', () => {
  test('should detect shifts with abnormally high STAT ratio', () => {
    const records: DispensingRecord[] = [
      { ...createRecord(9, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T09:00:00') },
      { ...createRecord(10, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T10:00:00') },
      { ...createRecord(11, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T11:00:00') },
      { ...createRecord(12, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T12:00:00') },
      { ...createRecord(13, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T13:00:00') },
      { ...createRecord(14, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T14:00:00') },
      { ...createRecord(15, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T15:00:00') },
      { ...createRecord(9, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-16T09:00:00') },
      { ...createRecord(10, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-16T10:00:00') },
      { ...createRecord(11, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-16T11:00:00') },
      { ...createRecord(12, 'STAT', '内科药房'), dispensingTime: new Date('2024-01-16T12:00:00') },
      { ...createRecord(9, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-16T09:30:00') },
    ];

    const deptShiftDateStats = calcDeptShiftDateStats(records);
    const abnormalShifts = detectAbnormalStatRatio(deptShiftDateStats, 2.0);

    expect(abnormalShifts.some(s => s.date === '2024-01-16' && s.shift === 'day')).toBe(true);
  });

  test('should return empty array when no abnormal shifts', () => {
    const records: DispensingRecord[] = [
      createRecord(9, 'ROUTINE', '内科药房'),
      createRecord(10, 'ROUTINE', '内科药房'),
      createRecord(11, 'STAT', '内科药房'),
      createRecord(9, 'ROUTINE', '外科药房'),
      createRecord(10, 'ROUTINE', '外科药房'),
    ];

    const deptShiftDateStats = calcDeptShiftDateStats(records);
    const abnormalShifts = detectAbnormalStatRatio(deptShiftDateStats, 2.0);

    expect(abnormalShifts.length).toBe(0);
  });
});

describe('detectAllAbnormalShifts', () => {
  test('should detect all types of abnormal shifts', () => {
    const records: DispensingRecord[] = [
      { ...createRecord(9, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T09:00:00') },
      { ...createRecord(10, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T10:00:00') },
      { ...createRecord(11, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T11:00:00') },
      { ...createRecord(12, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T12:00:00') },
      { ...createRecord(13, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T13:00:00') },
      { ...createRecord(14, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T14:00:00') },
      { ...createRecord(15, 'ROUTINE', '内科药房'), dispensingTime: new Date('2024-01-15T15:00:00') },
    ];

    const abnormalShifts = detectAllAbnormalShifts(records);
    expect(Array.isArray(abnormalShifts)).toBe(true);
  });

  test('should return empty array for empty records', () => {
    const abnormalShifts = detectAllAbnormalShifts([]);
    expect(abnormalShifts.length).toBe(0);
  });
});