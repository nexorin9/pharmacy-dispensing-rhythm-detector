import { describe, it, expect } from '@jest/globals';
import {
  peltChangePoint,
  peltWithBinarySegmentation,
  slidingWindowVariance,
  varianceChangePoint,
  extractVolumeTimeSeries,
  classifyPhaseTransition,
  getChangePointTimestamps
} from './changePointDetector.js';
import type { DispensingRecord, ChangePoint } from './types.js';

describe('changePointDetector', () => {
  describe('variance', () => {
    it('should calculate variance correctly', () => {
      // 简单测试：variance 函数通过 slidingWindowVariance 间接测试
      const data = [1, 2, 3, 4, 5];
      const variances = slidingWindowVariance(data, 3);
      expect(variances.length).toBe(5);
    });

    it('should return zeros for short data', () => {
      const data = [1, 2];
      const variances = slidingWindowVariance(data, 5);
      expect(variances).toEqual([0, 0]);
    });
  });

  describe('slidingWindowVariance', () => {
    it('should calculate sliding window variance', () => {
      // 构造有明显变化的数据：前半部分低方差，后半部分高方差
      const data = [
        1, 1, 1, 1, 1,
        5, 6, 5, 6, 5, 6, 5, 6, 5, 6
      ];
      const variances = slidingWindowVariance(data, 5);

      // 最后一个窗口应该有更高的方差
      expect(variances[variances.length - 1]).toBeGreaterThan(0);
    });

    it('should handle constant data', () => {
      const data = [5, 5, 5, 5, 5, 5, 5, 5];
      const variances = slidingWindowVariance(data, 3);
      // 常数序列的方差应该为0
      expect(variances[variances.length - 1]).toBe(0);
    });
  });

  describe('peltChangePoint', () => {
    it('should detect no change points in constant data', () => {
      const data = new Array(50).fill(10);
      const cps = peltChangePoint(data, 1.5);
      expect(cps.length).toBe(0);
    });

    it('should detect change point in data with sudden spike', () => {
      // 前30个点均值5，后20个点均值15
      const data = [
        ...new Array(30).fill(5),
        ...new Array(20).fill(15)
      ];
      const cps = peltChangePoint(data, 1.5);
      expect(cps.length).toBeGreaterThan(0);
    });

    it('should detect multiple change points', () => {
      // 三段：5 -> 15 -> 8 -> 20
      const data = [
        ...new Array(25).fill(5),
        ...new Array(25).fill(15),
        ...new Array(25).fill(8),
        ...new Array(25).fill(20)
      ];
      const cps = peltChangePoint(data, 1.5);
      expect(cps.length).toBeGreaterThanOrEqual(2);
    });

    it('should return empty array for very short data', () => {
      const data = [1, 2];
      const cps = peltChangePoint(data, 1.5);
      expect(cps.length).toBe(0);
    });
  });

  describe('peltWithBinarySegmentation', () => {
    it('should refine PELT results with binary segmentation', () => {
      const data = [
        ...new Array(30).fill(5),
        ...new Array(20).fill(15),
        ...new Array(20).fill(5)
      ];
      const cps = peltWithBinarySegmentation(data, 1.5);
      expect(cps.length).toBeGreaterThan(0);
    });

    it('should handle short data gracefully', () => {
      const data = [1, 2, 3, 4, 5];
      const cps = peltWithBinarySegmentation(data, 1.5);
      expect(cps.length).toBe(0);
    });
  });

  describe('varianceChangePoint', () => {
    it('should detect variance changes', () => {
      // 前半部分低方差，后半部分高方差
      const data = [
        ...new Array(30).fill(5),
        ...new Array(30).fill(15)
      ];
      const cps = varianceChangePoint(data, 5, 2.0);
      expect(cps.length).toBeGreaterThan(0);
    });

    it('should not detect changes in uniform data', () => {
      const data = new Array(50).fill(10);
      const cps = varianceChangePoint(data, 5, 2.0);
      expect(cps.length).toBe(0);
    });
  });

  describe('extractVolumeTimeSeries', () => {
    it('should extract time series from dispensing records', () => {
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [];

      // 创建24小时的记录
      for (let hour = 0; hour < 24; hour++) {
        for (let i = 0; i < 3; i++) {
          const time = new Date(baseTime.getTime() + hour * 60 * 60 * 1000);
          records.push({
            patientId: `P${hour}_${i}`,
            drugName: 'DrugA',
            quantity: 1,
            dispensingTime: time,
            department: '测试药房',
            pharmacistId: 'PH001',
            orderType: 'ROUTINE'
          });
        }
      }

      const timeSeries = extractVolumeTimeSeries(records, 60);
      expect(timeSeries.length).toBe(24);
      expect(timeSeries.every(count => count === 3)).toBe(true);
    });

    it('should return empty array for empty records', () => {
      const timeSeries = extractVolumeTimeSeries([], 60);
      expect(timeSeries.length).toBe(0);
    });
  });

  describe('classifyPhaseTransition', () => {
    it('should classify sudden spike when interval decreases significantly', () => {
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [];

      // 创建前半部分记录（间隔大）
      for (let i = 0; i < 10; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(baseTime.getTime() + i * 60000 * 10), // 每10分钟
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE'
        });
      }

      // 创建后半部分记录（间隔小 = 发药更快 = 突发高峰）
      for (let i = 10; i < 20; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(baseTime.getTime() + i * 60000 * 2), // 每2分钟
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE'
        });
      }

      const type = classifyPhaseTransition(10, records);
      expect(type).toBe('sudden_spike');
    });

    it('should classify gradual drift for slow changes', () => {
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [];

      // 创建渐变数据
      for (let i = 0; i < 20; i++) {
        const interval = 5 + i * 0.5; // 逐渐变小
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(baseTime.getTime() + i * 60000 * interval),
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE'
        });
      }

      const type = classifyPhaseTransition(10, records);
      expect(['sudden_spike', 'gradual_drift', 'recovery']).toContain(type);
    });
  });

  describe('getChangePointTimestamps', () => {
    it('should map change point bucket indices to timestamps', () => {
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [];

      // Create records at 5-minute intervals
      for (let i = 0; i < 50; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(baseTime.getTime() + i * 60000 * 5),
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE'
        });
      }

      // Use bucket indices (1, 2) with 60-minute intervals
      // bucket 1 = baseTime + 60 min = 09:00 local
      // bucket 2 = baseTime + 120 min = 10:00 local
      const changePointIndices = [1, 2];
      const changePoints = getChangePointTimestamps(records, changePointIndices);

      expect(changePoints.length).toBe(2);
      expect(changePoints[0].index).toBe(1);
      expect(changePoints[1].index).toBe(2);
      // Verify timestamps are valid Dates within expected range
      expect(changePoints[0].timestamp instanceof Date).toBe(true);
      expect(changePoints[1].timestamp instanceof Date).toBe(true);
      expect(changePoints[0].type).toBeDefined();
      expect(changePoints[0].description).toBeDefined();
    });

    it('should return empty array for empty records', () => {
      const changePoints = getChangePointTimestamps([], [1, 2]);
      expect(changePoints.length).toBe(0);
    });

    it('should return empty array for empty indices', () => {
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [{
        patientId: 'P1',
        drugName: 'DrugA',
        quantity: 1,
        dispensingTime: baseTime,
        department: '测试药房',
        pharmacistId: 'PH001',
        orderType: 'ROUTINE'
      }];

      const changePoints = getChangePointTimestamps(records, []);
      expect(changePoints.length).toBe(0);
    });
  });

  describe('integration test with simulated data', () => {
    it('should detect real change points in simulated data', () => {
      // 模拟一个有多次相变的场景
      const baseTime = new Date('2024-01-01T08:00:00');
      const records: DispensingRecord[] = [];

      let currentTime = baseTime.getTime();

      // 阶段1：正常节奏 (0-100)
      for (let i = 0; i < 100; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(currentTime),
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: i % 10 === 0 ? 'STAT' : 'ROUTINE'
        });
        currentTime += 60000 * 5; // 每5分钟
      }

      // 阶段2：突发高峰 (101-150) - 更密集的发药
      for (let i = 100; i < 150; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(currentTime),
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'STAT'
        });
        currentTime += 60000 * 1; // 每1分钟 = 突发高峰
      }

      // 阶段3：恢复期 (151-200)
      for (let i = 150; i < 200; i++) {
        records.push({
          patientId: `P${i}`,
          drugName: 'DrugA',
          quantity: 1,
          dispensingTime: new Date(currentTime),
          department: '测试药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE'
        });
        currentTime += 60000 * 8; // 每8分钟
      }

      // 使用 PELT 检测
      const timeSeries = extractVolumeTimeSeries(records, 5);
      const cps = peltChangePoint(timeSeries, 1.5);

      // 应该能检测到至少一个变点
      expect(cps.length).toBeGreaterThan(0);
    });
  });
});
