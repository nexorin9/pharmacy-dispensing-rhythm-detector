import { describe, it, expect } from '@jest/globals';
import {
  generateHourlyHeatmapOption,
  generateNormalizedHeatmapOption,
  renderHeatmapToHTML,
  generateFingerprintRadarOption,
  renderRadarToHTML,
  generateChangePointTimelineOption,
  renderTimelineToHTML,
  generateStatRatioPieOption,
  renderPieToHTML,
  generateSummaryCards,
} from './visualizer.js';
import type { HourlyMatrix, NormalizedMatrix, RhythmFingerprint, ChangePoint, DispensingRecord } from './types.js';

describe('Visualizer Module', () => {
  describe('generateHourlyHeatmapOption', () => {
    it('should generate valid ECharts option for hourly heatmap', () => {
      const matrix: HourlyMatrix = {
        departments: ['内科药房', '外科药房'],
        hours: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
        data: [
          [1, 2, 1, 0, 0, 0, 1, 3, 5, 4, 3, 2, 1, 2, 3, 4, 5, 3, 2, 1, 1, 0, 0, 0],
          [0, 1, 0, 0, 0, 0, 0, 2, 3, 2, 2, 1, 0, 1, 2, 3, 2, 2, 1, 0, 0, 0, 0, 0],
        ],
      };

      const option = generateHourlyHeatmapOption(matrix);

      expect(option).toBeDefined();
      expect(option.series).toBeDefined();
      expect(Array.isArray(option.series)).toBe(true);
      expect((option.series as any[])[0].type).toBe('heatmap');
      expect(option.xAxis).toBeDefined();
      expect(option.yAxis).toBeDefined();
      expect(option.visualMap).toBeDefined();
    });

    it('should have correct data dimensions', () => {
      const matrix: HourlyMatrix = {
        departments: ['内科药房', '外科药房'],
        hours: Array.from({ length: 24 }, (_, i) => i),
        data: [
          new Array(24).fill(0).map((_, i) => i),
          new Array(24).fill(0).map((_, i) => 24 - i),
        ],
      };

      const option = generateHourlyHeatmapOption(matrix);
      const series = (option.series as any[])[0];

      // 2 departments * 24 hours = 48 data points
      expect(series.data.length).toBe(48);
    });
  });

  describe('generateNormalizedHeatmapOption', () => {
    it('should generate valid normalized heatmap option', () => {
      const matrix: NormalizedMatrix = {
        departments: ['内科药房'],
        hours: Array.from({ length: 24 }, (_, i) => i),
        data: [new Array(24).fill(0).map((_, i) => i / 24)],
      };

      const option = generateNormalizedHeatmapOption(matrix);

      expect(option).toBeDefined();
      expect(option.series).toBeDefined();
      expect((option.series as any[])[0].type).toBe('heatmap');
    });
  });

  describe('renderHeatmapToHTML', () => {
    it('should render valid HTML fragment', () => {
      const matrix: HourlyMatrix = {
        departments: ['内科药房'],
        hours: Array.from({ length: 24 }, (_, i) => i),
        data: [new Array(24).fill(1)],
      };

      const option = generateHourlyHeatmapOption(matrix);
      const html = renderHeatmapToHTML(option);

      expect(html).toContain('heatmap-container');
      expect(html).toContain('echarts');
      expect(html).toContain('https://cdn.jsdelivr.net/npm/echarts');
    });

    it('should contain chart initialization script', () => {
      const matrix: HourlyMatrix = {
        departments: ['测试科室'],
        hours: Array.from({ length: 24 }, (_, i) => i),
        data: [new Array(24).fill(0)],
      };

      const option = generateHourlyHeatmapOption(matrix);
      const html = renderHeatmapToHTML(option);

      expect(html).toContain('echarts.init');
      expect(html).toContain('chart.setOption');
    });
  });

  describe('generateFingerprintRadarOption', () => {
    it('should generate valid radar option', () => {
      const fingerprints: RhythmFingerprint[] = [
        {
          department: '内科药房',
          metrics: {
            rhythmStability: 85,
            workIntensity: 70,
            statRatio: 0.15,
            peakConcentration: 65,
            nightActivity: 20,
          },
        },
      ];

      const option = generateFingerprintRadarOption(fingerprints);

      expect(option).toBeDefined();
      expect(option.radar).toBeDefined();
      expect(option.series).toBeDefined();
      expect((option.series as any[])[0].type).toBe('radar');
    });
  });

  describe('generateChangePointTimelineOption', () => {
    it('should generate valid timeline option', () => {
      const records: DispensingRecord[] = [
        {
          patientId: 'P001',
          drugName: '阿莫西林',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T08:00:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'ROUTINE',
        },
        {
          patientId: 'P002',
          drugName: '布洛芬',
          quantity: 1,
          dispensingTime: new Date('2026-03-23T09:00:00'),
          department: '内科药房',
          pharmacistId: 'PH001',
          orderType: 'STAT',
        },
      ];

      const changePoints: ChangePoint[] = [
        {
          index: 0,
          timestamp: new Date('2026-03-23T08:30:00'),
          type: 'sudden_spike',
          description: '突发高峰',
        },
      ];

      const option = generateChangePointTimelineOption(records, changePoints);

      expect(option).toBeDefined();
      expect(option.series).toBeDefined();
      expect(Array.isArray(option.series)).toBe(true);
    });
  });

  describe('generateStatRatioPieOption', () => {
    it('should generate valid pie option', () => {
      const shiftStats = [
        { shift: 'day', statRatio: 0.1, totalCount: 100 },
        { shift: 'afternoon', statRatio: 0.15, totalCount: 80 },
        { shift: 'night', statRatio: 0.2, totalCount: 40 },
      ];

      const option = generateStatRatioPieOption(shiftStats);

      expect(option).toBeDefined();
      expect(option.series).toBeDefined();
      expect((option.series as any[])[0].type).toBe('pie');
    });
  });

  describe('generateSummaryCards', () => {
    it('should generate HTML cards with correct data', () => {
      const data = {
        totalRecords: 1000,
        totalStatRecords: 150,
        abnormalShiftCount: 3,
        changePointCount: 5,
        departmentCount: 4,
        dateRange: { start: '2026-03-01', end: '2026-03-07' },
      };

      const html = generateSummaryCards(data);

      expect(html).toContain('1000');
      expect(html).toContain('15.0%'); // STAT ratio
      expect(html).toContain('4'); // department count
      expect(html).toContain('5'); // change points
      expect(html).toContain('3'); // abnormal shifts
      expect(html).toContain('2026-03-01 ~ 2026-03-07');
    });
  });

  describe('renderRadarToHTML', () => {
    it('should render valid radar HTML fragment', () => {
      const fingerprints: RhythmFingerprint[] = [
        {
          department: '测试科室',
          metrics: {
            rhythmStability: 80,
            workIntensity: 60,
            statRatio: 0.2,
            peakConcentration: 70,
            nightActivity: 30,
          },
        },
      ];

      const option = generateFingerprintRadarOption(fingerprints);
      const html = renderRadarToHTML(option);

      expect(html).toContain('radar-container');
      expect(html).toContain('echarts');
    });
  });

  describe('renderTimelineToHTML', () => {
    it('should render valid timeline HTML fragment', () => {
      const records: DispensingRecord[] = [];
      const changePoints: ChangePoint[] = [];

      const option = generateChangePointTimelineOption(records, changePoints);
      const html = renderTimelineToHTML(option);

      expect(html).toContain('timeline-container');
      expect(html).toContain('echarts');
    });
  });

  describe('renderPieToHTML', () => {
    it('should render valid pie HTML fragment', () => {
      const shiftStats = [
        { shift: 'day', statRatio: 0.1, totalCount: 100 },
      ];

      const option = generateStatRatioPieOption(shiftStats);
      const html = renderPieToHTML(option);

      expect(html).toContain('pie-container');
      expect(html).toContain('echarts');
    });
  });
});
