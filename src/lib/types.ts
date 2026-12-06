export type MedicationId = 'Tirzepatide' | 'Semaglutide' | 'Retatrutide' | 'Liraglutide';

export type LogoId = 'orbit' | 'drop' | 'rings';

export type ThemeMode = 'dark' | 'light' | 'system';

export interface UserAppearance {
  themeMode: ThemeMode;
  logoId: LogoId;
  accentColor: string;
  accentLightColor: string;
  accentName: string;
  phaseAnimation: 'aurora' | 'pulse' | 'minimal' | 'glow';
  celebrationsEnabled: boolean;
  celebrationStyle: 'fountain' | 'burst' | 'rain';
  hideImportCard: boolean;
}

export interface PredictionSettings {
  horizonMonths: number;
  alwaysShowTargetDate: boolean;
  bmiMilestones: boolean;
  percentMilestones: boolean;
  anniversaries: boolean;
  onederland: boolean;
  supplyEvents: boolean;
  pastEvents: boolean;
}

export interface ProgressConfig {
  order: string[];
  hidden: string[];
}

export interface AiConfig {
  provider: 'offline' | 'ollama' | 'openai' | 'gemini';
  baseUrl: string;
  model: string;
  apiKey: string;
}

export interface UserProfile {
  id: string;
  username: string;
  displayName: string;
  email: string;
  authProvider: 'local' | 'authelia';
  isAdmin: boolean;
  gender: string;
  ageRange: string;
  heightInches: number;
  startWeightLb: number | null;
  targetWeightLb: number | null;
  units: 'imperial' | 'metric';
  doseUnit: 'mg' | 'mL';
  medication: MedicationId;
  shotIntervalDays: number;
  weightTrackingStart: 'first_shot' | 'all_history';
  weeklyReportDay: number;
  doseColors: Record<string, Record<string, string>>;
  activeSites: string[];
  showNextSiteOnHome: boolean;
  countExpiredSupply: boolean;
  shotAssistantEnabled: boolean;
  appearance: UserAppearance;
  predictions: PredictionSettings;
  progressConfig: ProgressConfig;
  aiConfig: AiConfig;
  apiToken: string;
  createdAt: string;
}

export interface ShotLog {
  id: string;
  userId: string;
  loggedAt: string;
  medication: MedicationId;
  dosageMg: number;
  site: string;
  painLevel: number;
  notes: string;
  supplyId?: string | null;
  createdAt: string;
}

export interface DailyLog {
  id: string;
  userId: string;
  date: string;
  weightLb: number | null;
  source: 'manual' | 'apple_health' | 'import';
  hunger: number | null;
  foodNoise: number | null;
  cravings: number | null;
  sideEffects: string[];
  mood: number | null;
  energy: number | null;
  feelings: string[];
  stoolEase: number | null;
  bristolType: number | null;
  sleepQuality: number | null;
  sleepHours: number | null;
  notes: string;
  updatedAt: string;
}

export interface PrescriptionDoc {
  id: string;
  userId: string;
  label: string;
  medication: MedicationId;
  pharmacy: string;
  provider: string;
  fileName: string;
  originalName: string;
  createdAt: string;
}

export interface SupplyItem {
  id: string;
  userId: string;
  type: 'vial' | 'pen';
  medication: MedicationId;
  concentrationFormat: 'mg/mL' | 'mg/0.5mL';
  concentrationValue: number;
  amountFormat: 'mL' | 'mg';
  totalVolumeMl: number;
  totalMg: number;
  remainingMg: number;
  quantity: number;
  expiryDate: string;
  status: 'sealed' | 'open' | 'empty';
  blend: string;
  receivedDate: string;
  provider: string;
  pharmacy: string;
  lotNumber: string;
  cost: number | null;
  shipmentCost: number | null;
  shipmentVialCount: number;
  shipmentId: string;
  currency: string;
  prescriptionId: string | null;
  prescriptionFile: string;
  prescriptionName: string;
  labelImageFile: string;
  notes: string;
  createdAt: string;
}

export interface AuthContextInfo {
  autheliaEnabled: boolean;
  autheliaUser: string | null;
  multiUserAllowed: boolean;
  allowPublicRegistration: boolean;
  availableUsers: Array<{
    id: string;
    username: string;
    displayName: string;
    email: string;
    authProvider: 'local' | 'authelia';
    isAdmin: boolean;
    createdAt: string;
    shotsCount: number;
    logsCount: number;
  }>;
}

export interface BootstrapPayload {
  user: UserProfile;
  shots: ShotLog[];
  dailyLogs: DailyLog[];
  supplyItems: SupplyItem[];
  prescriptions: PrescriptionDoc[];
  auth: AuthContextInfo;
}
