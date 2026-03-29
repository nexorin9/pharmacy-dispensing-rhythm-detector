/**
 * ECharts 可视化模块
 * 生成发药节奏的可视化图表
 */

import type { HourlyMatrix, NormalizedMatrix, RhythmFingerprint, ChangePoint, DispensingRecord } from './types.js';
import type { EChartsOption } from 'echarts';

// ECharts 类型声明
interface EChartsSeriesData {
  value: [number, number, number];
  itemStyle?: {
    color?: string;
  };
}

/**
 * 生成每小时发药量热力图的 ECharts 配置
 */
export function generateHourlyHeatmapOption(matrix: HourlyMatrix): EChartsOption {
  // 将矩阵数据转换为热力图所需的格式 [x, y, value]
  const seriesData: EChartsSeriesData[] = [];

  for (let deptIdx = 0; deptIdx < matrix.departments.length; deptIdx++) {
    for (let hourIdx = 0; hourIdx < 24; hourIdx++) {
      seriesData.push({
        value: [hourIdx, deptIdx, matrix.data[deptIdx][hourIdx]],
      });
    }
  }

  const option: EChartsOption = {
    tooltip: {
      position: 'top',
      formatter: (params: unknown) => {
        const p = params as { data: [number, number, number]; dataValue: number };
        const [hour, deptIdx, count] = p.data;
        const deptName = matrix.departments[deptIdx];
        return `<b>${deptName}</b><br/>` +
          `时间: ${hour.toString().padStart(2, '0')}:00 - ${hour.toString().padStart(2, '0')}:59<br/>` +
          `发药量: <b>${count}</b> 次`;
      },
    },
    grid: {
      left: '120',
      right: '80',
      top: '60',
      bottom: '60',
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`),
      splitArea: {
        show: true,
      },
      axisLabel: {
        interval: 0,
        rotate: 0,
        fontSize: 10,
      },
      name: '小时',
      nameLocation: 'middle',
      nameGap: 30,
    },
    yAxis: {
      type: 'category',
      data: matrix.departments,
      splitArea: {
        show: true,
      },
      axisLabel: {
        fontSize: 11,
      },
      name: '科室',
      nameLocation: 'middle',
      nameGap: 80,
    },
    visualMap: {
      min: 0,
      max: Math.max(...matrix.data.flat()),
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: '0',
      inRange: {
        color: ['#313695', '#4575b4', '#74add1', '#abd9e9', '#e0f3f8', '#fee090', '#fdae61', '#f46d43', '#d73027', '#a50026'],
      },
      textStyle: {
        color: '#333',
      },
    },
    dataZoom: [
      {
        type: 'slider',
        show: true,
        xAxisIndex: 0,
        start: 0,
        end: 100,
        bottom: '50',
      },
      {
        type: 'inside',
        xAxisIndex: 0,
        start: 0,
        end: 100,
      },
    ],
    series: [
      {
        name: '发药量',
        type: 'heatmap',
        data: seriesData,
        label: {
          show: true,
          fontSize: 9,
          formatter: (params: unknown) => {
            const p = params as { data: [number, number, number] };
            return p.data[2].toString();
          },
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
        itemStyle: {
          borderColor: '#fff',
          borderWidth: 1,
        },
      },
    ],
    title: {
      text: '24小时发药热力图',
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 'normal',
        color: '#333',
      },
    },
  };

  return option;
}

/**
 * 生成归一化热力图配置（用于比较）
 */
export function generateNormalizedHeatmapOption(matrix: NormalizedMatrix): EChartsOption {
  // 将矩阵数据转换为热力图所需的格式 [x, y, value]
  const seriesData: EChartsSeriesData[] = [];

  for (let deptIdx = 0; deptIdx < matrix.departments.length; deptIdx++) {
    for (let hourIdx = 0; hourIdx < 24; hourIdx++) {
      seriesData.push({
        value: [hourIdx, deptIdx, matrix.data[deptIdx][hourIdx]],
        itemStyle: {
          color: getHeatmapColor(matrix.data[deptIdx][hourIdx]),
        },
      });
    }
  }

  const option: EChartsOption = {
    tooltip: {
      position: 'top',
      formatter: (params: unknown) => {
        const p = params as { data: [number, number, number]; dataValue: number };
        const [hour, deptIdx, value] = p.data;
        const deptName = matrix.departments[deptIdx];
        return `<b>${deptName}</b><br/>` +
          `时间: ${hour.toString().padStart(2, '0')}:00 - ${hour.toString().padStart(2, '0')}:59<br/>` +
          `强度: <b>${(value * 100).toFixed(1)}%</b>`;
      },
    },
    grid: {
      left: '120',
      right: '80',
      top: '60',
      bottom: '60',
    },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, i) => `${i.toString().padStart(2, '0')}:00`),
      splitArea: {
        show: true,
      },
      axisLabel: {
        interval: 0,
        fontSize: 10,
      },
      name: '小时',
      nameLocation: 'middle',
      nameGap: 30,
    },
    yAxis: {
      type: 'category',
      data: matrix.departments,
      splitArea: {
        show: true,
      },
      axisLabel: {
        fontSize: 11,
      },
      name: '科室',
      nameLocation: 'middle',
      nameGap: 80,
    },
    visualMap: {
      min: 0,
      max: 1,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: '0',
      inRange: {
        color: ['#e0f3f8', '#abd9e9', '#74add1', '#4575b4', '#313695'],
      },
      textStyle: {
        color: '#333',
      },
    },
    dataZoom: [
      {
        type: 'slider',
        show: true,
        xAxisIndex: 0,
        start: 0,
        end: 100,
        bottom: '50',
      },
      {
        type: 'inside',
        xAxisIndex: 0,
        start: 0,
        end: 100,
      },
    ],
    series: [
      {
        name: '发药强度',
        type: 'heatmap',
        data: seriesData,
        label: {
          show: false,
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
        itemStyle: {
          borderColor: '#fff',
          borderWidth: 1,
        },
      },
    ],
    title: {
      text: '发药节奏归一化热力图',
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 'normal',
        color: '#333',
      },
    },
  };

  return option;
}

/**
 * 根据归一化值获取热力图颜色（蓝→黄→红）
 */
function getHeatmapColor(value: number): string {
  // 蓝: #313695, 蓝绿: #4575b4, 青: #74add1, 浅青: #abd9e9, 极浅青: #e0f3f8
  // 黄: #fee090, 橙: #fdae61, 红橙: #f46d43, 红: #d73027, 深红: #a50026
  const colors = [
    { stop: 0.0, color: '#313695' },
    { stop: 0.1, color: '#4575b4' },
    { stop: 0.2, color: '#74add1' },
    { stop: 0.3, color: '#abd9e9' },
    { stop: 0.4, color: '#e0f3f8' },
    { stop: 0.5, color: '#fee090' },
    { stop: 0.6, color: '#fdae61' },
    { stop: 0.7, color: '#f46d43' },
    { stop: 0.9, color: '#d73027' },
    { stop: 1.0, color: '#a50026' },
  ];

  for (let i = 0; i < colors.length - 1; i++) {
    if (value >= colors[i].stop && value <= colors[i + 1].stop) {
      const ratio = (value - colors[i].stop) / (colors[i + 1].stop - colors[i].stop);
      return interpolateColor(colors[i].color, colors[i + 1].color, ratio);
    }
  }

  return value < 0.5 ? '#313695' : '#a50026';
}

/**
 * 颜色插值
 */
function interpolateColor(color1: string, color2: string, ratio: number): string {
  const r1 = parseInt(color1.slice(1, 3), 16);
  const g1 = parseInt(color1.slice(3, 5), 16);
  const b1 = parseInt(color1.slice(5, 7), 16);

  const r2 = parseInt(color2.slice(1, 3), 16);
  const g2 = parseInt(color2.slice(3, 5), 16);
  const b2 = parseInt(color2.slice(5, 7), 16);

  const r = Math.round(r1 + (r2 - r1) * ratio);
  const g = Math.round(g1 + (g2 - g1) * ratio);
  const b = Math.round(b1 + (b2 - b1) * ratio);

  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * 将 ECharts 热力图配置渲染为 HTML 片段
 */
export function renderHeatmapToHTML(option: EChartsOption): string {
  const optionJson = JSON.stringify(option);

  return `<!-- ECharts 热力图容器 -->
<div id="heatmap-container" style="width: 100%; height: 400px; margin: 20px 0;"></div>

<!-- ECharts 库 -->
<script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>

<!-- 热力图渲染脚本 -->
<script>
(function() {
  var chart = echarts.init(document.getElementById('heatmap-container'));

  var option = ${optionJson};

  chart.setOption(option);

  // 响应窗口大小变化
  window.addEventListener('resize', function() {
    chart.resize();
  });
})();
</script>`;
}

/**
 * 生成节奏指纹雷达图的 ECharts 配置
 */
export function generateFingerprintRadarOption(fingerprints: RhythmFingerprint[]): EChartsOption {
  const indicatorData = fingerprints.map(fp => ({
    name: fp.department,
    max: 100,
  }));

  const seriesData = fingerprints.map(fp => ({
    name: fp.department,
    value: [
      fp.metrics.rhythmStability,
      fp.metrics.workIntensity,
      fp.metrics.statRatio * 100,
      fp.metrics.peakConcentration,
      fp.metrics.nightActivity,
    ],
  }));

  const option: EChartsOption = {
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { data: { name: string; value: number[] } };
        const metricNames = ['节奏稳定性', '工作强度', 'STAT比例', '峰值集中度', '夜班活跃度'];
        let result = `<b>${p.data.name}</b><br/>`;
        p.data.value.forEach((val, idx) => {
          result += `${metricNames[idx]}: <b>${val.toFixed(1)}</b><br/>`;
        });
        return result;
      },
    },
    legend: {
      data: fingerprints.map(fp => fp.department),
      bottom: 10,
      type: 'scroll',
    },
    radar: {
      indicator: [
        { name: '节奏稳定性', max: 100 },
        { name: '工作强度', max: 100 },
        { name: 'STAT比例', max: 100 },
        { name: '峰值集中度', max: 100 },
        { name: '夜班活跃度', max: 100 },
      ],
      shape: 'polygon',
      splitNumber: 5,
      axisName: {
        color: '#333',
        fontSize: 11,
      },
      splitLine: {
        lineStyle: {
          color: '#ddd',
        },
      },
      splitArea: {
        show: true,
        areaStyle: {
          color: ['#f8f8f8', '#f0f0f0', '#e8e8e8', '#e0e0e0', '#d8d8d8'],
        },
      },
    },
    series: [
      {
        type: 'radar',
        data: seriesData,
        emphasis: {
          lineStyle: {
            width: 4,
          },
        },
        lineStyle: {
          width: 2,
        },
        areaStyle: {
          opacity: 0.2,
        },
      },
    ],
    title: {
      text: '科室节奏指纹雷达图',
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 'normal',
        color: '#333',
      },
    },
  };

  return option;
}

/**
 * 将雷达图配置渲染为 HTML 片段
 */
export function renderRadarToHTML(option: EChartsOption): string {
  const optionJson = JSON.stringify(option);

  return `<!-- ECharts 雷达图容器 -->
<div id="radar-container" style="width: 100%; height: 500px; margin: 20px 0;"></div>

<!-- ECharts 库 -->
<script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>

<!-- 雷达图渲染脚本 -->
<script>
(function() {
  var chart = echarts.init(document.getElementById('radar-container'));

  var option = ${optionJson};

  chart.setOption(option);

  // 点击图例高亮对应科室
  chart.on('legendselectchanged', function(params) {
    var selected = params.selected;
    var option = chart.getOption();
    // 可根据需要添加高亮逻辑
  });

  window.addEventListener('resize', function() {
    chart.resize();
  });
})();
</script>`;
}

/**
 * 生成变点时间线的 ECharts 配置
 */
export function generateChangePointTimelineOption(
  records: DispensingRecord[],
  changePoints: ChangePoint[]
): EChartsOption {
  // 按小时聚合发药量
  const hourlyCounts = new Map<string, number>();

  for (const record of records) {
    const hourKey = record.dispensingTime.toISOString().slice(0, 13) + ':00:00Z';
    hourlyCounts.set(hourKey, (hourlyCounts.get(hourKey) || 0) + 1);
  }

  // 排序并创建时间线数据
  const sortedHours = Array.from(hourlyCounts.keys()).sort();
  const timeLineData = sortedHours.map(hour => hour.slice(0, 16).replace('T', ' '));
  const countData = sortedHours.map(hour => hourlyCounts.get(hour) || 0);

  // 变点数据
  const changePointData: { value: [number, number]; itemStyle: { color: string } }[] = [];
  for (const cp of changePoints) {
    const hourKey = cp.timestamp.toISOString().slice(0, 13) + ':00:00Z';
    const idx = sortedHours.indexOf(hourKey);
    if (idx >= 0) {
      let color = '#ff0000';
      if (cp.type === 'gradual_drift') color = '#ff7f00';
      else if (cp.type === 'recovery') color = '#00ff00';

      changePointData.push({
        value: [idx, countData[idx]],
        itemStyle: { color },
      });
    }
  }

  const option: EChartsOption = {
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const p = params as Array<{ dataIndex: number; data: [number, number] | number; seriesName: string; color: string }>;
        let result = `<b>${timeLineData[p[0].dataIndex]}</b><br/>`;
        for (const item of p) {
          if (item.seriesName === '变点' && Array.isArray(item.data)) {
            result += `<span style="color:${item.color}">●</span> ${item.seriesName}: <b>${(item.data as [number, number])[1]}</b> 次<br/>`;
          } else {
            result += `<span style="color:${item.color}">●</span> ${item.seriesName}: <b>${item.data}</b> 次<br/>`;
          }
        }
        return result;
      },
    },
    legend: {
      data: ['发药频率', '变点'],
      bottom: 10,
    },
    grid: {
      left: '60',
      right: '40',
      top: '60',
      bottom: '80',
    },
    xAxis: {
      type: 'category',
      data: timeLineData,
      axisLabel: {
        interval: Math.floor(timeLineData.length / 10),
        rotate: 45,
        fontSize: 9,
      },
      name: '时间',
      nameLocation: 'middle',
      nameGap: 40,
    },
    yAxis: {
      type: 'value',
      name: '发药次数',
      axisLabel: {
        fontSize: 10,
      },
    },
    dataZoom: [
      {
        type: 'slider',
        show: true,
        xAxisIndex: 0,
        start: 0,
        end: 100,
        bottom: '40',
      },
      {
        type: 'inside',
        xAxisIndex: 0,
        start: 0,
        end: 100,
      },
    ],
    series: [
      {
        name: '发药频率',
        type: 'line',
        data: countData,
        smooth: true,
        lineStyle: {
          width: 2,
          color: '#5470c6',
        },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0,
            y: 0,
            x2: 0,
            y2: 1,
            colorStops: [
              { offset: 0, color: 'rgba(84, 112, 198, 0.5)' },
              { offset: 1, color: 'rgba(84, 112, 198, 0.1)' },
            ],
          },
        },
        symbol: 'circle',
        symbolSize: 4,
      },
      {
        name: '变点',
        type: 'scatter',
        data: changePointData,
        symbolSize: 16,
        label: {
          show: true,
          position: 'top',
          formatter: (params: unknown) => {
            const p = params as { data: { itemStyle: { color: string } } };
            return '';
          },
          fontSize: 10,
        },
      },
    ],
    title: {
      text: '发药节奏变点时间线',
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 'normal',
        color: '#333',
      },
    },
  };

  return option;
}

/**
 * 将时间线配置渲染为 HTML 片段
 */
export function renderTimelineToHTML(option: EChartsOption): string {
  const optionJson = JSON.stringify(option);

  return `<!-- ECharts 时间线容器 -->
<div id="timeline-container" style="width: 100%; height: 400px; margin: 20px 0;"></div>

<!-- ECharts 库 -->
<script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>

<!-- 时间线渲染脚本 -->
<script>
(function() {
  var chart = echarts.init(document.getElementById('timeline-container'));

  var option = ${optionJson};

  chart.setOption(option);

  // 点击变点显示详情
  chart.on('click', function(params) {
    if (params.seriesName === '变点') {
      console.log('变点详情:', params.data);
    }
  });

  window.addEventListener('resize', function() {
    chart.resize();
  });
})();
</script>`;
}

/**
 * 生成 STAT 比例饼图的 ECharts 配置
 */
export function generateStatRatioPieOption(shiftStats: { shift: string; statRatio: number; totalCount: number }[]): EChartsOption {
  const pieData = shiftStats.map(stat => ({
    name: `${stat.shift}班 STAT ${(stat.statRatio * 100).toFixed(1)}%`,
    value: Math.round(stat.totalCount * stat.statRatio),
  }));

  const option: EChartsOption = {
    tooltip: {
      trigger: 'item',
      formatter: '{b}: {c} 次 ({d}%)',
    },
    legend: {
      orient: 'vertical',
      right: '10%',
      top: 'center',
      type: 'scroll',
    },
    series: [
      {
        name: 'STAT比例',
        type: 'pie',
        radius: ['40%', '70%'],
        center: ['35%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: {
          borderRadius: 6,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: true,
          formatter: '{b}\n{c}次',
          fontSize: 10,
        },
        emphasis: {
          label: {
            show: true,
            fontSize: 12,
            fontWeight: 'bold',
          },
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
        data: pieData,
      },
    ],
    title: {
      text: 'STAT vs ROUTINE 比例分布',
      left: 'center',
      top: 10,
      textStyle: {
        fontSize: 16,
        fontWeight: 'normal',
        color: '#333',
      },
    },
  };

  return option;
}

/**
 * 生成汇总统计卡片 HTML
 */
export function generateSummaryCards(data: {
  totalRecords: number;
  totalStatRecords: number;
  abnormalShiftCount: number;
  changePointCount: number;
  departmentCount: number;
  dateRange: { start: string; end: string };
}): string {
  const statRatio = data.totalRecords > 0
    ? ((data.totalStatRecords / data.totalRecords) * 100).toFixed(1)
    : '0.0';

  return `
<div class="summary-cards" style="display: flex; flex-wrap: wrap; gap: 16px; margin: 20px 0; justify-content: center;">
  <div class="card" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 20px; border-radius: 12px; min-width: 160px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 32px; font-weight: bold;">${data.totalRecords}</div>
    <div style="font-size: 12px; opacity: 0.9;">总发药量 (次)</div>
  </div>
  <div class="card" style="background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 20px; border-radius: 12px; min-width: 160px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 32px; font-weight: bold;">${statRatio}%</div>
    <div style="font-size: 12px; opacity: 0.9;">STAT 比例</div>
  </div>
  <div class="card" style="background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%); color: white; padding: 20px; border-radius: 12px; min-width: 160px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 32px; font-weight: bold;">${data.departmentCount}</div>
    <div style="font-size: 12px; opacity: 0.9;">分析科室数</div>
  </div>
  <div class="card" style="background: linear-gradient(135deg, #43e97b 0%, #38f9d7 100%); color: white; padding: 20px; border-radius: 12px; min-width: 160px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 32px; font-weight: bold;">${data.changePointCount}</div>
    <div style="font-size: 12px; opacity: 0.9;">检测到变点数</div>
  </div>
  <div class="card" style="background: linear-gradient(135deg, #fa709a 0%, #fee140 100%); color: white; padding: 20px; border-radius: 12px; min-width: 160px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 32px; font-weight: bold;">${data.abnormalShiftCount}</div>
    <div style="font-size: 12px; opacity: 0.9;">异常班次数</div>
  </div>
  <div class="card" style="background: linear-gradient(135deg, #a8edea 0%, #fed6e3 100%); color: #333; padding: 20px; border-radius: 12px; min-width: 200px; text-align: center; box-shadow: 0 4px 6px rgba(0,0,0,0.1);">
    <div style="font-size: 14px; font-weight: bold;">${data.dateRange.start} ~ ${data.dateRange.end}</div>
    <div style="font-size: 12px; opacity: 0.8;">数据时间范围</div>
  </div>
</div>`;
}

/**
 * 将饼图配置渲染为 HTML 片段
 */
export function renderPieToHTML(option: EChartsOption): string {
  const optionJson = JSON.stringify(option);

  return `<!-- ECharts 饼图容器 -->
<div id="pie-container" style="width: 100%; height: 400px; margin: 20px 0;"></div>

<!-- ECharts 库 -->
<script src="https://cdn.jsdelivr.net/npm/echarts@5.4.3/dist/echarts.min.js"></script>

<!-- 饼图渲染脚本 -->
<script>
(function() {
  var chart = echarts.init(document.getElementById('pie-container'));

  var option = ${optionJson};

  chart.setOption(option);

  window.addEventListener('resize', function() {
    chart.resize();
  });
})();
</script>`;
}

/**
 * 将统计卡片渲染为 HTML 片段
 */
export function renderCardsToHTML(cardsHTML: string): string {
  return cardsHTML;
}
