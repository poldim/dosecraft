import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Calculator,
  Check,
  ChevronRight,
  Copy,
  Database,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  User,
  Users,
  X
} from 'lucide-react';
import { api } from '../lib/api.js';
import { ALL_INJECTION_SITES, DEFAULT_DOSE_COLORS, MEDICATIONS } from '../lib/clinical-data.js';
import { formatWeightValue, kgToLb } from '../lib/pk-engine.js';
import { PALETTE_24_SWATCHES, THEME_PRESETS } from '../lib/themes.js';
import type {
  AuthContextInfo,
  LogoId,
  MedicationId,
  ThemeMode,
  UserProfile
} from '../lib/types.js';
import { BrandLogo } from './BrandLogo.js';
import { DoseBadge, VIBRANT_DOSE_PALETTE, getDoseColor } from './DoseBadge.js';

type SettingsPage =
  | 'main'
  | 'dose-colors'
  | 'injection-sites'
  | 'appearance'
  | 'predictions'
  | 'connected-apps'
  | 'account';

interface SettingsModalProps {
  profile: UserProfile;
  auth: AuthContextInfo;
  onClose: () => void;
  onSaveProfile: (patch: Partial<UserProfile>) => Promise<void>;
  onOpenAllLogs: () => void;
  onOpenCalculators: () => void;
  onLogout: () => Promise<void>;
  onRefreshBootstrap: () => Promise<void>;
  onTriggerConfetti: () => void;
}

export function SettingsModal({
  profile,
  auth,
  onClose,
  onSaveProfile,
  onOpenAllLogs,
  onOpenCalculators,
  onLogout,
  onRefreshBootstrap,
  onTriggerConfetti
}: SettingsModalProps) {
  const [page, setPage] = useState<SettingsPage>('main');
  const [saving, setSaving] = useState(false);
  const [copiedToken, setCopiedToken] = useState(false);

  // Editable Profile fields
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [email, setEmail] = useState(profile.email);
  const [gender, setGender] = useState(profile.gender);
  const [ageRange, setAgeRange] = useState(profile.ageRange);
  const [heightFeet, setHeightFeet] = useState(String(Math.floor(profile.heightInches / 12)));
  const [heightRemInches, setHeightRemInches] = useState(String(profile.heightInches % 12));
  const [startWeightDisplay, setStartWeightDisplay] = useState(
    profile.startWeightLb !== null
      ? String(formatWeightValue(profile.startWeightLb, profile.units, 1))
      : ''
  );
  const [targetWeightDisplay, setTargetWeightDisplay] = useState(
    profile.targetWeightLb !== null
      ? String(formatWeightValue(profile.targetWeightLb, profile.units, 0))
      : ''
  );

  // Local Account switcher / admin creator state
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newIsAdmin, setNewIsAdmin] = useState(false);
  const [switchUser, setSwitchUser] = useState('');
  const [switchPass, setSwitchPass] = useState('');
  const [resetUserId, setResetUserId] = useState('');
  const [resetPass, setResetPass] = useState('');
  const [currPass, setCurrPass] = useState('');
  const [nextPass, setNextPass] = useState('');
  const [accountMsg, setAccountMsg] = useState<string | null>(null);

  const accent = profile.appearance.accentColor;
  const accentLight = profile.appearance.accentLightColor;
  const unitLabel = profile.units === 'metric' ? 'kg' : 'lb';

  async function savePatch(patch: Partial<UserProfile>) {
    setSaving(true);
    try {
      await onSaveProfile(patch);
    } finally {
      setSaving(false);
    }
  }

  async function saveBasicProfileDetails() {
    const inches = (Number(heightFeet) || 0) * 12 + (Number(heightRemInches) || 0);
    const parsedStart = Number(startWeightDisplay);
    const startWeightLb =
      startWeightDisplay.trim() && Number.isFinite(parsedStart) && parsedStart > 0
        ? profile.units === 'metric'
          ? Math.round(kgToLb(parsedStart) * 10) / 10
          : Math.round(parsedStart * 10) / 10
        : null;
    const parsedTarget = Number(targetWeightDisplay);
    const targetWeightLb =
      targetWeightDisplay.trim() && Number.isFinite(parsedTarget) && parsedTarget > 0
        ? profile.units === 'metric'
          ? Math.round(kgToLb(parsedTarget) * 10) / 10
          : Math.round(parsedTarget * 10) / 10
        : null;

    await savePatch({
      displayName: displayName.trim() || profile.displayName,
      email: email.trim(),
      gender,
      ageRange,
      heightInches: inches > 0 ? inches : profile.heightInches,
      startWeightLb,
      targetWeightLb
    });
  }

  function moveSite(idx: number, dir: -1 | 1) {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= profile.activeSites.length) return;
    const copy = [...profile.activeSites];
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    void savePatch({ activeSites: copy });
  }

  function toggleSite(site: string) {
    const active = profile.activeSites.includes(site);
    if (active && profile.activeSites.length <= 1) return;
    const next = active
      ? profile.activeSites.filter((s) => s !== site)
      : [...profile.activeSites, site];
    void savePatch({ activeSites: next });
  }

  const webhookUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/api/webhook/apple-health`
      : 'http://your-docker-host:3000/api/webhook/apple-health';

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-0 sm:p-4">
      <div className="dc-card w-full sm:max-w-xl h-full sm:h-auto sm:max-h-[90vh] sm:rounded-3xl overflow-hidden flex flex-col">
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <div className="flex items-center gap-2.5">
            {page !== 'main' && (
              <button
                type="button"
                onClick={() => setPage('main')}
                className="p-1.5 rounded-full hover:bg-white/10"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h2 className="text-lg font-bold">
              {page === 'main'
                ? 'Profile & Settings'
                : page === 'dose-colors'
                ? 'Dose Colors'
                : page === 'injection-sites'
                ? 'Injection Sites'
                : page === 'appearance'
                ? 'Appearance'
                : page === 'predictions'
                ? 'Prediction Settings'
                : page === 'connected-apps'
                ? 'Connected Apps & AI'
                : profile.isAdmin
                ? 'User Management (Admin)'
                : 'Account & Security'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {saving && <span className="text-xs text-[var(--dc-muted)]">Saving...</span>}
            <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {page === 'main' && (
            <>
              {/* Profile Card */}
              <div className="flex flex-col items-center gap-2">
                <div className="w-16 h-16 rounded-full dc-card-elevated flex items-center justify-center">
                  <User className="w-8 h-8 text-[var(--dc-muted)]" />
                </div>
                <div className="flex items-center gap-2 text-xs text-[var(--dc-muted)]">
                  <span>
                    Signed in as <strong>@{profile.username}</strong> ({profile.authProvider})
                  </span>
                  {profile.isAdmin && (
                    <span
                      className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider text-white"
                      style={{ backgroundColor: accent }}
                    >
                      Admin
                    </span>
                  )}
                </div>
              </div>

              <section className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)] text-sm">
                <div className="flex items-center justify-between px-4 py-3 gap-2">
                  <span className="text-[var(--dc-muted)]">Name</span>
                  <input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    onBlur={saveBasicProfileDetails}
                    className="bg-transparent text-right font-medium focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3 gap-2">
                  <span className="text-[var(--dc-muted)]">Email</span>
                  <input
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={saveBasicProfileDetails}
                    placeholder="Optional"
                    className="bg-transparent text-right focus:outline-none"
                  />
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[var(--dc-muted)]">Gender</span>
                  <select
                    value={gender}
                    onChange={(e) => {
                      setGender(e.target.value);
                      void savePatch({ gender: e.target.value });
                    }}
                    className="bg-transparent text-right focus:outline-none"
                  >
                    {['Male', 'Female', 'Other', 'Prefer not to say'].map((g) => (
                      <option key={g} value={g} className="bg-zinc-900">
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[var(--dc-muted)]">Age Range</span>
                  <select
                    value={ageRange}
                    onChange={(e) => {
                      setAgeRange(e.target.value);
                      void savePatch({ ageRange: e.target.value });
                    }}
                    className="bg-transparent text-right focus:outline-none"
                  >
                    {['18–24', '25–34', '35–44', '45–54', '55–64', '65+'].map((a) => (
                      <option key={a} value={a} className="bg-zinc-900">
                        {a}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[var(--dc-muted)]">Height</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="3"
                      max="7"
                      value={heightFeet}
                      onChange={(e) => setHeightFeet(e.target.value)}
                      onBlur={saveBasicProfileDetails}
                      className="w-10 text-right bg-black/20 rounded px-1.5 py-0.5"
                    />
                    <span className="text-xs text-[var(--dc-muted)]">ft</span>
                    <input
                      type="number"
                      min="0"
                      max="11"
                      value={heightRemInches}
                      onChange={(e) => setHeightRemInches(e.target.value)}
                      onBlur={saveBasicProfileDetails}
                      className="w-10 text-right bg-black/20 rounded px-1.5 py-0.5"
                    />
                    <span className="text-xs text-[var(--dc-muted)]">in</span>
                  </div>
                </div>
                <div className="flex items-center justify-between px-4 py-3 gap-2">
                  <div>
                    <div className="text-[var(--dc-muted)]">Starting Weight</div>
                    <div className="text-[11px] text-[var(--dc-muted)]/75">
                      Leave blank to use earliest logged weight
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      value={startWeightDisplay}
                      onChange={(e) => setStartWeightDisplay(e.target.value)}
                      onBlur={saveBasicProfileDetails}
                      placeholder="Auto"
                      className="w-20 text-right bg-black/20 rounded px-2 py-0.5 tabular-nums"
                    />
                    <span className="text-xs text-[var(--dc-muted)]">{unitLabel}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between px-4 py-3">
                  <span className="text-[var(--dc-muted)]">Target Weight</span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.5"
                      value={targetWeightDisplay}
                      onChange={(e) => setTargetWeightDisplay(e.target.value)}
                      onBlur={saveBasicProfileDetails}
                      className="w-20 text-right bg-black/20 rounded px-2 py-0.5 tabular-nums"
                    />
                    <span className="text-xs text-[var(--dc-muted)]">{unitLabel}</span>
                  </div>
                </div>
              </section>

              {/* Tracking Settings */}
              <section className="space-y-2">
                <h3 className="text-sm font-bold">Tracking settings</h3>
                <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)] text-sm">
                  <div className="flex items-center justify-between px-4 py-3">
                    <span>Units</span>
                    <select
                      value={profile.units}
                      onChange={(e) =>
                        void savePatch({ units: e.target.value as 'imperial' | 'metric' })
                      }
                      className="bg-transparent text-right focus:outline-none"
                    >
                      <option value="imperial" className="bg-zinc-900">
                        Imperial US (lb, ft)
                      </option>
                      <option value="metric" className="bg-zinc-900">
                        Metric (kg, cm)
                      </option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div>Dosage display unit</div>
                      <div className="text-xs text-[var(--dc-muted)]">
                        mL converts using your active supply concentration
                      </div>
                    </div>
                    <select
                      value={profile.doseUnit}
                      onChange={(e) =>
                        void savePatch({ doseUnit: e.target.value as 'mg' | 'mL' })
                      }
                      className="bg-transparent text-right focus:outline-none"
                    >
                      <option value="mg" className="bg-zinc-900">
                        Milligrams (mg)
                      </option>
                      <option value="mL" className="bg-zinc-900">
                        Milliliters (mL)
                      </option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3">
                    <span>Medication</span>
                    <select
                      value={profile.medication}
                      onChange={(e) =>
                        void savePatch({ medication: e.target.value as MedicationId })
                      }
                      className="bg-transparent text-right focus:outline-none"
                    >
                      {Object.keys(MEDICATIONS).map((m) => (
                        <option key={m} value={m} className="bg-zinc-900">
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between px-4 py-3">
                    <span>Shot schedule</span>
                    <select
                      value={profile.shotIntervalDays}
                      onChange={(e) =>
                        void savePatch({ shotIntervalDays: Number(e.target.value) })
                      }
                      className="bg-transparent text-right focus:outline-none"
                    >
                      {[1, 3, 4, 5, 6, 7, 10, 14].map((d) => (
                        <option key={d} value={d} className="bg-zinc-900">
                          Every {d} {d === 1 ? 'day' : 'days'}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={() => setPage('dose-colors')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span>Dose Colors</span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>

                  <button
                    type="button"
                    onClick={() => setPage('injection-sites')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span>Injection Sites</span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>

                  <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                    <div>
                      <div>Shot Assistant</div>
                      <div className="text-xs text-[var(--dc-muted)]">
                        Select vial &amp; calculate U-100 syringe mL draw when logging shots
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={profile.shotAssistantEnabled}
                      onChange={(e) =>
                        void savePatch({ shotAssistantEnabled: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--dc-accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                    <span>Next site on Home</span>
                    <input
                      type="checkbox"
                      checked={profile.showNextSiteOnHome}
                      onChange={(e) =>
                        void savePatch({ showNextSiteOnHome: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--dc-accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                    <span>Count expired supply</span>
                    <input
                      type="checkbox"
                      checked={profile.countExpiredSupply}
                      onChange={(e) =>
                        void savePatch({ countExpiredSupply: e.target.checked })
                      }
                      className="w-4 h-4 accent-[var(--dc-accent)]"
                    />
                  </label>
                </div>
              </section>

              {/* App Settings */}
              <section className="space-y-2">
                <h3 className="text-sm font-bold">App settings</h3>
                <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)] text-sm">
                  <button
                    type="button"
                    onClick={() => setPage('appearance')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Palette className="w-4 h-4 text-[var(--dc-muted)]" />
                      Appearance ({profile.appearance.accentName})
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('predictions')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[var(--dc-muted)]" />
                      Predictions &amp; Milestones
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('connected-apps')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-[var(--dc-muted)]" />
                      Connected apps (Apple Health, Authelia, AI)
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage('account')}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[var(--dc-muted)]" />
                      {profile.isAdmin
                        ? `User Management (Admin · ${auth.availableUsers.length})`
                        : 'Account & Security'}
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                </div>
              </section>

              {/* Tools & Data */}
              <section className="space-y-2">
                <h3 className="text-sm font-bold">Tools &amp; Data</h3>
                <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)] text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenAllLogs();
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-[var(--dc-muted)]" />
                      All logs, Import &amp; JSON/CSV Backup
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenCalculators();
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 hover:bg-white/5"
                  >
                    <span className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[var(--dc-muted)]" />
                      Calculators &amp; Tools (All 19)
                    </span>
                    <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                  </button>
                </div>
              </section>

              {!auth.autheliaUser && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="w-full py-3 rounded-full dc-card-elevated text-sm font-semibold flex items-center justify-center gap-2 hover:bg-white/10"
                >
                  <LogOut className="w-4 h-4" /> Sign out
                </button>
              )}

              <div className="text-center text-xs text-[var(--dc-muted)]">
                DoseCraft v1.0.0 · AGPLv3 FOSS · SQLite + Auto JSON Snapshot
              </div>
            </>
          )}

          {page === 'dose-colors' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs text-[var(--dc-muted)]">
                  Pick a vibrant theme color or custom color for each {profile.medication} dose step.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void savePatch({ doseColors: structuredClone(DEFAULT_DOSE_COLORS) })
                  }
                  className="px-3 py-1 rounded-full text-xs border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] shrink-0"
                >
                  Reset to vibrant defaults
                </button>
              </div>
              <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)]">
                {MEDICATIONS[profile.medication].standardDoses.map((dose) => {
                  const key = String(dose);
                  const currentColor = getDoseColor(
                    profile.medication,
                    dose,
                    profile.doseColors
                  );
                  const setColor = (hex: string) => {
                    const nextDoseColors = {
                      ...profile.doseColors,
                      [profile.medication]: {
                        ...(profile.doseColors?.[profile.medication] ?? {}),
                        [key]: hex
                      }
                    };
                    void savePatch({ doseColors: nextDoseColors });
                  };
                  return (
                    <div key={key} className="px-4 py-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <DoseBadge
                            medication={profile.medication}
                            dosageMg={dose}
                            doseColors={profile.doseColors}
                            size="md"
                          />
                          <span className="text-sm font-medium">{profile.medication}</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="text-sm text-[var(--dc-muted)]">{dose} mg</span>
                          <input
                            type="color"
                            value={currentColor}
                            onChange={(e) => setColor(e.target.value)}
                            className="w-7 h-7 rounded-full cursor-pointer bg-transparent border-0"
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 justify-end flex-wrap">
                        {VIBRANT_DOSE_PALETTE.map((hex) => (
                          <button
                            key={hex}
                            type="button"
                            onClick={() => setColor(hex)}
                            title={hex}
                            className="w-4 h-4 rounded-full transition-transform hover:scale-110"
                            style={{
                              backgroundColor: hex,
                              outline:
                                currentColor.toLowerCase() === hex.toLowerCase()
                                  ? '2px solid #ffffff'
                                  : 'none',
                              outlineOffset: '1.5px'
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {page === 'injection-sites' && (
            <div className="space-y-5">
              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
                  Active Rotation ({profile.activeSites.length})
                </h3>
                <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)]">
                  {profile.activeSites.map((site, idx) => (
                    <div key={site} className="flex items-center justify-between px-4 py-3 text-sm">
                      <span>{site}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => moveSite(idx, -1)}
                          className="p-1.5 rounded hover:bg-white/10"
                          title="Move up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSite(idx, 1)}
                          className="p-1.5 rounded hover:bg-white/10"
                          title="Move down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <input
                          type="checkbox"
                          checked
                          onChange={() => toggleSite(site)}
                          className="w-4 h-4 ml-1 accent-[var(--dc-accent)]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--dc-muted)]">
                  Available Sites
                </h3>
                <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)]">
                  {ALL_INJECTION_SITES.filter((s) => !profile.activeSites.includes(s)).map((site) => (
                    <label
                      key={site}
                      className="flex items-center justify-between px-4 py-3 text-sm cursor-pointer"
                    >
                      <span className="text-[var(--dc-muted)]">{site}</span>
                      <input
                        type="checkbox"
                        checked={false}
                        onChange={() => toggleSite(site)}
                        className="w-4 h-4 accent-[var(--dc-accent)]"
                      />
                    </label>
                  ))}
                </div>
              </section>
            </div>
          )}

          {page === 'appearance' && (
            <div className="space-y-5">
              {/* Theme Mode */}
              <div className="dc-card-elevated rounded-2xl p-4 flex items-center justify-between">
                <span className="text-sm font-medium">Theme</span>
                <select
                  value={profile.appearance.themeMode}
                  onChange={(e) =>
                    void savePatch({
                      appearance: {
                        ...profile.appearance,
                        themeMode: e.target.value as ThemeMode
                      }
                    })
                  }
                  className="bg-transparent text-sm font-semibold text-right focus:outline-none"
                >
                  <option value="dark" className="bg-zinc-900">Dark</option>
                  <option value="light" className="bg-zinc-900">Light</option>
                  <option value="system" className="bg-zinc-900">System</option>
                </select>
              </div>

              {/* App Icon / Logo Switcher */}
              <section className="space-y-2">
                <h3 className="text-sm font-bold">App Icon &amp; Logo</h3>
                <div className="grid grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'orbit', label: 'A · Phase Orbit' },
                      { id: 'drop', label: 'B · Drop & Pulse' },
                      { id: 'rings', label: 'C · Rings & Trend' }
                    ] as Array<{ id: LogoId; label: string }>
                  ).map((item) => {
                    const active = profile.appearance.logoId === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          void savePatch({
                            appearance: { ...profile.appearance, logoId: item.id }
                          })
                        }
                        className="dc-card-elevated rounded-2xl p-3 flex flex-col items-center gap-2 border transition"
                        style={
                          active
                            ? { borderColor: accent, boxShadow: `0 0 0 1px ${accent}` }
                            : undefined
                        }
                      >
                        <BrandLogo
                          logoId={item.id}
                          accentColor={accent}
                          accentLightColor={accentLight}
                          className="w-12 h-12"
                        />
                        <span className="text-xs font-medium">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Curated Themes & 24-Color Picker */}
              <section className="dc-card-elevated rounded-2xl p-4 space-y-3">
                <div className="text-sm font-semibold">
                  Main color — {profile.appearance.accentName}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {THEME_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() =>
                        void savePatch({
                          appearance: {
                            ...profile.appearance,
                            accentColor: preset.hex,
                            accentLightColor: preset.lightHex,
                            accentName: preset.name
                          }
                        })
                      }
                      className="px-2.5 py-1 rounded-full text-xs border flex items-center gap-1.5"
                      style={
                        profile.appearance.accentColor.toLowerCase() === preset.hex.toLowerCase()
                          ? { borderColor: preset.hex, backgroundColor: 'var(--dc-card)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: preset.hex }} />
                      {preset.name}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-3 pt-2">
                  {PALETTE_24_SWATCHES.map((swatch) => {
                    const active =
                      profile.appearance.accentColor.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.name}
                        type="button"
                        title={swatch.name}
                        onClick={() =>
                          void savePatch({
                            appearance: {
                              ...profile.appearance,
                              accentColor: swatch.hex,
                              accentLightColor: swatch.lightHex,
                              accentName: swatch.name
                            }
                          })
                        }
                        className="w-8 h-8 rounded-full transition-transform hover:scale-110"
                        style={{
                          background: `linear-gradient(135deg, ${swatch.lightHex}, ${swatch.hex})`,
                          outline: active ? `2.5px solid #ffffff` : 'none',
                          outlineOffset: '2px'
                        }}
                      />
                    );
                  })}
                </div>
              </section>

              {/* Effects & Feedback */}
              <section className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)] text-sm">
                <label className="flex items-center justify-between px-4 py-3 cursor-pointer">
                  <div>
                    <div>Celebrations</div>
                    <div className="text-xs text-[var(--dc-muted)]">Confetti when you log progress</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={profile.appearance.celebrationsEnabled}
                    onChange={(e) => {
                      void savePatch({
                        appearance: {
                          ...profile.appearance,
                          celebrationsEnabled: e.target.checked
                        }
                      });
                      if (e.target.checked) onTriggerConfetti();
                    }}
                    className="w-4 h-4 accent-[var(--dc-accent)]"
                  />
                </label>
                <div className="flex items-center justify-between px-4 py-3">
                  <span>Celebration style</span>
                  <select
                    value={profile.appearance.celebrationStyle}
                    onChange={(e) => {
                      const style = e.target.value as 'fountain' | 'burst' | 'rain';
                      void savePatch({
                        appearance: { ...profile.appearance, celebrationStyle: style }
                      });
                      onTriggerConfetti();
                    }}
                    className="bg-transparent text-right focus:outline-none"
                  >
                    <option value="fountain" className="bg-zinc-900">Fountain</option>
                    <option value="burst" className="bg-zinc-900">Burst</option>
                    <option value="rain" className="bg-zinc-900">Rain</option>
                  </select>
                </div>
              </section>
            </div>
          )}

          {page === 'predictions' && (
            <div className="space-y-4 text-sm">
              <div className="dc-card-elevated rounded-2xl divide-y divide-[var(--dc-border)]">
                <div className="flex items-center justify-between px-4 py-3">
                  <span>Horizon</span>
                  <select
                    value={profile.predictions.horizonMonths}
                    onChange={(e) =>
                      void savePatch({
                        predictions: {
                          ...profile.predictions,
                          horizonMonths: Number(e.target.value)
                        }
                      })
                    }
                    className="bg-transparent text-right focus:outline-none"
                  >
                    {[6, 12, 18, 24].map((m) => (
                      <option key={m} value={m} className="bg-zinc-900">
                        {m} months
                      </option>
                    ))}
                  </select>
                </div>
                {(
                  [
                    ['alwaysShowTargetDate', 'Always show target date'],
                    ['bmiMilestones', 'BMI milestones'],
                    ['percentMilestones', '% milestones'],
                    ['anniversaries', 'Anniversaries'],
                    ['onederland', 'Onederland (199 lb milestone)'],
                    ['supplyEvents', 'Supply'],
                    ['pastEvents', 'Past events']
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center justify-between px-4 py-3 cursor-pointer">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={profile.predictions[key]}
                      onChange={(e) =>
                        void savePatch({
                          predictions: { ...profile.predictions, [key]: e.target.checked }
                        })
                      }
                      className="w-4 h-4 accent-[var(--dc-accent)]"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          {page === 'connected-apps' && (
            <div className="space-y-5 text-sm">
              {/* Apple Health iOS Shortcut Webhook */}
              <section className="dc-card-elevated rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold">Apple Health (iOS Shortcut Webhook)</div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400">
                    READY
                  </span>
                </div>
                <p className="text-xs text-[var(--dc-muted)] leading-relaxed">
                  Create an iOS Automation or Shortcut that reads your latest Weight sample from
                  Apple Health and sends a POST request to your self-hosted DoseCraft endpoint:
                </p>
                <div className="bg-black/30 rounded-xl p-3 font-mono text-[11px] break-all space-y-1.5">
                  <div>POST {webhookUrl}</div>
                  <div>Header: X-API-Token: {profile.apiToken}</div>
                  <div>Body: {`{"weight": 188.4, "unit": "${unitLabel}"}`}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(profile.apiToken);
                      setCopiedToken(true);
                      setTimeout(() => setCopiedToken(false), 1800);
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs border border-[var(--dc-border-strong)] inline-flex items-center gap-1.5"
                  >
                    {copiedToken ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedToken ? 'Token Copied' : 'Copy API Token'}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.regenerateToken();
                      await onRefreshBootstrap();
                    }}
                    className="px-3.5 py-1.5 rounded-full text-xs border border-[var(--dc-border-strong)] inline-flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Rotate Token
                  </button>
                </div>
              </section>

              {/* Authelia SSO Status */}
              <section className="dc-card-elevated rounded-2xl p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400" /> Authelia Reverse-Proxy SSO
                  </div>
                  <span className="text-xs text-[var(--dc-muted)]">
                    {auth.autheliaEnabled ? 'Proxy Trust ON' : 'Proxy Trust OFF'}
                  </span>
                </div>
                <p className="text-xs text-[var(--dc-muted)]">
                  Set <code>AUTH_TRUST_PROXY_HEADERS=true</code> in <code>docker-compose.yml</code>{' '}
                  when running behind Authelia + Traefik/Nginx/SWAG. Incoming{' '}
                  <code>Remote-User</code> headers automatically sign in or provision each user.
                </p>
              </section>

              {/* Wisdom AI Provider */}
              <section className="dc-card-elevated rounded-2xl p-4 space-y-3">
                <div className="font-bold">Wisdom AI Endpoint (Optional)</div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[var(--dc-muted)]">Provider</span>
                  <select
                    value={profile.aiConfig.provider}
                    onChange={(e) =>
                      void savePatch({
                        aiConfig: {
                          ...profile.aiConfig,
                          provider: e.target.value as UserProfile['aiConfig']['provider']
                        }
                      })
                    }
                    className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-xs"
                  >
                    <option value="offline">Offline Clinical Library Only</option>
                    <option value="ollama">Local Ollama (LAN)</option>
                    <option value="openai">OpenAI API</option>
                    <option value="gemini">Google Gemini API</option>
                  </select>
                </div>
                {profile.aiConfig.provider === 'ollama' && (
                  <div className="space-y-2">
                    <input
                      value={profile.aiConfig.baseUrl}
                      onChange={(e) =>
                        void savePatch({
                          aiConfig: { ...profile.aiConfig, baseUrl: e.target.value }
                        })
                      }
                      placeholder="http://192.168.1.50:11434"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      value={profile.aiConfig.model}
                      onChange={(e) =>
                        void savePatch({
                          aiConfig: { ...profile.aiConfig, model: e.target.value }
                        })
                      }
                      placeholder="llama3.2"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                )}
                {(profile.aiConfig.provider === 'openai' ||
                  profile.aiConfig.provider === 'gemini') && (
                  <div className="space-y-2">
                    <input
                      type="password"
                      value={profile.aiConfig.apiKey}
                      onChange={(e) =>
                        void savePatch({
                          aiConfig: { ...profile.aiConfig, apiKey: e.target.value }
                        })
                      }
                      placeholder="API Key"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      value={profile.aiConfig.model}
                      onChange={(e) =>
                        void savePatch({
                          aiConfig: { ...profile.aiConfig, model: e.target.value }
                        })
                      }
                      placeholder={
                        profile.aiConfig.provider === 'gemini' ? 'gemini-2.5-flash' : 'gpt-4o-mini'
                      }
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                )}
              </section>
            </div>
          )}

          {page === 'account' && (
            <div className="space-y-5 text-sm">
              {accountMsg && (
                <div className="dc-card-elevated rounded-xl px-3 py-2 text-xs text-emerald-400">
                  {accountMsg}
                </div>
              )}

              {/* User Directory */}
              <section className="dc-card-elevated rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="font-bold">
                    {profile.isAdmin ? 'System User Directory' : 'Profiles'}
                  </div>
                  <span className="text-[11px] text-[var(--dc-muted)]">
                    {auth.allowPublicRegistration
                      ? 'Public registration ON'
                      : 'Admin-only creation'}
                  </span>
                </div>
                <div className="divide-y divide-[var(--dc-border)]">
                  {auth.availableUsers.map((u) => (
                    <div key={u.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <strong>{u.displayName}</strong>
                          <span className="text-[var(--dc-muted)]">@{u.username}</span>
                          <span
                            className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase"
                            style={
                              u.isAdmin
                                ? { backgroundColor: 'var(--dc-accent-soft)', color: accentLight }
                                : { backgroundColor: 'rgba(148,163,184,0.16)', color: 'var(--dc-muted)' }
                            }
                          >
                            {u.isAdmin ? 'Admin' : 'User'}
                          </span>
                          <span className="text-[10px] text-[var(--dc-muted)]">({u.authProvider})</span>
                        </div>
                        <div className="text-[11px] text-[var(--dc-muted)] mt-0.5">
                          {u.shotsCount} shots · {u.logsCount} check-ins
                          {u.email ? ` · ${u.email}` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {u.id === profile.id ? (
                          <span className="text-emerald-400 font-semibold px-2">Active</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setSwitchUser(u.username)}
                            className="px-2.5 py-1 rounded-full border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)]"
                          >
                            Switch
                          </button>
                        )}
                        {profile.isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.adminUpdateUser(u.id, { isAdmin: !u.isAdmin });
                                  await onRefreshBootstrap();
                                  setAccountMsg(
                                    `${u.isAdmin ? 'Removed admin from' : 'Granted admin to'} @${u.username}`
                                  );
                                } catch (err) {
                                  setAccountMsg(
                                    err instanceof Error ? err.message : 'Role update failed'
                                  );
                                }
                              }}
                              className="px-2 py-1 rounded-full border border-[var(--dc-border)] hover:border-[var(--dc-accent)] text-[11px]"
                              title="Toggle Admin role"
                            >
                              {u.isAdmin ? 'Demote' : 'Make Admin'}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetUserId(u.id);
                                setResetPass('');
                              }}
                              className="p-1.5 rounded-full hover:bg-white/10 text-[var(--dc-muted)]"
                              title="Reset password"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                            </button>
                            {u.id !== profile.id && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await api.adminDeleteUser(u.id);
                                    await onRefreshBootstrap();
                                    setAccountMsg(`Deleted user @${u.username}`);
                                  } catch (err) {
                                    setAccountMsg(
                                      err instanceof Error ? err.message : 'Delete failed'
                                    );
                                  }
                                }}
                                className="p-1.5 rounded-full hover:bg-red-500/15 text-red-400"
                                title="Delete user"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {switchUser && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.login(switchUser, switchPass);
                      setSwitchUser('');
                      setSwitchPass('');
                      await onRefreshBootstrap();
                      setAccountMsg('Switched account!');
                    } catch (err) {
                      setAccountMsg(err instanceof Error ? err.message : 'Switch failed');
                    }
                  }}
                  className="dc-card-elevated rounded-2xl p-4 space-y-3"
                >
                  <div className="font-bold text-xs">Sign in as @{switchUser}</div>
                  <input
                    type="password"
                    value={switchPass}
                    onChange={(e) => setSwitchPass(e.target.value)}
                    placeholder="Password"
                    className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    required
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      style={{ backgroundColor: accent }}
                      className="px-4 py-2 rounded-full text-xs font-semibold text-white"
                    >
                      Switch User
                    </button>
                    <button
                      type="button"
                      onClick={() => setSwitchUser('')}
                      className="px-4 py-2 rounded-full text-xs border border-[var(--dc-border)]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {profile.isAdmin && resetUserId && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.adminUpdateUser(resetUserId, { password: resetPass });
                      setResetUserId('');
                      setResetPass('');
                      setAccountMsg('Password updated!');
                    } catch (err) {
                      setAccountMsg(err instanceof Error ? err.message : 'Reset failed');
                    }
                  }}
                  className="dc-card-elevated rounded-2xl p-4 space-y-3"
                >
                  <div className="font-bold text-xs">
                    Reset password for @
                    {auth.availableUsers.find((x) => x.id === resetUserId)?.username}
                  </div>
                  <input
                    type="password"
                    value={resetPass}
                    onChange={(e) => setResetPass(e.target.value)}
                    placeholder="New password (min 4 chars)"
                    className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    required
                  />
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      style={{ backgroundColor: accent }}
                      className="px-4 py-2 rounded-full text-xs font-semibold text-white"
                    >
                      Save Password
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetUserId('')}
                      className="px-4 py-2 rounded-full text-xs border border-[var(--dc-border)]"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {/* Admin-Only Create New User */}
              {profile.isAdmin ? (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.adminCreateUser({
                        username: newUsername,
                        displayName: newDisplayName,
                        email: newEmail,
                        password: newPassword,
                        isAdmin: newIsAdmin
                      });
                      setNewUsername('');
                      setNewDisplayName('');
                      setNewEmail('');
                      setNewPassword('');
                      setNewIsAdmin(false);
                      await onRefreshBootstrap();
                      setAccountMsg('New user created by System Admin!');
                    } catch (err) {
                      setAccountMsg(err instanceof Error ? err.message : 'Failed to create user');
                    }
                  }}
                  className="dc-card-elevated rounded-2xl p-4 space-y-3"
                >
                  <div className="font-bold">Create New User (Admin Only)</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={newUsername}
                      onChange={(e) => setNewUsername(e.target.value)}
                      placeholder="Username (e.g. alex)"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                      required
                    />
                    <input
                      value={newDisplayName}
                      onChange={(e) => setNewDisplayName(e.target.value)}
                      placeholder="Display Name (optional)"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="Email (optional)"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                    />
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Initial password (min 4 chars)"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                      required
                    />
                  </div>
                  <label className="flex items-center gap-2 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newIsAdmin}
                      onChange={(e) => setNewIsAdmin(e.target.checked)}
                      className="w-4 h-4 accent-[var(--dc-accent)]"
                    />
                    <span>Grant System Admin privileges</span>
                  </label>
                  <button
                    type="submit"
                    style={{ backgroundColor: accent }}
                    className="px-4 py-2 rounded-full text-xs font-semibold text-white"
                  >
                    Create User
                  </button>
                </form>
              ) : (
                <div className="dc-card-elevated rounded-2xl p-4 text-xs text-[var(--dc-muted)]">
                  Only a System Administrator can create or delete user accounts.
                </div>
              )}

              {/* Change My Own Password */}
              {profile.authProvider === 'local' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await api.changePassword(currPass, nextPass);
                      setCurrPass('');
                      setNextPass('');
                      setAccountMsg('Your password has been updated!');
                    } catch (err) {
                      setAccountMsg(
                        err instanceof Error ? err.message : 'Password update failed'
                      );
                    }
                  }}
                  className="dc-card-elevated rounded-2xl p-4 space-y-3"
                >
                  <div className="font-bold">Change My Password</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="password"
                      value={currPass}
                      onChange={(e) => setCurrPass(e.target.value)}
                      placeholder="Current password"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                      required
                    />
                    <input
                      type="password"
                      value={nextPass}
                      onChange={(e) => setNextPass(e.target.value)}
                      placeholder="New password (min 4 chars)"
                      className="w-full bg-black/20 border border-[var(--dc-border)] rounded-xl px-3 py-2 text-xs"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-full text-xs font-semibold border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)]"
                  >
                    Update Password
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
