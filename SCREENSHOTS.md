# DoseCraft Visual Tour & Screen Guide

Explore every main tab and workflow in **DoseCraft** (**Phase Orbit** logo · **Solar Coral** theme).

---

## Quick Tour (Animated Overview)

![DoseCraft Animated Tour](docs/screenshots/dosecraft-tour.gif)

---

## 1. Home

The **Home** dashboard acts as your daily GLP-1/GIP command center:

- **Top KPI Grid**: Next scheduled shot date, estimated systemic medication level (`mg` and `%` of peak), cumulative weight change, weekly pace, goal milestone progress, and projected goal date.
- **Quick Actions & All Logs**: Log a new dose (`+ Shot`), record daily weigh-ins & symptoms (`+ Weight & effects`), or inspect full history (`All logs`).
- **6-Phase Shot Cycle Ring**: Interactive phase wheel (*Launch → Rising → Peak Effect → Cruise → Waning → Prep*) with phase-specific **Now / Watch / Do** clinical coaching.
- **Medication Levels**: Superposition pharmacokinetic curve with `2 w / 1 m / 3 m / All` windows, toggleable `7-day avg` split header (`Current level` vs `7-day avg`), and future decay projection.
- **Shots Overview**: Displays total shots, last dosage, last shot date, last & next rotation site, and live supply cards (**In stock** and **Remaining** dose/shots).

![Home Dashboard](docs/screenshots/home.png)

### Shot Assistant & Backdated Vial Logging

When **Shot Assistant** is enabled in Profile Settings, **Log shot** selects your open/next-expiring vial, converts your target `mg` dose directly into U-100 syringe draw instructions (e.g., `Draw 40 units / 0.40 mL`), previews post-shot remaining vial balance, filters Shot Site choices to your enabled rotation locations, and offers one-tap switching to **Manual entry**. If a shot is backdated before a vial was added to inventory, DoseCraft asks whether to deduct from remaining volume or link only.

![Shot Assistant Modal](docs/screenshots/shot-assistant.png)

### All Logs (`Shots | Weight | Effects`)

Switch between chronological **Shots**, month-grouped **Weight** deltas (`↓` / `↑`), and colorful daily **Effects** bento grids displaying decoded hunger, food noise, cravings, mood, energy, feelings, stool ease, sleep quality, and individual side-effect severities (`Low`, `Medium`, `High`).

![All Logs Effects View](docs/screenshots/all-logs-effects.png)

---

## 2. Progress

The **Progress** tab brings together 10 customizable analytics charts alongside your top KPI summary (**Weight**, **Change**, **Change %**, **Week**, **BMI**, **Goal**):

- **Weight (Dosage-Grouped)**: Segments your weight curve by active dosage tier in crisp high-contrast colors with floating dose pills (`2.5mg`, `5mg`, `6.8mg` — or `mL` per profile setting), **Auto Zoom**, **Shots**, and **Dosage** toggles.
- **Weight vs Peers & Clinical Trials**: Compare your trajectory against peer bands (*Everyone*, *Same Medication*, *Similar BMI*) and published clinical trials (*SURMOUNT-5*, *STEP-1*, *Retatrutide Phase 2*) in absolute weight or `% Relative` mode.
- **Weight Change Heatmap**: 16-week day-by-day weight delta calendar highlighting drop streaks and fluctuations.
- **Customizable Layout (`Charts`)**: Tap **Charts** to open **Edit progress tab**, reorder any of the 10 charts, toggle individual charts on/off, or click **Restore defaults**.

![Progress Weight and Benchmarks](docs/screenshots/progress.png)

### Side Effects, Satiety, Mood & Feelings Analytics

- **Side Effects Swimlane**: Tracks every side effect over time with dot sizes scaled by `Low`, `Medium`, and `High` severity and per-card `2 w / 1 m / 3 m / All` selectors.
- **Side Effects vs Drug Levels**: Overlays color-coded vertical symptom markers directly over your estimated pharmacokinetic curve to reveal peak-window patterns.
- **Satiety & Cravings / Mood**: Multi-column latest readout strips (*Hunger · Food noise · Cravings* and *Mood · Energy*) paired with zone trendlines.
- **Feelings**: Individual labeled badges plotted inside **Positive** and **Negative** emotional bands, followed by the **Logging activity** contribution heatmap and **Milestones & Targets**.

![Progress Side Effects and Drug Levels](docs/screenshots/progress-effects.png)

---

## 3. Reports

The **Reports** tab automatically compiles your logged doses, weight check-ins, satiety/mood ratings, and side effects into structured 7-day progress blocks:

- **Monthly Filtering**: Jump directly to any month or view all weeks (`Week 1` through latest).
- **Weekly Metrics**: Displays date range, weight delta, total dosed (`mg` + shot count), average **Hunger / Food Noise**, average **Mood / Energy**, check-in days logged, and side-effect frequency pills.
- **Summary for a Doctor's Visit**: Generates a clean printable / PDF clinician summary with one click.

![Reports Tab](docs/screenshots/reports.png)

---

## 4. Wisdom

The **Wisdom** tab provides instant, offline-capable clinical reference answers curated from FDA prescribing information and published GLP-1 trials:

- **Instant Search & Suggested Questions**: Query common topics like injection-site reactions, plateaus, missed-dose rules, constipation management, and titration conversations.
- **Evidence Library Categories**: Browse filtered cards across **Side Effects**, **Dosing & Titration**, **Plateaus & Progress**, and **Nutrition & Supply**, complete with trial citations.
- **Optional AI Assistant**: Connect your own **Ollama**, **OpenAI**, or **Google Gemini** endpoint in Profile Settings for personalized Q&A grounded in your history.

![Wisdom Tab](docs/screenshots/wisdom.png)

---

## 5. Supply

The **Supply** tab keeps your medication stock organized and your dosing math effortless:

- **Vial & Pen Inventory**: Real-time totals for **In stock**, **Remaining** `mg` & estimated shots left, **Next expiry**, and projected **Supply runs out** date.
- **Status & BUD Tracking**: Separates **Open**, **Sealed**, and **Empty** containers with Beyond-Use Date countdowns, concentrations, and additive labels (e.g., `+ B12`).
- **19 Built-In Clinical Calculators**: Direct access to peptide reconstitution, Tirzepatide/Semaglutide/Retatrutide U-100 draw converters, reverse dose, split dose, pen click charts, vial transition, cost per lb/kg, goal timeline, protein/water/fiber targets, and missed-dose guidance.

![Supply Tab](docs/screenshots/supply.png)
