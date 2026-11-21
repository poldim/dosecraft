import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import {
  Dumbbell,
  Info,
  Lock,
  Plus,
  Syringe,
  Upload,
  Utensils,
  X
} from 'lucide-react';
import {
  buildPkSeries,
  buildWeeklyReports,
  computeShotCycleState,
  computeSupplySummary,
  computeWeightPrediction,
  formatWeightValue
} from '../lib/pk-engine.js';
import type { DailyLog, ShotLog, SupplyItem, UserProfile } from '../lib/types.js';
import { PhaseRingWheel } from './PhaseRingWheel.js';

interface HomeTabProps {
  profile: UserProfile;
  shots: ShotLog[];
  dailyLogs: DailyLog[];
  supplyItems: SupplyItem[];
  onOpenLogShot: () => void;
  onOpenLogWeight: () => void;
  onOpenAllLogs: () => void;
  onOpenImport: () => void;
  onDismissImportCard: () => void;
  onNavigateTab: (tab: 'home' | 'progress' | 'reports' | 'wisdom' | 'supply') => void;
}

export function HomeTab({
  profile,
  shots,
  dailyLogs,
  supplyItems,
  onOpenLogShot,
  onOpenLogWeight,
  onOpenAllLogs,
  onOpenImport,
  onDismissImportCard,
  onNavigateTab
}: HomeTabProps) {
  const [pkRange, setPkRange] = useState<'2w' | '1m' | '3m' | 'all'>('3m');
  const [show7dAvg, setShow7dAvg] = useState(false);
  const [showPkInfo, setShowPkInfo] = useState(false);
  const [activeInsightModal, setActiveInsightModal] = useState<{
    title: string;
    subtitle: string;
    body: string;
  } | null>(null);

  const cycle = useMemo(() => computeShotCycleState(shots, profile), [shots, profile]);
  const weightStats = useMemo(() => computeWeightPrediction(dailyLogs, profile), [dailyLogs, profile]);
  const pkData = useMemo(
    () => buildPkSeries(shots, profile.medication, pkRange),
    [shots, profile.medication, pkRange]
  );
  const supplySummary = useMemo(
    () => computeSupplySummary(supplyItems, shots, profile),
    [supplyItems, shots, profile]
  );
  const latest7dAvgMg = useMemo(() => {
    const actualPts = pkData.points.filter((p) => p.actualMg !== null && p.avg7dMg !== null);
    return actualPts.length ? actualPts[actualPts.length - 1].avg7dMg! : 0;
  }, [pkData.points]);
  const weeklyReports = useMemo(() => buildWeeklyReports(shots, dailyLogs), [shots, dailyLogs]);

  const unitLabel = profile.units === 'metric' ? 'kg' : 'lb';
  const accent = profile.appearance.accentColor;
  const accentLight = profile.appearance.accentLightColor;

  const weightChangeDisplay =
    weightStats.totalChangeLb !== null
      ? `${weightStats.totalChangeLb > 0 ? '+' : ''}${formatWeightValue(weightStats.totalChangeLb, profile.units)} ${unitLabel}`
      : '—';

  const weeklyAvgDisplay =
    weightStats.weeklyAvgDeltaLb !== null
      ? `${weightStats.weeklyAvgDeltaLb > 0 ? '+' : ''}${formatWeightValue(weightStats.weeklyAvgDeltaLb, profile.units)} ${unitLabel}/wk`
      : '—';

  const milestonePct = weightStats.goalProgressPct !== null ? `${weightStats.goalProgressPct}% to goal` : 'Set target';
  const predictionDisplay = weightStats.monthsToTarget
    ? `Target ~ ${weightStats.monthsToTarget}mo`
    : weightStats.predictedTargetDate || 'Log more weights';

  const nextShotDateStr = cycle.nextShotAt
    ? cycle.nextShotAt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    : 'Not scheduled';

  return (
    <div className="space-y-6">
      {/* 2x3 Health Control Center KPI Grid */}
      <section>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Next shot</div>
            <div className="text-xl font-bold tracking-tight mt-1.5">{nextShotDateStr}</div>
          </div>

          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Medication level</div>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-xl font-bold tabular-nums">{cycle.currentLevelMg.toFixed(2)}</span>
              <span className="text-xs text-[var(--dc-muted)]">
                mg / {cycle.currentLevelPct}%
              </span>
            </div>
          </div>

          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Weight change</div>
            <div className="text-xl font-bold tabular-nums mt-1.5">{weightChangeDisplay}</div>
          </div>

          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Weekly average</div>
            <div className="text-xl font-bold tabular-nums mt-1.5">{weeklyAvgDisplay}</div>
          </div>

          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Milestones</div>
            <div className="text-lg font-bold tabular-nums mt-1.5">{milestonePct}</div>
          </div>

          <div className="dc-card rounded-2xl p-3.5">
            <div className="text-xs text-[var(--dc-muted)]">Predictions</div>
            <div className="text-lg font-bold tabular-nums mt-1.5">{predictionDisplay}</div>
          </div>
        </div>
      </section>

      {/* Track Progress Action Bar */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold tracking-tight">Track progress</h2>
          <button
            type="button"
            onClick={onOpenAllLogs}
            className="px-3.5 py-1.5 rounded-full text-xs font-medium border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] transition"
          >
            All logs
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onOpenLogShot}
            style={{ backgroundColor: accent }}
            className="py-3.5 px-4 rounded-full font-semibold text-white flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-[0.99] transition cursor-pointer"
          >
            <Syringe className="w-4 h-4" />
            <span>Shot</span>
          </button>
          <button
            type="button"
            onClick={onOpenLogWeight}
            style={{ backgroundColor: accent }}
            className="py-3.5 px-4 rounded-full font-semibold text-white flex items-center justify-center gap-2 shadow-lg hover:opacity-95 active:scale-[0.99] transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Weight &amp; effects</span>
          </button>
        </div>
      </section>

      {/* Import from another app card */}
      {!profile.appearance.hideImportCard && (
        <section className="dc-card rounded-3xl p-5 relative text-center space-y-3">
          <button
            type="button"
            onClick={onDismissImportCard}
            aria-label="Dismiss import card"
            className="absolute top-4 right-4 p-1.5 rounded-full text-[var(--dc-muted)] hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
          <h3 className="text-lg font-bold">Import from another app</h3>
          <p className="text-sm text-[var(--dc-muted)]">
            Bring shots and weight from CSV, JSON, or Apple Health in seconds
          </p>
          <button
            type="button"
            onClick={onOpenImport}
            style={{ backgroundColor: accent }}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full text-sm font-semibold text-white hover:opacity-95 transition"
          >
            <Upload className="w-4 h-4" />
            Import data
          </button>
        </section>
      )}

      {/* Responsive 2-col on Desktop: Phase Wheel + Medication Level Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <PhaseRingWheel
          cycle={cycle}
          accentColor={accent}
          accentLightColor={accentLight}
          phaseAnimation={profile.appearance.phaseAnimation}
        />

        <div className="space-y-5">
          {/* Medication Levels PK Chart */}
          <section className="dc-card rounded-3xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold tracking-tight">Medication levels</h2>
                <button
                  type="button"
                  onClick={() => setShowPkInfo((v) => !v)}
                  className="text-[var(--dc-muted)] hover:text-[var(--dc-text)]"
                  title="Pharmacokinetic model details"
                >
                  <Info className="w-4 h-4" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShow7dAvg((v) => !v)}
                className="px-3 py-1 rounded-full text-xs font-medium border transition"
                style={{
                  borderColor: show7dAvg ? accent : 'var(--dc-border-strong)',
                  backgroundColor: show7dAvg ? 'var(--dc-accent-soft)' : 'transparent',
                  color: show7dAvg ? accentLight : 'var(--dc-muted)'
                }}
              >
                7-day avg
              </button>
            </div>

            {showPkInfo && (
              <div className="dc-card-elevated rounded-2xl p-3 text-xs text-[var(--dc-muted)]">
                Estimated systemic levels use superposition of every logged dose with published
                half-lives (Tirzepatide ~5d, Semaglutide ~7d, Retatrutide ~6d) and absorption
                ramps. Solid line = historical; dashed = projected decay.
              </div>
            )}

            {/* Range Selector */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-full dc-card-elevated">
              {(['2w', '1m', '3m', 'all'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPkRange(r)}
                  className="py-1.5 rounded-full text-xs font-semibold transition"
                  style={
                    pkRange === r
                      ? { backgroundColor: 'var(--dc-card)', color: 'var(--dc-text)' }
                      : { color: 'var(--dc-muted)' }
                  }
                >
                  {r === 'all' ? 'All' : r.replace('w', ' w').replace('m', ' m')}
                </button>
              ))}
            </div>

            <div className="text-center space-y-1">
              {show7dAvg ? (
                <div className="grid grid-cols-2 divide-x divide-[var(--dc-border)] py-0.5">
                  <div className="px-2">
                    <div className="inline-flex items-center gap-1.5 text-xs text-[var(--dc-muted)]">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                      Current level
                    </div>
                    <div className="text-xl font-bold tabular-nums mt-0.5">
                      {cycle.currentLevelMg.toFixed(2)} mg ({cycle.currentLevelPct}%)
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="inline-flex items-center gap-1.5 text-xs text-[var(--dc-muted)]">
                      <span
                        className="w-3 h-0.5 inline-block rounded-full"
                        style={{ backgroundColor: accentLight }}
                      />
                      7-day avg
                    </div>
                    <div className="text-xl font-bold tabular-nums mt-0.5">
                      {latest7dAvgMg.toFixed(2)} mg
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="inline-flex items-center gap-1.5 text-xs text-[var(--dc-muted)]">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                    Current level
                  </div>
                  <div className="text-2xl font-bold tabular-nums">
                    {cycle.currentLevelMg.toFixed(2)} mg ({cycle.currentLevelPct}%)
                  </div>
                </>
              )}
              <div className="text-xs text-[var(--dc-muted)]">
                Estimated ·{' '}
                {new Date().toLocaleString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit'
                })}
              </div>
            </div>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={pkData.points} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <defs>
                    <linearGradient id="pkGreenFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#16a34a" stopOpacity={0.55} />
                      <stop offset="95%" stopColor="#16a34a" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    minTickGap={34}
                  />
                  <YAxis
                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, 'auto']}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#171722',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: '14px',
                      fontSize: '12px',
                      color: '#f4f4f8'
                    }}
                    formatter={(value: number, name: string) => [
                      `${Number(value).toFixed(2)} mg`,
                      name === 'actualMg'
                        ? 'Estimated Level'
                        : name === 'projectedMg'
                        ? 'Projected Decay'
                        : '7-day Avg'
                    ]}
                  />
                  <Area
                    type="monotone"
                    dataKey="actualMg"
                    stroke="#22c55e"
                    strokeWidth={3}
                    fill="url(#pkGreenFill)"
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="projectedMg"
                    stroke="#22c55e"
                    strokeWidth={2}
                    strokeDasharray="5 5"
                    fill="url(#pkGreenFill)"
                    fillOpacity={0.35}
                    connectNulls={false}
                    isAnimationActive={false}
                  />
                  {show7dAvg && (
                    <Line
                      type="monotone"
                      dataKey="avg7dMg"
                      stroke={accentLight}
                      strokeWidth={2}
                      dot={false}
                      isAnimationActive={false}
                    />
                  )}
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Shots Overview */}
          <section className="dc-card rounded-3xl p-5 space-y-3">
            <h2 className="text-xl font-bold tracking-tight">Shots overview</h2>
            <div className="grid grid-cols-3 gap-2.5">
              <div className="dc-card-elevated rounded-2xl p-3">
                <div className="text-xs text-[var(--dc-muted)]">Total shots</div>
                <div className="text-xl font-bold tabular-nums mt-1">{shots.length}</div>
              </div>
              <div className="dc-card-elevated rounded-2xl p-3">
                <div className="text-xs text-[var(--dc-muted)]">Last dosage</div>
                <div className="text-xl font-bold tabular-nums mt-1">
                  {cycle.lastShot ? `${cycle.lastShot.dosageMg.toFixed(2)}` : '—'}
                  {cycle.lastShot && <span className="text-xs text-[var(--dc-muted)] ml-1">mg</span>}
                </div>
              </div>
              <div className="dc-card-elevated rounded-2xl p-3">
                <div className="text-xs text-[var(--dc-muted)]">Last shot</div>
                <div className="text-lg font-bold mt-1">
                  {cycle.lastShot
                    ? new Date(cycle.lastShot.loggedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric'
                      })
                    : '—'}
                </div>
              </div>
            </div>
            <div className="dc-card-elevated rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs text-[var(--dc-muted)]">Last shot site</div>
                <div className="text-base font-bold mt-0.5">
                  {cycle.lastShot?.site || 'None logged'}
                </div>
              </div>
              {profile.showNextSiteOnHome && (
                <div className="text-right">
                  <div className="text-xs text-[var(--dc-muted)]">Next rotation site</div>
                  <div className="text-sm font-semibold mt-0.5" style={{ color: accentLight }}>
                    {cycle.nextRecommendedSite}
                  </div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('supply')}
                className="dc-card-elevated rounded-2xl p-3 text-left hover:border-[var(--dc-accent)] transition border border-transparent"
              >
                <div className="text-xs text-[var(--dc-muted)]">In stock</div>
                <div className="text-lg font-bold tabular-nums mt-1">
                  {supplySummary.inStockCount}{' '}
                  <span className="text-sm font-normal text-[var(--dc-muted)]">
                    {supplySummary.inStockCount === 1 ? 'vial' : 'vials'}
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('supply')}
                className="dc-card-elevated rounded-2xl p-3 text-left hover:border-[var(--dc-accent)] transition border border-transparent"
              >
                <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
                  <span>Remaining</span>
                  <span>~{supplySummary.estimatedShotsRemaining} shots</span>
                </div>
                <div className="text-lg font-bold tabular-nums mt-1">
                  {supplySummary.totalRemainingMg}{' '}
                  <span className="text-sm font-normal text-[var(--dc-muted)]">mg</span>
                </div>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Personal Insights Cards */}
      <section className="dc-card rounded-3xl p-5 space-y-3">
        <h2 className="text-xl font-bold tracking-tight">Personal insights</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="dc-card-elevated rounded-2xl p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[var(--dc-muted)]">
                <Utensils className="w-4 h-4" />
                <span>Nutrition Tips</span>
              </div>
              <h3 className="font-bold text-base">{cycle.currentPhase.name} Shot Phase</h3>
              <p className="text-sm text-[var(--dc-muted)] line-clamp-3">
                {cycle.currentPhase.nutritionTip}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() =>
                  setActiveInsightModal({
                    title: `Nutrition Tips · ${cycle.currentPhase.name}`,
                    subtitle: 'Phase-tailored GLP-1 nutrition guidance',
                    body: cycle.currentPhase.nutritionTip
                  })
                }
                className="px-4 py-1.5 rounded-full text-xs font-medium border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] transition"
              >
                Read more
              </button>
            </div>
          </div>

          <div className="dc-card-elevated rounded-2xl p-4 flex flex-col justify-between space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[var(--dc-muted)]">
                <Dumbbell className="w-4 h-4" />
                <span>Coaching Advice</span>
              </div>
              <h3 className="font-bold text-base">{cycle.currentPhase.name} Shot Phase</h3>
              <p className="text-sm text-[var(--dc-muted)] line-clamp-3">
                {cycle.currentPhase.coachingAdvice}
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={() =>
                  setActiveInsightModal({
                    title: `Coaching Advice · ${cycle.currentPhase.name}`,
                    subtitle: 'Habit & resistance training guidance',
                    body: cycle.currentPhase.coachingAdvice
                  })
                }
                className="px-4 py-1.5 rounded-full text-xs font-medium border border-[var(--dc-border-strong)] hover:border-[var(--dc-accent)] transition"
              >
                Read more
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Progress Report Teaser / Summary Card */}
      <section className="dc-card rounded-3xl p-6 text-center space-y-4">
        <div className="mx-auto w-12 h-12 rounded-2xl dc-card-elevated flex items-center justify-center">
          <Lock className="w-6 h-6 text-[var(--dc-muted)]" />
        </div>
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {weeklyReports.length > 0 ? 'Weekly Progress Reports Ready' : 'Unlock First Progress Report'}
          </h2>
          <p className="text-sm text-[var(--dc-muted)] mt-1">
            See how shot, weight, and mood connect. The more you log, the smarter the report.
          </p>
        </div>

        <div className="max-w-md mx-auto rounded-2xl bg-white text-slate-900 p-4 shadow-md space-y-3">
          <div className="text-left">
            <div className="text-xs font-medium text-slate-500">
              {weeklyReports.length > 0 ? `Week ${weeklyReports[0].weekNumber} Report` : 'Week 1 Report'}
            </div>
            <div className="font-bold text-sm mt-0.5">
              {weeklyReports.length > 0
                ? `${weeklyReports[0].startDate} — ${weeklyReports[0].endDate}`
                : 'Log 1 shot + 1 weight entry'}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onOpenLogShot}
              style={{ backgroundColor: accent }}
              className="px-4 py-2 rounded-full text-xs font-semibold text-white"
            >
              Log shot
            </button>
            <button
              type="button"
              onClick={onOpenLogWeight}
              style={{ backgroundColor: accent }}
              className="px-4 py-2 rounded-full text-xs font-semibold text-white"
            >
              Add weight log
            </button>
            {weeklyReports.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('reports')}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-slate-200 text-slate-800"
              >
                Open reports
              </button>
            )}
          </div>
        </div>
      </section>

      {activeInsightModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="dc-card w-full max-w-md rounded-3xl p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-lg font-bold">{activeInsightModal.title}</h3>
                <p className="text-xs text-[var(--dc-muted)]">{activeInsightModal.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveInsightModal(null)}
                className="p-1.5 rounded-full hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[var(--dc-text)]/90">
              {activeInsightModal.body}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
