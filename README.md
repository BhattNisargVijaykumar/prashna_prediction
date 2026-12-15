# Prashna Kundali AI

Lagna-based Vedic Prashna Kundali prediction chatbot for **Stock Market** and **Marriage** Muhurt evaluation.

## Features

- **Mandatory Prashna Inputs**: Location (GPS or manual search / custom Lat-Lon-Timezone), Date, Time, Topic (`Stock Market` / `Marriage`), and Question description.
- **Sidereal Astronomical Engine**: True Chitrapaksha (Lahiri) Ayanamsha, Ascendant (Lagna), and 9 Grahas via `astronomy-engine`.
- **4-Prediction Per-Lagna Limit**: Allows up to 4 predictions per continuous Lagna and displays the exact time when the next Lagna starts and resets the quota back to `4/4`.
- **North & South Indian Kundali Charts**: Interactive SVG Rashi charts and full Graha Sthiti planetary table.

## Local Development

```bash
npm install
npm run dev
```

## Build & Test

```bash
npm test
npm run build
```

## Deploy on Vercel

1. Import this repository in Vercel.
2. Framework Preset: **Vite** (`vercel.json` is included with SPA routing).
3. Build Command: `npm run build`, Output Directory: `dist`.
