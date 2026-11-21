import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calculator,
  Calendar,
  Clock,
  DollarSign,
  Droplets,
  FlaskConical,
  LineChart as LineChartIcon,
  MousePointerClick,
  Scale,
  Split,
  Syringe,
  Target,
  TrendingUp,
  Utensils,
  Wheat,
  X
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { MEDICATIONS } from '../lib/clinical-data.js';
import { buildPkSeries, formatWeightValue } from '../lib/pk-engine.js';
import type { MedicationId, ShotLog, UserProfile } from '../lib/types.js';

export type CalculatorToolId =
  | 'tirz-dose'
  | 'sema-dose'
  | 'reta-dose'
  | 'peptide-recon'
  | 'mounjaro-clicks'
  | 'reverse-dose'
  | 'zepbound-vials'
  | 'split-dose'
  | 'zepbound-clicks'
  | 'cost'
  | 'goal-timeline'
  | 'titration-planner'
  | 'dosage-plotter'
  | 'vial-transition'
  | 'protein'
  | 'water'
  | 'ideal-weight'
  | 'fiber'
  | 'missed-dose'
  | 'chart-zepbound'
  | 'chart-mounjaro'
  | 'chart-wegovy'
  | 'chart-ozempic';

interface CalculatorsModalProps {
  profile: UserProfile;
  initialToolId?: CalculatorToolId | null;
  onClose: () => void;
}

interface ToolCatalogItem {
  id: CalculatorToolId;
  group: 'dosage' | 'planning' | 'wellness' | 'charts';
  title: string;
  desc: string;
  badge?: string;
}

const TOOL_CATALOG: ToolCatalogItem[] = [
  { id: 'tirz-dose', group: 'dosage', title: 'Tirzepatide Dose Calculator', desc: 'Convert prescribed dose & vial concentration into U-100 syringe units.' },
  { id: 'sema-dose', group: 'dosage', title: 'Semaglutide Dose Calculator', desc: 'Convert mg & vial concentration into syringe units for compound semaglutide.' },
  { id: 'peptide-recon', group: 'dosage', title: 'Peptide Dosage Calculator', desc: 'Convert vial mg, bacteriostatic water mL, and target dose into U-100 units.', badge: 'New' },
  { id: 'mounjaro-clicks', group: 'dosage', title: 'Mounjaro Click Chart', desc: 'See how many KwikPen clicks equal your prescribed tirzepatide dose.' },
  { id: 'reverse-dose', group: 'dosage', title: 'Reverse Dose Calculator', desc: 'Convert drawn syringe units back to exact milligrams.' },
  { id: 'zepbound-vials', group: 'dosage', title: 'Zepbound Vials Dose Calculator', desc: 'Convert injection units/mL to mg for Zepbound single-dose vials.' },
  { id: 'split-dose', group: 'dosage', title: 'Split Dose Calculator', desc: 'Convert a weekly dose into smaller, more frequent injections.' },
  { id: 'zepbound-clicks', group: 'dosage', title: 'Zepbound Pen Clicks', desc: 'See how many clicks match your prescribed tirzepatide dose.' },
  { id: 'reta-dose', group: 'dosage', title: 'Retatrutide Dose Calculator', desc: 'Convert mg & vial concentration into syringe units for retatrutide.' },

  { id: 'cost', group: 'planning', title: 'GLP-1 Cost Calculator', desc: 'Estimate monthly cost & cost per pound/kg lost.' },
  { id: 'goal-timeline', group: 'planning', title: 'GLP-1 Goal Timeline', desc: 'Estimate weeks to reach goal weight from clinical trial loss pace.' },
  { id: 'titration-planner', group: 'planning', title: 'Titration Planner', desc: 'Build a week-by-week dose escalation schedule.' },
  { id: 'dosage-plotter', group: 'planning', title: 'GLP-1 Dosage Plotter', desc: 'Simulate & plot GLP-1 drug concentration over time.' },
  { id: 'vial-transition', group: 'planning', title: 'Vial Transition Calculator', desc: 'Transition smoothly between vials with different concentrations.' },

  { id: 'protein', group: 'wellness', title: 'Protein Calculator', desc: 'Daily protein target to preserve lean muscle during weight loss.' },
  { id: 'water', group: 'wellness', title: 'Water Intake Calculator', desc: 'Calculate daily hydration needs on GLP-1 medications.' },
  { id: 'ideal-weight', group: 'wellness', title: 'Ideal Weight Calculator', desc: 'Find your healthy BMI range and realistic target weight.' },
  { id: 'fiber', group: 'wellness', title: 'Fiber Calculator', desc: 'Daily fiber goal based on age and sex guidelines.' },
  { id: 'missed-dose', group: 'wellness', title: 'Missed Dose Guide', desc: 'What to do if you miss a GLP-1 injection.' },

  { id: 'chart-zepbound', group: 'charts', title: 'Zepbound Dosage Chart', desc: 'Dose steps from 2.5 mg to 15 mg, half-life & steady-state curve.' },
  { id: 'chart-mounjaro', group: 'charts', title: 'Mounjaro Dosage Chart', desc: 'Dose steps from 2.5 mg to 15 mg, half-life & steady-state curve.' },
  { id: 'chart-wegovy', group: 'charts', title: 'Wegovy Dosage Chart', desc: 'Dose steps from 0.25 mg to 2.4 mg, half-life & steady-state curve.' },
  { id: 'chart-ozempic', group: 'charts', title: 'Ozempic Dosage Chart', desc: 'Dose steps from 0.25 mg to 2 mg, half-life & steady-state curve.' }
];

function ToolIcon({ id }: { id: CalculatorToolId }) {
  if (id.includes('click')) return <MousePointerClick className="w-4 h-4" />;
  if (id === 'peptide-recon' || id === 'vial-transition') return <FlaskConical className="w-4 h-4" />;
  if (id === 'reverse-dose') return <Syringe className="w-4 h-4" />;
  if (id === 'split-dose') return <Split className="w-4 h-4" />;
  if (id === 'cost') return <DollarSign className="w-4 h-4" />;
  if (id === 'goal-timeline') return <Target className="w-4 h-4" />;
  if (id === 'titration-planner') return <Calendar className="w-4 h-4" />;
  if (id === 'dosage-plotter') return <LineChartIcon className="w-4 h-4" />;
  if (id === 'protein') return <Utensils className="w-4 h-4" />;
  if (id === 'water') return <Droplets className="w-4 h-4" />;
  if (id === 'ideal-weight') return <Scale className="w-4 h-4" />;
  if (id === 'fiber') return <Wheat className="w-4 h-4" />;
  if (id === 'missed-dose') return <Clock className="w-4 h-4" />;
  if (id.startsWith('chart-')) return <TrendingUp className="w-4 h-4" />;
  return <Calculator className="w-4 h-4" />;
}

function SyringeGauge({ units, accent }: { units: number; accent: string }) {
  const clamped = Math.min(100, Math.max(0, units));
  return (
    <div className="dc-card-elevated rounded-2xl p-4 space-y-2">
      <div className="flex items-center justify-between text-xs text-[var(--dc-muted)]">
        <span>U-100 Insulin Syringe Scale (1 mL = 100 units)</span>
        <span className="font-bold text-[var(--dc-text)] tabular-nums">
          {units.toFixed(1)} units ({(units / 100).toFixed(2)} mL)
        </span>
      </div>
      <div className="h-6 rounded-full bg-black/30 border border-[var(--dc-border)] overflow-hidden relative">
        <div
          className="h-full transition-all duration-300"
          style={{ width: `${clamped}%`, backgroundColor: accent }}
        />
      </div>
      <div className="flex justify-between text-[10px] text-[var(--dc-muted)] tabular-nums">
        <span>0</span>
        <span>20</span>
        <span>40</span>
        <span>60</span>
        <span>80</span>
        <span>100 u</span>
      </div>
      {units > 100 && (
        <div className="text-xs text-amber-400">
          Exceeds single 1.0 mL (100 unit) syringe — consider higher concentration or splitting draw.
        </div>
      )}
    </div>
  );
}

export function CalculatorsModal({
  profile,
  initialToolId = null,
  onClose
}: CalculatorsModalProps) {
  const [activeTool, setActiveTool] = useState<CalculatorToolId | null>(initialToolId);

  // Shared calculator inputs
  const [doseMg, setDoseMg] = useState('5');
  const [concMgPerMl, setConcMgPerMl] = useState('17');
  const [vialMg, setVialMg] = useState('30');
  const [bacWaterMl, setBacWaterMl] = useState('3');
  const [syringeUnits, setSyringeUnits] = useState('40');
  const [splitCount, setSplitCount] = useState('2');
  const [penStrengthMg, setPenStrengthMg] = useState('15');
  const [newConcMgPerMl, setNewConcMgPerMl] = useState('20');
  const [monthlyCost, setMonthlyCost] = useState('350');
  const [monthsOnMed, setMonthsOnMed] = useState('3');
  const [weightLostLb, setWeightLostLb] = useState('22');
  const [currWeightLb, setCurrWeightLb] = useState(String(profile.startWeightLb ?? 190));
  const [goalWeightLb, setGoalWeightLb] = useState(String(profile.targetWeightLb ?? 140));
  const [weeklyLossLb, setWeeklyLossLb] = useState('1.5');
  const [plotMed, setPlotMed] = useState<MedicationId>(profile.medication);
  const [plotIntervalDays, setPlotIntervalDays] = useState('7');
  const [plotWeeks, setPlotWeeks] = useState('6');
  const [missedMed, setMissedMed] = useState<'Tirzepatide' | 'Semaglutide'>('Tirzepatide');
  const [hoursSinceMissed, setHoursSinceMissed] = useState('48');

  const accent = profile.appearance.accentColor;

  // Dose Calculator math
  const doseNum = Math.max(0, Number(doseMg) || 0);
  const concNum = Math.max(0.01, Number(concMgPerMl) || 1);
  const calculatedUnits = (doseNum / concNum) * 100;

  // Peptide Reconstitution math
  const reconConc = (Math.max(0.1, Number(vialMg) || 1)) / Math.max(0.1, Number(bacWaterMl) || 1);
  const reconUnits = (doseNum / reconConc) * 100;

  // Reverse dose math
  const reverseMg = ((Number(syringeUnits) || 0) / 100) * concNum;

  // Click chart math (60 clicks = full pen dose)
  const penStrength = Math.max(0.5, Number(penStrengthMg) || 5);
  const clicksNeeded = Math.round((doseNum / penStrength) * 60);

  // Dosage Plotter simulation
  const simulatedPlot = useMemo(() => {
    const interval = Math.max(1, Number(plotIntervalDays) || 7);
    const weeks = Math.min(16, Math.max(1, Number(plotWeeks) || 6));
    const dose = Math.max(0.1, Number(doseMg) || 5);
    const now = Date.now();
    const totalShots = Math.floor((weeks * 7) / interval);
    const simShots: ShotLog[] = [];
    for (let i = 0; i < totalShots; i++) {
      simShots.push({
        id: `sim-${i}`,
        userId: 'sim',
        loggedAt: new Date(now - (totalShots - 1 - i) * interval * 86400000).toISOString(),
        medication: plotMed,
        dosageMg: dose,
        site: 'Abdomen',
        painLevel: 0,
        notes: '',
        createdAt: ''
      });
    }
    return buildPkSeries(simShots, plotMed, '3m', now).points;
  }, [plotIntervalDays, plotWeeks, doseMg, plotMed]);

  function renderToolBody(id: CalculatorToolId) {
    if (id === 'tirz-dose' || id === 'sema-dose' || id === 'reta-dose' || id === 'zepbound-vials') {
      const medLabel =
        id === 'sema-dose'
          ? 'Semaglutide'
          : id === 'reta-dose'
          ? 'Retatrutide'
          : id === 'zepbound-vials'
          ? 'Zepbound Vial (per 0.5 mL -> doubled for mg/mL)'
          : 'Tirzepatide';
      return (
        <div className="space-y-4">
          <div className="text-xs text-[var(--dc-muted)]">Medication preset: {medLabel}</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Prescribed dose (mg)</div>
              <input
                type="number"
                step="0.1"
                value={doseMg}
                onChange={(e) => setDoseMg(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Vial concentration (mg/mL)</div>
              <input
                type="number"
                step="0.5"
                value={concMgPerMl}
                onChange={(e) => setConcMgPerMl(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
          </div>
          <SyringeGauge units={calculatedUnits} accent={accent} />
        </div>
      );
    }

    if (id === 'peptide-recon') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Vial amount (mg)</div>
              <input
                type="number"
                step="1"
                value={vialMg}
                onChange={(e) => setVialMg(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">BAC water added (mL)</div>
              <input
                type="number"
                step="0.5"
                value={bacWaterMl}
                onChange={(e) => setBacWaterMl(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Target dose (mg)</div>
              <input
                type="number"
                step="0.25"
                value={doseMg}
                onChange={(e) => setDoseMg(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
          </div>
          <div className="dc-card-elevated rounded-2xl p-3.5 text-sm flex justify-between">
            <span className="text-[var(--dc-muted)]">Final concentration</span>
            <span className="font-bold tabular-nums">{reconConc.toFixed(2)} mg/mL</span>
          </div>
          <SyringeGauge units={reconUnits} accent={accent} />
        </div>
      );
    }

    if (id === 'reverse-dose') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Syringe units drawn (U-100)</div>
              <input
                type="number"
                step="1"
                value={syringeUnits}
                onChange={(e) => setSyringeUnits(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Vial concentration (mg/mL)</div>
              <input
                type="number"
                step="0.5"
                value={concMgPerMl}
                onChange={(e) => setConcMgPerMl(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
          </div>
          <div className="dc-card-elevated rounded-2xl p-5 text-center">
            <div className="text-xs text-[var(--dc-muted)]">Delivered medication dose</div>
            <div className="text-3xl font-bold mt-1 tabular-nums">{reverseMg.toFixed(2)} mg</div>
          </div>
        </div>
      );
    }

    if (id === 'mounjaro-clicks' || id === 'zepbound-clicks') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Pen full dose strength (mg / 60 clicks)</div>
              <select
                value={penStrengthMg}
                onChange={(e) => setPenStrengthMg(e.target.value)}
                className="w-full bg-transparent text-base font-bold mt-1 focus:outline-none"
              >
                {[2.5, 5, 7.5, 10, 12.5, 15].map((s) => (
                  <option key={s} value={s} className="bg-zinc-900">
                    {s} mg Pen
                  </option>
                ))}
              </select>
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Target dose (mg)</div>
              <input
                type="number"
                step="0.25"
                value={doseMg}
                onChange={(e) => setDoseMg(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
          </div>
          <div className="dc-card-elevated rounded-2xl p-5 text-center">
            <div className="text-xs text-[var(--dc-muted)]">Pen clicks required (60 clicks = full dose)</div>
            <div className="text-3xl font-bold mt-1 tabular-nums">{clicksNeeded} clicks</div>
          </div>
        </div>
      );
    }

    if (id === 'split-dose') {
      const splits = Math.max(1, Number(splitCount) || 2);
      const perInjection = doseNum / splits;
      const daysApart = 7 / splits;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Total weekly dose (mg)</div>
              <input
                type="number"
                step="0.25"
                value={doseMg}
                onChange={(e) => setDoseMg(e.target.value)}
                className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none"
              />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Injections per week</div>
              <select
                value={splitCount}
                onChange={(e) => setSplitCount(e.target.value)}
                className="w-full bg-transparent text-base font-bold mt-1 focus:outline-none"
              >
                <option value="2" className="bg-zinc-900">2× per week (every 3.5 days)</option>
                <option value="3" className="bg-zinc-900">3× per week (every 2.3 days)</option>
              </select>
            </label>
          </div>
          <div className="dc-card-elevated rounded-2xl p-5 text-center space-y-1">
            <div className="text-xs text-[var(--dc-muted)]">Split schedule</div>
            <div className="text-2xl font-bold tabular-nums">
              {perInjection.toFixed(2)} mg every {daysApart.toFixed(1)} days
            </div>
            <div className="text-xs text-[var(--dc-muted)]">
              = {((perInjection / concNum) * 100).toFixed(1)} units at {concNum} mg/mL
            </div>
          </div>
        </div>
      );
    }

    if (id === 'vial-transition') {
      const newConc = Math.max(0.1, Number(newConcMgPerMl) || 10);
      const oldUnits = (doseNum / concNum) * 100;
      const newUnits = (doseNum / newConc) * 100;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Current dose (mg)</div>
              <input type="number" step="0.25" value={doseMg} onChange={(e) => setDoseMg(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Old vial (mg/mL)</div>
              <input type="number" step="0.5" value={concMgPerMl} onChange={(e) => setConcMgPerMl(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">New vial (mg/mL)</div>
              <input type="number" step="0.5" value={newConcMgPerMl} onChange={(e) => setNewConcMgPerMl(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="dc-card-elevated rounded-2xl p-4 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Old vial draw</div>
              <div className="text-2xl font-bold mt-1 tabular-nums">{oldUnits.toFixed(1)} u</div>
            </div>
            <div className="dc-card-elevated rounded-2xl p-4 text-center border-[var(--dc-accent)]">
              <div className="text-xs text-[var(--dc-muted)]">New vial draw</div>
              <div className="text-2xl font-bold mt-1 tabular-nums" style={{ color: accent }}>
                {newUnits.toFixed(1)} u
              </div>
            </div>
          </div>
        </div>
      );
    }

    if (id === 'cost') {
      const totalSpent = (Number(monthlyCost) || 0) * Math.max(1, Number(monthsOnMed) || 1);
      const lost = Math.max(0.1, Number(weightLostLb) || 1);
      const perUnit = totalSpent / lost;
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Monthly spend ($)</div>
              <input type="number" value={monthlyCost} onChange={(e) => setMonthlyCost(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Months</div>
              <input type="number" value={monthsOnMed} onChange={(e) => setMonthsOnMed(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Weight lost ({profile.units === 'metric' ? 'kg' : 'lb'})</div>
              <input type="number" value={weightLostLb} onChange={(e) => setWeightLostLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="dc-card-elevated rounded-2xl p-4 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Total spent</div>
              <div className="text-2xl font-bold tabular-nums">${totalSpent.toFixed(0)}</div>
            </div>
            <div className="dc-card-elevated rounded-2xl p-4 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Cost per {profile.units === 'metric' ? 'kg' : 'lb'} lost</div>
              <div className="text-2xl font-bold tabular-nums">${perUnit.toFixed(2)}</div>
            </div>
          </div>
        </div>
      );
    }

    if (id === 'goal-timeline') {
      const diff = Math.max(0, (Number(currWeightLb) || 0) - (Number(goalWeightLb) || 0));
      const rate = Math.max(0.2, Number(weeklyLossLb) || 1.5);
      const weeks = Math.ceil(diff / rate);
      const targetDate = new Date(Date.now() + weeks * 7 * 86400000).toLocaleDateString();
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Current weight (lb)</div>
              <input type="number" value={currWeightLb} onChange={(e) => setCurrWeightLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Goal weight (lb)</div>
              <input type="number" value={goalWeightLb} onChange={(e) => setGoalWeightLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Avg loss (lb/week)</div>
              <input type="number" step="0.1" value={weeklyLossLb} onChange={(e) => setWeeklyLossLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1 focus:outline-none" />
            </label>
          </div>
          <div className="dc-card-elevated rounded-2xl p-5 text-center space-y-1">
            <div className="text-xs text-[var(--dc-muted)]">Estimated Goal Arrival</div>
            <div className="text-2xl font-bold">{weeks} weeks (~{targetDate})</div>
          </div>
        </div>
      );
    }

    if (id === 'titration-planner' || id.startsWith('chart-')) {
      const med: MedicationId =
        id === 'chart-wegovy' || id === 'chart-ozempic'
          ? 'Semaglutide'
          : id === 'chart-zepbound' || id === 'chart-mounjaro'
          ? 'Tirzepatide'
          : profile.medication;
      const spec = MEDICATIONS[med];
      return (
        <div className="space-y-3">
          <div className="dc-card-elevated rounded-2xl p-3.5 flex justify-between text-xs">
            <span>Medication: <strong>{med}</strong></span>
            <span>Half-life: <strong>{spec.halfLifeHours / 24} days ({spec.halfLifeHours}h)</strong></span>
          </div>
          <div className="space-y-2">
            {spec.titrationSchedule.map((row) => (
              <div key={row.weeks} className="dc-card-elevated rounded-2xl p-3.5 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-sm">{row.weeks}</div>
                  <div className="text-xs text-[var(--dc-muted)]">{row.note}</div>
                </div>
                <span className="px-3 py-1 rounded-full text-xs font-bold text-white" style={{ backgroundColor: accent }}>
                  {row.doseMg} mg
                </span>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (id === 'dosage-plotter') {
      return (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <label className="dc-card-elevated rounded-2xl p-3 block">
              <div className="text-xs text-[var(--dc-muted)]">Medication</div>
              <select value={plotMed} onChange={(e) => setPlotMed(e.target.value as MedicationId)} className="w-full bg-transparent text-sm font-bold mt-1">
                {Object.keys(MEDICATIONS).map((m) => (
                  <option key={m} value={m} className="bg-zinc-900">{m}</option>
                ))}
              </select>
            </label>
            <label className="dc-card-elevated rounded-2xl p-3 block">
              <div className="text-xs text-[var(--dc-muted)]">Dose (mg)</div>
              <input type="number" step="0.25" value={doseMg} onChange={(e) => setDoseMg(e.target.value)} className="w-full bg-transparent text-base font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3 block">
              <div className="text-xs text-[var(--dc-muted)]">Interval (days)</div>
              <input type="number" min="1" value={plotIntervalDays} onChange={(e) => setPlotIntervalDays(e.target.value)} className="w-full bg-transparent text-base font-bold mt-1 focus:outline-none" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3 block">
              <div className="text-xs text-[var(--dc-muted)]">Weeks</div>
              <input type="number" min="1" max="16" value={plotWeeks} onChange={(e) => setPlotWeeks(e.target.value)} className="w-full bg-transparent text-base font-bold mt-1 focus:outline-none" />
            </label>
          </div>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simulatedPlot}>
                <CartesianGrid stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={30} />
                <YAxis tick={{ fill: '#9ca3af', fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ backgroundColor: '#171722', borderRadius: '12px', border: 'none' }} />
                <Area type="monotone" dataKey="totalMg" name="Systemic mg" stroke="#22c55e" fill="#22c55e" fillOpacity={0.25} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      );
    }

    if (id === 'protein' || id === 'water' || id === 'ideal-weight' || id === 'fiber') {
      const targetLb = Number(goalWeightLb) || 150;
      const currentLb = Number(currWeightLb) || 190;
      const hIn = profile.heightInches || 68;
      const idealLowLb = Math.round((18.5 * hIn * hIn) / 703);
      const idealHighLb = Math.round((24.9 * hIn * hIn) / 703);
      const proteinMin = Math.round(targetLb * 0.7);
      const proteinMax = Math.round(targetLb * 1.0);
      const waterOz = Math.round(currentLb * 0.5);
      const fiberG = profile.gender === 'Male' ? 38 : 25;

      return (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Current weight (lb)</div>
              <input type="number" value={currWeightLb} onChange={(e) => setCurrWeightLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1" />
            </label>
            <label className="dc-card-elevated rounded-2xl p-3.5 block">
              <div className="text-xs text-[var(--dc-muted)]">Goal weight (lb)</div>
              <input type="number" value={goalWeightLb} onChange={(e) => setGoalWeightLb(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1" />
            </label>
          </div>
          {id === 'protein' && (
            <div className="dc-card-elevated rounded-2xl p-5 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Daily Protein Target (0.7–1.0 g per lb goal weight)</div>
              <div className="text-3xl font-bold mt-1">{proteinMin} – {proteinMax} g / day</div>
            </div>
          )}
          {id === 'water' && (
            <div className="dc-card-elevated rounded-2xl p-5 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Daily Hydration Baseline</div>
              <div className="text-3xl font-bold mt-1">{waterOz} oz ({(waterOz * 0.02957).toFixed(1)} L) / day</div>
            </div>
          )}
          {id === 'ideal-weight' && (
            <div className="dc-card-elevated rounded-2xl p-5 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Healthy BMI 18.5–24.9 Range for {Math.floor(hIn / 12)}&apos;{hIn % 12}&quot;</div>
              <div className="text-3xl font-bold mt-1">
                {formatWeightValue(idealLowLb, profile.units, 0)} – {formatWeightValue(idealHighLb, profile.units, 0)} {profile.units === 'metric' ? 'kg' : 'lb'}
              </div>
            </div>
          )}
          {id === 'fiber' && (
            <div className="dc-card-elevated rounded-2xl p-5 text-center">
              <div className="text-xs text-[var(--dc-muted)]">Recommended Daily Fiber ({profile.gender})</div>
              <div className="text-3xl font-bold mt-1">{fiberG} g / day</div>
            </div>
          )}
        </div>
      );
    }

    // Missed Dose Guide
    const maxWindowH = missedMed === 'Tirzepatide' ? 96 : 120;
    const elapsedH = Number(hoursSinceMissed) || 0;
    const takeNow = elapsedH <= maxWindowH;
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="dc-card-elevated rounded-2xl p-3.5 block">
            <div className="text-xs text-[var(--dc-muted)]">Medication</div>
            <select value={missedMed} onChange={(e) => setMissedMed(e.target.value as 'Tirzepatide' | 'Semaglutide')} className="w-full bg-transparent text-base font-bold mt-1">
              <option value="Tirzepatide" className="bg-zinc-900">Tirzepatide (4-day window)</option>
              <option value="Semaglutide" className="bg-zinc-900">Semaglutide (5-day window)</option>
            </select>
          </label>
          <label className="dc-card-elevated rounded-2xl p-3.5 block">
            <div className="text-xs text-[var(--dc-muted)]">Hours past scheduled shot</div>
            <input type="number" value={hoursSinceMissed} onChange={(e) => setHoursSinceMissed(e.target.value)} className="w-full bg-transparent text-lg font-bold mt-1" />
          </label>
        </div>
        <div className="dc-card-elevated rounded-2xl p-4 space-y-1.5">
          <div className="font-bold text-base" style={{ color: takeNow ? '#34d399' : '#fbbf24' }}>
            {takeNow
              ? `Within ${maxWindowH}h window: Take missed dose as soon as possible`
              : `Past ${maxWindowH}h window: Skip missed dose & wait for next regular shot day`}
          </div>
          <p className="text-xs text-[var(--dc-muted)]">
            Per FDA labeling: never administer two doses within 72h (Tirzepatide) or 48h (Semaglutide). Consult your prescriber if unsure.
          </p>
        </div>
      </div>
    );
  }

  const activeMeta = TOOL_CATALOG.find((t) => t.id === activeTool);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="dc-card w-full max-w-2xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--dc-border)]">
          <div className="flex items-center gap-2.5">
            {activeTool && (
              <button
                type="button"
                onClick={() => setActiveTool(null)}
                className="p-1.5 rounded-full hover:bg-white/10"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            )}
            <h2 className="text-lg font-bold">
              {activeMeta ? activeMeta.title : 'Calculators & Tools'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-white/10">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {activeTool ? (
            renderToolBody(activeTool)
          ) : (
            <div className="space-y-6">
              {(
                [
                  { key: 'dosage', title: 'GLP-1 & PEPTIDE DOSAGE CALCULATORS' },
                  { key: 'planning', title: 'PLANNING & TRACKING TOOLS' },
                  { key: 'wellness', title: 'NUTRITION & WELLNESS' },
                  { key: 'charts', title: 'GLP-1 HALF-LIFE & DOSAGE CHARTS' }
                ] as const
              ).map((group) => (
                <section key={group.key} className="space-y-2.5">
                  <h3 className="text-xs font-semibold tracking-wider text-[var(--dc-muted)]">
                    {group.title}
                  </h3>
                  <div className="space-y-2">
                    {TOOL_CATALOG.filter((t) => t.group === group.key).map((tool) => (
                      <button
                        key={tool.id}
                        type="button"
                        onClick={() => setActiveTool(tool.id)}
                        className="w-full dc-card-elevated rounded-2xl p-3.5 flex items-center gap-3.5 text-left hover:border-[var(--dc-accent)] transition cursor-pointer"
                      >
                        <div className="w-10 h-10 rounded-xl dc-card flex items-center justify-center shrink-0 text-[var(--dc-muted)]">
                          <ToolIcon id={tool.id} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm">{tool.title}</span>
                            {tool.badge && (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-white/10">
                                {tool.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--dc-muted)] mt-0.5">{tool.desc}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
