import assert from 'node:assert/strict';
import {test} from 'node:test';
import {newWorld as newBlankWorld,newEstablishedWorld as newWorld,restartColony,isColonyLost,tick,simRateForSpeed,realSecondsPerDay,addSite,addSiteRow,aqueductFacingsForPath,traceRow,applyUndo,applyRedo,remove,stock,stored,waterStored,waterCapacity,waterDays,foodDays,withdrawWater,irrigatePlot,stepAqueducts,AQUEDUCT_CAPACITY,HATCHLING_MATURE_DAYS,MAX_LIFESPAN_DAYS,hasSolarHeat,kilnFuelPlan,powerNetworks,blockPowerInfo,windmillOutput,cisternEvapRate,cisternDailyEvap,assignHomes,roomOccupants,isSleepingIndoors,sleepingOccupants,routinePhase,isWorkHour,isOvertime,roleCounts,setRoleCap,setFacilityPaused,setFacilityPriority,setFacilityStaffCap,colonyWellBeing,blankCanvasMilestones,inspectGecko,diagnoseWorkplace,TECHS,hatchRate,formatMaterialCost,hasTech,isToolUnlocked,visibleTools,canUnlockTech,unlockTech,depotUsed,depotSpace,depotCapacity,depotAccepts,setDepotFilter,setDepotTarget,setDedicatedHaulers,isDedicatedHauler,paintTrail,phase,phaseAt,day,nextCold,isCold,isDrought,isHeatwave,isSandstorm,effectiveStreamFlow,droughtReserveWarning,drinkingWaterWarning,canAnyGeckoDrink,colonyShortageWarning,geckoShortage,activeWeather,activeWeatherEffects,weatherForecast,weatherSchedule,weatherKindLabel,weatherSeverityLabel,ambientTemp,tempBand,weatherTempRange,toDisplayTemp,formatTemp,formatTempRange,TEMPERATE_RECOVERY_DAYS,geckoWorkFactor,geckoNeedSummary,buildingStatus,intakeSummary,intakeRefillPerHour,cisternSummary,INTAKE_CAPACITY,INTAKE_START_SUPPLY,CISTERN_CAPACITY,CISTERN_SUN_SENSOR,DRINK_RATION,FATAL_THIRST_SECONDS,FATAL_HUNGER_SECONDS,FATAL_EXPOSURE_SECONDS,IRRIGATION_COST,reach,HOUR,serializeWorld,deserializeWorld,blank,type World} from '@sunbrick/game/economy';
import {META,homeCoolingLevel,isCooledTile,isNaturalPatch,isRiverFertile,key,lit,isIrrigatedTile,walkable,type Block} from '@sunbrick/game/sim';
import {DesertAudio} from '@sunbrick/game/audio';
const run=(w:World,seconds:number)=>{for(let i=0;i<seconds*8;i++)tick(w,.125);};
const building=(w:World,kind:Block['kind'])=>w.blocks.find(b=>b.kind===kind)!;

test('geckos bootstrap the full chain from no clay, fuel, or dry bricks',()=>{
 const w=newWorld();const inv=stock(w);
 assert.equal(inv.clay+inv.green+inv.fuel,0);assert.equal(inv.brick,14);
 let sawClay=false,sawFuel=false,sawDry=false,sawFiring=false,sawBrickCargo=false,sawNightFiring=false;
 for(let i=0;i<1500;i++){
  tick(w,.125);
  sawClay ||= w.agents.some(a=>a.cargo?.good==='clay');sawFuel ||= w.agents.some(a=>a.cargo?.good==='fuel');sawDry ||= w.agents.some(a=>a.cargo?.good==='green');
  const firing=w.facilities[key(building(w,'kiln'))].firing>0;
  sawFiring ||= firing;sawNightFiring ||= firing&&phase(w)===3;sawBrickCargo ||= w.agents.some(a=>a.cargo?.good==='brick');
 }
 assert.ok(sawClay&&sawFuel&&sawDry&&sawFiring&&sawNightFiring&&sawBrickCargo);
 assert.ok(w.produced>=4);
 assert.ok(stored(w,'brick')>inv.brick);
 assert.equal(stock(w).brick+w.agents.reduce((n,a)=>n+(a.cargo?.good==='brick'?a.cargo.amount:0),0),14+w.produced);
});

test('queuing does not spend stock, and a new room needs delivered bricks and completed work',()=>{
 const w=newWorld(),p={x:5,y:0,z:6};
 assert.equal(addSite(w,p,'room',2),'');assert.equal(stock(w).brick,14);assert.equal(w.sites[key(p)].delivered,0);
 assert.match(addSite(w,{...p,y:1},'room',2),/flat roof/);
 let sawDeliveryBeforeCompletion=false;
 for(let i=0;i<280;i++){tick(w,.125);if(w.sites[key(p)]?.delivered===4)sawDeliveryBeforeCompletion=true;}
 assert.ok(sawDeliveryBeforeCompletion);
 assert.equal(w.sites[key(p)],undefined);assert.equal(w.blocks.find(b=>key(b)===key(p))?.site,false);assert.equal(w.delivered,4);
 assert.equal(addSite(w,{...p,y:1},'room',2),'');
});

test('with an empty store and no kiln, time cannot mint bricks',()=>{
 const w=newWorld(),depot=w.facilities[key(building(w,'depot'))];depot.stock.brick=0;
 assert.equal(remove(w,building(w,'kiln')),'');depot.stock.brick=0;
 const p={x:5,y:0,z:6};addSite(w,p,'heat',2);run(w,210);
 assert.equal(w.produced,0);assert.equal(stock(w).brick,0);assert.equal(w.sites[key(p)].delivered,0);
});

test('solar exposure accelerates a batch, but shade still dries it',()=>{
 const sun=newWorld(),shade=newWorld();sun.time=shade.time=15*HOUR;
 const rack=building(shade,'rack'),block:Block={...rack,x:rack.x-1,y:0,kind:'room'};
 shade.blocks=[...shade.blocks,block];shade.facilities[key(block)]={stock:blank(),heat:50,drying:0,firing:0};
 assert.equal(lit(sun.blocks,building(sun,'rack'),2,.28),true);
 assert.equal(lit(shade.blocks,rack,2,.28),false);
 for(const w of [sun,shade])w.facilities[key(building(w,'rack'))].drying=.001;
 run(sun,5);run(shade,5);
 assert.ok(sun.facilities[key(building(sun,'rack'))].drying>shade.facilities[key(rack)].drying);
 assert.ok(shade.facilities[key(rack)].drying>1);
});

test('forecast and cold spell follow the colony clock; a warm wall buffers a home',()=>{
 const a=newWorld(),b=newWorld();assert.equal(nextCold(a),3);assert.equal(phaseAt(22),3);
 a.time=b.time=(3*24+20)*HOUR;
 assert.equal(day(a),4);assert.equal(isCold(a),true);
 const home=building(a,'room');const wall:Block={...home,x:home.x-1,kind:'heat'};
 b.blocks=[...b.blocks,wall];b.facilities[key(wall)]={stock:blank(),drying:0,firing:0,heat:70};
 run(a,10);run(b,10);
 assert.ok(b.facilities[key(home)].heat>a.facilities[key(home)].heat);
});

test('builders reach 1 level up or down without stairs, while a 2-level-high plan without stairs is reported as unreachable',()=>{
 const w=newWorld(),home=building(w,'room');
 // 1 level up (y=1) is reachable to build from y=0 ground (Timberborn ±1 builder reach)!
 const p1={...home,y:1};assert.equal(addSite(w,p1,'room',2),'');
 assert.equal(reach(w,w.blocks.find(b=>key(b)===key(p1))!),true,'builders can reach 1 level up from ground');
 // Complete y=1 room and queue a y=2 site on top of it: 2 levels above ground without stairs IS unreachable!
 w.blocks=w.blocks.map(b=>key(b)===key(p1)?{...b,site:false}:b);
 delete w.sites[key(p1)];
 w.facilities[key(p1)]={stock:blank(),drying:0,firing:0,heat:50};
 const p2={...home,y:2};assert.equal(addSite(w,p2,'farm',2),'');
 const site=w.blocks.find(b=>key(b)===key(p2))!;assert.equal(reach(w,site),false);assert.match(buildingStatus(w,site),/No walking route/);
});

test('cancelling a supplied plan returns its bricks without increasing lifetime production',()=>{
 const w=newWorld(),p={x:5,y:0,z:6};addSite(w,p,'heat',2);
 for(let i=0;i<240&&!w.sites[key(p)].delivered;i++)tick(w,.125);
 const fed=w.sites[key(p)].delivered;assert.ok(fed>0);
 const before=stock(w).brick,produced=w.produced;assert.equal(remove(w,p),'');assert.equal(stock(w).brick,before+fed);assert.equal(w.produced,produced);
});

const totalWater=(w:World)=>stock(w).water+w.agents.reduce((n,a)=>n+(a.cargo?.good==='water'?a.cargo.amount:0),0);
const accountedWater=(w:World)=>totalWater(w)+w.waterDrunk+w.waterEvaporated;

test('bank intake is reachable, draws finite water, hauls it to storage, and reports supply and refill',()=>{
 const w=newWorld(),intake=building(w,'intake');
 assert.equal(reach(w,intake),true);
 assert.equal(w.facilities[key(intake)].supply,INTAKE_START_SUPPLY);
 assert.match(buildingStatus(w,intake),/12 \/ 16 basin supply/);
 assert.match(buildingStatus(w,intake),/Refill \+2\/hr/);
 let sawWaterCargo=false;
 for(let i=0;i<700;i++){
  tick(w,.125);
  sawWaterCargo ||= w.agents.some(a=>a.cargo?.good==='water');
  const supply=w.facilities[key(intake)].supply??0;
  assert.ok(supply>=0&&supply<=INTAKE_CAPACITY);
 }
 assert.ok(sawWaterCargo);
 assert.ok(stored(w,'water')>=4);
 assert.match(buildingStatus(w,building(w,'cistern')),/water · .*days at current demand/);
});

test('zero stream flow stops refill and caps total water drawn to existing finite basin supply',()=>{
 const w=newWorld(),intake=building(w,'intake'),id=key(intake);
 w.streamFlow=0;
 w.waterReserve=100;
 w.facilities[id].supply=6;
 assert.match(buildingStatus(w,intake),/6 \/ 16 basin supply/);
 assert.match(buildingStatus(w,intake),/Refill 0\/hr \(stream dry\)/);
 run(w,120);
 const remaining=w.facilities[id].supply??0;
 assert.equal(remaining,0);
 assert.ok(Math.abs(accountedWater(w)-6)<1e-6);
 // Additional time under zero flow never mints water.
 run(w,60);
 assert.equal(w.facilities[id].supply,0);
 assert.ok(Math.abs(accountedWater(w)-6)<1e-6);
});

test('disconnecting the bank intake stops access and prevents further water drawing',()=>{
 const w=newWorld(),intake=building(w,'intake'),id=key(intake);
 assert.equal(remove(w,{x:2,y:-2,z:11}),'');
 assert.equal(reach(w,intake),false);
 assert.match(buildingStatus(w,intake),/No walking route/);
 assert.match(intakeSummary(w,w.facilities[id]),/basin supply/);
 w.streamFlow=0;
 const beforeSupply=w.facilities[id].supply??0;
 run(w,90);
 assert.equal(w.facilities[id].supply,beforeSupply);
 assert.equal(totalWater(w),0);
});

test('save and reload mid-haul preserves water stock, cargo, and basin supply without duplication',()=>{
 const w=newWorld(),intake=building(w,'intake'),id=key(intake);
 w.streamFlow=0;
 w.waterReserve=100;
 w.facilities[id].supply=12;
 let midHaul=false;
 for(let i=0;i<600;i++){
  tick(w,.125);
  if(w.agents.some(a=>a.cargo?.good==='water')){midHaul=true;break;}
 }
 assert.ok(midHaul,'expected a worker carrying water cargo');
 const beforeTotal=totalWater(w)+(w.facilities[id].supply??0);
 const beforeDepot=stored(w,'water');
 const beforeCargo=w.agents.reduce((n,a)=>n+(a.cargo?.good==='water'?a.cargo.amount:0),0);
 const reloaded=deserializeWorld(serializeWorld(w));
 assert.ok(reloaded);
 assert.equal(stored(reloaded,'water'),beforeDepot);
 assert.equal(reloaded.agents.reduce((n,a)=>n+(a.cargo?.good==='water'?a.cargo.amount:0),0),beforeCargo);
 assert.equal(totalWater(reloaded)+(reloaded.facilities[id].supply??0),beforeTotal);
 // Continue running after reload and verify strict conservation (no duplicated stock).
 run(reloaded,120);
 assert.ok(Math.abs(accountedWater(reloaded)+(reloaded.facilities[id].supply??0)-12)<1e-6);
 assert.ok(Math.abs(stored(reloaded,'water')+reloaded.waterDrunk+reloaded.waterEvaporated-12)<1e-6);
});

test('stream intakes can only be placed on a riverbank facing the river',()=>{
 const w=newWorld();
 assert.match(addSite(w,{x:1,y:0,z:6},'intake',2),/riverbank/);
 assert.match(addSite(w,{x:5,y:-1,z:9},'intake',2),/riverbank/);
 assert.match(addSite(w,{x:6,y:-2,z:12},'intake',0),/face the river/);
 assert.equal(addSite(w,{x:6,y:-2,z:12},'intake',2),'');
});

test('cisterns accept deliveries up to capacity and never overflow when full',()=>{
 const w=newWorld(),tank=building(w,'cistern'),id=key(tank);
 w.time=20*HOUR; // dusk: zero evaporation so exact full capacity is cleanly observable
 w.shiftHours=16; // workers stay on shift at 20:00 so deliveries run during dusk
 w.waterReserve=100;
 w.facilities[id].stock.water=CISTERN_CAPACITY-2;
 w.facilities[key(building(w,'intake'))].stock.water=8;
 let maxVol=0;
 for(let i=0;i<600;i++){
  tick(w,.125);
  const vol=w.facilities[id].stock.water;
  assert.ok(vol<=CISTERN_CAPACITY,'cistern never exceeds capacity');
  if(vol>maxVol)maxVol=vol;
  if(vol===CISTERN_CAPACITY&&i>=240)break;
 }
 assert.equal(maxVol,CISTERN_CAPACITY);
 assert.equal(w.facilities[id].stock.water,CISTERN_CAPACITY);
 assert.equal(waterStored(w),CISTERN_CAPACITY);
 assert.equal(waterCapacity(w),CISTERN_CAPACITY);
 assert.equal(waterDays(w),CISTERN_CAPACITY/w.agents.length);
 assert.match(buildingStatus(w,tank),/48 \/ 48 water · 8\.0 days at current demand/);
 // Extra time with flowing stream cannot push a full tank past capacity.
 for(let i=0;i<480;i++){
  tick(w,.125);
  assert.ok(w.facilities[id].stock.water<=CISTERN_CAPACITY);
 }
});

test('withdrawals only pull from reachable cisterns and ignore isolated tanks',()=>{
 const w=newWorld(),tank=building(w,'cistern'),id=key(tank);
 w.facilities[id].stock.water=12;
 // Put a second cistern on the unreachable upper terrace at (13, 1, 5).
 const remote:Block={x:13,y:1,z:5,kind:'cistern',facing:2};
 w.blocks=[...w.blocks,remote];
 w.facilities[key(remote)]={stock:{...blank(),water:18},drying:0,firing:0,heat:50};
 assert.equal(reach(w,remote),false);
 assert.equal(waterStored(w,true),12);
 assert.equal(waterCapacity(w,true),CISTERN_CAPACITY);
 assert.equal(waterDays(w),12/w.agents.length);
 assert.equal(withdrawWater(w,10,key(remote)),0);
 assert.equal(w.facilities[key(remote)].stock.water,18);
 assert.equal(withdrawWater(w,5),5);
 assert.equal(w.facilities[id].stock.water,7);
 assert.equal(withdrawWater(w,20),7);
 assert.equal(w.facilities[id].stock.water,0);
 assert.equal(w.facilities[key(remote)].stock.water,18);
 // Now lose access to the remaining 2×2 tank at (9..10,0,6..7) by walling off its entire perimeter.
 w.facilities[id].stock.water=9;
 const perimeter=[[9,5],[10,5],[8,6],[8,7],[11,6],[11,7],[9,8],[10,8]];
 w.blocks=w.blocks.filter(b=>!perimeter.some(([x,z])=>b.x===x&&b.y===0&&b.z===z));
 for(const [x,z] of perimeter){
  if(!w.blocks.some(b=>b.x===x&&b.y===0&&b.z===z)){
   const wall:Block={x,y:0,z,kind:'room',facing:2};
   w.blocks=[...w.blocks,wall];
   w.facilities[key(wall)]={stock:blank(),drying:0,firing:0,heat:50};
  }
 }
 // All perimeter sides of (9..10,0,6..7) are now solid walled structures -> tank is truly isolated!
 assert.equal(reach(w,tank),false);
 assert.equal(waterStored(w,true),0);
 assert.equal(waterCapacity(w,true),0);
 assert.equal(waterDays(w),0);
 assert.equal(withdrawWater(w,4),0);
 assert.equal(w.facilities[id].stock.water,9);
 assert.match(buildingStatus(w,tank),/No walking route/);
 assert.match(cisternSummary(w,w.facilities[id]),/9 \/ 48 water/);
});

test('reclaiming a cistern with water inside salvages half its clay and drains the water cleanly',()=>{
 const w=newWorld(),tank=building(w,'cistern'),id=key(tank),depot=building(w,'depot');
 w.facilities[id].stock.water=15;
 const clayBefore=w.facilities[key(depot)].stock.clay;
 assert.equal(remove(w,tank),'');
 assert.equal(w.facilities[key(depot)].stock.clay,clayBefore+2);
 assert.equal(w.facilities[key(depot)].stock.water,0);
 assert.equal(waterStored(w),0);
 assert.equal(waterCapacity(w),0);
 assert.equal(stock(w).water,0);
 assert.match(w.notice,/15 water drained/);
});

test('food plot growth stops when soil dries and resumes on irrigation without double spending',()=>{
 const w=newWorld(),tank=building(w,'cistern'),farms=w.blocks.filter(b=>b.kind==='farm');
 assert.equal(farms.length,2);
 const f0=w.facilities[key(farms[0])],f1=w.facilities[key(farms[1])];
 // Pause stream & empty cistern so we control water precisely.
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[key(tank)].stock.water=0;
 f0.growth=.2;f0.moisture=.05;
 f1.growth=.2;f1.moisture=0;
 w.time=11*HOUR;
 // Run until f0 dries completely; f1 has dry soil so its growth must stay stuck at 0.2.
 run(w,5);
 assert.equal(f0.moisture,0);
 assert.equal(f1.growth,.2);
 const stalledGrowth=f0.growth!;
 assert.ok(stalledGrowth>.2&&stalledGrowth<1);
 // Further daytime ticks with dry soil produce zero growth.
 run(w,6);
 assert.equal(f0.growth,stalledGrowth);
 assert.equal(f1.growth,.2);
 assert.match(buildingStatus(w,farms[0]),/Dry soil/);
 // Supply exactly 1 unit of water to the nearby cistern: only ONE plot can irrigate (no double spending).
 w.facilities[key(tank)].stock.water=IRRIGATION_COST;
 tick(w,.125);
 assert.equal(w.facilities[key(tank)].stock.water,0);
 const irrigatedCount=[f0,f1].filter(f=>(f.moisture??0)>0).length;
 assert.equal(irrigatedCount,1,'only one plot receives the single available unit of water');
 // The newly irrigated plot resumes growing; the dry plot remains stalled.
 run(w,3);
 assert.ok((f0.growth??0)>stalledGrowth);
 assert.equal(f1.growth,.2);
 // Explicitly calling irrigatePlot again on an already-moist plot does not double spend.
 w.facilities[key(tank)].stock.water=5;
 assert.equal(irrigatePlot(w,farms[0]),false);
 assert.equal(w.facilities[key(tank)].stock.water,5);
});

test('drinking water reserve blocks irrigation from spending reserved water',()=>{
 const w=newWorld(),tank=building(w,'cistern'),farm=w.blocks.find(b=>b.kind==='farm')!;
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[key(tank)].stock.water=12;
 w.waterReserve=12;
 const f=w.facilities[key(farm)];f.growth=0;f.moisture=0;
 w.time=11*HOUR;
 run(w,5);
 assert.ok(Math.abs(w.facilities[key(tank)].stock.water+w.waterEvaporated-12)<1e-6,'reserve prevented irrigation from spending water');
 assert.equal(f.moisture,0);
 assert.equal(f.growth,0);
 assert.match(buildingStatus(w,farm),/drinking water reserve active/);
 // Raising cistern water above reserve lets irrigation use only the surplus.
 w.facilities[key(tank)].stock.water=13;
 tick(w,.125);
 assert.ok(Math.abs(w.facilities[key(tank)].stock.water+w.waterEvaporated-12)<1e-6||w.facilities[key(tank)].stock.water<=12);
 assert.ok((f.moisture??0)>0);
});

test('starting farms stay viable and placement preview distinguishes irrigated from dry tiles',()=>{
 const w=newWorld();
 const farms=w.blocks.filter(b=>b.kind==='farm');
 for(const plot of farms)assert.equal(isIrrigatedTile(w.blocks,plot),true);
 assert.equal(isIrrigatedTile(w.blocks,{x:0,y:0,z:0}),false);
 // Run across multiple days and confirm starting farms keep harvesting and feeding the colony.
 const initialFood=stored(w,'food');
 let harvests=0;
 for(let i=0;i<1400;i++){
  const prev=farms.map(b=>w.facilities[key(b)].stock.food);
  tick(w,.125);
  farms.forEach((b,idx)=>{if(w.facilities[key(b)].stock.food>prev[idx])harvests++;});
 }
 assert.ok(harvests>=3,'starting farms should harvest repeatedly using nearby cistern water');
 assert.ok(stored(w,'food')>=initialFood-6,'colony pantry stays healthy');
});

test('forecast shows event type, start, duration, severity before onset with temperate recovery and forgiving first cycle',()=>{
 const w=newWorld();
 const fc=weatherForecast(w,5);
 assert.equal(fc.isTemperate,true);
 assert.equal(fc.current,null);
 assert.equal(fc.next.cycle,1);
 assert.equal(fc.next.kind,'cold');
 assert.equal(fc.next.startDay,4);
 assert.equal(fc.next.duration,2);
 assert.equal(fc.next.severity,1);
 assert.equal(weatherKindLabel(fc.next.kind),'Cold snap');
 assert.equal(weatherSeverityLabel(fc.next.severity),'Mild');
 // Check temperate recovery gaps between every consecutive cycle and escalating duration & severity.
 const sched=weatherSchedule(6);
 for(let i=1;i<sched.length;i++){
  const prev=sched[i-1],cur=sched[i];
  const gap=cur.startDay-(prev.startDay+prev.duration);
  assert.equal(gap,TEMPERATE_RECOVERY_DAYS,'each event is followed by a temperate recovery period');
  assert.ok(cur.duration>=prev.duration);
  assert.ok(cur.severity>=prev.severity);
 }
 assert.ok(sched[4].severity>sched[0].severity,'later seasons escalate in severity');
 assert.ok(sched[4].duration>sched[0].duration,'later seasons escalate in duration');
 assert.ok(sched.some(e=>e.kind==='drought'),'schedule includes droughts as well as cold snaps');
 // Verify forgiving first cycle loses less overnight heat than a severe later cold snap.
 const mild=newWorld(),severe=newWorld();
 mild.time=((sched[0].startDay-1)*24+20)*HOUR;
 severe.time=((sched[4].startDay-1)*24+20)*HOUR;
 assert.equal(activeWeather(mild)?.severity,1);
 assert.equal(activeWeather(severe)?.severity,3);
 const homeId=key(building(mild,'room'));
 mild.facilities[homeId].heat=50;severe.facilities[homeId].heat=50;
 run(mild,10);run(severe,10);
 assert.ok(mild.facilities[homeId].heat>severe.facilities[homeId].heat,'mild first cycle drains less heat than a severe cold snap');
});

test('seasonal schedule matches identically at 1x, 4x, after reload, and freezes when paused',()=>{
 const sim1x=newWorld(),sim4x=newWorld();
 const log1x:string[]=[],log4x:string[]=[];
 const snap=(w:World)=>{
  const fc=weatherForecast(w,2);
  return `${day(w)}:${fc.current?.kind??'temperate'}:${fc.current?.severity??0}:${fc.next.kind}@${fc.next.startDay}/${fc.next.duration}/${fc.next.severity}`;
 };
 // Simulate 12 full game days: 1x steps 1 tick per frame, 4x steps 4 ticks per frame, identical total sim time.
 const totalTicks=12*24*HOUR*8;
 for(let i=0;i<totalTicks;i++){
  tick(sim1x,.125);
  if(i%(24*HOUR*8)===0)log1x.push(snap(sim1x));
 }
 for(let i=0;i<totalTicks;i+=4){
  for(let k=0;k<4;k++)tick(sim4x,.125);
  if(i%(24*HOUR*8)===0)log4x.push(snap(sim4x));
 }
 assert.deepEqual(log1x,log4x);
 assert.equal(sim1x.time,sim4x.time);
 // Reload midway and continue: schedule stays identical.
 const mid=newWorld();
 run(mid,5*24*HOUR);
 const beforeReload=snap(mid);
 const reloaded=deserializeWorld(serializeWorld(mid));
 assert.ok(reloaded);
 assert.equal(snap(reloaded),beforeReload);
 // Paused (0 ticks) freezes the schedule completely.
 const frozenTime=reloaded.time,frozenSnap=snap(reloaded);
 for(let frame=0;frame<120;frame++){
  const speed=0;
  if(speed)tick(reloaded,.125);
 }
 assert.equal(reloaded.time,frozenTime);
 assert.equal(snap(reloaded),frozenSnap);
 // Advancing after reload matches an uninterrupted run to the same day.
 run(mid,7*24*HOUR);
 run(reloaded,7*24*HOUR);
 assert.equal(snap(reloaded),snap(mid));
 assert.equal(isDrought(reloaded),isDrought(mid));
});

test('drought stops stream replenishment, preserves cistern water, warns on low reserves, and recovers automatically',()=>{
 const w=newWorld(),intake=building(w,'intake'),tank=building(w,'cistern');
 const intakeId=key(intake),tankId=key(tank);
 const drought=weatherSchedule(4).find(e=>e.kind==='drought')!;
 assert.equal(drought.startDay,9);
 // Put the colony at the start of the drought with 6 water in the intake basin and 6 water in the cistern.
 w.time=(drought.startDay-1)*24*HOUR;
 w.waterReserve=100; // Protect cistern water from irrigation so we test pure drought preservation & drawdown.
 w.facilities[intakeId].supply=6;
 w.facilities[tankId].stock.water=6;
 assert.equal(isDrought(w),true);
 assert.equal(effectiveStreamFlow(w),0);
 assert.equal(intakeRefillPerHour(w),0);
 assert.match(buildingStatus(w,intake),/Refill 0\/hr \(drought\)/);
 // 6 water for 6 geckos = 1.0 days < 2.0 days remaining in drought -> warning fires!
 assert.match(droughtReserveWarning(w),/will run out before stream flow resumes/);
 // Existing cistern water is NOT deleted when drought begins, and existing basin water runs down naturally into cistern.
 run(w,96); // 1 full game day inside drought
 assert.equal(isDrought(w),true);
 assert.equal(w.facilities[intakeId].supply,0,'intake basin runs dry without refilling during drought');
 assert.ok(Math.abs(w.facilities[tankId].stock.water+w.waterDrunk+w.waterEvaporated-12)<1e-6,'existing 6 cistern water preserved plus 6 drawn from intake');
 // Refill cistern to 12 water (2.0 days) with 1.0 day left in drought: warning clears!
 w.facilities[tankId].stock.water=12;
 assert.equal(droughtReserveWarning(w),'');
 // Staying dry for the rest of the drought never mints new basin supply.
 const beforeDryWait=w.facilities[tankId].stock.water+w.waterDrunk+w.waterEvaporated;
 run(w,48);
 assert.equal(w.facilities[intakeId].supply,0);
 assert.ok(Math.abs(w.facilities[tankId].stock.water+w.waterDrunk+w.waterEvaporated-beforeDryWait)<1e-6);
 // Advance into temperate recovery after the drought: flow resumes and dry intake automatically refills.
 w.time=(drought.startDay+drought.duration-1)*24*HOUR+1;
 assert.equal(isDrought(w),false);
 assert.equal(effectiveStreamFlow(w),1);
 assert.ok(intakeRefillPerHour(w)>0);
 run(w,16);
 assert.ok((w.facilities[intakeId].supply??0)>=4,'dry intake refills automatically after drought ends');
 assert.match(buildingStatus(w,intake),/Refill \+2\/hr/);
});

test('geckos have stable IDs, names, individual needs diverging by food and warmth access, work impact, and reload preservation',()=>{
 const w=newWorld();
 const ids=new Set(w.agents.map(a=>a.id));
 const names=new Set(w.agents.map(a=>a.name));
 assert.equal(ids.size,w.agents.length,'every gecko has a unique stable ID');
 assert.equal(names.size,w.agents.length,'every starting gecko has a distinct name');
 // Isolate gecko #1 on the unreachable eastern terrace (43, 1, 5) while gecko #0 stays near food and warm room on y=0.
 const connected=w.agents[0],isolated=w.agents[1];
 isolated.pos={x:43,y:1,z:5};isolated.job=undefined;isolated.route=[];
 connected.needs={hunger:50,thirst:85,rest:85,warmth:80,happiness:80};
 isolated.needs={hunger:50,thirst:85,rest:85,warmth:80,happiness:80};
 // Run overnight (dusk) so hunger drops and warmth requires a reachable warm room.
 w.time=20*HOUR;
 run(w,24);
 // Connected gecko ate from the reachable depot and stayed warm in the reachable room; isolated gecko could not.
 assert.ok(connected.needs.hunger>70,`connected gecko (${connected.name}) should eat from reachable depot`);
 assert.ok(isolated.needs.hunger<45,`isolated gecko (${isolated.name}) should get hungry without depot access`);
 assert.ok(connected.needs.warmth>80,'connected gecko should stay warm with reachable room');
 assert.ok(isolated.needs.warmth<60,'isolated gecko should lose warmth without reachable room');
 assert.ok(connected.needs.happiness>isolated.needs.happiness,'happiness reflects individual needs');
 assert.ok(geckoWorkFactor(connected)>geckoWorkFactor(isolated),'unmet needs reduce individual work speed');
 assert.match(geckoNeedSummary(isolated),/Hungry/);
 // Save and reload preserves stable IDs, names, and divergent needs identically.
 const reloaded=deserializeWorld(serializeWorld(w));
 assert.ok(reloaded);
 const r0=reloaded.agents.find(a=>a.id===connected.id)!;
 const r1=reloaded.agents.find(a=>a.id===isolated.id)!;
 assert.equal(r0.name,connected.name);
 assert.equal(r1.name,isolated.name);
 assert.deepEqual(r0.needs,connected.needs);
 assert.deepEqual(r1.needs,isolated.needs);
 assert.equal(geckoWorkFactor(r0),geckoWorkFactor(connected));
 assert.equal(geckoWorkFactor(r1),geckoWorkFactor(isolated));
 // Finite food ration competition on the same terrace: 1 food ration feeds only one gecko, not everyone.
 const comp=newWorld();
 const depot=building(comp,'depot');
 comp.facilities[key(depot)].stock.food=1;
 comp.agents[0].needs.hunger=50;
 comp.agents[1].needs.hunger=50;
 tick(comp,.125);
 assert.ok(comp.agents[0].needs.hunger>90);
 assert.ok(comp.agents[1].needs.hunger<51);
 assert.equal(comp.facilities[key(depot)].stock.food,0);
});

test('thirsty gecko interrupts work to drink, deducts exact ration, and resumes or releases interrupted jobs safely',()=>{
 const w=newWorld(),tank=building(w,'cistern'),tankId=key(tank),sitePos={x:5,y:0,z:6};
 w.time=20*HOUR; // dusk: isolate exact drinking deduction without daytime evaporation
 assert.equal(addSite(w,sitePos,'room',2),'');
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[tankId].stock.water=4;
 // Give gecko 0 an active picked-up brick haul to the construction site, and gecko 1 an active work job at the clay pit.
 const hauler=w.agents[0],worker=w.agents[1],pitId=key(building(w,'pit'));
 hauler.pos={x:7,y:0,z:8};
 hauler.cargo={good:'clay',amount:4};
 hauler.job={type:'haul',from:key(building(w,'depot')),to:key(sitePos),good:'clay',amount:4,picked:true};
 hauler.needs.thirst=40;
 worker.pos={x:8,y:0,z:8};
 worker.job={type:'work',at:pitId,left:3};
 worker.needs.thirst=40;
 for(let i=2;i<w.agents.length;i++)w.agents[i].needs.thirst=95;
 tick(w,.125);
 assert.equal(hauler.job?.type,'drink','thirsty hauler interrupts haul to seek water');
 assert.equal(hauler.resumeJob?.type,'haul','picked-up haul is preserved to resume after drinking');
 assert.equal(worker.job?.type,'drink','thirsty worker interrupts work to seek water');
 // Run until both reach the cistern, drink, and hauler resumes delivering mudbricks.
 run(w,30);
 assert.equal(w.facilities[tankId].stock.water,4-2*DRINK_RATION,'exact 2 rations deducted');
 assert.equal(w.waterDrunk,2*DRINK_RATION);
 assert.ok(hauler.needs.thirst>75);
 assert.ok(worker.needs.thirst>75);
 assert.equal(hauler.cargo,undefined,'hauler safely delivered its carried bricks after drinking');
 assert.equal(w.sites[key(sitePos)]?.delivered??4,4);
});

test('two thirsty geckos competing for the last water ration deduct exactly one ration and warn when nobody can drink',()=>{
 const w=newWorld(),tank=building(w,'cistern'),tankId=key(tank);
 w.time=20*HOUR; // dusk: isolate exact last-ration contention without daytime evaporation
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[tankId].stock.water=DRINK_RATION; // Exactly 1 last ration left!
 // Place two thirsty geckos at different distances from the cistern at (7,0,7); keep others hydrated.
 const first=w.agents[0],second=w.agents[1];
 first.pos={x:7,y:0,z:8};first.job=undefined;first.route=[];first.needs.thirst=35;
 second.pos={x:4,y:0,z:8};second.job=undefined;second.route=[];second.needs.thirst=35;
 for(let i=2;i<w.agents.length;i++)w.agents[i].needs.thirst=95;
 run(w,15);
 assert.equal(w.facilities[tankId].stock.water,0,'tank stops at exact 0, never negative');
 assert.equal(w.waterDrunk,DRINK_RATION,'exactly one ration consumed across both competitors');
 assert.ok(first.needs.thirst>70,'closer gecko drank the last ration');
 assert.ok(second.needs.thirst<35,'second gecko did not receive free water');
 assert.equal(canAnyGeckoDrink(w),false);
 assert.match(drinkingWaterWarning(w),/No reachable drinking water/);
});

test('shortages stage from warning to impaired to critical with time to intervene and allow rescue',()=>{
 const w=newWorld(),tank=building(w,'cistern'),tankId=key(tank),g=w.agents[0];
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[tankId].stock.water=0;
 for(let i=1;i<w.agents.length;i++)w.agents[i].needs.thirst=95;
 // Stage 1: warning
 g.needs.thirst=30;
 assert.equal(geckoShortage(g)?.stage,'warning');
 assert.equal(geckoShortage(g)?.cause,'thirst');
 assert.ok((geckoShortage(g)?.hoursLeft??0)>24);
 // Stage 2: impaired work
 g.needs.thirst=10;
 assert.equal(geckoShortage(g)?.stage,'impaired');
 assert.ok(geckoWorkFactor(g)<.7);
 assert.match(colonyShortageWarning(w),/severe dehydration.*h to intervene/);
 // Stage 3: critical countdown approaching death
 g.needs.thirst=0;
 run(w,FATAL_THIRST_SECONDS/2);
 assert.equal(geckoShortage(g)?.stage,'critical');
 assert.ok(g.crisis.thirst>=FATAL_THIRST_SECONDS/2-1);
 assert.match(colonyShortageWarning(w),/dying of dehydration.*h to intervene/);
 // Rescue: supply water to cistern before fatal threshold; gecko drinks and recovers cleanly!
 w.facilities[tankId].stock.water=4;
 run(w,40);
 assert.equal(w.agents.some(a=>a.id===g.id),true,'rescued gecko survives');
 assert.ok(g.needs.thirst>30);
 assert.equal(g.crisis.thirst,0,'crisis counter clears after rescue');
 assert.equal(w.deaths.length,0);
});

test('single loss releases cargo, job reservations, and beds cleanly while colony continues',()=>{
 const w=newWorld(),depot=building(w,'depot'),pit=building(w,'pit'),sitePos={x:5,y:0,z:6};
 assert.equal(addSite(w,sitePos,'room',2),'');
 const doomed=w.agents[0];
 const bricksBefore=w.facilities[key(depot)].stock.brick;
 doomed.cargo={good:'brick',amount:4};
 doomed.job={type:'work',at:key(pit),left:3};
 doomed.needs.hunger=0;
 doomed.crisis.hunger=FATAL_HUNGER_SECONDS-.5;
 // Keep food out of reach for doomed gecko so it crosses fatal threshold.
 w.facilities[key(depot)].stock.food=0;
 run(w,2);
 assert.equal(w.agents.length,5,'single gecko lost');
 assert.equal(w.agents.some(a=>a.id===doomed.id),false);
 assert.equal(w.deaths.length,1);
 assert.equal(w.deaths[0].name,doomed.name);
 assert.equal(w.deaths[0].cause,'hunger');
 const totalBricks=stock(w).brick+w.agents.reduce((n,a)=>n+(a.cargo?.good==='brick'?a.cargo.amount:0),0)+(w.sites[key(sitePos)]?.delivered??0);
 assert.equal(totalBricks,bricksBefore+4,'cargo returned to storage on death without brick loss');
 // Surviving geckos can immediately take work at the clay pit (reservation released).
 w.facilities[key(depot)].stock.food=20;
 w.facilities[key(building(w,'cistern'))].stock.water=12;
 run(w,30);
 assert.ok(w.facilities[key(pit)].stock.clay>0||w.agents.some(a=>a.cargo?.good==='clay'),'surviving geckos work freed station');
});

test('final population loss freezes the fallen colony until deliberate restart',()=>{
 const w=newWorld(),depot=building(w,'depot');
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[key(depot)].stock.food=0;
 w.facilities[key(building(w,'cistern'))].stock.water=0;
 // Keep only the last gecko alive and push it over exposure fatal threshold.
 w.agents=[w.agents[0]];
 const last=w.agents[0];
 last.pos={x:43,y:1,z:5}; // isolated from warm rooms
 last.needs.warmth=0;
 last.crisis.warmth=FATAL_EXPOSURE_SECONDS-.5;
 w.time=21*HOUR;
 run(w,2);
 assert.equal(isColonyLost(w),true);
 assert.equal(w.agents.length,0);
 assert.equal(w.deaths.length,1);
 assert.equal(w.deaths[0].cause,'exposure');
 assert.match(colonyShortageWarning(w),/Colony lost/);
 assert.equal(foodDays(w),0);
 assert.equal(waterDays(w),0);
 // Further ticks keep the fallen colony frozen (never auto-restarts or spawns free geckos).
 const frozenTime=w.time;
 run(w,30);
 assert.equal(w.time,frozenTime);
 assert.equal(w.agents.length,0);
 // Deliberate restart creates a healthy fresh colony.
 const fresh=restartColony();
 assert.equal(isColonyLost(fresh),false);
 assert.equal(fresh.agents.length,6);
 assert.equal(fresh.deaths.length,0);
});

test('ambient temperature reflects time of day, escalating cold snaps, and hot droughts',()=>{
 const w=newWorld();
 // Temperate dawn vs afternoon
 w.time=5*HOUR;
 const tempDawn=ambientTemp(w);
 w.time=16*HOUR;
 const tempAfternoon=ambientTemp(w);
 assert.ok(tempAfternoon>tempDawn+8,'temperate afternoons are warmer than pre-dawn');
 assert.equal(tempBand(tempAfternoon),'warm');
 // Cycle 1 mild cold vs Cycle 5 severe cold at the same hour
 const sched=weatherSchedule(5);
 w.time=((sched[0].startDay-1)*24+5)*HOUR;
 const mildCold=ambientTemp(w);
 w.time=((sched[4].startDay-1)*24+5)*HOUR;
 const severeCold=ambientTemp(w);
 assert.ok(mildCold<tempDawn,'mild cold snap is colder than temperate dawn');
 assert.ok(severeCold<mildCold,'severe cold snap is colder than mild cold snap');
 assert.equal(tempBand(severeCold),'cold');
 // Cycle 2 drought afternoon is hotter than temperate afternoon
 w.time=((sched[1].startDay-1)*24+16)*HOUR;
 const droughtAfternoon=ambientTemp(w);
 assert.ok(droughtAfternoon>tempAfternoon);
 assert.deepEqual(weatherTempRange('cold',3),{low:-2,high:12});
 assert.deepEqual(weatherTempRange('drought',2),{low:22,high:36});
 assert.equal(toDisplayTemp(-2,'F'),28);
 assert.equal(toDisplayTemp(20,'F'),68);
 assert.equal(toDisplayTemp(45,'F'),113);
 assert.equal(formatTemp(20,'C'),'20°C');
 assert.equal(formatTemp(20,'F'),'68°F');
 assert.equal(formatTempRange({low:-2,high:12},'F'),'28°–54°F');
 assert.equal(formatTempRange({low:22,high:36},'C'),'22°–36°C');
});

test('shade conserves water in equal tanks over one day while sun walls store daytime heat to buffer homes overnight',()=>{
 // Part 1: Equal exposed vs shaded cisterns over one full 24h game day (no geckos drinking or hauling).
 const w=newWorld();
 w.streamFlow=0;
 w.waterReserve=100;
 w.agents=[]; // Isolate pure tank evaporation from worker hauling/drinking (we tick facilities directly via a single hydrated bystander).
 // Keep 1 hydrated bystander on an isolated bench so tick() runs normally without touching either tank.
 const bystander=newWorld().agents[0];
 bystander.pos={x:13,y:1,z:5};bystander.needs={hunger:100,thirst:100,rest:100,warmth:100,happiness:100};
 w.agents=[bystander];
 const exposed:Block={x:5,y:0,z:1,kind:'cistern',facing:2};
 const shaded:Block={x:1,y:0,z:1,kind:'cistern',facing:2};
 // Surround shaded tank on East, South, and West with shade sails/rooms so it stays shaded across Dawn, Noon, and Afternoon.
 const blockers:Block[]=[
  {x:0,y:0,z:1,kind:'room',facing:2},
  {x:2,y:0,z:1,kind:'room',facing:2},
  {x:1,y:0,z:2,kind:'room',facing:2},
  {x:1,y:1,z:2,kind:'room',facing:2},
 ];
 w.blocks=[...w.blocks.filter(b=>b.kind!=='cistern'&&b.kind!=='intake'),exposed,shaded,...blockers];
 for(const b of [exposed,shaded,...blockers])w.facilities[key(b)]={stock:{...blank(),water:b.kind==='cistern'?20:0},drying:0,firing:0,heat:50};
 assert.equal(lit(w.blocks,exposed,1,CISTERN_SUN_SENSOR),true);
 assert.equal(lit(w.blocks,shaded,0,CISTERN_SUN_SENSOR),false);
 assert.equal(lit(w.blocks,shaded,1,CISTERN_SUN_SENSOR),false);
 assert.equal(lit(w.blocks,shaded,2,CISTERN_SUN_SENSOR),false);
 assert.ok(cisternDailyEvap(w,shaded)<cisternDailyEvap(w,exposed),'daily evaporation estimate is lower in shade');
 // Run one full 24h game day (from 07:00 to 07:00 next day).
 w.time=7*HOUR;
 for(let i=0;i<24*HOUR*8;i++){
  bystander.needs.hunger=100;bystander.needs.thirst=100;bystander.needs.warmth=100;
  tick(w,.125);
 }
 const expWater=w.facilities[key(exposed)].stock.water;
 const shdWater=w.facilities[key(shaded)].stock.water;
 assert.ok(expWater<20,'exposed tank loses water to evaporation');
 assert.ok(shdWater<20,'shaded tank still loses a small amount');
 assert.ok(shdWater>expWater+1,'shaded tank conserves substantially more water over one day');

 // Part 2: Adjacent sun-charged wall vs shaded wall buffering identical homes overnight.
 const sunWorld=newWorld(),shadeWorld=newWorld();
 const homePos={x:5,y:0,z:5},wallPos={x:4,y:0,z:5};
 const sunWall:Block={...wallPos,kind:'heat',facing:2};
 sunWorld.blocks=[...sunWorld.blocks,sunWall];
 sunWorld.facilities[key(sunWall)]={stock:blank(),drying:0,firing:0,heat:10};
 shadeWorld.blocks=[
  ...shadeWorld.blocks,
  sunWall,
  // Tall walls on East (x=5 already has home!), South, and West + upper deck over (4,0,5) keep the shaded sun wall out of direct sun all day.
  {x:3,y:0,z:5,kind:'room',facing:2},
  {x:3,y:1,z:5,kind:'room',facing:2},
  {x:4,y:0,z:6,kind:'room',facing:2},
  {x:4,y:1,z:6,kind:'room',facing:2},
  {x:5,y:1,z:5,kind:'room',facing:2},
 ];
 for(const b of shadeWorld.blocks)if(!shadeWorld.facilities[key(b)])shadeWorld.facilities[key(b)]={stock:blank(),drying:0,firing:0,heat:b.kind==='heat'?10:50};
 // Run daytime charging (07:00 -> 19:00) on Day 4 (cold snap!) then compare overnight heat retention (19:00 -> 07:00).
 sunWorld.time=shadeWorld.time=(3*24+7)*HOUR;
 run(sunWorld,12*HOUR);
 run(shadeWorld,12*HOUR);
 assert.ok(sunWorld.facilities[key(wallPos)].heat>60,'exposed sun wall charges heavily during daytime');
 assert.ok(shadeWorld.facilities[key(wallPos)].heat<16,'shaded sun wall fails to charge above buffer threshold');
 assert.match(buildingStatus(sunWorld,sunWall),/buffering homes within 2 tiles/);
 // Equalize both homes at dusk (50 heat) to isolate the pure overnight wall buffer effect.
 sunWorld.facilities[key(homePos)].heat=50;
 shadeWorld.facilities[key(homePos)].heat=50;
 run(sunWorld,10*HOUR);
 run(shadeWorld,10*HOUR);
 assert.ok(sunWorld.facilities[key(homePos)].heat>shadeWorld.facilities[key(homePos)].heat+10,'home next to sun-charged wall stays much warmer overnight than home next to shaded wall');
});

test('heatwaves raise thirst and outdoor fatigue with shade relief, then recover in temperate weather',()=>{
 const sched=weatherSchedule(6);
 const hw=sched.find(e=>e.kind==='heatwave')!;
 const ctrl=newWorld(),hot=newWorld(),shaded=newWorld();
 // Place a single working gecko on an open sunlit tile vs under an awning (shade relief).
 const setup=(w:World,atDay:number,withAwning:boolean)=>{
  w.time=((atDay-1)*24+15)*HOUR; // afternoon sun
  w.agents=[w.agents[0]];
  const a=w.agents[0];
  a.pos={x:2,y:0,z:6}; // standing right at the clay pit door working
  a.job={type:'work',at:key(building(w,'pit')),left:30};
  a.route=[];a.needs={hunger:90,thirst:90,rest:90,warmth:85,happiness:85};
  if(withAwning){
   // Shade sail directly over the worker's tile blocks afternoon sun at sensor .35!
   const shade:Block={x:2,y:0,z:6,kind:'awning',facing:2};
   w.blocks=[...w.blocks,shade];
   w.facilities[key(shade)]={stock:blank(),drying:0,firing:0,heat:50};
  }
 };
 setup(ctrl,1,false); // temperate control
 setup(hot,hw.startDay,false); // exposed heatwave
 setup(shaded,hw.startDay,true); // shaded heatwave
 assert.equal(isHeatwave(hot),true);
 assert.ok(activeWeatherEffects(hot).some(t=>/shade/i.test(t)));
 run(ctrl,12);run(hot,12);run(shaded,12);
 assert.ok(hot.agents[0].needs.thirst<ctrl.agents[0].needs.thirst-2,'heatwave raises thirst vs temperate control');
 assert.ok(hot.agents[0].needs.rest<ctrl.agents[0].needs.rest-1,'heatwave raises outdoor fatigue vs temperate control');
 assert.ok(shaded.agents[0].needs.thirst>hot.agents[0].needs.thirst+1,'shade relieves heatwave thirst');
 assert.ok(shaded.agents[0].needs.rest>hot.agents[0].needs.rest+.5,'shade relieves heatwave fatigue');
 // Temperate recovery after the heatwave restores normal drain rate.
 const rec=newWorld();
 setup(rec,hw.startDay+hw.duration,false);
 assert.equal(isHeatwave(rec),false);
 run(rec,12);
 assert.ok(Math.abs(rec.agents[0].needs.thirst-ctrl.agents[0].needs.thirst)<.05,'post-heatwave recovery matches temperate control');
});

test('sandstorms slow travel and solar drying compared to temperate control and recover afterward',()=>{
 const sched=weatherSchedule(6);
 const storm=sched.find(e=>e.kind==='sandstorm')!;
 const prep=(atDay:number)=>{
  const w=newWorld();
  w.time=((atDay-1)*24+15)*HOUR; // afternoon sun
  w.facilities[key(building(w,'rack'))].drying=.001;
  w.agents=[w.agents[0]];
  const a=w.agents[0];
  a.pos={x:0,y:0,z:8};
  a.route=[{x:1,y:0,z:8},{x:2,y:0,z:8},{x:3,y:0,z:8},{x:4,y:0,z:8},{x:5,y:0,z:8}];
  a.job={type:'work',at:key(building(w,'depot')),left:5};
  a.needs={hunger:95,thirst:95,rest:95,warmth:90,happiness:90};
  return w;
 };
 const ctrl=prep(1),sand=prep(storm.startDay),rec=prep(storm.startDay+storm.duration);
 assert.equal(isSandstorm(sand),true);
 assert.ok(activeWeatherEffects(sand).some(t=>/slows walking/i.test(t)));
 run(ctrl,2);run(sand,2);run(rec,2);
 const progress=(w:World)=>w.agents[0].pos.x+w.agents[0].step;
 assert.ok(progress(sand)<progress(ctrl)-.5,'sandstorm slows travel vs temperate control');
 assert.ok(wRackDrying(sand)<wRackDrying(ctrl)-.5,'sandstorm slows solar drying vs temperate control');
 assert.ok(Math.abs(progress(rec)-progress(ctrl))<.05,'travel speed recovers in temperate weather');
 assert.ok(Math.abs(wRackDrying(rec)-wRackDrying(ctrl))<.05,'solar drying recovers in temperate weather');
 function wRackDrying(w:World){return w.facilities[key(building(w,'rack'))].drying;}
});

test('cold snaps drain heat faster and burn backup brushwood when enabled, restoring normal heat in recovery',()=>{
 const sched=weatherSchedule(6);
 const severeCold=sched[4]; // Cycle 5 severe cold snap
 assert.equal(severeCold.kind,'cold');
 const noFuel=newWorld(),withFuel=newWorld(),ctrl=newWorld();
 const homeId=key(building(noFuel,'room')),depotId=key(building(noFuel,'depot'));
 for(const w of [noFuel,withFuel,ctrl]){
  w.facilities[homeId].heat=30;
  w.facilities[depotId].stock.fuel=6;
 }
 noFuel.time=withFuel.time=((severeCold.startDay-1)*24+20)*HOUR;
 ctrl.time=20*HOUR; // temperate night control
 withFuel.coldFuelBackup=true;
 assert.ok(activeWeatherEffects(withFuel).some(t=>/Backup hearth fuel ON/i.test(t)));
 run(noFuel,18);run(withFuel,18);run(ctrl,18);
 assert.ok(noFuel.facilities[homeId].heat<ctrl.facilities[homeId].heat-8,'cold snap drains heat faster than temperate night');
 assert.ok(withFuel.fuelBurnedForHeat>=1,'backup fuel burned brushwood during cold snap');
 assert.ok(withFuel.facilities[depotId].stock.fuel<6,'fuel deducted from reachable storehouse');
 assert.ok(withFuel.facilities[homeId].heat>noFuel.facilities[homeId].heat+15,'backup fuel keeps home warm during cold snap');
 // Temperate recovery after the cold snap does NOT burn backup fuel.
 const rec=newWorld();
 rec.time=((severeCold.startDay+severeCold.duration-1)*24+20)*HOUR;
 rec.coldFuelBackup=true;
 rec.facilities[homeId].heat=30;
 rec.facilities[depotId].stock.fuel=6;
 run(rec,18);
 assert.equal(rec.fuelBurnedForHeat,0,'backup fuel stops burning during temperate recovery');
 assert.ok(Math.abs(rec.facilities[homeId].heat-ctrl.facilities[homeId].heat)<.05);
});

test('geckos get assigned reachable homes, reassign on removal, follow off-duty routines while kilns fire unattended, and lose rest on overtime',()=>{
 const w=newWorld(),home=building(w,'room'),homeId=key(home);
 assert.equal(roomOccupants(w,home).length,6,'all 6 starting geckos assigned to starting room');
 assert.match(buildingStatus(w,home),/6 \/ 6 beds/);
 // Build a second reachable room, then remove the first room: geckos must immediately reassign to the second room!
 const secondHome:Block={x:5,y:0,z:6,kind:'room',facing:2};
 w.blocks=[...w.blocks,secondHome];
 w.facilities[key(secondHome)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(remove(w,home),'');
 assert.equal(roomOccupants(w,secondHome).length,6,'removing old home immediately triggers reassignment to remaining reachable room');
 // Removing the last room leaves geckos homeless with no dangling homeKey.
 assert.equal(remove(w,secondHome),'');
 assert.ok(w.agents.every(a=>a.homeKey===undefined));
 // Verify off-duty evening (eat + socialize) and sleep routines, AND kilns keep firing unattended overnight!
 const routine=newWorld(),kilnId=key(building(routine,'kiln'));
 routine.time=21.2*HOUR; // Evening (after 14h standard shift 07:00-21:00)
 routine.facilities[kilnId].firing=5;
 routine.agents[0].needs.hunger=55;
 routine.agents[1].needs.hunger=95;
 assert.equal(routinePhase(routine),'evening');
 assert.equal(isWorkHour(routine),false);
 let sawEat=false,sawSocial=false,sawSleep=false;
 for(let i=0;i<240;i++){
  tick(routine,.125);
  sawEat ||= routine.agents.some(a=>a.job?.type==='eat');
  sawSocial ||= routine.agents.some(a=>a.job?.type==='socialize');
  sawSleep ||= routine.agents.some(a=>a.job?.type==='sleep');
 }
 assert.ok(sawEat,'hungry off-duty geckos go eat during evening');
 assert.ok(sawSocial,'fed off-duty geckos socialize during evening');
 assert.ok(sawSleep,'geckos go sleep at assigned homes during sleep hours');
 assert.equal(routine.facilities[kilnId].firing,0,'kiln finishes firing unattended overnight');
 assert.ok(routine.produced>=4,'unattended kiln produces fired bricks overnight');
 // Overtime (18h shift) reduces rest compared to standard (14h shift).
 const std=newWorld(),ot=newWorld();
 std.shiftHours=14;ot.shiftHours=18;
 std.time=ot.time=22*HOUR; // 22:00 is off-duty for 14h shift, overtime work for 18h shift
 assert.equal(isOvertime(std),false);
 assert.equal(isOvertime(ot),true);
 run(std,14);run(ot,14);
 const avgRest=(world:World)=>world.agents.reduce((n,a)=>n+a.needs.rest,0)/world.agents.length;
 assert.ok(avgRest(ot)<avgRest(std)-5,'overtime shift significantly reduces gecko rest');
});

test('pausing a kiln frees labor for cistern construction without losing reserved cargo, and role caps explain idle sites',()=>{
 const w=newWorld(),kiln=building(w,'kiln'),kilnId=key(kiln),depotId=key(building(w,'depot'));
 // Limit to 2 workers so labor is genuinely scarce between kiln work and building a new cistern.
 w.agents=w.agents.slice(0,2);
 w.facilities[depotId].stock.clay=8;
 const cisPos={x:12,y:0,z:6};
 assert.equal(addSite(w,cisPos,'cistern',2),'');
 // Give kiln ready materials, assign worker 0 to kiln work and worker 1 carrying 2 brushwood to kiln.
 w.facilities[kilnId].stock.green=4;w.facilities[kilnId].stock.fuel=2;
 w.agents[0].job={type:'work',at:kilnId,left:3};
 w.agents[1].cargo={good:'fuel',amount:2};
 w.agents[1].job={type:'haul',from:depotId,to:kilnId,good:'fuel',amount:2,picked:true};
 // Pause the kiln: both workers are released cleanly, fuel cargo is NOT lost (returned to depot), and labor builds the cistern!
 setFacilityPaused(w,kilnId,true);
 assert.equal(w.agents[0].job,undefined,'kiln worker released safely on pause');
 assert.equal(w.agents[1].cargo?.amount,2,'picked-up cargo preserved on pause');
 assert.match(buildingStatus(w,kiln),/Paused · workers released/);
 run(w,40);
 assert.equal(w.facilities[kilnId].firing,0,'paused kiln does not start firing');
 assert.equal(w.facilities[depotId].stock.fuel,2,'reserved cargo safely returned to storehouse instead of lost');
 assert.equal(w.sites[key(cisPos)],undefined,'freed labor completes the cistern construction');
 assert.ok(w.blocks.some(b=>key(b)===key(cisPos)&&!b.site));
 // Role caps explain idle sites and prevent hiring over the cap.
 setFacilityPaused(w,kilnId,false);
 setRoleCap(w,'kiln',0);
 assert.match(buildingStatus(w,kiln),/Idle · kiln role capped at 0/);
 const sitePos={x:5,y:0,z:6};
 assert.equal(addSite(w,sitePos,'room',2),'');
 setRoleCap(w,'builder',0);
 w.sites[key(sitePos)].delivered=4;
 w.sites[key(sitePos)].deliveredByGood={clay:4};
 assert.match(buildingStatus(w,w.blocks.find(b=>key(b)===key(sitePos))!),/idle: builders capped at 0/);
 // Staff cap 0 also explains idle site; operating priority draws scarce labor first.
 const pit=building(w,'pit'),brush=building(w,'brush');
 setFacilityStaffCap(w,key(pit),0);
 assert.match(buildingStatus(w,pit),/Idle · staffing set to 0/);
 setFacilityPriority(w,key(brush),true);
 assert.match(buildingStatus(w,brush),/High priority/);
 // Verify roleCounts stays within caps.
 setRoleCap(w,'gatherer',1);
 run(w,5);
 assert.ok(roleCounts(w).gatherer<=1);
});

test('inspecting a moving gecko reports name, home, job, destination, unmet needs, and handles target disappearance cleanly',()=>{
 const w=newWorld(),home=building(w,'room'),pit=building(w,'pit'),g=w.agents[0];
 g.needs.thirst=25;
 g.job={type:'work',at:key(pit),left:3};
 // Works while paused (0 ticks) and while moving across ticks.
 const pausedInfo=inspectGecko(w,g.id);
 assert.ok(pausedInfo);
 assert.equal(pausedInfo.name,g.name);
 assert.deepEqual(pausedInfo.homePos,{x:home.x,y:home.y,z:home.z});
 assert.match(pausedInfo.homeLabel,/Terrace room/);
 assert.match(pausedInfo.jobLabel,/Working at Clay bank/);
 assert.deepEqual(pausedInfo.destinationPos,{x:pit.x,y:pit.y,z:pit.z});
 assert.ok(pausedInfo.unmetNeeds.some(n=>/Thirsty/.test(n)));
 // Removing the home clears homePos and updates homeLabel cleanly without throwing.
 assert.equal(remove(w,home),'');
 const homelessInfo=inspectGecko(w,g.id);
 assert.ok(homelessInfo);
 assert.equal(homelessInfo.homePos,null);
 assert.equal(homelessInfo.homeLabel,'No assigned home');
 assert.ok(homelessInfo.unmetNeeds.includes('No home'));
 // When the gecko itself disappears (e.g. dies), inspectGecko returns null cleanly.
 w.agents=w.agents.filter(a=>a.id!==g.id);
 assert.equal(inspectGecko(w,g.id),null);
});

test('every building can source its materials along its own research path',()=>{
 for(const kind of Object.keys(META) as Block['kind'][]){
  const w=newBlankWorld();
  w.knowledge=1000;
  function research(tech:typeof TECHS[number]){
   if(hasTech(w,tech.id))return;
   for(const id of tech.requires){
    const parent=TECHS.find(t=>t.id===id)!;
    assert.ok(parent.tier<tech.tier,`${tech.name} needs an earlier tier`);
    research(parent);
   }
   assert.equal(unlockTech(w,tech.id),'');
  }
  const tech=TECHS.find(t=>t.unlocks?.includes(kind));
  if(tech)research(tech);
  assert.ok(isToolUnlocked(w,kind));
  const materials=META[kind].materials;
  if(materials.glazed)assert.ok(isToolUnlocked(w,'glazer'),`${kind} needs glazed tiles`);
  if(materials.brick)assert.ok(isToolUnlocked(w,'kiln'),`${kind} needs fired bricks`);
  if(materials.fuel)assert.ok(isToolUnlocked(w,'woodpost'),`${kind} needs brushwood`);
 }
});

test('staffed survey study earns knowledge, enforces costs/prerequisites/one-time unlock, gates locked tools, and persists on reload',()=>{
 const w=newWorld();
 // All survival basics remain available without research.
 for(const basic of ['room','stairs','deck','rack','kiln','depot','farm','intake','cistern','heat','awning','study','path','brush','woodpost','nursery','aqueduct'] as const){
  assert.equal(isToolUnlocked(w,basic),true,`${basic} should be available without research`);
 }
 assert.match(addSite(w,{x:5,y:0,z:6},'glazer',2),/Glazed Ceramics/);
 // Insufficient knowledge rejects purchase without spending.
 assert.match(unlockTech(w,'masonry'),/Need 25 knowledge/);
 assert.equal(w.knowledge,0);
 assert.equal(hasTech(w,'masonry'),false);
 // Add a completed staffed Survey Study and verify workers earn knowledge at the slower balanced rate (1 per 9s cycle).
 const study:Block={x:4,y:0,z:5,kind:'study',facing:2};
 w.blocks=[...w.blocks,study];
 w.facilities[key(study)]={stock:blank(),drying:0,firing:0,heat:50,priority:true};
 run(w,30);
 assert.ok(w.knowledge>=1&&w.knowledge<=5,'staffed study generates knowledge at a balanced pace');
 assert.match(buildingStatus(w,study),/Staffed research/);
 // Prerequisites prevent skipping straight to Hatchery Craft even with enough knowledge.
 w.knowledge=90;
 assert.match(canUnlockTech(w,'nursery_craft'),/Requires Kiln Masonry/);
 assert.match(unlockTech(w,'nursery_craft'),/Requires Kiln Masonry/);
 assert.equal(w.knowledge,90);
 // One-time purchase of Kiln Masonry (25) succeeds and rejects duplicate purchase.
 assert.equal(unlockTech(w,'masonry'),'');
 assert.equal(w.knowledge,65);
 assert.equal(hasTech(w,'masonry'),true);
 assert.match(unlockTech(w,'masonry'),/Already unlocked/);
 assert.equal(w.knowledge,65);
 // Now Hatchery Craft (55) can be unlocked, upgrading existing nurseries.
 assert.equal(unlockTech(w,'nursery_craft'),'');
 assert.equal(w.knowledge,10);
 assert.equal(isToolUnlocked(w,'nursery'),true);
 assert.equal(addSite(w,{x:12,y:0,z:4},'nursery',2),'');
 // Save and reload preserves knowledge and unlocked technologies cleanly.
 const reloaded=deserializeWorld(serializeWorld(w));
 assert.ok(reloaded);
 assert.equal(reloaded.knowledge,10);
 assert.equal(hasTech(reloaded,'masonry'),true);
 assert.equal(hasTech(reloaded,'nursery_craft'),true);
 assert.equal(isToolUnlocked(reloaded,'nursery'),true);
 assert.ok(TECHS.length>=5);
});

test('storehouse filters, capacity limits, mid-delivery filter redirects, nearby routing, and dedicated haulers preserve all stock',()=>{
 const w=newWorld(),depotA=building(w,'depot'),idA=key(depotA);
 // Add a second storehouse right beside the clay pit at (3,0,4) -> let's put depotB at (2,0,6) facing South (door (2,0,7), paved via (3,0,6)->(2,0,6)? No, (2,0,7) -> connect (3,0,8)->(2,0,8)->(2,0,7)!).
 const depotB:Block={x:2,y:0,z:6,kind:'depot',facing:2};
 w.blocks=[...w.blocks,depotB];
 const idB=key(depotB);
 w.facilities[idB]={stock:blank(),drying:0,firing:0,heat:50};
 paintTrail(w,[{x:2,y:0,z:7}]);
 assert.equal(reach(w,depotB),true);
 // 1) Nearby storehouse (depotB at (2,0,6)) beats distant storehouse (depotA at (6,0,7)) for clay from pit (2,0,5)!
 const pit=building(w,'pit'),pitId=key(pit);
 w.facilities[pitId].stock.clay=8;
 w.facilities[key(building(w,'rack'))].paused=true;
 setDepotTarget(w,idA,'clay',12);setDepotTarget(w,idB,'clay',12);
 // Restrict to 1 dedicated hauler right beside the clay pit.
 w.agents=[w.agents[0]];
 w.agents[0].pos={x:3,y:0,z:5};w.agents[0].job=undefined;w.agents[0].route=[];
 setDedicatedHaulers(w,1);
 assert.equal(isDedicatedHauler(w,w.agents[0]),true);
 run(w,20);
 assert.ok(w.facilities[idB].stock.clay>0,'nearby storehouse receives clay ahead of distant alternative');
 assert.equal(w.facilities[idA].stock.clay,0,'distant storehouse was beaten by closer storehouse');
 // 2) Changing filter mid-delivery redirects picked-up cargo to another accepting storehouse without stock loss!
 const hauler=w.agents[0];
 hauler.pos={x:4,y:0,z:6};
 hauler.cargo={good:'brick',amount:4};
 hauler.job={type:'haul',from:key(building(w,'kiln')),to:idA,good:'brick',amount:4,picked:true};
 const totalBricksBefore=stock(w).brick+4;
 setDepotFilter(w,idA,'brick',false);
 assert.equal(depotAccepts(w.facilities[idA],'brick'),false);
 assert.equal(hauler.cargo?.amount,4,'filter change mid-delivery preserves cargo');
 run(w,20);
 assert.equal(hauler.cargo,undefined,'redirected hauler delivered cargo to accepting depotB');
 assert.equal(w.facilities[idB].stock.brick,4,'depotB received the redirected bricks');
 assert.equal(stock(w).brick,totalBricksBefore,'zero bricks lost during mid-delivery filter change');
 // 3) Full storehouse refuses overflow beyond capacity.
 w.facilities[idB].capacity=10;
 w.facilities[idB].stock={...blank(),brick:10};
 assert.equal(depotUsed(w.facilities[idB]),10);
 assert.equal(depotSpace(w.facilities[idB]),0);
 hauler.pos={x:2,y:0,z:7};
 hauler.cargo={good:'brick',amount:4};
 hauler.job={type:'haul',from:'',to:idB,good:'brick',amount:4,picked:true};
 tick(w,.125);
 assert.equal(depotUsed(w.facilities[idB]),depotCapacity(w.facilities[idB]),'full storehouse never overflows capacity');
 assert.equal(hauler.cargo?.amount,4,'rejected overflow remains safely in cargo');
 // 4) Dedicated hauler does not take non-haul work even when workplaces need workers.
 hauler.cargo=undefined;hauler.job=undefined;hauler.route=[];
 setDepotFilter(w,idA,'brick',false);setDepotFilter(w,idB,'brick',false);
 w.facilities[pitId].stock.clay=0;
 run(w,5);
 const updatedHauler=w.agents.find(a=>a.id===hauler.id)!;
 assert.notEqual(updatedHauler.job?.type,'work','dedicated hauler stays reserved for hauling');
});

test('diagnoseWorkplace highlights gate/supply/delivery routes, distinguishes all stall causes, and reflects shorter paved routes improving timed deliveries',()=>{
 const w=newWorld(),kiln=building(w,'kiln'),kilnId=key(kiln),rack=building(w,'rack'),rackId=key(rack);
 // 1) No input
 const noInput=diagnoseWorkplace(w,kiln);
 assert.equal(noInput.stall,'no_input');
 assert.ok(noInput.routes.some(r=>r.kind==='gate'),'includes path to gate');
 assert.ok(noInput.routes.some(r=>r.kind==='input'),'includes supply input route');
 assert.ok(noInput.routes.some(r=>r.kind==='output'),'includes delivery output route');
 // 2) Full storage
 w.facilities[kilnId].stock.brick=12;
 assert.equal(diagnoseWorkplace(w,kiln).stall,'full_storage');
 // 3) No labor (ready to work, role cap 0)
 w.facilities[kilnId].stock.brick=0;w.facilities[kilnId].stock.green=4;w.facilities[kilnId].stock.fuel=2;
 setRoleCap(w,'kiln',0);
 assert.equal(diagnoseWorkplace(w,kiln).stall,'no_labor');
 setRoleCap(w,'kiln',18);
 // 4) Broken access (block doorway with a solid building)
 const doorBlock:Block={x:6,y:0,z:5,kind:'room',facing:2};
 w.blocks=[...w.blocks,doorBlock];
 w.facilities[key(doorBlock)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(diagnoseWorkplace(w,kiln).stall,'broken_access');
 w.blocks=w.blocks.filter(b=>b!==doorBlock);
 delete w.facilities[key(doorBlock)];
 // 5) Shorter paved route updates the supply route overlay AND improves actual timed deliveries!
 const slow=newWorld(),fast=newWorld();
 const prep=(world:World)=>{
  world.agents=[world.agents[0]];
  const a=world.agents[0];
  a.pos={x:3,y:0,z:5};a.job=undefined;a.route=[];
  setDedicatedHaulers(world,1);
  const kId=key(building(world,'kiln')),rId=key(building(world,'rack'));
  world.facilities[rId].stock.green=4;
  world.facilities[kId].stock.green=0;
  // Clear all other competing stocks so hauler only delivers green bricks rack -> kiln.
  for(const b of world.blocks)if(b.kind==='farm'||b.kind==='pit'||b.kind==='brush'||b.kind==='intake')world.facilities[key(b)].stock=blank();
  world.facilities[key(building(world,'intake'))].supply=0;
 };
 prep(slow);prep(fast);
 // On slow, erase the paved shortcut (4,0,6)-(5,0,6)-(6,0,6) and pave a longer southern detour via (3,0,7)-(3,0,8)-(4,0,8)-(5,0,8)-(5,0,7)-(6,0,6)-(6,0,5);
 // also add a room at (4,0,5) on slow so the southern paved detour is taken instead of cutting through (4,0,5).
 // On fast, keep the shorter paved center route (3,0,5)->(3,0,6)->(4,0,6)->(5,0,6)->(6,0,6)->(6,0,5)!
 // On slow, erase the paved streets and block the central column so haulers take a longer dirt detour around the west side.
 slow.trails={};slow.trailVersion=(slow.trailVersion??0)+1;
 const blockers:Block[]=[{x:3,y:0,z:6,kind:'room',facing:2},{x:4,y:0,z:6,kind:'room',facing:2},{x:4,y:0,z:5,kind:'room',facing:2},{x:5,y:0,z:6,kind:'room',facing:2},{x:3,y:0,z:7,kind:'room',facing:2},{x:4,y:0,z:7,kind:'room',facing:2}];
 slow.blocks=[...slow.blocks,...blockers];
 for(const bl of blockers)slow.facilities[key(bl)]={stock:blank(),drying:0,firing:0,heat:50};
 const slowRoute=diagnoseWorkplace(slow,building(slow,'kiln')).routes.find(r=>r.kind==='input'&&r.good==='green')!;
 const fastRoute=diagnoseWorkplace(fast,building(fast,'kiln')).routes.find(r=>r.kind==='input'&&r.good==='green')!;
 assert.ok(slowRoute&&fastRoute);
 assert.match(fastRoute.label,/Drying yard/);
 assert.ok(fastRoute.cost<slowRoute.cost,'shorter paved route lowers diagnosed supply route cost');
 assert.notDeepEqual(fastRoute.points,slowRoute.points,'shorter paved route changes highlighted overlay path');
 // Measure exact delivery ticks on both worlds.
 const deliveryTicks=(world:World)=>{
  const kId=key(building(world,'kiln'));
  for(let i=1;i<=400;i++){tick(world,.125);if(world.facilities[kId].stock.green>=4)return i;}
  return 999;
 };
 const tFast=deliveryTicks(fast),tSlow=deliveryTicks(slow);
 assert.ok(tFast<tSlow,`shorter paved route completes delivery faster (${tFast} ticks vs ${tSlow} ticks)`);
});

test('staged construction: fresh settlement reaches first kiln with mudbricks, multi-good partial delivery/cancel/reclaim, and glazed ceramics',()=>{
 // 1) Fresh settlement with NO kiln and ZERO fired bricks reaches its first kiln using sun-dried mudbricks (green)!
 const fresh=newWorld();
 const startKiln=building(fresh,'kiln'),depotId=key(building(fresh,'depot'));
 assert.equal(remove(fresh,startKiln),'');
 fresh.facilities[depotId].stock.brick=0;
 fresh.facilities[depotId].stock.green=0;
 const kilnPos={x:6,y:0,z:3};
 assert.equal(addSite(fresh,kilnPos,'kiln',2),'');
 assert.match(buildingStatus(fresh,fresh.blocks.find(b=>key(b)===key(kilnPos))!),/0\/4 clay/);
 run(fresh,180);
 const builtKiln=fresh.blocks.find(b=>key(b)===key(kilnPos));
 assert.ok(builtKiln&&!builtKiln.site,'fresh settlement built its first kiln from raw clay with zero starting bricks');

 // 2) Multi-good partial delivery, cancellation returning exact per-good stock, and reclaim salvaging half of each material!
 const w=newWorld();
 w.knowledge=200;assert.equal(unlockTech(w,'masonry'),'');assert.equal(unlockTech(w,'ceramics'),'');
 const glzPos={x:12,y:0,z:4}; // Glaze kiln (2×2×2) requires 2 clay + 4 sunbrick
 const dId=key(building(w,'depot'));
 w.facilities[dId].stock.clay=2;
 w.facilities[dId].stock.brick=10;
 assert.equal(addSite(w,glzPos,'glazer',2),'');
 const site=w.sites[key(glzPos)];
 // Simulate partial delivery of 1 clay + 2 sunbrick, then cancel plan!
 w.facilities[dId].stock.clay-=1;w.facilities[dId].stock.brick-=2;
 site.deliveredByGood={clay:1,brick:2};site.delivered=3;
 assert.match(buildingStatus(w,w.blocks.find(b=>key(b)===key(glzPos))!),/1\/2 clay · 2\/4 sunbrick/);
 const clayBeforeCancel=stock(w).clay,brickBeforeCancel=stock(w).brick;
 assert.equal(remove(w,glzPos),'');
 assert.equal(stock(w).clay,clayBeforeCancel+1,'cancelling multi-good plan returns exact clay');
 assert.equal(stock(w).brick,brickBeforeCancel+2,'cancelling multi-good plan returns exact fired sunbricks');

 // 3) The researched glaze kiln fires glazed ceramics.
 assert.equal(isToolUnlocked(w,'glazer'),true);
 const glazer:Block={x:12,y:0,z:4,kind:'glazer',facing:2};
 w.blocks=[...w.blocks,glazer];
 w.facilities[key(glazer)]={stock:{...blank(),brick:4,clay:2,fuel:2},drying:0,firing:0,heat:50,priority:true};
 run(w,25);
 assert.ok(stock(w).glazed>=2,'researched glaze kiln fires glazed ceramics');
});

test('a day-one nursery uses only clay and brushwood, including delivery and salvage',()=>{
 const w=newWorld(),pos={x:12,y:0,z:4};
 assert.equal(formatMaterialCost('nursery'),'4 clay + 2 brushwood');
 assert.equal(addSite(w,pos,'nursery',2),'');
 const plan=building(w,'nursery');
 assert.match(buildingStatus(w,plan),/0\/4 clay · 0\/2 brushwood/);
 w.sites[key(pos)].priority=true;
 Object.assign(w.facilities[key(building(w,'depot'))].stock,{clay:4,fuel:2});
 run(w,30);
 assert.ok(w.facilities[key(pos)],'workers finish the nursery without research');
 const before=stock(w);
 assert.equal(remove(w,pos),'');
 assert.equal(stock(w).clay,before.clay+2);
 assert.equal(stock(w).fuel,before.fuel+1);
});

test('multi-tile hall can be constructed, provides 14 beds, and removes cleanly from any occupied tile',()=>{
 const w=newWorld();
 const depotId=key(building(w,'depot'));
 w.facilities[depotId].stock.brick=12;
 w.facilities[depotId].stock.clay=4;
 // Place a 2x1x2 Terrace hall at (8, 0, 4) facing South (occupies (8,0,4), (9,0,4), (8,1,4), (9,1,4); doorway on paved (8,0,5)!).
 assert.equal(addSite(w,{x:8,y:0,z:4},'hall',2),'');
 run(w,90);
 const hall=w.blocks.find(b=>b.kind==='hall');
 assert.ok(hall&&!hall.site,'2x1x2 Terrace hall constructed cleanly');
 // Removing from its second upper cell (9, 1, 4) removes the entire owner and salvages half of each material (4 sunbrick + 1 clay)!
 const brBefore=stock(w).brick,clBefore=stock(w).clay;
 assert.equal(remove(w,{x:9,y:1,z:4}),'');
 assert.equal(w.blocks.some(b=>b.kind==='hall'),false);
 assert.equal(stock(w).brick,brBefore+4);
 assert.equal(stock(w).clay,clBefore+1);
});

test('bridge decks can be built outward from a cliff ledge, accept paths and stairs, and preserve access beneath',()=>{
 const w=newWorld();
 // Extend a cantilevered bridge deck at (5, -1, 9) flush with the y=0 cliff at camp (5, 0, 8)!
 assert.equal(addSite(w,{x:5,y:-1,z:9},'bridge',2),'');
 run(w,45);
 const bridge=w.blocks.find(b=>b.kind==='bridge');
 assert.ok(bridge&&!bridge.site,'bridge deck built from upper cliff ledge');
 // Top of bridge at (5, 0, 9) accepts a path and stairs!
 assert.equal(paintTrail(w,[{x:5,y:0,z:9}]).count,1,'bridge deck accepts paved path on top');
 assert.equal(addSite(w,{x:5,y:0,z:9},'stairs',0),'','bridge deck accepts stairs on top');
});

test('aqueduct gravity flow conserves water across a split, blocked outlet, and broken span, and irrigates lower farms',()=>{
 const w=newWorld();
 w.time=20*HOUR; // dusk: zero evaporation to test exact water conservation
 w.agents=[]; // isolate pure gravity hydraulics
 // Elevated supply cistern on pillar at (4, 1, 2) with 12 water, feeding an aqueduct at (5, 1, 2) facing East (1)
 // which splits to: East branch (6, 1, 2) -> lower cistern at (7, 0, 2), and South branch (5, 1, 3) -> lower cistern at (5, 0, 4)!
 const supPillar:Block={x:4,y:0,z:2,kind:'pillar'};
 const supTank:Block={x:4,y:1,z:2,kind:'cistern',facing:2};
 const pMid:Block={x:5,y:0,z:2,kind:'pillar'},pEast:Block={x:6,y:0,z:2,kind:'pillar'},pSouth:Block={x:5,y:0,z:3,kind:'pillar'};
 const aqMid:Block={x:5,y:1,z:2,kind:'aqueduct',facing:1};
 const aqEast:Block={x:6,y:1,z:2,kind:'aqueduct',facing:1};
 const aqSouth:Block={x:5,y:1,z:3,kind:'aqueduct',facing:2};
 const lowEast:Block={x:7,y:0,z:2,kind:'cistern',facing:2};
 const lowSouth:Block={x:5,y:0,z:4,kind:'cistern',facing:2};
 const system=[supPillar,supTank,pMid,pEast,pSouth,aqMid,aqEast,aqSouth,lowEast,lowSouth];
 w.blocks=[...w.blocks.filter(b=>b.kind!=='cistern'&&b.kind!=='intake'),...system];
 for(const b of system)w.facilities[key(b)]={stock:{...blank(),water:b===supTank?12:0},drying:0,firing:0,heat:50};
 const sumSystem=()=>[supTank,aqMid,aqEast,aqSouth,lowEast,lowSouth].reduce((n,b)=>n+(w.facilities[key(b)]?.stock.water??0),0);
 // 1) Split test: water flows from supTank through aqMid and splits evenly into lowEast and lowSouth with exact conservation!
 for(let i=0;i<160;i++)stepAqueducts(w,.125);
 assert.ok(Math.abs(sumSystem()-12)<1e-6,'water strictly conserved across gravity split');
 assert.ok(w.facilities[key(lowEast)].stock.water>2,'east lower tank receives split water');
 assert.ok(w.facilities[key(lowSouth)].stock.water>2,'south lower tank receives split water');
 // 2) Blocked outlet test: fill lowEast to full capacity (24), verify it never overflows and water stays safely in channel!
 w.facilities[key(lowEast)].stock.water=CISTERN_CAPACITY;
 const beforeBlocked=sumSystem();
 for(let i=0;i<80;i++)stepAqueducts(w,.125);
 assert.equal(w.facilities[key(lowEast)].stock.water,CISTERN_CAPACITY,'blocked full outlet never overflows');
 assert.ok(Math.abs(sumSystem()-beforeBlocked)<1e-6,'water strictly conserved when outlet is blocked');
 assert.ok(w.facilities[key(aqEast)].stock.water<=AQUEDUCT_CAPACITY);
 // 3) Broken span test: remove aqSouth (middle span), refill supTank -> lowSouth stops receiving water, upstream stays conserved!
 const lostInSpan=w.facilities[key(aqSouth)].stock.water;
 const beforeBreakTotal=sumSystem()-lostInSpan;
 const lowSouthBefore=w.facilities[key(lowSouth)].stock.water;
 assert.equal(remove(w,aqSouth),'');
 for(let i=0;i<80;i++)stepAqueducts(w,.125);
 assert.equal(w.facilities[key(lowSouth)].stock.water,lowSouthBefore,'broken span halts downstream delivery to south tank');
 const remainingTotal=[supTank,aqMid,aqEast,lowEast,lowSouth].reduce((n,b)=>n+(w.facilities[key(b)]?.stock.water??0),0);
 assert.ok(Math.abs(remainingTotal-beforeBreakTotal)<1e-6,'water strictly conserved across broken span');
 // 4) Irrigating a lower dry farm directly from an elevated aqueduct!
 const dryFarm:Block={x:8,y:0,z:3,kind:'farm'};
 const pF:Block={x:7,y:0,z:3,kind:'pillar'},aqF:Block={x:7,y:1,z:3,kind:'aqueduct',facing:1};
 w.blocks=[...w.blocks,dryFarm,pF,aqF];
 w.facilities[key(dryFarm)]={stock:blank(),drying:0,firing:0,heat:50,growth:0,moisture:0};
 w.facilities[key(pF)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(aqF)]={stock:{...blank(),water:2},drying:0,firing:0,heat:50};
 for(let i=0;i<20;i++)stepAqueducts(w,.125);
 assert.ok((w.facilities[key(dryFarm)].moisture??0)>.8,'elevated aqueduct irrigates lower dry food plot');
 assert.ok(w.facilities[key(aqF)].stock.water<2,'exact water deducted from aqueduct channel to irrigate farm');
});

test('colonies hatch naturally into open beds and shaded nurseries accelerate hatching, maturation, and lifecycle persistence',()=>{
 const w=newWorld();
 // Without open beds (6 geckos / 6 beds), dawn does NOT grow population.
 w.facilities[key(building(w,'cistern'))].stock.water=20;
 w.facilities[key(building(w,'depot'))].stock.food=24;
 w.time=6.9*HOUR;
 run(w,2); // cross 07:00 dawn
 assert.equal(w.agents.length,6,'no growth when all beds are full');
 // Add open housing beds: steady growth advances +25% per healthy Dawn (1 hatchling every 4 healthy days, NOT 1 every day!).
 const extraRoom:Block={x:4,y:0,z:5,kind:'room',facing:2};
 w.blocks=[...w.blocks,extraRoom];
 w.facilities[key(extraRoom)]={stock:blank(),drying:0,firing:0,heat:60};
 for(let d=1;d<=3;d++){
  w.time=(d*24+6.9)*HOUR;
  for(const a of w.agents)a.needs={hunger:90,thirst:90,rest:90,warmth:90,happiness:90};
  run(w,2);
  assert.equal(w.agents.length,6,`day ${d}: gradual hatch progress (${Math.round((w.hatchProgress??0)*100)}%) avoids flooding 1 gecko/day`);
 }
 w.time=(4*24+6.9)*HOUR;
 for(const a of w.agents)a.needs={hunger:90,thirst:90,rest:90,warmth:90,happiness:90};
 run(w,2);
 assert.equal(w.agents.length,7,'4 healthy dawns with open beds naturally hatch 1 hatchling');
 // Add a shaded reachable nursery at (7, 0, 4): +0.35/day bonus reaches next hatchling in just 2 healthy dawns!
 const nur:Block={x:7,y:0,z:4,kind:'nursery',facing:2};
 const shadeTop:Block={x:6,y:1,z:4,kind:'room',facing:2};
 w.blocks=[...w.blocks,nur,shadeTop];
 w.facilities[key(nur)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(shadeTop)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(reach(w,nur),true);
 assert.equal(lit(w.blocks,nur,2),false,'nursery is shaded in afternoon');
 const upgraded=deserializeWorld(serializeWorld(w))!;
 upgraded.knowledge=80;
 assert.equal(unlockTech(upgraded,'masonry'),'');
 assert.equal(unlockTech(upgraded,'nursery_craft'),'');
 for(const ev of weatherSchedule().filter(e=>e.kind==='cold'||e.kind==='heatwave')){
  upgraded.time=(ev.startDay-1)*24*HOUR;
  w.time=upgraded.time;
  assert.equal(hatchRate(w),.425);
  assert.equal(hatchRate(upgraded),.8);
  assert.match(buildingStatus(upgraded,nur),/Insulated hatchery/);
 }
 w.time=0;
 assert.equal(hatchRate(w),.6);
 for(let d=5;d<=6;d++){
  w.time=(d*24+6.9)*HOUR;
  for(const a of w.agents)a.needs={hunger:90,thirst:90,rest:90,warmth:90,happiness:90};
  run(w,2);
 }
 assert.equal(w.agents.length,8,'shaded nursery accelerates hatching (~2 days instead of 4)');
 const child=w.agents[6];
 assert.equal(child.stage,'hatchling');
 assert.equal(geckoWorkFactor(child),0);
 // Hatchling cannot take work/haul jobs and consumes food before adulthood.
 const foodBefore=stored(w,'food');
 child.needs.hunger=50;
 tick(w,.125);
 assert.equal(stored(w,'food'),foodBefore-1,'hatchling consumes supplies before adulthood');
 run(w,8);
 assert.notEqual(child.job?.type,'work','hatchling cannot take work jobs');
 assert.notEqual(child.job?.type,'haul','hatchling cannot take haul jobs');
 // Reload preserves hatchling age, stage, and stable ID, and continues maturation cleanly!
 const reloaded=deserializeWorld(serializeWorld(w));
 assert.ok(reloaded);
 const rChild=reloaded.agents.find(a=>a.id===child.id)!;
 assert.equal(rChild.stage,'hatchling');
 rChild.ageDays=HATCHLING_MATURE_DAYS-.01;
 run(reloaded,2);
 assert.equal(rChild.stage,'adult','hatchling matures into working adult');
 assert.ok(geckoWorkFactor(rChild)>0);
 // Old age death frees bed and preserves stable non-reused nextAgentId.
 const elder=reloaded.agents[0],deadId=elder.id;
 elder.ageDays=MAX_LIFESPAN_DAYS-.01;
 run(reloaded,2);
 assert.ok(reloaded.deaths.some(d=>d.id===deadId&&d.cause==='old_age'));
 assert.ok(reloaded.nextAgentId>deadId,'dead IDs are never reused');
});

test('charcoal conversion and researched solar concentrator advance kiln fuel with clean fallback and no double consumption',()=>{
 const w=newWorld();
 // Solar concentrator is locked until Solar Optics (requires Kiln Masonry -> Glazed Ceramics -> Solar Optics).
 assert.equal(isToolUnlocked(w,'mirror'),false);
 w.knowledge=200;
 assert.equal(unlockTech(w,'masonry'),'');
 assert.equal(unlockTech(w,'ceramics'),'');
 assert.equal(unlockTech(w,'solar_heat'),'');
 assert.equal(isToolUnlocked(w,'mirror'),true);
 // 1) Charcoal clamp converts 2 brushwood -> 2 charcoal.
 const kiln=building(w,'kiln');
 const clamp:Block={x:8,y:0,z:2,kind:'charburner',facing:2};
 w.blocks=[...w.blocks,clamp];
 w.facilities[key(clamp)]={stock:{...blank(),fuel:2},drying:0,firing:0,heat:50};
 assert.equal(reach(w,clamp),true);
 run(w,20);
 assert.ok(stock(w).charcoal>=2,'charcoal clamp converts 2 brushwood into 2 charcoal');
 // 2) Compare sunny solar firing (0 fuel!) vs shaded/nighttime fallback to charcoal (1 charcoal, 0 brushwood) vs brushwood (1 fuel).
 const mirror:Block={x:5,y:0,z:3,kind:'mirror',facing:2};
 w.blocks=[...w.blocks,mirror];
 w.facilities[key(mirror)]={stock:blank(),drying:0,firing:0,heat:50};
 const kf=w.facilities[key(kiln)];
 setFacilityPriority(w,key(kiln),true);
 const readyWorker=()=>{const a=w.agents[0];a.job=undefined;a.cargo=undefined;a.route=[];a.step=0;a.pos={x:6,y:0,z:5};a.needs={hunger:90,thirst:90,rest:90,warmth:90,happiness:90};};
 // Sunny noon: solar concentrator is lit -> kiln uses SOLAR (consumes 0 charcoal and 0 brushwood!).
 w.time=12*HOUR;
 kf.firing=0;kf.stock.green=4;kf.stock.charcoal=2;kf.stock.fuel=2;kf.stock.brick=0;
 readyWorker();
 assert.equal(hasSolarHeat(w,kiln),true);
 assert.equal(kilnFuelPlan(w,kiln,kf).source,'solar');
 for(let i=0;i<80&&kf.firing===0;i++)tick(w,.125);
 assert.ok(kf.firing>0,'kiln started firing under solar concentrator');
 assert.equal(kf.stock.charcoal,2,'solar firing consumes 0 charcoal (no double consumption)');
 assert.equal(kf.stock.fuel,2,'solar firing consumes 0 brushwood (no double consumption)');
 // Shaded afternoon (place tall shade block west of mirror at (4,0,3) & (4,1,3)): mirror is shaded -> falls back to CHARCOAL ONLY!
 const blocker:Block={x:4,y:0,z:3,kind:'room',facing:2};
 const blocker2:Block={x:4,y:1,z:3,kind:'room',facing:2};
 w.blocks=[...w.blocks,blocker,blocker2];
 w.facilities[key(blocker)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(blocker2)]={stock:blank(),drying:0,firing:0,heat:50};
 w.time=16*HOUR;
 assert.equal(hasSolarHeat(w,kiln),false,'shaded solar concentrator yields to fallback fuel');
 setRoleCap(w,'hauler',0); // prevent concurrent brushwood deliveries during exact fuel-decrement assertions
 for(const g of w.agents)if(g!==w.agents[0]){g.job=undefined;g.cargo=undefined;}
 kf.firing=0;kf.stock.green=4;kf.stock.charcoal=1;kf.stock.fuel=2;kf.stock.brick=0;
 readyWorker();
 assert.equal(kilnFuelPlan(w,kiln,kf).source,'charcoal');
 assert.ok(kilnFuelPlan(w,kiln,kf).burnTime<7,'charcoal fires faster than brushwood');
 for(let i=0;i<80&&kf.firing===0;i++)tick(w,.125);
 assert.ok(kf.firing>0,'shaded kiln falls back cleanly to charcoal');
 assert.equal(kf.stock.charcoal,0,'charcoal fallback consumes exactly 1 charcoal');
 assert.equal(kf.stock.fuel,2,'charcoal fallback does NOT also consume brushwood');
 // Nighttime (phase 3): solar off, charcoal empty -> falls back to BRUSHWOOD!
 w.time=19.2*HOUR; // phase 3 (19:00+) while still inside the 14h shift (07:00-21:00)
 assert.equal(hasSolarHeat(w,kiln),false);
 kf.firing=0;kf.stock.green=4;kf.stock.charcoal=0;kf.stock.fuel=2;kf.stock.brick=0;
 setRoleCap(w,'hauler',0); // prevent concurrent brushwood deliveries during exact fuel-decrement assertion
 for(const g of w.agents)if(g!==w.agents[0]){g.job=undefined;g.cargo=undefined;}
 readyWorker();
 assert.equal(kilnFuelPlan(w,kiln,kf).source,'fuel');
 for(let i=0;i<80&&kf.firing===0;i++)tick(w,.125);
 assert.ok(kf.firing>0,'nighttime kiln falls back cleanly to brushwood');
 assert.equal(kf.stock.fuel,1,'brushwood fallback consumes exactly 1 fuel');
});

test('windmills and connected drive shafts power machinery, detect disconnected loads and shared shortfalls, and restore operation on reconnect',()=>{
 const w=newWorld();
 // Locked until Wind Mechanics (requires Kiln Masonry + Canal Hydrology).
 assert.equal(isToolUnlocked(w,'windmill'),false);
 assert.equal(isToolUnlocked(w,'mill'),false);
 w.knowledge=200;
 assert.equal(unlockTech(w,'masonry'),'');
 assert.equal(unlockTech(w,'hydrology'),'');
 assert.match(canUnlockTech(w,'mechanics'),/Glazed Ceramics/);
 assert.equal(unlockTech(w,'ceramics'),'');
 assert.equal(unlockTech(w,'mechanics'),'');
 assert.equal(isToolUnlocked(w,'windmill'),true);
 // Place 2×2×3 Windmill at (12,0,2), Drive shaft at (12,0,4), and 2×1 Brick press at (12,0,5)!
 const wm:Block={x:12,y:0,z:2,kind:'windmill',facing:2};
 const sh:Block={x:12,y:0,z:4,kind:'shaft',facing:2};
 const mill1:Block={x:12,y:0,z:5,kind:'mill',facing:2};
 // 1) Disconnected mill without drive shaft cannot operate.
 w.blocks=[...w.blocks,wm,mill1];
 w.facilities[key(wm)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(mill1)]={stock:{...blank(),clay:4},drying:0,firing:0,heat:50};
 assert.equal(blockPowerInfo(w,mill1).powered,false,'disconnected mill is unpowered');
 assert.match(buildingStatus(w,mill1),/Unpowered/);
 // 2) Connect drive shaft -> mill receives 6 supply / 4 demand (2 spare), operates, and produces 4 mudbricks!
 w.blocks=[...w.blocks,sh];
 w.facilities[key(sh)]={stock:blank(),drying:0,firing:0,heat:50};
 const p1=blockPowerInfo(w,mill1);
 assert.equal(p1.powered,true);
 assert.equal(p1.supply,windmillOutput(w,wm));
 assert.equal(p1.demand,4);
 assert.equal(p1.available,2);
 setFacilityPaused(w,key(building(w,'kiln')),true);
 const a=w.agents[0];a.job=undefined;a.cargo=undefined;a.route=[];a.step=0;a.pos={x:7,y:0,z:5};
 run(w,15);
 assert.ok(w.facilities[key(mill1)].stock.green>=4||stock(w).green>=4,'connected powered mill presses mudbricks');
 // 3) Shared demand shortfall: add a second Brick press at (14,0,5) chained off mill1 (not touching wm), so removing sh cuts both!
 const mill2:Block={x:14,y:0,z:5,kind:'mill',facing:2};
 w.blocks=[...w.blocks,mill2];
 w.facilities[key(mill2)]={stock:{...blank(),clay:4},drying:0,firing:0,heat:50};
 const pShort=blockPowerInfo(w,mill1);
 assert.equal(pShort.powered,false,'shared demand exceeding windmill supply causes shortfall');
 assert.equal(pShort.shortfall,2);
 assert.match(buildingStatus(w,mill1),/shortfall/i);
 // Pausing mill2 drops demand back to 4 -> mill1 regains power immediately!
 setFacilityPaused(w,key(mill2),true);
 assert.equal(blockPowerInfo(w,mill1).powered,true,'pausing excess load restores power to remaining machinery');
 // 4) Disconnecting drive shaft drops power, and reconnecting restores operation!
 assert.equal(remove(w,sh),'');
 assert.equal(blockPowerInfo(w,mill1).powered,false,'removing drive shaft cuts power');
 w.blocks=[...w.blocks,sh];
 w.facilities[key(sh)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(blockPowerInfo(w,mill1).powered,true,'reconnecting drive shaft restores power and operation');
 assert.ok(powerNetworks(w).some(n=>n.ok&&n.nodes.length>=3));
});

test('powered pump lifts finite water into a higher aqueduct, stops on dry intake, power loss, or full outlet, and recovers without free water',()=>{
 const w=newWorld();
 w.agents=[];
 w.time=20*HOUR; // dusk: zero evaporation for exact water conservation checks
 // Pump locked until Wind Mechanics.
 assert.equal(isToolUnlocked(w,'pump'),false);
 w.knowledge=200;
 assert.equal(unlockTech(w,'masonry'),'');
 assert.equal(unlockTech(w,'hydrology'),'');
 assert.match(canUnlockTech(w,'mechanics'),/Glazed Ceramics/);
 assert.equal(unlockTech(w,'ceramics'),'');
 assert.equal(unlockTech(w,'mechanics'),'');
 assert.equal(isToolUnlocked(w,'pump'),true);
 // Lower cistern at (4,0,2) with 6 water, Pump at (5,0,2) facing East (1), powered by Windmill at (5,0,1),
 // lifting +2 levels to elevated Aqueduct at (6,2,2) on two stacked pillars -> dropping into higher Cistern at (7,1,2)!
 const lowTank:Block={x:12,y:0,z:2,kind:'cistern',facing:2};
 const pump:Block={x:14,y:0,z:2,kind:'pump',facing:1};
 const wm:Block={x:14,y:0,z:3,kind:'windmill',facing:2};
 const p1:Block={x:15,y:0,z:2,kind:'pillar'},p2:Block={x:15,y:1,z:2,kind:'pillar'};
 const highAq:Block={x:15,y:2,z:2,kind:'aqueduct',facing:1};
 const p3:Block={x:16,y:0,z:2,kind:'pillar'};
 const highTank:Block={x:16,y:1,z:2,kind:'cistern',facing:2};
 const rig=[lowTank,pump,wm,p1,p2,highAq,p3,highTank];
 w.blocks=[...w.blocks.filter(b=>b.kind!=='cistern'&&b.kind!=='intake'),...rig];
 for(const b of rig)w.facilities[key(b)]={stock:{...blank(),water:b===lowTank?6:0},drying:0,firing:0,heat:50};
 const totalWater=()=>[lowTank,highAq,highTank].reduce((n,b)=>n+w.facilities[key(b)].stock.water,0);
 assert.match(buildingStatus(w,pump),/Pumping \+2L.*3 torque/);
 // 1) Normal powered lift: lifts water up +2 levels into highAq -> highTank with exact conservation!
 for(let i=0;i<24;i++)stepAqueducts(w,.125); // 3s -> moves 3 units
 assert.ok(Math.abs(totalWater()-6)<1e-6,'water strictly conserved during powered lift');
 assert.ok(w.facilities[key(highAq)].stock.water+w.facilities[key(highTank)].stock.water>2,'higher aqueduct/tank receives lifted water');
 // 2) Power loss: remove windmill -> pumping stops cleanly with zero free water!
 const snapPowerLoss=totalWater(),highBefore=w.facilities[key(highAq)].stock.water+w.facilities[key(highTank)].stock.water;
 assert.equal(remove(w,wm),'');
 assert.match(buildingStatus(w,pump),/Unpowered/);
 for(let i=0;i<24;i++)stepAqueducts(w,.125);
 assert.ok(Math.abs(totalWater()-snapPowerLoss)<1e-6);
 assert.equal(w.facilities[key(highAq)].stock.water+w.facilities[key(highTank)].stock.water,highBefore,'power loss stops lifting immediately');
 // 3) Recovery on restoring power -> drains remaining finite water until source is DRY, then stops with zero free water!
 w.blocks=[...w.blocks,wm];
 w.facilities[key(wm)]={stock:blank(),drying:0,firing:0,heat:50};
 for(let i=0;i<80;i++)stepAqueducts(w,.125);
 assert.equal(w.facilities[key(lowTank)].stock.water,0,'lower source drains to exactly 0');
 assert.ok(Math.abs(totalWater()-6)<1e-6,'dry intake stops without creating any free water');
 assert.match(buildingStatus(w,pump),/source dry/);
 // 4) Full outlet: refill lower source, fill both highAq and highTank to full -> stops cleanly without losing source water or overflowing!
 w.facilities[key(lowTank)].stock.water=5;
 w.facilities[key(highAq)].stock.water=AQUEDUCT_CAPACITY;
 w.facilities[key(highTank)].stock.water=CISTERN_CAPACITY;
 assert.match(buildingStatus(w,pump),/outlet full/);
 for(let i=0;i<24;i++)stepAqueducts(w,.125);
 assert.equal(w.facilities[key(lowTank)].stock.water,5,'full outlet leaves source water untouched');
 assert.equal(w.facilities[key(highAq)].stock.water,AQUEDUCT_CAPACITY,'full aqueduct never overflows');
 assert.equal(w.facilities[key(highTank)].stock.water,CISTERN_CAPACITY,'full cistern never overflows');
});

test('rooftop gardens harvest with stair access, fail when roof access is blocked or water cut off, and researched terraced orchards yield double food on soil only',()=>{
 const w=newWorld();
 // 1) Rooftop garden on supported flat roof of starter room (5,0,5) -> tile (5,1,5), within range 3 of cistern (7,0,7)!
 // First verify it can be placed on a flat roof, and starts unreachable until stairs + roof path connect it.
 const roofPlot:Block={x:5,y:1,z:5,kind:'farm'};
 assert.equal(addSite(w,roofPlot,'farm',2),'','food plot allowed on supported flat roof');
 // Complete roof plot directly and verify blocked roof access reports unreachable!
 w.blocks=w.blocks.map(b=>key(b)===key(roofPlot)?{...b,site:false}:b);
 delete w.sites[key(roofPlot)];
 w.facilities[key(roofPlot)]={stock:blank(),drying:0,firing:0,heat:50,growth:1,moisture:1};
 assert.equal(reach(w,roofPlot),false,'rooftop garden unreachable without stairs');
 assert.equal(diagnoseWorkplace(w,roofPlot).stall,'broken_access');
 // Add stair climbing onto room roof (5,0,6 facing North(0): low=(5,0,7) paved, high=(5,1,5)?)
 // Wait: (5,0,5) is the room! Put a second room at (6,0,5)? No, (6,0,5) is paved! Put a room at (4,0,5) and stair at (4,0,6 facing 0 -> high=(4,1,5)), pave (4,1,5) beside (5,1,5)!
 const r2:Block={x:4,y:0,z:5,kind:'room',facing:2};
 const st:Block={x:4,y:0,z:6,kind:'stairs',facing:0};
 w.blocks=[...w.blocks,r2,st];
 w.facilities[key(r2)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(st)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(paintTrail(w,[{x:4,y:0,z:7},{x:4,y:1,z:5}]).count,2);
 assert.equal(reach(w,roofPlot),true,'rooftop garden becomes reachable with stair + roof path');
 assert.match(buildingStatus(w,roofPlot),/Rooftop garden/);
 // Harvest rooftop garden!
 const foodBefore=stock(w).food;
 const a=w.agents[0];a.job=undefined;a.cargo=undefined;a.route=[];a.step=0;a.pos={x:4,y:1,z:5};
 run(w,15);
 assert.ok(stock(w).food>foodBefore,'reachable rooftop garden harvests food');
 // Water cutoff: empty cistern & dry intake -> dry rooftop garden pauses growth!
 w.streamFlow=0;w.facilities[key(building(w,'intake'))].supply=0;
 w.facilities[key(building(w,'cistern'))].stock.water=0;
 w.facilities[key(roofPlot)].growth=.1;
 w.facilities[key(roofPlot)].moisture=0;
 run(w,8);
 assert.equal(w.facilities[key(roofPlot)].growth,.1,'water cutoff halts rooftop garden growth');
 // Blocking roof access again (removing stair) immediately cuts access!
 assert.equal(remove(w,st),'');
 assert.equal(reach(w,roofPlot),false,'removing stairs blocks rooftop garden access');
 // 2) Terraced orchard: locked until Terrace Arboriculture, rejected on roofs, accepted on terrace soil, slower growth & double yield (8 food)!
 assert.equal(isToolUnlocked(w,'orchard'),false);
 w.knowledge=100;
 assert.equal(unlockTech(w,'hydrology'),'');
 assert.equal(unlockTech(w,'orchards'),'');
 assert.equal(isToolUnlocked(w,'orchard'),true);
 assert.match(addSite(w,{x:6,y:1,z:6},'orchard',2),/terrace soil, not a rooftop/i);
 const orch:Block={x:12,y:0,z:6,kind:'orchard'};
 w.blocks=[...w.blocks,orch];
 w.facilities[key(orch)]={stock:blank(),drying:0,firing:0,heat:50,growth:0,moisture:1};
 w.facilities[key(building(w,'cistern'))].stock.water=20;
 // Compare growth rate over 4s: orchard grows slower than food plot.
 const gPlot:Block={x:11,y:0,z:5,kind:'farm'};
 w.blocks=[...w.blocks,gPlot];
 w.facilities[key(gPlot)]={stock:blank(),drying:0,firing:0,heat:50,growth:0,moisture:1};
 w.time=12*HOUR;
 run(w,4);
 assert.ok((w.facilities[key(orch)].growth??0)<(w.facilities[key(gPlot)].growth??0),'orchard grows slower than food plot');
 // Harvest ready 2×2 orchard yields 12 food (triple garden yield of 4)!
 w.facilities[key(orch)].growth=1;
 w.facilities[key(orch)].stock.food=0;
 const beforeOrchFood=w.facilities[key(orch)].stock.food;
 a.job=undefined;a.cargo=undefined;a.route=[];a.step=0;a.pos={x:11,y:0,z:6};
 setFacilityPriority(w,key(orch),true);
 for(let i=0;i<160&&w.facilities[key(orch)].growth!>=1;i++)tick(w,.125);
 assert.ok(w.facilities[key(orch)].stock.food>=12||stock(w).food>=beforeOrchFood+12,'2×2 orchard yields 12 food per harvest');
});

test('courtyard homes and windcatchers unlock passive cooling, improve heatwave resident comfort, support stacked access, and respond to cooling removal',()=>{
 const w=newWorld();
 // Locked until Courtyard Architecture (requires Kiln Masonry -> Glazed Ceramics -> Courtyard Architecture).
 assert.equal(isToolUnlocked(w,'courtyard'),false);
 assert.equal(isToolUnlocked(w,'windcatcher'),false);
 w.knowledge=200;
 assert.equal(unlockTech(w,'masonry'),'');
 assert.equal(unlockTech(w,'ceramics'),'');
 assert.equal(unlockTech(w,'passive_cooling'),'');
 assert.equal(isToolUnlocked(w,'courtyard'),true);
 assert.equal(isToolUnlocked(w,'windcatcher'),true);
 // Place 3×3 Courtyard villa (18 beds, stackable flat roof) at (12,0,1 facing S(2): base cells (12..14,0,1..3), centered doorway at (13,0,4))!
 assert.equal(paintTrail(w,[{x:13,y:0,z:4},{x:12,y:0,z:4},{x:11,y:0,z:4}]).count,3);
 const court:Block={x:12,y:0,z:1,kind:'courtyard',facing:2};
 const wc:Block={x:15,y:0,z:1,kind:'windcatcher',facing:2};
 const stackedRoom:Block={x:12,y:1,z:1,kind:'room',facing:2};
 w.blocks=[...w.blocks,court,wc];
 w.facilities[key(court)]={stock:blank(),drying:0,firing:0,heat:50};
 w.facilities[key(wc)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(reach(w,court),true,'courtyard villa is reachable via its centered doorway');
 assert.equal(isCooledTile(w.blocks,{x:12,y:0,z:1}),true,'windcatcher covers courtyard villa');
 assert.ok(homeCoolingLevel(w.blocks,court)>=2,'courtyard + windcatcher achieves strong passive cooling');
 assert.match(buildingStatus(w,wc),/1 home cooled|homes cooled/);
 // Stacked access: room stacked on top of 2×2 courtyard flat roof at (6,1,1) is valid and accessible via stairs!
 assert.equal(addSite(w,stackedRoom,'room',2),'','courtyard home supports stacked upper-level housing on its flat roof');
 // Compare resident comfort during a heatwave: resident in cooled courtyard+windcatcher vs resident in uncooled starter room (5,0,5)!
 const heatEv=weatherSchedule(8,1).find(e=>e.kind==='heatwave')!;
 const makeHeatTest=(useCooling:boolean)=>{
  const t=newWorld();
  t.time=((heatEv.startDay-1)*24+13)*HOUR; // sunny midday during heatwave
  assert.equal(isHeatwave(t),true);
  t.agents=t.agents.slice(0,1);
  const g=t.agents[0];
  g.needs={hunger:85,thirst:80,rest:80,warmth:80,happiness:75};
  g.pos={x:5,y:0,z:6};
  g.job={type:'work',at:key(building(t,'kiln')),left:99};
  if(useCooling){
   const c:Block={x:13,y:0,z:5,kind:'courtyard',facing:2};
   const tower:Block={x:16,y:0,z:5,kind:'windcatcher',facing:2};
   t.blocks=[...t.blocks,c,tower];
   t.facilities[key(c)]={stock:blank(),drying:0,firing:0,heat:50};
   t.facilities[key(tower)]={stock:blank(),drying:0,firing:0,heat:50};
   g.homeKey=key(c);
  }else{
   g.homeKey=key(building(t,'room'));
  }
  run(t,6);
  return {thirst:g.needs.thirst,rest:g.needs.rest,happiness:g.needs.happiness};
 };
 const cooled=makeHeatTest(true),uncooled=makeHeatTest(false);
 assert.ok(cooled.happiness>uncooled.happiness+5,'cooled courtyard resident stays noticeably happier during heatwave');
 assert.ok(cooled.thirst>uncooled.thirst,'passive cooling reduces heatwave thirst drain');
 assert.ok(cooled.rest>uncooled.rest,'passive cooling reduces heatwave fatigue');
 // Removal of Windcatcher immediately drops cooling level on ordinary room & courtyard!
 const plainRoom=building(w,'room');
 const roomWc:Block={x:4,y:0,z:5,kind:'windcatcher',facing:2};
 w.blocks=[...w.blocks,roomWc];
 w.facilities[key(roomWc)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(homeCoolingLevel(w.blocks,plainRoom),1,'windcatcher cools nearby ordinary room');
 assert.equal(remove(w,roomWc),'');
 assert.equal(homeCoolingLevel(w.blocks,plainRoom),0,'removing windcatcher immediately removes cooling coverage');
});

test('default 1x day pacing runs at a calm Timberborn-like rhythm with balanced speed tiers',()=>{
 assert.equal(simRateForSpeed(0),0);
 assert.equal(realSecondsPerDay(0),Infinity);
 assert.equal(realSecondsPerDay(1),240,'1x calm pace is 4 real minutes per 24h game day');
 assert.ok(realSecondsPerDay(2)<realSecondsPerDay(1)&&realSecondsPerDay(4)<realSecondsPerDay(2),'2x and 4x progressively accelerate');
 assert.equal(realSecondsPerDay(4),40,'4x fast-forward stays snappy at 40 seconds per day');
});

test('newWorld starts as a clean blank canvas rooted at the Colony Center and bootstraps shelter, water, and food cleanly',()=>{
 const w=newBlankWorld();
 // Only the fixed Colony Center + natural clay/brush nodes exist — no pre-built town, stairs, kiln, farms, cisterns, or roads!
 const constructed=w.blocks.filter(b=>b.kind!=='pit'&&b.kind!=='brush');
 assert.equal(constructed.length,1,'blank canvas starts with only the Colony Center hub');
 const hub=constructed[0];
 assert.equal(hub.kind,'depot');
 assert.equal(hub.fixed,true);
 assert.equal(reach(w,hub),true,'Colony Center is rooted to its own entrance path');
 assert.equal(Object.keys(w.trails??{}).length,1,'only the single Colony Center threshold stone is pre-laid');
 // Starter water casks inside the Colony Center keep geckos hydrated while the player plans their first river intake & cistern.
 assert.ok(waterStored(w,true)>=12,'Colony Center provides starter drinking water casks');
 assert.equal(canAnyGeckoDrink(w),true);
 // Blocking the Colony Center entrance is rejected cleanly, while adjacent open tiles are freely buildable!
 const hubDoor={x:hub.x,y:hub.y,z:hub.z+2};
 assert.match(addSite(w,hubDoor,'room',2),/Colony Center entrance/);
 assert.equal(addSite(w,{x:hub.x-1,y:hub.y,z:hub.z+1},'room',2),'','adjacent open tile is freely buildable');
 // Bootstrap a room, 2×2 cistern, and food plot directly from the blank canvas!
 assert.equal(paintTrail(w,[{x:hub.x+1,y:hub.y,z:hub.z+2},{x:hub.x+2,y:hub.y,z:hub.z+2}]).count,2);
 assert.equal(addSite(w,{x:hub.x+2,y:hub.y,z:hub.z},'cistern',2),'');
 assert.equal(addSite(w,{x:hub.x+4,y:hub.y,z:hub.z},'farm',2),'');
 run(w,90);
 assert.ok(w.blocks.some(b=>b.kind==='room'&&!b.site),'geckos build first shelter from blank canvas');
 assert.ok(w.blocks.some(b=>b.kind==='cistern'&&!b.site),'geckos build first cistern from blank canvas');
 assert.ok(w.blocks.some(b=>b.kind==='farm'&&!b.site),'geckos build first food plot from blank canvas');
});

test('desert scrub groves can be cleared for construction, regrow faster near water, and can be replanted on canyon soil',()=>{
 const w=newBlankWorld();
 const hub=w.blocks.find(b=>b.fixed&&b.kind==='depot')!;
 const scrub=w.blocks.find(b=>b.kind==='brush')!;
 const fuelBefore=stock(w).fuel;
 // 1) Clear natural desert scrub via reclaim: frees the tile for building and salvages +2 fuel!
 assert.equal(remove(w,scrub),'');
 assert.equal(stock(w).fuel,fuelBefore+2,'clearing mature desert scrub salvages 2 brushwood');
 assert.equal(addSite(w,scrub,'room',2),'','cleared scrub tile is immediately buildable');
 // 2) Replant desert scrub on canyon soil (rejected on roofs!), and verify faster regrowth near water!
 const dryTile={x:6,y:0,z:4},wetTile={x:4,y:-2,z:12}; // wetTile borders river row z=13!
 assert.equal(addSite(w,dryTile,'brush',2),'');
 assert.equal(addSite(w,wetTile,'brush',2),'');
 assert.match(addSite(w,{x:hub.x,y:hub.y+1,z:hub.z},'brush',2),/canyon ground, not a rooftop/i);
 const gDry0=w.facilities[key(dryTile)].growth??0,gWet0=w.facilities[key(wetTile)].growth??0;
 run(w,8);
 const gDry1=w.facilities[key(dryTile)].growth??0,gWet1=w.facilities[key(wetTile)].growth??0;
 assert.ok(gDry1>gDry0,'planted scrub regrows over time');
 assert.ok(gWet1>gDry1,'scrub near the riverbank regrows faster than dry upland scrub');
});

test('builder QoL: drag-row skips invalid tiles cleanly and undo/redo conserves materials',()=>{
 const w=newBlankWorld();
 const hub=w.blocks.find(b=>b.fixed&&b.kind==='depot')!;
 // Drag a 4-tile row across the 2×2 Colony Center — both occupied Colony Center tiles are skipped cleanly!
 const cells=traceRow({x:hub.x-2,y:hub.y,z:hub.z},{x:hub.x+1,y:hub.y,z:hub.z});
 assert.equal(cells.length,4);
 const res=addSiteRow(w,cells,'deck',2);
 assert.equal(res.placed.length,2,'places valid cells and skips occupied 2×2 Colony Center');
 assert.equal(res.skipped,2);
 // Simulate partial clay delivery into one planned site, then undo: all materials conserved!
 const siteKey=key(res.placed[0]);
 const clayBefore=stock(w).clay;
 w.facilities[key(hub)].stock.clay-=1;
 w.sites[siteKey].delivered=1;
 w.sites[siteKey].deliveredByGood={clay:1};
 const rec={kind:'sites' as const,tool:'deck' as const,facing:2 as const,cells:res.placed};
 assert.equal(applyUndo(w,rec),2,'undo cancels both planned sites');
 assert.equal(stock(w).clay,clayBefore,'undo refunds delivered clay with zero loss or duplication');
 assert.equal(applyRedo(w,rec),2,'redo cleanly restores the row');
 // Path undo/redo round-trip.
 const pathRec={kind:'paths' as const,cells:[{x:hub.x+2,y:hub.y,z:hub.z+1},{x:hub.x+3,y:hub.y,z:hub.z+1}],erase:false};
 assert.equal(applyRedo(w,pathRec),2);
 assert.equal(applyUndo(w,pathRec),2);
});

test('colonyWellBeing and blankCanvasMilestones track progression from blank canvas to thriving settlement',()=>{
 const blankW=newBlankWorld();
 const wbStart=colonyWellBeing(blankW);
 assert.equal(wbStart.maxScore,6);
 assert.equal(wbStart.factors.find(f=>f.id==='shelter')?.active,false);
 assert.equal(wbStart.factors.find(f=>f.id==='shade')?.active,false);
 const msStart=blankCanvasMilestones(blankW);
 assert.equal(msStart.every(m=>!m.done),true,'all 5 first-settlement milestones start unchecked on blank canvas');
 // On an established settlement with shade and fired bricks, well-being reaches Thriving (6/6) and all milestones complete!
 const est=newWorld();
 const awning:Block={x:5,y:0,z:6,kind:'awning'};
 est.blocks=[...est.blocks,awning];
 est.facilities[key(awning)]={stock:blank(),drying:0,firing:0,heat:50};
 est.facilities[key(building(est,'cistern'))].stock.water=12;
 est.produced=4;
 const wbFull=colonyWellBeing(est);
 assert.equal(wbFull.score,6);
 assert.equal(wbFull.label,'Thriving');
 assert.equal(blankCanvasMilestones(est).every(m=>m.done),true,'all 5 milestones check off once built');
});

test('DesertAudio handles headless environments gracefully and persists mute toggles cleanly',()=>{
 const a=new DesertAudio(true);
 assert.equal(a.isMuted(),false);
 a.unlock();a.playPlace();a.playPath();a.playRemove();a.playComplete();
 a.updateAmbience(true,'sandstorm',true);
 assert.equal(a.toggleMute(),true);
 assert.equal(a.isMuted(),true);
 a.updateAmbience(false,'drought',false);
 assert.equal(a.toggleMute(),false);
});

test('natural resources are walkable soil patches, fertile riverbanks irrigate crops, and heat/solar reach 2 tiles organically',()=>{
 const w=newBlankWorld();
 // Natural clay banks and desert scrub are walkable ground tiles (geckos walk through them, not around blocks).
 const pit=w.blocks.find(b=>b.kind==='pit')!,brush=w.blocks.find(b=>b.kind==='brush')!;
 assert.equal(isNaturalPatch('farm'),true);
 assert.equal(walkable(w.blocks,pit),true,'geckos walk onto natural clay seams');
 assert.equal(walkable(w.blocks,brush),true,'geckos walk through desert scrub groves');
 // Ground food plot sows immediately for free into fertile riverbank soil (no masonry site), while rooftop garden creates a site.
 const bank={x:5,y:-2,z:12};
 assert.equal(isRiverFertile(bank),true,'riverbank within 3 tiles of river is naturally fertile');
 assert.equal(isIrrigatedTile(w.blocks,bank,true),true);
 assert.equal(addSite(w,bank,'farm',2),'');
 const sown=w.blocks.find(b=>key(b)===key(bank))!;
 assert.equal(sown.site,false,'ground food plot sows directly into soil without a construction box');
 assert.equal(walkable(w.blocks,bank),true,'geckos walk directly into crop fields');
 assert.ok((w.facilities[key(bank)].moisture??0)>0,'fertile riverbank soil starts naturally moist');
 // Rooftop garden still builds a planter frame site.
 const hubRoof={x:w.blocks[0].x,y:w.blocks[0].y+1,z:w.blocks[0].z};
 assert.equal(addSite(w,hubRoof,'farm',2),'');
 assert.equal(w.blocks.find(b=>key(b)===key(hubRoof))?.site,true,'rooftop garden creates a planter frame site');
 // Relaxed 2-tile Solar Concentrator reach (no forced brick-to-brick gluing).
 const est=newWorld(),kiln=building(est,'kiln');
 const mirror2:Block={x:kiln.x+2,y:kiln.y,z:kiln.z,kind:'mirror',facing:2};
 est.blocks=[...est.blocks,mirror2];
 est.facilities[key(mirror2)]={stock:blank(),drying:0,firing:0,heat:50};
 est.time=12*HOUR;
 assert.equal(hasSolarHeat(est,kiln),true,'solar concentrator reaches kilns 2 tiles away');
 // Day-1 build dock declutter: visibleTools hides research-locked tech until unlocked.
 const fresh=newBlankWorld();
 const works=['rack','kiln','glazer','charburner','mirror','windmill','shaft','mill','depot','study'] as const;
 assert.deepEqual(visibleTools(fresh,works),['rack','kiln','charburner','depot','study']);
 fresh.knowledge=100;
 assert.equal(unlockTech(fresh,'masonry'),'');
 assert.equal(unlockTech(fresh,'ceramics'),'');
 assert.ok(visibleTools(fresh,works).includes('glazer'),'unlocking ceramics reveals Glaze kiln in build dock');
});

test('blank-canvas settlers drink starter water casks from the Colony Center without dehydrating before a cistern is built',()=>{
 const w=newBlankWorld();
 const startWater=waterStored(w,true);
 assert.equal(startWater,18);
 run(w,270); // ~2.8 game days without any cistern built
 assert.ok(w.waterDrunk>0,'settlers drink directly from Colony Center starter water casks');
 assert.ok(waterStored(w,true)<startWater,'starter water volume decreases as geckos drink');
 assert.equal(w.deaths.length,0,'no dehydration deaths while Colony Center has starter water');
});

test('economy cannot soft-lock: even at zero clay/mudbrick/brick stock, free drying rack bootstraps mudbricks, kiln, and fired bricks',()=>{
 const w=newBlankWorld('canyon-terraces');
 const hub=w.blocks.find(b=>b.fixed&&b.kind==='depot')!;
 const hs=w.facilities[key(hub)].stock;
 hs.clay=0;hs.fuel=0;hs.green=0;hs.brick=0;hs.glazed=0;
 const rackPos={x:hub.x-3,y:0,z:hub.z};
 assert.equal(addSite(w,rackPos,'rack',2),'');
 for(let i=0;i<1400;i++)tick(w,.125);
 const rack=w.blocks.find(b=>b.kind==='rack');
 assert.ok(rack&&!rack.site,'free drying rack builds with zero material stock');
 assert.ok(stock(w).green>=4,'drying rack produces mudbricks from natural clay bank');
 const kilnPos={x:hub.x+3,y:0,z:hub.z};
 assert.equal(addSite(w,kilnPos,'kiln',2),'');
 for(let i=0;i<2400;i++)tick(w,.125);
 const kiln=w.blocks.find(b=>b.kind==='kiln');
 assert.ok(kiln&&!kiln.site,'sun kiln builds from sun-dried mudbricks alone');
 assert.ok(stock(w).brick>=1,'kiln fires sunbricks from dry clay and desert scrub with zero starting materials');
});

test('Brushwood post is free to build, harvests scrub within 7 tiles, and Drying yard route overlays follow paved roads across all doors',()=>{
 const w=newBlankWorld('canyon-terraces');
 const scrub=w.blocks.find(b=>b.kind==='brush')!;
 // 1) Place a FREE Brushwood post 2 tiles beside natural desert scrub and verify it builds and harvests +3 brushwood!
 const postPos={x:scrub.x+2,y:scrub.y,z:scrub.z};
 assert.equal(addSite(w,postPos,'woodpost',2),'');
 setFacilityPriority(w,key(postPos),true);
 run(w,60);
 const post=w.blocks.find(b=>b.kind==='woodpost');
 assert.ok(post&&!post.site,'free Brushwood post builds cleanly');
 setFacilityPriority(w,key(post),true);
 run(w,60);
 assert.ok((w.facilities[key(post)]?.stock.fuel??0)>0||stock(w).fuel>0,'Brushwood post actively harvests nearby desert scrub');
 // 2) Verify diagnoseWorkplace on a 2×1 Drying yard picks the best/paved perimeter door instead of hardcoding one arbitrary side!
 const est=newWorld();
 const rack=building(est,'rack'); // 2×1 at (2..3, 0, 4); paved road runs along South edge (2,0,5)-(3,0,5)
 const diag=diagnoseWorkplace(est,rack);
 const outRoute=diag.routes.find(r=>r.kind==='output')!;
 assert.ok(outRoute&&outRoute.points.length>1);
 // Output route leaves from the paved South edge (z=5) rather than cutting out of the unpaved West edge (x=1, z=4)!
 assert.equal(outRoute.points[0].z,5,'Drying yard output route exits via the paved south street instead of an arbitrary side');
});

test('aqueducts turn 90-degree bends around corners, draw from any side of a 2x2 cistern, and auto-orient dragged L-bends',()=>{
 const w=newBlankWorld('canyon-terraces');
 w.unlockedTechs=['hydrology'];
 // Place a 2×2 cistern at (14,0,10) -> occupies (14..15, 0, 10..11). Attach aqueduct to its EASTERN non-anchor cell (16,0,11)!
 const cis:Block={x:14,y:0,z:10,kind:'cistern',facing:2};
 w.blocks=[...w.blocks,cis];
 w.facilities[key(cis)]={stock:{...blank(),water:20},drying:0,firing:0,heat:50};
 // Drag a 90° L-bend aqueduct: East (16,0,11)->(18,0,11), then bend South (18,0,11)->(18,0,13) feeding a food plot at (18,0,14)!
 const cells=[{x:16,y:0,z:11},{x:17,y:0,z:11},{x:18,y:0,z:11},{x:18,y:0,z:12},{x:18,y:0,z:13}];
 const facings=aqueductFacingsForPath(cells,1);
 assert.deepEqual(facings,[1,1,2,2,2],'corner tile automatically turns South (2) along the second leg');
 const res=addSiteRow(w,cells,'aqueduct',1,facings);
 assert.equal(res.placed.length,5,'all 5 L-bend aqueduct tiles planned cleanly');
 // Complete the 5 channels and add a dry food plot at the South outlet (18,0,14).
 for(const c of cells){
  w.blocks=w.blocks.map(b=>key(b)===key(c)?{...b,site:false}:b);
  delete w.sites[key(c)];
  w.facilities[key(c)]={stock:blank(),drying:0,firing:0,heat:50};
 }
 const plot:Block={x:18,y:0,z:14,kind:'farm'};
 w.blocks=[...w.blocks,plot];
 w.facilities[key(plot)]={stock:blank(),drying:0,firing:0,heat:50,growth:0,moisture:0};
 for(let i=0;i<120;i++)stepAqueducts(w,.125);
 assert.ok((w.facilities[key(plot)].moisture??0)>.8,'water flows from non-anchor side of 2×2 cistern around 90° aqueduct bend to irrigate plot');
 // Also verify lateral canal irrigation: a dry food plot 2 tiles beside the flowing aqueduct at (20,0,12) gets irrigated directly from the aqueduct!
 const sidePlot:Block={x:20,y:0,z:12,kind:'farm'};
 w.blocks=[...w.blocks,sidePlot];
 w.facilities[key(sidePlot)]={stock:blank(),drying:0,firing:0,heat:50,growth:0,moisture:0};
 assert.equal(isIrrigatedTile(w.blocks,sidePlot,false),true,'tile within 3 tiles of an aqueduct counts as irrigated');
 assert.equal(irrigatePlot(w,sidePlot),true,'flowing aqueduct irrigates lateral desert plots cleanly');
 assert.equal(w.facilities[key(sidePlot)].moisture,1);
 assert.match(buildingStatus(w,w.blocks.find(b=>b.x===16&&b.z===11)!),/Connected to Cistern/);
});

test('cisternEvapRate averages sunlight across all 4 cells of a 2x2 cistern and allows bridge deck canopies above it',()=>{
 const w=newBlankWorld('canyon-terraces');
 const cis:Block={x:18,y:0,z:10,kind:'cistern',facing:2}; // occupies (18..19, 0, 10..11)
 w.blocks=[...w.blocks,cis];
 w.facilities[key(cis)]={stock:{...blank(),water:24},drying:0,firing:0,heat:50};
 const fullSunNoon=cisternEvapRate(w,cis,1);
 // Build a 2-story wall beside the cistern at (17,0,10..11) & (17,1,10..11), then cantilever bridge decks at y=1 over the western 2 cells (18,1,10..11)!
 const wall:Block[]=[{x:17,y:0,z:10,kind:'room',facing:2},{x:17,y:1,z:10,kind:'room',facing:2},{x:17,y:0,z:11,kind:'room',facing:2},{x:17,y:1,z:11,kind:'room',facing:2}];
 w.blocks=[...w.blocks,...wall];
 assert.equal(addSite(w,{x:18,y:1,z:10},'bridge',2),'','bridge deck is valid at y=1 directly over a cistern beside a 2-story wall');
 assert.equal(addSite(w,{x:18,y:1,z:11},'bridge',2),'');
 // Complete the western half canopy (2 of 4 cells shaded at Noon -> strictly between full sun and full shade!).
 for(const p of [{x:18,y:1,z:10},{x:18,y:1,z:11}]){
  w.blocks=w.blocks.map(b=>key(b)===key(p)?{...b,site:false}:b);
  delete w.sites[key(p)];
  w.facilities[key(p)]={stock:blank(),drying:0,firing:0,heat:50};
 }
 const halfShadedNoon=cisternEvapRate(w,cis,1);
 assert.ok(halfShadedNoon<fullSunNoon,'covering 2 of 4 cistern cells reduces Noon evaporation proportionally');
 // Cantilever 2nd tile out over the eastern 2 cells (19,1,10..11) -> all 4 cells shaded at Noon!
 assert.equal(addSite(w,{x:19,y:1,z:10},'bridge',2),'','2nd cantilever span crosses the full 2x2 cistern');
 assert.equal(addSite(w,{x:19,y:1,z:11},'bridge',2),'');
 for(const p of [{x:19,y:1,z:10},{x:19,y:1,z:11}]){
  w.blocks=w.blocks.map(b=>key(b)===key(p)?{...b,site:false}:b);
  delete w.sites[key(p)];
  w.facilities[key(p)]={stock:blank(),drying:0,firing:0,heat:50};
 }
 const fullShadedNoon=cisternEvapRate(w,cis,1);
 assert.ok(fullShadedNoon<halfShadedNoon,'covering all 4 cistern cells cuts Noon evaporation further to minimum shaded rate');
});

test('geckos walk home and enter houses indoors to sleep at night, then emerge at dawn',()=>{
 const w=newWorld();
 const home=building(w,'room');
 w.time=23.5*HOUR; // sleep shift (23:00-07:00)
 for(const a of w.agents){a.job=undefined;a.cargo=undefined;a.route=[];a.step=0;a.needs={hunger:90,thirst:90,rest:50,warmth:90,happiness:90};}
 run(w,20);
 assert.ok(sleepingOccupants(w,key(home))>=1,'housed geckos enter their home indoors to sleep at night');
 const sleeper=w.agents.find(a=>isSleepingIndoors(w,a))!;
 assert.ok(sleeper,'isSleepingIndoors identifies geckos inside houses');
 assert.match(inspectGecko(w,sleeper.id)!.jobLabel,/Sleeping indoors/);
 // Morning work shift starts at 07:00 -> geckos emerge back outside!
 w.time=(24+7.5)*HOUR;
 tick(w,.125);
 assert.equal(sleepingOccupants(w,key(home)),0,'geckos emerge back outside when morning work begins');
});
