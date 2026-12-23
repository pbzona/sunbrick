import {
 buildMaterials,
 camp,
 key,
 type Block,
 type BuildMaterial,
 type Kind,
 type MapId,
 type Pos,
 type Tool,
 type TrailMap,
 isBuild,
} from '../sim';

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
export const defaultRoleCaps=():RoleCaps=>({farmer:MAX_POP,gatherer:MAX_POP,kiln:MAX_POP,builder:MAX_POP,hauler:MAX_POP});

export type TechId='masonry'|'hydrology'|'orchards'|'ceramics'|'passive_cooling'|'solar_heat'|'nursery_craft'|'mechanics';
export type TechDef={id:TechId,name:string,tier:1|2|3,cost:number,requires:readonly TechId[],summary:string,unlocks?:readonly Kind[]};
export const TECHS:readonly TechDef[]=[
 {id:'masonry',name:'Kiln Masonry',tier:1,cost:25,requires:[],summary:'Fires kiln batches 20% faster and opens advanced masonry crafts.'},
 {id:'hydrology',name:'Canal Hydrology',tier:1,cost:30,requires:[],summary:'Cuts daytime cistern evaporation by 25% and opens terrace waterworks.'},
 {id:'ceramics',name:'Glazed Ceramics',tier:2,cost:50,requires:['masonry'],summary:'Unlocks the Glaze kiln to fire glazed tiles from Sunbricks and clay.',unlocks:['glazer']},
 {id:'nursery_craft',name:'Hatchery Craft',tier:2,cost:55,requires:['masonry'],summary:'Upgrades every shaded nursery to an insulated hatchery: +55% hatch progress per healthy dawn, even in heatwaves and cold snaps.'},
 {id:'mechanics',name:'Wind Mechanics',tier:3,cost:70,requires:['ceramics','hydrology'],summary:'Unlocks Windmills, Drive shafts, Brick presses, and Water pumps (+12% walking speed).',unlocks:['windmill','shaft','mill','pump']},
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

export const defaultNeeds=():GeckoNeeds=>({hunger:85,thirst:85,rest:90,warmth:85,happiness:85});
export const defaultCrisis=():GeckoCrisis=>({hunger:0,thirst:0,warmth:0});
export const clamp100=(n:number)=>Math.max(0,Math.min(100,n));
export const facility=(stock:Partial<Stock>={}):Facility=>({stock:{...blank(),...stock},drying:0,firing:0,heat:50});
export const createAgent=(id:number,p:Pos=camp,ageDays=4):Agent=>({id,name:geckoNameForId(id),pos:p,route:[],step:0,ageDays,stage:lifeStageForAge(ageDays),needs:defaultNeeds(),crisis:defaultCrisis()});
export const isColonyLost=(w:World)=>w.agents.length===0;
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

export const complete=(w:World)=>w.blocks.filter(b=>!b.site);
export const stock=(w:World):Stock=>{const total=blank();for(const f of Object.values(w.facilities))for(const g of GOODS)total[g]+=f.stock[g];return total;};
export const isWaterHolderBlock=(b?:Block)=>!!b&&!b.site&&(b.kind==='cistern'||(b.kind==='depot'&&!!b.fixed));
export const isCrop=(kind:Kind)=>kind==='farm'||kind==='orchard';
export const isPowerNode=(kind:Kind)=>kind==='windmill'||kind==='shaft'||kind==='mill'||kind==='pump';
export const isControllableWorkplace=(kind:Block['kind'])=>kind==='kiln'||kind==='glazer'||kind==='charburner'||kind==='rack'||kind==='mill'||kind==='pump'||isCrop(kind)||kind==='pit'||kind==='brush'||kind==='woodpost'||kind==='intake'||kind==='study';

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

export function siteMaterialsReady(kind:Kind,site:Site){
 return buildMaterials(kind).every(([g,need])=>(site.deliveredByGood?.[g]??0)>=need);
}

export const materialLabels:Record<BuildMaterial,string>={clay:'clay',fuel:'brushwood',brick:'sunbrick',glazed:'glazed'};
export function formatMaterialCost(kind:Kind){
 const parts=buildMaterials(kind).map(([g,n])=>`${n} ${materialLabels[g]}`);
 return parts.length?parts.join(' + '):'Free';
}

export const depotUsed=(f:Facility)=>DEPOT_GOODS.reduce((n,g)=>n+f.stock[g],0);
export const depotCapacity=(f:Facility)=>f.capacity??DEPOT_CAPACITY;
export const depotSpace=(f:Facility)=>Math.max(0,depotCapacity(f)-depotUsed(f));
export const depotAccepts=(f:Facility,g:Good)=>g!=='water'&&(f.accepts?.[g as DepotGood]??true);
export const depotTarget=(f:Facility,g:DepotGood)=>Math.max(0,f.targets?.[g]??DEFAULT_DEPOT_TARGETS[g]);

export const primaryDepot=(w:World)=>w.blocks.find(b=>b.kind==='depot'&&b.fixed)!;
export function storeAtCamp(w:World,c:Stock){const s=w.facilities[key(primaryDepot(w))].stock;for(const good of GOODS)s[good]+=c[good];}

export function roleForBlock(b:Block):Role|null{
 if(b.site)return 'builder';
 if(isCrop(b.kind))return 'farmer';
 if(b.kind==='pit'||b.kind==='brush'||b.kind==='woodpost'||b.kind==='intake')return 'gatherer';
 if(b.kind==='kiln'||b.kind==='glazer'||b.kind==='charburner'||b.kind==='rack'||b.kind==='mill')return 'kiln';
 return null;
}

export const jobTime=(b:Block)=>b.site?2.6:b.kind==='study'?9:b.kind==='woodpost'?2.8:b.kind==='brush'?3.6:b.kind==='farm'?5:b.kind==='pit'?3.4:b.kind==='intake'?3.2:2.2;
export const MAX_CARRY:Stock={clay:4,green:4,fuel:2,charcoal:2,brick:4,glazed:2,food:4,water:4};
export const sourceFor:Record<Good,Block['kind'][]>= {clay:['pit'],fuel:['woodpost','brush'],charcoal:['charburner'],green:['rack','mill'],brick:['kiln'],glazed:['glazer'],food:['farm','orchard'],water:['intake']};
export const fmtQty=(n:number)=>{const r=Math.round(n*10)/10;return Number.isInteger(r)?String(r):r.toFixed(1);};
