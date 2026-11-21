# Contributing to DoseCraft

Thank you for helping improve **DoseCraft**! All contributions are licensed under the **GNU Affero General Public License v3.0 (AGPLv3)**.

## Development Setup

Requirements:
- Node.js `>= 22.5.0` (Node 24 LTS recommended — uses built-in `node:sqlite`)
- npm `>= 10`

```bash
git clone https://github.com/<your-username>/dosecraft.git
cd dosecraft
npm install
npm run dev
```

- Frontend dev server (Vite + HMR): `http://localhost:5173`
- Backend API server (`tsx watch`): `http://localhost:3000`

## Verification Before Opening a Pull Request

```bash
npm run typecheck
npm run build
```

## Project Layout

```text
├── server/                 # Express API, built-in node:sqlite store, Authelia & local auth
├── src/
│   ├── lib/
│   │   ├── clinical-data.ts # Medication specs, phases, trial curves, Wisdom library
│   │   ├── pk-engine.ts     # Pharmacokinetic superposition, supply, report math
│   │   ├── themes.ts        # 5 curated themes + 24 accent swatches
│   │   ├── types.ts         # Shared TypeScript interfaces
│   │   └── api.ts           # Typed frontend API client
│   └── components/          # React 19 UI tabs, SVG phase wheel, modals, calculators
├── public/                  # PWA manifest & default Phase Orbit SVG icon
├── Dockerfile               # Multi-stage Node 24 Alpine build (amd64 + arm64)
└── docker-compose.yml       # Single-container deployment with /app/data bind mount
```

## Notes on Clinical & Pharmacokinetic Data

- Pharmacokinetic curves are educational estimates derived from published FDA prescribing information and clinical trials (SURMOUNT, STEP).
- Avoid introducing external database services; keep storage self-contained inside `DATA_DIR` (`dosecraft.db` + automatic JSON snapshots).
