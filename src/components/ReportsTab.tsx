import { useMemo, useState } from 'react';
import { Calendar, ChevronRight, Flag, Printer, RefreshCw, Stethoscope, X } from 'lucide-react';
import {
  buildWeeklyReports,
  computeBmi,
  computeWeightPrediction,
  formatWeightLabel,
  formatWeightValue
} from '../lib/pk-engine.js';
import type { DailyLog, ShotLog, UserProfile } from '../lib/types.js';

interface ReportsTabProps {
  profile: UserProfile;
  shots: ShotLog[];
  dailyLogs: DailyLog[];
}

export function ReportsTab({ profile, shots, dailyLogs }: ReportsTabProps) {
  const [selectedMonth, setSelectedMonth] = useState<string>('all');
  const [showDoctorSummary, setShowDoctorSummary] = useState(false);

  const reports = useMemo(() => buildWeeklyReports(shots, dailyLogs), [shots, dailyLogs]);
  const weightStats = useMemo(() => computeWeightPrediction(dailyLogs, profile), [dailyLogs, profile]);

  const months = useMemo(() => {
    const unique = Array.from(new Set(reports.map((r) => r.monthKey)));
    return unique;
  }, [reports]);

  const visibleReports =
    selectedMonth === 'all' ? reports : reports.filter((r) => r.monthKey === selectedMonth);

  const accent = profile.appearance.accentColor;
  const unitLabel = profile.units === 'metric' ? 'kg' : 'lb';

  const currentBmi = weightStats.currentWeightLb
    ? computeBmi(weightStats.currentWeightLb, profile.heightInches)
    : 0;

  return (
    <div className="space-y-6">
      {/* Doctor's Visit Summary Card */}
      <button
        type="button"
        onClick={() => setShowDoctorSummary(true)}
        className="w-full dc-card rounded-3xl p-4 flex items-center justify-between gap-4 hover:border-[var(--dc-accent)] transition text-left cursor-pointer"
      >
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl dc-card-elevated flex items-center justify-center shrink-0">
            <Stethoscope className="w-5 h-5" style={{ color: accent }} />
          </div>
          <div>
            <div className="text-base font-bold">Summary for a doctor&apos;s visit</div>
            <div className="text-xs text-[var(--dc-muted)] mt-0.5">PDF to share or print</div>
          </div>
        </div>
        <ChevronRight className="w-5 h-5 text-[var(--dc-muted)]" />
      </button>

      {/* Progress Reports Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-2xl font-bold tracking-tight">Progress reports</h2>
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[var(--dc-muted)]" />
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-sm font-medium focus:outline-none"
            >
              <option value="all" className="bg-zinc-900">
                Filter by month (All)
              </option>
              {months.map((m) => (
                <option key={m} value={m} className="bg-zinc-900">
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2 text-sm text-[var(--dc-muted)]">
          <div className="flex items-center gap-2.5">
            <Calendar className="w-4 h-4 shrink-0" />
            <span>Get a new report every 7 days</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Flag className="w-4 h-4 shrink-0" />
            <span>Needs 1 shot + 1 weight (Apple Health shortcut supported)</span>
          </div>
          <div className="flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 shrink-0" />
            <span>Starts from first shot date</span>
          </div>
        </div>

        {visibleReports.length === 0 ? (
          <div className="dc-card rounded-3xl p-6 text-center text-sm text-[var(--dc-muted)]">
            No reports available yet — log at least 1 shot and 1 weight entry.
          </div>
        ) : (
          <div className="space-y-3">
            {visibleReports.map((rep) => (
              <div key={rep.weekNumber} className="dc-card rounded-3xl p-5 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <span
                      className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                      style={{
                        backgroundColor: 'var(--dc-accent-soft)',
                        color: profile.appearance.accentLightColor
                      }}
                    >
                      Week {rep.weekNumber}
                    </span>
                    <div className="text-base font-bold mt-1">
                      {rep.startDate} — {rep.endDate}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs text-[var(--dc-muted)]">Weight change</div>
                    <div className="text-lg font-bold tabular-nums">
                      {rep.weightDeltaLb !== null
                        ? `${rep.weightDeltaLb > 0 ? '+' : ''}${formatWeightValue(rep.weightDeltaLb, profile.units)} ${unitLabel}`
                        : '—'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                  <div className="dc-card-elevated rounded-2xl p-3">
                    <div className="text-[var(--dc-muted)]">Total dosed</div>
                    <div className="font-bold text-sm mt-0.5 tabular-nums">
                      {rep.totalDoseMg} mg ({rep.shotsCount} shot{rep.shotsCount === 1 ? '' : 's'})
                    </div>
                  </div>
                  <div className="dc-card-elevated rounded-2xl p-3">
                    <div className="text-[var(--dc-muted)]">Avg Hunger / Noise</div>
                    <div className="font-bold text-sm mt-0.5 tabular-nums">
                      {rep.avgHunger ?? '—'} / {rep.avgFoodNoise ?? '—'}
                    </div>
                  </div>
                  <div className="dc-card-elevated rounded-2xl p-3">
                    <div className="text-[var(--dc-muted)]">Avg Mood / Energy</div>
                    <div className="font-bold text-sm mt-0.5 tabular-nums">
                      {rep.avgMood ?? '—'} / {rep.avgEnergy ?? '—'}
                    </div>
                  </div>
                  <div className="dc-card-elevated rounded-2xl p-3">
                    <div className="text-[var(--dc-muted)]">Check-ins</div>
                    <div className="font-bold text-sm mt-0.5 tabular-nums">{rep.checkInCount} days</div>
                  </div>
                </div>

                {rep.topSideEffects.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-[var(--dc-muted)]">Reported side effects:</span>
                    {rep.topSideEffects.map((e) => (
                      <span
                        key={e.name}
                        className="px-2.5 py-0.5 rounded-full dc-card-elevated border border-[var(--dc-border)]"
                      >
                        {e.name} ({e.count})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Printable Clinical Visit Summary Modal */}
      {showDoctorSummary && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white text-slate-900 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl print-only-area">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 no-print">
              <h3 className="font-bold text-lg">Clinician Visit Summary</h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  style={{ backgroundColor: accent }}
                  className="px-4 py-2 rounded-full text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" /> Print / Save PDF
                </button>
                <button
                  type="button"
                  onClick={() => setShowDoctorSummary(false)}
                  className="p-2 rounded-full hover:bg-slate-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-5 text-sm">
              <div className="flex items-start justify-between border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-2xl font-bold text-slate-900">DoseCraft Clinical Summary</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Patient: {profile.displayName} ({profile.gender}, {profile.ageRange}) · Generated{' '}
                    {new Date().toLocaleDateString()}
                  </p>
                </div>
                <div className="text-right text-xs text-slate-600">
                  <div>Primary Medication: <strong>{profile.medication}</strong></div>
                  <div>Schedule: Every {profile.shotIntervalDays} days</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Current Weight</div>
                  <div className="text-base font-bold mt-0.5">
                    {weightStats.currentWeightLb !== null
                      ? formatWeightLabel(weightStats.currentWeightLb, profile.units)
                      : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Total Change</div>
                  <div className="text-base font-bold mt-0.5">
                    {weightStats.totalChangeLb !== null
                      ? `${weightStats.totalChangeLb > 0 ? '+' : ''}${formatWeightValue(weightStats.totalChangeLb, profile.units)} ${unitLabel} (${weightStats.totalChangePct}%)`
                      : '—'}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Current BMI</div>
                  <div className="text-base font-bold mt-0.5">{currentBmi || '—'}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-xs text-slate-500">Total Shots</div>
                  <div className="text-base font-bold mt-0.5">{shots.length}</div>
                </div>
              </div>

              <div>
                <h4 className="font-bold text-slate-800 mb-2">Recent Medication Administrations</h4>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-slate-500">
                      <th className="py-1.5">Date</th>
                      <th className="py-1.5">Medication</th>
                      <th className="py-1.5">Dose</th>
                      <th className="py-1.5">Site</th>
                      <th className="py-1.5">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shots.slice(0, 10).map((s) => (
                      <tr key={s.id} className="border-b border-slate-100">
                        <td className="py-1.5">{new Date(s.loggedAt).toLocaleDateString()}</td>
                        <td className="py-1.5">{s.medication}</td>
                        <td className="py-1.5 font-semibold">{s.dosageMg} mg</td>
                        <td className="py-1.5">{s.site}</td>
                        <td className="py-1.5 text-slate-500">{s.notes || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="text-xs text-slate-500 pt-2 border-t border-slate-200">
                Patient-logged adherence summary generated by DoseCraft (FOSS self-hosted GLP-1 tracker).
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
