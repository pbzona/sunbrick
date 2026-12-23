import {
 elevation,
 entranceTile,
 key,
 MAPS,
 setActiveMap,
 sides,
 walkable,
 type Block,
 type MapId,
 type Pos,
} from '../sim';
import { assignHomes } from './agents';
import {
 createAgent,
 DEFAULT_SHIFT_HOURS,
 defaultRoleCaps,
 facility,
 GOODS,
 HOUR,
 INTAKE_START_SUPPLY,
 ROLES,
 TECHS,
 type World,
} from './types';

const pos=(x:number,y:number,z:number):Pos=>({x,y,z});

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

export const restartColony=(mapId?:MapId):World=>newWorld(mapId);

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
