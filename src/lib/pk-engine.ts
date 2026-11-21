import {
  MEDICATIONS,
  SHOT_PHASES,
  type MedicationSpec,
  type ShotPhaseInfo
} from './clinical-data.js';
import type { DailyLog, MedicationId, ShotLog, SupplyItem, UserProfile } from './types.js';

export interface PkSeriesPoint {
  ts: number;
  label: string;
  iso: string;
  actualMg: number | null;
  projectedMg: number | null;
  avg7dMg: number | null;
  totalMg: number;
}

export interface ShotCycleState {
  hasShots: boolean;
  lastShot: ShotLog | null;
  nextShotAt: Date | null;
  msUntilNextShot: number;
  countdownText: string;
  cyclePercent: number;
  currentPhase: ShotPhaseInfo;
  nextPhase: ShotPhaseInfo;
  nextPhaseCountdownText: string;
  currentLevelMg: number;
  peakLevelMg: number;
  currentLevelPct: number;
  nextRecommendedSite: string;
}

export interface SupplySummary {
  medication: MedicationId;
  inStockCount: number;
  openCount: number;
  sealedCount: number;
  emptyCount: number;
  totalRemainingMg: number;
  estimatedShotsRemaining: number;
  nextExpiryDate: string | null;
  supplyRunsOutDate: string | null;
}

export interface WeeklyReportSummary {
  weekNumber: number;
  startDate: string;
  endDate: string;
  monthKey: string;
  shotsCount: number;
  totalDoseMg: number;
  weightStartLb: number | null;
  weightEndLb: number | null;
  weightDeltaLb: number | null;
  avgHunger: number | null;
  avgFoodNoise: number | null;
  avgMood: number | null;
  avgEnergy: number | null;
  topSideEffects: Array<{ name: string; count: number }>;
  checkInCount: number;
}

export type SideEffectSeverity = 'Low' | 'Medium' | 'High';

export function parseSideEffect(raw: string): { name: string; severity: SideEffectSeverity } {
  const idx = raw.lastIndexOf(':');
  if (idx > 0) {
    const sev = raw.slice(idx + 1).trim();
    if (sev === 'Low' || sev === 'Medium' || sev === 'High') {
      return { name: raw.slice(0, idx), severity: sev };
    }
  }
  return { name: raw, severity: 'Low' };
}

export function formatSideEffect(name: string, severity: SideEffectSeverity): string {
  return name === 'None' ? 'None' : `${name}:${severity}`;
}

export function lbToKg(lb: number): number {
  return lb * 0.45359237;
}

export function kgToLb(kg: number): number {
  return kg / 0.45359237;
}

export function formatWeightValue(weightLb: number, units: 'imperial' | 'metric', decimals = 1): number {
  const val = units === 'metric' ? lbToKg(weightLb) : weightLb;
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

export function formatWeightLabel(weightLb: number, units: 'imperial' | 'metric', decimals = 1): string {
  const unitLabel = units === 'metric' ? 'kg' : 'lb';
  return `${formatWeightValue(weightLb, units, decimals)} ${unitLabel}`;
}

export function getEffectiveConcentrationMgPerMl(
  medication: MedicationId,
  supplyItems: SupplyItem[]
): number {
  const matching = supplyItems.filter((item) => item.medication === medication && item.concentrationValue > 0);
  const preferred =
    matching.find((item) => item.status === 'open') ??
    matching.find((item) => item.status === 'sealed') ??
    matching[0];

  if (!preferred) return 10;
  return preferred.concentrationFormat === 'mg/0.5mL'
    ? preferred.concentrationValue * 2
    : preferred.concentrationValue;
}

export function formatDoseAmount(
  dosageMg: number,
  medication: MedicationId,
  profile: UserProfile,
  supplyItems: SupplyItem[],
  compact = false
): string {
  if (profile.doseUnit === 'mL') {
    const mgPerMl = getEffectiveConcentrationMgPerMl(medication, supplyItems);
    const ml = dosageMg / mgPerMl;
    const formatted = Number(ml.toFixed(2));
    return `${formatted}${compact ? 'mL' : ' mL'}`;
  }
  const formatted = Number(dosageMg.toFixed(2));
  return `${formatted}${compact ? 'mg' : ' mg'}`;
}

export function computeBmi(weightLb: number, heightInches: number): number {
  if (!weightLb || !heightInches || heightInches <= 0) return 0;
  return Math.round(((weightLb / (heightInches * heightInches)) * 703) * 10) / 10;
}

export function formatDurationShort(ms: number): string {
  if (ms <= 0) return 'Due now';
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  const mins = totalMinutes % 60;
  return `${hours}h ${mins}m`;
}

export function singleDoseLevelAtMs(
  targetMs: number,
  shotMs: number,
  dosageMg: number,
  spec: MedicationSpec
): number {
  const hoursElapsed = (targetMs - shotMs) / (1000 * 60 * 60);
  if (hoursElapsed < 0 || dosageMg <= 0) return 0;
  const peakMg = dosageMg * spec.bioavailabilityFactor;
  if (hoursElapsed <= spec.tmaxHours) {
    const ratio = hoursElapsed / spec.tmaxHours;
    return peakMg * Math.pow(Math.sin(ratio * (Math.PI / 2)), 0.85);
  }
  const decayHours = hoursElapsed - spec.tmaxHours;
  return peakMg * Math.pow(0.5, decayHours / spec.halfLifeHours);
}

export function totalMedicationLevelAtMs(
  targetMs: number,
  shots: ShotLog[],
  fallbackMedication: MedicationId
): number {
  let sum = 0;
  for (const shot of shots) {
    const shotMs = new Date(shot.loggedAt).getTime();
    if (Number.isNaN(shotMs) || shotMs > targetMs) continue;
    const spec = MEDICATIONS[shot.medication] ?? MEDICATIONS[fallbackMedication];
    sum += singleDoseLevelAtMs(targetMs, shotMs, shot.dosageMg, spec);
  }
  return Math.round(sum * 100) / 100;
}

export function buildPkSeries(
  shots: ShotLog[],
  fallbackMedication: MedicationId,
  range: '2w' | '1m' | '3m' | 'all',
  nowMs = Date.now()
): { points: PkSeriesPoint[]; peakMg: number } {
  const sorted = [...shots].sort(
    (a, b) => new Date(a.loggedAt).getTime() - new Date(b.loggedAt).getTime()
  );

  const dayMs = 24 * 60 * 60 * 1000;
  const rangeDays = range === '2w' ? 14 : range === '1m' ? 30 : range === '3m' ? 90 : 120;
  const earliestShotMs = sorted.length > 0 ? new Date(sorted[0].loggedAt).getTime() : nowMs - 7 * dayMs;

  let startMs = nowMs - rangeDays * dayMs;
  if (range === 'all' && sorted.length > 0) {
    startMs = Math.min(earliestShotMs - 2 * dayMs, nowMs - 14 * dayMs);
  } else if (sorted.length > 0 && earliestShotMs > startMs) {
    startMs = earliestShotMs - 2 * dayMs;
  }

  const futureDays = range === '2w' ? 14 : 21;
  const endMs = nowMs + futureDays * dayMs;
  const stepHours = (endMs - startMs) / dayMs > 60 ? 12 : 6;
  const stepMs = stepHours * 60 * 60 * 1000;

  const raw: Array<{ ts: number; totalMg: number }> = [];
  let maxObserved = 0;

  for (let t = startMs; t <= endMs; t += stepMs) {
    const val = totalMedicationLevelAtMs(t, sorted, fallbackMedication);
    if (val > maxObserved) maxObserved = val;
    raw.push({ ts: t, totalMg: val });
  }
  // Ensure exact nowMs sample exists
  const nowVal = totalMedicationLevelAtMs(nowMs, sorted, fallbackMedication);
  if (nowVal > maxObserved) maxObserved = nowVal;
  raw.push({ ts: nowMs, totalMg: nowVal });
  raw.sort((a, b) => a.ts - b.ts);

  const points: PkSeriesPoint[] = raw.map((item, idx) => {
    const windowStartMs = item.ts - 7 * dayMs;
    let sum7 = 0;
    let count7 = 0;
    for (let j = idx; j >= 0; j--) {
      if (raw[j].ts < windowStartMs) break;
      sum7 += raw[j].totalMg;
      count7++;
    }
    const avg7 = count7 > 0 ? Math.round((sum7 / count7) * 100) / 100 : null;
    const d = new Date(item.ts);
    const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    const isFuture = item.ts > nowMs;
    const isBoundary = Math.abs(item.ts - nowMs) < stepMs * 0.75;

    return {
      ts: item.ts,
      label,
      iso: d.toISOString(),
      actualMg: !isFuture || isBoundary ? item.totalMg : null,
      projectedMg: isFuture || isBoundary ? item.totalMg : null,
      avg7dMg: !isFuture ? avg7 : null,
      totalMg: item.totalMg
    };
  });

  return { points, peakMg: maxObserved };
}

export function getNextRotationSite(shots: ShotLog[], activeSites: string[]): string {
  if (!activeSites.length) return 'Abdomen: Upper Right';
  const sorted = [...shots].sort(
    (a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime()
  );
  if (!sorted.length) return activeSites[0];
  const lastSite = sorted[0].site;
  const idx = activeSites.indexOf(lastSite);
  if (idx === -1) return activeSites[0];
  return activeSites[(idx + 1) % activeSites.length];
}

export function computeShotCycleState(
  shots: ShotLog[],
  profile: UserProfile,
  nowMs = Date.now()
): ShotCycleState {
  const sorted = [...shots].sort(
    (a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime()
  );
  const lastShot = sorted[0] ?? null;
  const nextSite = getNextRotationSite(sorted, profile.activeSites);

  if (!lastShot) {
    return {
      hasShots: false,
      lastShot: null,
      nextShotAt: null,
      msUntilNextShot: 0,
      countdownText: 'No shot logged',
      cyclePercent: 0,
      currentPhase: SHOT_PHASES[0],
      nextPhase: SHOT_PHASES[1],
      nextPhaseCountdownText: '—',
      currentLevelMg: 0,
      peakLevelMg: 0,
      currentLevelPct: 0,
      nextRecommendedSite: nextSite
    };
  }

  const lastShotMs = new Date(lastShot.loggedAt).getTime();
  const intervalMs = Math.max(1, profile.shotIntervalDays) * 24 * 60 * 60 * 1000;
  const nextShotMs = lastShotMs + intervalMs;
  const msUntilNextShot = Math.max(0, nextShotMs - nowMs);
  const elapsedMs = Math.max(0, nowMs - lastShotMs);
  const rawPct = (elapsedMs / intervalMs) * 100;
  const cyclePercent = Math.min(100, Math.round(rawPct));

  let currentPhase = SHOT_PHASES[SHOT_PHASES.length - 1];
  for (const phase of SHOT_PHASES) {
    if (rawPct >= phase.startPct && rawPct < phase.endPct) {
      currentPhase = phase;
      break;
    }
  }
  const nextPhase = SHOT_PHASES[currentPhase.index % SHOT_PHASES.length];
  const nextPhaseBoundaryMs = lastShotMs + (currentPhase.endPct / 100) * intervalMs;
  const msToNextPhase = Math.max(0, nextPhaseBoundaryMs - nowMs);

  const currentLevelMg = totalMedicationLevelAtMs(nowMs, sorted, profile.medication);
  const { peakMg } = buildPkSeries(sorted, profile.medication, 'all', nowMs);
  const peakLevelMg = Math.max(peakMg, currentLevelMg);
  const currentLevelPct = peakLevelMg > 0 ? Math.min(100, Math.round((currentLevelMg / peakLevelMg) * 100)) : 0;

  return {
    hasShots: true,
    lastShot,
    nextShotAt: new Date(nextShotMs),
    msUntilNextShot,
    countdownText: formatDurationShort(msUntilNextShot),
    cyclePercent,
    currentPhase,
    nextPhase,
    nextPhaseCountdownText: rawPct >= 100 ? 'Due now' : formatDurationShort(msToNextPhase),
    currentLevelMg,
    peakLevelMg,
    currentLevelPct,
    nextRecommendedSite: nextSite
  };
}

export function computeSupplySummary(
  supplyItems: SupplyItem[],
  shots: ShotLog[],
  profile: UserProfile,
  nowMs = Date.now()
): SupplySummary {
  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const medItems = supplyItems.filter((item) => item.medication === profile.medication);

  const activeItems = medItems.filter((item) => {
    if (item.status === 'empty' || item.remainingMg <= 0) return false;
    if (!profile.countExpiredSupply && item.expiryDate && item.expiryDate < todayIso) return false;
    return true;
  });

  const inStockCount = activeItems.reduce((acc, item) => acc + Math.max(1, item.quantity), 0);
  const openCount = medItems.filter((i) => i.status === 'open').length;
  const sealedCount = medItems.filter((i) => i.status === 'sealed').length;
  const emptyCount = medItems.filter((i) => i.status === 'empty').length;
  const totalRemainingMg = Math.round(
    activeItems.reduce((acc, item) => acc + item.remainingMg * Math.max(1, item.quantity), 0) * 100
  ) / 100;

  const sortedShots = [...shots]
    .filter((s) => s.medication === profile.medication)
    .sort((a, b) => new Date(b.loggedAt).getTime() - new Date(a.loggedAt).getTime());
  const latestDoseMg = sortedShots[0]?.dosageMg ?? MEDICATIONS[profile.medication].standardDoses[0];

  const estimatedShotsRemaining =
    latestDoseMg > 0 ? Math.floor(totalRemainingMg / latestDoseMg) : 0;

  const sortedByExpiry = [...activeItems]
    .filter((i) => Boolean(i.expiryDate))
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const nextExpiryDate = sortedByExpiry[0]?.expiryDate ?? null;

  let supplyRunsOutDate: string | null = null;
  if (estimatedShotsRemaining > 0) {
    const lastShotMs = sortedShots[0] ? new Date(sortedShots[0].loggedAt).getTime() : nowMs;
    const daysToAdd = estimatedShotsRemaining * Math.max(1, profile.shotIntervalDays);
    const outDate = new Date(lastShotMs + daysToAdd * 24 * 60 * 60 * 1000);
    supplyRunsOutDate = outDate.toISOString().slice(0, 10);
  }

  return {
    medication: profile.medication,
    inStockCount,
    openCount,
    sealedCount,
    emptyCount,
    totalRemainingMg,
    estimatedShotsRemaining,
    nextExpiryDate,
    supplyRunsOutDate
  };
}

export function computeWeightPrediction(
  dailyLogs: DailyLog[],
  profile: UserProfile
): {
  currentWeightLb: number | null;
  startWeightLb: number | null;
  totalChangeLb: number | null;
  totalChangePct: number | null;
  weeklyAvgDeltaLb: number | null;
  goalRemainingLb: number | null;
  goalProgressPct: number | null;
  predictedTargetDate: string | null;
  monthsToTarget: number | null;
} {
  const weightLogs = [...dailyLogs]
    .filter((l) => typeof l.weightLb === 'number' && l.weightLb > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!weightLogs.length) {
    return {
      currentWeightLb: profile.startWeightLb,
      startWeightLb: profile.startWeightLb,
      totalChangeLb: null,
      totalChangePct: null,
      weeklyAvgDeltaLb: null,
      goalRemainingLb:
        profile.startWeightLb && profile.targetWeightLb
          ? Math.round((profile.startWeightLb - profile.targetWeightLb) * 10) / 10
          : null,
      goalProgressPct: 0,
      predictedTargetDate: null,
      monthsToTarget: null
    };
  }

  const startWeightLb = profile.startWeightLb ?? weightLogs[0].weightLb!;
  const currentWeightLb = weightLogs[weightLogs.length - 1].weightLb!;
  const totalChangeLb = Math.round((currentWeightLb - startWeightLb) * 10) / 10;
  const totalChangePct = startWeightLb > 0 ? Math.round(((currentWeightLb - startWeightLb) / startWeightLb) * 1000) / 10 : 0;

  let weeklyAvgDeltaLb: number | null = null;
  if (weightLogs.length >= 2) {
    const firstMs = new Date(weightLogs[0].date).getTime();
    const lastMs = new Date(weightLogs[weightLogs.length - 1].date).getTime();
    const weeks = Math.max(1, (lastMs - firstMs) / (7 * 24 * 60 * 60 * 1000));
    weeklyAvgDeltaLb = Math.round(((currentWeightLb - weightLogs[0].weightLb!) / weeks) * 10) / 10;
  }

  let goalRemainingLb: number | null = null;
  let goalProgressPct: number | null = null;
  if (profile.targetWeightLb !== null) {
    goalRemainingLb = Math.round((currentWeightLb - profile.targetWeightLb) * 10) / 10;
    const totalToLose = startWeightLb - profile.targetWeightLb;
    if (totalToLose > 0) {
      goalProgressPct = Math.max(0, Math.min(100, Math.round(((startWeightLb - currentWeightLb) / totalToLose) * 100)));
    } else {
      goalProgressPct = 0;
    }
  }

  let predictedTargetDate: string | null = null;
  let monthsToTarget: number | null = null;
  const effectiveWeeklyRate =
    weeklyAvgDeltaLb !== null && weeklyAvgDeltaLb < -0.15
      ? weeklyAvgDeltaLb
      : profile.predictions.alwaysShowTargetDate
      ? -1.4
      : null;

  if (profile.targetWeightLb !== null && currentWeightLb > profile.targetWeightLb && effectiveWeeklyRate) {
    const weeksLeft = (currentWeightLb - profile.targetWeightLb) / Math.abs(effectiveWeeklyRate);
    const maxWeeks = profile.predictions.horizonMonths * 4.345;
    if (weeksLeft <= maxWeeks * 2) {
      const targetMs = Date.now() + weeksLeft * 7 * 24 * 60 * 60 * 1000;
      predictedTargetDate = new Date(targetMs).toISOString().slice(0, 10);
      monthsToTarget = Math.max(1, Math.round(weeksLeft / 4.345));
    }
  }

  return {
    currentWeightLb,
    startWeightLb,
    totalChangeLb,
    totalChangePct,
    weeklyAvgDeltaLb,
    goalRemainingLb,
    goalProgressPct,
    predictedTargetDate,
    monthsToTarget
  };
}

export function buildWeeklyReports(shots: ShotLog[], dailyLogs: DailyLog[]): WeeklyReportSummary[] {
  const sortedShots = [...shots].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  const sortedLogs = [...dailyLogs].sort((a, b) => a.date.localeCompare(b.date));
  if (!sortedShots.length || !sortedLogs.length) return [];

  const firstShotDate = new Date(sortedShots[0].loggedAt.slice(0, 10) + 'T00:00:00Z');
  const latestLogDate = new Date(
    Math.max(
      new Date(sortedLogs[sortedLogs.length - 1].date + 'T00:00:00Z').getTime(),
      new Date(sortedShots[sortedShots.length - 1].loggedAt.slice(0, 10) + 'T00:00:00Z').getTime()
    )
  );

  const dayMs = 24 * 60 * 60 * 1000;
  const weekMs = 7 * dayMs;
  const reports: WeeklyReportSummary[] = [];
  let weekNum = 1;

  for (let start = firstShotDate.getTime(); start <= latestLogDate.getTime(); start += weekMs) {
    const end = start + 6 * dayMs;
    const startIso = new Date(start).toISOString().slice(0, 10);
    const endIso = new Date(end).toISOString().slice(0, 10);

    const weekShots = sortedShots.filter((s) => {
      const d = s.loggedAt.slice(0, 10);
      return d >= startIso && d <= endIso;
    });
    const weekLogs = sortedLogs.filter((l) => l.date >= startIso && l.date <= endIso);
    const weights = weekLogs.filter((l) => typeof l.weightLb === 'number').map((l) => l.weightLb!);

    if (!weekShots.length && !weekLogs.length) {
      weekNum++;
      continue;
    }

    const avg = (arr: Array<number | null>): number | null => {
      const valid = arr.filter((v): v is number => typeof v === 'number');
      if (!valid.length) return null;
      return Math.round((valid.reduce((a, b) => a + b, 0) / valid.length) * 10) / 10;
    };

    const effectCounts = new Map<string, number>();
    for (const log of weekLogs) {
      for (const eff of log.sideEffects) {
        const parsed = parseSideEffect(eff);
        if (parsed.name && parsed.name !== 'None') {
          effectCounts.set(parsed.name, (effectCounts.get(parsed.name) ?? 0) + 1);
        }
      }
    }

    const topSideEffects = [...effectCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([name, count]) => ({ name, count }));

    const weightStartLb = weights.length ? weights[0] : null;
    const weightEndLb = weights.length ? weights[weights.length - 1] : null;
    const weightDeltaLb =
      weightStartLb !== null && weightEndLb !== null
        ? Math.round((weightEndLb - weightStartLb) * 10) / 10
        : null;

    reports.push({
      weekNumber: weekNum,
      startDate: startIso,
      endDate: endIso,
      monthKey: startIso.slice(0, 7),
      shotsCount: weekShots.length,
      totalDoseMg: Math.round(weekShots.reduce((a, b) => a + b.dosageMg, 0) * 100) / 100,
      weightStartLb,
      weightEndLb,
      weightDeltaLb,
      avgHunger: avg(weekLogs.map((l) => l.hunger)),
      avgFoodNoise: avg(weekLogs.map((l) => l.foodNoise)),
      avgMood: avg(weekLogs.map((l) => l.mood)),
      avgEnergy: avg(weekLogs.map((l) => l.energy)),
      topSideEffects,
      checkInCount: weekLogs.length
    });

    weekNum++;
  }

  return reports.reverse();
}
