import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
 newEstablishedWorld as newWorld, addSite, tick, day, stored, waterStored, waterCapacity,
 weatherSchedule, activeWeather, isColonyLost, HOUR, type World,
} from '@sunbrick/game/economy';
import { key, type Facing, type Kind, type Pos } from '@sunbrick/game/sim';

type BuildOrder = { atDay: number; kind: Kind; pos: Pos; facing: Facing; note: string };
type CycleSummary = { cycle: number; kind: string; severity: number; minWater: number; minFood: number; minWarmth: number; survivors: number };
type CycleMetrics = {
 buildSequence: string[];
 gracePeriodSurvivors: number;
 finalPopulation: number;
 deaths: World['deaths'];
 lows: { food: number; water: number; minWarmth: number; minThirst: number; minHunger: number };
 cycles: CycleSummary[];
};

function simulateFiveCycles(plan: BuildOrder[], waterReserve = 0): CycleMetrics {
 const w = newWorld();
 w.waterReserve = waterReserve;
 const sched = weatherSchedule(5);
 const graceEndDay = sched[0].startDay + sched[0].duration; // Day 6 (after Cycle 1)
 const cycleFiveEndDay = sched[4].startDay + sched[4].duration; // Day 30 (after Cycle 5)
 const pending = [...plan];
 const buildSequence: string[] = [];
 if (waterReserve > 0) buildSequence.push(`Day 1: Set drinking water reserve to ${waterReserve}`);

 let gracePeriodSurvivors = w.agents.length;
 let recordedGrace = false;
 const lows = {
  food: Infinity,
  water: Infinity,
  minWarmth: 100,
  minThirst: 100,
  minHunger: 100,
 };
 const cycles: CycleSummary[] = sched.map(ev => ({
  cycle: ev.cycle,
  kind: ev.kind,
  severity: ev.severity,
  minWater: Infinity,
  minFood: Infinity,
  minWarmth: 100,
  survivors: w.agents.length,
 }));

 const maxTicks = (cycleFiveEndDay + 1) * 24 * HOUR * 8;
 for (let i = 0; i < maxTicks && day(w) < cycleFiveEndDay && !isColonyLost(w); i++) {
  const today = day(w);
  for (let p = pending.length - 1; p >= 0; p--) {
   if (today >= pending[p].atDay) {
    const order = pending.splice(p, 1)[0];
    const err = addSite(w, order.pos, order.kind, order.facing);
    assert.equal(err, '', `planned ${order.kind} at ${key(order.pos)} should be valid`);
    buildSequence.push(`Day ${today}: Queue ${order.kind} at (${order.pos.x},${order.pos.y},${order.pos.z}) — ${order.note}`);
   }
  }
  tick(w, .125);
  if (i % 16 === 0 && today >= sched[0].startDay) {
   const curFood = stored(w, 'food'), curWater = waterStored(w, true);
   lows.food = Math.min(lows.food, curFood);
   lows.water = Math.min(lows.water, curWater);
   let minW = 100;
   for (const a of w.agents) {
    minW = Math.min(minW, Math.round(a.needs.warmth));
    lows.minWarmth = Math.min(lows.minWarmth, Math.round(a.needs.warmth));
    lows.minThirst = Math.min(lows.minThirst, Math.round(a.needs.thirst));
    lows.minHunger = Math.min(lows.minHunger, Math.round(a.needs.hunger));
   }
   const ev = activeWeather(w);
   if (ev && ev.cycle >= 1 && ev.cycle <= 5) {
    const cs = cycles[ev.cycle - 1];
    cs.minWater = Math.min(cs.minWater, curWater);
    cs.minFood = Math.min(cs.minFood, curFood);
    cs.minWarmth = Math.min(cs.minWarmth, minW);
    cs.survivors = w.agents.length;
   }
  }
  if (!recordedGrace && day(w) >= graceEndDay) {
   recordedGrace = true;
   gracePeriodSurvivors = w.agents.length;
  }
 }
 if (isColonyLost(w)) {
  for (const cs of cycles) {
   if (cs.minWater === Infinity) cs.minWater = waterStored(w, true);
   if (cs.minFood === Infinity) cs.minFood = stored(w, 'food');
   if (cs.survivors > w.agents.length && cs.cycle === 5) cs.survivors = 0;
  }
 }

 // Verify all prepared builds actually completed.
 if (plan.length) {
  for (const order of plan) {
   const built = w.blocks.find(b => key(b) === key(order.pos));
   assert.ok(built && !built.site, `expected ${order.kind} at ${key(order.pos)} to complete`);
  }
 }

 return {
  buildSequence,
  gracePeriodSurvivors,
  finalPopulation: w.agents.length,
  deaths: w.deaths,
  lows,
  cycles,
 };
}

test('preparation matters across five weather cycles: unattended loses population while prepared survives', () => {
 const unattended = simulateFiveCycles([], 0);
 const prepared = simulateFiveCycles([
  { atDay: 1, kind: 'heat', pos: { x: 4, y: 0, z: 5 }, facing: 2, note: 'buffer starting home overnight heat' },
  { atDay: 1, kind: 'cistern', pos: { x: 12, y: 0, z: 6 }, facing: 2, note: 'double drinking & irrigation storage' },
  { atDay: 5, kind: 'farm', pos: { x: 11, y: 0, z: 5 }, facing: 2, note: 'expand irrigated food production' },
 ], 12);

 // Both survive the opening grace period (through Cycle 1 mild cold snap).
 assert.equal(unattended.gracePeriodSurvivors, 6, 'unattended colony survives opening grace period');
 assert.equal(prepared.gracePeriodSurvivors, 6, 'prepared colony survives opening grace period');

 // By Cycle 5, the unattended colony loses population while the prepared colony survives intact.
 assert.ok(unattended.deaths.length > 0, 'unattended colony should lose population by cycle five');
 assert.ok(unattended.finalPopulation < 6, 'unattended colony population drops below starting size');
 assert.equal(prepared.deaths.length, 0, 'prepared colony with reserves, sun wall, and irrigation suffers zero deaths');
 assert.ok(prepared.finalPopulation >= 6, 'prepared colony retains at least its starting population');
 assert.ok(prepared.buildSequence.length >= 4, 'build sequence recorded');
 assert.ok(prepared.lows.water > unattended.lows.water, 'prepared colony maintains higher water low across droughts');
 assert.ok(prepared.lows.minWarmth > unattended.lows.minWarmth, 'prepared colony maintains higher warmth low across cold snaps');
 // Cycle 4 (3-day moderate drought) clearly demonstrates water reserve preparation.
 assert.ok(prepared.cycles[3].minWater > unattended.cycles[3].minWater, 'prepared colony holds more water through Cycle 4 drought');
});
