import type { MedicationId } from './types.js';

export interface MedicationSpec {
  id: MedicationId;
  brandNames: string[];
  halfLifeHours: number;
  tmaxHours: number;
  bioavailabilityFactor: number;
  defaultIntervalDays: number;
  standardDoses: number[];
  defaultColors: Record<string, string>;
  titrationSchedule: Array<{ weeks: string; doseMg: number; note: string }>;
}

export const MEDICATIONS: Record<MedicationId, MedicationSpec> = {
  Tirzepatide: {
    id: 'Tirzepatide',
    brandNames: ['Zepbound', 'Mounjaro', 'Compounded Tirzepatide'],
    halfLifeHours: 120,
    tmaxHours: 46,
    bioavailabilityFactor: 0.80,
    defaultIntervalDays: 7,
    standardDoses: [2.5, 5, 6.8, 7.5, 10, 12.5, 15],
    defaultColors: {
      '2.5': '#06B6D4',
      '5': '#8B5CF6',
      '6.8': '#10B981',
      '7.5': '#3B82F6',
      '10': '#EC4899',
      '12.5': '#F59E0B',
      '15': '#F97316'
    },
    titrationSchedule: [
      { weeks: 'Weeks 1–4', doseMg: 2.5, note: 'Initiation / GI adaptation dose' },
      { weeks: 'Weeks 5–8', doseMg: 5, note: 'First therapeutic maintenance step' },
      { weeks: 'Weeks 9–12', doseMg: 7.5, note: 'Escalation if plateaued or tolerated' },
      { weeks: 'Weeks 13–16', doseMg: 10, note: 'Mid-high therapeutic step' },
      { weeks: 'Weeks 17–20', doseMg: 12.5, note: 'Upper escalation step' },
      { weeks: 'Weeks 21+', doseMg: 15, note: 'Maximum approved weekly dose' }
    ]
  },
  Semaglutide: {
    id: 'Semaglutide',
    brandNames: ['Wegovy', 'Ozempic', 'Compounded Semaglutide'],
    halfLifeHours: 168,
    tmaxHours: 48,
    bioavailabilityFactor: 0.89,
    defaultIntervalDays: 7,
    standardDoses: [0.25, 0.5, 1.0, 1.7, 2.0, 2.4],
    defaultColors: {
      '0.25': '#06B6D4',
      '0.5': '#8B5CF6',
      '1': '#10B981',
      '1.7': '#3B82F6',
      '2': '#EC4899',
      '2.4': '#F97316'
    },
    titrationSchedule: [
      { weeks: 'Weeks 1–4', doseMg: 0.25, note: 'Initiation / tolerability' },
      { weeks: 'Weeks 5–8', doseMg: 0.5, note: 'Early maintenance' },
      { weeks: 'Weeks 9–12', doseMg: 1.0, note: 'Standard therapeutic step' },
      { weeks: 'Weeks 13–16', doseMg: 1.7, note: 'High escalation step' },
      { weeks: 'Weeks 17+', doseMg: 2.4, note: 'Maximum Wegovy maintenance' }
    ]
  },
  Retatrutide: {
    id: 'Retatrutide',
    brandNames: ['LY3437943 (Investigational Triple Agonist)'],
    halfLifeHours: 144,
    tmaxHours: 36,
    bioavailabilityFactor: 0.82,
    defaultIntervalDays: 7,
    standardDoses: [1, 2, 4, 8, 12],
    defaultColors: {
      '1': '#06B6D4',
      '2': '#8B5CF6',
      '4': '#10B981',
      '8': '#EC4899',
      '12': '#F97316'
    },
    titrationSchedule: [
      { weeks: 'Weeks 1–4', doseMg: 2, note: 'Phase 2 starting titration' },
      { weeks: 'Weeks 5–8', doseMg: 4, note: 'Intermediate escalation' },
      { weeks: 'Weeks 9–12', doseMg: 8, note: 'Target triple-agonist tier' },
      { weeks: 'Weeks 13+', doseMg: 12, note: 'Maximum studied weekly dose' }
    ]
  },
  Liraglutide: {
    id: 'Liraglutide',
    brandNames: ['Saxenda', 'Victoza'],
    halfLifeHours: 13,
    tmaxHours: 11,
    bioavailabilityFactor: 0.55,
    defaultIntervalDays: 1,
    standardDoses: [0.6, 1.2, 1.8, 2.4, 3.0],
    defaultColors: {
      '0.6': '#06B6D4',
      '1.2': '#8B5CF6',
      '1.8': '#10B981',
      '2.4': '#EC4899',
      '3': '#F97316'
    },
    titrationSchedule: [
      { weeks: 'Week 1', doseMg: 0.6, note: 'Daily starting dose' },
      { weeks: 'Week 2', doseMg: 1.2, note: 'Daily step 2' },
      { weeks: 'Week 3', doseMg: 1.8, note: 'Daily step 3' },
      { weeks: 'Week 4', doseMg: 2.4, note: 'Daily step 4' },
      { weeks: 'Week 5+', doseMg: 3.0, note: 'Daily maintenance dose' }
    ]
  }
};

export const DEFAULT_DOSE_COLORS: Record<string, Record<string, string>> = {
  Tirzepatide: MEDICATIONS.Tirzepatide.defaultColors,
  Semaglutide: MEDICATIONS.Semaglutide.defaultColors,
  Retatrutide: MEDICATIONS.Retatrutide.defaultColors,
  Liraglutide: MEDICATIONS.Liraglutide.defaultColors
};

export const ALL_INJECTION_SITES = [
  'Abdomen: Upper Mid',
  'Abdomen: Lower Mid',
  'Abdomen: Upper Right',
  'Abdomen: Lower Right',
  'Abdomen: Upper Left',
  'Abdomen: Mid Left',
  'Abdomen: Mid Right',
  'Abdomen: Lower Left',
  'Arm: Left',
  'Arm: Right',
  'Thigh: Left',
  'Thigh: Right',
  'Flank: Left',
  'Flank: Right'
];

export const DEFAULT_ACTIVE_SITES = [
  'Abdomen: Upper Mid',
  'Abdomen: Lower Mid',
  'Abdomen: Upper Right',
  'Abdomen: Lower Right'
];

export const PAIN_LEVEL_LABELS = ['No Pain', 'Minimal', 'Mild', 'Moderate', 'Severe'];

export const HUNGER_OPTIONS = [
  { value: 1, label: 'Absent' },
  { value: 2, label: 'Mild' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Strong' },
  { value: 5, label: 'Intense' }
];

export const FOOD_NOISE_OPTIONS = [
  { value: 1, label: 'Silent' },
  { value: 2, label: 'Quiet' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Loud' },
  { value: 5, label: 'Obsessive' }
];

export const CRAVINGS_OPTIONS = [
  { value: 1, label: 'None' },
  { value: 2, label: 'Mild' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Strong' },
  { value: 5, label: 'Intense' }
];

export const SIDE_EFFECT_PRESETS = [
  'None',
  'Nausea',
  'Diarrhea',
  'Vomiting',
  'Constipation',
  'Abdominal pain',
  'Appetite loss',
  'Headache / Migraine',
  'Fatigue',
  'Indigestion',
  'Dizziness',
  'Bloating',
  'Belching',
  'Flatulence',
  'Reflux',
  'Hair thinning / loss',
  'Injection site reactions',
  'Metallic taste',
  'Dehydration',
  'Insomnia'
];

export const MOOD_OPTIONS = [
  { value: 1, label: 'Very Low' },
  { value: 2, label: 'Low' },
  { value: 3, label: 'Neutral' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Excellent' }
];

export const ENERGY_OPTIONS = [
  { value: 1, label: 'Very Low' },
  { value: 2, label: 'Low' },
  { value: 3, label: 'Medium' },
  { value: 4, label: 'High' },
  { value: 5, label: 'Very High' }
];

export const POSITIVE_FEELINGS = [
  'Balanced',
  'Calm',
  'Confident',
  'Craving-Free',
  'Energetic',
  'Focused',
  'Happy',
  'Motivated'
];

export const NEGATIVE_FEELINGS = [
  'Anxious',
  'Apathetic',
  'Brain Fog',
  'Depressed',
  'Fatigued',
  'Flat',
  'Irritable',
  'Obsessive'
];

export const STOOL_EASE_OPTIONS = [
  { value: 0, label: 'None' },
  { value: 1, label: 'Very easy' },
  { value: 2, label: 'Easy' },
  { value: 3, label: 'Moderate' },
  { value: 4, label: 'Difficult' },
  { value: 5, label: 'Very difficult' }
];

export const BRISTOL_TYPES = [
  { value: 1, label: 'Type 1 — Separate hard lumps (severe constipation)' },
  { value: 2, label: 'Type 2 — Lumpy sausage-shaped (mild constipation)' },
  { value: 3, label: 'Type 3 — Sausage with cracks (normal)' },
  { value: 4, label: 'Type 4 — Smooth, soft snake (ideal)' },
  { value: 5, label: 'Type 5 — Soft blobs with clear edges (lacking fiber)' },
  { value: 6, label: 'Type 6 — Fluffy mushy pieces (mild diarrhea)' },
  { value: 7, label: 'Type 7 — Entirely liquid (diarrhea)' }
];

export const SLEEP_QUALITY_OPTIONS = [
  { value: 1, label: 'Insomnia' },
  { value: 2, label: 'Poor' },
  { value: 3, label: 'Fair' },
  { value: 4, label: 'Good' },
  { value: 5, label: 'Excellent' }
];

export interface ShotPhaseInfo {
  index: number;
  id: string;
  name: string;
  shortName: string;
  startPct: number;
  endPct: number;
  nowSummary: string;
  watchSummary: string;
  doSummary: string;
  nutritionTip: string;
  coachingAdvice: string;
}

export const SHOT_PHASES: ShotPhaseInfo[] = [
  {
    index: 1,
    id: 'launch',
    name: 'Launch Phase',
    shortName: 'Launch',
    startPct: 0,
    endPct: 10,
    nowSummary:
      'Dose recently administered. Subcutaneous absorption has begun and systemic levels are steadily climbing from your injection depot.',
    watchSummary: 'Mild site tenderness, subtle warmth, or early changes in satiety.',
    doSummary:
      'Drink 16–24 oz of water with electrolytes today, keep meals light and low-fat, and log your injection site.',
    nutritionTip:
      'Start the shot cycle with easily digestible lean protein (Greek yogurt, broths, white fish) and avoid greasy or fried foods.',
    coachingAdvice:
      'Take a 15-minute brisk walk after meals to gently aid gastric motility as systemic levels begin rising.'
  },
  {
    index: 2,
    id: 'rising',
    name: 'Rising Phase',
    shortName: 'Rising',
    startPct: 10,
    endPct: 22,
    nowSummary:
      'Blood concentration is accelerating toward peak absorption. Food noise quiets noticeably and early fullness begins.',
    watchSummary: 'Early nausea (up to 35%), sulfur burps, mild fatigue, or reduced thirst cues.',
    doSummary:
      'Eat smaller portions slowly and stop at 80% fullness. Sip fluids consistently rather than chugging with meals.',
    nutritionTip:
      'Think gentle & protein-forward: pair 25–35 g of protein with cooked vegetables to prevent reflux while stomach emptying slows.',
    coachingAdvice:
      'Prioritize 7–8 hours of sleep tonight; hydration and rest dramatically soften rising-phase fatigue.'
  },
  {
    index: 3,
    id: 'peak',
    name: 'Peak Effect',
    shortName: 'Peak',
    startPct: 22,
    endPct: 45,
    nowSummary:
      'Drug peaks. Appetite drops. Slower stomach emptying. Digestion slows, keeping you full. Hunger feels distant.',
    watchSummary: 'Nausea (up to 50%), diarrhea (20%), vomiting (16%), mild bloating.',
    doSummary:
      'Prioritize protein in every meal; keep protein shakes handy for low appetite days. Wait 3 hours after eating before lying down. Hydrate.',
    nutritionTip:
      'Think dense & salty: When appetite is smallest, choose concentrated protein (shakes, cottage cheese, eggs) and electrolyte broths.',
    coachingAdvice:
      'Mini-strength set to protect lean muscle and bone density: 2 × 10 chair squats, wall pushups, and light resistance band pulls.'
  },
  {
    index: 4,
    id: 'cruise',
    name: 'Cruise Phase',
    shortName: 'Cruise',
    startPct: 45,
    endPct: 72,
    nowSummary:
      'Smooth, steady therapeutic levels. GI side effects typically ease while steady satiety and balanced energy settle in.',
    watchSummary: 'Mild constipation from slowed transit if fiber or water lags behind.',
    doSummary:
      'Hit your daily fiber (25–35 g) and protein targets, and schedule your hardest resistance workouts during these steady-energy days.',
    nutritionTip:
      'Add soluble & insoluble fiber gently (chia seeds, berries, leafy greens, kiwi) alongside 80+ oz of water.',
    coachingAdvice:
      'Great window for progressive overload strength training—fuel before and after with 30 g protein.'
  },
  {
    index: 5,
    id: 'waning',
    name: 'Waning Phase',
    shortName: 'Waning',
    startPct: 72,
    endPct: 88,
    nowSummary:
      'Medication approaches its half-life trough. Appetite signals and mild food thoughts may gently return late in the day.',
    watchSummary: 'Increased cravings or larger evening appetite compared to peak days.',
    doSummary:
      'Use this natural appetite window to hit weekly protein and micronutrient averages without forcing large high-fat meals.',
    nutritionTip:
      'Front-load meals with high-volume protein + fiber (salads with grilled chicken, legumes) so returning hunger stays satisfied.',
    coachingAdvice:
      'Notice the rhythm without guilt: mild end-of-week hunger is normal pharmacology and helps maintain metabolic flexibility.'
  },
  {
    index: 6,
    id: 'prep',
    name: 'Prep Phase',
    shortName: 'Prep',
    startPct: 88,
    endPct: 100,
    nowSummary:
      'Final hours before your next scheduled dose. Medication trough is lowest before the next cycle begins.',
    watchSummary: 'Stronger hunger cues or carb cravings as trough concentration dips.',
    doSummary:
      'Inspect your next vial/pen supply, confirm your next rotation injection site, hydrate well, and prepare protein-rich meals for tomorrow.',
    nutritionTip:
      'Avoid a heavy "last supper" high-fat meal tonight—heavy foods linger in the stomach once your next dose slows gastric emptying.',
    coachingAdvice:
      'Review your weekly weigh-ins and check-in logs before your shot tomorrow to celebrate consistency over single-day fluctuations.'
  }
];

export interface ClinicalTrialReference {
  id: string;
  label: string;
  medication: MedicationId;
  totalWeeks: number;
  points: Array<{ week: number; avgLossPct: number; lowBandPct: number; highBandPct: number }>;
}

export const CLINICAL_TRIALS: ClinicalTrialReference[] = [
  {
    id: 'surmount-5',
    label: 'Tirzepatide · SURMOUNT-5 · 72 weeks',
    medication: 'Tirzepatide',
    totalWeeks: 72,
    points: [
      { week: 0, avgLossPct: 0, lowBandPct: 0, highBandPct: 0 },
      { week: 4, avgLossPct: -2.8, lowBandPct: -1.6, highBandPct: -4.2 },
      { week: 8, avgLossPct: -5.6, lowBandPct: -3.5, highBandPct: -7.8 },
      { week: 12, avgLossPct: -8.3, lowBandPct: -5.4, highBandPct: -11.4 },
      { week: 16, avgLossPct: -10.9, lowBandPct: -7.2, highBandPct: -14.6 },
      { week: 24, avgLossPct: -14.8, lowBandPct: -10.1, highBandPct: -19.2 },
      { week: 36, avgLossPct: -18.2, lowBandPct: -12.6, highBandPct: -23.1 },
      { week: 52, avgLossPct: -20.1, lowBandPct: -14.2, highBandPct: -25.4 },
      { week: 72, avgLossPct: -20.9, lowBandPct: -14.9, highBandPct: -26.5 }
    ]
  },
  {
    id: 'step-1',
    label: 'Semaglutide · STEP-1 · 68 weeks',
    medication: 'Semaglutide',
    totalWeeks: 68,
    points: [
      { week: 0, avgLossPct: 0, lowBandPct: 0, highBandPct: 0 },
      { week: 4, avgLossPct: -2.1, lowBandPct: -1.1, highBandPct: -3.2 },
      { week: 8, avgLossPct: -4.1, lowBandPct: -2.4, highBandPct: -5.9 },
      { week: 12, avgLossPct: -6.1, lowBandPct: -3.7, highBandPct: -8.6 },
      { week: 20, avgLossPct: -9.5, lowBandPct: -6.0, highBandPct: -13.1 },
      { week: 36, avgLossPct: -13.2, lowBandPct: -8.7, highBandPct: -17.6 },
      { week: 52, avgLossPct: -14.7, lowBandPct: -9.8, highBandPct: -19.5 },
      { week: 68, avgLossPct: -14.9, lowBandPct: -10.0, highBandPct: -19.8 }
    ]
  },
  {
    id: 'reta-phase2',
    label: 'Retatrutide · Phase 2 · 48 weeks',
    medication: 'Retatrutide',
    totalWeeks: 48,
    points: [
      { week: 0, avgLossPct: 0, lowBandPct: 0, highBandPct: 0 },
      { week: 4, avgLossPct: -3.2, lowBandPct: -2.0, highBandPct: -4.6 },
      { week: 12, avgLossPct: -9.8, lowBandPct: -6.5, highBandPct: -13.2 },
      { week: 24, avgLossPct: -17.5, lowBandPct: -12.4, highBandPct: -22.5 },
      { week: 36, avgLossPct: -21.8, lowBandPct: -15.9, highBandPct: -27.4 },
      { week: 48, avgLossPct: -24.2, lowBandPct: -17.8, highBandPct: -30.1 }
    ]
  }
];

export interface WisdomEntry {
  id: string;
  category: 'Side Effects' | 'Dosing & Titration' | 'Plateaus & Progress' | 'Nutrition & Supply';
  question: string;
  shortAnswer: string;
  evidenceDetails: string;
  citation: string;
}

export const WISDOM_LIBRARY: WisdomEntry[] = [
  {
    id: 'constipation-25',
    category: 'Side Effects',
    question: 'Is constipation normal at 2.5 mg Zepbound?',
    shortAnswer:
      'Yes — delayed gastric emptying and slower intestinal motility are expected pharmacological effects of GIP/GLP-1 receptor agonism, even at the 2.5 mg starting dose.',
    evidenceDetails:
      'In SURMOUNT-1, constipation occurred in ~11–17% of tirzepatide participants, most frequently during the first 4–12 weeks of initiation or dose escalation. Because food and water intake also drops abruptly, stool bulk decreases. Combining 80–100 oz daily hydration, magnesium citrate/glycinate or osmotic support (if approved by your clinician), 25–30 g gradual fiber, and daily walking resolves most mild cases.',
    citation: 'Jastreboff AM et al., N Engl J Med 2022 (SURMOUNT-1)'
  },
  {
    id: 'before-changing-dose',
    category: 'Dosing & Titration',
    question: 'What to ask before changing dose?',
    shortAnswer:
      'Before escalating, evaluate four criteria with your clinician: GI side-effect stability over the past 2–4 weeks, 4-week weight trend, adequate protein/hydration intake, and food-noise return late in the shot week.',
    evidenceDetails:
      'Clinical trials used fixed 4-week escalation schedules, but real-world practice often adopts "lowest effective dose" titration: staying on a working dose as long as appetite suppression holds and weight trends downward (~0.5–1.5% body weight/week), while escalating only after 3–4 weeks of plateau with good tolerability.',
    citation: 'Obesity Pillars / ADA Standards of Care GLP-1 Titration Consensus'
  },
  {
    id: 'long-term-ozempic',
    category: 'Dosing & Titration',
    question: 'Long-term Ozempic use?',
    shortAnswer:
      'GLP-1 medications act on ongoing neuroendocrine hunger pathways while taken; clinical extension trials (STEP-1 extension & SURMOUNT-4) show sustained cardiometabolic and weight benefits during continued therapy and partial regain upon abrupt cessation.',
    evidenceDetails:
      'In the STEP-4 and SURMOUNT-4 randomized withdrawal trials, participants switched to placebo regained roughly half to two-thirds of lost weight within a year, whereas those remaining on maintenance therapy maintained or furthered losses. Many clinicians transition patients at goal weight to a personalized maintenance dose or spaced interval alongside strength training.',
    citation: 'Wilding JPH et al., Diabetes Obes Metab 2022; Aronne LJ et al., JAMA 2024 (SURMOUNT-4)'
  },
  {
    id: 'stopped-losing-weight',
    category: 'Plateaus & Progress',
    question: 'Why did I stop losing weight?',
    shortAnswer:
      'Short plateaus (1–3 weeks) are commonly caused by water retention, glycogen shifts, constipation, menstrual/sodium fluctuations, or metabolic adaptation as total body mass drops.',
    evidenceDetails:
      'As body weight decreases, daily Total Daily Energy Expenditure (TDEE) drops automatically—sometimes by 200–400 kcal/day. A true plateau is typically defined as 4+ consecutive weeks without downward trend on a 7-day rolling average. Helpful checks: log intake accurately for 5 days (including liquid calories/snacks), verify protein (0.7–1.0 g/lb goal weight) and step counts, track waist/hip inches for body recomposition, and review dose timing with your prescriber.',
    citation: 'Hall KD et al., Am J Clin Nutr — Energy Balance & Weight Loss Plateaus'
  },
  {
    id: 'nausea-peak-days',
    category: 'Side Effects',
    question: 'How do I manage nausea during Peak Effect days (48h post-shot)?',
    shortAnswer:
      'Peak plasma concentration (~24–48h post-injection) coincides with strongest gastric slowing. Small, bland, cold/room-temperature protein snacks and ginger or electrolyte sips help most.',
    evidenceDetails:
      'High-fat or large-volume meals sit in the stomach significantly longer during days 1–3 of the cycle, triggering nausea and reflux. Splitting food into 4–5 mini meals, avoiding lying flat for 3 hours after eating, and staying hydrated before nausea sets in substantially reduces severity.',
    citation: 'Wharton S et al., Postgrad Med 2022 (GI Adverse Event Management)'
  },
  {
    id: 'missed-dose-window',
    category: 'Dosing & Titration',
    question: 'What is the missed dose window for Tirzepatide vs Semaglutide?',
    shortAnswer:
      'For Tirzepatide (Zepbound/Mounjaro), take a missed dose within 4 days (96 hours); for Semaglutide (Wegovy/Ozempic), take within 5 days (120 hours). Otherwise skip and resume on your regular day.',
    evidenceDetails:
      'Never take two doses within 72 hours (Tirzepatide) or 48 hours (Semaglutide) to make up for a missed injection. If you wish to permanently shift your shot day, ensure at least 3 days have passed between doses.',
    citation: 'FDA Prescribing Information — Zepbound / Mounjaro / Wegovy'
  },
  {
    id: 'muscle-preservation',
    category: 'Nutrition & Supply',
    question: 'How much protein and resistance training protects lean mass?',
    shortAnswer:
      'Target 1.2–1.6 g/kg of ideal or target body weight in daily protein combined with 2–3 weekly resistance sessions.',
    evidenceDetails:
      'In body composition sub-studies of GLP-1 trials (DXA scans), roughly 25–33% of weight lost without structured resistance exercise can come from lean mass. Prioritizing 25–40 g protein per meal and compound strength movements shifts loss strongly toward adipose tissue.',
    citation: 'SURMOUNT-1 Body Composition Substudy & Look M et al., Diabetes Obes Metab'
  },
  {
    id: 'vial-bud-safety',
    category: 'Nutrition & Supply',
    question: 'What is the difference between vial Expiration Date and punctured BUD?',
    shortAnswer:
      'Unopened sterile vials follow the printed manufacturer or pharmacy Beyond-Use Date (BUD); once punctured, multi-dose vials typically follow a 28-day USP <797> sterility window unless stated otherwise.',
    evidenceDetails:
      'Always swab the rubber stopper with 70% isopropyl alcohol before and after each draw, store refrigerated between 36°F–46°F (2°C–8°C) away from freezing coils, and discard any solution that appears cloudy, discolored, or contains particulates.',
    citation: 'USP <797> Pharmaceutical Compounding — Multi-Dose Container Guidelines'
  }
];

export const DEFAULT_PROGRESS_CARDS = [
  { id: 'weight', title: 'Weight', subtitle: 'Weight trend over time' },
  { id: 'weight-peers', title: 'Weight vs peers', subtitle: 'Compare with similar users' },
  { id: 'weight-trials', title: 'Weight vs trials', subtitle: 'Compare with clinical trial results' },
  { id: 'weight-change', title: 'Weight change', subtitle: 'Day-by-day change heatmap' },
  { id: 'side-effects', title: 'Side effects', subtitle: 'Side effects over time' },
  { id: 'side-effects-levels', title: 'Side effects vs drug levels', subtitle: 'Side effects against medication level' },
  { id: 'satiety', title: 'Satiety & Cravings', subtitle: 'Hunger and food noise levels' },
  { id: 'mood', title: 'Mood', subtitle: 'Mood over time' },
  { id: 'feelings', title: 'Feelings', subtitle: 'Feelings over time' },
  { id: 'logging-activity', title: 'Logging activity', subtitle: 'Daily logging heatmap' }
] as const;

export const DEFAULT_PROGRESS_ORDER = DEFAULT_PROGRESS_CARDS.map((c) => c.id);
