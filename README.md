# 药房发药节奏心电图检测器

## 项目简介

药房发药节奏心电图检测器（Pharmacy Dispensing Rhythm Detector）是一款专为医院药房设计的智能分析工具。通过对发药时间戳数据进行深度分析，构建"发药心电图"，帮助药房管理者直观发现异常节奏模式，包括：

- **相变临界点**：发药节奏的突变时刻（如突发压力、系统故障）
- **班次异常**：某班次发药量异常偏高或偏低
- **突发压力**：特定时段发药量激增
- **节奏稳定性**：各科室发药的规律程度

## 功能列表

- CSV 格式发药数据解析
- 24 小时发药热力图（科室 × 小时）
- 科室节奏指纹雷达图
- 发药变点时间线检测
- STAT/常规处方比例分析
- 完整 HTML 可视化报告生成
- JSON 结构化结果输出
- 班次分类与统计分析

## 输入数据格式

### CSV 文件格式

```csv
patientId,drugName,quantity,dispensingTime,department,pharmacistId,orderType
P001,阿莫西林胶囊,12,2024-01-15 08:30:00,内科药房,U001,ROUTINE
P002,布洛芬片,6,2024-01-15 08:45:00,内科药房,U002,STAT
```

### 字段说明

| 字段 | 类型 | 说明 |
|------|------|------|
| patientId | string | 患者ID |
| drugName | string | 药品名称 |
| quantity | number | 数量 |
| dispensingTime | string | 发药时间（YYYY-MM-DD HH:mm:ss） |
| department | string | 科室名称 |
| pharmacistId | string | 药师ID |
| orderType | string | 处方类型（STAT/ROUTINE） |

## 输出说明

### HTML 报告

生成包含以下内容的交互式 HTML 报告：

1. **汇总卡片**：总发药量、总 STAT 比例、异常班次数、变点数量
2. **发药热力图**：24小时 × 科室的发药量分布
3. **节奏指纹雷达图**：各科室的多维节奏特征对比
4. **变点时间线**：发药频率曲线 + 变点标注
5. **STAT 比例分析**：各班次 STAT 处方占比

### JSON 格式

```json
{
  "summary": { "totalDispensing": 0, "statRatio": 0, "abnormalShifts": 0, "changePoints": 0 },
  "hourlyMatrix": { ... },
  "fingerprints": [ ... ],
  "changePoints": [ ... ],
  "shiftStats": [ ... ]
}
```

## 使用方法

### 安装

```bash
npm install
npm run build
```

### 基本用法

```bash
# 生成 HTML 报告
node dist/cli.js -i data/sample.csv -o data/report.html

# 生成 JSON 结果
node dist/cli.js -i data/sample.csv --format json

# 同时生成 HTML 和 JSON
node dist/cli.js -i data/sample.csv --format both

# 筛选特定科室
node dist/cli.js -i data/sample.csv -d 内科药房

# 调整变点检测灵敏度
node dist/cli.js -i data/sample.csv --sensitivity 2.0
```

### 参数说明

| 参数 | 缩写 | 说明 | 默认值 |
|------|------|------|--------|
| --input | -i | 输入 CSV 文件路径（必需） | - |
| --output | -o | 输出 HTML 报告路径 | stdout |
| --department | -d | 筛选特定科室 | 全部 |
| --sensitivity | - | 变点检测灵敏度 | 1.5 |
| --format | - | 输出格式（html/json/both） | html |

## 技术栈

- **Node.js / TypeScript**：命令行工具
- **ECharts 5**：可视化图表
- **csv-parse**：CSV 数据解析
- **commander**：命令行参数解析
- **PELT 算法**：变点检测

## 输出报告解读指南

### 热力图解读

热力图横轴为 24 小时（0:00–23:00），纵轴为各科室名称。颜色从**蓝色（低）→黄色（中）→红色（高）**表示发药量由少到多。

- **深红色区域**：发药高峰期，通常出现在上午 8–10 点和下午 14–16 点
- **深蓝色区域**：发药低谷期，通常为夜间 0–6 点
- **异常红色孤岛**：如急诊药房夜间突然出现高发药量，可能为突发情况

### 雷达图解读

雷达图每个轴代表一个节奏维度（0–100 分）：

| 维度 | 含义 | 高分说明 | 低分说明 |
|------|------|----------|----------|
| 节奏稳定性 | 发药间隔的一致性 | 各班次节奏规律 | 间隔忽长忽短 |
| 工作强度 | 日均发药量 | 发药任务繁重 | 发药任务轻松 |
| STAT 比例 | 紧急处方占比 | 急诊/危重患者多 | 以常规处方为主 |
| 峰值集中度 | 发药集中在高峰的程度 | 发药高度集中在几个时段 | 发药分布较均匀 |
| 夜间活跃度 | 夜班发药占比 | 夜班工作繁重 | 以白班为主 |

多科室对比时，可直观看出各药房的节奏特征差异，便于绩效管理和资源调配。

### 时间线解读

时间线折线图展示发药频率（每小时发药量）随时间的变化。红色散点标记检测到的**变点**：

- **变点类型**：
  - `sudden_spike`（突发尖峰）：发药量突然激增（如突发公共卫生事件）
  - `gradual_drift`（渐变漂移）：发药节奏缓慢变化（如季节性患者增加）
  - `recovery`（恢复）：从异常状态恢复正常节奏
- **dataZoom 交互**：可拖动底部滑块缩放时间范围，查看特定时段的详细变化

### STAT 比例饼图解读

饼图展示 STAT（紧急）处方与 ROUTINE（常规）处方的占比：

- STAT 比例过高（如 >30%）可能提示急诊压力大或病房紧急用药多
- 可结合时间线对比：某班次 STAT 比例异常时，该班次变点往往也较多

### 汇总卡片

| 指标 | 说明 | 异常参考值 |
|------|------|-----------|
| 总发药量 | 分析期间累计发药条数 | - |
| 总 STAT 比例 | STAT 处方占总处方比例 | >30% 为异常偏高 |
| 异常班次数 | STAT 比例或发药间隔异常的班次 | >20% 班次异常需关注 |
| 变点数量 | 检测到的节奏相变点总数 | 过多可能提示系统性问题 |

---

## 示例数据

项目附带了模拟示例数据（`data/sample.csv`），包含：

- 200 条记录
- 4 个科室（内科药房、外科药房、儿科药房、急诊药房）
- 14 天数据
- 多种异常场景：
  - 第 3 天急诊药房突发压力
  - 第 5 天夜班异常
  - 第 7 天 STAT 比例异常

## 项目结构

```
pharmacy-dispensing-rhythm-detector/
├── .gitignore
├── package.json
├── tsconfig.json
├── README.md
├── buymeacoffee.png
├── data/
│   └── sample.csv
└── src/
    ├── cli.ts           # 命令行入口
    ├── types.ts         # 类型定义
    ├── dataLoader.ts    # 数据加载
    ├── aggregator.ts    # 数据聚合
    ├── analyzer.ts      # 统计分析
    ├── changePoint.ts   # 变点检测
    ├── fingerprint.ts   # 节奏指纹
    └── visualizer.ts    # 可视化生成
```

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
