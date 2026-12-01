# SolarMind AI

Smart energy manager for a solar prototype (SDG 7: Affordable and Clean Energy).
Two ESP32 boards: #1 (panel, MPPT) and #2 (this project: transfer, load shedding, presence control, AI).

## Folder layout

```
solarmind/
├── dashboard/        the website (static, no build step, works offline)  <- deploy this folder
│   ├── index.html
│   ├── css/styles.css
│   ├── js/           config.js, icons.js, engine.js (decision rules), source-fake.js, render.js, fx.js, main.js
│   ├── sw.js         service worker (offline after the first visit)
│   ├── manifest.webmanifest, icon.svg
│   └── vercel.json
├── docs/             data_contract.md (the JSON every part must follow), components.md (parts + wiring)
├── ai_service/       Python AI script (step 3, coming)
└── firmware/         ESP32 #2 code (coming)
```

## Run it on your laptop

Easiest: double-click `dashboard/index.html`. Nothing is downloaded, so it works with no internet.

Or serve it like a real site (this also enables the offline service worker):

```bash
cd dashboard
python -m http.server 8000
# open http://localhost:8000
```

## Put it on GitHub

```bash
cd solarmind
git init
git add .
git commit -m "SolarMind AI dashboard: glass UI, scroll animations, offline"
git branch -M main
git remote add origin https://github.com/<your-username>/solarmind.git
git push -u origin main
```

Create the empty repository on github.com first (no README, no .gitignore), then copy its URL into the `git remote add` line.

## Publish on Vercel (free, public link)

1. Go to vercel.com, sign in with GitHub, click **Add New... > Project**, and import the `solarmind` repo.
2. Set **Root Directory** to `dashboard`.
3. Set **Framework Preset** to `Other`. Leave Build Command and Output Directory empty.
4. Click **Deploy**. You get a public `https://<name>.vercel.app` link.
5. From now on, every `git push` to `main` redeploys automatically.

## How offline works

- Opened from a file: the page loads no external fonts, libraries or images, so it just works.
- Opened from Vercel or a local server: `sw.js` caches the app on the first visit and serves it from cache afterwards (it refreshes the cache in the background, so new deploys appear on the next reload).
- Live MQTT data needs your laptop and the ESP32 on the same network; the simulated data always works.

## How the dashboard is organised

| File | Job |
|---|---|
| `js/config.js` | Every threshold and appliance rating in one place |
| `js/source-fake.js` | Pretends to be the ESP32 and returns one message in the data-contract format |
| `js/render.js` | Draws one message on the page (never cares where it came from) |
| `js/fx.js` | Scroll animations: sun crossing the sky, reveal effects, parallax panel, progress bar |
| `js/main.js` | Every 2 s: get a message, draw it |

Later we add `js/source-mqtt.js`, which returns the same message shape from the real ESP32, and `render.js` stays unchanged.

## Roadmap

- [x] Data contract
- [x] Dashboard: glass UI, scroll animations, offline, ready for Vercel
- [ ] Step 3: scenario buttons and the real decision engine (transfer, shedding, presence, safety)
- [ ] Step 4: controls (mode switch, load toggles, presence settings)
- [ ] Step 5: MQTT over WebSockets
- [ ] Python AI service (solar and load forecasts, fault detection, time to empty)
- [ ] ESP32 #2 firmware

## Safety note

Low voltage only (Li-ion 3.0 to 4.2 V, 5 V bus). Fuse every battery, put a flyback diode across the fan, and share a common ground. Never commit Wi-Fi passwords or broker credentials (`.gitignore` already skips `.env` and `secrets.h`).
