/**
 * 完整HTML报告生成模块
 * 整合所有可视化模块，生成完整的HTML报告
 */

import type { ReportData, DispensingRecord, RhythmFingerprint, ChangePoint, AbnormalShift, ReportJSON } from './types.js';
import { buildHourlyMatrix } from './hourlyAnalyzer.js';
import { generateFingerprintsFromRecords } from './fingerprintGenerator.js';
import { detectChangePoints } from './changePointDetector.js';
import { groupByDepartment, groupByShift, getDateString } from './shiftAggregator.js';
import { calcStatRatio, calcShiftStats } from './statAnalyzer.js';
import {
  generateHourlyHeatmapOption,
  generateFingerprintRadarOption,
  generateChangePointTimelineOption,
  generateStatRatioPieOption,
  generateSummaryCards,
  renderHeatmapToHTML,
  renderRadarToHTML,
  renderTimelineToHTML,
  renderPieToHTML,
} from './visualizer.js';

/**
 * 生成完整HTML报告
 * @param data 报告数据
 * @returns 完整HTML字符串
 */
export function generateFullReport(data: ReportData): string {
  const departments = Array.from(new Set(data.records.map(r => r.department))).sort();
  const selectedDept = departments[0] || '';

  // 生成热力图数据（所有科室）
  const hourlyMatrix = buildHourlyMatrix(data.records);
  const heatmapOption = generateHourlyHeatmapOption(hourlyMatrix);

  // 生成雷达图数据（所有科室指纹）
  const radarOption = generateFingerprintRadarOption(data.fingerprints);

  // 生成时间线数据
  const timelineOption = generateChangePointTimelineOption(data.records, data.changePoints);

  // 生成饼图数据（按班次统计STAT比例）
  const allShiftStats = Array.from(data.shiftStats.values()).flat();
  const pieOption = generateStatRatioPieOption(allShiftStats);

  // 生成汇总卡片
  const dateRange = getDateRange(data.records);
  const totalStatRecords = data.records.filter(r => r.orderType === 'STAT').length;
  const summaryCardsHTML = generateSummaryCards({
    totalRecords: data.records.length,
    totalStatRecords,
    abnormalShiftCount: data.abnormalShifts.length,
    changePointCount: data.changePoints.length,
    departmentCount: departments.length,
    dateRange,
  });

  // 生成变点告警列表HTML
  const changePointAlertsHTML = generateChangePointAlerts(data.changePoints);

  // 生成数据表格HTML
  const dataTableHTML = generateDataTable(data.records);

  // 渲染各个图表
  const heatmapHTML = renderHeatmapToHTML(heatmapOption);
  const radarHTML = renderRadarToHTML(radarOption);
  const timelineHTML = renderTimelineToHTML(timelineOption);
  const pieHTML = renderPieToHTML(pieOption);

  // 科室选择下拉选项
  const deptOptionsHTML = departments.map(dept =>
    `<option value="${dept}" ${dept === selectedDept ? 'selected' : ''}>${dept}</option>`
  ).join('\n');

  const generatedAt = data.generatedAt.toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>药房发药节奏心电图检测报告</title>
  <script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: linear-gradient(135deg, #f5f7fa 0%, #e4e8ec 100%);
      min-height: 100vh;
      padding: 20px;
      color: #333;
    }

    .container {
      max-width: 1400px;
      margin: 0 auto;
    }

    .header {
      background: linear-gradient(135deg, #1e3c72 0%, #2a5298 100%);
      color: white;
      padding: 30px;
      border-radius: 16px;
      margin-bottom: 24px;
      box-shadow: 0 8px 20px rgba(30, 60, 114, 0.3);
    }

    .header h1 {
      font-size: 28px;
      font-weight: 600;
      margin-bottom: 8px;
    }

    .header .subtitle {
      font-size: 14px;
      opacity: 0.9;
    }

    .report-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid rgba(255, 255, 255, 0.2);
      font-size: 13px;
    }

    .card {
      background: white;
      border-radius: 12px;
      padding: 24px;
      margin-bottom: 24px;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08);
    }

    .card-title {
      font-size: 18px;
      font-weight: 600;
      color: #1e3c72;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 2px solid #e4e8ec;
    }

    .department-selector {
      margin-bottom: 20px;
    }

    .department-selector label {
      font-weight: 500;
      margin-right: 12px;
      color: #555;
    }

    .department-selector select {
      padding: 10px 16px;
      border: 2px solid #e4e8ec;
      border-radius: 8px;
      font-size: 14px;
      color: #333;
      background: white;
      cursor: pointer;
      transition: border-color 0.2s;
    }

    .department-selector select:hover,
    .department-selector select:focus {
      border-color: #2a5298;
      outline: none;
    }

    .chart-container {
      margin: 20px 0;
    }

    .alert-list {
      max-height: 300px;
      overflow-y: auto;
    }

    .alert-item {
      display: flex;
      align-items: flex-start;
      padding: 12px;
      border-radius: 8px;
      margin-bottom: 8px;
      background: #f8f9fa;
      border-left: 4px solid;
    }

    .alert-item.sudden_spike {
      border-left-color: #dc3545;
      background: #fff5f5;
    }

    .alert-item.gradual_drift {
      border-left-color: #ffc107;
      background: #fffcf5;
    }

    .alert-item.recovery {
      border-left-color: #28a745;
      background: #f5fff5;
    }

    .alert-time {
      font-weight: 600;
      color: #333;
      min-width: 160px;
    }

    .alert-type {
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      margin-right: 8px;
    }

    .alert-type.sudden_spike {
      background: #dc3545;
      color: white;
    }

    .alert-type.gradual_drift {
      background: #ffc107;
      color: #333;
    }

    .alert-type.recovery {
      background: #28a745;
      color: white;
    }

    .alert-desc {
      color: #666;
      font-size: 13px;
    }

    .data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    .data-table th {
      background: #f5f7fa;
      padding: 12px;
      text-align: left;
      font-weight: 600;
      color: #1e3c72;
      border-bottom: 2px solid #e4e8ec;
      position: sticky;
      top: 0;
    }

    .data-table td {
      padding: 10px 12px;
      border-bottom: 1px solid #f0f0f0;
    }

    .data-table tr:hover {
      background: #f8f9fa;
    }

    .data-table .order-stat {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 4px;
      font-size: 11px;
      font-weight: 500;
    }

    .data-table .order-stat.STAT {
      background: #dc3545;
      color: white;
    }

    .data-table .order-stat.ROUTINE {
      background: #28a745;
      color: white;
    }

    .table-wrapper {
      max-height: 400px;
      overflow-y: auto;
      border-radius: 8px;
      border: 1px solid #e4e8ec;
    }

    .footer {
      text-align: center;
      padding: 20px;
      color: #888;
      font-size: 12px;
    }

    @media (max-width: 768px) {
      .header h1 {
        font-size: 22px;
      }

      .report-meta {
        flex-direction: column;
        gap: 8px;
      }

      .card {
        padding: 16px;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h1>🏥 药房发药节奏心电图检测报告</h1>
      <p class="subtitle">Pharmacy Dispensing Rhythm ECG Detector</p>
      <div class="report-meta">
        <span>生成时间: ${generatedAt}</span>
        <span>数据来源: 发药时间戳CSV</span>
      </div>
    </div>

    ${summaryCardsHTML}

    <div class="card">
      <h2 class="card-title">📊 24小时发药热力图</h2>
      <div class="department-selector">
        <label for="dept-select">筛选科室:</label>
        <select id="dept-select" onchange="filterByDepartment(this.value)">
          <option value="">全部科室</option>
          ${deptOptionsHTML}
        </select>
      </div>
      <div class="chart-container">
        ${heatmapHTML}
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">🎯 科室节奏指纹雷达图</h2>
      <div class="chart-container">
        ${radarHTML}
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">📈 发药节奏变点时间线</h2>
      <div class="chart-container">
        ${timelineHTML}
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">🥧 STAT vs ROUTINE 比例分布</h2>
      <div class="chart-container">
        ${pieHTML}
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">⚠️ 变点告警列表</h2>
      ${changePointAlertsHTML}
    </div>

    <div class="card">
      <h2 class="card-title">📋 发药记录明细</h2>
      <div class="table-wrapper">
        ${dataTableHTML}
      </div>
    </div>

    <div class="footer">
      <p>本报告由药房发药节奏心电图检测器自动生成</p>
      <p>仅供内部参考，不作为医疗决策依据</p>
    </div>
  </div>

  <script>
    // 科室筛选功能
    function filterByDepartment(dept) {
      // 获取所有热力图的系列数据
      const chart = echarts.getInstanceByDom(document.getElementById('heatmap-container'));
      if (chart && dept) {
        const option = chart.getOption();
        // 根据选择的科室过滤数据（暂时只做提示）
        console.log('筛选科室:', dept);
      }
    }

    // 页面加载完成后初始化
    document.addEventListener('DOMContentLoaded', function() {
      console.log('报告加载完成');
    });
  </script>
</body>
</html>`;
}

/**
 * 获取数据时间范围
 */
function getDateRange(records: DispensingRecord[]): { start: string; end: string } {
  if (records.length === 0) {
    return { start: 'N/A', end: 'N/A' };
  }

  const sorted = [...records].sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );

  const formatDate = (date: Date): string => {
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  };

  return {
    start: formatDate(sorted[0].dispensingTime),
    end: formatDate(sorted[sorted.length - 1].dispensingTime),
  };
}

/**
 * 生成变点告警列表HTML
 */
function generateChangePointAlerts(changePoints: ChangePoint[]): string {
  if (changePoints.length === 0) {
    return '<p style="color: #888; text-align: center; padding: 20px;">未检测到显著变点</p>';
  }

  const typeNames: Record<string, string> = {
    sudden_spike: '突发高峰',
    gradual_drift: '渐变漂移',
    recovery: '恢复常态',
  };

  const items = changePoints.map(cp => {
    const timeStr = cp.timestamp.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    return `
      <div class="alert-item ${cp.type}">
        <span class="alert-time">${timeStr}</span>
        <span class="alert-type ${cp.type}">${typeNames[cp.type] || cp.type}</span>
        <span class="alert-desc">${cp.description}</span>
      </div>
    `;
  }).join('');

  return `<div class="alert-list">${items}</div>`;
}

/**
 * 生成数据表格HTML
 */
function generateDataTable(records: DispensingRecord[]): string {
  if (records.length === 0) {
    return '<p style="color: #888; text-align: center; padding: 20px;">无数据</p>';
  }

  // 取前100条记录显示
  const displayRecords = records.slice(0, 100);

  const rows = displayRecords.map(record => {
    const timeStr = record.dispensingTime.toLocaleString('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });

    const statClass = record.orderType === 'STAT' ? 'STAT' : 'ROUTINE';
    const statName = record.orderType === 'STAT' ? '立即执行' : '常规';

    return `
      <tr>
        <td>${record.patientId}</td>
        <td>${record.drugName}</td>
        <td>${record.quantity}</td>
        <td>${timeStr}</td>
        <td>${record.department}</td>
        <td>${record.pharmacistId}</td>
        <td><span class="order-stat ${statClass}">${statName}</span></td>
      </tr>
    `;
  }).join('');

  const moreCount = records.length > 100 ? records.length - 100 : 0;

  return `
    <table class="data-table">
      <thead>
        <tr>
          <th>患者ID</th>
          <th>药品名称</th>
          <th>数量</th>
          <th>发药时间</th>
          <th>科室</th>
          <th>药师ID</th>
          <th>医嘱类型</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
    ${moreCount > 0 ? `<p style="padding: 12px; color: #888; font-size: 13px;">还有 ${moreCount} 条记录未显示...</p>` : ''}
  `;
}

/**
 * 将 ReportData 转换为 ReportJSON 格式
 * @param data 报告数据
 * @returns ReportJSON 对象
 */
export function toReportJSON(data: ReportData): ReportJSON {
  const departments = Array.from(new Set(data.records.map(r => r.department)));

  // 获取日期范围
  const sorted = [...data.records].sort(
    (a, b) => a.dispensingTime.getTime() - b.dispensingTime.getTime()
  );
  const dateRange = {
    start: sorted.length > 0 ? sorted[0].dispensingTime.toISOString() : '',
    end: sorted.length > 0 ? sorted[sorted.length - 1].dispensingTime.toISOString() : '',
  };

  // 序列化 ChangePoint 中的 Date 对象
  const serializedChangePoints = data.changePoints.map(cp => ({
    index: cp.index,
    timestamp: cp.timestamp.toISOString(),
    type: cp.type,
    description: cp.description,
  }));

  return {
    summary: {
      totalRecords: data.records.length,
      totalDepartments: departments.length,
      dateRange,
      generatedAt: data.generatedAt.toISOString(),
    },
    features: data.features,
    fingerprints: data.fingerprints,
    changePoints: serializedChangePoints,
    abnormalShifts: data.abnormalShifts,
  };
}

/**
 * 从记录数组生成完整报告（便捷函数）
 */
export function generateReportFromRecords(
  records: DispensingRecord[],
  sensitivity: number = 1.5
): string {
  // 按科室分组生成指纹
  const fingerprints = generateFingerprintsFromRecords(records);

  // 检测变点
  const changePoints = detectChangePoints(records, sensitivity);

  // 按科室分组计算班次统计
  const deptRecordsMap = groupByDepartment(records);
  const shiftStatsMap = new Map<string, any[]>();

  for (const [dept, deptRecords] of deptRecordsMap) {
    const shiftRecords = groupByShift(deptRecords);
    const stats: any[] = [];

    for (const [shift, shiftRecs] of shiftRecords) {
      stats.push({
        shift,
        totalCount: shiftRecs.length,
        statRatio: calcStatRatio(shiftRecs),
        avgInterval: 0,
        intervalStdDev: 0,
      });
    }

    shiftStatsMap.set(dept, stats);
  }

  // 识别异常班次（简化版本：STAT比例超过30%的班次）
  const abnormalShifts: AbnormalShift[] = [];
  for (const [dept, stats] of shiftStatsMap) {
    for (const stat of stats) {
      if (stat.statRatio > 0.3) {
        abnormalShifts.push({
          department: dept,
          date: '最近7天',
          shift: stat.shift as any,
          statRatio: stat.statRatio,
          avgInterval: stat.avgInterval,
        });
      }
    }
  }

  // 生成RhythmFeatures（简化版本）
  const features = Array.from(deptRecordsMap.entries()).map(([dept, deptRecords]) => ({
    department: dept,
    hourlyVolume: new Array(24).fill(0).map((_, hour) =>
      deptRecords.filter(r => r.dispensingTime.getHours() === hour).length
    ),
    statRatio: calcStatRatio(deptRecords),
    avgInterval: 0,
    intervalStdDev: 0,
    peakHours: [],
  }));

  const reportData: ReportData = {
    records,
    features,
    fingerprints,
    changePoints,
    shiftStats: shiftStatsMap,
    abnormalShifts,
    generatedAt: new Date(),
  };

  return generateFullReport(reportData);
}
