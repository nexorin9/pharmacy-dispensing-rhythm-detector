# Pharmacy Dispensing Rhythm Detector

## Project Overview

The Pharmacy Dispensing Rhythm Detector is an intelligent analysis tool designed specifically for hospital pharmacies. By conducting deep analysis of dispensing timestamp data, it constructs a "Dispensing ECG" to help pharmacy managers visually identify abnormal rhythm patterns, including:

- **Phase Transition Critical Points**: Moments when dispensing rhythm suddenly changes (e.g., sudden pressure, system failures)
- **Shift Anomalies**: Abnormally high or low dispensing volumes in certain shifts
- **Sudden Pressure Spikes**: Surge in dispensing volume during specific time periods
- **Rhythm Stability**: The regularity of dispensing patterns across departments

## Features

- CSV format dispensing data parsing
- 24-hour dispensing heatmap (department × hour)
- Department rhythm fingerprint radar chart
- Dispensing change point timeline detection
- STAT/Routine prescription ratio analysis
- Complete HTML visualization report generation
- JSON structured result output
- Shift classification and statistical analysis

## Input Data Format

### CSV File Format

```csv
patientId,drugName,quantity,dispensingTime,department,pharmacistId,orderType
P001,Amoxicillin Capsules,12,2024-01-15 08:30:00,Internal Medicine Pharmacy,U001,ROUTINE
P002,Ibuprofen Tablets,6,2024-01-15 08:45:00,Internal Medicine Pharmacy,U002,STAT
```

### Field Description

| Field | Type | Description |
|------|------|-------------|
| patientId | string | Patient ID |
| drugName | string | Medication name |
| quantity | number | Quantity |
| dispensingTime | string | Dispensing time (YYYY-MM-DD HH:mm:ss) |
| department | string | Department name |
| pharmacistId | string | Pharmacist ID |
| orderType | string | Prescription type (STAT/ROUTINE) |

## Output Description

### HTML Report

Generates an interactive HTML report containing:

1. **Summary Cards**: Total dispensing volume, total STAT ratio, abnormal shift count, change point count
2. **Dispensing Heatmap**: 24-hour × department dispensing volume distribution
3. **Rhythm Fingerprint Radar Chart**: Multi-dimensional rhythm characteristics comparison across departments
4. **Change Point Timeline**: Dispensing frequency curve with change point annotations
5. **STAT Ratio Analysis**: STAT prescription proportion by shift

### JSON Format

```json
{
  "summary": { "totalDispensing": 0, "statRatio": 0, "abnormalShifts": 0, "changePoints": 0 },
  "hourlyMatrix": { ... },
  "fingerprints": [ ... ],
  "changePoints": [ ... ],
  "shiftStats": [ ... ]
}
```

## Usage

### Installation

```bash
npm install
npm run build
```

### Basic Usage

```bash
# Generate HTML report
node dist/cli.js -i data/sample.csv -o data/report.html

# Generate JSON result
node dist/cli.js -i data/sample.csv --format json

# Generate both HTML and JSON
node dist/cli.js -i data/sample.csv --format both

# Filter by specific department
node dist/cli.js -i data/sample.csv -d 内科药房

# Adjust change point detection sensitivity
node dist/cli.js -i data/sample.csv --sensitivity 2.0
```

### Parameter Description

| Parameter | Abbreviation | Description | Default |
|------|------|------|--------|
| --input | -i | Input CSV file path (required) | - |
| --output | -o | Output HTML report path | stdout |
| --department | -d | Filter by specific department | all |
| --sensitivity | - | Change point detection sensitivity | 1.5 |
| --format | - | Output format (html/json/both) | html |

## Tech Stack

- **Node.js / TypeScript**: CLI tool
- **ECharts 5**: Visualization charts
- **csv-parse**: CSV data parsing
- **commander**: Command-line argument parsing
- **PELT Algorithm**: Change point detection

## Output Report Interpretation Guide

### Heatmap Interpretation

The heatmap's horizontal axis represents 24 hours (0:00–23:00), and the vertical axis represents department names. Colors range from **blue (low) → yellow (medium) → red (high)** indicating dispensing volume from low to high.

- **Deep red areas**: Peak dispensing periods, typically occurring at 8–10 AM and 2–4 PM
- **Deep blue areas**: Low dispensing periods, typically from 0–6 AM at night
- **Abnormal red islands**: If the emergency pharmacy suddenly shows high dispensing volume at night, it may indicate an emergency situation

### Radar Chart Interpretation

Each axis of the radar chart represents a rhythm dimension (0–100 score):

| Dimension | Meaning | High Score Indicates | Low Score Indicates |
|------|------|----------|----------|
| Rhythm Stability | Consistency of dispensing intervals | Regular rhythm across shifts | Intervals vary unpredictably |
| Work Intensity | Average daily dispensing volume | Heavy dispensing workload | Light dispensing workload |
| STAT Ratio | Proportion of urgent prescriptions | High emergency/critical patients | Primarily routine prescriptions |
| Peak Concentration | Degree of dispensing concentration at peak times | Highly concentrated in few time periods | More evenly distributed |
| Night Activity | Night shift dispensing proportion | Heavy night shift workload | Primarily day shift |

When comparing multiple departments, you can visually see the differences in rhythm characteristics, facilitating performance management and resource allocation.

### Timeline Interpretation

The timeline line chart shows how dispensing frequency (hourly dispensing volume) changes over time. Red dots mark detected **change points**:

- **Change Point Types**:
  - `sudden_spike`: Sudden surge in dispensing volume (e.g., public health emergency)
  - `gradual_drift`: Slow change in dispensing rhythm (e.g., seasonal patient increase)
  - `recovery`: Return to normal rhythm from abnormal state
- **dataZoom Interaction**: You can drag the slider at the bottom to zoom in/out of the time range and view detailed changes for specific periods

### STAT Ratio Pie Chart Interpretation

The pie chart shows the proportion of STAT (urgent) prescriptions versus ROUTINE prescriptions:

- A high STAT ratio (e.g., >30%) may indicate high emergency pressure or many urgent medications in wards
- Can be compared with the timeline: when a certain shift has an abnormal STAT ratio, that shift often has more change points

### Summary Cards

| Metric | Description | Abnormal Reference Value |
|------|------|-----------|
| Total Dispensing | Cumulative dispensing records during analysis period | - |
| Total STAT Ratio | STAT prescriptions as proportion of total prescriptions | >30% abnormally high |
| Abnormal Shifts | Shifts with abnormal STAT ratio or dispensing intervals | >20% abnormal shifts need attention |
| Change Points | Total number of rhythm phase transition points detected | Too many may indicate systemic issues |

---

## Sample Data

The project includes simulated sample data (`data/sample.csv`) containing:

- 200 records
- 4 departments (Internal Medicine Pharmacy, Surgery Pharmacy, Pediatrics Pharmacy, Emergency Pharmacy)
- 14 days of data
- Multiple abnormal scenarios:
  - Day 3: Emergency pharmacy sudden pressure
  - Day 5: Night shift anomaly
  - Day 7: Abnormal STAT ratio

## Project Structure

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
    ├── cli.ts           # CLI entry point
    ├── types.ts         # Type definitions
    ├── dataLoader.ts    # Data loading
    ├── aggregator.ts    # Data aggregation
    ├── analyzer.ts      # Statistical analysis
    ├── changePoint.ts   # Change point detection
    ├── fingerprint.ts   # Rhythm fingerprint
    └── visualizer.ts    # Visualization generation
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
