<p align="center">
  <img src="public/aeris-logo.svg" alt="Aeris" width="112" height="112">
</p>

<h1 align="center">Aeris</h1>

<p align="center"><b>Check the sky before you launch.</b><br>Official drone airspace and a 36-hour forecast for any spot on Earth.</p>

<p align="center">
  <a href="https://b1progame.github.io/drone-zone-map/"><img alt="Open the live site" src="https://img.shields.io/badge/open-live%20site-0a84ff?style=for-the-badge&labelColor=0b0c0f"></a>
  <a href="https://github.com/B1progame/drone-zone-map/actions/workflows/deploy.yml"><img alt="Deploy" src="https://img.shields.io/github/actions/workflow/status/B1progame/drone-zone-map/deploy.yml?style=for-the-badge&label=deploy&labelColor=0b0c0f"></a>
  <a href="LICENSE"><img alt="Licence" src="https://img.shields.io/badge/licence-free%20use-6cb4ff?style=for-the-badge&labelColor=0b0c0f"></a>
</p>

<p align="center"><img src="public/screenshots/home.jpg" alt="The Aeris homepage" width="860"></p>

> Planning and situational awareness only. Aeris is not an aviation authority and never grants permission to fly. Check the responsible official source before every flight.

## What it does

Pick a place, get two answers.

- **Airspace.** National drone zones drawn on a globe and checked against your exact point. Each result names the authority, the legal reference and links to the official source.
- **Weather.** Wind, gusts, rain and visibility for the next 36 hours, scored hour by hour, with the best daylight windows first.

Then plan a route with a range ring, save places and routes on your device, or download a map area with its zones so it still works when the signal drops.

<table>
  <tr>
    <td width="50%"><img src="public/screenshots/map.jpg" alt="Airspace check at Munich airport"><br><sub>A point inside the Munich control zone, with the official source.</sub></td>
    <td width="50%"><img src="public/screenshots/weather.jpg" alt="36-hour forecast"><br><sub>The 36-hour forecast and the best flying windows.</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="public/screenshots/offline-package.jpg" alt="Offline map download"><br><sub>Offline areas with their zones.</sub></td>
    <td width="50%" align="center"><img src="public/screenshots/mobile.jpg" alt="Aeris on a phone" width="220"><br><sub>Built for the phone first.</sub></td>
  </tr>
</table>

## Coverage, stated plainly

| | Countries and regions |
| --- | --- |
| Live zones drawn on the map | **21** |
| Official authority page linked | **203** |
| No source found yet | **25** |

A blank map never means you may fly. Where Aeris has no geometry it sends you to the authority instead of guessing. Country detection uses real borders, not bounding boxes.

## Highlights

- Globe and flat map with satellite, street and terrain views, tuned for phones and desktops.
- Search that understands places, coordinates and airport codes, and remembers your last few spots.
- Weather score that penalises low visibility, strong gusts and rain, and shows daylight hours only in best windows.
- Route planner with a range ring, saved routes and one-tap check of every waypoint.
- Offline packages, GeoJSON export and clean map image capture.
- 30 languages (five of them partly translated). No account, no tracking cookies, nothing sent anywhere except the public data services listed below.
- An animated startup, a few transitions, and one tiny drone that flies around. Tap it. Try the Konami code.

## Run it

```powershell
git clone https://github.com/B1progame/drone-zone-map.git
cd drone-zone-map
npm ci
npm run dev
```

```powershell
npm run build
npm test
```

No API key is needed. The site deploys from `main` to GitHub Pages with the included workflow.

## Brand and motion

The logo is a chevron A with a drone in orbit. The 3 second logo film is built twice, once in HyperFrames and once in Remotion, under [`brand/`](brand/).

## Data and credit

Aeris does not own the aviation data it shows. Each provider keeps its own terms, licence, rate limits and attribution. The site lists every source on its homepage under Data sources and credits.

- Forecasts and place search: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0)
- Radar: [RainViewer](https://www.rainviewer.com/)
- Satellite imagery: Esri, Maxar, Earthstar Geographics
- Street map: [OpenFreeMap](https://openfreemap.org/), OpenMapTiles and [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
- Terrain: [Mapterhorn](https://mapterhorn.com/)
- Borders: [Natural Earth](https://www.naturalearthdata.com/) (public domain)
- Map engine: [MapLibre GL JS](https://maplibre.org/)
- Airspace: DIPUL and DFS, ENAIRE, FAA, Transport Canada, ANAC Portugal and the national authorities linked per country

More in [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) and [`reports/SOURCE_LICENSES.md`](reports/SOURCE_LICENSES.md).

## Documentation

Setup, coverage and licence notes live in [`wiki/`](wiki/).

## Licence

Free use for personal, educational, research and internal organisational purposes. Redistribution, resale, sublicensing and repackaging are not permitted. This is a source-available custom licence, not an OSI open-source licence, and third-party data keeps its own terms. See [`LICENSE`](LICENSE).

## Contact

Made by [B1progame](https://github.com/B1progame). Ideas and bugs go to [Issues](https://github.com/B1progame/drone-zone-map/issues).
