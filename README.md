# GeoPot

GeoPot is a mobile-first 3D hiking and geology atlas, live mountain weather dashboard, and field companion. It runs as a static Vite + React app and is ready to deploy from GitHub to Vercel.

## What it does

- Interactive 3D globe with country visit tracking
- Curated Slovenian peaks and geology cards
- OpenStreetMap peak, viewpoint, and hut lookup for other countries
- Open-Meteo summit weather using coordinates and elevation
- Field cheat sheet plus a local hiking log with JSON backup

No API keys are required.

## Local development

```bash
npm install
npm run dev
```

Open the local URL Vite prints. Location access needs HTTPS in production; localhost is allowed for development.

```bash
npm run build
npm run preview
```

## Push to GitHub

```bash
git init
git add .
git commit -m "Add GeoPot hiking and geology atlas"
gh repo create geopot --public --source=. --remote=origin --push
```

If the repository already exists:

```bash
git remote add origin https://github.com/<you>/geopot.git
git branch -M main
git push -u origin main
```

## Deploy to Vercel

1. Open [vercel.com/new](https://vercel.com/new) and import the GitHub repository.
2. Framework Preset: **Vite**.
3. Build Command: `npm run build`.
4. Output Directory: `dist`.
5. Deploy.

Vercel detects Vite automatically. `vercel.json` only adds the SPA rewrite to `index.html`.

You can also deploy from the project root:

```bash
npx vercel
npx vercel --prod
```

## Data sources

- Weather: [Open-Meteo](https://open-meteo.com/)
- Places outside Slovenia: [OpenStreetMap Overpass API](https://wiki.openstreetmap.org/wiki/Overpass_API), with [Wikidata](https://www.wikidata.org/) mountains if Overpass is busy
- Country outlines: Natural Earth via the globe.gl example dataset
- Slovenia trails: [stanje-poti.pzs.si](https://stanje-poti.pzs.si/)
- Slovenia mountain weather: [ARSO](https://meteo.arso.gov.si/met/sl/weather/bulletin/mountain/)

The hiking safety line is a simple local readout, not an official bulletin.
