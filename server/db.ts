import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import {
  DEFAULT_ACTIVE_SITES,
  DEFAULT_DOSE_COLORS,
  DEFAULT_PROGRESS_ORDER
} from '../src/lib/clinical-data.js';
import type {
  DailyLog,
  MedicationId,
  PrescriptionDoc,
  ShotLog,
  SupplyItem,
  UserProfile
} from '../src/lib/types.js';

export const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.resolve(process.cwd(), 'data');

fs.mkdirSync(DATA_DIR, { recursive: true });

export const DB_PATH = path.join(DATA_DIR, 'dosecraft.db');
export const db = new DatabaseSync(DB_PATH);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL DEFAULT '',
    password_hash TEXT NOT NULL DEFAULT '',
    auth_provider TEXT NOT NULL DEFAULT 'local',
    is_admin INTEGER NOT NULL DEFAULT 0,
    api_token TEXT NOT NULL UNIQUE,
    settings_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS shots (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    logged_at TEXT NOT NULL,
    medication TEXT NOT NULL,
    dosage_mg REAL NOT NULL,
    site TEXT NOT NULL,
    pain_level INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    supply_id TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS daily_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    date TEXT NOT NULL,
    weight_lb REAL,
    source TEXT NOT NULL DEFAULT 'manual',
    hunger INTEGER,
    food_noise INTEGER,
    cravings INTEGER,
    side_effects_json TEXT NOT NULL DEFAULT '[]',
    mood INTEGER,
    energy INTEGER,
    feelings_json TEXT NOT NULL DEFAULT '[]',
    stool_ease INTEGER,
    bristol_type INTEGER,
    sleep_quality INTEGER,
    sleep_hours REAL,
    notes TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL,
    UNIQUE(user_id, date),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS supply_items (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    type TEXT NOT NULL DEFAULT 'vial',
    medication TEXT NOT NULL,
    concentration_format TEXT NOT NULL DEFAULT 'mg/mL',
    concentration_value REAL NOT NULL,
    amount_format TEXT NOT NULL DEFAULT 'mL',
    total_volume_ml REAL NOT NULL,
    total_mg REAL NOT NULL,
    remaining_mg REAL NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    expiry_date TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'sealed',
    blend TEXT NOT NULL DEFAULT '',
    received_date TEXT NOT NULL DEFAULT '',
    provider TEXT NOT NULL DEFAULT '',
    pharmacy TEXT NOT NULL DEFAULT '',
    lot_number TEXT NOT NULL DEFAULT '',
    cost REAL,
    shipment_cost REAL,
    shipment_vial_count INTEGER NOT NULL DEFAULT 1,
    shipment_id TEXT NOT NULL DEFAULT '',
    currency TEXT NOT NULL DEFAULT 'USD',
    prescription_id TEXT,
    prescription_file TEXT NOT NULL DEFAULT '',
    prescription_name TEXT NOT NULL DEFAULT '',
    label_image_file TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS prescriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    medication TEXT NOT NULL DEFAULT 'Tirzepatide',
    pharmacy TEXT NOT NULL DEFAULT '',
    provider TEXT NOT NULL DEFAULT '',
    file_name TEXT NOT NULL,
    original_name TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );
`);

// Migrate existing supply_items tables to include shipment, prescription, and vial label columns
const supplyColumns = db
  .prepare('PRAGMA table_info(supply_items)')
  .all() as unknown as Array<{ name: string }>;
if (!supplyColumns.some((c) => c.name === 'shipment_cost')) {
  db.exec('ALTER TABLE supply_items ADD COLUMN shipment_cost REAL');
}
if (!supplyColumns.some((c) => c.name === 'shipment_vial_count')) {
  db.exec('ALTER TABLE supply_items ADD COLUMN shipment_vial_count INTEGER NOT NULL DEFAULT 1');
}
if (!supplyColumns.some((c) => c.name === 'shipment_id')) {
  db.exec("ALTER TABLE supply_items ADD COLUMN shipment_id TEXT NOT NULL DEFAULT ''");
}
if (!supplyColumns.some((c) => c.name === 'prescription_id')) {
  db.exec('ALTER TABLE supply_items ADD COLUMN prescription_id TEXT');
}
if (!supplyColumns.some((c) => c.name === 'prescription_file')) {
  db.exec("ALTER TABLE supply_items ADD COLUMN prescription_file TEXT NOT NULL DEFAULT ''");
}
if (!supplyColumns.some((c) => c.name === 'prescription_name')) {
  db.exec("ALTER TABLE supply_items ADD COLUMN prescription_name TEXT NOT NULL DEFAULT ''");
}
if (!supplyColumns.some((c) => c.name === 'label_image_file')) {
  db.exec("ALTER TABLE supply_items ADD COLUMN label_image_file TEXT NOT NULL DEFAULT ''");
}

// Migrate existing databases to include is_admin and ensure first user is System Admin
const userColumns = db
  .prepare('PRAGMA table_info(users)')
  .all() as unknown as Array<{ name: string }>;
if (!userColumns.some((c) => c.name === 'is_admin')) {
  db.exec('ALTER TABLE users ADD COLUMN is_admin INTEGER NOT NULL DEFAULT 0');
}
const adminCountRow = db
  .prepare('SELECT COUNT(*) as count FROM users WHERE is_admin = 1')
  .get() as unknown as { count: number };
if (adminCountRow.count === 0) {
  db.exec(
    'UPDATE users SET is_admin = 1 WHERE id = (SELECT id FROM users ORDER BY created_at ASC LIMIT 1)'
  );
}

export interface UserSettingsBlob {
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
  appearance: UserProfile['appearance'];
  predictions: UserProfile['predictions'];
  progressConfig: UserProfile['progressConfig'];
  aiConfig: UserProfile['aiConfig'];
}

export function createDefaultSettings(): UserSettingsBlob {
  return {
    gender: 'Male',
    ageRange: '35–44',
    heightInches: 68,
    startWeightLb: null,
    targetWeightLb: 140,
    units: 'imperial',
    doseUnit: 'mg',
    medication: 'Tirzepatide',
    shotIntervalDays: 7,
    weightTrackingStart: 'first_shot',
    weeklyReportDay: 4,
    doseColors: structuredClone(DEFAULT_DOSE_COLORS),
    activeSites: [...DEFAULT_ACTIVE_SITES],
    showNextSiteOnHome: true,
    countExpiredSupply: false,
    shotAssistantEnabled: true,
    appearance: {
      themeMode: 'dark',
      logoId: 'orbit',
      accentColor: '#F97316',
      accentLightColor: '#FB7185',
      accentName: 'Solar Coral',
      phaseAnimation: 'aurora',
      celebrationsEnabled: true,
      celebrationStyle: 'fountain',
      hideImportCard: false
    },
    predictions: {
      horizonMonths: 12,
      alwaysShowTargetDate: true,
      bmiMilestones: true,
      percentMilestones: true,
      anniversaries: true,
      onederland: true,
      supplyEvents: true,
      pastEvents: true
    },
    progressConfig: {
      order: [...DEFAULT_PROGRESS_ORDER],
      hidden: []
    },
    aiConfig: {
      provider: 'offline',
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
      apiKey: ''
    }
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (!stored || !stored.includes(':')) return false;
  const [salt, original] = stored.split(':');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  const a = Buffer.from(original, 'hex');
  const b = Buffer.from(derived, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function generateToken(bytes = 24): string {
  return crypto.randomBytes(bytes).toString('hex');
}

interface RawUserRow {
  id: string;
  username: string;
  display_name: string;
  email: string;
  password_hash: string;
  auth_provider: 'local' | 'authelia';
  is_admin: number;
  api_token: string;
  settings_json: string;
  created_at: string;
}

export function mapUserRow(row: RawUserRow): UserProfile {
  const defaults = createDefaultSettings();
  let parsed: Partial<UserSettingsBlob> = {};
  try {
    parsed = JSON.parse(row.settings_json) as Partial<UserSettingsBlob>;
  } catch {
    parsed = {};
  }

  const migratedDoseColors: Record<string, Record<string, string>> = structuredClone(
    defaults.doseColors
  );
  if (parsed.doseColors) {
    for (const [med, map] of Object.entries(parsed.doseColors)) {
      migratedDoseColors[med] = { ...(migratedDoseColors[med] ?? {}) };
      for (const [doseKey, color] of Object.entries(map ?? {})) {
        const lower = (color || '').toLowerCase();
        if (lower !== '#52525b' && lower !== '#a1a1aa') {
          migratedDoseColors[med][doseKey] = color;
        }
      }
    }
  }

  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    email: row.email,
    authProvider: row.auth_provider,
    isAdmin: Boolean(row.is_admin),
    apiToken: row.api_token,
    createdAt: row.created_at,
    gender: parsed.gender ?? defaults.gender,
    ageRange: parsed.ageRange ?? defaults.ageRange,
    heightInches: parsed.heightInches ?? defaults.heightInches,
    startWeightLb:
      parsed.startWeightLb !== undefined ? parsed.startWeightLb : defaults.startWeightLb,
    targetWeightLb:
      parsed.targetWeightLb !== undefined ? parsed.targetWeightLb : defaults.targetWeightLb,
    units: parsed.units ?? defaults.units,
    doseUnit: parsed.doseUnit ?? defaults.doseUnit,
    medication: parsed.medication ?? defaults.medication,
    shotIntervalDays: parsed.shotIntervalDays ?? defaults.shotIntervalDays,
    weightTrackingStart: parsed.weightTrackingStart ?? defaults.weightTrackingStart,
    weeklyReportDay: parsed.weeklyReportDay ?? defaults.weeklyReportDay,
    doseColors: migratedDoseColors,
    activeSites: parsed.activeSites?.length ? parsed.activeSites : defaults.activeSites,
    showNextSiteOnHome: parsed.showNextSiteOnHome ?? defaults.showNextSiteOnHome,
    countExpiredSupply: parsed.countExpiredSupply ?? defaults.countExpiredSupply,
    shotAssistantEnabled: parsed.shotAssistantEnabled ?? defaults.shotAssistantEnabled,
    appearance: { ...defaults.appearance, ...(parsed.appearance ?? {}) },
    predictions: { ...defaults.predictions, ...(parsed.predictions ?? {}) },
    progressConfig: {
      order: parsed.progressConfig?.order?.length
        ? parsed.progressConfig.order
        : defaults.progressConfig.order,
      hidden: parsed.progressConfig?.hidden ?? defaults.progressConfig.hidden
    },
    aiConfig: { ...defaults.aiConfig, ...(parsed.aiConfig ?? {}) }
  };
}

export function getUserById(userId: string): UserProfile | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as unknown as RawUserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function getUserByUsername(username: string): (UserProfile & { passwordHash: string }) | null {
  const row = db.prepare('SELECT * FROM users WHERE lower(username) = lower(?)').get(username) as unknown as
    | RawUserRow
    | undefined;
  if (!row) return null;
  return { ...mapUserRow(row), passwordHash: row.password_hash };
}

export function getUserByApiToken(token: string): UserProfile | null {
  if (!token) return null;
  const row = db.prepare('SELECT * FROM users WHERE api_token = ?').get(token) as unknown as RawUserRow | undefined;
  return row ? mapUserRow(row) : null;
}

export function listAllUsers(): Array<{
  id: string;
  username: string;
  displayName: string;
  email: string;
  authProvider: 'local' | 'authelia';
  isAdmin: boolean;
  createdAt: string;
  shotsCount: number;
  logsCount: number;
}> {
  const rows = db
    .prepare(
      `SELECT
         u.id, u.username, u.display_name, u.email, u.auth_provider, u.is_admin, u.created_at,
         (SELECT COUNT(*) FROM shots s WHERE s.user_id = u.id) as shots_count,
         (SELECT COUNT(*) FROM daily_logs d WHERE d.user_id = u.id) as logs_count
       FROM users u
       ORDER BY u.created_at ASC`
    )
    .all() as unknown as Array<{
    id: string;
    username: string;
    display_name: string;
    email: string;
    auth_provider: 'local' | 'authelia';
    is_admin: number;
    created_at: string;
    shots_count: number;
    logs_count: number;
  }>;
  return rows.map((r) => ({
    id: r.id,
    username: r.username,
    displayName: r.display_name,
    email: r.email,
    authProvider: r.auth_provider,
    isAdmin: Boolean(r.is_admin),
    createdAt: r.created_at,
    shotsCount: r.shots_count,
    logsCount: r.logs_count
  }));
}

export function getShotsForUser(userId: string): ShotLog[] {
  const rows = db
    .prepare('SELECT * FROM shots WHERE user_id = ? ORDER BY logged_at DESC')
    .all(userId) as unknown as Array<{
    id: string;
    user_id: string;
    logged_at: string;
    medication: MedicationId;
    dosage_mg: number;
    site: string;
    pain_level: number;
    notes: string;
    supply_id: string | null;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    loggedAt: r.logged_at,
    medication: r.medication,
    dosageMg: r.dosage_mg,
    site: r.site,
    painLevel: r.pain_level,
    notes: r.notes,
    supplyId: r.supply_id,
    createdAt: r.created_at
  }));
}

export function getDailyLogsForUser(userId: string): DailyLog[] {
  const rows = db
    .prepare('SELECT * FROM daily_logs WHERE user_id = ? ORDER BY date DESC')
    .all(userId) as unknown as Array<{
    id: string;
    user_id: string;
    date: string;
    weight_lb: number | null;
    source: 'manual' | 'apple_health' | 'import';
    hunger: number | null;
    food_noise: number | null;
    cravings: number | null;
    side_effects_json: string;
    mood: number | null;
    energy: number | null;
    feelings_json: string;
    stool_ease: number | null;
    bristol_type: number | null;
    sleep_quality: number | null;
    sleep_hours: number | null;
    notes: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    date: r.date,
    weightLb: r.weight_lb,
    source: r.source,
    hunger: r.hunger,
    foodNoise: r.food_noise,
    cravings: r.cravings,
    sideEffects: JSON.parse(r.side_effects_json || '[]') as string[],
    mood: r.mood,
    energy: r.energy,
    feelings: JSON.parse(r.feelings_json || '[]') as string[],
    stoolEase: r.stool_ease,
    bristolType: r.bristol_type,
    sleepQuality: r.sleep_quality,
    sleepHours: r.sleep_hours,
    notes: r.notes,
    updatedAt: r.updated_at
  }));
}

export function getPrescriptionsForUser(userId: string): PrescriptionDoc[] {
  const rows = db
    .prepare('SELECT * FROM prescriptions WHERE user_id = ? ORDER BY created_at DESC')
    .all(userId) as unknown as Array<{
    id: string;
    user_id: string;
    label: string;
    medication: MedicationId;
    pharmacy: string;
    provider: string;
    file_name: string;
    original_name: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    label: r.label,
    medication: r.medication,
    pharmacy: r.pharmacy,
    provider: r.provider,
    fileName: r.file_name,
    originalName: r.original_name,
    createdAt: r.created_at
  }));
}

export function getSupplyItemsForUser(userId: string): SupplyItem[] {
  const rows = db
    .prepare(
      `SELECT s.*, p.file_name AS linked_rx_file, p.original_name AS linked_rx_name
       FROM supply_items s
       LEFT JOIN prescriptions p ON s.prescription_id = p.id
       WHERE s.user_id = ?
       ORDER BY s.expiry_date ASC, s.created_at DESC`
    )
    .all(userId) as unknown as Array<{
    id: string;
    user_id: string;
    type: 'vial' | 'pen';
    medication: MedicationId;
    concentration_format: 'mg/mL' | 'mg/0.5mL';
    concentration_value: number;
    amount_format: 'mL' | 'mg';
    total_volume_ml: number;
    total_mg: number;
    remaining_mg: number;
    quantity: number;
    expiry_date: string;
    status: 'sealed' | 'open' | 'empty';
    blend: string;
    received_date: string;
    provider: string;
    pharmacy: string;
    lot_number: string;
    cost: number | null;
    shipment_cost: number | null;
    shipment_vial_count: number | null;
    shipment_id: string | null;
    currency: string;
    prescription_id: string | null;
    prescription_file: string | null;
    prescription_name: string | null;
    linked_rx_file: string | null;
    linked_rx_name: string | null;
    label_image_file: string | null;
    notes: string;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    type: r.type,
    medication: r.medication,
    concentrationFormat: r.concentration_format,
    concentrationValue: r.concentration_value,
    amountFormat: r.amount_format,
    totalVolumeMl: r.total_volume_ml,
    totalMg: r.total_mg,
    remainingMg: r.remaining_mg,
    quantity: r.quantity,
    expiryDate: r.expiry_date,
    status: r.status,
    blend: r.blend,
    receivedDate: r.received_date,
    provider: r.provider,
    pharmacy: r.pharmacy,
    lotNumber: r.lot_number,
    cost: r.cost,
    shipmentCost: r.shipment_cost ?? r.cost ?? null,
    shipmentVialCount: Math.max(1, r.shipment_vial_count ?? r.quantity ?? 1),
    shipmentId: r.shipment_id || '',
    currency: r.currency,
    prescriptionId: r.prescription_id || null,
    prescriptionFile: r.linked_rx_file || r.prescription_file || '',
    prescriptionName: r.linked_rx_name || r.prescription_name || '',
    labelImageFile: r.label_image_file || '',
    notes: r.notes,
    createdAt: r.created_at
  }));
}

export function writeUserBackupSnapshot(userId: string): void {
  const user = getUserById(userId);
  if (!user) return;
  const payload = {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    app: 'DoseCraft',
    user: {
      ...user,
      apiToken: undefined,
      aiConfig: {
        ...user.aiConfig,
        apiKey: user.aiConfig.apiKey ? '[redacted]' : ''
      }
    },
    shots: getShotsForUser(userId),
    dailyLogs: getDailyLogsForUser(userId),
    supplyItems: getSupplyItemsForUser(userId)
  };

  const json = JSON.stringify(payload, null, 2);
  const safeUsername = user.username.replace(/[^a-zA-Z0-9_-]/g, '_');
  const userBackupPath = path.join(DATA_DIR, `backup-${safeUsername}.json`);
  const latestPath = path.join(DATA_DIR, 'latest-backup.json');

  for (const target of [userBackupPath, latestPath]) {
    const tmp = `${target}.tmp`;
    fs.writeFileSync(tmp, json, 'utf8');
    fs.renameSync(tmp, target);
  }
}

export function createUserRecord(params: {
  username: string;
  displayName?: string;
  email?: string;
  password?: string;
  authProvider?: 'local' | 'authelia';
  isAdmin?: boolean;
}): UserProfile {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const settings = createDefaultSettings();
  const apiToken = `dc_${generateToken(20)}`;
  const passwordHash = params.password ? hashPassword(params.password) : '';

  const countRow = db.prepare('SELECT COUNT(*) as count FROM users').get() as unknown as {
    count: number;
  };
  const isAdmin = params.isAdmin !== undefined ? params.isAdmin : countRow.count === 0;

  db.prepare(
    `INSERT INTO users (id, username, display_name, email, password_hash, auth_provider, is_admin, api_token, settings_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.username,
    params.displayName || params.username,
    params.email || '',
    passwordHash,
    params.authProvider || 'local',
    isAdmin ? 1 : 0,
    apiToken,
    JSON.stringify(settings),
    now
  );

  const user = getUserById(id)!;
  writeUserBackupSnapshot(id);
  return user;
}

export function seedInitialUserIfEmpty(): void {
  const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as unknown as { count: number };
  if (row.count > 0) return;

  const defaultUsername = (process.env.DEFAULT_ADMIN_USER || 'admin').trim() || 'admin';
  const defaultDisplayName = (process.env.DEFAULT_ADMIN_NAME || 'Admin').trim() || defaultUsername;
  const defaultEmail = (process.env.DEFAULT_ADMIN_EMAIL || `${defaultUsername}@dosecraft.local`).trim();

  const user = createUserRecord({
    username: defaultUsername,
    displayName: defaultDisplayName,
    email: defaultEmail,
    password: process.env.DEFAULT_ADMIN_PASSWORD || 'dosecraft',
    authProvider: 'local',
    isAdmin: true
  });

  const nowMs = Date.now();
  const initialShotIso = new Date(nowMs - 46 * 60 * 60 * 1000).toISOString();
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const nextYearExpiry = new Date(nowMs + 365 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  db.prepare(
    `INSERT INTO shots (id, user_id, logged_at, medication, dosage_mg, site, pain_level, notes, supply_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    initialShotIso,
    'Tirzepatide',
    2.5,
    'Abdomen: Upper Right',
    0,
    'Initial DoseCraft baseline shot',
    null,
    new Date(nowMs).toISOString()
  );

  db.prepare(
    `INSERT INTO daily_logs (id, user_id, date, weight_lb, source, hunger, food_noise, cravings, side_effects_json, mood, energy, feelings_json, stool_ease, bristol_type, sleep_quality, sleep_hours, notes, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    todayIso,
    190,
    'manual',
    1,
    1,
    1,
    JSON.stringify(['None']),
    3,
    2,
    JSON.stringify(['Balanced']),
    null,
    null,
    null,
    null,
    '',
    new Date(nowMs).toISOString()
  );

  db.prepare(
    `INSERT INTO supply_items (id, user_id, type, medication, concentration_format, concentration_value, amount_format, total_volume_ml, total_mg, remaining_mg, quantity, expiry_date, status, blend, received_date, provider, pharmacy, lot_number, cost, currency, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    user.id,
    'vial',
    'Tirzepatide',
    'mg/mL',
    17,
    'mL',
    3,
    51,
    51,
    1,
    nextYearExpiry,
    'sealed',
    '',
    todayIso,
    '',
    '',
    '',
    null,
    'USD',
    '',
    new Date(nowMs).toISOString()
  );

  writeUserBackupSnapshot(user.id);
}

export function loadSampleJourneyForUser(userId: string): void {
  const nowMs = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  db.prepare('DELETE FROM shots WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM daily_logs WHERE user_id = ?').run(userId);
  db.prepare('DELETE FROM supply_items WHERE user_id = ?').run(userId);

  const user = getUserById(userId);
  if (user) {
    const nextSettings: UserSettingsBlob = {
      ...user,
      startWeightLb: 210,
      targetWeightLb: 165
    };
    db.prepare('UPDATE users SET settings_json = ? WHERE id = ?').run(JSON.stringify(nextSettings), userId);
  }

  const sites = DEFAULT_ACTIVE_SITES;
  const doses = [2.5, 2.5, 2.5, 2.5, 5, 5, 5, 5, 6.8, 6.8, 6.8, 6.8];

  // 12 weekly shots ending ~46h ago
  for (let i = 0; i < 12; i++) {
    const weeksAgo = 11 - i;
    const shotMs = nowMs - 46 * 3600 * 1000 - weeksAgo * 7 * dayMs;
    db.prepare(
      `INSERT INTO shots (id, user_id, logged_at, medication, dosage_mg, site, pain_level, notes, supply_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      userId,
      new Date(shotMs).toISOString(),
      'Tirzepatide',
      doses[i],
      sites[i % sites.length],
      i % 4 === 0 ? 1 : 0,
      i === 4 ? 'Titrated to 5 mg' : i === 8 ? 'Moved to 6.8 mg custom vial dose' : '',
      null,
      new Date(shotMs).toISOString()
    );
  }

  // Weight & check-in entries every 2-3 days over 80 days (210 lb -> 186.4 lb)
  const effectPool = [
    ['Abdominal pain:Low', 'Belching:High', 'Vomiting:Low'],
    ['Nausea:Low', 'Fatigue:Medium'],
    ['Appetite loss:Low'],
    ['Bloating:Medium', 'Belching:Low'],
    ['Diarrhea:Low']
  ];
  const feelingPool = [
    ['Balanced', 'Focused', 'Confident'],
    ['Calm', 'Craving-Free'],
    ['Energetic', 'Happy', 'Motivated'],
    ['Balanced', 'Irritable'],
    ['Anxious', 'Obsessive']
  ];
  for (let d = 78; d >= 0; d -= 3) {
    const progress = (78 - d) / 78;
    const wobble = Math.sin(d * 0.7) * 0.6;
    const weight = Math.round((210 - progress * 23.6 + wobble) * 10) / 10;
    const dateIso = new Date(nowMs - d * dayMs).toISOString().slice(0, 10);
    const cycleDay = (78 - d) % 7;
    const hunger = cycleDay <= 3 ? 1 : cycleDay <= 5 ? 2 : 3;
    const foodNoise = cycleDay <= 4 ? 1 : 2;
    const cravings = cycleDay <= 4 ? 1 : 2;
    const sideEff =
      cycleDay === 2 || d <= 3
        ? effectPool[Math.floor(d / 3) % effectPool.length]
        : ['None'];
    const mood = progress > 0.4 ? 4 : 3;
    const energy = cycleDay === 2 ? 2 : 4;

    db.prepare(
      `INSERT INTO daily_logs (id, user_id, date, weight_lb, source, hunger, food_noise, cravings, side_effects_json, mood, energy, feelings_json, stool_ease, bristol_type, sleep_quality, sleep_hours, notes, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      userId,
      dateIso,
      weight,
      d % 9 === 0 ? 'apple_health' : 'manual',
      hunger,
      foodNoise,
      cravings,
      JSON.stringify(sideEff),
      mood,
      energy,
      JSON.stringify(feelingPool[d % feelingPool.length]),
      2,
      4,
      4,
      7.5,
      '',
      new Date(nowMs - d * dayMs).toISOString()
    );
  }

  // Open + Sealed supply vials
  const openExpiry = new Date(nowMs + 28 * dayMs).toISOString().slice(0, 10);
  const sealedExpiry = new Date(nowMs + 365 * dayMs).toISOString().slice(0, 10);
  db.prepare(
    `INSERT INTO supply_items (id, user_id, type, medication, concentration_format, concentration_value, amount_format, total_volume_ml, total_mg, remaining_mg, quantity, expiry_date, status, blend, received_date, provider, pharmacy, lot_number, cost, currency, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    'vial',
    'Tirzepatide',
    'mg/mL',
    17,
    'mL',
    3,
    51,
    23.8,
    1,
    openExpiry,
    'open',
    'Tirzepatide + B12',
    new Date(nowMs - 25 * dayMs).toISOString().slice(0, 10),
    'Telehealth Rx',
    'Empower Pharmacy',
    'EMP-2026-88',
    299,
    'USD',
    'Active vial in fridge',
    new Date(nowMs - 25 * dayMs).toISOString()
  );

  db.prepare(
    `INSERT INTO supply_items (id, user_id, type, medication, concentration_format, concentration_value, amount_format, total_volume_ml, total_mg, remaining_mg, quantity, expiry_date, status, blend, received_date, provider, pharmacy, lot_number, cost, currency, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    userId,
    'vial',
    'Tirzepatide',
    'mg/mL',
    17,
    'mL',
    3,
    51,
    51,
    1,
    sealedExpiry,
    'sealed',
    'Tirzepatide + B12',
    new Date(nowMs - 5 * dayMs).toISOString().slice(0, 10),
    'Telehealth Rx',
    'Empower Pharmacy',
    'EMP-2026-99',
    299,
    'USD',
    'Backup sealed stock',
    new Date(nowMs - 5 * dayMs).toISOString()
  );

  writeUserBackupSnapshot(userId);
}
