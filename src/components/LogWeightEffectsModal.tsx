import { useEffect, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Plus, Trash2, X } from 'lucide-react';
import {
  BRISTOL_TYPES,
  CRAVINGS_OPTIONS,
  ENERGY_OPTIONS,
  FOOD_NOISE_OPTIONS,
  HUNGER_OPTIONS,
  MOOD_OPTIONS,
  NEGATIVE_FEELINGS,
  POSITIVE_FEELINGS,
  SIDE_EFFECT_PRESETS,
  SLEEP_QUALITY_OPTIONS,
  STOOL_EASE_OPTIONS
} from '../lib/clinical-data.js';
import {
  formatSideEffect,
  formatWeightValue,
  kgToLb,
  parseSideEffect,
  type SideEffectSeverity
} from '../lib/pk-engine.js';
import type { DailyLog, UserProfile } from '../lib/types.js';

interface LogWeightEffectsModalProps {
  profile: UserProfile;
  dailyLogs: DailyLog[];
  initialDate?: string;
  onClose: () => void;
  onSave: (payload: Partial<DailyLog>) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

function shiftDate(isoDate: string, deltaDays: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function LogWeightEffectsModal({
  profile,
  dailyLogs,
  initialDate,
  onClose,
  onSave,
  onDelete
}: LogWeightEffectsModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [dateStr, setDateStr] = useState(initialDate ?? todayIso);

  const existingForDate = dailyLogs.find((l) => l.date === dateStr);

  const [weightStr, setWeightStr] = useState('');
  const [hunger, setHunger] = useState<number | null>(null);
  const [foodNoise, setFoodNoise] = useState<number | null>(null);
  const [cravings, setCravings] = useState<number | null>(null);
  const [sideEffects, setSideEffects] = useState<string[]>([]);
  const [customEffect, setCustomEffect] = useState('');
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState<number | null>(null);
  const [feelings, setFeelings] = useState<string[]>([]);
  const [stoolEase, setStoolEase] = useState<number | null>(null);
  const [bristolType, setBristolType] = useState<number | null>(null);
  const [sleepQuality, setSleepQuality] = useState<number | null>(null);
  const [sleepHoursStr, setSleepHoursStr] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const match = dailyLogs.find((l) => l.date === dateStr);
    if (match) {
      setWeightStr(
        match.weightLb !== null ? String(formatWeightValue(match.weightLb, profile.units)) : ''
      );
      setHunger(match.hunger);
      setFoodNoise(match.foodNoise);
      setCravings(match.cravings);
      setSideEffects(match.sideEffects ?? []);
      setMood(match.mood);
      setEnergy(match.energy);
      setFeelings(match.feelings ?? []);
      setStoolEase(match.stoolEase);
      setBristolType(match.bristolType);
      setSleepQuality(match.sleepQuality);
      setSleepHoursStr(match.sleepHours !== null ? String(match.sleepHours) : '');
      setNotes(match.notes ?? '');
    } else {
      const latestWeight = dailyLogs.find((l) => l.weightLb !== null)?.weightLb ?? profile.startWeightLb;
      setWeightStr(
        latestWeight ? String(formatWeightValue(latestWeight, profile.units)) : ''
      );
      setHunger(null);
      setFoodNoise(null);
      setCravings(null);
      setSideEffects([]);
      setMood(null);
      setEnergy(null);
      setFeelings([]);
      setStoolEase(null);
      setBristolType(null);
      setSleepQuality(null);
      setSleepHoursStr('');
      setNotes('');
    }
  }, [dateStr, dailyLogs, profile.startWeightLb, profile.units]);

  const unitLabel = profile.units === 'metric' ? 'kg' : 'lb';
  const accent = profile.appearance.accentColor;

  function toggleSideEffect(itemName: string) {
    if (itemName === 'None') {
      setSideEffects(['None']);
      return;
    }
    const withoutNone = sideEffects.filter((x) => x !== 'None');
    const existingIdx = withoutNone.findIndex((x) => parseSideEffect(x).name === itemName);
    if (existingIdx === -1) {
      setSideEffects([...withoutNone, formatSideEffect(itemName, 'Low')]);
      return;
    }
    const currentSev = parseSideEffect(withoutNone[existingIdx]).severity;
    const nextMap: Record<SideEffectSeverity, SideEffectSeverity | null> = {
      Low: 'Medium',
      Medium: 'High',
      High: null
    };
    const nextSev = nextMap[currentSev];
    if (!nextSev) {
      setSideEffects(withoutNone.filter((_, idx) => idx !== existingIdx));
    } else {
      const updated = [...withoutNone];
      updated[existingIdx] = formatSideEffect(itemName, nextSev);
      setSideEffects(updated);
    }
  }

  function addCustomSideEffect() {
    const trimmed = customEffect.trim();
    if (!trimmed) return;
    const cleanName = parseSideEffect(trimmed).name;
    if (!sideEffects.some((s) => parseSideEffect(s).name.toLowerCase() === cleanName.toLowerCase())) {
      setSideEffects([...sideEffects.filter((x) => x !== 'None'), formatSideEffect(cleanName, 'Low')]);
    }
    setCustomEffect('');
  }

  function toggleFeeling(item: string) {
    setFeelings((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const parsedWeight = Number(weightStr);
      const weightLb =
        weightStr.trim() && Number.isFinite(parsedWeight) && parsedWeight > 0
          ? profile.units === 'metric'
            ? Math.round(kgToLb(parsedWeight) * 10) / 10
            : Math.round(parsedWeight * 10) / 10
          : null;

      const sleepHours =
        sleepHoursStr.trim() && Number.isFinite(Number(sleepHoursStr))
          ? Number(sleepHoursStr)
          : null;

      await onSave({
        date: dateStr,
        weightLb,
        source: 'manual',
        hunger,
        foodNoise,
        cravings,
        sideEffects,
        mood,
        energy,
        feelings,
        stoolEase,
        bristolType,
        sleepQuality,
        sleepHours,
        notes
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const allEffectChips = Array.from(
    new Set([...SIDE_EFFECT_PRESETS, ...sideEffects.map((s) => parseSideEffect(s).name)])
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <form
        onSubmit={handleSubmit}
        className="dc-card w-full sm:max-w-xl rounded-t-3xl sm:rounded-3xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full dc-card-elevated flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
          <h2 className="text-lg font-bold">Weight &amp; effects</h2>
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accent }}
            className="w-9 h-9 rounded-full text-white flex items-center justify-center"
          >
            <Check className="w-4 h-4" />
          </button>
        </div>

        {/* Date Stepper */}
        <div className="flex items-center justify-center gap-3 px-5 py-3 border-b border-[var(--dc-border)]">
          <button
            type="button"
            onClick={() => setDateStr((d) => shiftDate(d, -1))}
            className="p-2 rounded-full dc-card-elevated hover:opacity-80"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={dateStr}
            onChange={(e) => setDateStr(e.target.value)}
            className="dc-card-elevated px-4 py-1.5 rounded-xl text-sm font-medium"
          />
          <button
            type="button"
            onClick={() => setDateStr((d) => shiftDate(d, 1))}
            className="p-2 rounded-full dc-card-elevated hover:opacity-80"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Check-in Form */}
        <div className="overflow-y-auto p-5 space-y-5">
          {/* Weight */}
          <section className="space-y-2">
            <h3 className="text-base font-bold">Weight</h3>
            <div className="dc-card-elevated rounded-2xl px-4 py-3 flex items-center justify-between">
              <span className="text-sm text-[var(--dc-muted)]">{unitLabel}</span>
              <input
                type="number"
                step="0.1"
                min="40"
                placeholder="Enter weight"
                value={weightStr}
                onChange={(e) => setWeightStr(e.target.value)}
                className="w-32 text-right bg-transparent text-base font-semibold tabular-nums focus:outline-none"
              />
            </div>
          </section>

          {/* Satiety & Cravings */}
          <section className="space-y-2">
            <h3 className="text-base font-bold">Satiety &amp; Cravings</h3>
            <div className="dc-card-elevated rounded-2xl p-4 space-y-4">
              <div>
                <div className="text-xs font-medium text-[var(--dc-muted)] mb-2">Hunger</div>
                <div className="flex flex-wrap gap-2">
                  {HUNGER_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setHunger(hunger === opt.value ? null : opt.value)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        hunger === opt.value
                          ? { borderColor: '#a855f7', backgroundColor: 'rgba(168,85,247,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--dc-muted)] mb-2">Food noise</div>
                <div className="flex flex-wrap gap-2">
                  {FOOD_NOISE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFoodNoise(foodNoise === opt.value ? null : opt.value)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        foodNoise === opt.value
                          ? { borderColor: '#ec4899', backgroundColor: 'rgba(236,72,153,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--dc-muted)] mb-2">Cravings</div>
                <div className="flex flex-wrap gap-2">
                  {CRAVINGS_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCravings(cravings === opt.value ? null : opt.value)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        cravings === opt.value
                          ? { borderColor: '#f59e0b', backgroundColor: 'rgba(245,158,11,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Side Effects */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold">Side effects</h3>
              <span className="text-[11px] text-[var(--dc-muted)]">Tap to cycle: Low → Med → High</span>
            </div>
            <div className="dc-card-elevated rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap gap-2">
                {allEffectChips.map((item) => {
                  const match =
                    item === 'None'
                      ? sideEffects.includes('None')
                        ? { name: 'None', severity: null }
                        : null
                      : sideEffects
                          .map(parseSideEffect)
                          .find((p) => p.name === item) ?? null;
                  const active = Boolean(match);
                  const sevColor =
                    match?.severity === 'High'
                      ? '#f43f5e'
                      : match?.severity === 'Medium'
                      ? '#f59e0b'
                      : '#38bdf8';
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleSideEffect(item)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium border transition inline-flex items-center gap-1.5"
                      style={
                        active
                          ? { borderColor: sevColor, backgroundColor: `${sevColor}33` }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      <span>{item}</span>
                      {match?.severity && (
                        <span className="text-[10px] font-bold uppercase opacity-90">
                          {match.severity === 'Medium' ? 'Med' : match.severity}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 pt-2 border-t border-[var(--dc-border)]">
                <input
                  type="text"
                  value={customEffect}
                  onChange={(e) => setCustomEffect(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomSideEffect();
                    }
                  }}
                  placeholder="Add my side effect"
                  className="flex-1 bg-transparent text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addCustomSideEffect}
                  className="px-2.5 py-1 rounded-full text-xs border border-[var(--dc-border-strong)] flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
            </div>
          </section>

          {/* Mood & Energy */}
          <section className="space-y-2">
            <h3 className="text-base font-bold">Mood &amp; Energy</h3>
            <div className="dc-card-elevated rounded-2xl p-4 space-y-4">
              <div>
                <div className="text-xs font-medium text-[var(--dc-muted)] mb-2">Mood</div>
                <div className="flex flex-wrap gap-2">
                  {MOOD_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMood(mood === opt.value ? null : opt.value)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        mood === opt.value
                          ? { borderColor: '#818cf8', backgroundColor: 'rgba(129,140,248,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-[var(--dc-muted)] mb-2">Energy</div>
                <div className="flex flex-wrap gap-2">
                  {ENERGY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setEnergy(energy === opt.value ? null : opt.value)}
                      className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        energy === opt.value
                          ? { borderColor: '#f472b6', backgroundColor: 'rgba(244,114,182,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-emerald-400 mb-2">Positive feelings</div>
                <div className="flex flex-wrap gap-2">
                  {POSITIVE_FEELINGS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleFeeling(f)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        feelings.includes(f)
                          ? { borderColor: '#10b981', backgroundColor: 'rgba(16,185,129,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-indigo-400 mb-2">Negative feelings</div>
                <div className="flex flex-wrap gap-2">
                  {NEGATIVE_FEELINGS.map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleFeeling(f)}
                      className="px-3 py-1.5 rounded-full text-xs font-medium border transition"
                      style={
                        feelings.includes(f)
                          ? { borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.22)' }
                          : { borderColor: 'var(--dc-border)' }
                      }
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Bowel movement */}
          <section className="space-y-2">
            <h3 className="text-base font-bold">Bowel movement</h3>
            <div className="dc-card-elevated rounded-2xl p-4 space-y-3">
              <div className="text-xs font-medium text-[var(--dc-muted)]">Stool</div>
              <div className="flex flex-wrap gap-2">
                {STOOL_EASE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStoolEase(stoolEase === opt.value ? null : opt.value)}
                    className="px-3 py-1.5 rounded-full text-xs font-medium border transition"
                    style={
                      stoolEase === opt.value
                        ? { borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.22)' }
                        : { borderColor: 'var(--dc-border)' }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--dc-border)]">
                <span className="text-sm">Bristol Stool Chart Type</span>
                <select
                  value={bristolType ?? ''}
                  onChange={(e) =>
                    setBristolType(e.target.value ? Number(e.target.value) : null)
                  }
                  className="bg-transparent text-xs text-right max-w-[200px] focus:outline-none"
                >
                  <option value="" className="bg-zinc-900">
                    Not set
                  </option>
                  {BRISTOL_TYPES.map((b) => (
                    <option key={b.value} value={b.value} className="bg-zinc-900">
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* Sleep last night */}
          <section className="space-y-2">
            <h3 className="text-base font-bold">Sleep last night</h3>
            <div className="dc-card-elevated rounded-2xl p-4 space-y-3">
              <div className="text-xs font-medium text-[var(--dc-muted)]">Sleep quality</div>
              <div className="flex flex-wrap gap-2">
                {SLEEP_QUALITY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() =>
                      setSleepQuality(sleepQuality === opt.value ? null : opt.value)
                    }
                    className="px-3.5 py-1.5 rounded-full text-xs font-medium border transition"
                    style={
                      sleepQuality === opt.value
                        ? { borderColor: '#22c55e', backgroundColor: 'rgba(34,197,94,0.22)' }
                        : { borderColor: 'var(--dc-border)' }
                    }
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--dc-border)]">
                <span className="text-sm">Sleep duration (hours)</span>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  placeholder="Add"
                  value={sleepHoursStr}
                  onChange={(e) => setSleepHoursStr(e.target.value)}
                  className="w-20 text-right bg-black/20 border border-[var(--dc-border)] rounded-xl px-2.5 py-1 text-sm"
                />
              </div>
            </div>
          </section>

          {/* Notes */}
          <section className="space-y-1.5">
            <label className="text-sm font-semibold">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              placeholder="Optional daily reflection"
              className="w-full dc-card-elevated rounded-2xl p-3 text-sm focus:outline-none"
            />
          </section>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-[var(--dc-border)] flex items-center gap-2">
          {existingForDate && onDelete && (
            <button
              type="button"
              onClick={async () => {
                await onDelete(existingForDate.id);
                onClose();
              }}
              className="px-4 py-3 rounded-full bg-red-500/15 text-red-400 font-semibold text-sm flex items-center gap-1.5"
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </button>
          )}
          <button
            type="submit"
            disabled={saving}
            style={{ backgroundColor: accent }}
            className="flex-1 py-3 rounded-full text-white font-semibold text-sm hover:opacity-95 transition"
          >
            {saving ? 'Saving...' : 'Save Check-In'}
          </button>
        </div>
      </form>
    </div>
  );
}
