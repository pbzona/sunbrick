import { fastestRoute,trailCheck,travelCost,type TrailMap } from './trails';
import { type Block,type BuildMaterial,type Kind,type MapId,type Pos,type Tool,type Facing, address,adjacentPerimeter,aqueductConnections,aqueductDownstream,AQUEDUCT_IRRIGATION_RANGE,baseCells,blockSize,blockSunFraction,buildMaterials,COOLING_RANGE,coolingSources,elevation,FACINGS,GATHER_RANGE,gatherPostTargets,getMapDef,homeCoolingLevel,hubTile,isBuild,isNaturalPatch,isRiverFertile,isRiverTile,key,lookup,MAPS,occupiedCells,setActiveMap,sides,up,links,paths,validation,lit,META, orientation,hasDirectionalEntrance,entranceTile,walkable,camp,IRRIGATION_RANGE,irrigationSources } from './sim';
export const GOODS=['clay','fuel','charcoal','green','brick','glazed','food','water'] as const;
export type Good=typeof GOODS[number];
export type Stock=Record<Good,number>;
export const blank=():Stock=>({clay:0,fuel:0,charcoal:0,green:0,brick:0,glazed:0,food:0,water:0});
export const HOUR=4;
export const DAY_SECONDS=24*HOUR;
export const BASE_SIM_RATE=.4; // 1× calm default: 240 real seconds (4.0 min) per 24h game day
export const SPEED_RATES:Record<number,number>={0:0,1:BASE_SIM_RATE,2:1,4:2.4};
export const simRateForSpeed=(speed:number)=>SPEED_RATES[speed]??Math.max(0,speed*BASE_SIM_RATE);
export const realSecondsPerDay=(speed:number)=>{const r=simRateForSpeed(speed);return r>0?DAY_SECONDS/r:Infinity;};
export const BATCH=4, MAX_POP=18;
export const INTAKE_CAPACITY=16, INTAKE_START_SUPPLY=12, INTAKE_DRAW=4, INTAKE_REFILL_RATE=.5;
export const CISTERN_CAPACITY=48, WATER_PER_GECKO_DAY=1;
export const AQUEDUCT_CAPACITY=4, AQUEDUCT_FLOW_RATE=1.2;
export const CISTERN_SUN_SENSOR=.28, CISTERN_EVAP_SUN=.04, CISTERN_EVAP_SHADE=.01;
export const DRINK_RATION=1, DRINK_RESTORE=52, THIRST_SEEK_THRESHOLD=48;
export const FATAL_THIRST_SECONDS=96, FATAL_HUNGER_SECONDS=144, FATAL_EXPOSURE_SECONDS=72;
export const IRRIGATION_COST=1, FARM_DRY_RATE=1/18;
const BINS=32;
export const DEPOT_GOODS=['brick','glazed','food','clay','fuel','charcoal','green'] as const;
export type DepotGood=typeof DEPOT_GOODS[number];
export const DEPOT_CAPACITY=160;
export const DEFAULT_DEPOT_TARGETS:Record<DepotGood,number>={brick:32,glazed:12,food:28,clay:8,fuel:6,charcoal:8,green:8};
export type Facility={stock:Stock,drying:number, firing:number, heat:number, growth?:number, moisture?:number, supply?:number, paused?:boolean, priority?:boolean, staffCap?:number, accepts?:Partial<Record<DepotGood,boolean>>, targets?:Partial<Record<DepotGood,number>>, capacity?:number};
export type Site={delivered:number,deliveredByGood:Partial<Record<BuildMaterial,number>>,progress:number,priority:boolean};
export const ROOM_BEDS=6, COURTYARD_BEDS=18, HALL_BEDS=14, DEFAULT_SHIFT_HOURS=14;
export const isHousing=(kind:Kind)=>kind==='room'||kind==='hall'||kind==='courtyard';
export const bedsForBlock=(b:Pick<Block,'kind'>)=>b.kind==='hall'?HALL_BEDS:b.kind==='courtyard'?COURTYARD_BEDS:b.kind==='room'?ROOM_BEDS:0;
export const ROLES=['farmer','gatherer','kiln','builder','hauler'] as const;
export type Role=typeof ROLES[number];
export type RoleCaps=Record<Role,number>;
const defaultRoleCaps=():RoleCaps=>({farmer:MAX_POP,gatherer:MAX_POP,kiln:MAX_POP,builder:MAX_POP,hauler:MAX_POP});
export type TechId='masonry'|'hydrology'|'orchards'|'ceramics'|'passive_cooling'|'solar_heat'|'nursery_craft'|'mechanics';
export type TechDef={id:TechId,name:string,tier:1|2|3,cost:number,requires:readonly TechId[],summary:string,unlocks?:readonly Kind[]};
export const TECHS:readonly TechDef[]=[
 {id:'masonry',name:'Kiln Masonry',tier:1,cost:25,requires:[],summary:'Fires kiln batches 20% faster and opens advanced masonry crafts.'},
 {id:'hydrology',name:'Canal Hydrology',tier:1,cost:30,requires:[],summary:'Cuts daytime cistern evaporation by 25% and opens terrace waterworks.'},
 {id:'ceramics',name:'Glazed Ceramics',tier:2,cost:50,requires:['masonry'],summary:'Unlocks the Glaze kiln to fire glazed tiles from Sunbricks and clay.',unlocks:['glazer']},
 {id:'nursery_craft',name:'Hatchery Craft',tier:2,cost:55,requires:['masonry'],summary:'Unlocks the shaded Nursery to hatch bonus geckos and double maturation speed.',unlocks:['nursery']},
 {id:'mechanics',name:'Wind Mechanics',tier:2,cost:70,requires:['masonry','hydrology'],summary:'Unlocks Windmills, Drive shafts, Brick presses, and Water pumps (+12% walking speed).',unlocks:['windmill','shaft','mill','pump']},
 {id:'orchards',name:'Terrace Arboriculture',tier:2,cost:45,requires:['hydrology'],summary:'Unlocks 2×2 Terraced orchards on canyon soil: slower growing, 12-food yield.',unlocks:['orchard']},
 {id:'solar_heat',name:'Solar Optics',tier:3,cost:85,requires:['ceramics'],summary:'Unlocks the Solar concentrator for zero-fuel daytime kiln firing.',unlocks:['mirror']},
 {id:'passive_cooling',name:'Courtyard Architecture',tier:3,cost:90,requires:['ceramics'],summary:'Unlocks 3×3 Courtyard villas (18 beds) and 3-story Windcatchers for heatwave comfort.',unlocks:['courtyard','windcatcher']},
] as const;
export const STUDY_KNOWLEDGE=1;
export const OFF_PATH_GATHER_RANGE=3, OFF_PATH_CONSTRUCTION_RANGE=4;
export type Job={type:'haul',from:string,to:string,good:Good,amount:number,picked:boolean}|{type:'work',at:string,left:number}|{type:'drink',at:string}|{type:'eat',at:string}|{type:'socialize',at:string,left:number}|{type:'sleep',at:string};
export type RoutinePhase='work'|'evening'|'sleep';
export type GeckoNeeds={hunger:number,thirst:number,rest:number,warmth:number,happiness:number};
export type GeckoCrisis={hunger:number,thirst:number,warmth:number};
export type ShortageCause='hunger'|'thirst'|'exposure'|'old_age';
export type ShortageStage='ok'|'warning'|'impaired'|'critical';
export type ShortageAlert={agentId:number,name:string,cause:ShortageCause,stage:ShortageStage,hoursLeft:number};
export type DeathRecord={id:number,name:string,cause:ShortageCause,day:number};
export type LifeStage='hatchling'|'adult'|'elder';
export const HATCHLING_MATURE_DAYS=3, ELDER_AGE_DAYS=32, MAX_LIFESPAN_DAYS=45;
export const lifeStageForAge=(ageDays:number):LifeStage=>ageDays<HATCHLING_MATURE_DAYS?'hatchling':ageDays<ELDER_AGE_DAYS?'adult':'elder';
export type Agent={id:number,name:string,pos:Pos,route:Pos[],step:number,stepRate?:number,trailVersion?:number,homeKey?:string,ageDays:number,stage:LifeStage,job?:Job,resumeJob?:Job,cargo?:{good:Good,amount:number},needs:GeckoNeeds,crisis:GeckoCrisis};
export type World={mapId:MapId,blocks:Block[],trails?:TrailMap,trailVersion?:number,facilities:Record<string,Facility>,sites:Record<string,Site>,agents:Agent[],nextAgentId:number,hatchProgress?:number,deaths:DeathRecord[],time:number,shiftHours:number,roleCaps:RoleCaps,dedicatedHaulers:number,knowledge:number,unlockedTechs:TechId[],streamFlow:number,waterReserve:number,waterDrunk:number,waterEvaporated:number,coldFuelBackup:boolean,fuelBurnedForHeat:number,hungry:boolean,warm:number,cold:number,notice:string,produced:number,delivered:number};
const GECKO_NAMES=['Taro','Sora','Bram','Kipa','Nori','Pebble','Milo','Tessa','Roko','Luma','Cinder','Oren','Kestrel','Piko','Sable','Bina','Dune','Kova','Yarrow','Mica','Tala','Flint'] as const;
export const geckoNameForId=(id:number)=>{
 const base=GECKO_NAMES[id%GECKO_NAMES.length],cycle=Math.floor(id/GECKO_NAMES.length);
 return cycle?`${base} ${cycle+1}`:base;
};
const defaultNeeds=():GeckoNeeds=>({hunger:85,thirst:85,rest:90,warmth:85,happiness:85});
const defaultCrisis=():GeckoCrisis=>({hunger:0,thirst:0,warmth:0});
const clamp100=(n:number)=>Math.max(0,Math.min(100,n));
const facility=(stock:Partial<Stock>={}):Facility=>({stock:{...blank(),...stock},drying:0,firing:0,heat:50});
const pos=(x:number,y:number,z:number):Pos=>({x,y,z});
const createAgent=(id:number,p:Pos=camp,ageDays=4):Agent=>({id,name:geckoNameForId(id),pos:p,route:[],step:0,ageDays,stage:lifeStageForAge(ageDays),needs:defaultNeeds(),crisis:defaultCrisis()});
export const isColonyLost=(w:World)=>w.agents.length===0;
export const restartColony=(mapId?:MapId):World=>newWorld(mapId);
export const shortageCauseLabel=(cause:ShortageCause)=>cause==='thirst'?'dehydration':cause==='hunger'?'starvation':cause==='old_age'?'old age':'exposure';
export function geckoShortage(a:Agent):ShortageAlert|null{
 const checks:{cause:ShortageCause,need:number,crisis:number,limit:number,drain:number}[]=[
  {cause:'thirst',need:a.needs.thirst,crisis:a.crisis.thirst,limit:FATAL_THIRST_SECONDS,drain:.5},
  {cause:'hunger',need:a.needs.hunger,crisis:a.crisis.hunger,limit:FATAL_HUNGER_SECONDS,drain:.5},
  {cause:'exposure',need:a.needs.warmth,crisis:a.crisis.warmth,limit:FATAL_EXPOSURE_SECONDS,drain:1.2},
 ];
 let best:ShortageAlert|null=null;
 const rank:Record<ShortageStage,number>={ok:0,warning:1,impaired:2,critical:3};
 for(const c of checks){
  const stage:ShortageStage=c.need<=0||c.crisis>0?'critical':c.need<15?'impaired':c.need<40?'warning':'ok';
  if(stage==='ok')continue;
  const secondsLeft=Math.max(0,(c.limit-c.crisis)+(c.need>0?c.need/c.drain:0));
  const alert:ShortageAlert={agentId:a.id,name:a.name,cause:c.cause,stage,hoursLeft:secondsLeft/HOUR};
  if(!best||rank[alert.stage]>rank[best.stage]||(rank[alert.stage]===rank[best.stage]&&alert.hoursLeft<best.hoursLeft))best=alert;
 }
 return best;
}
export function colonyShortageWarning(w:World){
 if(!w.agents.length){
  const last=w.deaths[w.deaths.length-1];
  return last?`Colony lost: ${last.name} died of ${shortageCauseLabel(last.cause)}. Restart when ready.`:'Colony lost. Restart when ready.';
 }
 let urgent:ShortageAlert|null=null;
 const rank:Record<ShortageStage,number>={ok:0,warning:1,impaired:2,critical:3};
 for(const a of w.agents){
  const s=geckoShortage(a);
  if(!s)continue;
  if(!urgent||rank[s.stage]>rank[urgent.stage]||(rank[s.stage]===rank[urgent.stage]&&s.hoursLeft<urgent.hoursLeft))urgent=s;
 }
 if(!urgent||urgent.stage==='warning')return '';
 const label=shortageCauseLabel(urgent.cause),hrs=Math.max(.1,urgent.hoursLeft).toFixed(1);
 return urgent.stage==='critical'
  ? `${urgent.name} is dying of ${label} — ${hrs}h to intervene.`
  : `${urgent.name} has severe ${label} (impaired work) — ${hrs}h to intervene.`;
}
export function geckoWorkFactor(a:Agent){
 if(a.stage==='hatchling')return 0;
 const {hunger,thirst,rest,warmth,happiness}=a.needs;
 let factor=a.stage==='elder'?.9:1;
 if(hunger<15)factor-=.38;else if(hunger<40)factor-=.22;
 if(thirst<15)factor-=.38;else if(thirst<40)factor-=.22;
 if(warmth<15)factor-=.32;else if(warmth<40)factor-=.18;
 if(rest<15)factor-=.3;else if(rest<35)factor-=.18;
 if(happiness<40)factor-=.1;
 else if(hunger>=75&&thirst>=70&&rest>=70&&warmth>=70&&happiness>=75)factor+=.1;
 return Math.max(.4,Math.min(1.15,factor));
}
export function geckoNeedSummary(a:Agent){
 if(a.stage==='hatchling')return `Hatchling · ${Math.max(0,HATCHLING_MATURE_DAYS-a.ageDays).toFixed(1)}d to adult`;
 const pct=Math.round(geckoWorkFactor(a)*100);
 const alert=geckoShortage(a);
 if(alert?.stage==='critical')return `${pct}% work · Critical ${shortageCauseLabel(alert.cause)} (${Math.max(.1,alert.hoursLeft).toFixed(1)}h)`;
 if(a.job?.type==='drink')return `${pct}% work · Seeking water`;
 if(a.job?.type==='eat')return `${pct}% work · Eating`;
 if(a.job?.type==='socialize')return `${pct}% work · Socializing`;
 if(a.job?.type==='sleep')return `${pct}% work · Sleeping`;
 const {hunger,thirst,rest,warmth}=a.needs,issues:string[]=[];
 if(thirst<40)issues.push(thirst<15?'Dehydrated':'Thirsty');
 if(hunger<40)issues.push(hunger<15?'Starving':'Hungry');
 if(warmth<40)issues.push(warmth<15?'Freezing':'Cold');
 if(rest<35)issues.push(rest<15?'Exhausted':'Tired');
 if(!a.homeKey)issues.push('Homeless');
 if(issues.length)return `${pct}% work · ${issues.join(', ')}`;
 return pct>100?`${pct}% work · Thriving`:`${pct}% work · Steady`;
}
export function newWorld(mapId:MapId='canyon-terraces'):World{
 const def=setActiveMap(mapId);
 const hy=elevation(def.hub.x,def.hub.z);
 const hubBlock:Block={x:def.hub.x,y:hy,z:def.hub.z,kind:'depot',facing:def.hub.facing,fixed:true};
 // Clean blank-canvas start: only the Colony Center hub, natural clay/desert-plant nodes, and 6 starting geckos.
 const blocks:Block[]=[
  hubBlock,
  ...def.pits.map(([x,z]):Block=>({x,y:elevation(x,z),z,kind:'pit',fixed:true})),
  ...def.brushes.map(([x,z]):Block=>({x,y:elevation(x,z),z,kind:'brush'})),
 ];
 const hubDoor=entranceTile(hubBlock);
 const candidates:Pos[]=[hubDoor,...sides(hubDoor),...sides(hubBlock)].filter(p=>walkable(blocks,p));
 const starterSpawns=Array.from({length:6},(_,i)=>candidates[i%candidates.length]??hubDoor);
 const w:World={mapId:def.id,blocks,trails:{[key(hubDoor)]:hubDoor},trailVersion:0,facilities:{},sites:{},agents:starterSpawns.map((p,i)=>createAgent(i,p,4+i)),nextAgentId:starterSpawns.length,deaths:[],time:7*HOUR,shiftHours:DEFAULT_SHIFT_HOURS,roleCaps:defaultRoleCaps(),dedicatedHaulers:0,knowledge:0,unlockedTechs:[],streamFlow:1,waterReserve:0,waterDrunk:0,waterEvaporated:0,coldFuelBackup:false,fuelBurnedForHeat:0,hungry:false,warm:6,cold:0,notice:`${def.name}: Colony Center established on open canyon stone. Lay paths from the entrance, reach the river, and build your settlement.`,produced:0,delivered:0};
 for(const b of blocks)w.facilities[key(b)]={...facility(b.kind==='depot'?{food:28,water:18,clay:16,brick:12}:{}),growth:b.kind==='brush'?1:undefined};
 assignHomes(w);
 return w;
}
/** Established starter town fixture used by focused unit tests for individual mechanics. */
export function newEstablishedWorld():World{
 setActiveMap('canyon-terraces');
 const blocks:Block[]=[
  {...pos(5,0,5),kind:'room',facing:2},
  {...pos(6,0,6),kind:'depot',facing:2,fixed:true},     // 2×2: (6..7, 0, 6..7), doorway (6,0,8)
  {...pos(9,0,6),kind:'cistern',facing:2},              // 2×2: (9..10, 0, 6..7)
  {...pos(2,0,5),kind:'pit',fixed:true},
  {...pos(10,0,3),kind:'brush',fixed:true},
  {...pos(2,0,4),kind:'rack',facing:2},                 // 2×1: (2..3, 0, 4)
  {...pos(6,0,3),kind:'kiln',facing:2},                 // 2×2×2: (6..7, 0..1, 3..4), doorway (6,0,5)
  {...pos(11,0,6),kind:'farm'},{...pos(11,0,7),kind:'farm'},
  {...pos(3,0,2),kind:'deck'},{...pos(2,0,3),kind:'deck'},{...pos(3,0,3),kind:'deck'},
  {...pos(3,0,1),kind:'stairs',facing:2},
  {...pos(1,-1,10),kind:'stairs',facing:0},{...pos(1,-2,11),kind:'deck'},{...pos(2,-2,11),kind:'stairs',facing:3},
  {...pos(3,-2,12),kind:'intake',facing:2,fixed:true},  // 2×1: (3..4, -2, 12) facing S into river z=13
 ];
 const starterTrail=[
  // Colony Center & eastern supply street (depot doorway (6,0,8), cistern (9..10,6..7), starting farms (11,6..7))
  pos(5,0,8),pos(6,0,8),pos(7,0,8),pos(8,0,8),pos(9,0,8),pos(10,0,8),pos(11,0,8),pos(12,0,8),pos(12,0,7),pos(12,0,6),
  // Central avenue (starting room doorway (5,0,6), kiln doorway (6,0,5), eastern lane & brushwood spur)
  pos(5,0,7),pos(5,0,6),pos(4,0,6),pos(4,0,5),pos(6,0,5),pos(7,0,5),pos(8,0,5),pos(8,0,6),pos(8,0,7),pos(8,0,4),pos(9,0,4),pos(9,0,3),
  // Western workshop spur (rack & clay bank)
  pos(3,0,6),pos(3,0,5),pos(2,0,5),
  // South-west stair switchback to the canyon stream intake
  pos(4,0,8),pos(3,0,8),pos(2,0,8),pos(1,0,8),pos(1,0,9),
  pos(1,-1,11),pos(3,-2,11),
 ];
 const starterPos=[[5,8],[4,8],[6,8],[7,8],[5,7],[4,6]];
 const w:World={mapId:'canyon-terraces',blocks,trails:Object.fromEntries(starterTrail.map(p=>[key(p),p])),trailVersion:0,facilities:{},sites:{},agents:starterPos.map(([x,z],i)=>createAgent(i,pos(x,0,z),4+i)),nextAgentId:starterPos.length,deaths:[],time:7*HOUR,shiftHours:DEFAULT_SHIFT_HOURS,roleCaps:defaultRoleCaps(),dedicatedHaulers:0,knowledge:0,unlockedTechs:[],streamFlow:1,waterReserve:0,waterDrunk:0,waterEvaporated:0,coldFuelBackup:false,fuelBurnedForHeat:0,hungry:false,warm:6,cold:0,notice:'The colony is settling in. Geckos gather clay, brushwood, and stream water.',produced:0,delivered:0};
 for(const b of blocks)w.facilities[key(b)]={...facility(b.kind==='depot'?{food:24,brick:14}:{}),growth:b.kind==='farm'||b.kind==='brush'?1:undefined,moisture:b.kind==='farm'?1:undefined,supply:b.kind==='intake'?INTAKE_START_SUPPLY:undefined};
 assignHomes(w);
 return w;
}
export function serializeWorld(w:World){return JSON.stringify(w);}
export function deserializeWorld(raw:string|null):World|null{
 if(!raw)return null;
 try{
  const saved=JSON.parse(raw) as World|null;
  if(!saved||!Array.isArray(saved.blocks)||!Array.isArray(saved.agents)||!Array.isArray(saved.deaths)||!Array.isArray(saved.unlockedTechs)||!saved.facilities||!saved.sites||!saved.roleCaps)return null;
  const mapIds=new Set<string>(MAPS.map(m=>m.id));
  const mapId:MapId=typeof saved.mapId==='string'&&mapIds.has(saved.mapId)?saved.mapId as MapId:'canyon-terraces';
  saved.mapId=mapId;
  setActiveMap(mapId);
  for(const role of ROLES)if(!Number.isFinite(saved.roleCaps[role]))return null;
  const validTechIds=new Set<string>(TECHS.map(t=>t.id));
  if(saved.unlockedTechs.some(t=>!validTechIds.has(t)))return null;
  if(!Number.isFinite(saved.time)||!Number.isFinite(saved.shiftHours)||!Number.isFinite(saved.dedicatedHaulers)||!Number.isFinite(saved.knowledge)||!Number.isFinite(saved.streamFlow)||!Number.isFinite(saved.waterReserve)||!Number.isFinite(saved.waterDrunk)||!Number.isFinite(saved.waterEvaporated)||!Number.isFinite(saved.fuelBurnedForHeat)||typeof saved.coldFuelBackup!=='boolean'||!Number.isFinite(saved.nextAgentId))return null;
  if(!saved.blocks.some(b=>b.kind==='depot'&&b.fixed))return null;
  for(const a of saved.agents){
   if(!Number.isFinite(a?.id)||typeof a.name!=='string'||!a.needs||!a.crisis||!Number.isFinite(a.ageDays))return null;
   if(!['hatchling','adult','elder'].includes(a.stage))return null;
   const {hunger,thirst,rest,warmth,happiness}=a.needs;
   if(![hunger,thirst,rest,warmth,happiness,a.crisis.hunger,a.crisis.thirst,a.crisis.warmth].every(Number.isFinite))return null;
  }
  for(const f of Object.values(saved.facilities)){
   if(!f?.stock)return null;
   for(const g of GOODS)if(!Number.isFinite(f.stock[g]))return null;
   if(f.supply!==undefined&&!Number.isFinite(f.supply))return null;
   if(f.moisture!==undefined&&!Number.isFinite(f.moisture))return null;
  }
  return saved;
 }catch{return null;}
}
export const day=(w:World)=>Math.floor(w.time/(24*HOUR))+1;
export const hour=(w:World)=>w.time/HOUR%24;
export const shiftHoursSinceDawn=(w:World)=>(hour(w)-7+24)%24;
export const routinePhase=(w:World):RoutinePhase=>{
 const h=shiftHoursSinceDawn(w),shift=Math.max(4,Math.min(22,w.shiftHours));
 if(h<shift)return 'work';
 return h<Math.min(22.5,shift+2)?'evening':'sleep';
};
export const isWorkHour=(w:World)=>routinePhase(w)==='work';
export const isOvertime=(w:World)=>isWorkHour(w)&&shiftHoursSinceDawn(w)>=DEFAULT_SHIFT_HOURS;
export const phaseAt=(h:number)=>h>=7&&h<10?0:h>=10&&h<14?1:h>=14&&h<19?2:3;
export const phase=(w:World)=>phaseAt(hour(w));
export type WeatherKind='temperate'|'cold'|'drought'|'heatwave'|'sandstorm';
export type WeatherSeverity=1|2|3;
export type WeatherEvent={cycle:number,kind:Exclude<WeatherKind,'temperate'>,startDay:number,duration:number,severity:WeatherSeverity};
export const TEMPERATE_RECOVERY_DAYS=3;
const weatherSeverityForCycle=(cycle:number):WeatherSeverity=>cycle<=2?1:cycle<=4?2:3;
const weatherDurationForCycle=(cycle:number)=>cycle<=2?2:cycle<=4?3:4;
const OPENING_CYCLES:WeatherEvent['kind'][]=['cold','drought','heatwave','drought','cold','sandstorm'];
const LATER_CYCLES:WeatherEvent['kind'][]=['heatwave','drought','cold','sandstorm'];
export function weatherEventForCycle(cycle:number):WeatherEvent{
 let startDay=4;
 for(let c=1;c<cycle;c++)startDay+=weatherDurationForCycle(c)+TEMPERATE_RECOVERY_DAYS;
 const kind=cycle<=OPENING_CYCLES.length?OPENING_CYCLES[cycle-1]:LATER_CYCLES[(cycle-OPENING_CYCLES.length-1)%LATER_CYCLES.length];
 return {cycle,kind,startDay,duration:weatherDurationForCycle(cycle),severity:weatherSeverityForCycle(cycle)};
}
export function weatherSchedule(count=6,fromCycle=1):WeatherEvent[]{
 return Array.from({length:count},(_,i)=>weatherEventForCycle(fromCycle+i));
}
export function activeWeather(w:World):WeatherEvent|null{
 const d=day(w);
 for(let c=1;c<200;c++){
  const ev=weatherEventForCycle(c);
  if(d<ev.startDay)return null;
  if(d<ev.startDay+ev.duration)return ev;
 }
 return null;
}
export function upcomingWeather(w:World,count=3):WeatherEvent[]{
 const d=day(w),out:WeatherEvent[]=[];
 for(let c=1;out.length<count&&c<200;c++){
  const ev=weatherEventForCycle(c);
  if(ev.startDay>d)out.push(ev);
 }
 return out;
}
export function weatherForecast(w:World,count=3){
 const current=activeWeather(w),upcoming=upcomingWeather(w,count),next=upcoming[0];
 return {current,next,upcoming,daysUntilNext:Math.max(0,next.startDay-day(w)),isTemperate:!current};
}
export const weatherKindLabel=(k:WeatherKind)=>k==='cold'?'Cold snap':k==='drought'?'Drought':k==='heatwave'?'Heatwave':k==='sandstorm'?'Sandstorm':'Temperate';
export const weatherSeverityLabel=(s:WeatherSeverity)=>s===1?'Mild':s===2?'Moderate':'Severe';
export type TempBand='cold'|'cool'|'mild'|'warm'|'hot';
export type TempUnit='C'|'F';
export const toDisplayTemp=(celsius:number,unit:TempUnit='C')=>unit==='F'?Math.round(celsius*9/5+32):Math.round(celsius);
export const formatTemp=(celsius:number,unit:TempUnit='C')=>`${toDisplayTemp(celsius,unit)}°${unit}`;
export const formatTempRange=(range:{low:number,high:number},unit:TempUnit='C')=>`${toDisplayTemp(range.low,unit)}°–${toDisplayTemp(range.high,unit)}°${unit}`;
const weatherTempOffset=(kind:WeatherKind,severity:WeatherSeverity=1)=>kind==='cold'?-(5+severity*4):kind==='drought'?(1+severity*3):kind==='heatwave'?(6+severity*4):kind==='sandstorm'?2:0;
export function ambientTemp(w:World){
 const h=hour(w),ev=activeWeather(w);
 const base=22-7*Math.cos(((h-4)/24)*Math.PI*2);
 return Math.round(base+(ev?weatherTempOffset(ev.kind,ev.severity):0));
}
export function weatherTempRange(kind:WeatherKind,severity:WeatherSeverity=1){
 const offset=weatherTempOffset(kind,severity);
 return {low:15+offset,high:29+offset};
}
export const tempBand=(c:number):TempBand=>c<=10?'cold':c<=16?'cool':c<=28?'mild':c<=33?'warm':'hot';
export const isCold=(w:World)=>activeWeather(w)?.kind==='cold';
export const isDrought=(w:World)=>activeWeather(w)?.kind==='drought';
export const isHeatwave=(w:World)=>activeWeather(w)?.kind==='heatwave';
export const isSandstorm=(w:World)=>activeWeather(w)?.kind==='sandstorm';
export function activeWeatherEffects(w:World):string[]{
 const ev=activeWeather(w);
 if(!ev)return ['Normal travel, solar drying, and thirst','Full stream replenishment and heat recovery'];
 if(ev.kind==='cold')return [
  `Heavy overnight heat loss & reduced solar charge (${weatherSeverityLabel(ev.severity).toLowerCase()})`,
  w.coldFuelBackup?'Backup hearth fuel ON · burns brushwood to warm cold homes':'Backup hearth fuel OFF · enable in ledger to burn brushwood',
 ];
 if(ev.kind==='drought')return ['Stream replenishment halted (0/hr)','Higher cistern evaporation (+25%)'];
 if(ev.kind==='heatwave')return [
  `Higher thirst (+${Math.round(35*ev.severity)}%) and outdoor fatigue (+${Math.round(45*ev.severity)}%)`,
  'Shade cuts heatwave thirst and fatigue penalties by 65%',
 ];
 return [
  `Dust slows walking & hauling (−${Math.round(15*ev.severity)}% speed)`,
  `Dust dims solar drying (−${Math.round(22*ev.severity)}% rack drying)`,
 ];
}
export const effectiveStreamFlow=(w:World)=>isDrought(w)?0:Math.max(0,w.streamFlow);
export function droughtDaysRemaining(w:World){
 const ev=activeWeather(w);
 if(ev?.kind!=='drought')return 0;
 const endHours=(ev.startDay+ev.duration-1)*24;
 return Math.max(0,(endHours-w.time/HOUR)/24);
}
export function droughtReserveWarning(w:World){
 const days=waterDays(w);
 const active=activeWeather(w);
 if(active?.kind==='drought'){
  const left=droughtDaysRemaining(w);
  if(days<left)return `Water reserves (${days.toFixed(1)}d) will run out before stream flow resumes in ${left.toFixed(1)}d.`;
  return '';
 }
 const fc=weatherForecast(w,1);
 if(fc.next.kind==='drought'&&fc.daysUntilNext<=2&&days<fc.next.duration){
  return `Drought in ${fc.daysUntilNext}d (${fc.next.duration}d dry): reserves (${days.toFixed(1)}d) below drought length.`;
 }
 return '';
}
export const nextCold=(w:World)=>{
 if(isCold(w))return 0;
 const d=day(w);
 for(let c=1;c<200;c++){const ev=weatherEventForCycle(c);if(ev.kind==='cold'&&ev.startDay>d)return ev.startDay-d;}
 return 0;
};
export const clock=(w:World)=>`${String(Math.floor(hour(w))).padStart(2,'0')}:${String(Math.floor(hour(w)%1*60)).padStart(2,'0')}`;
const complete=(w:World)=>w.blocks.filter(b=>!b.site);
export const stock=(w:World):Stock=>{const total=blank();for(const f of Object.values(w.facilities))for(const g of GOODS)total[g]+=f.stock[g];return total;};
export const cisterns=(w:World,onlyReachable=true)=>complete(w).filter(b=>b.kind==='cistern'&&(!onlyReachable||reach(w,b)));
export const isWaterHolderBlock=(b?:Block)=>!!b&&!b.site&&(b.kind==='cistern'||(b.kind==='depot'&&!!b.fixed));
export const waterHolders=(w:World,onlyReachable=true)=>complete(w).filter(b=>isWaterHolderBlock(b)&&(b.kind==='cistern'||(w.facilities[key(b)]?.stock.water??0)>0)&&(!onlyReachable||reach(w,b)));
export const waterStored=(w:World,onlyReachable=true)=>waterHolders(w,onlyReachable).reduce((n,b)=>n+(w.facilities[key(b)]?.stock.water??0),0);
export const waterCapacity=(w:World,onlyReachable=true)=>cisterns(w,onlyReachable).length*CISTERN_CAPACITY+complete(w).filter(b=>b.kind==='depot'&&b.fixed&&(w.facilities[key(b)]?.stock.water??0)>0&&(!onlyReachable||reach(w,b))).reduce((n,b)=>n+Math.ceil(w.facilities[key(b)]?.stock.water??0),0);
export const waterDemandPerDay=(w:World)=>w.agents.length*WATER_PER_GECKO_DAY;
export const waterDays=(w:World)=>{const d=waterDemandPerDay(w);return d>0?waterStored(w,true)/d:0;};
export function withdrawWater(w:World,amount:number,fromKey?:string){
 if(amount<=0)return 0;
 const tanks=waterHolders(w,true).filter(b=>!fromKey||key(b)===fromKey);
 let left=amount,taken=0;
 for(const b of tanks){
  const f=w.facilities[key(b)];if(!f||f.stock.water<=0)continue;
  const draw=Math.min(left,f.stock.water);
  f.stock.water-=draw;taken+=draw;left-=draw;
  if(left<=0)break;
 }
 return taken;
}
export const stored=(w:World,g:Good)=>g==='water'?waterStored(w,true):w.blocks.reduce((n,b)=>n+(!b.site&&b.kind==='depot'?(w.facilities[key(b)]?.stock[g]??0):0),0);
export const hasTech=(w:World,id:TechId)=>w.unlockedTechs.includes(id);
export const requiredTechFor=(kind:Kind)=>TECHS.find(t=>t.unlocks?.includes(kind));
export const isToolUnlocked=(w:World,tool:Tool)=>{
 if(!isBuild(tool))return true;
 const req=requiredTechFor(tool);
 return !req||hasTech(w,req.id);
};
export const visibleTools=(w:World,list:readonly Tool[]):Tool[]=>list.filter(t=>isToolUnlocked(w,t));
export function canUnlockTech(w:World,id:TechId){
 const tech=TECHS.find(t=>t.id===id);
 if(!tech)return 'Unknown technology.';
 if(hasTech(w,id))return 'Already unlocked.';
 const missing=tech.requires.filter(req=>!hasTech(w,req)).map(req=>TECHS.find(t=>t.id===req)?.name??req);
 if(missing.length)return `Requires ${missing.join(' and ')} first.`;
 if(w.knowledge<tech.cost)return `Need ${tech.cost} knowledge (${Math.floor(w.knowledge)} available).`;
 return '';
}
export function unlockTech(w:World,id:TechId){
 const why=canUnlockTech(w,id);
 if(why)return why;
 const tech=TECHS.find(t=>t.id===id)!;
 w.knowledge-=tech.cost;
 w.unlockedTechs=[...w.unlockedTechs,id];
 w.notice=`Researched ${tech.name}: ${tech.summary}`;
 return '';
}
export const unsupported=(w:World,p:Pos,tool:Tool,facing:Facing)=>{
 if(isBuild(tool)&&!isToolUnlocked(w,tool)){const req=requiredTechFor(tool)!;return `${META[tool].name} requires ${req.name} research.`;}
 return validation(w.blocks,p,tool,Infinity,facing);
};
export function addSite(w:World,p:Pos,tool:Block['kind'],facing:Facing){
 const why=unsupported(w,p,tool,facing);if(why)return why;
 if(tool==='brush'){
  w.blocks=[...w.blocks,{...p,kind:'brush',facing,site:false}];
  w.facilities[key(p)]={...facility(),growth:.15};
  pruneTrails(w);
  w.notice='Desert scrub planted; grows faster near water.';
  return '';
 }
 if(tool==='farm'&&p.y===elevation(p.x,p.z)){
  // Ground food plots sow directly into natural soil (free, no masonry box); rooftop gardens still build a planter frame.
  const moist=isRiverFertile(p)&&effectiveStreamFlow(w)>0?1:0;
  w.blocks=[...w.blocks,{...p,kind:'farm',facing,site:false}];
  w.facilities[key(p)]={...facility(),growth:.05,moisture:moist};
  pruneTrails(w);
  w.notice=moist?'Crops sown in moist riverbank soil.':'Crops sown; keep moist with a nearby cistern, aqueduct, or riverbank.';
  return '';
 }
 w.blocks=[...w.blocks,{...p,kind:tool,facing,site:true}];w.sites[key(p)]={delivered:0,deliveredByGood:{},progress:0,priority:false};return '';
}
export function siteMaterialsReady(kind:Kind,site:Site){
 return buildMaterials(kind).every(([g,need])=>(site.deliveredByGood?.[g]??0)>=need);
}
export function formatMaterialCost(kind:Kind){
 const labels:Record<BuildMaterial,string>={clay:'clay',brick:'sunbrick',glazed:'glazed'};
 const parts=buildMaterials(kind).map(([g,n])=>`${n} ${labels[g]}`);
 return parts.length?parts.join(' + '):'Free';
}
const mapCache=new WeakMap<Block[],Nav>();
type Nav={trailVersion:number,reachable:Map<string,Pos>,edges:Map<string,Pos[]>,door:Map<string,Pos[]>,paved:Set<string>,pavedDist:Map<string,number>,byKey:Map<string,Block>};
function nav(w:World){
 const tv=w.trailVersion??0;
 const prior=mapCache.get(w.blocks);if(prior&&prior.trailVersion===tv)return prior;
 const reachable=paths(w.blocks),edges=new Map<string,Pos[]>();for(const p of reachable.values())edges.set(key(p),links(w.blocks,p));
 const byKey=new Map(w.blocks.map(b=>[key(b),b]));
 const trails=trailsOf(w);
 const isStairNode=(p:Pos)=>{
  const here=byKey.get(key(p)),below=byKey.get(key(up(p,-1)));
  return !!(here?.kind==='stairs'&&!here.site||below?.kind==='stairs'&&!below.site);
 };
 // Continuous paved network from the Colony Center entrance via path tiles, stairs, and paved roofs.
 const root=hubTile(w.blocks),rootId=key(root);
 const paved=new Set<string>([rootId]),pq:Pos[]=[root];
 for(let i=0;i<pq.length;i++){
  for(const q of edges.get(key(pq[i]))??[]){
   const id=key(q);
   if(paved.has(id))continue;
   if(trails[id]||id===rootId||isStairNode(q)){paved.add(id);pq.push(q);}
  }
 }
 // Bounded off-path walking distance from the paved Colony Center network.
 const pavedDist=new Map<string,number>();
 const dq:Pos[]=[];
 for(const id of paved){const p=reachable.get(id);if(p){pavedDist.set(id,0);dq.push(p);}}
 for(let i=0;i<dq.length;i++){
  const cur=dq[i],d=pavedDist.get(key(cur))!;
  if(d>=OFF_PATH_CONSTRUCTION_RANGE)continue;
  for(const q of edges.get(key(cur))??[]){
   const id=key(q);
   if(pavedDist.has(id))continue;
   pavedDist.set(id,d+1);dq.push(q);
  }
 }
 const door=new Map<string,Pos[]>();
 for(const b of w.blocks){
  // Walled buildings expose a rotated doorway; open/site footprints can be approached from any perimeter edge.
  const baseApproach=!b.site&&hasDirectionalEntrance(b.kind)?[entranceTile(b)]:[...adjacentPerimeter(b),...baseCells(b)];
  const ownBase=new Set(baseCells(b).map(key));
  const candidates=baseApproach.filter(p=>reachable.has(key(p))).filter(p=>{
   if(ownBase.has(key(p)))return true;
   const upper=byKey.get(key(up(p,-1))),lower=byKey.get(key(p));
   const stair=(upper?.kind==='stairs'&&!upper.site)?upper:(lower?.kind==='stairs'&&!lower.site)?lower:undefined;
   if(!stair)return true;
   const land=stairEnds(stair);return ownBase.has(key(stair===upper?land.high:land.low));
  });
  // Timberborn-style ±1 level construction reach: builders can deliver materials and build
  // any site 1 level up or 1 level down from where they stand without needing scaffolding stairs.
  if(b.site){
   const seen=new Set(candidates.map(key));
   const addPort=(p:Pos)=>{
    const k=key(p),port=reachable.get(k);
    if(port&&!seen.has(k)){seen.add(k);candidates.push(port);}
   };
   for(const p of [...adjacentPerimeter(b),...baseCells(b)]){
    addPort(up(p,-1)); // build 1 level UP from ground/roof below
    addPort(up(p,1));  // build 1 level DOWN from cliff ledge/roof above
   }
   if(b.kind==='stairs')addPort(stairEnds(b).high);
  }
  door.set(key(b),candidates);
 }
 const result={trailVersion:tv,reachable,edges,door,paved,pavedDist,byKey};mapCache.set(w.blocks,result);return result;
}
import { landings } from './sim';
const stairEnds=(b:Block)=>landings(b,orientation(b));
export const pathConnected=(w:World,b:Block)=>{
 const n=nav(w),doors=n.door.get(key(b))??[];
 return doors.some(p=>n.paved.has(key(p)));
};
export const reach=(w:World,b:Block)=>{
 const n=nav(w),doors=n.door.get(key(b))??[];
 if(!doors.length)return false;
 if(b.kind==='stairs'||b.kind==='deck'||b.kind==='pillar'||b.kind==='bridge'||b.kind==='aqueduct'||b.kind==='windmill'||b.kind==='shaft'||b.kind==='pump'||b.kind==='windcatcher'||b.kind==='awning'||b.kind==='heat')return true;
 // Any building whose doorway/perimeter is walkable from the Colony Center works; paved streets provide a 1.56x speed boost.
 return true;
};
const emptyTrails:TrailMap={};
export const trailsOf=(w:World)=>w.trails??emptyTrails;
export function paintTrail(w:World,tiles:Pos[],erase=false){
 const current=trailsOf(w),next={...current};let count=0,blocked=0;
 for(const p of tiles){const id=key(p);
  if(erase){if(next[id]){delete next[id];count++;}continue;}
  if(trailCheck(w.blocks,p)){blocked++;continue;}
  if(!next[id]){next[id]={x:p.x,y:p.y,z:p.z};count++;}
 }
 if(count){
  w.trails=next;w.trailVersion=(w.trailVersion??0)+1;
  if(erase){
   const n=nav(w);
   for(const a of w.agents){
    const j=a.job;if(!j)continue;
    if(j.type==='work'){const b=n.byKey.get(j.at);if(b&&!reach(w,b)){a.job=undefined;a.route=[];a.step=0;}}
    else if(j.type==='haul'&&!j.picked){const fb=n.byKey.get(j.from),tb=n.byKey.get(j.to);if((fb&&!reach(w,fb))||(tb&&!reach(w,tb))){a.job=undefined;a.route=[];a.step=0;}}
   }
  }
 }
 return {count,blocked};
}
function pruneTrails(w:World){
 // Don't disturb a path merely because construction is queued on it.
 const solid=w.blocks.filter(b=>!b.site),tr=trailsOf(w),dead=Object.values(tr).filter(p=>trailCheck(solid,p));
 if(dead.length)paintTrail(w,dead,true);
}
function route(w:World,n:Nav,from:Pos,to:string){
 return fastestRoute(n.edges,trailsOf(w),from,new Set(n.door.get(to)?.map(key)??[]));
}
function routeCostActual(w:World,n:Nav,from:Pos,to:string){
 const r=route(w,n,from,to);
 if(!r)return Infinity;
 const tr=trailsOf(w);let cost=0;
 for(let i=0;i<r.length-1;i++)cost+=travelCost(tr,r[i],r[i+1]);
 return cost;
}
export const depotUsed=(f:Facility)=>DEPOT_GOODS.reduce((n,g)=>n+f.stock[g],0);
export const depotCapacity=(f:Facility)=>f.capacity??DEPOT_CAPACITY;
export const depotSpace=(f:Facility)=>Math.max(0,depotCapacity(f)-depotUsed(f));
export const depotAccepts=(f:Facility,g:Good)=>g!=='water'&&(f.accepts?.[g as DepotGood]??true);
export const depotTarget=(f:Facility,g:DepotGood)=>Math.max(0,f.targets?.[g]??DEFAULT_DEPOT_TARGETS[g]);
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
const primaryDepot=(w:World)=>w.blocks.find(b=>b.kind==='depot'&&b.fixed)!;
function storeAtCamp(w:World,c:Stock){const s=w.facilities[key(primaryDepot(w))].stock;for(const good of GOODS)s[good]+=c[good];}
export const DRAGGABLE_BUILD_KINDS=new Set<Kind>(['deck','pillar','bridge','aqueduct','farm','brush','shaft','awning']);
export function traceRow(from:Pos,to:Pos):Pos[]{
 const dx=to.x-from.x,dz=to.z-from.z;
 const useX=Math.abs(dx)>=Math.abs(dz);
 const steps=Math.abs(useX?dx:dz),dir=Math.sign(useX?dx:dz);
 const out:Pos[]=[];
 for(let i=0;i<=steps;i++)out.push({x:from.x+(useX?i*dir:0),y:from.y,z:from.z+(useX?0:i*dir)});
 return out;
}
export function aqueductFacingsForPath(cells:Pos[],fallback:Facing):Facing[]{
 const dirBetween=(a:Pos,b:Pos):Facing=>b.x>a.x?1:b.x<a.x?3:b.z>a.z?2:0;
 if(cells.length<=1)return cells.map(()=>fallback);
 return cells.map((c,i)=>i<cells.length-1?dirBetween(c,cells[i+1]):dirBetween(cells[i-1],c));
}
export function addSiteRow(w:World,cells:Pos[],tool:Kind,facing:Facing,facings?:Facing[]){
 const placed:Pos[]=[],placedFacings:Facing[]=[];let skipped=0,firstError='';
 for(let i=0;i<cells.length;i++){
  const p=cells[i],f=facings?.[i]??facing;
  const err=addSite(w,p,tool,f);
  if(!err){placed.push({...p});placedFacings.push(f);}
  else{skipped++;if(!firstError)firstError=err;}
 }
 return {placed,facings:placedFacings,skipped,firstError};
}
export type EditRecord={kind:'sites',tool:Kind,facing:Facing,cells:Pos[],facings?:Facing[]}|{kind:'paths',cells:Pos[],erase:boolean};
export function applyUndo(w:World,rec:EditRecord){
 if(rec.kind==='paths')return paintTrail(w,rec.cells,!rec.erase).count;
 let undone=0;
 for(let i=rec.cells.length-1;i>=0;i--)if(!remove(w,rec.cells[i]))undone++;
 return undone;
}
export function applyRedo(w:World,rec:EditRecord){
 if(rec.kind==='paths')return paintTrail(w,rec.cells,rec.erase).count;
 return addSiteRow(w,rec.cells,rec.tool,rec.facing,rec.facings).placed.length;
}
export function remove(w:World,p:Pos){
 if(!lookup(w.blocks,p)&&w.trails?.[key(p)]){
  paintTrail(w,[p],true);
  w.notice='Path removed.';
  return '';
 }
 const why=unsupported(w,p,'remove',0);if(why)return why;
 const b=lookup(w.blocks,p)!;
 const id=key(b);
 // Cancelled plans return delivered bricks. Demolition salvages half the bricks used.
 const c={...(w.facilities[id]?.stock??blank())};
 if(b.site){
  const site=w.sites[id];
  if(site){
   let counted=0;
   for(const [g,n] of Object.entries(site.deliveredByGood??{}) as [BuildMaterial,number][]){
    if(n>0){c[g]+=n;counted+=n;}
   }
   if(counted===0&&site.delivered>0)c.brick+=site.delivered;
  }
 }else{
  if(b.kind==='brush'&&(w.facilities[id]?.growth??1)>=.35)c.fuel+=2;
  for(const [g,need] of buildMaterials(b.kind))c[g]+=Math.floor(need/2);
 }
 if((b.kind==='cistern'||b.kind==='aqueduct')&&!b.site){
  if(c.water>0)w.notice=`${META[b.kind].name} reclaimed; ${fmtQty(c.water)} water drained.`;
  c.water=0;
 }else if(c.water>0){
  let left=c.water;
  for(const tank of cisterns(w,true)){
   if(key(tank)===id)continue;
   const tf=w.facilities[key(tank)];if(!tf)continue;
   const accept=Math.min(left,Math.max(0,CISTERN_CAPACITY-tf.stock.water));
   tf.stock.water+=accept;left-=accept;
   if(left<=0)break;
  }
  c.water=0;
 }
 storeAtCamp(w,c);
 w.blocks=w.blocks.filter(x=>key(x)!==id);delete w.facilities[id];delete w.sites[id];pruneTrails(w);assignHomes(w);return '';
}
function assignPath(w:World,a:Agent,n:Nav,target:string){const r=route(w,n,a.pos,target);if(!r)return false;a.route=r.slice(1);a.step=0;a.trailVersion=w.trailVersion??0;return true;}
function reserves(w:World){const from:Record<string,number>={},to:Record<string,number>={},busy=new Set<string>();
 for(const a of w.agents){const j=a.job;if(j?.type==='haul'){if(!j.picked)from[`${j.from}/${j.good}`]=(from[`${j.from}/${j.good}`]??0)+j.amount;to[`${j.to}/${j.good}`]=(to[`${j.to}/${j.good}`]??0)+j.amount;}else if(j?.type==='work')busy.add(j.at);}
 return {from,to,busy};
}
export function hasSolarHeat(w:World,b:Block){
 const p=phase(w);
 if(p===3)return false;
 const bs=complete(w),cells=baseCells(b);
 return bs.some(m=>!m.site&&m.kind==='mirror'&&cells.some(c=>Math.abs(m.y-c.y)<=1&&Math.abs(m.x-c.x)+Math.abs(m.z-c.z)<=2)&&lit(bs,m,p,.6));
}
export function kilnFuelPlan(w:World,b:Block,f:Facility):{source:'solar'|'charcoal'|'fuel'|'none',burnTime:number,label:string}{
 if(hasSolarHeat(w,b))return {source:'solar',burnTime:b.kind==='glazer'?5.5:5,label:'Solar heat (0 fuel · 5.0s)'};
 if(f.stock.charcoal>=1)return {source:'charcoal',burnTime:b.kind==='glazer'?5.2:4.5,label:'Charcoal (1 charcoal · 4.5s)'};
 if(f.stock.fuel>=1)return {source:'fuel',burnTime:b.kind==='glazer'?8:7,label:'Brushwood (1 fuel · 7.0s)'};
 return {source:'none',burnTime:7,label:'No heat source (needs solar, charcoal, or brushwood)'};
}
export const PUMP_POWER_DEMAND=3, PUMP_MAX_LIFT=3, PUMP_FLOW_RATE=1;
export const isPowerNode=(kind:Kind)=>kind==='windmill'||kind==='shaft'||kind==='mill'||kind==='pump';
export const windmillOutput=(w:World,b:Block)=>{
 const base=6+Math.max(0,b.y)*2;
 const boost=activeWeather(w)?.kind==='sandstorm'?1.25:1;
 return Math.round(base*boost);
};
export const powerDemand=(b:Block,f?:Facility)=>{
 if(f?.paused)return 0;
 if(b.kind==='mill')return 4;
 if(b.kind==='pump')return PUMP_POWER_DEMAND;
 return 0;
};
export type PowerNetwork={id:number,nodes:Block[],keys:Set<string>,supply:number,demand:number,available:number,shortfall:number,ok:boolean};
export function powerNetworks(w:World):PowerNetwork[]{
 const nodes=complete(w).filter(b=>isPowerNode(b.kind));
 const byCell=new Map<string,Block>();
 for(const b of nodes)for(const c of occupiedCells(b))byCell.set(key(c),b);
 const visited=new Set<string>(),nets:PowerNetwork[]=[];
 const neighbors=(b:Block)=>{
  const out:Block[]=[],seen=new Set<string>([key(b)]);
  const add=(p:Pos)=>{const n=byCell.get(key(p));if(n&&!seen.has(key(n))){seen.add(key(n));out.push(n);}};
  for(const p of adjacentPerimeter(b))add(p);
  for(const c of occupiedCells(b)){add(up(c,1));add(up(c,-1));}
  return out;
 };
 for(const start of nodes){
  const sk=key(start);if(visited.has(sk))continue;
  const q=[start],comp:Block[]=[],keys=new Set<string>([sk]);
  visited.add(sk);
  for(let i=0;i<q.length;i++){
   const cur=q[i];comp.push(cur);
   for(const nxt of neighbors(cur)){
    const nk=key(nxt);if(visited.has(nk))continue;
    visited.add(nk);keys.add(nk);q.push(nxt);
   }
  }
  let supply=0,demand=0;
  for(const b of comp){
   if(b.kind==='windmill')supply+=windmillOutput(w,b);
   demand+=powerDemand(b,w.facilities[key(b)]);
  }
  nets.push({id:nets.length+1,nodes:comp,keys,supply,demand,available:supply-demand,shortfall:Math.max(0,demand-supply),ok:supply>0&&supply>=demand});
 }
 return nets;
}
export function blockPowerInfo(w:World,b:Block){
 const net=powerNetworks(w).find(n=>n.keys.has(key(b)));
 const dem=powerDemand(b,w.facilities[key(b)]);
 if(!net)return {connected:false,supply:0,demand:dem,available:0,shortfall:dem,powered:false,network:null as PowerNetwork|null};
 return {connected:net.supply>0,supply:net.supply,demand:net.demand,available:net.available,shortfall:net.shortfall,powered:net.ok&&(dem===0||!w.facilities[key(b)]?.paused),network:net};
}
export const isCrop=(kind:Kind)=>kind==='farm'||kind==='orchard';
const canWork=(w:World,b:Block,f:Facility)=>!f.paused&&(f.staffCap??1)>0&&(b.kind==='study'?true:b.kind==='pit'?f.stock.clay<12:b.kind==='brush'?(f.growth??1)>=.35&&f.stock.fuel<8:b.kind==='woodpost'?f.stock.fuel<8&&gatherPostTargets(complete(w),b).some(g=>(w.facilities[key(g)]?.growth??1)>=.35):b.kind==='intake'?(f.supply??0)>=1&&f.stock.water<8:isCrop(b.kind)?(f.growth??0)>=1&&f.stock.food<(b.kind==='orchard'?16:10):b.kind==='rack'?f.drying===0&&f.stock.clay>=BATCH&&f.stock.green<=8:b.kind==='mill'?f.firing===0&&f.stock.clay>=BATCH&&f.stock.green<=8&&blockPowerInfo(w,b).powered:b.kind==='charburner'?f.firing===0&&f.stock.fuel>=2&&f.stock.charcoal<8:b.kind==='kiln'?f.firing===0&&f.stock.green>=BATCH&&kilnFuelPlan(w,b,f).source!=='none'&&f.stock.brick<12:b.kind==='glazer'?f.firing===0&&f.stock.brick>=2&&f.stock.clay>=1&&kilnFuelPlan(w,b,f).source!=='none'&&f.stock.glazed<8:false);
export const isControllableWorkplace=(kind:Block['kind'])=>kind==='kiln'||kind==='glazer'||kind==='charburner'||kind==='rack'||kind==='mill'||kind==='pump'||isCrop(kind)||kind==='pit'||kind==='brush'||kind==='woodpost'||kind==='intake'||kind==='study';
export function roleForBlock(b:Block):Role|null{
 if(b.site)return 'builder';
 if(isCrop(b.kind))return 'farmer';
 if(b.kind==='pit'||b.kind==='brush'||b.kind==='woodpost'||b.kind==='intake')return 'gatherer';
 if(b.kind==='kiln'||b.kind==='glazer'||b.kind==='charburner'||b.kind==='rack'||b.kind==='mill')return 'kiln';
 return null;
}
export function roleForJob(w:World,j:Job):Role|null{
 if(j.type==='haul')return 'hauler';
 if(j.type==='work'){const b=nav(w).byKey.get(j.at);return b?roleForBlock(b):null;}
 return null;
}
export function roleCounts(w:World):RoleCaps{
 const counts:RoleCaps={farmer:0,gatherer:0,kiln:0,builder:0,hauler:0};
 for(const a of w.agents){if(!a.job)continue;const role=roleForJob(w,a.job);if(role)counts[role]++;}
 return counts;
}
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
function releaseFacilityWorkers(w:World,id:string){
 for(const a of w.agents){
  if(a.job?.type==='work'&&a.job.at===id){a.job=undefined;a.route=[];a.step=0;}
 }
}
const jobTime=(b:Block)=>b.site?2.6:b.kind==='study'?9:b.kind==='woodpost'?2.8:b.kind==='brush'?3.6:b.kind==='farm'?5:b.kind==='pit'?3.4:b.kind==='intake'?3.2:2.2;
const MAX_CARRY:Stock={clay:4,green:4,fuel:2,charcoal:2,brick:4,glazed:2,food:4,water:4};
const sourceFor:Record<Good,Block['kind'][]>= {clay:['pit'],fuel:['woodpost','brush'],charcoal:['charburner'],green:['rack','mill'],brick:['kiln'],glazed:['glazer'],food:['farm','orchard'],water:['intake']};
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
 const valid=target.site?a.cargo.good==='brick'&&!!w.sites[prev.to]&&w.sites[prev.to].delivered<META[target.kind].cost:!!w.facilities[prev.to]&&(target.kind!=='cistern'||w.facilities[prev.to].stock.water<CISTERN_CAPACITY);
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
function componentFrom(blocks:Block[],startPos:Pos){
 const seen=new Set<string>([key(startPos)]),queue=[startPos];
 for(let i=0;i<queue.length;i++)for(const next of links(blocks,queue[i])){const id=key(next);if(!seen.has(id)){seen.add(id);queue.push(next);}}
 return seen;
}
function canReachBlock(blocks:Block[],area:{has(k:string):boolean},b:Block){
 if(hasDirectionalEntrance(b.kind)&&!b.site)return area.has(key(entranceTile(b)));
 return baseCells(b).some(c=>area.has(key(c)))||adjacentPerimeter(b).some(s=>area.has(key(s)));
}
export function canAnyGeckoDrink(w:World){
 if(!w.agents.length)return false;
 const n=nav(w),tanks=waterHolders(w,false).filter(b=>(w.facilities[key(b)]?.stock.water??0)>=.25);
 if(!tanks.length)return false;
 for(const a of w.agents){
  const area=n.reachable.has(key(a.pos))?n.reachable:componentFrom(w.blocks,a.pos);
  if(tanks.some(t=>canReachBlock(w.blocks,area,t)))return true;
 }
 return false;
}
export function drinkingWaterWarning(w:World){
 if(!w.agents.length||canAnyGeckoDrink(w))return '';
 if(w.agents.some(a=>a.needs.thirst<=THIRST_SEEK_THRESHOLD))return 'No reachable drinking water: thirsty geckos cannot drink. Fill or connect a cistern.';
 if(cisterns(w,true).length===0)return 'No reachable cistern: geckos have nowhere to drink.';
 return '';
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
 const hasShadedNursery=bs.some(b=>b.kind==='nursery'&&reach(w,b)&&!lit(w.blocks,b,2));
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
export const HOME_HATCH_PER_DAY=.25, NURSERY_HATCH_PER_DAY=.35;
function dawn(w:World){
 const hungryCount=w.agents.filter(a=>a.needs.hunger<40).length;
 const thirstyCount=w.agents.filter(a=>a.needs.thirst<40).length;
 const coldCount=w.agents.filter(a=>a.needs.warmth<45).length;
 const avgHappy=w.agents.length?w.agents.reduce((n,a)=>n+a.needs.happiness,0)/w.agents.length:0;
 w.hungry=hungryCount>0;
 w.cold=coldCount;
 const homes=complete(w).filter(b=>isHousing(b.kind)&&reach(w,b));
 const beds=homes.reduce((n,b)=>n+bedsForBlock(b),0);
 const nurseries=complete(w).filter(b=>b.kind==='nursery'&&reach(w,b)&&!lit(w.blocks,b,2));
 const adults=w.agents.filter(a=>a.stage!=='hatchling').length;
 // Steady population growth: ~1 hatchling every 4 healthy days naturally, accelerated by shaded nurseries (+0.35/day each).
 if(!w.hungry&&thirstyCount===0&&w.cold===0&&avgHappy>=62&&adults>=2&&beds>w.agents.length&&w.agents.length<MAX_POP&&stored(w,'food')>=w.agents.length&&waterStored(w,true)>=w.agents.length){
  w.hatchProgress=(w.hatchProgress??0)+HOME_HATCH_PER_DAY+nurseries.length*NURSERY_HATCH_PER_DAY;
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
export function irrigatePlot(w:World,plot:Block){
 if(!isCrop(plot.kind)||plot.site||!reach(w,plot))return false;
 const f=w.facilities[key(plot)];if(!f||(f.moisture??0)>0)return false;
 const bs=complete(w),cells=baseCells(plot);
 // 1) Prefer flowing aqueducts within AQUEDUCT_IRRIGATION_RANGE (same level or up to 2 levels above) — desert acequia canal irrigation!
 const aqCandidates=bs.filter(a=>!a.site&&a.kind==='aqueduct'&&(w.facilities[key(a)]?.stock.water??0)>=IRRIGATION_COST&&cells.some(pc=>pc.y<=a.y&&a.y-pc.y<=2&&Math.abs(a.x-pc.x)+Math.abs(a.z-pc.z)<=AQUEDUCT_IRRIGATION_RANGE));
 if(aqCandidates.length){
  aqCandidates.sort((a,b)=>(Math.abs(a.x-plot.x)+Math.abs(a.z-plot.z))-(Math.abs(b.x-plot.x)+Math.abs(b.z-plot.z)));
  w.facilities[key(aqCandidates[0])].stock.water-=IRRIGATION_COST;
  f.moisture=1;
  return true;
 }
 // 2) Otherwise draw surplus drinking-safe water from a reachable cistern within IRRIGATION_RANGE (5 tiles).
 const surplus=waterStored(w,true)-Math.max(0,w.waterReserve);
 if(surplus<IRRIGATION_COST)return false;
 const candidates=bs.filter(c=>!c.site&&c.kind==='cistern'&&reach(w,c)&&(w.facilities[key(c)]?.stock.water??0)>=IRRIGATION_COST&&cells.some(pc=>baseCells(c).some(tc=>Math.abs(tc.y-pc.y)<=1&&Math.abs(tc.x-pc.x)+Math.abs(tc.z-pc.z)<=IRRIGATION_RANGE)));
 candidates.sort((a,b)=>(Math.abs(a.x-plot.x)+Math.abs(a.z-plot.z))-(Math.abs(b.x-plot.x)+Math.abs(b.z-plot.z)));
 const source=candidates[0];if(!source)return false;
 w.facilities[key(source)].stock.water-=IRRIGATION_COST;
 f.moisture=1;
 return true;
}
export function cisternEvapRate(w:World,b:Block,phaseIndex=phase(w)){
 if(phaseIndex===3)return 0;
 const bs=complete(w),sunFrac=blockSunFraction(bs,b,phaseIndex,CISTERN_SUN_SENSOR);
 const weather=activeWeather(w);
 const weatherScale=weather?.kind==='heatwave'?1.35:weather?.kind==='drought'?1.25:weather?.kind==='cold'?.5:1;
 const techScale=hasTech(w,'hydrology')?.75:1;
 const base=CISTERN_EVAP_SHADE+(CISTERN_EVAP_SUN-CISTERN_EVAP_SHADE)*sunFrac;
 return base*weatherScale*techScale;
}
export function cisternDailyEvap(w:World,b:Block){
 // Daytime spans Dawn (3h), Noon (4h), Afternoon (5h) = 12h total (48s).
 const hours=[3,4,5];
 return hours.reduce((sum,h,i)=>sum+cisternEvapRate(w,b,i)*h*HOUR,0);
}
export function pumpLinks(w:World,b:Block){
 const bs=complete(w);
 let source:Block|null=null;
 for(const s of sides(b)){
  const cand=lookup(bs,s)??lookup(bs,up(s,-1));
  if(cand&&(cand.kind==='intake'||cand.kind==='cistern'||cand.kind==='aqueduct')){source=cand;break;}
 }
 const dir=FACINGS[orientation(b)];
 let outlet:Block|null=null,lift=0;
 for(let dy=1;dy<=PUMP_MAX_LIFT;dy++){
  const ahead=lookup(bs,{x:b.x+dir.dx,y:b.y+dy,z:b.z+dir.dz});
  if(ahead&&(ahead.kind==='aqueduct'||ahead.kind==='cistern')){outlet=ahead;lift=dy;break;}
  const above=lookup(bs,up(b,dy));
  if(above&&(above.kind==='aqueduct'||above.kind==='cistern')){outlet=above;lift=dy;break;}
 }
 return {source,outlet,lift};
}
export function stepPumps(w:World,dt:number){
 const pumps=complete(w).filter(b=>b.kind==='pump');
 for(const b of pumps){
  const f=w.facilities[key(b)];if(!f||f.paused)continue;
  if(!blockPowerInfo(w,b).powered)continue;
  const {source,outlet}=pumpLinks(w,b);
  if(!source||!outlet)continue;
  const sf=w.facilities[key(source)],of=w.facilities[key(outlet)];
  if(!sf||!of)continue;
  const avail=source.kind==='intake'?Math.max(0,sf.supply??0):Math.max(0,sf.stock.water);
  const cap=outlet.kind==='aqueduct'?AQUEDUCT_CAPACITY:CISTERN_CAPACITY;
  const free=Math.max(0,cap-of.stock.water);
  const moved=Math.min(avail,free,PUMP_FLOW_RATE*dt);
  if(moved<=1e-9)continue;
  if(source.kind==='intake')sf.supply=Math.max(0,(sf.supply??0)-moved);
  else sf.stock.water=Math.max(0,sf.stock.water-moved);
  of.stock.water+=moved;
 }
}
export function stepAqueducts(w:World,dt:number){
 stepPumps(w,dt);
 const bs=complete(w),channels=bs.filter(b=>b.kind==='aqueduct');
 if(!channels.length)return;
 // 1) Supply intake: elevated or level cisterns (above reserve) and intakes feed adjacent channels pointing away.
 for(const a of channels){
  const af=w.facilities[key(a)];if(!af)continue;
  const free=Math.max(0,AQUEDUCT_CAPACITY-af.stock.water);
  if(free<=1e-9)continue;
  const dir=FACINGS[orientation(a)];
  const aheadX=a.x+dir.dx,aheadZ=a.z+dir.dz;
  for(const s of sides(a)){
   if(s.x===aheadX&&s.z===aheadZ)continue; // downstream side is an outlet, not an intake
   const src=lookup(bs,s)??lookup(bs,up(s,1));
   if(!src)continue;
   const sf=w.facilities[key(src)];if(!sf)continue;
   if(src.kind==='cistern'&&src.y>=a.y){
    const surplus=Math.max(0,waterStored(w,false)-Math.max(0,w.waterReserve));
    const avail=Math.min(sf.stock.water,surplus,AQUEDUCT_FLOW_RATE*dt,Math.max(0,AQUEDUCT_CAPACITY-af.stock.water));
    if(avail>1e-9){sf.stock.water=Math.max(0,sf.stock.water-avail);af.stock.water+=avail;}
   }else if(src.kind==='intake'&&src.y>=a.y&&(sf.supply??0)>0){
    const avail=Math.min(sf.supply??0,AQUEDUCT_FLOW_RATE*dt,Math.max(0,AQUEDUCT_CAPACITY-af.stock.water));
    if(avail>1e-9){sf.supply=Math.max(0,(sf.supply??0)-avail);af.stock.water+=avail;}
   }
  }
 }
 // 2) Gravity flow downstream (same level or lower), supporting even splits, blocked outlets, and strict conservation.
 // Process highest elevations first so water cascades cleanly downhill.
 const ordered=[...channels].sort((x,y)=>y.y-x.y);
 for(const a of ordered){
  const af=w.facilities[key(a)];if(!af||af.stock.water<=1e-9)continue;
  const targets=aqueductDownstream(bs,a);
  if(!targets.length)continue; // blocked outlet: water stays safely inside channel
  const budget=Math.min(af.stock.water,AQUEDUCT_FLOW_RATE*dt);
  const share=budget/targets.length;
  let moved=0;
  for(const dst of targets){
   const df=w.facilities[key(dst)];if(!df)continue;
   if(dst.kind==='aqueduct'){
    const accept=Math.min(share,Math.max(0,AQUEDUCT_CAPACITY-df.stock.water));
    if(accept>1e-9){df.stock.water+=accept;moved+=accept;}
   }else if(dst.kind==='cistern'){
    const accept=Math.min(share,Math.max(0,CISTERN_CAPACITY-df.stock.water));
    if(accept>1e-9){df.stock.water+=accept;moved+=accept;}
   }else if(isCrop(dst.kind)){
    const m=df.moisture??0;
    if(m<.95){
     const accept=Math.min(share,1-m);
     if(accept>1e-9){df.moisture=Math.min(1,m+accept);moved+=accept;}
    }
   }
  }
  af.stock.water=Math.max(0,af.stock.water-moved);
 }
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
export const fmtQty=(n:number)=>{const r=Math.round(n*10)/10;return Number.isInteger(r)?String(r):r.toFixed(1);};
export const intakeRefillPerHour=(w:World)=>effectiveStreamFlow(w)*INTAKE_REFILL_RATE*HOUR;
export const intakeSummary=(w:World,f:Facility)=>{
 const supply=Math.max(0,f.supply??0),rate=intakeRefillPerHour(w);
 const dryReason=isDrought(w)?'drought':'stream dry';
 const refill=rate<=0?`Refill 0/hr (${dryReason})`:supply>=INTAKE_CAPACITY?`Refill +${fmtQty(rate)}/hr (basin full)`:`Refill +${fmtQty(rate)}/hr`;
 return `${fmtQty(supply)} / ${INTAKE_CAPACITY} basin supply · ${refill}`;
};
export const cisternSummary=(w:World,f:Facility)=>{
 const vol=Math.max(0,f.stock.water),d=waterDemandPerDay(w),days=d>0?vol/d:0;
 return `${fmtQty(vol)} / ${CISTERN_CAPACITY} water · ${days.toFixed(1)} days at current demand`;
};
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
  const labels:Record<BuildMaterial,string>={clay:'clay',brick:'sunbrick',glazed:'glazed'};
  const parts=buildMaterials(b.kind).map(([g,need])=>`${s.deliveredByGood?.[g]??0}/${need} ${labels[g]}`);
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
 if(b.kind==='nursery')return lit(complete(w),b,2)?'Afternoon sun · no growth bonus':'Afternoon shade · supports one extra newcomer per day';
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
   if(missingGood)return {stall:'no_input',explanation:`No input · no ${missingGood[0]==='brick'?'sunbrick':missingGood[0]} available to deliver`,routes};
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
