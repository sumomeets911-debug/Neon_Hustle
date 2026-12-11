# NEON HUSTLE – Open World Crime Adventure

> *Small view. Big city. No limits.*

**NEON HUSTLE** is a browser-based 3D open-world crime adventure powered by **Three.js WebGL** and modular ES6 JavaScript (zero build tools required). Explore **Solara City** across 5 districts, switch between two specialists (**Ryan** and **Maya**), take on multi-stage heists and street races, evade 1–5 star police pursuits, and build your criminal Empire.

---

## Districts of Solara City
1. **Neon Bay** — Coastal beaches, turquoise ocean water, piers with moored speedboats, nightclubs (*Club Mirage*, *Pulse Nightclub*), and *Palms Luxury Hotel*.
2. **Crown Heights** — Stone villas, swimming pools, and tree-lined avenues.
3. **Downtown Solara** — Glass-curtain skyscrapers (*Nexus Tower*, *Apex Exchange*), *Solara Central Bank*, and *Neon Galleria Mall*.
4. **Iron Harbour** — Rusted corrugated factories, warehouses, shipping containers, and cargo docks.
5. **Dust Valley** — Cracked desert roads, mesas, cacti, and an abandoned outpost (*Rusted Saloon*, *Starlight Motel*, *Dust Garage*).

---

## Playable Characters
Press **`Tab`** anytime to switch:
- **Ryan (Wheelman & Escape Specialist)** — `+22%` vehicle top speed, `+25%` acceleration, `+15%` handling stability, faster nitro recharge.
- **Maya (Infiltrator & Heist Mastermind)** — `+30%` contract/heist cash payouts, `+8%` sprint speed, `-35%` wanted heat gain, faster heat decay.

---

## Controls
| Key / Input | Action |
| --- | --- |
| `W A S D` / Arrow Keys | Move on foot / Drive & steer vehicles |
| `Mouse` + `Left Click` | Aim reticle & fire sidearm on foot |
| `E` | Enter / exit nearest car, motorcycle, or coastal speedboat |
| `Space` | Jump on foot / Handbrake drift in vehicles |
| `Shift` | Sprint on foot / Nitro boost in vehicles |
| `F` | Start contract at pink beacon or purchase gold `$` Empire business |
| `Tab` | Switch between **Ryan** and **Maya** |
| `V` | Toggle camera mode (**Elevated Tactical** ↔ **Over-the-Shoulder / Chase**) |
| `P` | Open / close in-game **Smartphone** (Missions, Map & Quality, SolaraNet, Empire, Top Hustlers) |
| `M` | Open / close full Tactical Map (click to drop a GPS waypoint) |
| `Mouse Wheel` | Smooth camera zoom |

---

## Gameplay, Missions & Empire Progression
- **Starter Missions**: *Midnight Rush*, *Neon Nights*, *Storm Chaser*, and *The Million Dollar Job* (multi-stage bank heist + coastal speedboat *Ocean Escape*).
- **Locked Storyline Previews**: *Double Cross* (`350 REP`), *Blackout* (`650 REP`), and *King of Solara* (`1000 REP`) unlock as Reputation grows.
- **Empire & Businesses**: Start with `$500` and an *Old Solara Sedan*. Purchase city properties (*Neon Bay Club*, *Iron Harbour Garage*, *Dust Valley Depot*, *Apex Crypto Exchange*, *Crown Heights Estate*) to earn passive income every 12 seconds.
- **Unified Empire Score**:
  `Total Cash Earned + (Missions Completed × 1000) + (Reputation × 10) + (Highest Wanted Level Survived × 500)`
- **Dynamic Environment**: 12-minute Day → Evening → Night → Dawn cycle, dynamic weather (**Clear**, **Heavy Rain**, **Hurricane Gusts** affecting vehicle grip and lateral drift), damage blur + hit vignette, drift smoke, fading skid marks, collision sparks, and `<50% HP` hood smoke.

---

## Architecture (`public/`)
All client files live in `public/` and run directly over any static HTTP server via `<script type="module">` and a Three.js ESM import map:

```text
public/
├── index.html          # Entry point, Three.js import map, tactical HUD, map & smartphone modals
├── css/
│   └── style.css       # Standoff 2–inspired dark-slate tactical HUD & responsive styling
└── js/
    ├── config.js       # World bounds, 5 districts, Ryan/Maya specs, vehicles, businesses, weather presets
    ├── textures.js     # Procedural HTML5 Canvas PBR textures (color, roughness, bump, emissive signage)
    ├── world.js        # Solara City layout, road grid, coastlines, piers, buildings & collision solver
    ├── weather.js      # 12-minute day/night cycle, dynamic weather & hurricane wind vectors
    ├── entities.js     # Player, vehicles (cars, motorcycles, speedboats, police), traffic & pedestrians
    ├── missions.js     # Starter & reputation-gated storyline contracts + step/timer tracker
    ├── social.js       # Dynamic SolaraNet social feed & Top Hustlers leaderboard entries
    ├── renderer.js     # Three.js WebGL scene, PBR lighting/shadows, articulated human rigs, radar minimap
    ├── ui.js           # Tactical HUD, smartphone 5-tab interface, Mission Complete & Busted modals
    ├── audio.js        # Procedural Web Audio API SFX synthesizer
    └── main.js         # 60 FPS loop, controls, wanted/pursuit system & Empire passive income
```

---

## Local Storage & Current Data Persistence
- **Graphics Quality (`localStorage` key `nh_quality`)**: Persists the selected quality preset (`low`, `medium`, or `high`) set in the Smartphone (`P` → Map tab), controlling pixel ratio, shadow map resolution (`512` / `1024` / `2048`), street light count, and rain particle density.
- **Leaderboard & Empire State**: Currently runs client-side in-memory (`TOP_HUSTLERS` in `public/js/social.js` merged with your active session's cash and Empire Score). No cloud backend or Firebase project is connected yet.

---

## Run Locally
Serve the `public/` directory with any static HTTP server:

```bash
python3 -m http.server 8080 -d public
```

Then open `http://localhost:8080` in your browser.
