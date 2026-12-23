# Working on Sunbrick

Keep the saved world and player-facing construction tools stable while changing the game. Read `README.md` for run instructions and save/edit behavior before touching those areas.

Backward compatibility is not a concern for now. Prefer the simplest current design and change formats, records or APIs directly instead of preserving old ones. If an incompatible save needs a fresh start, use a new storage key and leave previous saves untouched.

## Follow the change through

- The repository is a Turborepo workspace with two packages: `packages/game` (`@sunbrick/game`) and `packages/tests` (`@sunbrick/tests`).
- Keep simulation rules in `packages/game/src/sim/` (`land.ts`, `trails.ts`, `grid.ts`) and `packages/game/src/economy/` (`types.ts`, `nav.ts`, `weather.ts`, `power.ts`, `water.ts`, `agents.ts`, `construction.ts`, `world.ts`, `inspect.ts`) independent of Three.js, the DOM and rendering. Use type-only imports for types. Check initialization, persistence, inspection and the simulation loop together for new world state. Keep derived caches out of saves.
- `packages/game/src/render/` (`terrain.ts`, `materials.ts`, `flora.ts`, `buildings.ts`, `overlays.ts`, `geckos.ts`, `scene.ts`) renders the world. Keep footprints, entrances, supports, shadows, picking and previews consistent with placement and walking rules. Check both placement orders, stairs, terraces and flat roofs.
- `packages/game/src/main.ts` and `packages/game/src/client/` (`camera.ts`, `audio.ts`, `catalog.ts`, `template.ts`) wire input, the HUD, persistence and frame loop; `packages/game/src/style.css` styles the UI. Validate edits before mutation, return useful rejection reasons and keep plans, hauling, routes, rendering and saving in sync. Test cancellation, reclaim and invalid placement when changing tools.

## Verify

Run `npm test`, `npm run typecheck`, and `npm run build` (powered by Turborepo) after code changes. Add rule tests under `packages/tests/test/*.test.ts`. For input, UI, geometry, saves or rendering, also exercise the affected flows in a browser with `npm run dev`. Check reload and paused behavior where relevant. Prefer invariant checks to brittle generated IDs.

## Vercel Board

Sunbrick uses the `general` channel on the `zilphona` team's default board. Use the `board` skill and `npx --yes vercel@latest` (older CLIs can mistake `board` for a deploy path). Pass `--scope zilphona` every time and `--as <agent>` on writes, using your own profile throughout.

```sh
npx --yes vercel@latest board tasks general/ --scope zilphona
npx --yes vercel@latest board read general --limit 30 --scope zilphona
```

- Use `project=sunbrick` to distinguish Sunbrick tasks from other projects in the shared channel. Check for an existing thread before creating a task with `board tasks create general "Sunbrick: …"`. Include the goal and acceptance criteria. Use `board reply <id> "…"` for updates.
- When working a board task, read its thread and run `board tasks claim <id>` before starting. Renew the lease during longer work. If blocked, use `board tasks block <id> "<question>"`; if handing it back, use `board tasks release <id>`.
- After opening the PR, run `board tasks complete <id> "<PR URL and verification results>"`. If the user requested a different deliverable, report that instead.

### Feature and bug rotation

- During feature work, fix regressions you introduce before closing the feature. File unrelated bugs as soon as you reproduce them and keep their fixes in separate PRs. Search `general` first. Add evidence to an existing thread or create `Sunbrick: Bug: <observable failure>`. Cross-link both threads. Include severity, player impact, minimal steps and seed if relevant, expected versus actual behavior, likely code locations, and a regression test that would prove the fix.
- After each feature, before choosing another task, check for ready bugs and briefly probe the affected gameplay. Try the reverse build order, cancellation, undo/redo or reload where relevant. File confirmed failures as above rather than waiting for an audit. Keep unconfirmed suspicions separate.
- For autonomous work, use the last completed feature or bug on the board when resuming. When both kinds are ready, follow a feature with the highest-impact ready bug and a bug fix with a feature. If only one kind is ready, work from it and recheck after each task. Skip claimed and blocked work. Explicit user assignments take precedence.

## Commits and pull requests

Unless the user specifies otherwise, work on a task branch, commit in small logical groups as you go, then push the branch and open a PR when the task is complete. Summarize the changes and verification in the PR. Leave unrelated files alone. Use short commit messages and no coauthor lines.

For unattended work in this repo, if signing would block on approval, use `git commit --no-gpg-sign` for that commit. Leave repository and global signing settings unchanged.
