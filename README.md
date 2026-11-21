# DoseCraft

**FOSS self-hosted GLP-1 journey, pharmacokinetics, supply, and analytics tracker.**

DoseCraft is a privacy-first, single-container web app and iOS-installable Progressive Web App (PWA) for tracking GLP-1/GIP therapies (**Tirzepatide**, **Semaglutide**, **Retatrutide**, **Liraglutide**). All data stays on your own hardware in an embedded SQLite database with automatic human-readable JSON snapshot backups.

Licensed under **GNU AGPLv3**.

---

<p align="center">
  <img src="docs/screenshots/dosecraft-tour.gif" alt="DoseCraft Animated Tour" width="900" />
</p>

## Screenshots Overview

Explore full descriptions and high-resolution captures of every view (**Home**, **Progress**, **Reports**, **Wisdom**, **Supply**, **Shot Assistant**, and **All Logs**) in **[SCREENSHOTS.md](SCREENSHOTS.md)**.

| Home | Progress |
| :---: | :---: |
| ![Home](docs/screenshots/home.png) | ![Progress](docs/screenshots/progress.png) |

| Reports | Wisdom | Supply |
| :---: | :---: | :---: |
| ![Reports](docs/screenshots/reports.png) | ![Wisdom](docs/screenshots/wisdom.png) | ![Supply](docs/screenshots/supply.png) |

---

## Key Features

- **Health Control Center**: Next-shot countdown, real-time estimated systemic medication level (`mg` & `%`), weight change, weekly average pace, milestone progress, and target-date predictions.
- **Shot Assistant & U-100 Calculator**: Automatically selects your open or soonest-expiring vial, converts desired `mg` into U-100 units & `mL`, deducts drawn doses from supply (with backdated link-only prompt), filters active injection sites, and includes a one-tap **Manual entry** mode.
- **6-Phase Shot Cycle Ring**: Interactive circular phase wheel (*Launch → Rising → Peak Effect → Cruise → Waning → Prep*) with phase-specific *Now / Watch / Do* guidance and coaching cards.
- **Pharmacokinetic Curve Engine**: Superposition of all historical shots using published half-lives ($t_{1/2}$) and absorption peaks ($t_{\max}$), with `2 w / 1 m / 3 m / All` windows, `Current level | 7-day avg` split header, and dashed future decay curves.
- **Comprehensive Daily Check-Ins & Bento All-Logs**: Log weight, hunger, food noise, cravings, 19+ side effects with **Low / Medium / High** severities, mood, energy, feelings, bowel ease + Bristol Stool Chart, and sleep quality/duration—browsable via **Shots**, month-grouped **Weight** deltas, and colorful **Effects** bento grids.
- **10 Customizable Progress Analytics Charts**: Dosage-grouped weight curve (`mg` or `mL`), peer comparison bands, clinical trial curves (*SURMOUNT-5*, *STEP-1*, *Retatrutide Phase 2*), day-by-day weight change delta heatmap, side effects swimlane (`Low / Medium / High`), side effects vs. drug levels, satiety/mood/feelings zone plots, and logging activity heatmap—all reorderable and toggleable via **Edit progress tab**.
- **Clinical Reports & Printable PDF**: Auto-generated 7-day weekly progress reports plus a clean printable **Summary for a Doctor's Visit**.
- **Wisdom Knowledge Base (+ Optional AI)**: Offline searchable clinical trial Q&A library, with optional integration for local **Ollama**, **OpenAI**, or **Google Gemini**.
- **Supply Inventory & 19 Calculators**: Track `Open`, `Sealed`, and `Empty` vials/pens, BUD/expiry countdowns, projected run-out dates, and 19 built-in peptide reconstitution & clinical calculators.
- **Role-Based Multi-User & Authelia SSO**: First seeded account is **System Admin**; by default only admins can create/manage accounts (`ALLOW_PUBLIC_REGISTRATION=false`), with optional zero-click forward-auth SSO (`Remote-User`) for **Authelia**.
- **Apple Health Webhook**: Push Apple Health scale weigh-ins straight from an iPhone **iOS Shortcut** to `/api/webhook/apple-health`.
- **Customizable Branding & Themes**: Includes 3 switchable SVG logos (*Phase Orbit* default, *Drop & Pulse*, *Rings & Trend*), 5 named themes (*Solar Coral* default, *Voyager*, *Emerald Bio*, *Oceanic Cyan*, *Titanium Mono*), 24 accent swatches, Dark/Light/System modes, and confetti celebrations.

---

## Architecture & Data Storage

DoseCraft runs in **one lightweight container**—no separate PostgreSQL or MySQL container needed:

- **Database**: Embedded SQLite (`node:sqlite` built into Node 24) stored at `/app/data/dosecraft.db` in WAL mode.
- **Automatic JSON Backups**: Every mutation atomically writes `/app/data/latest-backup.json` and per-user `/app/data/backup-<username>.json`.
- **Multi-Arch**: Builds cleanly for both `linux/amd64` (`x86_64`) and `linux/arm64` (ARM servers / Apple Silicon).

---

## Quick Start

### 1. Local Development / Testing (macOS or Linux)

Requires **Node.js 22.5+** (Node 24 LTS recommended):

```bash
npm install
npm run build
PORT=3080 npm start
```

Open `http://localhost:3080` in your browser.
*(For hot-reloading dev mode: run `npm run dev` and open `http://localhost:5173`.)*

> **Default initial System Admin credentials**: Username `admin` / Password `dosecraft` (auto-signed-in on initial single-user setup; change your password or create additional accounts under **Settings → System Admin & User Management**).
> To preview all charts immediately with a 12-week multi-shot dataset, open **All logs → Load 12-week demo**.

### 2. Self-Hosted Docker Compose

Copy [docker-compose.example.yml](docker-compose.example.yml) (or use the repository `docker-compose.yml`), adjust any host volume path or environment variables, and start the container:

```bash
cp .env.example .env
cp docker-compose.example.yml docker-compose.yml
docker compose up -d --build
```

Sample `docker-compose.yml` for any generic Docker host:

```yaml
services:
  dosecraft:
    build: .
    container_name: dosecraft
    restart: unless-stopped
    ports:
      - "3000:3000"
    volumes:
      - /path/to/dosecraft/data:/app/data
    environment:
      - NODE_ENV=production
      - PORT=3000
      - DATA_DIR=/app/data
      - TZ=UTC
      - DEFAULT_ADMIN_PASSWORD=dosecraft
      - AUTO_LOGIN_DEFAULT_USER=true
      - ALLOW_PUBLIC_REGISTRATION=false
      - AUTH_TRUST_PROXY_HEADERS=false
      - AUTH_HEADER_USER=Remote-User
      - AUTH_HEADER_EMAIL=Remote-Email
      - AUTH_HEADER_NAME=Remote-Name
```

Access DoseCraft at `http://<docker-host-ip>:3000`. All database files and JSON snapshots persist inside `/app/data`. On iPhone Safari, tap **Share → Add to Home Screen** to install DoseCraft as a full-screen PWA.

---

## Authelia Forward-Auth SSO Setup

When placing DoseCraft behind **Authelia** (with Traefik, Nginx Proxy Manager, Caddy, or SWAG), ensure your reverse proxy protects DoseCraft and forwards standard identity headers, then set in `docker-compose.yml`:

```yaml
environment:
  - AUTH_TRUST_PROXY_HEADERS=true
  - AUTH_HEADER_USER=Remote-User
  - AUTH_HEADER_EMAIL=Remote-Email
  - AUTH_HEADER_NAME=Remote-Name
```

> **Security note**: Only enable `AUTH_TRUST_PROXY_HEADERS=true` when DoseCraft is unreachable directly from untrusted networks and all traffic passes through your Authelia-enforcing reverse proxy.

---

## Apple Health iOS Shortcut Webhook

1. Open **Settings → Connected Apps** inside DoseCraft to copy your personal `X-API-Token`.
2. In the iOS **Shortcuts** app, create an automation (e.g., daily or when opening Health):
   - **Find Health Samples**: Type = `Weight`, Sort = `Start Date (Latest First)`, Limit = `1`.
   - **Get Contents of URL**:
     - URL: `https://dosecraft.yourdomain.com/api/webhook/apple-health` (or `http://<docker-host-ip>:3000/api/webhook/apple-health`)
     - Method: `POST`
     - Headers: `X-API-Token: <your-token>`, `Content-Type: application/json`
     - Request Body (JSON): `{"weight": <Health Sample Value>, "unit": "lb"}`

---

## Contributing

Contributions are welcome! Whether you are fixing a bug, refining charts, expanding the clinical Wisdom library, or adding a new feature, pull requests and issues are appreciated.

### Development Workflow

Requires **Node.js 22.5+** (Node 24 LTS recommended for `node:sqlite`).

1. **Fork and clone** the repository, then install dependencies:
   ```bash
   git clone https://github.com/<your-username>/dosecraft.git
   cd dosecraft
   npm install
   ```
2. **Create a feature branch** from `main`:
   ```bash
   git checkout -b feat/your-improvement
   ```
3. **Run the development servers** (starts the Express backend with `tsx watch` and the Vite React frontend concurrently):
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser. Changes in `src/` and `server/` reload automatically.
   *(Tip: Use **All logs → Load 12-week demo** in the UI to populate sample data across every chart and tab while testing.)*
4. **Verify types and production build** before committing:
   ```bash
   npm run typecheck
   npm run build
   npm start
   ```
5. **Commit and push** your branch (ensure local `./data/`, `.env`, and any personal files remain untracked):
   ```bash
   git add .
   git commit -m "Describe your improvement"
   git push origin feat/your-improvement
   ```
6. **Open a Pull Request** against `main` describing what changed, why, and screenshots for UI updates.

*Note: All contributions are licensed under **GNU AGPLv3** alongside the rest of the project.*

---

## License

This project is licensed under the **GNU Affero General Public License v3.0 (AGPL-3.0-or-later)** — see [LICENSE](LICENSE) for full terms.
