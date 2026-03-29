/**
 * CLI 入口模块
 * 药房发药节奏心电图检测器命令行工具
 */

import { Command } from 'commander';
import { parseDispensingCSV, validateRecords } from './csvParser.js';
import { generateReportFromRecords, toReportJSON } from './reportGenerator.js';
import { writeFileSync, existsSync } from 'fs';
import type { ReportData, DispensingRecord, AbnormalShift } from './types.js';
import { generateFingerprintsFromRecords } from './fingerprintGenerator.js';
import { detectChangePoints } from './changePointDetector.js';
import { groupByDepartment, groupByShift } from './shiftAggregator.js';
import { calcStatRatio } from './statAnalyzer.js';
import { validateData, filterValidRecords, formatValidationMessages, isDataSufficient } from './dataValidator.js';

/**
 * 根据记录构建 ReportData 对象
 */
function buildReportData(records: DispensingRecord[], sensitivity: number): ReportData {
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

  return {
    records,
    features,
    fingerprints,
    changePoints,
    shiftStats: shiftStatsMap,
    abnormalShifts,
    generatedAt: new Date(),
  };
}

interface CLIOptions {
  input: string;
  output: string;
  department?: string;
  sensitivity: number;
  format: 'html' | 'json' | 'both';
}

async function main() {
  const program = new Command();

  program
    .name('pharmacy-rhythm-detector')
    .description('药房发药节奏心电图检测器 - 从发药时间戳中检测异常节奏模式')
    .version('1.0.0');

  program
    .requiredOption('-i, --input <path>', '输入CSV文件路径')
    .option('-o, --output <path>', '输出HTML报告路径（默认: report.html）', 'report.html')
    .option('-d, --department <name>', '筛选特定科室')
    .option('-s, --sensitivity <value>', '变点检测灵敏度（默认: 1.5）', '1.5')
    .option('-f, --format <type>', '输出格式: html,json,both（默认: html）', 'html');

  program.parse();

  const opts = program.opts();

  // Validate input file exists
  if (!existsSync(opts.input)) {
    console.error(`错误: 输入文件不存在 "${opts.input}"`);
    process.exit(1);
  }

  try {
    console.log('正在加载CSV数据...');
    const records = parseDispensingCSV(opts.input);
    console.log(`已加载 ${records.length} 条发药记录`);

    // 基础数据验证
    const basicValidation = validateRecords(records);
    if (!basicValidation.valid) {
      console.error('数据错误:', basicValidation.errors.join('; '));
      process.exit(1);
    }

    // 增强数据验证（边界情况、日期范围等）
    const enhancedValidation = validateData(records);
    if (!enhancedValidation.valid) {
      // 严重错误，终止执行
      console.error('【数据验证失败】');
      for (const msg of formatValidationMessages(enhancedValidation)) {
        console.error(msg);
      }
      process.exit(1);
    }

    // 输出警告信息
    if (enhancedValidation.warnings.length > 0) {
      console.warn('\n【数据警告】');
      for (const msg of formatValidationMessages(enhancedValidation)) {
        console.warn(msg);
      }
    }

    // 过滤无效记录（如空科室）
    const validRecords = filterValidRecords(records);
    if (validRecords.length < records.length) {
      console.log(`已过滤 ${records.length - validRecords.length} 条无效记录，剩余 ${validRecords.length} 条有效记录`);
    }

    // 检查数据是否足以进行分析
    const dataCheck = isDataSufficient(validRecords);
    if (!dataCheck.sufficient) {
      console.warn(`警告: ${dataCheck.message}，分析结果可能不准确`);
    }

    // Filter by department if specified
    const filteredRecords = opts.department
      ? validRecords.filter(r => r.department === opts.department)
      : validRecords;

    if (opts.department && filteredRecords.length === 0) {
      console.error(`错误: 未找到科室 "${opts.department}" 的记录`);
      console.log('可用科室:', [...new Set(validRecords.map(r => r.department))].join(', '));
      process.exit(1);
    }

    if (opts.department) {
      console.log(`已筛选科室: ${opts.department}，共 ${filteredRecords.length} 条记录`);
    }

    // Generate report
    console.log('正在生成分析报告...');
    const sensitivity = parseFloat(opts.sensitivity);

    // Build ReportData object
    const reportData = buildReportData(filteredRecords, sensitivity);

    const format = opts.format as 'html' | 'json' | 'both';

    if (format === 'json' || format === 'both') {
      // Generate JSON output
      const jsonOutput = toReportJSON(reportData);
      const jsonPath = format === 'both' ? opts.output.replace(/\.html?$/, '.json') : (format === 'json' ? opts.output.replace(/\.html?$/, '.json') : opts.output);
      writeFileSync(jsonPath, JSON.stringify(jsonOutput, null, 2), 'utf-8');
      console.log(`JSON报告已保存至: ${jsonPath}`);
    }

    if (format === 'html' || format === 'both') {
      // Generate HTML output
      const html = generateReportFromRecords(filteredRecords, sensitivity);
      const htmlPath = format === 'both' ? opts.output.replace(/\.json$/, '.html') : opts.output;
      writeFileSync(htmlPath, html, 'utf-8');
      console.log(`HTML报告已保存至: ${htmlPath}`);
    }

    console.log('分析完成！');
  } catch (error) {
    if (error instanceof Error) {
      if (error.message.includes('ENOENT')) {
        console.error(`错误: 输入文件不存在 "${opts.input}"`);
      } else if (error.message.includes('CSV')) {
        console.error(`数据解析错误: ${error.message}`);
      } else if (error.message.includes('empty') || error.message.includes('Empty')) {
        console.error(`数据错误: ${error.message}`);
      } else {
        console.error(`错误: ${error.message}`);
      }
    } else {
      console.error('未知错误:', error);
    }
    process.exit(1);
  }
}

main();