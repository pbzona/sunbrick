import {
 baseCells,
 buildMaterials,
 camp,
 gatherPostTargets,
 homeCoolingLevel,
 hubTile,
 irrigationSources,
 isRiverFertile,
 isRiverTile,
 key,
 lit,
 META,
 sides,
 travelCost,
 walkable,
 type Block,
 type BuildMaterial,
} from '../sim';
import {
 assignPath,
 canReachBlock,
 componentFrom,
 nav,
 pruneTrails,
 reach,
 reserves,
 roleCounts,
 roleForJob,
 routeCostActual,
 trailsOf,
 type Nav,
} from './nav';
import { blockPowerInfo, canWork, kilnFuelPlan } from './power';
import {
 BATCH,
 bedsForBlock,
 blank,
 CISTERN_CAPACITY,
 clamp100,
 complete,
 createAgent,
 depotAccepts,
 depotCapacity,
 depotSpace,
 depotTarget,
 DRINK_RATION,
 DRINK_RESTORE,
 facility,
 FARM_DRY_RATE,
 FATAL_EXPOSURE_SECONDS,
 FATAL_HUNGER_SECONDS,
 FATAL_THIRST_SECONDS,
 geckoWorkFactor,
 GOODS,
 hasTech,
 HOUR,
 INTAKE_CAPACITY,
 INTAKE_DRAW,
 INTAKE_REFILL_RATE,
 isColonyLost,
 isCrop,
 isHousing,
 isWaterHolderBlock,
 jobTime,
 lifeStageForAge,
 MAX_CARRY,
 MAX_LIFESPAN_DAYS,
 MAX_POP,
 roleForBlock,
 shortageCauseLabel,
 siteMaterialsReady,
 sourceFor,
 storeAtCamp,
 STUDY_KNOWLEDGE,
 THIRST_SEEK_THRESHOLD,
 type Agent,
 type DepotGood,
 type Good,
 type Job,
 type Role,
 type ShortageCause,
 type World,
} from './types';
import {
 cisternEvapRate,
 cisterns,
 drinkingWaterWarning,
 droughtReserveWarning,
 irrigatePlot,
 stepAqueducts,
 stored,
 waterDemandPerDay,
 waterHolders,
 waterStored,
} from './water';
import {
 activeWeather,
 day,
 effectiveStreamFlow,
 hour,
 isOvertime,
 isWorkHour,
 phase,
 routinePhase,
} from './weather';

export const HOME_HATCH_PER_DAY=.25, NURSERY_HATCH_PER_DAY=.35;
export function nurseryBonus(w:World){
 if(hasTech(w,'nursery_craft'))return .55;
 const weather=activeWeather(w)?.kind;
 return NURSERY_HATCH_PER_DAY*(weather==='cold'||weather==='heatwave' ? .5 : 1);
}
export const activeNursery=(w:World,b:Block)=>b.kind==='nursery'&&!b.site&&reach(w,b)&&!lit(w.blocks,b,2);
export function hatchRate(w:World,nurseries=w.blocks.filter(b=>activeNursery(w,b))){
 return HOME_HATCH_PER_DAY+nurseries.length*nurseryBonus(w);
}

export function setDepotFilter(w:World,id:string,good:DepotGood,allowed:boolean){
 const f=w.facilities[id];if(!f)return;
 f.accepts={...f.accepts,[good]:allowed};
 if(allowed)return;
 // Safely redirect or release any in-flight haulers targeting this now-rejected good without stock loss.
 for(const a of w.agents){
  const j=a.job;
  if(j?.type==='haul'&&j.to===id&&j.good===good){
   a.job=undefined;a.route=[];a.step=0;
  }
 }
}

export function setDepotTarget(w:World,id:string,good:DepotGood,target:number){
 const f=w.facilities[id];if(!f)return;
 f.targets={...f.targets,[good]:Math.max(0,Math.min(depotCapacity(f),Math.floor(target)))};
}

export function setDedicatedHaulers(w:World,count:number){
 const clamped=Math.max(0,Math.min(MAX_POP,Math.floor(count)));
 w.dedicatedHaulers=clamped;
 if(w.roleCaps.hauler<clamped)w.roleCaps.hauler=clamped;
 // Release non-haul work for newly dedicated haulers so they immediately switch to hauling.
 for(let i=0;i<Math.min(clamped,w.agents.length);i++){
  const a=w.agents[i];
  if(a.job?.type==='work'){a.job=undefined;a.route=[];a.step=0;}
 }
}

export const isDedicatedHauler=(w:World,a:Agent)=>w.agents.indexOf(a)>=0&&w.agents.indexOf(a)<w.dedicatedHaulers;

export function setRoleCap(w:World,role:Role,cap:number){
 const clamped=Math.max(0,Math.min(MAX_POP,Math.floor(cap)));
 w.roleCaps[role]=clamped;
 // Safely release excess workers without dropping picked-up cargo.
 let active=0;
 for(const a of w.agents){
  if(!a.job||roleForJob(w,a.job)!==role)continue;
  if(a.job.type==='haul'&&a.job.picked&&a.cargo){active++;continue;}
  if(active>=clamped){a.job=undefined;a.route=[];a.step=0;}
  else active++;
 }
}

function releaseFacilityWorkers(w:World,id:string){
 for(const a of w.agents){
  if(a.job?.type==='work'&&a.job.at===id){a.job=undefined;a.route=[];a.step=0;}
 }
}

export function setFacilityPaused(w:World,id:string,paused:boolean){
 const f=w.facilities[id];if(!f)return;
 f.paused=paused;
 if(!paused)return;
 for(const a of w.agents){
  const j=a.job;if(!j)continue;
  if(j.type==='work'&&j.at===id){a.job=undefined;a.route=[];a.step=0;}
  else if(j.type==='haul'&&j.to===id){
   // Release unpicked haul reservations immediately; for picked-up cargo, keep a.cargo so assign() returns it safely to storage!
   a.job=undefined;a.route=[];a.step=0;
  }
 }
}

export function setFacilityPriority(w:World,id:string,priority:boolean){
 const f=w.facilities[id];if(f)f.priority=priority;
}

export function setFacilityStaffCap(w:World,id:string,cap:number){
 const f=w.facilities[id];if(!f)return;
 f.staffCap=Math.max(0,Math.min(2,Math.floor(cap)));
 if(f.staffCap===0)setFacilityPaused(w,id,false),releaseFacilityWorkers(w,id);
}

export function assignHomes(w:World){
 const n=nav(w),rooms=complete(w).filter(b=>isHousing(b.kind));
 const counts=new Map<string,number>(rooms.map(r=>[key(r),0]));
 const areaCache=new Map<string,Set<string>>();
 const areaOf=(a:Agent):{has(k:string):boolean}=>{
  if(n.reachable.has(key(a.pos)))return n.reachable;
  const k=key(a.pos);let area=areaCache.get(k);
  if(!area){area=componentFrom(w.blocks,a.pos);areaCache.set(k,area);}
  return area;
 };
 // Keep existing valid reachable home assignments first.
 for(const a of w.agents){
  if(!a.homeKey)continue;
  const b=n.byKey.get(a.homeKey),cap=b?bedsForBlock(b):0,used=counts.get(a.homeKey)??cap;
  if(b&&!b.site&&isHousing(b.kind)&&used<cap&&canReachBlock(w.blocks,areaOf(a),b)){
   counts.set(a.homeKey,used+1);
  }else a.homeKey=undefined;
 }
 // Assign any homeless geckos to the nearest reachable housing block with an open bed.
 for(const a of w.agents){
  if(a.homeKey)continue;
  const area=areaOf(a);
  const open=rooms.filter(r=>(counts.get(key(r))??bedsForBlock(r))<bedsForBlock(r)&&canReachBlock(w.blocks,area,r));
  if(!open.length)continue;
  open.sort((x,y)=>(Math.abs(x.x-a.pos.x)+Math.abs(x.z-a.pos.z)+Math.abs(x.y-a.pos.y)*2)-(Math.abs(y.x-a.pos.x)+Math.abs(y.z-a.pos.z)+Math.abs(y.y-a.pos.y)*2));
  const chosen=key(open[0]);
  a.homeKey=chosen;
  counts.set(chosen,(counts.get(chosen)??0)+1);
 }
}

export const roomOccupants=(w:World,b:Block)=>w.agents.filter(a=>a.homeKey===key(b));

export function isSleepingIndoors(w:World,a:Agent):boolean{
 if(a.job?.type!=='sleep'||a.route.length>0||!a.homeKey)return false;
 const home=nav(w).byKey.get(a.homeKey);
 return !!home&&!home.site&&isHousing(home.kind)&&a.job.at===a.homeKey;
}

export function sleepingOccupants(w:World,homeKey:string):number{
 let n=0;
 for(const a of w.agents)if(a.homeKey===homeKey&&isSleepingIndoors(w,a))n++;
 return n;
}

function assignRoutine(w:World,a:Agent,n:Nav,mode:'evening'|'sleep'){
 if(a.cargo){
  const good=a.cargo.good;
  const targets=good==='water'
   ? cisterns(w,true).filter(b=>(w.facilities[key(b)]?.stock.water??0)<CISTERN_CAPACITY)
   : complete(w).filter(b=>b.kind==='depot'&&reach(w,b)&&depotAccepts(w.facilities[key(b)],good)&&depotSpace(w.facilities[key(b)])>0);
  const d=targets.find(b=>assignPath(w,a,n,key(b)));
  if(d){a.job={type:'haul',from:'',to:key(d),...a.cargo,picked:true};return true;}
 }
 if(mode==='evening'){
  if(a.needs.hunger<=58){
   const foodDepot=complete(w).find(b=>b.kind==='depot'&&reach(w,b)&&(w.facilities[key(b)]?.stock.food??0)>=1&&assignPath(w,a,n,key(b)));
   if(foodDepot){a.job={type:'eat',at:key(foodDepot)};return true;}
  }
  const socialSpots=complete(w).filter(b=>(b.kind==='nursery'||b.kind==='depot'||b.kind==='room')&&reach(w,b));
  const spot=socialSpots[a.id%Math.max(1,socialSpots.length)];
  if(spot&&assignPath(w,a,n,key(spot))){a.job={type:'socialize',at:key(spot),left:3.5};return true;}
  return false;
 }
 if(a.homeKey&&n.byKey.get(a.homeKey)&&isHousing(n.byKey.get(a.homeKey)!.kind)&&!n.byKey.get(a.homeKey)?.site&&assignPath(w,a,n,a.homeKey)){
  a.job={type:'sleep',at:a.homeKey};return true;
 }
 return false;
}

function assign(w:World,a:Agent,n:Nav,r:ReturnType<typeof reserves>){
 const mode=routinePhase(w);
 if(a.stage==='hatchling'){assignRoutine(w,a,n,mode==='sleep'?'sleep':'evening');return;}
 if(mode!=='work'){assignRoutine(w,a,n,mode);return;}
 const depots=complete(w).filter(b=>b.kind==='depot'&&reach(w,b));
 if(a.cargo){
  const good=a.cargo.good;
  const targets=good==='water'
   ? cisterns(w,true).filter(b=>(w.facilities[key(b)]?.stock.water??0)<CISTERN_CAPACITY)
   : depots.filter(b=>{const f=w.facilities[key(b)];return !!f&&depotAccepts(f,good)&&depotSpace(f)>0;});
  const ranked=targets.map(b=>({b,cost:routeCostActual(w,n,a.pos,key(b))})).filter(x=>Number.isFinite(x.cost)).sort((x,y)=>x.cost-y.cost);
  for(const {b} of ranked)if(assignPath(w,a,n,key(b))){a.job={type:'haul',from:'',to:key(b),...a.cargo,picked:true};return;}
  return;
 }
 type Offer={score:number,first:string,j:Job,role:Role};const offers:Offer[]=[];
 const activeRoles=roleCounts(w);
 const dedicated=isDedicatedHauler(w,a);
 const canRole=(role:Role)=>(!dedicated||role==='hauler')&&activeRoles[role]<(w.roleCaps[role]??MAX_POP);
 const bs=w.blocks.filter(b=>reach(w,b));
 const sourcePool=(g:Good)=>bs.filter(b=>!b.site&&(b.kind==='depot'||sourceFor[g].includes(b.kind)));
 const reservedToBlock=(id:string)=>GOODS.reduce((sum,g)=>sum+(r.to[`${id}/${g}`]??0),0);
 const demand=(b:Block,g:Good,goal:number,score:number,depot=false)=>{
  if(!canRole('hauler'))return;
  const id=key(b),f=w.facilities[id],s=b.site?(w.sites[id]?.deliveredByGood?.[g as BuildMaterial]??0):(f?.stock[g]??0);
  let missing=goal-s-(r.to[`${id}/${g}`]??0);
  if(depot&&f&&b.kind==='depot'){
   if(!depotAccepts(f,g))return;
   const free=Math.max(0,depotSpace(f)-reservedToBlock(id));
   missing=Math.min(missing,free);
  }
  if(missing<=0)return;
  for(const src of sourcePool(g)){
   const from=key(src);if(from===id||depot&&src.kind==='depot')continue;
   const have=(w.facilities[from]?.stock[g]??0)-(r.from[`${from}/${g}`]??0);
   const amount=Math.min(MAX_CARRY[g],missing,have);if(amount<=0)continue;
   const srcDoor=n.door.get(from)?.[0]??src;
   const leg2=routeCostActual(w,n,srcDoor,id);
   if(!Number.isFinite(leg2))continue;
   offers.push({score:score-leg2*1.25,first:from,j:{type:'haul',from,to:id,good:g,amount,picked:false},role:'hauler'});
  }
 };
 for(const b of bs){const id=key(b),f=w.facilities[id],site=w.sites[id];
  if(b.site){
   if(!site)continue;
   for(const [g,need] of buildMaterials(b.kind))demand(b,g,need,site.priority?103:81);
   if(siteMaterialsReady(b.kind,site)&&!r.busy.has(id)&&canRole('builder'))offers.push({score:site.priority?102:78,first:id,j:{type:'work',at:id,left:jobTime(b)-site.progress},role:'builder'});
   continue;
  }
  const boost=f?.priority?22:0;
  if(!f?.paused&&(f?.staffCap??1)>0){
   if(b.kind==='rack'||b.kind==='mill')demand(b,'clay',8,70+boost);
   if(b.kind==='charburner')demand(b,'fuel',4,69+boost);
   if(b.kind==='kiln'){demand(b,'green',8,76+boost);demand(b,'charcoal',2,74+boost);demand(b,'fuel',3,72+boost);}
   if(b.kind==='glazer'){demand(b,'brick',4,75+boost);demand(b,'clay',2,71+boost);demand(b,'charcoal',2,74+boost);demand(b,'fuel',3,72+boost);}
  }
  if(b.kind==='cistern')demand(b,'water',CISTERN_CAPACITY,waterStored(w,true)<waterDemandPerDay(w)*2?68:44,true);
  if(b.kind==='depot'&&f){
   const foodPri=w.hungry?105:stored(w,'food')<w.agents.length*2?91:62;
   demand(b,'food',depotTarget(f,'food'),foodPri+boost,true);
   demand(b,'brick',depotTarget(f,'brick'),56+boost,true);
   demand(b,'glazed',depotTarget(f,'glazed'),58+boost,true);
   demand(b,'clay',depotTarget(f,'clay'),30+boost,true);
   demand(b,'fuel',depotTarget(f,'fuel'),29+boost,true);
   demand(b,'charcoal',depotTarget(f,'charcoal'),32+boost,true);
   if(f.targets?.green&&f.targets.green>0)demand(b,'green',depotTarget(f,'green'),28+boost,true);
  }
  const role=roleForBlock(b);
  if((!dedicated&&(!role||canRole(role)))&&!r.busy.has(id)&&canWork(w,b,f)){
   const score=(b.kind==='kiln'||b.kind==='glazer'?79:b.kind==='mill'?75:b.kind==='rack'?74:b.kind==='charburner'?71:isCrop(b.kind)?(stored(w,'food')<w.agents.length*2?92:55):b.kind==='intake'?(stored(w,'water')<w.agents.length*2?54:34):b.kind==='woodpost'?52:b.kind==='study'?48:b.kind==='pit'?47:45)+boost;
   offers.push({score,first:id,j:{type:'work',at:id,left:jobTime(b)},role:role??'kiln'});
  }
 }
 const walkCost=(id:string)=>{const b=n.byKey.get(id)!;return (Math.abs(b.x-a.pos.x)+Math.abs(b.z-a.pos.z)+Math.abs(b.y-a.pos.y)*2)*.62;};
 offers.sort((a,b)=>(b.score-walkCost(b.first))-(a.score-walkCost(a.first)));
 for(const o of offers)if(assignPath(w,a,n,o.first)){a.job=o.j;return;}
}

function finishWork(w:World,id:string){
 const b=nav(w).byKey.get(id);if(!b)return;
 if(b.site){delete w.sites[id];w.facilities[id]={...facility(),heat:b.kind==='heat'?10:50,growth:isCrop(b.kind)?0:undefined,moisture:isCrop(b.kind)?0:undefined,supply:b.kind==='intake'?0:undefined};w.blocks=w.blocks.map(x=>x===b?{...x,site:false}:x);pruneTrails(w);w.notice=`${META[b.kind].name} completed.`;return;}
 const f=w.facilities[id];
 if(b.kind==='study'){w.knowledge+=STUDY_KNOWLEDGE;return;}
 if(b.kind==='pit')f.stock.clay+=4;
 if(b.kind==='brush'){f.stock.fuel+=2;f.growth=Math.max(0,(f.growth??1)-.32);}
 if(b.kind==='woodpost'){
  const ripe=gatherPostTargets(complete(w),b).filter(g=>(w.facilities[key(g)]?.growth??1)>=.35).sort((x,y)=>(w.facilities[key(y)]?.growth??1)-(w.facilities[key(x)]?.growth??1));
  if(ripe.length){
   const gf=w.facilities[key(ripe[0])];
   if(gf)gf.growth=Math.max(0,(gf.growth??1)-.28);
   f.stock.fuel=Math.min(8,f.stock.fuel+3);
  }
 }
 if(b.kind==='intake'){
  const drawn=Math.min(INTAKE_DRAW,Math.floor(f.supply??0));
  if(drawn>0){f.supply=Math.max(0,(f.supply??0)-drawn);f.stock.water+=drawn;}
 }
 if(b.kind==='farm'){f.stock.food+=4;f.growth=0;}
 if(b.kind==='orchard'){f.stock.food+=12;f.growth=0;}
 if(b.kind==='rack'&&canWork(w,b,f)){f.stock.clay-=BATCH;f.drying=.001;}
 if(b.kind==='mill'&&canWork(w,b,f)){f.stock.clay-=BATCH;f.firing=3;}
 if(b.kind==='charburner'&&canWork(w,b,f)){f.stock.fuel-=2;f.firing=5;}
 if(b.kind==='kiln'&&canWork(w,b,f)){
  const plan=kilnFuelPlan(w,b,f);
  f.stock.green-=BATCH;
  if(plan.source==='charcoal')f.stock.charcoal-=1;
  else if(plan.source==='fuel')f.stock.fuel-=1;
  // Solar source consumes 0 fuel; strictly one branch executes (no double consumption).
  f.firing=plan.burnTime;
 }
 if(b.kind==='glazer'&&canWork(w,b,f)){
  const plan=kilnFuelPlan(w,b,f);
  f.stock.brick-=2;f.stock.clay-=1;
  if(plan.source==='charcoal')f.stock.charcoal-=1;
  else if(plan.source==='fuel')f.stock.fuel-=1;
  f.firing=plan.burnTime;
 }
}

function assignDrink(w:World,a:Agent,n:Nav){
 const tanks=waterHolders(w,true).filter(b=>(w.facilities[key(b)]?.stock.water??0)>=.25);
 if(!tanks.length)return false;
 tanks.sort((x,y)=>(Math.abs(x.x-a.pos.x)+Math.abs(x.z-a.pos.z)+Math.abs(x.y-a.pos.y)*2)-(Math.abs(y.x-a.pos.x)+Math.abs(y.z-a.pos.z)+Math.abs(y.y-a.pos.y)*2));
 for(const tank of tanks){
  const tk=key(tank);
  if(assignPath(w,a,n,tk)){
   if(a.job?.type==='haul'&&a.job.picked&&a.cargo)a.resumeJob=a.job;
   else a.resumeJob=undefined;
   a.job={type:'drink',at:tk};
   return true;
  }
 }
 return false;
}

function resumeInterruptedJob(w:World,a:Agent,n:Nav){
 const prev=a.resumeJob;a.resumeJob=undefined;
 if(!prev||prev.type!=='haul'||!prev.picked||!a.cargo)return;
 const target=n.byKey.get(prev.to);
 if(!target)return;
 const valid=target.site?!!w.sites[prev.to]&&buildMaterials(target.kind).some(([g,need])=>g===prev.good&&(w.sites[prev.to].deliveredByGood[g]??0)<need):!!w.facilities[prev.to]&&(target.kind!=='cistern'||w.facilities[prev.to].stock.water<CISTERN_CAPACITY);
 if(valid&&assignPath(w,a,n,prev.to))a.job={...prev,amount:a.cargo.amount};
}

function advance(w:World,a:Agent,dt:number,n:Nav){
 if(!walkable(w.blocks,a.pos)){a.pos=sides(a.pos).find(p=>n.reachable.has(key(p)))??sides(a.pos).find(p=>walkable(w.blocks,p))??camp;a.job=undefined;a.resumeJob=undefined;a.route=[];a.step=0;}
 const j=a.job;
 if(!j)return;
 const factor=a.stage==='hatchling'?.8:geckoWorkFactor(a);
 if(a.route.length){
  const next=a.route[0];const repaint=a.step===0&&(a.trailVersion??0)!==(w.trailVersion??0);
  if(repaint||!(n.edges.get(key(a.pos))??[]).some(p=>key(p)===key(next))){
   const target=j.type==='haul'?(j.picked?j.to:j.from):j.at;
   if(!assignPath(w,a,n,target)){a.job=undefined;a.route=[];a.step=0;}return;
  }
  const storm=activeWeather(w);
  const stormTravel=storm?.kind==='sandstorm'?1-.15*storm.severity:1;
  const techTravel=hasTech(w,'mechanics')?1.12:1;
  const rate=2.45*factor*stormTravel*techTravel*(phase(w)===3?.88:1)/travelCost(trailsOf(w),a.pos,next);
  a.stepRate=rate;
  a.step+=dt*rate;
  if(a.step>=1){
   a.pos=a.route.shift()!;
   a.step=a.route.length?Math.min(.99,a.step-1):0;
  }
  return;
 }
 const at=j.type==='haul'?(j.picked?j.to:j.from):j.at;
 if(!(n.door.get(at)??[]).some(p=>key(p)===key(a.pos))){if(!assignPath(w,a,n,at))a.job=undefined;return;}
 if(j.type==='drink'){
  const tankBlock=n.byKey.get(j.at),f=w.facilities[j.at];
  if(isWaterHolderBlock(tankBlock)&&f&&f.stock.water>=.25){
   const drink=Math.min(DRINK_RATION,f.stock.water);
   f.stock.water=Math.max(0,f.stock.water-drink);
   w.waterDrunk+=drink;
   a.needs.thirst=clamp100(a.needs.thirst+DRINK_RESTORE*(drink/DRINK_RATION));
   a.job=undefined;
   resumeInterruptedJob(w,a,n);
   return;
  }
  // Tank ran dry before arrival: try another reachable cistern, else release cleanly.
  a.job=undefined;
  if(!assignDrink(w,a,n))resumeInterruptedJob(w,a,n);
  return;
 }
 if(j.type==='eat'){
  const f=w.facilities[j.at];
  if(f&&f.stock.food>=1){f.stock.food-=1;a.needs.hunger=clamp100(a.needs.hunger+48);}
  a.job=undefined;return;
 }
 if(j.type==='socialize'){
  j.left-=dt;
  a.needs.happiness=clamp100(a.needs.happiness+1.8*dt);
  if(j.left<=0||routinePhase(w)!=='evening')a.job=undefined;
  return;
 }
 if(j.type==='sleep'){
  if(routinePhase(w)!=='sleep'||a.homeKey!==j.at)a.job=undefined;
  return;
 }
 if(j.type==='work'){
  j.left-=dt*factor;if(w.sites[j.at])w.sites[j.at].progress=Math.min(jobTime(n.byKey.get(j.at)!),Math.max(0,jobTime(n.byKey.get(j.at)!)-j.left));
  if(j.left<=0){finishWork(w,j.at);a.job=undefined;}return;
 }
 if(!j.picked){
  const from=w.facilities[j.from]?.stock;const amount=Math.min(from?.[j.good]??0,j.amount);if(!from||!amount){a.job=undefined;return;}
  from[j.good]-=amount;j.picked=true;j.amount=amount;a.cargo={good:j.good,amount};if(!assignPath(w,a,n,j.to))a.job=undefined;return;
 }
 const item=a.cargo;if(!item){a.job=undefined;return;}
 if(w.sites[j.to]){
  const site=w.sites[j.to],b=n.byKey.get(j.to)!,g=item.good as BuildMaterial;
  const targetNeed=META[b.kind].materials[g]??0;
  if(targetNeed<=0){a.job=undefined;return;}
  const have=site.deliveredByGood?.[g]??0,needed=Math.max(0,targetNeed-have),amount=Math.min(needed,item.amount);
  site.deliveredByGood={...site.deliveredByGood,[g]:have+amount};
  site.delivered+=amount;w.delivered+=amount;
  if(amount<item.amount){item.amount-=amount;a.job=undefined;return;}
 }else if(w.facilities[j.to]){
  const target=n.byKey.get(j.to),tf=w.facilities[j.to];
  if(target?.kind==='cistern'&&item.good==='water'){
   const space=Math.max(0,CISTERN_CAPACITY-tf.stock.water),accepted=Math.min(space,item.amount);
   tf.stock.water+=accepted;
   if(accepted<item.amount){item.amount-=accepted;a.job=undefined;return;}
  }else if(target?.kind==='depot'){
   const accepted=depotAccepts(tf,item.good)?Math.min(depotSpace(tf),item.amount):0;
   tf.stock[item.good]+=accepted;
   if(accepted<item.amount){item.amount-=accepted;a.job=undefined;return;}
  }else tf.stock[item.good]+=item.amount;
 }else {a.job=undefined;return;}
 a.cargo=undefined;a.job=undefined;
}

function releaseAgentOnDeath(w:World,a:Agent,cause:ShortageCause){
 if(a.cargo){
  if(a.cargo.good==='water'){
   let left=a.cargo.amount;
   for(const tank of cisterns(w,true)){
    const tf=w.facilities[key(tank)];if(!tf)continue;
    const accept=Math.min(left,Math.max(0,CISTERN_CAPACITY-tf.stock.water));
    tf.stock.water+=accept;left-=accept;
    if(left<=0)break;
   }
  }else{
   const drop=blank();drop[a.cargo.good]=a.cargo.amount;
   storeAtCamp(w,drop);
  }
  a.cargo=undefined;
 }
 a.homeKey=undefined;a.job=undefined;a.resumeJob=undefined;a.route=[];a.step=0;
 w.deaths.push({id:a.id,name:a.name,cause,day:day(w)});
}

function updateGeckoNeeds(w:World,dt:number,n:Nav,sun:boolean,p:number,coldLevel:number,heatLevel:number,warmThreshold:number){
 assignHomes(w);
 const bs=complete(w),mode=routinePhase(w),overtime=isOvertime(w);
 const foodDepots=bs.filter(b=>b.kind==='depot');
 const areaCache=new Map<string,Set<string>>();
 const areaOf=(a:Agent):{has(k:string):boolean}=>{
  if(n.reachable.has(key(a.pos)))return n.reachable;
  const k=key(a.pos);
  let area=areaCache.get(k);
  if(!area){area=componentFrom(w.blocks,a.pos);areaCache.set(k,area);}
  return area;
 };
 let warmCount=0,hungryCount=0;
 const survivors:Agent[]=[];
 const fallen:{name:string,cause:ShortageCause}[]=[];
 const hasShadedNursery=bs.some(b=>activeNursery(w,b));
 for(const a of w.agents){
  // Age progression: hatchlings mature into working adults (2× faster with a shaded nursery), adults age into elders and eventually pass of old age.
  const wasStage=a.stage;
  a.ageDays+=(a.stage==='hatchling'&&hasShadedNursery?2:1)*dt/(24*HOUR);
  a.stage=lifeStageForAge(a.ageDays);
  if(wasStage==='hatchling'&&a.stage==='adult'){
   a.job=undefined;
   w.notice=`${a.name} matured into an adult settler.`;
  }
  if(a.ageDays>=MAX_LIFESPAN_DAYS){
   releaseAgentOnDeath(w,a,'old_age');
   fallen.push({name:a.name,cause:'old_age'});
   continue;
  }
  // Hatchlings never take work/haul jobs; adults clear off-duty routines when work shift starts.
  if(a.stage==='hatchling'){
   if(a.job?.type==='work'||a.job?.type==='haul'){a.job=undefined;a.route=[];a.step=0;}
  }else if(mode==='work'&&(a.job?.type==='sleep'||a.job?.type==='socialize'||a.job?.type==='eat'))a.job=undefined;
  else if(mode!=='work'&&(a.job?.type==='work'||(a.job?.type==='haul'&&!a.job.picked))){a.job=undefined;a.route=[];a.step=0;}
  const area=areaOf(a);
  const {needs,crisis}=a;
  const childScale=a.stage==='hatchling'?.75:1;
  // Individual hunger: drains ~48/day (1 meal = +48 hunger = 1 food/gecko/day; hatchlings consume 0.75x).
  needs.hunger=clamp100(needs.hunger-.5*childScale*dt);
  if(needs.hunger<=52){
   const depot=foodDepots.find(b=>canReachBlock(w.blocks,area,b)&&(w.facilities[key(b)]?.stock.food??0)>=1);
   if(depot){
    w.facilities[key(depot)].stock.food-=1;
    needs.hunger=clamp100(needs.hunger+48);
   }
  }
  if(needs.hunger<40)hungryCount++;
  // Individual thirst: drains ~48/day (~1 water/gecko/day); heatwaves raise thirst unless shaded or passively cooled at home.
  const home=a.homeKey?n.byKey.get(a.homeKey):undefined;
  const hasAnyRoom=!!home&&!home.site&&isHousing(home.kind);
  const cooling=hasAnyRoom?homeCoolingLevel(bs,home!):0;
  const coolRelief=cooling>=2?.35:cooling===1?.6:1;
  const underAwning=n.byKey.get(key(a.pos))?.kind==='awning'&&!n.byKey.get(key(a.pos))?.site;
  const inShade=!sun||underAwning||!lit(bs,a.pos,p,.08);
  const heatRelief=Math.min(inShade?.35:1,coolRelief);
  const thirstMult=heatLevel>0&&sun?1+.35*heatLevel*heatRelief:1;
  needs.thirst=clamp100(needs.thirst-.5*childScale*thirstMult*dt);
  if(needs.thirst<=THIRST_SEEK_THRESHOLD&&a.job?.type!=='drink')assignDrink(w,a,n);
  // Individual warmth: depends on whether THIS gecko's assigned home is warm.
  const hasWarmBed=hasAnyRoom&&(w.facilities[a.homeKey!]?.heat??0)>=warmThreshold;
  if(hasWarmBed)warmCount++;
  const warmDelta=hasWarmBed
   ? (sun?1.2:.9)
   : sun
    ? (coldLevel>0?-coldLevel*.55:.35)
    : -(1.2+coldLevel*.7);
  needs.warmth=clamp100(needs.warmth+warmDelta*dt);
  // Individual rest: active work tires a gecko (overtime drains rest 2.2x faster); sleeping at home recovers fastest.
  const sleepingAtHome=a.job?.type==='sleep'&&a.route.length===0&&hasAnyRoom;
  const working=a.job?.type==='work'||a.job?.type==='haul';
  const fatigueMult=heatLevel>0&&sun?1+.45*heatLevel*heatRelief:1;
  const overtimeMult=overtime?2.2:1;
  const restDelta=sleepingAtHome?3.0:working?-.32*fatigueMult*overtimeMult:mode==='sleep'?(hasAnyRoom?2.1:.8):(hasAnyRoom?1.2:.7);
  needs.rest=clamp100(needs.rest+restDelta*dt);
  // Individual happiness: smoothly follows personal needs + passive cooling comfort during heatwaves.
  const heatComfort=heatLevel>0?(cooling>=2?14:cooling===1?8:-8*heatLevel):(cooling>=1?4:0);
  const targetHappy=clamp100(needs.hunger*.3+needs.thirst*.25+needs.warmth*.25+needs.rest*.2+heatComfort);
  needs.happiness=clamp100(needs.happiness+(targetHappy-needs.happiness)*Math.min(1,dt*.25));
  // Staged fatal countdowns at zero; recovering the need reverses the crisis cleanly.
  crisis.thirst=needs.thirst<=0?crisis.thirst+dt:Math.max(0,crisis.thirst-dt*3);
  crisis.hunger=needs.hunger<=0?crisis.hunger+dt:Math.max(0,crisis.hunger-dt*3);
  crisis.warmth=needs.warmth<=0?crisis.warmth+dt:Math.max(0,crisis.warmth-dt*3);
  const fatal:ShortageCause|null=crisis.thirst>=FATAL_THIRST_SECONDS?'thirst':crisis.hunger>=FATAL_HUNGER_SECONDS?'hunger':crisis.warmth>=FATAL_EXPOSURE_SECONDS?'exposure':null;
  if(fatal){
   releaseAgentOnDeath(w,a,fatal);
   fallen.push({name:a.name,cause:fatal});
   continue;
  }
  survivors.push(a);
 }
 w.agents=survivors;
 if(fallen.length){
  const last=fallen[fallen.length-1];
  w.notice=w.agents.length===0
   ? `The last settler (${last.name}) died of ${shortageCauseLabel(last.cause)}. The colony has fallen — restart when ready.`
   : `${last.name} died of ${shortageCauseLabel(last.cause)}. ${w.agents.length} ${w.agents.length===1?'gecko remains':'geckos remain'}.`;
 }
 w.hungry=hungryCount>0&&w.agents.length>0;
 if(!sun)w.warm=Math.min(w.agents.length,warmCount);
 w.cold=Math.max(0,w.agents.length-warmCount);
}

function dawn(w:World){
 const hungryCount=w.agents.filter(a=>a.needs.hunger<40).length;
 const thirstyCount=w.agents.filter(a=>a.needs.thirst<40).length;
 const coldCount=w.agents.filter(a=>a.needs.warmth<45).length;
 const avgHappy=w.agents.length?w.agents.reduce((n,a)=>n+a.needs.happiness,0)/w.agents.length:0;
 w.hungry=hungryCount>0;
 w.cold=coldCount;
 const homes=complete(w).filter(b=>isHousing(b.kind)&&reach(w,b));
 const beds=homes.reduce((n,b)=>n+bedsForBlock(b),0);
 const nurseries=w.blocks.filter(b=>activeNursery(w,b));
 const adults=w.agents.filter(a=>a.stage!=='hatchling').length;
 // Steady population growth: ~1 hatchling every 4 healthy days naturally, accelerated by shaded nurseries.
 if(!w.hungry&&thirstyCount===0&&w.cold===0&&avgHappy>=62&&adults>=2&&beds>w.agents.length&&w.agents.length<MAX_POP&&stored(w,'food')>=w.agents.length&&waterStored(w,true)>=w.agents.length){
  w.hatchProgress=(w.hatchProgress??0)+hatchRate(w,nurseries);
  if(w.hatchProgress>=1-1e-9){
   const due=Math.floor(w.hatchProgress+1e-9);
   const count=Math.min(due,beds-w.agents.length,MAX_POP-w.agents.length);
   w.hatchProgress=Math.max(0,w.hatchProgress-count);
   const hatched:string[]=[];
   const spawnSites=nurseries.length?[...nurseries,...homes]:homes;
   for(let i=0;i<count;i++){
    const site=spawnSites[i%spawnSites.length];
    const spawn=nav(w).door.get(key(site))?.[0]??hubTile(w.blocks);
    const child=createAgent(w.nextAgentId++,spawn,0);
    w.agents.push(child);
    hatched.push(child.name);
   }
   assignHomes(w);
   w.notice=nurseries.length
    ?`${hatched.length===1?`${hatched[0]} hatched`:`${hatched.join(' and ')} hatched`} in the shaded nursery!`
    :`${hatched[0]} hatched in your growing settlement!`;
  }else w.notice='The colony is fed, hydrated, and warm.';
 }
 else if(drinkingWaterWarning(w))w.notice=drinkingWaterWarning(w);
 else if(w.hungry)w.notice=`${hungryCount===1?'A gecko is':`${hungryCount} geckos are`} hungry. Add food plots or connect storehouse routes.`;
 else if(thirstyCount)w.notice=`${thirstyCount===1?'A gecko is':`${thirstyCount} geckos are`} thirsty. Keep cisterns stocked and reachable.`;
 else if(w.cold)w.notice=`${w.cold===1?'A gecko slept':`${w.cold} geckos slept`} cold. A sun-facing wall beside a home can store extra warmth.`;
 else if(droughtReserveWarning(w))w.notice=droughtReserveWarning(w);
 else w.notice='The colony is fed, hydrated, and warm.';
}

export function tick(w:World,dt:number){
 if(isColonyLost(w))return;
 const was=phase(w),prior=hour(w);w.time+=dt;const p=phase(w),sun=p!==3;
 const weather=activeWeather(w);
 const coldLevel=weather?.kind==='cold'?weather.severity:0;
 const heatLevel=weather?.kind==='heatwave'?weather.severity:0;
 const stormLevel=weather?.kind==='sandstorm'?weather.severity:0;
 const cropScale=(coldLevel===1?.85:coldLevel===2?.73:coldLevel===3?.62:1)*(stormLevel?1-.12*stormLevel:1);
 const dryScale=(coldLevel===1?.86:coldLevel===2?.75:coldLevel===3?.64:1)*(stormLevel?1-.22*stormLevel:1);
 const chargeScale=(coldLevel===1?.8:coldLevel===2?.68:coldLevel===3?.56:1)*(stormLevel?1-.15*stormLevel:1);
 const nightLoss=coldLevel===1?1.05:coldLevel===2?1.3:coldLevel===3?1.55:.77;
 const warmThreshold=coldLevel===1?18:coldLevel===2?23:coldLevel===3?28:12;
 const bs=complete(w),routeMap=nav(w);
 const fuelDepots=coldLevel>0&&w.coldFuelBackup?bs.filter(b=>b.kind==='depot'&&reach(w,b)):[];
 for(const b of bs){
  const f=w.facilities[key(b)];if(!f)continue;
  if(b.kind==='brush'&&(f.growth??1)<1){
   const nearWater=irrigationSources(bs,b).length>0||([[1,0],[-1,0],[0,1],[0,-1],[2,0],[-2,0],[0,2],[0,-2]] as const).some(([dx,dz])=>isRiverTile(b.x+dx,b.z+dz));
   f.growth=Math.min(1,(f.growth??1)+dt*(nearWater?1.6:1)/18);
  }
  if(isCrop(b.kind)){
   if(baseCells(b).some(c=>isRiverFertile(c))&&effectiveStreamFlow(w)>0)f.moisture=Math.max(f.moisture??0,.85);
   if((f.growth??0)<1&&(f.moisture??0)<=0)irrigatePlot(w,b);
   if(sun&&(f.moisture??0)>0){
    const direct=lit(bs,b,p,.19);
    if((f.growth??0)<1){
     const baseDays=b.kind==='orchard'?20:11;
     f.growth=Math.min(1,(f.growth??0)+dt*(direct?1:.55)*cropScale/baseDays);
     if(!(isRiverFertile(b)&&effectiveStreamFlow(w)>0))f.moisture=Math.max(0,(f.moisture??0)-dt*(direct?1:.6)*FARM_DRY_RATE);
    }
   }
  }
  if(b.kind==='intake'&&effectiveStreamFlow(w)>0)f.supply=Math.min(INTAKE_CAPACITY,(f.supply??0)+INTAKE_REFILL_RATE*effectiveStreamFlow(w)*dt);
  if(f.drying>0){f.drying+=dt*(sun?(lit(bs,b,p,.28)?1:.34)*dryScale:.12);if(f.drying>=11){f.drying=0;f.stock.green+=BATCH;}}
  if(f.firing>0){
   const speed=b.kind==='mill'?(blockPowerInfo(w,b).powered?1:0):(hasTech(w,'masonry')?1.2:1);
   f.firing-=dt*speed;
   if(f.firing<=0){
    f.firing=0;
    if(b.kind==='glazer'){f.stock.glazed+=2;}
    else if(b.kind==='charburner'){f.stock.charcoal+=2;}
    else if(b.kind==='mill'){f.stock.green+=BATCH;}
    else{f.stock.brick+=BATCH;w.produced+=BATCH;}
   }
  }
  if(isHousing(b.kind)||b.kind==='heat'){
   const charged=sun&&lit(bs,b,p);
   const cells=isHousing(b.kind)?baseCells(b):[];
   const adjacent=isHousing(b.kind)?bs.filter(n=>n.kind==='heat'&&cells.some(c=>Math.abs(n.x-c.x)+Math.abs(n.z-c.z)<=2&&Math.abs(n.y-c.y)<=1)):[];
   const buffer=adjacent.some(n=>w.facilities[key(n)].heat>=16);
   const change=(charged?(b.kind==='heat'?4.3:2.2)*chargeScale:0)-(b.kind==='heat'?.58:!sun&&buffer?.33:!sun?nightLoss:.46);
   f.heat=Math.max(0,Math.min(b.kind==='heat'?130:75,f.heat+change*dt));
   if(isHousing(b.kind)&&coldLevel>0&&w.coldFuelBackup&&reach(w,b)&&f.heat<warmThreshold+4){
    const supplier=fuelDepots.find(d=>(w.facilities[key(d)]?.stock.fuel??0)>=1);
    if(supplier){
     w.facilities[key(supplier)].stock.fuel-=1;
     f.heat=Math.min(75,f.heat+28);
     w.fuelBurnedForHeat+=1;
    }
   }
  }
 }
 stepAqueducts(w,dt);
 if(sun){
  for(const b of bs){
   if(b.kind!=='cistern')continue;
   const f=w.facilities[key(b)];if(!f||f.stock.water<=0)continue;
   const evap=Math.min(f.stock.water,cisternEvapRate(w,b,p)*dt);
   f.stock.water=Math.max(0,f.stock.water-evap);
   w.waterEvaporated+=evap;
  }
 }
 if(was===3&&p===0&&hour(w)>prior)dawn(w);
 updateGeckoNeeds(w,dt,routeMap,sun,p,coldLevel,heatLevel,warmThreshold);
 for(const a of w.agents)advance(w,a,dt,routeMap);
 for(const a of w.agents)if(!a.job&&(!isWorkHour(w)||a.needs.rest>=20))assign(w,a,nav(w),reserves(w));
}
