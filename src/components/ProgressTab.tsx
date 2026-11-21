import { useEffect, useMemo, useState } from 'react';
import {
  Area,
  ComposedChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  GripVertical,
  Info,
  Layers,
  Percent,
  SlidersHorizontal,
  ZoomIn
} from 'lucide-react';
import {
  CLINICAL_TRIALS,
  CRAVINGS_OPTIONS,
  DEFAULT_PROGRESS_CARDS,
  DEFAULT_PROGRESS_ORDER,
  ENERGY_OPTIONS,
  FOOD_NOISE_OPTIONS,
  HUNGER_OPTIONS,
  MOOD_OPTIONS,
  NEGATIVE_FEELINGS,
  POSITIVE_FEELINGS
} from '../lib/clinical-data.js';
import {
  computeBmi,
  computeWeightPrediction,
  formatDoseAmount,
  formatWeightValue,
  parseSideEffect,
  totalMedicationLevelAtMs
} from '../lib/pk-engine.js';
import type {
  DailyLog,
  MedicationId,
  ProgressConfig,
  ShotLog,
  SupplyItem,
  UserProfile
} from '../lib/types.js';
import { getDoseColor } from './DoseBadge.js';

interface ProgressTabProps {
  profile: UserProfile;
  shots: ShotLog[];
  dailyLogs: DailyLog[];
  supplyItems: SupplyItem[];
  onUpdateProfile?: (patch: Partial<UserProfile>) => Promise<void>;
}

type RangeKey = '2w' | '1m' | '3m' | 'all';

const SIDE_EFFECT_PALETTE = [
  '#d97706', // amber
  '#06b6d4', // cyan
  '#22c55e', // emerald
  '#d946ef', // fuchsia
  '#3b82f6', // blue
  '#f97316', // orange
  '#a855f7', // purple
  '#ec4899'  // rose
];

function sideEffectColorFor(name: string, index: number): string {
  const lower = name.toLowerCase();
  if (lower.includes('diarrhea')) return '#d97706';
  if (lower.includes('injection')) return '#06b6d4';
  if (lower.includes('abdominal')) return '#22c55e';
  if (lower.includes('belching')) return '#d946ef';
  if (lower.includes('vomiting')) return '#3b82f6';
  if (lower.includes('nausea')) return '#f97316';
  if (lower.includes('fatigue')) return '#a855f7';
  if (lower.includes('constipation')) return '#eab308';
  return SIDE_EFFECT_PALETTE[index % SIDE_EFFECT_PALETTE.length];
}

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0f172a' : '#ffffff';
}

function RangeSegmented({
  value,
  onChange
}: {
  value: RangeKey;
  onChange: (r: RangeKey) => void;
}) {
  return (
    <div className="grid grid-cols-4 gap-1 p-1 rounded-full dc-card-elevated">
      {(['2w', '1m', '3m', 'all'] as const).map((r) => (
        <button
          key={r}
          type="button"
          onClick={() => onChange(r)}
          className="py-1.5 rounded-full text-xs font-semibold transition"
          style={
            value === r
              ? { backgroundColor: 'var(--dc-card)', color: 'var(--dc-text)' }
              : { color: 'var(--dc-muted)' }
          }
        >
          {r === 'all' ? 'All' : r.replace('w', ' w').replace('m', ' m')}
        </button>
      ))}
    </div>
  );
}

function labelForScore(
  val: number | null | undefined,
  options: ReadonlyArray<{ value: number; label: string }>
): string {
  if (val === null || val === undefined) return '—';
  return options.find((o) => o.value === val)?.label ?? '—';
}

function cutoffIsoForRange(r: RangeKey): string {
  if (r === 'all') return '0000-00-00';
  const days = r === '2w' ? 14 : r === '1m' ? 30 : 90;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function ProgressTab({
  profile,
  shots,
  dailyLogs,
  supplyItems,
  onUpdateProfile
}: ProgressTabProps) {
  const [range, setRange] = useState<RangeKey>('all');
  const [seRange, setSeRange] = useState<RangeKey>('all');
  const [seLevelsRange, setSeLevelsRange] = useState<RangeKey>('all');
  const [satietyRange, setSatietyRange] = useState<RangeKey>('all');
  const [moodRange, setMoodRange] = useState<RangeKey>('all');
  const [feelingsRange, setFeelingsRange] = useState<RangeKey>('all');
  const [autoZoom, setAutoZoom] = useState(true);
  const [showShots, setShowShots] = useState(true);
  const [showDosage, setShowDosage] = useState(true);
  const [peerCohort, setPeerCohort] = useState<'Everyone' | 'Same Medication' | 'Similar BMI'>('Everyone');
  const [selectedTrialId, setSelectedTrialId] = useState<string>('surmount-5');
  const [relativeTrialMode, setRelativeTrialMode] = useState(true);
  const [editChartsOpen, setEditChartsOpen] = useState(false);

  const [localProgressConfig, setLocalProgressConfig] = useState<ProgressConfig>(() => ({
    order: profile.progressConfig?.order?.length ? profile.progressConfig.order : [...DEFAULT_PROGRESS_ORDER],
    hidden: profile.progressConfig?.hidden ?? []
  }));

  useEffect(() => {
    setLocalProgressConfig({
      order: profile.progressConfig?.order?.length
        ? profile.progressConfig.order
        : [...DEFAULT_PROGRESS_ORDER],
      hidden: profile.progressConfig?.hidden ?? []
    });
  }, [profile.progressConfig]);

  function applyGlobalRange(next: RangeKey) {
    setRange(next);
    setSeRange(next);
    setSeLevelsRange(next);
    setSatietyRange(next);
    setMoodRange(next);
    setFeelingsRange(next);
  }

  function updateProgressConfig(next: ProgressConfig) {
    setLocalProgressConfig(next);
    if (onUpdateProfile) {
      void onUpdateProfile({ progressConfig: next });
    }
  }

  const orderedCardIds = useMemo(() => {
    const known = new Set<string>(DEFAULT_PROGRESS_ORDER);
    const cleaned = localProgressConfig.order.filter((id) => known.has(id));
    for (const id of DEFAULT_PROGRESS_ORDER) {
      if (!cleaned.includes(id)) cleaned.push(id);
    }
    return cleaned;
  }, [localProgressConfig.order]);

  const hiddenCardSet = useMemo(
    () => new Set(localProgressConfig.hidden),
    [localProgressConfig.hidden]
  );

  const stats = useMemo(() => computeWeightPrediction(dailyLogs, profile), [dailyLogs, profile]);
  const accent = profile.appearance.accentColor;
  const accentLight = profile.appearance.accentLightColor;
  const unitLabel = profile.units === 'metric' ? 'kg' : 'lb';

  const currentBmi = stats.currentWeightLb
    ? computeBmi(stats.currentWeightLb, profile.heightInches)
    : 0;

  const sortedShots = useMemo(
    () => [...shots].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
    [shots]
  );
  const journeyWeeks = useMemo(() => {
    const firstIso = sortedShots[0]?.loggedAt ?? dailyLogs[dailyLogs.length - 1]?.date;
    if (!firstIso) return 1;
    const diffDays = (Date.now() - new Date(firstIso).getTime()) / (24 * 60 * 60 * 1000);
    return Math.max(1, Math.ceil(diffDays / 7));
  }, [sortedShots, dailyLogs]);

  const cutoffIso = useMemo(() => cutoffIsoForRange(range), [range]);

  const filteredLogs = useMemo(
    () =>
      [...dailyLogs]
        .filter((l) => l.date >= cutoffIso)
        .sort((a, b) => a.date.localeCompare(b.date)),
    [dailyLogs, cutoffIso]
  );

  // Build Weight Series with dosage grouping, interpolated shot dates, & Peer/Trial comparison
  const { weightSeries, dosageRuns } = useMemo(() => {
    const startW = stats.startWeightLb ?? 190;
    const trial = CLINICAL_TRIALS.find((t) => t.id === selectedTrialId) ?? CLINICAL_TRIALS[0];

    const allMeasuredWeights = [...dailyLogs]
      .filter((l) => typeof l.weightLb === 'number' && l.weightLb > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const measuredByDate = new Map<string, number>();
    for (const w of allMeasuredWeights) {
      measuredByDate.set(w.date, w.weightLb!);
    }

    const shotsByDate = new Map<string, ShotLog>();
    for (const s of sortedShots) {
      shotsByDate.set(s.loggedAt.slice(0, 10), s);
    }

    const dateSet = new Set<string>();
    for (const l of filteredLogs) {
      if (typeof l.weightLb === 'number' && l.weightLb > 0) {
        dateSet.add(l.date);
      }
    }
    if (allMeasuredWeights.length > 0) {
      for (const s of sortedShots) {
        const d = s.loggedAt.slice(0, 10);
        if (d >= cutoffIso) {
          dateSet.add(d);
        }
      }
    }

    const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
    const firstDateMs = sortedDates[0]
      ? new Date(sortedDates[0] + 'T12:00:00Z').getTime()
      : Date.now();

    function estimateWeightLbForDate(dateIso: string): number | null {
      if (measuredByDate.has(dateIso)) return measuredByDate.get(dateIso)!;
      if (allMeasuredWeights.length === 0) return null;
      const targetMs = new Date(dateIso + 'T12:00:00Z').getTime();
      let prev: { ms: number; w: number } | null = null;
      let next: { ms: number; w: number } | null = null;
      for (const m of allMeasuredWeights) {
        const ms = new Date(m.date + 'T12:00:00Z').getTime();
        if (ms <= targetMs) prev = { ms, w: m.weightLb! };
        if (ms >= targetMs && !next) next = { ms, w: m.weightLb! };
      }
      if (prev && next && next.ms !== prev.ms) {
        const ratio = (targetMs - prev.ms) / (next.ms - prev.ms);
        return prev.w + ratio * (next.w - prev.w);
      }
      return (prev ?? next)?.w ?? null;
    }

    interface WeightRow {
      date: string;
      label: string;
      weight: number;
      hasMeasuredWeight: boolean;
      weightPct: number;
      peerRange: [number, number];
      peerMid: number;
      trialRange: [number, number];
      shotDoseText: string | null;
      shotColor: string;
      activeDoseText: string | null;
      activeDoseColor: string;
      groupLabel: string | null;
      isGroupStart: boolean;
      runIdx: number;
      [key: string]: unknown;
    }

    const runs: Array<{ runIdx: number; dataKey: string; color: string; label: string }> = [];
    const rows: WeightRow[] = [];
    let lastGroupKey: string | null = null;

    for (const date of sortedDates) {
      const weightLb = estimateWeightLbForDate(date);
      if (weightLb === null) continue;

      const hasMeasuredWeight = measuredByDate.has(date);
      const logMs = new Date(date + 'T12:00:00Z').getTime();
      const weekNum = Math.max(0, (logMs - firstDateMs) / (7 * 24 * 60 * 60 * 1000));
      const trialPoint = trial.points.reduce((prev, curr) =>
        Math.abs(curr.week - weekNum) < Math.abs(prev.week - weekNum) ? curr : prev
      );

      const peerLowPct = peerCohort === 'Same Medication' ? -0.9 : -0.75;
      const peerHighPct = peerCohort === 'Similar BMI' ? -1.4 : -1.25;
      const peerMid = startW * (1 + ((peerLowPct + peerHighPct) / 2 / 100) * weekNum);
      const peerBandLow = startW * (1 + (peerHighPct / 100) * weekNum) - 4;
      const peerBandHigh = startW * (1 + (peerLowPct / 100) * weekNum) + 4;

      const shotOnDay = shotsByDate.get(date) ?? null;
      let activeShot: ShotLog | null = null;
      for (const s of sortedShots) {
        if (s.loggedAt.slice(0, 10) <= date) activeShot = s;
        else break;
      }
      if (!activeShot && sortedShots.length > 0) {
        activeShot = sortedShots[0];
      }

      const activeMed: MedicationId = activeShot?.medication ?? profile.medication;
      const activeDoseColor = activeShot
        ? getDoseColor(activeMed, activeShot.dosageMg, profile.doseColors)
        : '#38bdf8';
      const activeDoseText = activeShot
        ? formatDoseAmount(activeShot.dosageMg, activeMed, profile, supplyItems, false)
        : null;
      const activeDoseCompact = activeShot
        ? formatDoseAmount(activeShot.dosageMg, activeMed, profile, supplyItems, true)
        : null;

      const groupKey = activeShot ? `${activeShot.medication}:${activeShot.dosageMg}` : 'none';
      const isGroupStart = groupKey !== lastGroupKey;
      if (isGroupStart) {
        const runIdx = runs.length;
        runs.push({
          runIdx,
          dataKey: `seg_${runIdx}`,
          color: activeDoseColor,
          label: activeDoseCompact ?? ''
        });
        lastGroupKey = groupKey;
      }

      const currentRunIdx = runs.length - 1;
      const displayWeight = formatWeightValue(weightLb, profile.units);

      const row: WeightRow = {
        date,
        label: new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric'
        }),
        weight: displayWeight,
        hasMeasuredWeight,
        weightPct:
          startW > 0 ? Math.round(((weightLb - startW) / startW) * 1000) / 10 : 0,
        peerRange: [
          formatWeightValue(peerBandLow, profile.units),
          formatWeightValue(peerBandHigh, profile.units)
        ],
        peerMid: formatWeightValue(peerMid, profile.units),
        trialRange: relativeTrialMode
          ? [trialPoint.highBandPct, trialPoint.lowBandPct]
          : [
              formatWeightValue(startW * (1 + trialPoint.highBandPct / 100), profile.units),
              formatWeightValue(startW * (1 + trialPoint.lowBandPct / 100), profile.units)
            ],
        shotDoseText: shotOnDay
          ? formatDoseAmount(shotOnDay.dosageMg, shotOnDay.medication, profile, supplyItems, false)
          : null,
        shotColor: shotOnDay
          ? getDoseColor(shotOnDay.medication, shotOnDay.dosageMg, profile.doseColors)
          : activeDoseColor,
        activeDoseText,
        activeDoseColor,
        groupLabel: isGroupStart ? activeDoseCompact : null,
        isGroupStart,
        runIdx: currentRunIdx
      };

      row[`seg_${currentRunIdx}`] = displayWeight;
      if (rows.length > 0) {
        const prevRow = rows[rows.length - 1];
        if (prevRow.runIdx !== currentRunIdx) {
          // Bridge outgoing segment smoothly into this transition point
          row[`seg_${prevRow.runIdx}`] = displayWeight;
        }
      }

      rows.push(row);
    }

    return { weightSeries: rows, dosageRuns: runs };
  }, [
    dailyLogs,
    filteredLogs,
    cutoffIso,
    stats.startWeightLb,
    selectedTrialId,
    peerCohort,
    profile,
    supplyItems,
    sortedShots,
    relativeTrialMode
  ]);

  const formatDateFull = (iso: string) => {
    const dt = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };

  const formatDateShort = (iso: string) => {
    const dt = new Date(`${iso}T12:00:00Z`);
    if (Number.isNaN(dt.getTime())) return iso;
    return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };

  // Side effects swimlane dataset
  const sideEffectsSwimlane = useMemo(() => {
    const cutoff = cutoffIsoForRange(seRange);
    const sorted = [...dailyLogs]
      .filter((l) => l.date >= cutoff)
      .sort((a, b) => a.date.localeCompare(b.date));

    const dateSet = new Set<string>(sorted.map((l) => l.date));
    const laneNames: string[] = [];
    const points: Array<{
      date: string;
      name: string;
      severity: 'Low' | 'Medium' | 'High';
    }> = [];
    let latestEvent: { date: string; items: Array<{ name: string; severity: 'Low' | 'Medium' | 'High' }> } | null = null;

    for (const l of sorted) {
      const parsed = l.sideEffects
        .filter((e) => e && e !== 'None')
        .map(parseSideEffect);
      if (parsed.length > 0) {
        latestEvent = { date: l.date, items: parsed };
        for (const eff of parsed) {
          if (!laneNames.includes(eff.name)) laneNames.push(eff.name);
          points.push({ date: l.date, name: eff.name, severity: eff.severity });
        }
      }
    }

    const dates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
    return { laneNames, points, dates, latestEvent };
  }, [dailyLogs, seRange]);

  // Side effects vs drug levels dataset
  const seVsLevelsData = useMemo(() => {
    const cutoff = cutoffIsoForRange(seLevelsRange);
    const logsInRange = [...dailyLogs]
      .filter((l) => l.date >= cutoff)
      .sort((a, b) => a.date.localeCompare(b.date));

    const effectsByDate = new Map<
      string,
      Array<{ name: string; severity: 'Low' | 'Medium' | 'High' }>
    >();
    const effectOrder: string[] = [];
    let latestEvent: {
      date: string;
      items: Array<{ name: string; severity: 'Low' | 'Medium' | 'High' }>;
    } | null = null;

    for (const l of logsInRange) {
      const parsed = l.sideEffects
        .filter((e) => e && e !== 'None')
        .map(parseSideEffect);
      if (parsed.length > 0) {
        effectsByDate.set(l.date, parsed);
        latestEvent = { date: l.date, items: parsed };
        for (const p of parsed) {
          if (!effectOrder.includes(p.name)) effectOrder.push(p.name);
        }
      }
    }

    const colorMap = new Map<string, string>();
    effectOrder.forEach((name, idx) => {
      colorMap.set(name, sideEffectColorFor(name, idx));
    });

    const todayIso = new Date().toISOString().slice(0, 10);
    const firstLogDate = logsInRange[0]?.date;
    const firstShotDate = sortedShots
      .map((s) => s.loggedAt.slice(0, 10))
      .find((d) => d >= cutoff);
    const startIso = [firstLogDate, firstShotDate].filter(Boolean).sort()[0] ?? todayIso;
    const endIso = [todayIso, logsInRange[logsInRange.length - 1]?.date ?? todayIso]
      .sort()
      .pop()!;

    const startMs = new Date(`${startIso}T12:00:00Z`).getTime();
    const endMs = new Date(`${endIso}T12:00:00Z`).getTime();
    const spanDays = Math.max(1, Math.round((endMs - startMs) / (24 * 60 * 60 * 1000)));
    const stepDays = spanDays > 90 ? Math.ceil(spanDays / 90) : 1;

    const series: Array<{
      date: string;
      label: string;
      drugLevelMg: number;
      effectsSummary: string;
    }> = [];
    const markerLines: Array<{ date: string; name: string; severity: string; color: string }> = [];
    const seenMarkerDates = new Set<string>();

    for (let d = 0; d <= spanDays; d += stepDays) {
      const iso = new Date(startMs + d * 86400000).toISOString().slice(0, 10);
      const noonMs = new Date(`${iso}T12:00:00Z`).getTime();
      const dmg = Math.round(totalMedicationLevelAtMs(noonMs, sortedShots, profile.medication) * 100) / 100;
      const effs = effectsByDate.get(iso) ?? [];
      series.push({
        date: iso,
        label: formatDateShort(iso),
        drugLevelMg: dmg,
        effectsSummary: effs.map((e) => `${e.name} (${e.severity})`).join(', ') || 'None'
      });
      if (effs.length > 0) seenMarkerDates.add(iso);
    }

    // Ensure any exact side-effect dates skipped by stepDays are included cleanly
    for (const [iso, effs] of effectsByDate.entries()) {
      if (!seenMarkerDates.has(iso)) {
        const noonMs = new Date(`${iso}T12:00:00Z`).getTime();
        const dmg = Math.round(totalMedicationLevelAtMs(noonMs, sortedShots, profile.medication) * 100) / 100;
        series.push({
          date: iso,
          label: formatDateShort(iso),
          drugLevelMg: dmg,
          effectsSummary: effs.map((e) => `${e.name} (${e.severity})`).join(', ')
        });
      }
    }
    series.sort((a, b) => a.date.localeCompare(b.date));

    for (const [iso, effs] of effectsByDate.entries()) {
      effs.forEach((e) => {
        markerLines.push({
          date: iso,
          name: e.name,
          severity: e.severity,
          color: colorMap.get(e.name) ?? '#a855f7'
        });
      });
    }

    const legend = effectOrder.map((name) => ({
      name,
      color: colorMap.get(name) ?? '#a855f7'
    }));

    return { series, markerLines, legend, latestEvent };
  }, [dailyLogs, seLevelsRange, sortedShots, profile.medication]);

  // Satiety & Cravings dataset
  const satietyData = useMemo(() => {
    const cutoff = cutoffIsoForRange(satietyRange);
    const rows = [...dailyLogs]
      .filter((l) => l.date >= cutoff && (l.hunger || l.foodNoise || l.cravings))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({
        date: l.date,
        label: formatDateShort(l.date),
        hunger: l.hunger,
        foodNoise: l.foodNoise,
        cravings: l.cravings
      }));
    const latest = rows[rows.length - 1] ?? null;
    return { rows, latest };
  }, [dailyLogs, satietyRange]);

  // Mood & Energy dataset
  const moodData = useMemo(() => {
    const cutoff = cutoffIsoForRange(moodRange);
    const rows = [...dailyLogs]
      .filter((l) => l.date >= cutoff && (l.mood || l.energy))
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((l) => ({
        date: l.date,
        label: formatDateShort(l.date),
        mood: l.mood,
        energy: l.energy
      }));
    const latest = rows[rows.length - 1] ?? null;
    return { rows, latest };
  }, [dailyLogs, moodRange]);

  // Feelings scatter plot dataset (individual Positive & Negative pills)
  const feelingsPlotData = useMemo(() => {
    const cutoff = cutoffIsoForRange(feelingsRange);
    const rows = [...dailyLogs]
      .filter((l) => l.date >= cutoff && l.feelings.length > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const minDate = rows[0]?.date ?? new Date().toISOString().slice(0, 10);
    const maxDate = rows[rows.length - 1]?.date ?? minDate;
    const minMs = new Date(`${minDate}T12:00:00Z`).getTime();
    const maxMs = Math.max(minMs + 86400000, new Date(`${maxDate}T12:00:00Z`).getTime());

    const posSet = new Set(POSITIVE_FEELINGS);
    const negSet = new Set(NEGATIVE_FEELINGS);

    const points: Array<{
      id: string;
      date: string;
      feeling: string;
      xPct: number;
      yNorm: number; // 0 (top Positive) -> 1 (bottom Negative), 0.5 midline
      positive: boolean;
    }> = [];
    const verticalGuides: number[] = [];

    for (const r of rows) {
      const ms = new Date(`${r.date}T12:00:00Z`).getTime();
      const xPct = Math.round(((ms - minMs) / (maxMs - minMs)) * 84 + 8);
      const posList = r.feelings.filter((f) => posSet.has(f) || !negSet.has(f));
      const negList = r.feelings.filter((f) => negSet.has(f));

      if (r.feelings.length > 1) {
        verticalGuides.push(xPct);
      }

      posList.forEach((f, idx) => {
        // Sit nicely inside top half (0.14 .. 0.42)
        const step = posList.length > 1 ? 0.28 / Math.max(1, posList.length - 1) : 0;
        const yNorm = posList.length === 1 ? 0.34 : 0.14 + idx * step;
        points.push({ id: `${r.date}-p-${f}`, date: r.date, feeling: f, xPct, yNorm, positive: true });
      });

      negList.forEach((f, idx) => {
        // Sit nicely inside bottom half (0.60 .. 0.86)
        const step = negList.length > 1 ? 0.24 / Math.max(1, negList.length - 1) : 0;
        const yNorm = negList.length === 1 ? 0.64 : 0.60 + idx * step;
        points.push({ id: `${r.date}-n-${f}`, date: r.date, feeling: f, xPct, yNorm, positive: false });
      });
    }

    const latestRow = rows[rows.length - 1] ?? null;
    // Generate evenly spaced axis ticks
    const ticks: Array<{ xPct: number; label: string }> = [];
    const tickCount = 6;
    for (let i = 0; i < tickCount; i++) {
      const ms = minMs + ((maxMs - minMs) * i) / (tickCount - 1);
      const iso = new Date(ms).toISOString().slice(0, 10);
      ticks.push({
        xPct: 8 + (84 * i) / (tickCount - 1),
        label: formatDateShort(iso)
      });
    }

    return { points, verticalGuides, ticks, latestRow };
  }, [dailyLogs, feelingsRange]);

  // Weight Change day-by-day delta heatmap (16 weeks)
  const weightChangeHeatmap = useMemo(() => {
    const asc = [...dailyLogs]
      .filter((l) => l.weightLb !== null && l.weightLb > 0)
      .sort((a, b) => a.date.localeCompare(b.date));

    const infoByDate = new Map<
      string,
      { weightDisplay: number; deltaDisplay: number | null; kind: 'loss' | 'flat' | 'gain' }
    >();
    let lossDays = 0;
    let gainDays = 0;
    let bestDrop: number | null = null;

    asc.forEach((l, idx) => {
      const cur = formatWeightValue(l.weightLb!, profile.units, 1);
      if (idx === 0) {
        infoByDate.set(l.date, { weightDisplay: cur, deltaDisplay: null, kind: 'flat' });
      } else {
        const prev = formatWeightValue(asc[idx - 1].weightLb!, profile.units, 1);
        const delta = Math.round((cur - prev) * 10) / 10;
        const kind = delta < 0 ? 'loss' : delta > 0 ? 'gain' : 'flat';
        if (kind === 'loss') {
          lossDays++;
          if (bestDrop === null || delta < bestDrop) bestDrop = delta;
        } else if (kind === 'gain') {
          gainDays++;
        }
        infoByDate.set(l.date, { weightDisplay: cur, deltaDisplay: delta, kind });
      }
    });

    const totalCols = 16;
    const today = new Date();
    const endDow = today.getUTCDay();
    const gridEnd = new Date(today);
    gridEnd.setUTCDate(gridEnd.getUTCDate() + (6 - endDow));

    const cols: Array<{
      monthLabel: string;
      days: Array<{
        date: string;
        color: string;
        title: string;
      }>;
    }> = [];
    let lastMonth = '';

    for (let w = totalCols - 1; w >= 0; w--) {
      const colDays: Array<{ date: string; color: string; title: string }> = [];
      let colMonth = '';
      for (let d = 0; d < 7; d++) {
        const cellDate = new Date(gridEnd);
        cellDate.setUTCDate(gridEnd.getUTCDate() - (w * 7 + (6 - d)));
        const iso = cellDate.toISOString().slice(0, 10);
        if (d === 0) {
          const m = cellDate.toLocaleDateString('en-US', { month: 'short' });
          if (m !== lastMonth) {
            colMonth = m;
            lastMonth = m;
          }
        }
        const entry = infoByDate.get(iso);
        let color = 'rgba(148,163,184,0.12)';
        let title = `${iso}: no weigh-in`;
        if (entry) {
          if (entry.deltaDisplay === null) {
            color = 'rgba(56,189,248,0.35)';
            title = `${iso}: ${entry.weightDisplay} ${unitLabel} (baseline)`;
          } else if (entry.deltaDisplay <= -2.5) {
            color = '#10b981';
            title = `${iso}: ${entry.weightDisplay} ${unitLabel} (${entry.deltaDisplay} ${unitLabel})`;
          } else if (entry.deltaDisplay < 0) {
            color = 'rgba(16,185,129,0.52)';
            title = `${iso}: ${entry.weightDisplay} ${unitLabel} (${entry.deltaDisplay} ${unitLabel})`;
          } else if (entry.deltaDisplay === 0) {
            color = 'rgba(56,189,248,0.35)';
            title = `${iso}: ${entry.weightDisplay} ${unitLabel} (0 ${unitLabel})`;
          } else {
            color = 'rgba(245,158,11,0.75)';
            title = `${iso}: ${entry.weightDisplay} ${unitLabel} (+${entry.deltaDisplay} ${unitLabel})`;
          }
        }
        colDays.push({ date: iso, color, title });
      }
      cols.push({ monthLabel: colMonth, days: colDays });
    }

    return { cols, totalWeighIns: asc.length, lossDays, gainDays, bestDrop };
  }, [dailyLogs, profile.units, unitLabel]);

  // 16-week Contribution Heatmap (112 days)
  const heatmapWeeks = useMemo(() => {
    const scoreByDate = new Map<string, number>();
    for (const l of dailyLogs) {
      let score = 1;
      if (l.weightLb) score++;
      if (l.hunger || l.foodNoise || l.cravings) score++;
      if (l.mood || l.energy) score++;
      if (l.sideEffects.length) score++;
      scoreByDate.set(l.date, Math.min(5, score));
    }
    for (const s of shots) {
      const d = s.loggedAt.slice(0, 10);
      scoreByDate.set(d, Math.min(5, (scoreByDate.get(d) ?? 0) + 2));
    }

    const totalCols = 16;
    const today = new Date();
    const endDow = today.getUTCDay();
    const gridEnd = new Date(today);
    gridEnd.setUTCDate(gridEnd.getUTCDate() + (6 - endDow));

    const cols: Array<{ monthLabel: string; days: Array<{ date: string; level: number }> }> = [];
    let lastMonth = '';

    for (let w = totalCols - 1; w >= 0; w--) {
      const colDays: Array<{ date: string; level: number }> = [];
      let colMonth = '';
      for (let d = 0; d < 7; d++) {
        const cellDate = new Date(gridEnd);
        cellDate.setUTCDate(gridEnd.getUTCDate() - (w * 7 + (6 - d)));
        const iso = cellDate.toISOString().slice(0, 10);
        if (d === 0) {
          const m = cellDate.toLocaleDateString('en-US', { month: 'short' });
          if (m !== lastMonth) {
            colMonth = m;
            lastMonth = m;
          }
        }
        colDays.push({ date: iso, level: scoreByDate.get(iso) ?? 0 });
      }
      cols.push({ monthLabel: colMonth, days: colDays });
    }
    return cols;
  }, [dailyLogs, shots]);

  const heatmapColors = [
    'rgba(148,163,184,0.12)',
    'rgba(16,185,129,0.28)',
    'rgba(16,185,129,0.48)',
    'rgba(16,185,129,0.70)',
    'rgba(16,185,129,0.86)',
    '#10b981'
  ];

  // Milestones calculation
  const milestoneList = useMemo(() => {
    const startW = stats.startWeightLb ?? 190;
    const currW = stats.currentWeightLb ?? startW;
    const items: Array<{ label: string; achieved: boolean; detail: string }> = [];

    if (profile.predictions.percentMilestones) {
      [5, 10, 15, 20].forEach((pct) => {
        const target = Math.round(startW * (1 - pct / 100) * 10) / 10;
        items.push({
          label: `${pct}% Body Weight Lost`,
          achieved: currW <= target,
          detail: `${formatWeightValue(target, profile.units)} ${unitLabel}`
        });
      });
    }
    if (profile.predictions.onederland && startW >= 200) {
      items.push({
        label: 'Onederland (Under 200 lb)',
        achieved: currW < 200,
        detail: profile.units === 'metric' ? '90.3 kg' : '199 lb'
      });
    }
    if (profile.predictions.bmiMilestones && profile.heightInches > 0) {
      const target25 = Math.round(((25 * profile.heightInches * profile.heightInches) / 703) * 10) / 10;
      items.push({
        label: 'Healthy BMI (< 25.0)',
        achieved: currentBmi > 0 && currentBmi < 25,
        detail: `${formatWeightValue(target25, profile.units)} ${unitLabel}`
      });
    }
    return items;
  }, [stats, profile, currentBmi, unitLabel]);

  return (
    <div className="space-y-6">
      {/* Top 2x3 Progress KPI Grid */}
      <section className="grid grid-cols-3 gap-2.5">
        <div className="dc-card rounded-2xl p-3.5">
          <div className="text-xs text-[var(--dc-muted)]">Weight</div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {stats.currentWeightLb !== null
              ? formatWeightValue(stats.currentWeightLb, profile.units)
              : '—'}{' '}
            <span className="text-xs font-normal text-[var(--dc-muted)]">{unitLabel}</span>
          </div>
        </div>
        <div className="dc-card rounded-2xl p-3.5">
          <div className="text-xs text-[var(--dc-muted)]">Change</div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {stats.totalChangeLb !== null
              ? `${stats.totalChangeLb > 0 ? '+' : ''}${formatWeightValue(stats.totalChangeLb, profile.units)}`
              : '0'}{' '}
            <span className="text-xs font-normal text-[var(--dc-muted)]">{unitLabel}</span>
          </div>
        </div>
        <div className="dc-card rounded-2xl p-3.5">
          <div className="text-xs text-[var(--dc-muted)]">Change %</div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {stats.totalChangePct ?? 0}{' '}
            <span className="text-xs font-normal text-[var(--dc-muted)]">%</span>
          </div>
        </div>
        <div className="dc-card rounded-2xl p-3.5">
          <div className="text-xs text-[var(--dc-muted)]">Week</div>
          <div className="text-xl font-bold tabular-nums mt-1">{journeyWeeks}</div>
        </div>
        <div className="dc-card rounded-2xl p-3.5">
          <div className="text-xs text-[var(--dc-muted)]">BMI</div>
          <div className="text-xl font-bold tabular-nums mt-1">{currentBmi || '—'}</div>
        </div>
        <div className="dc-card rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
            <span>Goal</span>
            <span>{stats.goalProgressPct ?? 0}%</span>
          </div>
          <div className="text-lg font-bold tabular-nums mt-1">
            {stats.goalRemainingLb !== null
              ? `${Math.max(0, formatWeightValue(stats.goalRemainingLb, profile.units))} ${unitLabel} left`
              : '—'}
          </div>
        </div>
      </section>

      {/* Global Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setAutoZoom((v) => !v)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition"
            style={
              autoZoom
                ? { backgroundColor: accent, borderColor: accent, color: '#fff' }
                : { borderColor: 'var(--dc-border-strong)' }
            }
          >
            <ZoomIn className="w-3.5 h-3.5" /> Auto Zoom
          </button>
          <button
            type="button"
            onClick={() => setShowShots((v) => !v)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition"
            style={
              showShots
                ? { backgroundColor: accent, borderColor: accent, color: '#fff' }
                : { borderColor: 'var(--dc-border-strong)' }
            }
          >
            {showShots ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            Shots
          </button>
          <button
            type="button"
            onClick={() => setShowDosage((v) => !v)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold border flex items-center gap-1.5 transition"
            style={
              showDosage
                ? { backgroundColor: accent, borderColor: accent, color: '#fff' }
                : { borderColor: 'var(--dc-border-strong)' }
            }
          >
            <Layers className="w-3.5 h-3.5" />
            Dosage
          </button>
          <button
            type="button"
            onClick={() => setEditChartsOpen(true)}
            className="px-3.5 py-1.5 rounded-full text-xs font-semibold border border-[var(--dc-border-strong)] hover:border-white/30 flex items-center gap-1.5 transition"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Charts
          </button>
        </div>
        <div className="w-full sm:w-64">
          <RangeSegmented value={range} onChange={applyGlobalRange} />
        </div>
      </div>

      {/* Configurable Ordered Progress Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {orderedCardIds
          .filter((id) => !hiddenCardSet.has(id))
          .map((cardId) => {
            if (cardId === 'weight') {
              return (
                <section key="weight" className="dc-card rounded-3xl p-5 space-y-3 lg:col-span-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Weight</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                    {showDosage && dosageRuns.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        {Array.from(
                          new Map(dosageRuns.map((r) => [r.label, r])).values()
                        ).map((r) => (
                          <span
                            key={r.label}
                            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                            style={{ backgroundColor: r.color, color: getContrastTextColor(r.color) }}
                          >
                            {r.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {weightSeries.length < 2 ? (
                    <div className="h-52 flex items-center justify-center text-sm text-[var(--dc-muted)] dc-card-elevated rounded-2xl p-4 text-center">
                      Log at least 2 weight entries (or load the 12-week demo in All logs) to see your weight trend curve.
                    </div>
                  ) : (
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart
                          data={weightSeries}
                          margin={{ top: showDosage ? 30 : 12, right: 16, left: -8, bottom: 0 }}
                        >
                          <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                          <XAxis
                            dataKey="label"
                            padding={{ left: 16, right: 12 }}
                            tick={{ fill: '#9ca3af', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <YAxis
                            domain={autoZoom ? ['dataMin - 2', 'dataMax + 4'] : [0, 'auto']}
                            tick={{ fill: '#9ca3af', fontSize: 11 }}
                            axisLine={false}
                            tickLine={false}
                          />
                          <Tooltip
                            content={({ active, payload }) => {
                              if (!active || !payload?.length) return null;
                              const pt = payload[0]?.payload as (typeof weightSeries)[number] | undefined;
                              if (!pt) return null;
                              return (
                                <div
                                  className="rounded-2xl px-3.5 py-2.5 shadow-xl text-xs space-y-1"
                                  style={{
                                    backgroundColor: '#171722',
                                    border: '1px solid rgba(255,255,255,0.14)',
                                    color: '#f4f4f8'
                                  }}
                                >
                                  <div className="font-semibold text-slate-200">{pt.label}</div>
                                  <div className="text-sky-400">
                                    {pt.hasMeasuredWeight ? `Weight (${unitLabel})` : `Est. weight (${unitLabel})`}:{' '}
                                    <span className="font-semibold tabular-nums">{pt.weight}</span>
                                  </div>
                                  {pt.shotDoseText && (
                                    <div className="flex items-center gap-1.5 font-medium" style={{ color: pt.shotColor }}>
                                      <span
                                        className="w-2 h-2 rounded-full inline-block"
                                        style={{ backgroundColor: pt.shotColor }}
                                      />
                                      <span>Shot logged: {pt.shotDoseText}</span>
                                    </div>
                                  )}
                                  {!pt.shotDoseText && showDosage && pt.activeDoseText && (
                                    <div
                                      className="flex items-center gap-1.5 font-medium"
                                      style={{ color: pt.activeDoseColor }}
                                    >
                                      <span
                                        className="w-2 h-2 rounded-full inline-block"
                                        style={{ backgroundColor: pt.activeDoseColor }}
                                      />
                                      <span>Dosage: {pt.activeDoseText}</span>
                                    </div>
                                  )}
                                </div>
                              );
                            }}
                          />
                          {showDosage && dosageRuns.length > 0 ? (
                            dosageRuns.map((run) => (
                              <Line
                                key={run.dataKey}
                                type="monotone"
                                dataKey={run.dataKey}
                                name={run.label}
                                stroke={run.color}
                                strokeWidth={2.5}
                                connectNulls={false}
                                isAnimationActive={false}
                                dot={(dotProps: {
                                  cx?: number;
                                  cy?: number;
                                  index?: number;
                                  payload?: (typeof weightSeries)[number];
                                }) => {
                                  const { cx, cy, index, payload } = dotProps;
                                  if (
                                    !payload ||
                                    payload.runIdx !== run.runIdx ||
                                    typeof cx !== 'number' ||
                                    typeof cy !== 'number'
                                  ) {
                                    return <g key={`empty-${run.dataKey}-${index ?? 0}`} />;
                                  }
                                  const pillLabel = payload.isGroupStart ? payload.groupLabel : null;
                                  const pillW = pillLabel ? Math.max(40, pillLabel.length * 7.2 + 14) : 0;
                                  const pillX = Math.max(54, cx - pillW / 2);
                                  const pillY = Math.max(2, cy - 28);
                                  const pillText = getContrastTextColor(run.color);
                                  return (
                                    <g key={`dot-${run.dataKey}-${index ?? 0}`}>
                                      <circle
                                        cx={cx}
                                        cy={cy}
                                        r={4.2}
                                        fill="var(--dc-card)"
                                        stroke={run.color}
                                        strokeWidth={2.4}
                                      />
                                      {showShots && payload.shotDoseText && (
                                        <circle cx={cx} cy={cy} r={2} fill={run.color} />
                                      )}
                                      {pillLabel && (
                                        <g>
                                          <rect
                                            x={pillX}
                                            y={pillY}
                                            width={pillW}
                                            height={20}
                                            rx={10}
                                            fill={run.color}
                                            stroke="rgba(0,0,0,0.28)"
                                            strokeWidth={1}
                                          />
                                          <text
                                            x={pillX + pillW / 2}
                                            y={pillY + 13.5}
                                            textAnchor="middle"
                                            fill={pillText}
                                            fontSize={11}
                                            fontWeight={700}
                                          >
                                            {pillLabel}
                                          </text>
                                        </g>
                                      )}
                                    </g>
                                  );
                                }}
                                activeDot={{ r: 6, fill: run.color, stroke: '#ffffff', strokeWidth: 2 }}
                              />
                            ))
                          ) : (
                            <Line
                              type="monotone"
                              dataKey="weight"
                              name={`Weight (${unitLabel})`}
                              stroke="#38bdf8"
                              strokeWidth={2.5}
                              isAnimationActive={false}
                              dot={(dotProps: {
                                cx?: number;
                                cy?: number;
                                index?: number;
                                payload?: (typeof weightSeries)[number];
                              }) => {
                                const { cx, cy, index, payload } = dotProps;
                                if (!payload || typeof cx !== 'number' || typeof cy !== 'number') {
                                  return <g key={`empty-w-${index ?? 0}`} />;
                                }
                                if (showShots && payload.shotDoseText) {
                                  return (
                                    <circle
                                      key={`shot-w-${index ?? 0}`}
                                      cx={cx}
                                      cy={cy}
                                      r={5}
                                      fill={payload.shotColor}
                                      stroke="#ffffff"
                                      strokeWidth={1.5}
                                    />
                                  );
                                }
                                if (!payload.hasMeasuredWeight) {
                                  return <g key={`interp-w-${index ?? 0}`} />;
                                }
                                return (
                                  <circle
                                    key={`pt-w-${index ?? 0}`}
                                    cx={cx}
                                    cy={cy}
                                    r={3}
                                    fill="#38bdf8"
                                  />
                                );
                              }}
                            />
                          )}
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  )}
                </section>
              );
            }

            if (cardId === 'weight-peers') {
              return (
                <section key="weight-peers" className="dc-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-xl font-bold">Weight vs peers</h2>
                    <select
                      value={peerCohort}
                      onChange={(e) => setPeerCohort(e.target.value as typeof peerCohort)}
                      className="dc-card-elevated rounded-full px-3 py-1 text-xs border border-[var(--dc-border-strong)]"
                    >
                      <option value="Everyone">Compare with: Everyone</option>
                      <option value="Same Medication">Compare with: {profile.medication}</option>
                      <option value="Similar BMI">Compare with: Similar BMI</option>
                    </select>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={weightSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={['auto', 'auto']} tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#171722',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '14px',
                            fontSize: '12px'
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="peerRange"
                          name="Peer weight range"
                          fill="#3b82f6"
                          fillOpacity={0.22}
                          stroke="none"
                        />
                        <Line
                          type="monotone"
                          dataKey="weight"
                          name="Your weight"
                          stroke="#f4f4f8"
                          strokeWidth={2.5}
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              );
            }

            if (cardId === 'weight-trials') {
              return (
                <section key="weight-trials" className="dc-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h2 className="text-xl font-bold">Weight vs trials</h2>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setRelativeTrialMode((v) => !v)}
                        className="px-3 py-1 rounded-full text-xs border flex items-center gap-1"
                        style={
                          relativeTrialMode
                            ? { borderColor: accent, backgroundColor: 'var(--dc-accent-soft)', color: accentLight }
                            : { borderColor: 'var(--dc-border-strong)' }
                        }
                      >
                        <Percent className="w-3 h-3" /> Relative
                      </button>
                      <select
                        value={selectedTrialId}
                        onChange={(e) => setSelectedTrialId(e.target.value)}
                        className="dc-card-elevated rounded-full px-3 py-1 text-xs border border-[var(--dc-border-strong)] max-w-[200px]"
                      >
                        {CLINICAL_TRIALS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={weightSeries} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                        <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={['auto', 'auto']} tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#171722',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '14px',
                            fontSize: '12px'
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="trialRange"
                          name="Clinical trial avg range"
                          fill="#22c55e"
                          fillOpacity={0.22}
                          stroke="none"
                        />
                        <Line
                          type="monotone"
                          dataKey={relativeTrialMode ? 'weightPct' : 'weight'}
                          name={relativeTrialMode ? 'Your change %' : 'Your weight'}
                          stroke="#f4f4f8"
                          strokeWidth={2.5}
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              );
            }

            if (cardId === 'weight-change') {
              return (
                <section key="weight-change" className="dc-card rounded-3xl p-5 space-y-4 lg:col-span-2">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-bold">Weight change</h2>
                        <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                      </div>
                      <p className="text-xs text-[var(--dc-muted)] mt-0.5">
                        Day-by-day delta heatmap. Green marks weigh-in drops; amber marks fluctuations upward.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-xs">
                      <div>
                        <span className="text-[var(--dc-muted)]">Loss days: </span>
                        <span className="font-semibold text-emerald-400 tabular-nums">
                          {weightChangeHeatmap.lossDays}
                        </span>
                      </div>
                      <div>
                        <span className="text-[var(--dc-muted)]">Best drop: </span>
                        <span className="font-semibold tabular-nums">
                          {weightChangeHeatmap.bestDrop !== null
                            ? `${weightChangeHeatmap.bestDrop} ${unitLabel}`
                            : '—'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto pb-1">
                    <div className="inline-flex gap-1.5">
                      <div className="flex flex-col justify-between text-[10px] text-[var(--dc-muted)] pt-5 pb-0.5 pr-1">
                        <span>M</span>
                        <span>W</span>
                        <span>F</span>
                      </div>
                      {weightChangeHeatmap.cols.map((col, idx) => (
                        <div key={idx} className="flex flex-col gap-1">
                          <div className="h-4 text-[10px] text-[var(--dc-muted)]">{col.monthLabel}</div>
                          {col.days.map((day) => (
                            <div
                              key={day.date}
                              title={day.title}
                              className="w-4 h-4 rounded"
                              style={{ backgroundColor: day.color }}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs text-[var(--dc-muted)] flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded inline-block bg-emerald-500" /> Drop (&ge; 2.5 {unitLabel})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded inline-block bg-emerald-500/50" /> Loss
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded inline-block bg-sky-400/35" /> Baseline / steady
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-3.5 h-3.5 rounded inline-block bg-amber-500/75" /> Gain
                    </span>
                  </div>
                </section>
              );
            }

            if (cardId === 'side-effects') {
              const latest = sideEffectsSwimlane.latestEvent;
              const headlineNames = latest
                ? latest.items.slice(0, 2).map((i) => i.name).join(', ') +
                  (latest.items.length > 2 ? ` +${latest.items.length - 2} more` : '')
                : 'No side effects logged';
              const lanes = sideEffectsSwimlane.laneNames;
              const timelineDates = sideEffectsSwimlane.dates;
              const latestIdx = latest ? timelineDates.indexOf(latest.date) : -1;
              const latestXPct =
                latestIdx >= 0 && timelineDates.length > 1
                  ? (latestIdx / (timelineDates.length - 1)) * 88 + 6
                  : 90;

              return (
                <section key="side-effects" className="dc-card rounded-3xl p-5 space-y-4 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Side effects</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                    <div className="w-full sm:w-64">
                      <RangeSegmented value={seRange} onChange={setSeRange} />
                    </div>
                  </div>

                  <div className="text-center space-y-0.5">
                    <div className="text-base font-bold">{headlineNames}</div>
                    <div className="text-xs text-[var(--dc-muted)]">
                      {latest ? formatDateFull(latest.date) : 'Try logging side effects in Daily Check-In'}
                    </div>
                  </div>

                  {lanes.length === 0 ? (
                    <div className="h-40 dc-card-elevated rounded-2xl flex items-center justify-center text-xs text-[var(--dc-muted)]">
                      No side effects recorded in this timeframe.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative space-y-3 py-2">
                        {latest && (
                          <div
                            className="hidden sm:block absolute top-1 bottom-6 border-l border-dashed border-white/25 pointer-events-none"
                            style={{ left: `calc(150px + (100% - 160px) * ${latestXPct / 100})` }}
                          />
                        )}
                        {lanes.map((laneName) => {
                          const lanePoints = sideEffectsSwimlane.points.filter(
                            (p) => p.name === laneName
                          );
                          return (
                            <div key={laneName} className="flex items-center gap-3 min-h-[28px]">
                              <div className="w-[135px] sm:w-[150px] shrink-0 text-xs text-[var(--dc-muted)] leading-tight">
                                {laneName}
                              </div>
                              <div className="relative flex-1 h-7 flex items-center">
                                <div className="w-full h-px bg-white/[0.08]" />
                                {lanePoints.map((pt) => {
                                  const dIdx = timelineDates.indexOf(pt.date);
                                  const xPct =
                                    timelineDates.length > 1
                                      ? (dIdx / (timelineDates.length - 1)) * 88 + 6
                                      : 50;
                                  const sizePx =
                                    pt.severity === 'High' ? 16 : pt.severity === 'Medium' ? 12 : 8;
                                  return (
                                    <span
                                      key={`${pt.date}-${pt.name}`}
                                      title={`${pt.name} (${pt.severity}) · ${formatDateFull(pt.date)}`}
                                      className="absolute -translate-x-1/2 rounded-full bg-violet-500 shadow-[0_0_10px_rgba(139,92,246,0.55)]"
                                      style={{
                                        left: `${xPct}%`,
                                        width: `${sizePx}px`,
                                        height: `${sizePx}px`
                                      }}
                                    />
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {timelineDates.length > 0 && (
                        <div className="flex items-center justify-between pl-[147px] sm:pl-[162px] pr-2 text-[11px] text-[var(--dc-muted)]">
                          <span>{formatDateShort(timelineDates[0])}</span>
                          {timelineDates.length > 2 && (
                            <span>
                              {formatDateShort(timelineDates[Math.floor(timelineDates.length / 2)])}
                            </span>
                          )}
                          <span>{formatDateShort(timelineDates[timelineDates.length - 1])}</span>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-4 pt-1 text-[11px] text-[var(--dc-muted)]">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-violet-500 inline-block" /> Low
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3 h-3 rounded-full bg-violet-500 inline-block" /> Medium
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-4 h-4 rounded-full bg-violet-500 inline-block" /> High
                        </span>
                      </div>
                    </div>
                  )}
                </section>
              );
            }

            if (cardId === 'side-effects-levels') {
              const latest = seVsLevelsData.latestEvent;
              const headline = latest
                ? latest.items
                    .slice(0, 2)
                    .map((i) => `${i.name} (${i.severity})`)
                    .join(', ') +
                  (latest.items.length > 2 ? ` +${latest.items.length - 2} more` : '')
                : 'No side effects matched to drug curve yet';

              return (
                <section
                  key="side-effects-levels"
                  className="dc-card rounded-3xl p-5 space-y-4 lg:col-span-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Side effects vs drug levels</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                    <div className="w-full sm:w-64">
                      <RangeSegmented value={seLevelsRange} onChange={setSeLevelsRange} />
                    </div>
                  </div>

                  <div className="text-center space-y-0.5">
                    <div className="text-base font-bold">{headline}</div>
                    <div className="text-xs text-[var(--dc-muted)]">
                      {latest ? formatDateFull(latest.date) : 'Estimated PK level (mg) with side effect markers'}
                    </div>
                  </div>

                  <div className="h-56 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={seVsLevelsData.series}
                        margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                      >
                        <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tickFormatter={formatDateShort}
                          minTickGap={24}
                          tick={{ fill: '#9ca3af', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tick={{ fill: '#9ca3af', fontSize: 11 }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <Tooltip
                          labelFormatter={(d) => formatDateFull(String(d))}
                          contentStyle={{
                            backgroundColor: '#171722',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '14px',
                            fontSize: '12px'
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="drugLevelMg"
                          name="Estimated level (mg)"
                          fill="#22c55e"
                          fillOpacity={0.2}
                          stroke="#22c55e"
                          strokeWidth={1.75}
                        />
                        {seVsLevelsData.markerLines.map((m, i) => (
                          <ReferenceLine
                            key={`${m.date}-${m.name}-${i}`}
                            x={m.date}
                            stroke={m.color}
                            strokeWidth={2}
                          />
                        ))}
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {seVsLevelsData.legend.length > 0 && (
                    <div className="flex items-center gap-4 flex-wrap pt-1 text-xs text-[var(--dc-muted)]">
                      {seVsLevelsData.legend.map((item) => (
                        <span key={item.name} className="inline-flex items-center gap-1.5">
                          <span
                            className="w-1 h-3 rounded-full inline-block"
                            style={{ backgroundColor: item.color }}
                          />
                          {item.name}
                        </span>
                      ))}
                    </div>
                  )}
                </section>
              );
            }

            if (cardId === 'satiety') {
              const latest = satietyData.latest;
              return (
                <section key="satiety" className="dc-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Satiety &amp; Cravings</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                  </div>
                  <RangeSegmented value={satietyRange} onChange={setSatietyRange} />

                  <div className="space-y-1 pt-1">
                    <div className="grid grid-cols-3 text-center divide-x divide-white/[0.1]">
                      <div className="px-1">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--dc-muted)]">
                          <span className="w-2 h-2 rounded-full bg-sky-400" /> Hunger
                        </div>
                        <div className="text-sm font-bold mt-0.5 truncate">
                          {labelForScore(latest?.hunger, HUNGER_OPTIONS)}
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--dc-muted)]">
                          <span className="w-2 h-2 rounded-full bg-purple-400" /> Food noise
                        </div>
                        <div className="text-sm font-bold mt-0.5 truncate">
                          {labelForScore(latest?.foodNoise, FOOD_NOISE_OPTIONS)}
                        </div>
                      </div>
                      <div className="px-1">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--dc-muted)]">
                          <span className="w-2 h-2 rounded-full bg-amber-400" /> Cravings
                        </div>
                        <div className="text-sm font-bold mt-0.5 truncate">
                          {labelForScore(latest?.cravings, CRAVINGS_OPTIONS)}
                        </div>
                      </div>
                    </div>
                    {latest && (
                      <div className="text-center text-xs text-[var(--dc-muted)]">
                        {formatDateFull(latest.date)}
                      </div>
                    )}
                  </div>

                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={satietyData.rows} margin={{ top: 8, right: 10, left: -24, bottom: 0 }}>
                        <ReferenceArea y1={1} y2={2.5} fill="#10b981" fillOpacity={0.1} />
                        <ReferenceArea y1={2.5} y2={3.5} fill="#64748b" fillOpacity={0.1} />
                        <ReferenceArea y1={3.5} y2={5} fill="#eab308" fillOpacity={0.12} />
                        <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#171722',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '14px',
                            fontSize: '12px'
                          }}
                        />
                        <Line type="monotone" dataKey="hunger" name="Hunger (1-5)" stroke="#38bdf8" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                        <Line type="monotone" dataKey="foodNoise" name="Food noise (1-5)" stroke="#a855f7" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                        <Line type="monotone" dataKey="cravings" name="Cravings (1-5)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center justify-center gap-4 text-xs text-[var(--dc-muted)]">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-sky-400" /> Hunger</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-purple-400" /> Food noise</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Cravings</span>
                  </div>
                </section>
              );
            }

            if (cardId === 'mood') {
              const latest = moodData.latest;
              return (
                <section key="mood" className="dc-card rounded-3xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Mood</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                  </div>
                  <RangeSegmented value={moodRange} onChange={setMoodRange} />

                  <div className="space-y-1 pt-1">
                    <div className="grid grid-cols-2 text-center divide-x divide-white/[0.1]">
                      <div className="px-2">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--dc-muted)]">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" /> Mood
                        </div>
                        <div className="text-sm font-bold mt-0.5">
                          {labelForScore(latest?.mood, MOOD_OPTIONS)}
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="flex items-center justify-center gap-1.5 text-xs text-[var(--dc-muted)]">
                          <span className="w-2 h-2 rounded-full bg-amber-400" /> Energy
                        </div>
                        <div className="text-sm font-bold mt-0.5">
                          {labelForScore(latest?.energy, ENERGY_OPTIONS)}
                        </div>
                      </div>
                    </div>
                    {latest && (
                      <div className="text-center text-xs text-[var(--dc-muted)]">
                        {formatDateFull(latest.date)}
                      </div>
                    )}
                  </div>

                  <div className="h-48 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={moodData.rows} margin={{ top: 8, right: 10, left: -24, bottom: 0 }}>
                        <ReferenceArea y1={3.5} y2={5} fill="#10b981" fillOpacity={0.12} />
                        <ReferenceArea y1={2.5} y2={3.5} fill="#64748b" fillOpacity={0.1} />
                        <ReferenceArea y1={1} y2={2.5} fill="#eab308" fillOpacity={0.12} />
                        <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#171722',
                            border: '1px solid rgba(255,255,255,0.12)',
                            borderRadius: '14px',
                            fontSize: '12px'
                          }}
                        />
                        <Line type="monotone" dataKey="mood" name="Mood (1-5)" stroke="#10b981" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                        <Line type="monotone" dataKey="energy" name="Energy (1-5)" stroke="#f59e0b" strokeWidth={2} dot={{ r: 3 }} connectNulls />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex items-center justify-center gap-4 text-xs text-[var(--dc-muted)]">
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-emerald-400" /> Mood</span>
                    <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-amber-400" /> Energy</span>
                  </div>
                </section>
              );
            }

            if (cardId === 'feelings') {
              const latest = feelingsPlotData.latestRow;
              return (
                <section key="feelings" className="dc-card rounded-3xl p-5 space-y-4 lg:col-span-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-bold">Feelings</h2>
                      <Info className="w-4 h-4 text-[var(--dc-muted)]" />
                    </div>
                    <div className="w-full sm:w-64">
                      <RangeSegmented value={feelingsRange} onChange={setFeelingsRange} />
                    </div>
                  </div>

                  <div className="text-center space-y-0.5">
                    <div className="text-base font-bold">
                      {latest ? latest.feelings.slice(0, 3).join(', ') + (latest.feelings.length > 3 ? ` +${latest.feelings.length - 3} more` : '') : 'No feelings logged yet'}
                    </div>
                    {latest && (
                      <div className="text-xs text-[var(--dc-muted)]">{formatDateFull(latest.date)}</div>
                    )}
                  </div>

                  {feelingsPlotData.points.length === 0 ? (
                    <div className="h-44 dc-card-elevated rounded-2xl flex items-center justify-center text-xs text-[var(--dc-muted)]">
                      No feelings recorded in this timeframe.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative h-64 rounded-2xl overflow-hidden border border-white/[0.06]">
                        {/* Positive (top) & Negative (bottom) bands */}
                        <div className="h-1/2 w-full bg-emerald-500/15 relative">
                          <span className="absolute top-2 left-3 text-[10px] font-semibold uppercase tracking-wider text-emerald-300/60">
                            Positive
                          </span>
                        </div>
                        <div className="h-1/2 w-full bg-amber-500/14 border-t border-white/10 relative">
                          <span className="absolute bottom-2 left-3 text-[10px] font-semibold uppercase tracking-wider text-amber-300/60">
                            Negative
                          </span>
                        </div>

                        {/* Vertical dashed guides for multi-feeling dates */}
                        {feelingsPlotData.verticalGuides.map((xPct, idx) => (
                          <div
                            key={`${xPct}-${idx}`}
                            className="absolute top-2 bottom-2 border-l border-dashed border-white/25 pointer-events-none"
                            style={{ left: `${xPct}%` }}
                          />
                        ))}

                        {/* Individual labeled purple dots */}
                        {feelingsPlotData.points.map((pt) => (
                          <div
                            key={pt.id}
                            className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-1"
                            style={{ left: `${pt.xPct}%`, top: `${pt.yNorm * 100}%` }}
                          >
                            <span className="w-3 h-3 rounded-full bg-indigo-500 ring-2 ring-indigo-300/40 shadow" />
                            <span className="px-2 py-0.5 rounded-md bg-zinc-900/90 border border-white/10 text-[10px] font-medium text-white whitespace-nowrap shadow">
                              {pt.feeling}
                            </span>
                          </div>
                        ))}
                      </div>

                      <div className="relative h-4 text-[11px] text-[var(--dc-muted)]">
                        {feelingsPlotData.ticks.map((t, i) => (
                          <span
                            key={`${t.label}-${i}`}
                            className="absolute -translate-x-1/2"
                            style={{ left: `${t.xPct}%` }}
                          >
                            {t.label}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              );
            }

            if (cardId === 'logging-activity') {
              return (
                <section key="logging-activity" className="dc-card rounded-3xl p-5 space-y-3">
                  <div>
                    <h2 className="text-xl font-bold">Logging activity</h2>
                    <p className="text-xs text-[var(--dc-muted)] mt-0.5">
                      Each cell is one day. Stronger color means more was logged.
                    </p>
                  </div>
                  <div className="overflow-x-auto pb-1">
                    <div className="inline-flex gap-1.5">
                      <div className="flex flex-col justify-between text-[10px] text-[var(--dc-muted)] pt-5 pb-0.5 pr-1">
                        <span>M</span>
                        <span>W</span>
                        <span>F</span>
                      </div>
                      {heatmapWeeks.map((col, idx) => (
                        <div key={idx} className="flex flex-col gap-1">
                          <div className="h-4 text-[10px] text-[var(--dc-muted)]">{col.monthLabel}</div>
                          {col.days.map((day) => (
                            <div
                              key={day.date}
                              title={`${day.date}: activity score ${day.level}`}
                              className="w-4 h-4 rounded"
                              style={{ backgroundColor: heatmapColors[day.level] }}
                            />
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-[var(--dc-muted)]">
                    <span>Less</span>
                    {heatmapColors.map((c, i) => (
                      <span key={i} className="w-3.5 h-3.5 rounded inline-block" style={{ backgroundColor: c }} />
                    ))}
                    <span>More</span>
                  </div>
                </section>
              );
            }

            return null;
          })}

        {/* Milestones & Targets summary card */}
        <section className="dc-card rounded-3xl p-5 space-y-3">
          <h2 className="text-xl font-bold">Milestones &amp; Targets</h2>
          <div className="space-y-2">
            {milestoneList.map((m) => (
              <div
                key={m.label}
                className="dc-card-elevated rounded-2xl px-4 py-2.5 flex items-center justify-between"
              >
                <div>
                  <div className="text-sm font-semibold">{m.label}</div>
                  <div className="text-xs text-[var(--dc-muted)]">Target: {m.detail}</div>
                </div>
                <span
                  className="px-2.5 py-1 rounded-full text-xs font-semibold"
                  style={
                    m.achieved
                      ? { backgroundColor: 'rgba(16,185,129,0.2)', color: '#34d399' }
                      : { backgroundColor: 'var(--dc-card)', color: 'var(--dc-muted)' }
                  }
                >
                  {m.achieved ? 'Achieved' : 'Upcoming'}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Centered Bottom Charts Customizer Button */}
      <div className="flex justify-center pt-1 pb-2">
        <button
          type="button"
          onClick={() => setEditChartsOpen(true)}
          className="px-7 py-2.5 rounded-full text-sm font-semibold border border-white/25 hover:border-white/50 hover:bg-white/5 transition"
        >
          Charts
        </button>
      </div>

      {/* Edit Progress Tab Modal */}
      {editChartsOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="dc-card w-full max-w-lg max-h-[88vh] rounded-3xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setEditChartsOpen(false)}
                  className="p-1.5 rounded-full hover:bg-white/10"
                  title="Done"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h2 className="font-bold text-lg">Edit progress tab</h2>
              </div>
              <button
                type="button"
                onClick={() => setEditChartsOpen(false)}
                className="text-xs font-semibold px-3 py-1.5 rounded-full"
                style={{ backgroundColor: accent, color: '#fff' }}
              >
                Done
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
              {orderedCardIds.map((id, idx) => {
                const meta = DEFAULT_PROGRESS_CARDS.find((c) => c.id === id);
                if (!meta) return null;
                const enabled = !hiddenCardSet.has(id);

                const move = (dir: -1 | 1) => {
                  const targetIdx = idx + dir;
                  if (targetIdx < 0 || targetIdx >= orderedCardIds.length) return;
                  const nextOrder = [...orderedCardIds];
                  const [moved] = nextOrder.splice(idx, 1);
                  nextOrder.splice(targetIdx, 0, moved);
                  updateProgressConfig({
                    order: nextOrder,
                    hidden: localProgressConfig.hidden
                  });
                };

                const toggleVisible = () => {
                  const nextHidden = enabled
                    ? [...localProgressConfig.hidden, id]
                    : localProgressConfig.hidden.filter((h) => h !== id);
                  updateProgressConfig({
                    order: orderedCardIds,
                    hidden: nextHidden
                  });
                };

                return (
                  <div
                    key={id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <GripVertical className="w-4 h-4 text-[var(--dc-muted)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">{meta.title}</div>
                        <div className="text-xs text-[var(--dc-muted)] truncate">{meta.subtitle}</div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => move(-1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--dc-muted)] disabled:opacity-25"
                          title="Move up"
                        >
                          <ChevronUp className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => move(1)}
                          disabled={idx === orderedCardIds.length - 1}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-[var(--dc-muted)] disabled:opacity-25"
                          title="Move down"
                        >
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        onClick={toggleVisible}
                        className="w-11 h-6 rounded-full p-0.5 transition-colors flex items-center"
                        style={{
                          backgroundColor: enabled ? '#6366f1' : 'rgba(148,163,184,0.28)',
                          justifyContent: enabled ? 'flex-end' : 'flex-start'
                        }}
                      >
                        <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="p-4 border-t border-[var(--dc-border)]">
              <button
                type="button"
                onClick={() =>
                  updateProgressConfig({
                    order: [...DEFAULT_PROGRESS_ORDER],
                    hidden: []
                  })
                }
                className="w-full py-2.5 rounded-full text-sm font-semibold border border-white/15 hover:border-white/30 bg-white/[0.04] transition"
              >
                Restore defaults
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
