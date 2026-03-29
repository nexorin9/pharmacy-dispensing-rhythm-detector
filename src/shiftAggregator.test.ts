import {
  classifyShift,
  groupByDepartment,
  groupByShift,
  groupByDate,
  groupByDeptDate,
  getDateString,
} from './shiftAggregator';
import type { DispensingRecord } from './types';

function createRecord(hour: number, department: string, dateStr: string): DispensingRecord {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day, hour, 30, 0);
  return {
    patientId: 'P001',
    drugName: '阿莫西林',
    quantity: 1,
    dispensingTime: date,
    department,
    pharmacistId: 'D001',
    orderType: 'ROUTINE',
  };
}

describe('classifyShift', () => {
  it('should classify 08:00-16:00 as day shift', () => {
    const dayTimes = [8, 10, 12, 15];
    for (const hour of dayTimes) {
      const date = new Date(2026, 0, 15, hour, 0, 0);
      expect(classifyShift(date)).toBe('day');
    }
  });

  it('should classify 16:00-24:00 as afternoon shift', () => {
    const afternoonTimes = [16, 18, 20, 23];
    for (const hour of afternoonTimes) {
      const date = new Date(2026, 0, 15, hour, 0, 0);
      expect(classifyShift(date)).toBe('afternoon');
    }
  });

  it('should classify 00:00-08:00 as night shift', () => {
    const nightTimes = [0, 2, 4, 6, 7];
    for (const hour of nightTimes) {
      const date = new Date(2026, 0, 15, hour, 0, 0);
      expect(classifyShift(date)).toBe('night');
    }
  });
});

describe('getDateString', () => {
  it('should return YYYY-MM-DD format', () => {
    const date = new Date(2026, 0, 5);
    expect(getDateString(date)).toBe('2026-01-05');
  });

  it('should pad single digit month and day', () => {
    const date = new Date(2026, 0, 9);
    expect(getDateString(date)).toBe('2026-01-09');
  });
});

describe('groupByDepartment', () => {
  it('should group records by department', () => {
    const records: DispensingRecord[] = [
      createRecord(10, '内科药房', '2026-01-01'),
      createRecord(11, '外科药房', '2026-01-01'),
      createRecord(12, '内科药房', '2026-01-01'),
      createRecord(13, '儿科药房', '2026-01-01'),
    ];

    const result = groupByDepartment(records);
    expect(result.get('内科药房')?.length).toBe(2);
    expect(result.get('外科药房')?.length).toBe(1);
    expect(result.get('儿科药房')?.length).toBe(1);
  });

  it('should return empty map for empty input', () => {
    const result = groupByDepartment([]);
    expect(result.size).toBe(0);
  });
});

describe('groupByShift', () => {
  it('should group records by shift type', () => {
    const records: DispensingRecord[] = [
      createRecord(8, '内科药房', '2026-01-01'),   // day
      createRecord(10, '内科药房', '2026-01-01'),  // day
      createRecord(16, '外科药房', '2026-01-01'),  // afternoon
      createRecord(2, '儿科药房', '2026-01-01'),   // night
    ];

    const result = groupByShift(records);
    expect(result.get('day')?.length).toBe(2);
    expect(result.get('afternoon')?.length).toBe(1);
    expect(result.get('night')?.length).toBe(1);
  });
});

describe('groupByDate', () => {
  it('should group records by date', () => {
    const records: DispensingRecord[] = [
      createRecord(10, '内科药房', '2026-01-01'),
      createRecord(11, '外科药房', '2026-01-01'),
      createRecord(9, '内科药房', '2026-01-02'),
      createRecord(10, '儿科药房', '2026-01-02'),
    ];

    const result = groupByDate(records);
    expect(result.get('2026-01-01')?.length).toBe(2);
    expect(result.get('2026-01-02')?.length).toBe(2);
  });
});

describe('groupByDeptDate', () => {
  it('should group records by department and date', () => {
    const records: DispensingRecord[] = [
      createRecord(10, '内科药房', '2026-01-01'),
      createRecord(11, '内科药房', '2026-01-01'),
      createRecord(9, '内科药房', '2026-01-02'),
      createRecord(10, '外科药房', '2026-01-01'),
    ];

    const result = groupByDeptDate(records);
    expect(result.get('内科药房__2026-01-01')?.length).toBe(2);
    expect(result.get('内科药房__2026-01-02')?.length).toBe(1);
    expect(result.get('外科药房__2026-01-01')?.length).toBe(1);
  });

  it('should use double underscore as separator', () => {
    const records = [createRecord(10, '内科/外科', '2026-01-01')];
    const result = groupByDeptDate(records);
    expect(result.has('内科/外科__2026-01-01')).toBe(true);
  });
});
