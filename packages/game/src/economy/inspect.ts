import {
 address,
 AQUEDUCT_IRRIGATION_RANGE,
 aqueductConnections,
 aqueductDownstream,
 baseCells,
 buildMaterials,
 COOLING_RANGE,
 coolingSources,
 elevation,
 entranceTile,
 FACINGS,
 GATHER_RANGE,
 gatherPostTargets,
 hasDirectionalEntrance,
 homeCoolingLevel,
 hubTile,
 IRRIGATION_RANGE,
 irrigationSources,
 isRiverFertile,
 key,
 lit,
 META,
 orientation,
 sides,
 travelCost,
 walkable,
 type Block,
 type Pos,
} from '../sim';
import { nurseryBonus, isSleepingIndoors, roomOccupants } from './agents';
import { nav, reach, reserves, route, trailsOf } from './nav';
import {
 blockPowerInfo,
 canWork,
 kilnFuelPlan,
 PUMP_MAX_LIFT,
 PUMP_POWER_DEMAND,
 windmillOutput,
} from './power';
import {
 AQUEDUCT_CAPACITY,
 BATCH,
 bedsForBlock,
 CISTERN_CAPACITY,
 CISTERN_SUN_SENSOR,
 complete,
 depotAccepts,
 depotCapacity,
 depotSpace,
 depotUsed,
 fmtQty,
 hasTech,
 materialLabels,
 geckoWorkFactor,
 isCrop,
 isHousing,
 isPowerNode,
 roleForBlock,
 siteMaterialsReady,
 sourceFor,
 stock,
 STUDY_KNOWLEDGE,
 type Agent,
 type Good,
 type World,
} from './types';
import {
 cisternDailyEvap,
 cisterns,
 cisternSummary,
 intakeSummary,
 pumpLinks,
 stored,
 waterCapacity,
 waterDays,
 waterStored,
} from './water';
import { effectiveStreamFlow, isWorkHour, phase } from './weather';

export type WellBeingFactor={id:string,label:string,active:boolean,detail:string};

export function colonyWellBeing(w:World){
 const n=w.agents.length;
 const avg=(fn:(a:Agent)=>number)=>n?w.agents.reduce((s,a)=>s+fn(a),0)/n:0;
 const bs=complete(w);
 const beds=bs.filter(b=>isHousing(b.kind)&&reach(w,b)).reduce((s,b)=>s+bedsForBlock(b),0);
 const hasShadeOrCooling=bs.some(b=>reach(w,b)&&(b.kind==='awning'||b.kind==='courtyard'||b.kind==='windcatcher'));
 const factors:WellBeingFactor[]=[
  {id:'hydration',label:'Hydration',active:n>0&&waterStored(w,true)>=n&&avg(a=>a.needs.thirst)>=65,detail:waterStored(w,true)>=n?'Drinking water stocked':'Need reachable water'},
  {id:'food',label:'Food',active:n>0&&stored(w,'food')>=n&&avg(a=>a.needs.hunger)>=65,detail:stored(w,'food')>=n?'Meals available':'Need food production'},
  {id:'shelter',label:'Shelter',active:n>0&&beds>=n,detail:`${beds} / ${n} beds`},
  {id:'warmth',label:'Warmth',active:n>0&&avg(a=>a.needs.warmth)>=65,detail:`Avg ${Math.round(avg(a=>a.needs.warmth))}%`},
  {id:'shade',label:'Shade & cooling',active:hasShadeOrCooling,detail:hasShadeOrCooling?'Shade or cooling built':'Add awning or windcatcher'},
  {id:'rest',label:'Rest & morale',active:n>0&&avg(a=>a.needs.rest)>=65&&avg(a=>a.needs.happiness)>=70,detail:`Morale ${Math.round(avg(a=>a.needs.happiness))}%`},
 ];
 const score=factors.filter(f=>f.active).length,maxScore=factors.length;
 const label=score>=6?'Thriving':score>=4?'Comfortable':score>=2?'Settling':'Struggling';
 const avgWorkPct=n?Math.round(avg(a=>a.stage==='hatchling'?1:geckoWorkFactor(a))*100):0;
 return {score,maxScore,label,avgWorkPct,factors};
}

export type Milestone={id:string,label:string,done:boolean};

export function blankCanvasMilestones(w:World):Milestone[]{
 const bs=complete(w);
 const beds=bs.filter(b=>isHousing(b.kind)&&reach(w,b)).reduce((s,b)=>s+bedsForBlock(b),0);
 return [
  {id:'water',label:'Connect a river intake & cistern',done:bs.some(b=>b.kind==='intake'&&reach(w,b))&&cisterns(w,true).length>0},
  {id:'food',label:'Grow irrigated food',done:bs.some(b=>isCrop(b.kind)&&reach(w,b))},
  {id:'shelter',label:'Build shelter for all settlers',done:w.agents.length>0&&beds>=w.agents.length},
  {id:'kiln',label:'Fire bricks at a kiln',done:bs.some(b=>b.kind==='kiln'&&reach(w,b))&&w.produced>0},
  {id:'shade',label:'Add shade or passive cooling',done:bs.some(b=>reach(w,b)&&(b.kind==='awning'||b.kind==='courtyard'||b.kind==='windcatcher'))},
 ];
}

export const buildingStatus=(w:World,b:Block)=>{
 const id=key(b),s=w.sites[id],f=w.facilities[id],n=nav(w),doors=n.door.get(id)??[];
 if(!doors.length){
  if(!b.site&&hasDirectionalEntrance(b.kind)&&sides(b).some(p=>n.reachable.has(key(p))))return 'Doorway blocked · face it toward a walkable path';
  return 'No walking route from the gate';
 }
 if(!reach(w,b)){
  if(b.site)return 'No walking route from the Colony Center · add stairs or clear a route';
  if(!b.site&&hasDirectionalEntrance(b.kind)&&!walkable(w.blocks,entranceTile(b)))return 'Doorway blocked · clear or rotate entrance';
  return 'No walking route from the Colony Center · add stairs or clear access';
 }
 if(b.site){
  const parts=buildMaterials(b.kind).map(([g,need])=>`${s.deliveredByGood?.[g]??0}/${need} ${materialLabels[g]}`);
  const ready=siteMaterialsReady(b.kind,s);
  const capNote=ready?(w.roleCaps.builder===0?' · idle: builders capped at 0':' · waiting for a builder'):(w.roleCaps.hauler===0?' · idle: haulers capped at 0':'');
  return `${parts.join(' · ')} delivered${capNote}`;
 }
 if(!f)return '';
 const pri=f.priority?' · High priority':'';
 if(f.paused)return b.kind==='kiln'&&f.firing?`Paused · finishing burn (${Math.round((7-f.firing)/7*100)}%)`:'Paused · workers released';
 if((f.staffCap??1)===0)return 'Idle · staffing set to 0';
 const role=roleForBlock(b);
 if(role&&w.roleCaps[role]===0&&(b.kind==='kiln'&&!f.firing||b.kind==='rack'&&!f.drying||b.kind==='farm'&&(f.growth??0)>=1||b.kind==='pit'||b.kind==='brush'||b.kind==='intake')){
  return `Idle · ${role} role capped at 0${pri}`;
 }
 if(b.kind==='study')return `Staffed research · +${STUDY_KNOWLEDGE} knowledge per study (${Math.floor(w.knowledge)} total)${pri}`;
 if(b.kind==='rack')return (f.drying?`Drying batch · ${Math.min(99,Math.round(f.drying/11*100))}%`:f.stock.green>=BATCH?`${f.stock.green} ready for the kiln`:f.stock.clay<BATCH?'Waiting for clay':'Waiting for a worker to mold clay')+pri;
 if(b.kind==='kiln'){
  const plan=kilnFuelPlan(w,b,f);
  return (f.firing?`Firing · ${Math.round(Math.max(0,1-f.firing/7)*100)}%`:f.stock.green<BATCH?'Waiting for dried bricks':plan.source==='none'?'Waiting for solar, charcoal, or brushwood':`Ready · ${plan.label}`)+pri;
 }
 if(b.kind==='glazer'){
  const plan=kilnFuelPlan(w,b,f);
  return (f.firing?`Glazing · ${Math.round(Math.max(0,1-f.firing/8)*100)}%`:f.stock.brick<2?'Waiting for fired bricks':f.stock.clay<1?'Waiting for clay':plan.source==='none'?'Waiting for solar, charcoal, or brushwood':`Ready · ${plan.label}`)+pri;
 }
 if(b.kind==='charburner')return (f.firing?`Charring brushwood · ${Math.round((5-f.firing)/5*100)}%`:f.stock.fuel<2?'Waiting for 2 brushwood':'Ready · 2 brushwood → 2 charcoal (5.0s)')+pri;
 if(b.kind==='windmill'){
  const pw=blockPowerInfo(w,b);
  return `Generating ${windmillOutput(w,b)} torque · Network ${pw.supply} supply / ${pw.demand} load (${pw.shortfall>0?`shortfall -${pw.shortfall}`:`${pw.available} spare`})`;
 }
 if(b.kind==='shaft'){
  const pw=blockPowerInfo(w,b);
  return pw.connected?`Drive active · Network ${pw.supply} supply / ${pw.demand} load (${pw.shortfall>0?`shortfall -${pw.shortfall}`:`${pw.available} spare`})`:'Disconnected drive · link to a Windmill with adjacent shafts';
 }
 if(b.kind==='pump'){
  const pw=blockPowerInfo(w,b),{source,outlet,lift}=pumpLinks(w,b);
  const sf=source?w.facilities[key(source)]:undefined,of=outlet?w.facilities[key(outlet)]:undefined;
  const avail=source?(source.kind==='intake'?(sf?.supply??0):(sf?.stock.water??0)):0;
  const outCap=outlet?(outlet.kind==='aqueduct'?AQUEDUCT_CAPACITY:CISTERN_CAPACITY):0;
  const outFull=outlet&&of?of.stock.water>=outCap-1e-6:false;
  const state=!pw.powered?(pw.connected?`Power shortfall (-${pw.shortfall}) · needs ${PUMP_POWER_DEMAND} torque`:`Unpowered · needs ${PUMP_POWER_DEMAND} torque`):!source?'No lower water source beside pump':!outlet?`No higher aqueduct/cistern within +${PUMP_MAX_LIFT} levels`:avail<=1e-6?'Stopped · source dry':outFull?'Stopped · outlet full':`Pumping +${lift}L (${META[source.kind].name} → ${META[outlet.kind].name})`;
  return `${state} · ${PUMP_POWER_DEMAND} torque · max lift +${PUMP_MAX_LIFT}L`+pri;
 }
 if(b.kind==='mill'){
  const pw=blockPowerInfo(w,b);
  const pDesc=!pw.connected?'Unpowered · connect to a Windmill via Drive shafts':pw.shortfall>0?`Power shortfall (-${pw.shortfall}) · add generation or pause a load`:f.firing?`Pressing dry clay · ${Math.round((3-f.firing)/3*100)}%`:f.stock.clay<BATCH?'Waiting for 4 clay':`Powered (${pw.supply}/${pw.demand}) · ready to press 4 dry clay`;
  return pDesc+pri;
 }
 if(b.kind==='mirror'){
  const p=phase(w),bs=complete(w),sunlit=p!==3&&lit(bs,b,p,.6);
  const nearKiln=bs.some(n=>(n.kind==='kiln'||n.kind==='glazer')&&Math.abs(n.y-b.y)<=1&&Math.abs(n.x-b.x)+Math.abs(n.z-b.z)<=2);
  return sunlit?(nearKiln?'Focusing direct sunlight · zero-fuel kiln heat active (2-tile reach)':'In sun · place within 2 tiles of a kiln to supply solar heat'):p===3?'Night · kiln falls back to charcoal or brushwood':'Shaded · kiln falls back to charcoal or brushwood';
 }
 if(b.kind==='depot')return `${depotUsed(f)} / ${depotCapacity(f)} capacity · ${f.stock.brick} bricks · ${f.stock.food} food in store`;
 if(b.kind==='cistern'){
  const tanks=cisterns(w,true),evapDay=cisternDailyEvap(w,b),shaded=phase(w)!==3&&!lit(complete(w),b,phase(w),CISTERN_SUN_SENSOR);
  const exposure=phase(w)===3?`~${fmtQty(evapDay)}/day evap`:shaded?`Shaded (~${fmtQty(evapDay)}/day evap)`:`In sun (~${fmtQty(evapDay)}/day evap)`;
  const base=`${cisternSummary(w,f)} · ${exposure}`;
  return tanks.length>1?`${base} (colony: ${fmtQty(waterStored(w,true))} / ${waterCapacity(w,true)} · ${waterDays(w).toFixed(1)}d)`:base;
 }
 if(b.kind==='aqueduct'){
  const bs=complete(w),targets=aqueductDownstream(bs,b),dir=FACINGS[orientation(b)].label.toLowerCase();
  const conn=aqueductConnections(bs,b);
  const watered=bs.filter(p=>isCrop(p.kind)&&baseCells(p).some(c=>c.y<=b.y&&b.y-c.y<=2&&Math.abs(b.x-c.x)+Math.abs(b.z-c.z)<=AQUEDUCT_IRRIGATION_RANGE)).length;
  const linkNote=conn.hasCistern?'Connected to Cistern · ':'';
  const outDesc=targets.length?`flowing ${dir} to ${targets.map(t=>META[t.kind].name).join(' & ')}`:'outlet blocked (no downstream target)';
  const irrigNote=watered?` · Irrigating ${watered} ${watered===1?'plot':'plots'} within ${AQUEDUCT_IRRIGATION_RANGE} tiles`:` · Irrigates crops within ${AQUEDUCT_IRRIGATION_RANGE} tiles`;
  return `${linkNote}${fmtQty(f.stock.water)} / ${AQUEDUCT_CAPACITY} water · ${outDesc}${irrigNote}`;
 }
 if(b.kind==='intake')return `${intakeSummary(w,f)}${f.stock.water>0?` · ${f.stock.water} ready to haul`:''}${pri}`;
 if(b.kind==='heat'){
  const bs=complete(w),p=phase(w),charging=p!==3&&lit(bs,b,p);
  const homeNearby=bs.some(n=>isHousing(n.kind)&&baseCells(n).some(c=>Math.abs(b.x-c.x)+Math.abs(b.z-c.z)<=2&&Math.abs(b.y-c.y)<=1));
  const state=charging?'Charging in sun':p===3?(f.heat>=16?'Radiating stored heat':'Cool'):'Shaded (not charging)';
  const buf=homeNearby?(f.heat>=16?'buffering homes within 2 tiles':'too cool to buffer home'):'place within 2 tiles of homes to buffer nights';
  return `${Math.round(f.heat)} / 130 warmth · ${state} · ${buf}`;
 }
 if(b.kind==='windcatcher'){
  const bs=complete(w);
  const cooledHomes=bs.filter(h=>isHousing(h.kind)&&baseCells(h).some(c=>Math.abs(b.x-c.x)+Math.abs(b.z-c.z)<=COOLING_RANGE&&Math.abs(b.y-c.y)<=2));
  return `Passive cooling tower · covers ${COOLING_RANGE}-tile radius (${cooledHomes.length} ${cooledHomes.length===1?'home':'homes'} cooled)`;
 }
 if(isHousing(b.kind)){
  const occ=roomOccupants(w,b),cap=bedsForBlock(b),bs=complete(w);
  const cool=homeCoolingLevel(bs,b);
  const hasTower=baseCells(b).some(c=>coolingSources(bs,c).length>0);
  const coolDesc=cool>=2?'Passively cooled (strong heatwave comfort)':cool===1?(hasTower?'Cooled by Windcatcher':'Shaded courtyard cooling'):'Uncooled (warm in heatwaves)';
  return `${Math.round(f.heat)} warmth · ${occ.length} / ${cap} beds · ${coolDesc}${occ.length?` (${occ.map(a=>a.name).join(', ')})`:''}`;
 }
 if(b.kind==='nursery')return lit(w.blocks,b,2)?'Afternoon sun · no growth bonus':`${hasTech(w,'nursery_craft')?'Insulated hatchery':'Afternoon shade'} · +${Math.round(nurseryBonus(w)*1000)/10}% per healthy dawn · 2× maturation`;
 if(isCrop(b.kind)){
  const tag=b.kind==='orchard'?'Terraced orchard (8 food) · ':b.y>elevation(b.x,b.z)?'Rooftop garden · ':'';
  if(f.stock.food>0)return `${tag}${f.stock.food} food ready to haul${pri}`;
  if((f.growth??0)>=1)return `${tag}Ripe · waiting for harvest${pri}`;
  if((f.moisture??0)<=0){
   const nearby=irrigationSources(complete(w),b).filter(c=>reach(w,c));
   if(!nearby.length)return `${tag}Dry soil · place a cistern within ${IRRIGATION_RANGE} tiles or feed by aqueduct${pri}`;
   if(waterStored(w,true)>0&&waterStored(w,true)<=w.waterReserve)return `${tag}Dry soil · drinking water reserve active${pri}`;
   return `${tag}Dry soil · waiting for water in nearby cistern${pri}`;
  }
  if(isRiverFertile(b)&&effectiveStreamFlow(w)>0)return `${tag}Naturally fertile riverbank · Crop growth ${Math.round((f.growth??0)*100)}%${pri}`;
  return `${tag}Irrigated (${Math.round((f.moisture??0)*100)}% soil) · Crop growth ${Math.round((f.growth??0)*100)}%${pri}`;
 }
 const activeNames=w.agents.filter(a=>a.job?.type==='work'&&a.job.at===id).map(a=>a.name);
 const activeNote=activeNames.length?`Actively collected by ${activeNames.join(', ')}`:'';
 if(b.kind==='woodpost'){
  const groves=gatherPostTargets(complete(w),b);
  const ready=groves.filter(g=>(w.facilities[key(g)]?.growth??1)>=.35);
  if(!groves.length)return `No desert scrub within ${GATHER_RANGE} tiles · place near or plant scrub${pri}`;
  if(f.stock.fuel>=8)return `Full (8/8 brushwood) · waiting for hauler${pri}`;
  if(!ready.length)return `Waiting for ${groves.length} scrub ${groves.length===1?'grove':'groves'} to regrow · ${f.stock.fuel}/8 brushwood${pri}`;
  return `${activeNote||`Ready (${groves.length} ${groves.length===1?'grove':'groves'} in range)`} · ${f.stock.fuel}/8 brushwood${pri}`;
 }
 if(b.kind==='brush'){
  const g=Math.round((f.growth??1)*100);
  const nearPost=complete(w).some(p=>p.kind==='woodpost'&&Math.abs(p.x-b.x)+Math.abs(p.z-b.z)<=GATHER_RANGE&&Math.abs(p.y-b.y)<=2);
  const who=activeNote?`${activeNote} · `:nearPost?'Harvested by Brushwood post · ':'';
  return `${who}${g<35?`Regrowing (${g}%)`:`Mature scrub (${g}%)`} · ${f.stock.fuel} brushwood ready${pri}`;
 }
 return b.kind==='pit'?`${activeNote?`${activeNote} · `:''}${f.stock.clay} clay ready to haul${pri}`:b.kind==='stairs'?'Geckos can climb from the lower end':'Connected to the Colony Center';
};

export type GeckoInspection={
 id:number,name:string,pos:Pos,
 homePos:Pos|null,homeLabel:string,
 jobLabel:string,destinationPos:Pos|null,destinationLabel:string,
 cargoLabel:string,unmetNeeds:string[],workFactorPct:number
};

export function inspectGecko(w:World,agentId:number):GeckoInspection|null{
 const a=w.agents.find(x=>x.id===agentId);
 if(!a)return null;
 const n=nav(w);
 const homeBlock=a.homeKey?n.byKey.get(a.homeKey):undefined;
 const validHome=homeBlock&&!homeBlock.site&&isHousing(homeBlock.kind)?homeBlock:undefined;
 const homePos=validHome?{x:validHome.x,y:validHome.y,z:validHome.z}:null;
 const homeLabel=validHome?`${META[validHome.kind].name} (${address(validHome)} · L${validHome.y})`:'No assigned home';
 let jobLabel=isWorkHour(w)?'Idle':'Off-duty';
 let destKey:string|null=null;
 const j=a.job;
 if(j){
  if(j.type==='haul'){
   destKey=j.picked?j.to:j.from;
   jobLabel=j.picked?`Hauling ${j.amount} ${j.good}`:`Fetching ${j.amount} ${j.good}`;
  }else if(j.type==='work'){
   destKey=j.at;
   const b=n.byKey.get(j.at);
   jobLabel=b?.site?`Building ${META[b.kind].name}`:b?`Working at ${META[b.kind].name}`:'Working';
  }else if(j.type==='drink'){destKey=j.at;jobLabel='Seeking drinking water';}
  else if(j.type==='eat'){destKey=j.at;jobLabel='Going to eat';}
  else if(j.type==='socialize'){destKey=j.at;jobLabel='Socializing';}
  else if(j.type==='sleep'){destKey=j.at;jobLabel=isSleepingIndoors(w,a)?'Sleeping indoors':'Heading home to sleep';}
 }
 const destBlock=destKey?n.byKey.get(destKey):undefined;
 const destinationPos=destBlock?{x:destBlock.x,y:destBlock.y,z:destBlock.z}:null;
 const destinationLabel=destBlock?`${META[destBlock.kind].name}${destBlock.site?' plan':''} (${address(destBlock)} · L${destBlock.y})`:destKey?'Destination removed':'None';
 const unmetNeeds:string[]=[];
 if(a.needs.thirst<40)unmetNeeds.push(`${a.needs.thirst<15?'Dehydrated':'Thirsty'} (${Math.round(a.needs.thirst)}%)`);
 if(a.needs.hunger<40)unmetNeeds.push(`${a.needs.hunger<15?'Starving':'Hungry'} (${Math.round(a.needs.hunger)}%)`);
 if(a.needs.warmth<40)unmetNeeds.push(`${a.needs.warmth<15?'Freezing':'Cold'} (${Math.round(a.needs.warmth)}%)`);
 if(a.needs.rest<35)unmetNeeds.push(`${a.needs.rest<15?'Exhausted':'Tired'} (${Math.round(a.needs.rest)}%)`);
 if(!validHome)unmetNeeds.push('No home');
 return {
  id:a.id,name:a.name,pos:{...a.pos},
  homePos,homeLabel,jobLabel,destinationPos,destinationLabel,
  cargoLabel:a.cargo?`${a.cargo.amount} ${a.cargo.good}`:'',
  unmetNeeds,workFactorPct:Math.round(geckoWorkFactor(a)*100),
 };
}

export type StallReason='none'|'broken_access'|'no_labor'|'no_input'|'full_storage'|'paused';
export type SupplyRoute={kind:'gate'|'input'|'output',label:string,good?:Good,points:Pos[],cost:number};
export type WorkplaceDiagnosis={stall:StallReason,explanation:string,routes:SupplyRoute[]};

export function diagnoseWorkplace(w:World,b:Block):WorkplaceDiagnosis{
 const id=key(b),n=nav(w),f=w.facilities[id],s=w.sites[id],routes:SupplyRoute[]=[];
 const bestPathBetween=(fromDoors:Pos[],toId:string)=>{
  let bestPts:Pos[]|null=null,bestCost=Infinity;
  const tr=trailsOf(w);
  for(const sd of fromDoors){
   const pts=route(w,n,sd,toId);
   if(!pts||pts.length<1)continue;
   let cost=0;
   for(let i=0;i<pts.length-1;i++)cost+=travelCost(tr,pts[i],pts[i+1]);
   if(cost<bestCost){bestCost=cost;bestPts=pts;}
  }
  return bestPts?{pts:bestPts,cost:bestCost}:null;
 };
 const makeRoute=(kind:SupplyRoute['kind'],label:string,fromDoors:Pos[],toId:string,good?:Good)=>{
  const res=bestPathBetween(fromDoors,toId);
  if(!res)return;
  routes.push({kind,label,good,points:res.pts,cost:res.cost});
 };
 const goodLabel=(g:Good)=>g==='green'?'dry clay':g==='brick'?'sunbrick':g==='fuel'?'brushwood':g;
 // 1) Colony Center access route
 makeRoute('gate','Colony Center',[hubTile(w.blocks)],id);
 const doors=n.door.get(id)??[];
 if(doors.length){
  const bs=complete(w).filter(x=>reach(w,x));
  const bestSource=(g:Good)=>{
   const pool=bs.filter(x=>key(x)!==id&&(sourceFor[g].includes(x.kind)||(x.kind==='depot'&&(w.facilities[key(x)]?.stock[g]??0)>0)));
   const stocked=pool.filter(x=>(w.facilities[key(x)]?.stock[g]??0)>0);
   const list=stocked.length?stocked:pool;
   let best:{b:Block,cost:number,doors:Pos[]}|null=null;
   for(const src of list){
    const sDoors=n.door.get(key(src))??[];if(!sDoors.length)continue;
    const res=bestPathBetween(sDoors,id);
    if(res&&(!best||res.cost<best.cost))best={b:src,cost:res.cost,doors:sDoors};
   }
   return best;
  };
  const bestSink=(g:Good,kinds:Block['kind'][])=>{
   const pool=bs.filter(x=>key(x)!==id&&kinds.includes(x.kind)&&(x.kind!=='depot'||(depotAccepts(w.facilities[key(x)],g)&&depotSpace(w.facilities[key(x)])>0))&&(x.kind!=='cistern'||(w.facilities[key(x)]?.stock.water??0)<CISTERN_CAPACITY));
   let best:{b:Block,cost:number}|null=null;
   for(const dst of pool){
    const res=bestPathBetween(doors,key(dst));
    if(res&&(!best||res.cost<best.cost))best={b:dst,cost:res.cost};
   }
   return best;
  };
  // 2) Input supply routes
  const inputs:Good[]=b.site?buildMaterials(b.kind).map(([g])=>g):b.kind==='rack'||b.kind==='mill'?['clay']:b.kind==='charburner'?['fuel']:b.kind==='kiln'?['green','charcoal','fuel']:b.kind==='glazer'?['brick','clay','charcoal','fuel']:b.kind==='cistern'?['water']:[];
  for(const g of inputs){
   const src=bestSource(g);
   if(src)makeRoute('input',`${META[src.b.kind].name} (${goodLabel(g)})`,src.doors,id,g);
  }
  // 3) Output delivery routes
  if(!b.site){
   const outMap:Partial<Record<Block['kind'],{g:Good,sinks:Block['kind'][]}>>={
    pit:{g:'clay',sinks:['rack','depot']},
    brush:{g:'fuel',sinks:['charburner','kiln','glazer','depot']},
    woodpost:{g:'fuel',sinks:['charburner','kiln','glazer','depot']},
    charburner:{g:'charcoal',sinks:['kiln','glazer','depot']},
    rack:{g:'green',sinks:['kiln','depot']},
    kiln:{g:'brick',sinks:['depot']},
    glazer:{g:'glazed',sinks:['depot']},
    farm:{g:'food',sinks:['depot']},
    orchard:{g:'food',sinks:['depot']},
    intake:{g:'water',sinks:['cistern']},
   };
   const out=outMap[b.kind];
   if(out){
    const dst=bestSink(out.g,out.sinks);
    if(dst)makeRoute('output',`${META[dst.b.kind].name} (${goodLabel(out.g)})`,doors,key(dst.b),out.g);
   }
  }
 }
 // 4) Distinct stall classification
 if(!doors.length||!reach(w,b)){
  return {stall:'broken_access',explanation:buildingStatus(w,b),routes};
 }
 if(f?.paused)return {stall:'paused',explanation:'Paused · workers released',routes};
 if(b.site&&s){
  if(!siteMaterialsReady(b.kind,s)){
   if(w.roleCaps.hauler===0||!w.agents.length)return {stall:'no_labor',explanation:'No labor · haulers unavailable or capped at 0',routes};
   const missingGood=buildMaterials(b.kind).find(([g,need])=>(s.deliveredByGood?.[g]??0)<need&&stock(w)[g]<=0&&!w.agents.some(a=>a.cargo?.good===g));
   if(missingGood)return {stall:'no_input',explanation:`No input · no ${materialLabels[missingGood[0]]} available to deliver`,routes};
   return {stall:'none',explanation:'Awaiting material delivery',routes};
  }
  if(!reserves(w).busy.has(id)&&(w.roleCaps.builder===0||!w.agents.length||!isWorkHour(w))){
   return {stall:'no_labor',explanation:`No labor · ${w.roleCaps.builder===0?'builders capped at 0':!isWorkHour(w)?'off-duty':'no builder available'}`,routes};
  }
  return {stall:'none',explanation:'Construction ready',routes};
 }
 if(!f)return {stall:'none',explanation:'',routes};
 const fullAtSite=(b.kind==='pit'&&f.stock.clay>=12)||(b.kind==='brush'&&f.stock.fuel>=8)||(b.kind==='intake'&&f.stock.water>=8)||(b.kind==='farm'&&f.stock.food>=10)||(b.kind==='rack'&&f.stock.green>8)||(b.kind==='kiln'&&f.stock.brick>=12)||(b.kind==='glazer'&&f.stock.glazed>=8)||(b.kind==='charburner'&&f.stock.charcoal>=8)||(b.kind==='depot'&&depotSpace(f)===0)||(b.kind==='cistern'&&f.stock.water>=CISTERN_CAPACITY);
 if(fullAtSite)return {stall:'full_storage',explanation:'Full storage · output buffer or storehouse is full',routes};
 if(isPowerNode(b.kind)){
  const pw=blockPowerInfo(w,b);
  if(pw.network&&pw.network.nodes.length>1)routes.push({kind:'gate',label:`Power network (${pw.supply} supply / ${pw.demand} load)`,points:pw.network.nodes.map(x=>({x:x.x,y:x.y,z:x.z})),cost:pw.network.nodes.length});
  if((b.kind==='mill'||b.kind==='pump')&&!pw.powered)return {stall:'no_input',explanation:pw.connected?`Power shortfall (-${pw.shortfall}) · network needs more Windmills or fewer loads`:'Unpowered · connect to a Windmill using Drive shafts',routes};
 }
 if(b.kind==='rack'&&f.drying===0&&f.stock.clay<BATCH)return {stall:'no_input',explanation:'No input · waiting for clay delivery',routes};
 if(b.kind==='mill'&&f.firing===0&&f.stock.clay<BATCH)return {stall:'no_input',explanation:'No input · waiting for 4 clay',routes};
 if(b.kind==='charburner'&&f.firing===0&&f.stock.fuel<2)return {stall:'no_input',explanation:'No input · waiting for 2 brushwood',routes};
 if(b.kind==='kiln'&&f.firing===0&&(f.stock.green<BATCH||kilnFuelPlan(w,b,f).source==='none'))return {stall:'no_input',explanation:`No input · waiting for ${f.stock.green<BATCH?'dried bricks':'solar, charcoal, or brushwood'}`,routes};
 if(b.kind==='glazer'&&f.firing===0&&(f.stock.brick<2||f.stock.clay<1||kilnFuelPlan(w,b,f).source==='none'))return {stall:'no_input',explanation:`No input · waiting for ${f.stock.brick<2?'fired bricks':f.stock.clay<1?'clay':'solar, charcoal, or brushwood'}`,routes};
 if(b.kind==='intake'&&(f.supply??0)<1)return {stall:'no_input',explanation:'No input · stream basin is dry',routes};
 if(isCrop(b.kind)&&(f.growth??0)<1&&(f.moisture??0)<=0)return {stall:'no_input',explanation:'No input · dry soil needs nearby cistern water or aqueduct',routes};
 const role=roleForBlock(b);
 if(canWork(w,b,f)&&!reserves(w).busy.has(id)){
  if((f.staffCap??1)===0)return {stall:'no_labor',explanation:'No labor · site staffing set to 0',routes};
  if(role&&w.roleCaps[role]===0)return {stall:'no_labor',explanation:`No labor · ${role} role capped at 0`,routes};
  if(!isWorkHour(w))return {stall:'no_labor',explanation:'No labor · colony is off-duty',routes};
  if(!w.agents.length)return {stall:'no_labor',explanation:'No labor · no settlers available',routes};
 }
 return {stall:'none',explanation:'Operating normally',routes};
}

export const foodDays=(w:World)=>w.agents.length?stored(w,'food')/w.agents.length:0;
