# Sunbrick

An open-ended 3D settlement builder about geckos building a terracotta town on a canyon shelf. There is one settlement, running continuously with pause and fast-forward. It has no victory checklist or free daily brick grants.

## Run

```sh
npm ci
npm run dev
npm test
npm run typecheck
npm run build
```

This repository is a Turborepo workspace with two packages:

- `packages/game` (`@sunbrick/game`) — the Sunbrick game app, organized into `src/sim/` (terrain, trails, grid rules), `src/economy/` (simulation modules), `src/render/` (Three.js scene, procedural buildings, flora, geckos, terrain), and `src/client/` (camera, audio, HUD catalog & shell).
- `packages/tests` (`@sunbrick/tests`) — the simulation, terrain, trail, economy, survival, and camera test suite.

Requires Node 20+. The WebGL build at `packages/game/dist/index.html` is self-contained and runs locally or on a static host. The redesigned simulation starts a fresh save; previous builds' saves remain untouched.

## Economy

- Workers gather clay from the clay bank and fuel from the brushwood grove. They bring clay to drying racks, mold batches, and move dried batches to kilns. Direct sun dries faster; shade and night are slower, not hard blocks.
- A gecko loads four dried bricks and one brushwood into a kiln. Firing takes time and works at night. Fired bricks are hauled to storage or directly to construction plans. No stock is created by the clock.
- Food plots feed the stored pantry. Geckos consume food at dawn. Reachable housing, food and warmth support population growth. Cold spells reduce stored heat; sun walls beside homes help those homes stay warmer through the night.
- Nurseries cost 4 clay and 2 brushwood from day one. With spare beds and a healthy, supplied colony, hatching progresses 25% per dawn. Each reachable, afternoon-shaded nursery adds 35 percentage points (17.5 in cold snaps or heatwaves). Having one doubles maturation speed. Hatchery Craft upgrades all shaded nurseries to add 55 points each, even in extreme temperatures.
- Building creates a plan, not an instant structure. Plans wait for deliveries, then a builder. Inspect a plan to prioritize it. Reclaim returns delivered bricks from plans and some bricks from completed buildings. The original storehouse and gathering sites remain as anchors.

## Paths

Select **Path** (**P**) and click or drag to mark a connected strip of ground or a completed flat roof. Paths are free and take effect immediately. Use the **Erase** brush to remove paths without touching the buildings. Use stairs to join levels; paths do not bypass missing supports or change the stair direction. Geckos use the fastest walkable route, so a longer paved route can beat a shorter dirt shortcut. Ground is still walkable without paths.

## Workshop HUD

The canyon terrace has five buildable sandstone levels, from the lower benches at −2 to the eastern crest at +2. The original settlement is on level 0, with stairs descending to a stream intake on the lower southern bank. Buildings and paths sit on actual terrain heights; cliff faces cast shade and stop walking routes. Place a stair on the lower side with its arrow pointing to the next ledge. Geckos can build a descending stair from its upper landing. Use **Routes**, **Homes**, **Works**, or **Supply** in the build dock to open that category, or use a build shortcut directly. **Inspect** opens a card at the selected building, path, or plan. The top-right buttons open the **Colony ledger** and **Camera & controls**; the sun button opens the forecast without changing the simulation. Resource counts are always visible at the top.

## Controls

- Select a tool and click or tap an empty ground tile or flat rooftop. The preview shows the intended piece. Under **Surface**, ground and rooftops are picked automatically; the level filter targets a specific absolute elevation (including negative levels).
- **1–9 / 0:** build tools. **V / X:** inspect or reclaim. **R / Shift+R:** turn the placement preview before placing. Queued plans and finished buildings do not rotate. **Space:** pause/resume; speed controls also offer 2× and 4×.
- Hold **WASD** or the **arrow keys** to pan relative to the current view, even while paused. Hold **Shift** to move faster. Drag to orbit, Shift-drag or middle-drag to pan, and scroll to zoom. **Q / E:** orbit; **H:** toggle the sun map. The Sun Map preview never changes the simulation clock.
