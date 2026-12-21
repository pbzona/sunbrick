# Sunbrick

**Sunbrick** is a small 3D settlement builder about geckos building a terracotta colony on a canyon shelf. **Colony** is the default open-ended mode: each reachable room provides six beds, each reachable nursery shaded at 16:00 can bring up to two new settlers per day, and each staffed, sunlit kiln fires two bricks at noon and at 16:00. Two settlers staff a kiln automatically, and four base bricks arrive each day. There are no win or loss conditions. **Free Build** gives you unlimited bricks and no victory conditions. **Terrace Challenge** is an optional puzzle with its own settlement and save: shade a nursery without blocking the kiln, then connect a stacked room to the gate. Each challenge day delivers two bricks even if the kiln cannot fire.

## Run it

Node.js 20+.

```sh
npm ci
npm run dev
npm test
npm run build
```

The production build writes `dist/index.html`, a self-contained WebGL build you can open in a browser or serve on any static host. No external assets or service calls. Each mode keeps a separate settlement and saves locally when storage is available. Old saves appear under Terrace Challenge.

## Play

- Choose a tool, then click or tap a marked tile. Surface mode targets empty ground or stacks on a flat roof. Ground only stays at elevation zero when targeting. Higher level filters hide buildings above that level.
- **1–5:** room, stairs, shade sail, kiln, nursery. **V / X:** inspect / reclaim. **R / Shift+R:** turn the piece. To rotate an existing building, inspect it and use the same control. Only stair direction affects where the geckos can walk.
- Switch the forecast through Dawn, Noon, Afternoon and Dusk. Hover with a build tool to see changes to the forecast. Run or watch a day to see actual production.
- Drag to orbit, Shift-drag to pan, and scroll to zoom. **Q / E:** orbit; **H:** sun overlay; **Ctrl/Cmd+Z:** undo an edit.

The simulation uses discrete sun directions, direct-light sampling, and a walkable-surface graph. Geckos show which areas are reachable; individual jobs, needs, and production queues are not implemented.
