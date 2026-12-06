import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  ChevronRight,
  Download,
  Edit3,
  Flame,
  Moon,
  Scale,
  Smile,
  Sparkles,
  Syringe,
  Trash2,
  Upload,
  VolumeX,
  Wind,
  X
} from 'lucide-react';
import {
  CRAVINGS_OPTIONS,
  ENERGY_OPTIONS,
  FOOD_NOISE_OPTIONS,
  HUNGER_OPTIONS,
  MOOD_OPTIONS,
  SLEEP_QUALITY_OPTIONS,
  STOOL_EASE_OPTIONS
} from '../lib/clinical-data.js';
import { formatWeightLabel, formatWeightValue, parseSideEffect } from '../lib/pk-engine.js';

function optionLabel(
  val: number | null | undefined,
  options: ReadonlyArray<{ value: number; label: string }>
): string | null {
  if (val === null || val === undefined) return null;
  return options.find((o) => o.value === val)?.label ?? null;
}
import type { DailyLog, ShotLog, UserProfile } from '../lib/types.js';
import { DoseBadge } from './DoseBadge.js';

interface AllLogsModalProps {
  profile: UserProfile;
  shots: ShotLog[];
  dailyLogs: DailyLog[];
  initialTab?: 'logs' | 'import';
  onClose: () => void;
  onEditShot: (shot: ShotLog) => void;
  onDeleteShot: (id: string) => Promise<void>;
  onEditDailyLog: (date: string) => void;
  onDeleteDailyLog: (id: string) => Promise<void>;
  onImport: (format: 'json' | 'csv', content: string) => Promise<{
    imported: { shots: number; dailyLogs: number; supplyItems: number };
    skipped: { shots: number; dailyLogs: number; supplyItems: number };
  }>;
  onLoadDemo: () => Promise<void>;
}

function localDateIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDayShort(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  const dt = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
}

function formatDayWithMonth(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) return 'Today';
  const dt = new Date(`${dateStr}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function hasAnyEffects(log: DailyLog): boolean {
  return Boolean(
    log.hunger ||
      log.foodNoise ||
      log.cravings ||
      log.mood ||
      log.energy ||
      log.stoolEase ||
      log.sleepQuality ||
      log.feelings.length > 0 ||
      log.sideEffects.length > 0
  );
}

export function AllLogsModal({
  profile,
  shots,
  dailyLogs,
  initialTab = 'logs',
  onClose,
  onEditShot,
  onDeleteShot,
  onEditDailyLog,
  onDeleteDailyLog,
  onImport,
  onLoadDemo
}: AllLogsModalProps) {
  const [tab, setTab] = useState<'logs' | 'import'>(initialTab);
  const [view, setView] = useState<'shots' | 'weight' | 'effects'>('shots');
  const [editMode, setEditMode] = useState(false);
  const [importFormat, setImportFormat] = useState<'csv' | 'json'>('csv');
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [duplicateWarning, setDuplicateWarning] = useState<string | null>(null);
  const [loadingDemo, setLoadingDemo] = useState(false);

  const accent = profile.appearance.accentColor;
  const todayStr = useMemo(() => localDateIso(), []);
  const unitSuffix = profile.units === 'metric' ? 'kg' : 'lb';

  const weightGroups = useMemo(() => {
    const sortedAsc = [...dailyLogs]
      .filter((l) => l.weightLb !== null)
      .sort((a, b) => a.date.localeCompare(b.date));

    const prevMap = new Map<string, number | null>();
    sortedAsc.forEach((log, idx) => {
      if (idx === 0 || log.weightLb === null) {
        prevMap.set(log.id, null);
      } else {
        const prev = sortedAsc[idx - 1].weightLb;
        if (prev === null) {
          prevMap.set(log.id, null);
        } else {
          const curVal = formatWeightValue(log.weightLb, profile.units, 1);
          const prevVal = formatWeightValue(prev, profile.units, 1);
          prevMap.set(log.id, Math.round((curVal - prevVal) * 10) / 10);
        }
      }
    });

    const sortedDesc = [...sortedAsc].reverse();
    const groups: { monthLabel: string; items: { log: DailyLog; delta: number | null }[] }[] = [];
    sortedDesc.forEach((log) => {
      const dt = new Date(`${log.date}T12:00:00`);
      const monthLabel = Number.isNaN(dt.getTime())
        ? log.date.slice(0, 7)
        : dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      const last = groups[groups.length - 1];
      const delta = prevMap.get(log.id) ?? null;
      if (last && last.monthLabel === monthLabel) {
        last.items.push({ log, delta });
      } else {
        groups.push({ monthLabel, items: [{ log, delta }] });
      }
    });
    return groups;
  }, [dailyLogs, profile.units]);

  const effectsDays = useMemo(() => {
    return [...dailyLogs]
      .filter((l) => l.weightLb !== null || hasAnyEffects(l))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [dailyLogs]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setImportText(text);
    setImportFormat(file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
  }

  async function runImport() {
    if (!importText.trim()) return;
    setStatusMsg(null);
    setDuplicateWarning(null);
    try {
      const res = await onImport(importFormat, importText);
      const imported = res.imported ?? { shots: 0, dailyLogs: 0, supplyItems: 0 };
      const skipped = res.skipped ?? { shots: 0, dailyLogs: 0, supplyItems: 0 };
      setStatusMsg(
        `Imported ${imported.shots} shots, ${imported.dailyLogs} daily logs, ${imported.supplyItems} supply items.`
      );
      const totalSkipped = skipped.shots + skipped.dailyLogs + skipped.supplyItems;
      if (totalSkipped > 0) {
        const parts: string[] = [];
        if (skipped.shots > 0) parts.push(`${skipped.shots} ${skipped.shots === 1 ? 'shot' : 'shots'}`);
        if (skipped.dailyLogs > 0) {
          parts.push(`${skipped.dailyLogs} ${skipped.dailyLogs === 1 ? 'daily log' : 'daily logs'}`);
        }
        if (skipped.supplyItems > 0) {
          parts.push(`${skipped.supplyItems} ${skipped.supplyItems === 1 ? 'supply item' : 'supply items'}`);
        }
        setDuplicateWarning(
          `Skipped ${totalSkipped} identical ${totalSkipped === 1 ? 'entry' : 'entries'} to prevent duplicates (${parts.join(', ')}).`
        );
      }
      setImportText('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Import failed');
    }
  }

  async function handleDemo() {
    setLoadingDemo(true);
    try {
      await onLoadDemo();
      setStatusMsg('Loaded 12-week sample Tirzepatide journey!');
    } finally {
      setLoadingDemo(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="dc-card w-full max-w-2xl max-h-[88vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('logs')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition"
              style={
                tab === 'logs'
                  ? { backgroundColor: accent, color: '#fff' }
                  : { color: 'var(--dc-muted)' }
              }
            >
              All logs ({shots.length + dailyLogs.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('import')}
              className="px-3.5 py-1.5 rounded-full text-xs font-semibold transition"
              style={
                tab === 'import'
                  ? { backgroundColor: accent, color: '#fff' }
                  : { color: 'var(--dc-muted)' }
              }
            >
              Import / Export
            </button>
          </div>
          <div className="flex items-center gap-2">
            {tab === 'logs' && (
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className="text-xs font-medium px-2.5 py-1 rounded-full hover:bg-white/10 transition"
                style={{ color: editMode ? accent : 'var(--dc-muted)' }}
              >
                {editMode ? 'Done' : 'Edit list'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-full hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {tab === 'logs' ? (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* 3-Tab Segmented Switcher + Load Demo */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex-1 min-w-[230px] grid grid-cols-3 p-1 rounded-full bg-white/[0.06] border border-[var(--dc-border)]">
                {(
                  [
                    { id: 'shots', label: `Shots` },
                    { id: 'weight', label: `Weight` },
                    { id: 'effects', label: `Effects` }
                  ] as const
                ).map((item) => {
                  const active = view === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setView(item.id)}
                      className={`py-1.5 rounded-full text-xs font-semibold transition ${
                        active ? 'bg-white/[0.16] text-white shadow-sm' : 'text-[var(--dc-muted)] hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleDemo}
                disabled={loadingDemo}
                className="px-3 py-1.5 rounded-full text-xs font-medium border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] flex items-center gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {loadingDemo ? 'Loading...' : 'Load 12-week demo'}
              </button>
            </div>

            {statusMsg && (
              <div className="dc-card-elevated rounded-xl px-3 py-2 text-xs text-emerald-400">
                {statusMsg}
              </div>
            )}

            {/* Shots View */}
            {view === 'shots' && (
              <div className="space-y-2.5">
                {shots.length === 0 ? (
                  <div className="dc-card-elevated rounded-2xl p-6 text-center text-xs text-[var(--dc-muted)]">
                    No shots logged yet.
                  </div>
                ) : (
                  shots.map((shot) => (
                    <div
                      key={shot.id}
                      className="dc-card-elevated rounded-2xl p-3.5 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <DoseBadge
                          medication={shot.medication}
                          dosageMg={shot.dosageMg}
                          doseColors={profile.doseColors}
                          size="md"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 font-semibold text-sm">
                            <Syringe className="w-3.5 h-3.5 text-[var(--dc-muted)]" />
                            <span>
                              {shot.medication} · {shot.dosageMg} mg
                            </span>
                          </div>
                          <div className="text-xs text-[var(--dc-muted)] truncate">
                            {new Date(shot.loggedAt).toLocaleString()} · {shot.site}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEditShot(shot)}
                          className="p-2 rounded-full hover:bg-white/10 text-[var(--dc-muted)]"
                          title="Edit shot"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteShot(shot.id)}
                          className="p-2 rounded-full hover:bg-red-500/15 text-red-400"
                          title="Delete shot"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Weight Month-Grouped View */}
            {view === 'weight' && (
              <div className="space-y-5">
                {weightGroups.length === 0 ? (
                  <div className="dc-card-elevated rounded-2xl p-6 text-center text-xs text-[var(--dc-muted)]">
                    No weight entries logged yet.
                  </div>
                ) : (
                  weightGroups.map((group) => (
                    <div key={group.monthLabel} className="space-y-2">
                      <h3 className="text-lg font-bold tracking-tight px-1">{group.monthLabel}</h3>
                      <div className="dc-card-elevated rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
                        {group.items.map(({ log, delta }) => {
                          const hasEffects = hasAnyEffects(log);
                          const deltaText =
                            delta === null
                              ? null
                              : delta > 0
                                ? `↑ +${delta} ${unitSuffix}`
                                : `↓ ${delta} ${unitSuffix}`;
                          return (
                            <div
                              key={log.id}
                              onClick={() => {
                                if (!editMode) {
                                  onClose();
                                  onEditDailyLog(log.date);
                                }
                              }}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition cursor-pointer"
                            >
                              <div className="flex items-center gap-2 min-w-[110px]">
                                <span className="text-sm font-medium">
                                  {formatDayShort(log.date, todayStr)}
                                </span>
                                {hasEffects && (
                                  <span title="Effects logged on this day">
                                    <Activity className="w-3.5 h-3.5 text-[var(--dc-muted)]" />
                                  </span>
                                )}
                                {log.source === 'apple_health' && (
                                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                                    AH
                                  </span>
                                )}
                              </div>

                              <div className="text-sm font-semibold tabular-nums">
                                {log.weightLb !== null && formatWeightLabel(log.weightLb, profile.units, 1)}
                              </div>

                              <div className="flex items-center gap-2 min-w-[95px] justify-end">
                                {deltaText && (
                                  <span
                                    className={`text-xs font-semibold tabular-nums ${
                                      delta !== null && delta > 0 ? 'text-amber-400' : 'text-emerald-400'
                                    }`}
                                  >
                                    {deltaText}
                                  </span>
                                )}
                                {editMode ? (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void onDeleteDailyLog(log.id);
                                    }}
                                    className="p-1.5 rounded-full hover:bg-red-500/15 text-red-400"
                                    title="Delete entry"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <ChevronRight className="w-4 h-4 text-[var(--dc-muted)]" />
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Effects Bento Grid View */}
            {view === 'effects' && (
              <div className="space-y-6">
                {effectsDays.length === 0 ? (
                  <div className="dc-card-elevated rounded-2xl p-6 text-center text-xs text-[var(--dc-muted)]">
                    No effects or check-ins logged yet.
                  </div>
                ) : (
                  effectsDays.map((log) => {
                    const parsedEffects = log.sideEffects
                      .filter((e) => e && e !== 'None')
                      .map(parseSideEffect);
                    const hungerLabel = optionLabel(log.hunger, HUNGER_OPTIONS);
                    const noiseLabel = optionLabel(log.foodNoise, FOOD_NOISE_OPTIONS);
                    const cravingsLabel = optionLabel(log.cravings, CRAVINGS_OPTIONS);
                    const moodLabel = optionLabel(log.mood, MOOD_OPTIONS);
                    const energyLabel = optionLabel(log.energy, ENERGY_OPTIONS);
                    const stoolLabel = optionLabel(log.stoolEase, STOOL_EASE_OPTIONS);
                    const sleepLabel = optionLabel(log.sleepQuality, SLEEP_QUALITY_OPTIONS);
                    return (
                      <div key={log.id} className="space-y-2.5">
                        <div className="flex items-center justify-between px-1">
                          <h3 className="text-base font-bold">
                            {formatDayWithMonth(log.date, todayStr)}
                          </h3>
                          <div className="flex items-center gap-1">
                            {editMode && (
                              <button
                                type="button"
                                onClick={() => onDeleteDailyLog(log.id)}
                                className="p-1.5 rounded-full hover:bg-red-500/15 text-red-400"
                                title="Delete check-in"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onEditDailyLog(log.date);
                              }}
                              className="p-1.5 rounded-full hover:bg-white/10 text-[var(--dc-muted)]"
                              title="Edit check-in"
                            >
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {log.weightLb !== null && (
                            <div className="rounded-xl px-3 py-2 bg-white/[0.05] border border-white/[0.06] min-w-[82px]">
                              <div className="text-[11px] text-[var(--dc-muted)]">Weight</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Scale className="w-3.5 h-3.5 text-[var(--dc-muted)]" />
                                {formatWeightLabel(log.weightLb, profile.units, 1)}
                              </div>
                            </div>
                          )}

                          {hungerLabel && (
                            <div className="rounded-xl px-3 py-2 bg-purple-500/12 border border-purple-500/20 min-w-[100px]">
                              <div className="text-[11px] text-purple-300 font-medium">Hunger</div>
                              <div className="text-sm font-semibold mt-0.5">{hungerLabel}</div>
                            </div>
                          )}

                          {noiseLabel && (
                            <div className="rounded-xl px-3 py-2 bg-rose-500/12 border border-rose-500/20 min-w-[102px]">
                              <div className="text-[11px] text-rose-300 font-medium">Food noise</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <VolumeX className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                                {noiseLabel}
                              </div>
                            </div>
                          )}

                          {cravingsLabel && (
                            <div className="rounded-xl px-3 py-2 bg-amber-500/12 border border-amber-500/20 min-w-[92px]">
                              <div className="text-[11px] text-amber-300 font-medium">Cravings</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Flame className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                {cravingsLabel}
                              </div>
                            </div>
                          )}

                          {moodLabel && (
                            <div className="rounded-xl px-3 py-2 bg-indigo-500/12 border border-indigo-500/20 min-w-[96px]">
                              <div className="text-[11px] text-indigo-300 font-medium">Mood</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Smile className="w-3.5 h-3.5 text-indigo-300 shrink-0" />
                                {moodLabel}
                              </div>
                            </div>
                          )}

                          {energyLabel && (
                            <div className="rounded-xl px-3 py-2 bg-fuchsia-500/12 border border-fuchsia-500/20 min-w-[96px]">
                              <div className="text-[11px] text-fuchsia-300 font-medium">Energy</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <BatteryCharging className="w-3.5 h-3.5 text-fuchsia-300 shrink-0" />
                                {energyLabel}
                              </div>
                            </div>
                          )}

                          {log.feelings.length > 0 && (
                            <div
                              className={`rounded-xl px-3 py-2 bg-teal-500/12 border border-teal-500/20 ${
                                log.feelings.length > 2 ? 'w-full' : 'min-w-[110px]'
                              }`}
                            >
                              <div className="text-[11px] text-teal-300 font-medium">
                                {log.feelings.length === 1 ? 'Feeling' : 'Feelings'}
                              </div>
                              <div className="text-sm font-semibold mt-0.5 truncate">
                                {log.feelings.join(' · ')}
                              </div>
                            </div>
                          )}

                          {stoolLabel && stoolLabel !== 'None' && (
                            <div className="rounded-xl px-3 py-2 bg-cyan-500/12 border border-cyan-500/20 min-w-[96px]">
                              <div className="text-[11px] text-cyan-300 font-medium">Stool</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Activity className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                {stoolLabel}
                              </div>
                            </div>
                          )}

                          {sleepLabel && (
                            <div className="rounded-xl px-3 py-2 bg-emerald-500/12 border border-emerald-500/20 min-w-[96px]">
                              <div className="text-[11px] text-emerald-300 font-medium">Sleep</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Moon className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                {sleepLabel}
                              </div>
                            </div>
                          )}

                          {parsedEffects.map((eff) => (
                            <div
                              key={eff.name}
                              className="rounded-xl px-3 py-2 bg-sky-500/12 border border-sky-500/20 min-w-[115px]"
                            >
                              <div className="text-[11px] text-sky-300 font-medium">{eff.name}</div>
                              <div className="text-sm font-semibold mt-0.5 flex items-center gap-1.5">
                                <Wind className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                {eff.severity}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {statusMsg && (
              <div className="dc-card-elevated rounded-xl px-3.5 py-2.5 text-xs text-emerald-400">
                {statusMsg}
              </div>
            )}
            {duplicateWarning && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>{duplicateWarning}</span>
              </div>
            )}

            <div className="dc-card-elevated rounded-2xl p-4 space-y-3">
              <div className="font-semibold text-sm">Export Full Backup</div>
              <p className="text-xs text-[var(--dc-muted)]">
                Download your full DoseCraft database snapshot as JSON or CSV. Automatic backups are
                also written on every change to your mounted <code>/app/data</code> volume.
              </p>
              <div className="flex gap-2">
                <a
                  href="/api/export?format=json"
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5"
                  style={{ backgroundColor: accent }}
                >
                  <Download className="w-3.5 h-3.5" /> Export JSON
                </a>
                <a
                  href="/api/export?format=csv"
                  className="px-4 py-2 rounded-full text-xs font-semibold border border-[var(--dc-border-strong)] inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </a>
              </div>
            </div>

            <div className="dc-card-elevated rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-semibold text-sm">Import Shots &amp; Weights</div>
                <select
                  value={importFormat}
                  onChange={(e) => setImportFormat(e.target.value as 'csv' | 'json')}
                  className="bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-xs"
                >
                  <option value="csv">CSV</option>
                  <option value="json">JSON</option>
                </select>
              </div>
              <p className="text-xs text-[var(--dc-muted)]">
                CSV supports columns: <code>type,date,medication,dosage_mg,site,weight_lb,notes</code>{' '}
                (or Apple Health / Shotsy exports). Identical existing entries are automatically skipped.
              </p>
              <input
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileUpload}
                className="block w-full text-xs text-[var(--dc-muted)] file:mr-3 file:py-1.5 file:px-3 file:rounded-full file:border-0 file:bg-white/10 file:text-white"
              />
              <textarea
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder={
                  importFormat === 'csv'
                    ? 'type,date,medication,dosage_mg,site,weight_lb,notes\nshot,2026-11-12T14:00:00Z,Tirzepatide,5,Abdomen: Upper Mid,,\ndaily,2026-11-13,,,,192.4,Morning weight'
                    : '{"shots": [], "dailyLogs": []}'
                }
                className="w-full bg-black/25 border border-[var(--dc-border)] rounded-2xl p-3 text-xs font-mono"
              />
              {duplicateWarning && (
                <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <span>{duplicateWarning}</span>
                </div>
              )}
              <div className="flex justify-between items-center gap-2">
                <button
                  type="button"
                  onClick={handleDemo}
                  disabled={loadingDemo}
                  className="px-3.5 py-2 rounded-full text-xs border border-[var(--dc-border-strong)] inline-flex items-center gap-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Load 12-week demo data
                </button>
                <button
                  type="button"
                  onClick={runImport}
                  disabled={!importText.trim()}
                  style={{ backgroundColor: accent }}
                  className="px-5 py-2 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" /> Import now
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
