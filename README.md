# Sunbrick

**Sunbrick** is a small 3D settlement builder about geckos building a terracotta colony on a canyon shelf. The first scenario, *Ochre Shelf*, asks you to shade a nursery without cutting the kiln off from the sun, then connect a stacked room to the settlement gate.

## Run it

Node.js 20+.

```sh
npm ci
npm run dev
npm test
npm run build
```

The production build writes `dist/index.html`, a self-contained WebGL build you can open in a browser or serve on any static host. No external assets or service calls. Progress saves locally in browsers that allow storage.

## Play

- Choose a tool, then click a grid tile or a flat rooftop. Auto level picks the top of the clicked block; use the level selector to place on a specific level.
- Switch the forecast through Dawn, Noon, Afternoon and Dusk. Hover with a build tool to preview changes to direct sun before spending bricks.
- Run the day to check the solution and fire more bricks. You can keep building after you complete the scenario.
- **1 / 2 / 3:** room / stairs / shade sail. **V / X:** inspect / reclaim. **Q / E:** rotate. **H:** sun overlay. **Ctrl/Cmd+Z:** undo your last build edit before the next day.
- Drag to orbit, Shift-drag to pan, and scroll to zoom. Stairs climb in the direction of the arrow. Press **R** (or use the **Uphill** button) to turn the flight; **Shift+R** turns it back. A mint upper landing means the flight lines up with a deck or room entrance.
- On touch, tap to preview, then tap the same tile again or use **Place**. Use the camera buttons to rotate or zoom.

The simulation uses discrete sun directions, direct-light sampling, and a walkable-surface graph. The geckos show which areas are reachable; they don't simulate individual jobs, needs, or production queues yet.
