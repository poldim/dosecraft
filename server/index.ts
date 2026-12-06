import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import {
  AUTH_TRUST_PROXY_HEADERS,
  type AuthedRequest,
  SESSION_COOKIE_NAME,
  createSessionForUser,
  parseCookies,
  requireAdmin,
  requireAuth,
  resolveAutheliaUser,
  resolveOptionalUser,
  setSessionCookie
} from './auth.js';
import {
  DATA_DIR,
  DB_PATH,
  type UserSettingsBlob,
  createUserRecord,
  db,
  generateToken,
  getDailyLogsForUser,
  getPrescriptionsForUser,
  getShotsForUser,
  getSupplyItemsForUser,
  getUserByApiToken,
  getUserById,
  getUserByUsername,
  hashPassword,
  listAllUsers,
  loadSampleJourneyForUser,
  seedInitialUserIfEmpty,
  verifyPassword,
  writeUserBackupSnapshot
} from './db.js';
import { WISDOM_LIBRARY } from '../src/lib/clinical-data.js';
import { kgToLb } from '../src/lib/pk-engine.js';
import type { BootstrapPayload, DailyLog, MedicationId, ShotLog, SupplyItem } from '../src/lib/types.js';

seedInitialUserIfEmpty();

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ALLOW_PUBLIC_REGISTRATION = process.env.ALLOW_PUBLIC_REGISTRATION === 'true';

app.use(express.json({ limit: '15mb' }));
app.set('trust proxy', AUTH_TRUST_PROXY_HEADERS);

function buildBootstrap(userId: string, req: AuthedRequest): BootstrapPayload {
  const user = getUserById(userId)!;
  const autheliaHeaderUser = AUTH_TRUST_PROXY_HEADERS
    ? resolveAutheliaUser(req)?.username ?? null
    : null;

  return {
    user,
    shots: getShotsForUser(userId),
    dailyLogs: getDailyLogsForUser(userId),
    supplyItems: getSupplyItemsForUser(userId),
    prescriptions: getPrescriptionsForUser(userId),
    auth: {
      autheliaEnabled: AUTH_TRUST_PROXY_HEADERS,
      autheliaUser: autheliaHeaderUser,
      multiUserAllowed: true,
      allowPublicRegistration: ALLOW_PUBLIC_REGISTRATION,
      availableUsers: listAllUsers()
    }
  };
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    app: 'DoseCraft',
    dbPath: DB_PATH,
    dataDir: DATA_DIR,
    autheliaTrustHeaders: AUTH_TRUST_PROXY_HEADERS,
    timestamp: new Date().toISOString()
  });
});

// Auth routes
app.get('/api/auth/status', (req: Request, res: Response) => {
  const authelia = resolveAutheliaUser(req);
  const users = listAllUsers();
  res.json({
    autheliaEnabled: AUTH_TRUST_PROXY_HEADERS,
    autheliaUser: authelia?.username ?? null,
    allowPublicRegistration: ALLOW_PUBLIC_REGISTRATION,
    userCount: users.length
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { username, password } = req.body as { username?: string; password?: string };
  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const found = getUserByUsername(username.trim());
  if (!found || !verifyPassword(password, found.passwordHash)) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  const token = createSessionForUser(found.id);
  res.clearCookie('dosecraft_logged_out', { path: '/' });
  setSessionCookie(res, token);
  res.json({ ok: true, user: getUserById(found.id) });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM users').get() as unknown as {
    count: number;
  };
  if (countRow.count > 0 && !ALLOW_PUBLIC_REGISTRATION) {
    const caller = resolveOptionalUser(req);
    if (!caller?.user.isAdmin) {
      res.status(403).json({
        error: 'Public registration is disabled. Only a system administrator can create new users.'
      });
      return;
    }
  }

  const { username, displayName, email, password } = req.body as {
    username?: string;
    displayName?: string;
    email?: string;
    password?: string;
  };
  if (!username || !password || username.trim().length < 2 || password.length < 4) {
    res.status(400).json({ error: 'Username (>=2 chars) and password (>=4 chars) are required' });
    return;
  }

  const cleanUsername = username.trim().toLowerCase();
  if (getUserByUsername(cleanUsername)) {
    res.status(409).json({ error: 'Username already exists' });
    return;
  }

  const created = createUserRecord({
    username: cleanUsername,
    displayName: displayName?.trim() || username.trim(),
    email: email?.trim() || '',
    password,
    authProvider: 'local'
  });

  const token = createSessionForUser(created.id);
  res.clearCookie('dosecraft_logged_out', { path: '/' });
  setSessionCookie(res, token);
  res.status(201).json({ ok: true, user: created });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { currentPassword, newPassword } = req.body as {
    currentPassword?: string;
    newPassword?: string;
  };
  if (!newPassword || newPassword.length < 4) {
    res.status(400).json({ error: 'New password must be at least 4 characters' });
    return;
  }
  const fullUser = getUserByUsername(user.username);
  if (fullUser?.passwordHash && (!currentPassword || !verifyPassword(currentPassword, fullUser.passwordHash))) {
    res.status(401).json({ error: 'Current password is incorrect' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), user.id);
  res.json({ ok: true });
});

// Admin-only User Management routes
app.post('/api/admin/users', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { username, displayName, email, password, isAdmin } = req.body as {
    username?: string;
    displayName?: string;
    email?: string;
    password?: string;
    isAdmin?: boolean;
  };
  if (!username || !password || username.trim().length < 2 || password.length < 4) {
    res.status(400).json({ error: 'Username (>=2 chars) and password (>=4 chars) are required' });
    return;
  }
  const cleanUsername = username.trim().toLowerCase();
  if (getUserByUsername(cleanUsername)) {
    res.status(409).json({ error: 'Username already exists' });
    return;
  }
  const created = createUserRecord({
    username: cleanUsername,
    displayName: displayName?.trim() || username.trim(),
    email: email?.trim() || '',
    password,
    authProvider: 'local',
    isAdmin: Boolean(isAdmin)
  });
  res.status(201).json({ createdUser: created, bootstrap: buildBootstrap(req.currentUser!.id, req) });
});

app.put('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const targetId = String(req.params.id);
  const existing = getUserById(targetId);
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  const { displayName, email, isAdmin, password } = req.body as {
    displayName?: string;
    email?: string;
    isAdmin?: boolean;
    password?: string;
  };

  if (isAdmin === false && existing.isAdmin) {
    const adminCount = db
      .prepare('SELECT COUNT(*) as count FROM users WHERE is_admin = 1')
      .get() as unknown as { count: number };
    if (adminCount.count <= 1) {
      res.status(400).json({ error: 'Cannot remove admin privileges from the last system admin' });
      return;
    }
  }

  if (password && password.length < 4) {
    res.status(400).json({ error: 'Password must be at least 4 characters' });
    return;
  }

  db.prepare(
    'UPDATE users SET display_name = ?, email = ?, is_admin = ? WHERE id = ?'
  ).run(
    displayName !== undefined ? displayName.trim() || existing.displayName : existing.displayName,
    email !== undefined ? email.trim() : existing.email,
    isAdmin !== undefined ? (isAdmin ? 1 : 0) : existing.isAdmin ? 1 : 0,
    targetId
  );

  if (password) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), targetId);
  }

  writeUserBackupSnapshot(targetId);
  res.json(buildBootstrap(req.currentUser!.id, req));
});

app.delete('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res: Response) => {
  const targetId = String(req.params.id);
  if (targetId === req.currentUser!.id) {
    res.status(400).json({ error: 'You cannot delete your own currently active account' });
    return;
  }
  const existing = getUserById(targetId);
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (existing.isAdmin) {
    const adminCount = db
      .prepare('SELECT COUNT(*) as count FROM users WHERE is_admin = 1')
      .get() as unknown as { count: number };
    if (adminCount.count <= 1) {
      res.status(400).json({ error: 'Cannot delete the last remaining system admin' });
      return;
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(targetId);
  res.json(buildBootstrap(req.currentUser!.id, req));
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const cookies = parseCookies(req.headers.cookie);
  const token = cookies[SESSION_COOKIE_NAME];
  if (token) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.cookie('dosecraft_logged_out', '1', { httpOnly: true, sameSite: 'lax', path: '/' });
  res.json({ ok: true });
});

app.post('/api/auth/regenerate-token', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const newToken = `dc_${generateToken(20)}`;
  db.prepare('UPDATE users SET api_token = ? WHERE id = ?').run(newToken, user.id);
  writeUserBackupSnapshot(user.id);
  res.json({ apiToken: newToken });
});

// Apple Health iOS Shortcut webhook (token auth via header or query string)
app.post('/api/webhook/apple-health', (req: Request, res: Response) => {
  const tokenHeader = req.headers['x-api-token'];
  const tokenQuery = typeof req.query.token === 'string' ? req.query.token : '';
  const bearer = req.headers.authorization?.startsWith('Bearer ')
    ? req.headers.authorization.slice(7).trim()
    : '';
  const token = (Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader) || tokenQuery || bearer;

  const user = getUserByApiToken(token);
  if (!user) {
    res.status(401).json({ error: 'Invalid or missing API token' });
    return;
  }

  const body = req.body as {
    weight?: number | string;
    unit?: 'lb' | 'lbs' | 'kg';
    date?: string;
    notes?: string;
  };
  const numericWeight = Number(body.weight);
  if (!Number.isFinite(numericWeight) || numericWeight <= 0) {
    res.status(400).json({ error: 'Valid numeric weight is required' });
    return;
  }

  const unit = (body.unit || (user.units === 'metric' ? 'kg' : 'lb')).toLowerCase();
  const weightLb = unit === 'kg' ? Math.round(kgToLb(numericWeight) * 10) / 10 : Math.round(numericWeight * 10) / 10;
  const dateIso = body.date ? new Date(body.date).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM daily_logs WHERE user_id = ? AND date = ?')
    .get(user.id, dateIso) as unknown as { id: string } | undefined;

  if (existing) {
    db.prepare('UPDATE daily_logs SET weight_lb = ?, source = ?, updated_at = ? WHERE id = ?').run(
      weightLb,
      'apple_health',
      nowIso,
      existing.id
    );
  } else {
    db.prepare(
      `INSERT INTO daily_logs (id, user_id, date, weight_lb, source, side_effects_json, feelings_json, notes, updated_at)
       VALUES (?, ?, ?, ?, 'apple_health', '[]', '[]', ?, ?)`
    ).run(crypto.randomUUID(), user.id, dateIso, weightLb, body.notes || 'Synced via Apple Health shortcut', nowIso);
  }

  writeUserBackupSnapshot(user.id);
  res.json({ ok: true, date: dateIso, weightLb, source: 'apple_health' });
});

// Main authenticated app API
app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json(buildBootstrap(req.currentUser!.id, req));
});

app.put('/api/profile', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const patch = req.body as Partial<UserSettingsBlob> & {
    displayName?: string;
    email?: string;
  };

  const mergedSettings: UserSettingsBlob = {
    gender: patch.gender ?? user.gender,
    ageRange: patch.ageRange ?? user.ageRange,
    heightInches: typeof patch.heightInches === 'number' ? patch.heightInches : user.heightInches,
    startWeightLb: patch.startWeightLb !== undefined ? patch.startWeightLb : user.startWeightLb,
    targetWeightLb: patch.targetWeightLb !== undefined ? patch.targetWeightLb : user.targetWeightLb,
    units: patch.units ?? user.units,
    doseUnit: patch.doseUnit ?? user.doseUnit,
    medication: patch.medication ?? user.medication,
    shotIntervalDays:
      typeof patch.shotIntervalDays === 'number' && patch.shotIntervalDays > 0
        ? patch.shotIntervalDays
        : user.shotIntervalDays,
    weightTrackingStart: patch.weightTrackingStart ?? user.weightTrackingStart,
    weeklyReportDay:
      typeof patch.weeklyReportDay === 'number' ? patch.weeklyReportDay : user.weeklyReportDay,
    doseColors: patch.doseColors ?? user.doseColors,
    activeSites: patch.activeSites?.length ? patch.activeSites : user.activeSites,
    showNextSiteOnHome: patch.showNextSiteOnHome ?? user.showNextSiteOnHome,
    countExpiredSupply: patch.countExpiredSupply ?? user.countExpiredSupply,
    shotAssistantEnabled: patch.shotAssistantEnabled ?? user.shotAssistantEnabled,
    appearance: { ...user.appearance, ...(patch.appearance ?? {}) },
    predictions: { ...user.predictions, ...(patch.predictions ?? {}) },
    progressConfig: patch.progressConfig ?? user.progressConfig,
    aiConfig: { ...user.aiConfig, ...(patch.aiConfig ?? {}) }
  };

  db.prepare(
    'UPDATE users SET display_name = ?, email = ?, settings_json = ? WHERE id = ?'
  ).run(
    patch.displayName?.trim() || user.displayName,
    patch.email !== undefined ? patch.email.trim() : user.email,
    JSON.stringify(mergedSettings),
    user.id
  );

  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

// Shots CRUD
app.post('/api/shots', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const body = req.body as Partial<ShotLog> & { linkOnly?: boolean };
  const dosageMg = Number(body.dosageMg);
  if (!Number.isFinite(dosageMg) || dosageMg <= 0) {
    res.status(400).json({ error: 'Valid dosageMg is required' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const medication = (body.medication || user.medication) as MedicationId;
  let linkedSupplyId = body.supplyId || null;

  if (linkedSupplyId) {
    const candidate = db
      .prepare('SELECT id, remaining_mg FROM supply_items WHERE id = ? AND user_id = ?')
      .get(linkedSupplyId, user.id) as unknown as { id: string; remaining_mg: number } | undefined;

    if (candidate) {
      linkedSupplyId = candidate.id;
      if (!body.linkOnly) {
        const nextRemaining = Math.max(0, Math.round((candidate.remaining_mg - dosageMg) * 100) / 100);
        const nextStatus = nextRemaining <= 0.01 ? 'empty' : 'open';
        db.prepare('UPDATE supply_items SET remaining_mg = ?, status = ? WHERE id = ?').run(
          nextRemaining,
          nextStatus,
          candidate.id
        );
      }
    }
  }

  db.prepare(
    `INSERT INTO shots (id, user_id, logged_at, medication, dosage_mg, site, pain_level, notes, supply_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    user.id,
    body.loggedAt || now,
    medication,
    dosageMg,
    body.site || user.activeSites[0] || 'Abdomen: Upper Right',
    Number(body.painLevel ?? 0),
    body.notes || '',
    linkedSupplyId,
    now
  );

  writeUserBackupSnapshot(user.id);
  res.status(201).json(buildBootstrap(user.id, req));
});

app.put('/api/shots/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const id = String(req.params.id);
  const body = req.body as Partial<ShotLog>;
  db.prepare(
    `UPDATE shots SET logged_at = COALESCE(?, logged_at), medication = COALESCE(?, medication),
     dosage_mg = COALESCE(?, dosage_mg), site = COALESCE(?, site), pain_level = COALESCE(?, pain_level),
     notes = COALESCE(?, notes) WHERE id = ? AND user_id = ?`
  ).run(
    body.loggedAt ?? null,
    body.medication ?? null,
    body.dosageMg ?? null,
    body.site ?? null,
    body.painLevel ?? null,
    body.notes ?? null,
    id,
    user.id
  );
  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

app.delete('/api/shots/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  db.prepare('DELETE FROM shots WHERE id = ? AND user_id = ?').run(String(req.params.id), user.id);
  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

// Daily Logs CRUD (upsert by date)
app.post('/api/logs', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const body = req.body as Partial<DailyLog>;
  const date = (body.date || new Date().toISOString().slice(0, 10)).slice(0, 10);
  const now = new Date().toISOString();

  const existing = db
    .prepare('SELECT id FROM daily_logs WHERE user_id = ? AND date = ?')
    .get(user.id, date) as unknown as { id: string } | undefined;

  if (existing) {
    db.prepare(
      `UPDATE daily_logs SET
        weight_lb = ?, source = ?, hunger = ?, food_noise = ?, cravings = ?,
        side_effects_json = ?, mood = ?, energy = ?, feelings_json = ?,
        stool_ease = ?, bristol_type = ?, sleep_quality = ?, sleep_hours = ?,
        notes = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`
    ).run(
      body.weightLb ?? null,
      body.source || 'manual',
      body.hunger ?? null,
      body.foodNoise ?? null,
      body.cravings ?? null,
      JSON.stringify(body.sideEffects ?? []),
      body.mood ?? null,
      body.energy ?? null,
      JSON.stringify(body.feelings ?? []),
      body.stoolEase ?? null,
      body.bristolType ?? null,
      body.sleepQuality ?? null,
      body.sleepHours ?? null,
      body.notes ?? '',
      now,
      existing.id,
      user.id
    );
  } else {
    db.prepare(
      `INSERT INTO daily_logs (
        id, user_id, date, weight_lb, source, hunger, food_noise, cravings,
        side_effects_json, mood, energy, feelings_json, stool_ease, bristol_type,
        sleep_quality, sleep_hours, notes, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      crypto.randomUUID(),
      user.id,
      date,
      body.weightLb ?? null,
      body.source || 'manual',
      body.hunger ?? null,
      body.foodNoise ?? null,
      body.cravings ?? null,
      JSON.stringify(body.sideEffects ?? []),
      body.mood ?? null,
      body.energy ?? null,
      JSON.stringify(body.feelings ?? []),
      body.stoolEase ?? null,
      body.bristolType ?? null,
      body.sleepQuality ?? null,
      body.sleepHours ?? null,
      body.notes ?? '',
      now
    );
  }

  writeUserBackupSnapshot(user.id);
  res.status(201).json(buildBootstrap(user.id, req));
});

app.delete('/api/logs/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  db.prepare('DELETE FROM daily_logs WHERE id = ? AND user_id = ?').run(String(req.params.id), user.id);
  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

const PRESCRIPTIONS_DIR = path.join(DATA_DIR, 'prescriptions');
const VIAL_LABELS_DIR = path.join(DATA_DIR, 'vial-labels');
fs.mkdirSync(PRESCRIPTIONS_DIR, { recursive: true });
fs.mkdirSync(VIAL_LABELS_DIR, { recursive: true });

const ALLOWED_RX_MIME_TO_EXT: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/heic': '.heic',
  'image/heif': '.heif'
};

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/webp': '.webp'
};

const EXT_TO_RX_MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.heic': 'image/heic',
  '.heif': 'image/heif'
};

const MAX_RX_BYTES = 10 * 1024 * 1024; // 10 MB

function savePrescriptionUpload(
  upload: { dataUrl?: string; filename?: string } | null | undefined
): { file: string; name: string } | null {
  if (!upload?.dataUrl) return null;
  const match = /^data:([^;]+);base64,(.+)$/s.exec(upload.dataUrl.trim());
  if (!match) {
    throw new Error('Invalid prescription file format. Please upload a PDF or image.');
  }
  const mime = match[1].toLowerCase().trim();
  const ext = ALLOWED_RX_MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Unsupported file type. Allowed formats: PDF, PNG, JPG, WEBP, GIF, HEIC.');
  }
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_RX_BYTES) {
    throw new Error('Prescription file must be non-empty and under 10 MB.');
  }
  const storedFile = `${crypto.randomUUID()}${ext}`;
  fs.mkdirSync(PRESCRIPTIONS_DIR, { recursive: true });
  fs.writeFileSync(path.join(PRESCRIPTIONS_DIR, storedFile), buf);
  const rawName = path.basename((upload.filename || `prescription${ext}`).trim());
  const cleanName = rawName.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 120) || `prescription${ext}`;
  return { file: storedFile, name: cleanName };
}

function saveLabelImageUpload(dataUrl: string | null | undefined): string | null {
  if (!dataUrl) return null;
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid vial label image format.');
  }
  const mime = match[1].toLowerCase().trim();
  const ext = ALLOWED_IMAGE_MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Unsupported label image type. Allowed: JPG, PNG, WEBP.');
  }
  const buf = Buffer.from(match[2], 'base64');
  if (buf.length === 0 || buf.length > MAX_RX_BYTES) {
    throw new Error('Combined vial label image must be under 10 MB.');
  }
  const storedFile = `${crypto.randomUUID()}${ext}`;
  fs.mkdirSync(VIAL_LABELS_DIR, { recursive: true });
  fs.writeFileSync(path.join(VIAL_LABELS_DIR, storedFile), buf);
  return storedFile;
}

function cleanupUnusedPrescription(filename: string | null | undefined): void {
  if (!filename) return;
  const safeName = path.basename(filename);
  if (!safeName) return;
  const supplyRef = db
    .prepare('SELECT COUNT(*) as count FROM supply_items WHERE prescription_file = ?')
    .get(safeName) as unknown as { count: number };
  const rxRef = db
    .prepare('SELECT COUNT(*) as count FROM prescriptions WHERE file_name = ?')
    .get(safeName) as unknown as { count: number };
  if (supplyRef.count === 0 && rxRef.count === 0) {
    const fullPath = path.join(PRESCRIPTIONS_DIR, safeName);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

function cleanupUnusedLabelImage(filename: string | null | undefined): void {
  if (!filename) return;
  const safeName = path.basename(filename);
  if (!safeName) return;
  const refRow = db
    .prepare('SELECT COUNT(*) as count FROM supply_items WHERE label_image_file = ?')
    .get(safeName) as unknown as { count: number };
  if (refRow.count === 0) {
    const fullPath = path.join(VIAL_LABELS_DIR, safeName);
    if (fs.existsSync(fullPath)) {
      try {
        fs.unlinkSync(fullPath);
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

function createPrescriptionRecord(params: {
  userId: string;
  label: string;
  medication: MedicationId;
  pharmacy: string;
  provider: string;
  fileName: string;
  originalName: string;
}): string {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO prescriptions (id, user_id, label, medication, pharmacy, provider, file_name, original_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.userId,
    params.label,
    params.medication,
    params.pharmacy,
    params.provider,
    params.fileName,
    params.originalName,
    now
  );
  return id;
}

// Vial Label OCR (uses user's configured Vision AI if enabled, otherwise signals browser OCR)
app.post('/api/supply/ocr', requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { imageDataUrl } = req.body as { imageDataUrl?: string };
  if (!imageDataUrl || !imageDataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'A valid vial label image is required.' });
    return;
  }

  const ai = user.aiConfig;
  if (!ai || ai.provider === 'offline') {
    res.json({ mode: 'browser_ocr' });
    return;
  }

  const prompt = `You are reading a composite photo showing multiple angles of a small cylindrical GLP-1/GIP pharmacy vial label. Some text may be printed sideways/vertically or white-on-black.
Extract ONLY what is visibly printed on the label and return strictly valid JSON (no markdown fences) with these optional keys:
{
  "medication": "Tirzepatide" | "Semaglutide" | "Retatrutide" | "Liraglutide" | null,
  "blend": string | null,
  "concentrationValue": number | null,
  "concentrationFormat": "mg/mL" | "mg/0.5mL" | null,
  "totalVolumeMl": number | null,
  "pharmacy": string | null,
  "lotNumber": string | null,
  "expiryDate": "YYYY-MM-DD" | null,
  "rawText": string
}
Notes:
- For dual-ingredient compounded strengths like "16.6MG/2MG/ML", the GLP-1 concentrationValue is 16.6 with concentrationFormat "mg/mL".
- If an additive like Niacinamide, B12, B6, or Glycine appears, set "blend" to e.g. "Tirzepatide + Niacinamide".
- Convert BUD / EXP dates like "01/20/2027" into "2027-01-20".`;

  const match = /^data:([^;]+);base64,(.+)$/s.exec(imageDataUrl.trim());
  if (!match) {
    res.status(400).json({ error: 'Invalid image data URL.' });
    return;
  }
  const mime = match[1];
  const base64 = match[2];

  try {
    let rawJsonText = '';

    if (ai.provider === 'openai' && ai.apiKey) {
      const resp = await fetch(`${(ai.baseUrl || 'https://api.openai.com/v1').replace(/\/$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${ai.apiKey}`
        },
        body: JSON.stringify({
          model: ai.model || 'gpt-4o-mini',
          temperature: 0,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: imageDataUrl } }
              ]
            }
          ]
        })
      });
      if (!resp.ok) throw new Error(`OpenAI Vision returned ${resp.status}`);
      const data = (await resp.json()) as { choices?: Array<{ message?: { content?: string } }> };
      rawJsonText = data.choices?.[0]?.message?.content || '';
    } else if (ai.provider === 'gemini' && ai.apiKey) {
      const model = ai.model || 'gemini-2.0-flash';
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  { inline_data: { mime_type: mime, data: base64 } }
                ]
              }
            ]
          })
        }
      );
      if (!resp.ok) throw new Error(`Gemini Vision returned ${resp.status}`);
      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      rawJsonText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    } else if (ai.provider === 'ollama') {
      const base = (ai.baseUrl || 'http://localhost:11434').replace(/\/$/, '');
      const resp = await fetch(`${base}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: ai.model || 'llama3.2-vision',
          prompt,
          images: [base64],
          stream: false
        })
      });
      if (!resp.ok) throw new Error(`Ollama Vision returned ${resp.status}`);
      const data = (await resp.json()) as { response?: string };
      rawJsonText = data.response || '';
    } else {
      res.json({ mode: 'browser_ocr' });
      return;
    }

    const stripped = rawJsonText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const jsonMatch = /\{[\s\S]*\}/.exec(stripped);
    if (!jsonMatch) {
      res.json({ mode: 'browser_ocr', fallbackReason: 'AI response was not structured JSON' });
      return;
    }
    const parsed = JSON.parse(jsonMatch[0]) as Record<string, unknown>;
    res.json({ mode: 'ai_vision', provider: ai.provider, parsed });
  } catch (err) {
    res.json({
      mode: 'browser_ocr',
      fallbackReason: err instanceof Error ? err.message : 'Vision AI unavailable'
    });
  }
});

// Supply Inventory CRUD
app.post('/api/supply', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const b = req.body as Partial<SupplyItem> & {
    splitShipment?: boolean;
    prescriptionUpload?: { dataUrl?: string; filename?: string; label?: string } | null;
    labelImageUpload?: string | null;
  };
  const now = new Date().toISOString();

  let savedRx: { file: string; name: string } | null = null;
  let savedLabelFile = '';
  try {
    savedRx = savePrescriptionUpload(b.prescriptionUpload);
    savedLabelFile = saveLabelImageUpload(b.labelImageUpload) || '';
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid file upload' });
    return;
  }

  let linkedPrescriptionId: string | null = null;
  if (savedRx) {
    const rxLabel =
      b.prescriptionUpload?.label?.trim() ||
      [b.pharmacy || b.provider || 'Prescription', b.medication || user.medication, b.receivedDate || now.slice(0, 10)]
        .filter(Boolean)
        .join(' · ');
    linkedPrescriptionId = createPrescriptionRecord({
      userId: user.id,
      label: rxLabel,
      medication: (b.medication || user.medication) as MedicationId,
      pharmacy: b.pharmacy || '',
      provider: b.provider || '',
      fileName: savedRx.file,
      originalName: savedRx.name
    });
  } else if (b.prescriptionId) {
    const ownedRx = db
      .prepare('SELECT id FROM prescriptions WHERE id = ? AND user_id = ?')
      .get(b.prescriptionId, user.id) as unknown as { id: string } | undefined;
    if (ownedRx) linkedPrescriptionId = ownedRx.id;
  }

  const totalMg = Number(b.totalMg ?? 0);
  const remainingMg = b.status === 'empty' ? 0 : Number(b.remainingMg ?? totalMg);
  const requestedQty = Math.max(1, Math.round(Number(b.quantity ?? 1)));
  const shipmentVialCount = Math.max(
    1,
    Math.round(Number(b.shipmentVialCount ?? requestedQty))
  );
  const shipmentId = b.shipmentId || crypto.randomUUID();
  const rawShipmentCost =
    b.shipmentCost !== undefined
      ? b.shipmentCost
      : b.cost !== undefined
      ? b.cost
      : null;
  const shipmentCost =
    rawShipmentCost !== null && Number.isFinite(Number(rawShipmentCost))
      ? Math.round(Number(rawShipmentCost) * 100) / 100
      : null;
  const perVialCost =
    shipmentCost !== null
      ? Math.round((shipmentCost / shipmentVialCount) * 100) / 100
      : null;

  const shouldSplit = b.splitShipment !== false && requestedQty > 1;
  const rowsToInsert = shouldSplit ? requestedQty : 1;

  const insertStmt = db.prepare(
    `INSERT INTO supply_items (
      id, user_id, type, medication, concentration_format, concentration_value,
      amount_format, total_volume_ml, total_mg, remaining_mg, quantity,
      expiry_date, status, blend, received_date, provider, pharmacy,
      lot_number, cost, shipment_cost, shipment_vial_count, shipment_id, currency,
      prescription_id, prescription_file, prescription_name, label_image_file, notes, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (let i = 0; i < rowsToInsert; i++) {
    const rowStatus =
      shouldSplit && b.status === 'open' && i > 0 ? 'sealed' : b.status || 'sealed';
    const rowRemaining = rowStatus === 'empty' ? 0 : i === 0 ? remainingMg : totalMg;
    insertStmt.run(
      crypto.randomUUID(),
      user.id,
      b.type || 'vial',
      b.medication || user.medication,
      b.concentrationFormat || 'mg/mL',
      Number(b.concentrationValue ?? 10),
      b.amountFormat || 'mL',
      Number(b.totalVolumeMl ?? 3),
      totalMg,
      rowRemaining,
      shouldSplit ? 1 : requestedQty,
      b.expiryDate || '',
      rowStatus,
      b.blend || '',
      b.receivedDate || '',
      b.provider || '',
      b.pharmacy || '',
      b.lotNumber || '',
      perVialCost,
      shipmentCost,
      shipmentVialCount,
      shipmentId,
      b.currency || 'USD',
      linkedPrescriptionId,
      savedRx?.file || '',
      savedRx?.name || '',
      savedLabelFile,
      b.notes || '',
      now
    );
  }

  writeUserBackupSnapshot(user.id);
  res.status(201).json(buildBootstrap(user.id, req));
});

app.put('/api/supply/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const b = req.body as Partial<SupplyItem> & {
    prescriptionUpload?: { dataUrl?: string; filename?: string; label?: string } | null;
    removePrescription?: boolean;
    labelImageUpload?: string | null;
    removeLabelImage?: boolean;
  };
  const hasCost = Object.prototype.hasOwnProperty.call(b, 'cost');
  const hasShipmentCost = Object.prototype.hasOwnProperty.call(b, 'shipmentCost');
  const hasShipmentVialCount = Object.prototype.hasOwnProperty.call(b, 'shipmentVialCount');
  const hasPrescriptionId = Object.prototype.hasOwnProperty.call(b, 'prescriptionId');

  const existing = db
    .prepare(
      'SELECT cost, shipment_cost, shipment_vial_count, quantity, prescription_id, prescription_file, prescription_name, label_image_file, medication, pharmacy, provider, received_date FROM supply_items WHERE id = ? AND user_id = ?'
    )
    .get(String(req.params.id), user.id) as unknown as
    | {
        cost: number | null;
        shipment_cost: number | null;
        shipment_vial_count: number | null;
        quantity: number;
        prescription_id: string | null;
        prescription_file: string | null;
        prescription_name: string | null;
        label_image_file: string | null;
        medication: MedicationId;
        pharmacy: string;
        provider: string;
        received_date: string;
      }
    | undefined;

  let nextRxId = existing?.prescription_id || null;
  let nextRxFile = existing?.prescription_file || '';
  let nextRxName = existing?.prescription_name || '';
  const oldRxFile = existing?.prescription_file || '';

  let nextLabelFile = existing?.label_image_file || '';
  const oldLabelFile = existing?.label_image_file || '';

  if (b.removePrescription) {
    nextRxId = null;
    nextRxFile = '';
    nextRxName = '';
  } else if (b.prescriptionUpload?.dataUrl) {
    try {
      const saved = savePrescriptionUpload(b.prescriptionUpload);
      if (saved) {
        const rxLabel =
          b.prescriptionUpload?.label?.trim() ||
          [
            b.pharmacy || existing?.pharmacy || b.provider || existing?.provider || 'Prescription',
            b.medication || existing?.medication || user.medication,
            b.receivedDate || existing?.received_date || new Date().toISOString().slice(0, 10)
          ]
            .filter(Boolean)
            .join(' · ');
        nextRxId = createPrescriptionRecord({
          userId: user.id,
          label: rxLabel,
          medication: (b.medication || existing?.medication || user.medication) as MedicationId,
          pharmacy: b.pharmacy ?? existing?.pharmacy ?? '',
          provider: b.provider ?? existing?.provider ?? '',
          fileName: saved.file,
          originalName: saved.name
        });
        nextRxFile = saved.file;
        nextRxName = saved.name;
      }
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid prescription upload' });
      return;
    }
  } else if (hasPrescriptionId) {
    if (!b.prescriptionId) {
      nextRxId = null;
      nextRxFile = '';
      nextRxName = '';
    } else {
      const ownedRx = db
        .prepare('SELECT id, file_name, original_name FROM prescriptions WHERE id = ? AND user_id = ?')
        .get(b.prescriptionId, user.id) as unknown as
        | { id: string; file_name: string; original_name: string }
        | undefined;
      if (ownedRx) {
        nextRxId = ownedRx.id;
        nextRxFile = ownedRx.file_name;
        nextRxName = ownedRx.original_name;
      }
    }
  }

  if (b.removeLabelImage) {
    nextLabelFile = '';
  } else if (b.labelImageUpload) {
    try {
      const savedLabel = saveLabelImageUpload(b.labelImageUpload);
      if (savedLabel) nextLabelFile = savedLabel;
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid label image' });
      return;
    }
  }

  const nextShipmentVialCount = hasShipmentVialCount
    ? Math.max(1, Math.round(Number(b.shipmentVialCount ?? 1)))
    : Math.max(1, existing?.shipment_vial_count ?? existing?.quantity ?? 1);

  let nextShipmentCost = existing?.shipment_cost ?? existing?.cost ?? null;
  if (hasShipmentCost) {
    nextShipmentCost =
      b.shipmentCost !== null && b.shipmentCost !== undefined && Number.isFinite(Number(b.shipmentCost))
        ? Math.round(Number(b.shipmentCost) * 100) / 100
        : null;
  }

  let nextCost = existing?.cost ?? null;
  if (hasCost) {
    nextCost =
      b.cost !== null && b.cost !== undefined && Number.isFinite(Number(b.cost))
        ? Math.round(Number(b.cost) * 100) / 100
        : null;
  } else if (hasShipmentCost || hasShipmentVialCount) {
    nextCost =
      nextShipmentCost !== null
        ? Math.round((nextShipmentCost / nextShipmentVialCount) * 100) / 100
        : null;
  }

  db.prepare(
    `UPDATE supply_items SET
      type = COALESCE(?, type),
      medication = COALESCE(?, medication),
      concentration_format = COALESCE(?, concentration_format),
      concentration_value = COALESCE(?, concentration_value),
      amount_format = COALESCE(?, amount_format),
      total_volume_ml = COALESCE(?, total_volume_ml),
      total_mg = COALESCE(?, total_mg),
      remaining_mg = COALESCE(?, remaining_mg),
      quantity = COALESCE(?, quantity),
      expiry_date = COALESCE(?, expiry_date),
      status = COALESCE(?, status),
      blend = COALESCE(?, blend),
      received_date = COALESCE(?, received_date),
      provider = COALESCE(?, provider),
      pharmacy = COALESCE(?, pharmacy),
      lot_number = COALESCE(?, lot_number),
      cost = ?,
      shipment_cost = ?,
      shipment_vial_count = ?,
      currency = COALESCE(?, currency),
      prescription_id = ?,
      prescription_file = ?,
      prescription_name = ?,
      label_image_file = ?,
      notes = COALESCE(?, notes)
     WHERE id = ? AND user_id = ?`
  ).run(
    b.type ?? null,
    b.medication ?? null,
    b.concentrationFormat ?? null,
    b.concentrationValue ?? null,
    b.amountFormat ?? null,
    b.totalVolumeMl ?? null,
    b.totalMg ?? null,
    b.remainingMg ?? null,
    b.quantity ?? null,
    b.expiryDate ?? null,
    b.status ?? null,
    b.blend ?? null,
    b.receivedDate ?? null,
    b.provider ?? null,
    b.pharmacy ?? null,
    b.lotNumber ?? null,
    nextCost,
    nextShipmentCost,
    nextShipmentVialCount,
    b.currency ?? null,
    nextRxId,
    nextRxFile,
    nextRxName,
    nextLabelFile,
    b.notes ?? null,
    String(req.params.id),
    user.id
  );

  if (oldRxFile && oldRxFile !== nextRxFile) {
    cleanupUnusedPrescription(oldRxFile);
  }
  if (oldLabelFile && oldLabelFile !== nextLabelFile) {
    cleanupUnusedLabelImage(oldLabelFile);
  }
  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

app.get('/api/supply/:id/prescription', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const row = db
    .prepare(
      `SELECT s.prescription_file, s.prescription_name, p.file_name AS linked_file, p.original_name AS linked_name
       FROM supply_items s
       LEFT JOIN prescriptions p ON s.prescription_id = p.id
       WHERE s.id = ? AND s.user_id = ?`
    )
    .get(String(req.params.id), user.id) as unknown as
    | {
        prescription_file: string | null;
        prescription_name: string | null;
        linked_file: string | null;
        linked_name: string | null;
      }
    | undefined;

  const fileRef = row?.linked_file || row?.prescription_file;
  if (!fileRef) {
    res.status(404).json({ error: 'No prescription uploaded for this supply item' });
    return;
  }

  const safeName = path.basename(fileRef);
  const fullPath = path.join(PRESCRIPTIONS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Prescription file not found on disk' });
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime = EXT_TO_RX_MIME[ext] || 'application/octet-stream';
  const downloadName = (row?.linked_name || row?.prescription_name || safeName).replace(/"/g, '');
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
  res.sendFile(fullPath);
});

app.get('/api/prescriptions/:id/file', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const row = db
    .prepare('SELECT file_name, original_name FROM prescriptions WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), user.id) as unknown as
    | { file_name: string; original_name: string }
    | undefined;

  if (!row?.file_name) {
    res.status(404).json({ error: 'Prescription not found' });
    return;
  }

  const safeName = path.basename(row.file_name);
  const fullPath = path.join(PRESCRIPTIONS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Prescription file not found on disk' });
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime = EXT_TO_RX_MIME[ext] || 'application/octet-stream';
  const downloadName = (row.original_name || safeName).replace(/"/g, '');
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
  res.sendFile(fullPath);
});

app.get('/api/supply/:id/label', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const row = db
    .prepare('SELECT label_image_file FROM supply_items WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), user.id) as unknown as { label_image_file: string | null } | undefined;

  if (!row?.label_image_file) {
    res.status(404).json({ error: 'No vial label image saved for this item' });
    return;
  }

  const safeName = path.basename(row.label_image_file);
  const fullPath = path.join(VIAL_LABELS_DIR, safeName);
  if (!fs.existsSync(fullPath)) {
    res.status(404).json({ error: 'Label image file not found on disk' });
    return;
  }

  const ext = path.extname(safeName).toLowerCase();
  const mime = EXT_TO_RX_MIME[ext] || 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('Content-Disposition', `inline; filename="vial-label${ext}"`);
  res.sendFile(fullPath);
});

app.delete('/api/supply/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const existing = db
    .prepare('SELECT prescription_file, label_image_file FROM supply_items WHERE id = ? AND user_id = ?')
    .get(String(req.params.id), user.id) as unknown as
    | { prescription_file: string | null; label_image_file: string | null }
    | undefined;

  db.prepare('DELETE FROM supply_items WHERE id = ? AND user_id = ?').run(String(req.params.id), user.id);
  cleanupUnusedPrescription(existing?.prescription_file);
  cleanupUnusedLabelImage(existing?.label_image_file);
  writeUserBackupSnapshot(user.id);
  res.json(buildBootstrap(user.id, req));
});

// Sample 12-week demo loader
app.post('/api/demo/load', requireAuth, (req: AuthedRequest, res: Response) => {
  loadSampleJourneyForUser(req.currentUser!.id);
  res.json(buildBootstrap(req.currentUser!.id, req));
});

// Export & Import JSON / CSV
app.get('/api/export', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const format = req.query.format === 'csv' ? 'csv' : 'json';
  const shots = getShotsForUser(user.id);
  const dailyLogs = getDailyLogsForUser(user.id);
  const supplyItems = getSupplyItemsForUser(user.id);

  if (format === 'csv') {
    const lines = ['type,date,medication,dosage_mg,site,weight_lb,hunger,food_noise,cravings,mood,energy,side_effects,notes'];
    for (const s of shots) {
      lines.push(
        `shot,${s.loggedAt},${s.medication},${s.dosageMg},"${s.site.replace(/"/g, '""')}",,,,,,,,"${s.notes.replace(/"/g, '""')}"`
      );
    }
    for (const l of dailyLogs) {
      lines.push(
        `daily,${l.date},,,,${l.weightLb ?? ''},${l.hunger ?? ''},${l.foodNoise ?? ''},${l.cravings ?? ''},${l.mood ?? ''},${l.energy ?? ''},"${l.sideEffects.join(';').replace(/"/g, '""')}","${l.notes.replace(/"/g, '""')}"`
      );
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="dosecraft-${user.username}.csv"`);
    res.send(lines.join('\n'));
    return;
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="dosecraft-${user.username}.json"`);
  res.send(
    JSON.stringify(
      {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        app: 'DoseCraft',
        user,
        shots,
        dailyLogs,
        supplyItems
      },
      null,
      2
    )
  );
});

app.post('/api/import', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const body = req.body as {
    format?: 'json' | 'csv';
    content?: string;
    shots?: Array<Partial<ShotLog>>;
    dailyLogs?: Array<Partial<DailyLog>>;
    supplyItems?: Array<Partial<SupplyItem>>;
  };

  let importedShots = 0;
  let importedLogs = 0;
  let importedSupply = 0;
  let skippedShots = 0;
  let skippedLogs = 0;
  let skippedSupply = 0;

  const findDuplicateShot = db.prepare(
    `SELECT id FROM shots
     WHERE user_id = ? AND logged_at = ? AND medication = ? AND ABS(dosage_mg - ?) < 0.0001
     LIMIT 1`
  );
  const findShotById = db.prepare('SELECT id FROM shots WHERE id = ? AND user_id = ? LIMIT 1');
  const findDailyByDate = db.prepare(
    `SELECT weight_lb, hunger, food_noise, cravings, mood, energy, side_effects_json, feelings_json, notes
     FROM daily_logs WHERE user_id = ? AND date = ? LIMIT 1`
  );
  const findSupplyById = db.prepare('SELECT id FROM supply_items WHERE id = ? AND user_id = ? LIMIT 1');
  const findDuplicateSupply = db.prepare(
    `SELECT id FROM supply_items
     WHERE user_id = ?
       AND medication = ?
       AND ABS(total_mg - ?) < 0.0001
       AND expiry_date = ?
       AND lot_number = ?
       AND ABS(concentration_value - ?) < 0.0001
       AND received_date = ?
     LIMIT 1`
  );

  if (body.format === 'csv' && typeof body.content === 'string') {
    const rows = body.content.split(/\r?\n/).filter((line) => line.trim());
    const header = (rows[0] || '').toLowerCase().split(',').map((h) => h.trim());
    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const rowMap: Record<string, string> = {};
      header.forEach((h, idx) => {
        rowMap[h] = cols[idx] ?? '';
      });
      const dateStr = rowMap.date || rowMap.logged_at || rowMap.timestamp;
      if (!dateStr) continue;

      const parsedDate = new Date(dateStr);
      if (Number.isNaN(parsedDate.getTime())) continue;

      const rowType = (rowMap.type || '').toLowerCase();
      if (rowType === 'shot' || (rowMap.dosage_mg && Number(rowMap.dosage_mg) > 0)) {
        const isoLoggedAt = parsedDate.toISOString();
        const med = rowMap.medication || user.medication;
        const dose = Number(rowMap.dosage_mg || rowMap.dose || 2.5);
        const dup = findDuplicateShot.get(user.id, isoLoggedAt, med, dose);
        if (dup) {
          skippedShots++;
          continue;
        }
        db.prepare(
          `INSERT INTO shots (id, user_id, logged_at, medication, dosage_mg, site, pain_level, notes, supply_id, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          crypto.randomUUID(),
          user.id,
          isoLoggedAt,
          med,
          dose,
          rowMap.site || user.activeSites[0] || 'Abdomen: Upper Right',
          0,
          rowMap.notes || 'Imported via CSV',
          null,
          new Date().toISOString()
        );
        importedShots++;
      } else if (rowMap.weight_lb || rowMap.weight || rowMap.weight_kg) {
        const rawWeight = Number(rowMap.weight_lb || rowMap.weight || rowMap.weight_kg);
        const weightLb = rowMap.weight_kg ? Math.round(kgToLb(rawWeight) * 10) / 10 : rawWeight;
        const isoDate = parsedDate.toISOString().slice(0, 10);
        if (Number.isFinite(weightLb) && weightLb > 0) {
          const existingLog = findDailyByDate.get(user.id, isoDate) as unknown as
            | { weight_lb: number | null }
            | undefined;
          if (
            existingLog &&
            existingLog.weight_lb !== null &&
            Math.abs(existingLog.weight_lb - weightLb) < 0.01
          ) {
            skippedLogs++;
            continue;
          }
          db.prepare(
            `INSERT INTO daily_logs (id, user_id, date, weight_lb, source, side_effects_json, feelings_json, notes, updated_at)
             VALUES (?, ?, ?, ?, 'import', '[]', '[]', ?, ?)
             ON CONFLICT(user_id, date) DO UPDATE SET weight_lb = excluded.weight_lb, source = 'import', updated_at = excluded.updated_at`
          ).run(crypto.randomUUID(), user.id, isoDate, weightLb, rowMap.notes || '', new Date().toISOString());
          importedLogs++;
        }
      }
    }
  } else {
    let payload: {
      shots?: Array<Partial<ShotLog>>;
      dailyLogs?: Array<Partial<DailyLog>>;
      supplyItems?: Array<Partial<SupplyItem>>;
    } = body;
    if (typeof body.content === 'string') {
      payload = JSON.parse(body.content) as typeof payload;
    }

    for (const s of payload.shots ?? []) {
      if (!s.dosageMg || !s.loggedAt) continue;
      const parsedShotDate = new Date(s.loggedAt);
      const isoLoggedAt = Number.isNaN(parsedShotDate.getTime())
        ? s.loggedAt
        : parsedShotDate.toISOString();
      const med = s.medication || user.medication;
      const dose = Number(s.dosageMg);
      if (
        (s.id && findShotById.get(s.id, user.id)) ||
        findDuplicateShot.get(user.id, isoLoggedAt, med, dose)
      ) {
        skippedShots++;
        continue;
      }
      db.prepare(
        `INSERT INTO shots (id, user_id, logged_at, medication, dosage_mg, site, pain_level, notes, supply_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        user.id,
        isoLoggedAt,
        med,
        dose,
        s.site || user.activeSites[0] || 'Abdomen: Upper Right',
        Number(s.painLevel ?? 0),
        s.notes || '',
        null,
        s.createdAt || new Date().toISOString()
      );
      importedShots++;
    }

    for (const l of payload.dailyLogs ?? []) {
      if (!l.date) continue;
      const isoDate = l.date.slice(0, 10);
      const incomingSideEffects = JSON.stringify(l.sideEffects ?? []);
      const incomingFeelings = JSON.stringify(l.feelings ?? []);
      const existingLog = findDailyByDate.get(user.id, isoDate) as unknown as
        | {
            weight_lb: number | null;
            hunger: number | null;
            food_noise: number | null;
            cravings: number | null;
            mood: number | null;
            energy: number | null;
            side_effects_json: string;
            feelings_json: string;
            notes: string;
          }
        | undefined;

      if (existingLog) {
        const sameWeight =
          (l.weightLb ?? null) === null
            ? existingLog.weight_lb === null
            : existingLog.weight_lb !== null &&
              Math.abs(existingLog.weight_lb - Number(l.weightLb)) < 0.01;
        const sameCheckin =
          sameWeight &&
          (l.hunger ?? null) === existingLog.hunger &&
          (l.foodNoise ?? null) === existingLog.food_noise &&
          (l.cravings ?? null) === existingLog.cravings &&
          (l.mood ?? null) === existingLog.mood &&
          (l.energy ?? null) === existingLog.energy &&
          incomingSideEffects === (existingLog.side_effects_json || '[]') &&
          incomingFeelings === (existingLog.feelings_json || '[]') &&
          (l.notes ?? '') === (existingLog.notes || '');
        if (sameCheckin) {
          skippedLogs++;
          continue;
        }
      }

      db.prepare(
        `INSERT INTO daily_logs (
          id, user_id, date, weight_lb, source, hunger, food_noise, cravings,
          side_effects_json, mood, energy, feelings_json, stool_ease, bristol_type,
          sleep_quality, sleep_hours, notes, updated_at
        ) VALUES (?, ?, ?, ?, 'import', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, date) DO UPDATE SET
          weight_lb = COALESCE(excluded.weight_lb, daily_logs.weight_lb),
          hunger = COALESCE(excluded.hunger, daily_logs.hunger),
          food_noise = COALESCE(excluded.food_noise, daily_logs.food_noise),
          cravings = COALESCE(excluded.cravings, daily_logs.cravings),
          updated_at = excluded.updated_at`
      ).run(
        crypto.randomUUID(),
        user.id,
        isoDate,
        l.weightLb ?? null,
        l.hunger ?? null,
        l.foodNoise ?? null,
        l.cravings ?? null,
        incomingSideEffects,
        l.mood ?? null,
        l.energy ?? null,
        incomingFeelings,
        l.stoolEase ?? null,
        l.bristolType ?? null,
        l.sleepQuality ?? null,
        l.sleepHours ?? null,
        l.notes ?? '',
        new Date().toISOString()
      );
      importedLogs++;
    }

    for (const item of payload.supplyItems ?? []) {
      if (!item.medication || !item.totalMg) continue;
      const totalMg = Number(item.totalMg);
      const expiryDate = item.expiryDate || '';
      const lotNumber = item.lotNumber || '';
      const concVal = Number(item.concentrationValue ?? 10);
      const receivedDate = item.receivedDate || '';
      if (
        (item.id && findSupplyById.get(item.id, user.id)) ||
        findDuplicateSupply.get(
          user.id,
          item.medication,
          totalMg,
          expiryDate,
          lotNumber,
          concVal,
          receivedDate
        )
      ) {
        skippedSupply++;
        continue;
      }
      db.prepare(
        `INSERT INTO supply_items (
          id, user_id, type, medication, concentration_format, concentration_value,
          amount_format, total_volume_ml, total_mg, remaining_mg, quantity,
          expiry_date, status, blend, received_date, provider, pharmacy,
          lot_number, cost, shipment_cost, shipment_vial_count, shipment_id, currency, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        crypto.randomUUID(),
        user.id,
        item.type || 'vial',
        item.medication,
        item.concentrationFormat || 'mg/mL',
        concVal,
        item.amountFormat || 'mL',
        Number(item.totalVolumeMl ?? 3),
        totalMg,
        Number(item.remainingMg ?? item.totalMg),
        Math.max(1, Number(item.quantity ?? 1)),
        expiryDate,
        item.status || 'sealed',
        item.blend || '',
        receivedDate,
        item.provider || '',
        item.pharmacy || '',
        lotNumber,
        item.cost ?? null,
        item.shipmentCost ?? item.cost ?? null,
        Math.max(1, Number(item.shipmentVialCount ?? item.quantity ?? 1)),
        item.shipmentId || '',
        item.currency || 'USD',
        item.notes || '',
        new Date().toISOString()
      );
      importedSupply++;
    }
  }

  writeUserBackupSnapshot(user.id);
  res.json({
    ok: true,
    imported: { shots: importedShots, dailyLogs: importedLogs, supplyItems: importedSupply },
    skipped: { shots: skippedShots, dailyLogs: skippedLogs, supplyItems: skippedSupply },
    bootstrap: buildBootstrap(user.id, req)
  });
});

// Wisdom search & optional Ollama / OpenAI / Gemini answer proxy
app.post('/api/wisdom/ask', requireAuth, async (req: AuthedRequest, res: Response) => {
  const user = req.currentUser!;
  const { question } = req.body as { question?: string };
  if (!question || !question.trim()) {
    res.status(400).json({ error: 'Question is required' });
    return;
  }

  const qLower = question.toLowerCase();
  const tokens = qLower.split(/\W+/).filter((t) => t.length >= 3);
  const ranked = WISDOM_LIBRARY.map((entry) => {
    const haystack = `${entry.question} ${entry.shortAnswer} ${entry.evidenceDetails} ${entry.category}`.toLowerCase();
    const score = tokens.reduce((acc, tok) => acc + (haystack.includes(tok) ? 1 : 0), 0);
    return { entry, score };
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);

  const bestMatch = ranked[0]?.entry ?? null;
  const ai = user.aiConfig;

  if (ai.provider !== 'offline') {
    const systemPrompt = `You are DoseCraft Wisdom, an evidence-based GLP-1 therapy educational assistant (NOT medical advice). Active user medication: ${user.medication}. Cite clinical trials (SURMOUNT, STEP) where relevant and remind users to consult their prescriber.`;
    try {
      if (ai.provider === 'ollama' && ai.baseUrl) {
        const cleanUrl = ai.baseUrl.replace(/\/$/, '');
        const resp = await fetch(`${cleanUrl}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: ai.model || 'llama3.2',
            stream: false,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: question }
            ]
          })
        });
        if (resp.ok) {
          const data = (await resp.json()) as { message?: { content?: string } };
          if (data.message?.content) {
            res.json({
              source: `Ollama (${ai.model})`,
              shortAnswer: data.message.content,
              evidenceDetails: bestMatch?.evidenceDetails || '',
              citation: bestMatch?.citation || 'AI response generated via local Ollama instance',
              related: ranked.slice(0, 3).map((r) => r.entry)
            });
            return;
          }
        }
      } else if (ai.provider === 'openai' && ai.apiKey) {
        const resp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ai.apiKey}`
          },
          body: JSON.stringify({
            model: ai.model || 'gpt-4o-mini',
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: question }
            ]
          })
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = data.choices?.[0]?.message?.content;
          if (text) {
            res.json({
              source: `OpenAI (${ai.model || 'gpt-4o-mini'})`,
              shortAnswer: text,
              evidenceDetails: bestMatch?.evidenceDetails || '',
              citation: bestMatch?.citation || 'AI response via OpenAI API',
              related: ranked.slice(0, 3).map((r) => r.entry)
            });
            return;
          }
        }
      } else if (ai.provider === 'gemini' && ai.apiKey) {
        const model = ai.model || 'gemini-2.5-flash';
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(ai.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: `${systemPrompt}\n\nQuestion: ${question}` }] }]
            })
          }
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
          if (text) {
            res.json({
              source: `Gemini (${model})`,
              shortAnswer: text,
              evidenceDetails: bestMatch?.evidenceDetails || '',
              citation: bestMatch?.citation || 'AI response via Gemini API',
              related: ranked.slice(0, 3).map((r) => r.entry)
            });
            return;
          }
        }
      }
    } catch {
      // Fall back gracefully to offline library below
    }
  }

  if (bestMatch) {
    res.json({
      source: 'Offline Evidence Library',
      shortAnswer: bestMatch.shortAnswer,
      evidenceDetails: bestMatch.evidenceDetails,
      citation: bestMatch.citation,
      related: ranked.slice(1, 4).map((r) => r.entry)
    });
    return;
  }

  res.json({
    source: 'Offline Evidence Library',
    shortAnswer:
      'No exact match found in the offline clinical library. Try keywords like constipation, nausea, dose titration, plateau, protein, missed dose, or BUD — or connect a local Ollama / OpenAI / Gemini endpoint in Settings → Connected Apps.',
    evidenceDetails:
      'DoseCraft ships with curated clinical summaries from SURMOUNT-1/4/5, STEP-1/4, and FDA prescribing information.',
    citation: 'DoseCraft Offline Clinical Reference',
    related: WISDOM_LIBRARY.slice(0, 3)
  });
});

// Serve compiled frontend static assets in production
const prodClientDir = path.resolve(import.meta.dirname, '../client');
const devDistClientDir = path.resolve(import.meta.dirname, '../dist/client');
const staticDir = fs.existsSync(prodClientDir) ? prodClientDir : devDistClientDir;

if (fs.existsSync(staticDir)) {
  app.use(express.static(staticDir));
  app.use((req: Request, res: Response, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      res.sendFile(path.join(staticDir, 'index.html'));
      return;
    }
    next();
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`DoseCraft API & Web listening on http://0.0.0.0:${PORT}`);
  console.log(`SQLite DB: ${DB_PATH}`);
  console.log(`Authelia header trust: ${AUTH_TRUST_PROXY_HEADERS ? 'ENABLED' : 'disabled'}`);
});
