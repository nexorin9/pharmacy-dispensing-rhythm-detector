/**
 * 药房发药记录数据结构
 */
export interface DispensingRecord {
  /** 患者ID */
  patientId: string;
  /** 药品名称 */
  drugName: string;
  /** 发药数量 */
  quantity: number;
  /** 发药时间（ISO格式） */
  dispensingTime: Date;
  /** 科室 */
  department: string;
  /** 药师ID */
  pharmacistId: string;
  /** 医嘱类型：STAT-立即执行，ROUTINE-常规 */
  orderType: 'STAT' | 'ROUTINE';
}

/**
 * 发药节奏特征
 */
export interface RhythmFeatures {
  /** 科室名称 */
  department: string;
  /** 每小时发药量 */
  hourlyVolume: number[];
  /** STAT比例 */
  statRatio: number;
  /** 平均发药间隔（秒） */
  avgInterval: number;
  /** 发药间隔标准差（秒） */
  intervalStdDev: number;
  /** 峰值时段（小时数组） */
  peakHours: number[];
}

/**
 * 班次类型
 */
export type ShiftType = 'day' | 'afternoon' | 'night';

/**
 * 班次统计数据
 */
export interface ShiftStats {
  shift: ShiftType;
  totalCount: number;
  statRatio: number;
  avgInterval: number;
  intervalStdDev: number;
}

/**
 * 异常班次
 */
export interface AbnormalShift {
  department: string;
  date: string;
  shift: ShiftType;
  statRatio: number;
  avgInterval: number;
}

/**
 * 变点类型
 */
export type ChangePointType = 'sudden_spike' | 'gradual_drift' | 'recovery';

/**
 * 变点信息
 */
export interface ChangePoint {
  index: number;
  timestamp: Date;
  type: ChangePointType;
  description: string;
}

/**
 * 每小时发药量数据结构
 */
export interface HourlyVolume {
  hour: number;
  count: number;
  department: string;
}

/**
 * 每小时矩阵（科室 x 小时）
 */
export interface HourlyMatrix {
  departments: string[];
  hours: number[];
  data: number[][];
}

/**
 * 归一化矩阵
 */
export interface NormalizedMatrix {
  departments: string[];
  hours: number[];
  data: number[][];
}

/**
 * 节奏指纹指标
 */
export interface RhythmMetrics {
  rhythmStability: number;
  workIntensity: number;
  statRatio: number;
  peakConcentration: number;
  nightActivity: number;
}

/**
 * 节奏指纹
 */
export interface RhythmFingerprint {
  department: string;
  metrics: RhythmMetrics;
}

/**
 * 报告数据（统一数据结构）
 */
export interface ReportData {
  records: DispensingRecord[];
  features: RhythmFeatures[];
  fingerprints: RhythmFingerprint[];
  changePoints: ChangePoint[];
  shiftStats: Map<string, ShiftStats[]>;
  abnormalShifts: AbnormalShift[];
  generatedAt: Date;
}

/**
 * 报告JSON格式
 */
export interface ReportJSON {
  summary: {
    totalRecords: number;
    totalDepartments: number;
    dateRange: { start: string; end: string };
    generatedAt: string;
  };
  features: RhythmFeatures[];
  fingerprints: RhythmFingerprint[];
  changePoints: SerializedChangePoint[];
  abnormalShifts: AbnormalShift[];
}

/**
 * 序列化的变点信息（JSON输出用）
 */
export interface SerializedChangePoint {
  index: number;
  timestamp: string;
  type: ChangePointType;
  description: string;
}
