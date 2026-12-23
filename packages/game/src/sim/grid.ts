import { elevation, getMapDef, getMapId, inBounds, isRiverTile, isStreamBank, landCells, MAPS, MAX, MAX_CLEARANCE, MAX_TERRAIN, maxBuildLevel, MIN, setActiveMap, SURFACE, WATER_LEVEL, W, H, type MapDef, type MapId } from './land';
export { elevation, getMapDef, getMapId, isRiverTile, isStreamBank, MAPS, MAX, MAX_CLEARANCE, MAX_TERRAIN, maxBuildLevel, MIN, setActiveMap, SURFACE, WATER_LEVEL, W, H, type MapDef, type MapId } from './land';
export type Kind='room'|'hall'|'courtyard'|'windcatcher'|'stairs'|'awning'|'kiln'|'glazer'|'charburner'|'mirror'|'windmill'|'shaft'|'mill'|'pump'|'nursery'|'rack'|'depot'|'farm'|'orchard'|'pit'|'brush'|'woodpost'|'heat'|'deck'|'pillar'|'bridge'|'intake'|'cistern'|'aqueduct'|'study';
export type BuildMaterial='fuel'|'clay'|'brick'|'glazed';
export type Tool=Kind|'inspect'|'remove'|'path';
export const isBuild=(tool:Tool):tool is Kind=>tool!=='inspect'&&tool!=='remove'&&tool!=='path';
export type Pos={x:number,y:number,z:number};
export type Facing=0|1|2|3;
export type Block=Pos&{kind:Kind,fixed?:boolean,facing?:Facing,site?:boolean};
export const FACINGS=[{label:'North',mark:'N',dx:0,dz:-1},{label:'East',mark:'E',dx:1,dz:0},{label:'South',mark:'S',dx:0,dz:1},{label:'West',mark:'W',dx:-1,dz:0}] as const;
export const orientation=(b:Pick<Block,'kind'|'facing'>):Facing=>b.facing??(b.kind==='stairs'?0:2);
export const hasDirectionalEntrance=(kind:Kind)=>kind==='room'||kind==='hall'||kind==='courtyard'||kind==='kiln'||kind==='glazer'||kind==='depot'||kind==='nursery'||kind==='study';
export function rotateOffset(lx:number,lz:number,facing:Facing):[number,number]{
 return facing===2?[lx,lz]:facing===1?[lz,-lx]:facing===0?[-lx,-lz]:[-lz,lx];
}
export function entranceTile(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Pos{
 const [w,,d]=blockSize(b.kind);
 const [dx,dz]=rotateOffset(Math.floor((w-1)/2),d,orientation(b));
 return {x:b.x+dx,y:b.y,z:b.z+dz};
}
export const turn=(f:Facing,delta=1)=>((f+delta+4)%4) as Facing;
const colLabel=(x:number)=>x<26?String.fromCharCode(65+x):String.fromCharCode(65+Math.floor(x/26)-1)+String.fromCharCode(65+(x%26));
export const address=(p:Pos)=>`${colLabel(p.x)}${p.z+1}`;
export const TREADS=8, STAIR_EDGE=.5;
export function landings(p:Pos,facing:Facing=0){
 const {dx,dz}=FACINGS[facing];
 return {low:{x:p.x-dx,y:p.y,z:p.z-dz},high:{x:p.x+dx,y:p.y+1,z:p.z+dz}};
}
type MetaEntry={name:string,cost:number,roof:boolean,size?:readonly [number,number],levels?:number,materials:Partial<Record<BuildMaterial,number>>};
export const META:Record<Kind,MetaEntry>={
 room:{name:'Terrace room',cost:4,roof:true,materials:{clay:4}},
 hall:{name:'Terrace hall',cost:10,roof:true,size:[2,1],levels:2,materials:{clay:2,brick:8}},
 courtyard:{name:'Courtyard villa',cost:12,roof:true,size:[3,3],levels:1,materials:{brick:8,glazed:4}},
 windcatcher:{name:'Windcatcher',cost:5,roof:false,levels:3,materials:{brick:3,glazed:2}},
 stairs:{name:'Stairs',cost:2,roof:false,materials:{clay:2}},
 awning:{name:'Shade sail',cost:2,roof:false,materials:{clay:2}},
 kiln:{name:'Sun kiln',cost:4,roof:true,size:[2,2],levels:2,materials:{clay:4}},
 glazer:{name:'Glaze kiln',cost:6,roof:true,size:[2,2],levels:2,materials:{clay:2,brick:4}},
 charburner:{name:'Charcoal clamp',cost:3,roof:false,size:[2,1],materials:{clay:3}},
 mirror:{name:'Solar concentrator',cost:6,roof:false,materials:{brick:4,glazed:2}},
 windmill:{name:'Windmill',cost:8,roof:false,size:[2,2],levels:3,materials:{brick:6,glazed:2}},
 shaft:{name:'Drive shaft',cost:1,roof:false,materials:{brick:1}},
 mill:{name:'Brick press',cost:5,roof:false,size:[2,1],materials:{brick:4,glazed:1}},
 pump:{name:'Water pump',cost:6,roof:false,levels:2,materials:{brick:4,glazed:2}},
 nursery:{name:'Nursery',cost:6,roof:true,size:[2,1],materials:{clay:4,fuel:2}},
 rack:{name:'Drying yard',cost:0,roof:false,size:[2,1],materials:{}},
 depot:{name:'Storehouse',cost:4,roof:true,size:[2,2],materials:{clay:4}},
 farm:{name:'Food plot',cost:2,roof:false,materials:{clay:2}},
 orchard:{name:'Terraced orchard',cost:4,roof:false,size:[2,2],materials:{clay:2,brick:2}},
 pit:{name:'Clay bank',cost:0,roof:false,materials:{}},
 brush:{name:'Desert scrub',cost:0,roof:false,materials:{}},
 woodpost:{name:'Brushwood post',cost:0,roof:false,materials:{}},
 heat:{name:'Sun wall',cost:3,roof:true,materials:{brick:3}},
 deck:{name:'Terrace deck',cost:2,roof:true,materials:{clay:2}},
 pillar:{name:'Stone pillar',cost:2,roof:true,materials:{brick:2}},
 bridge:{name:'Bridge deck',cost:2,roof:true,materials:{brick:2}},
 intake:{name:'Stream intake',cost:3,roof:false,size:[2,1],materials:{clay:3}},
 cistern:{name:'Cistern',cost:4,roof:false,size:[2,2],materials:{clay:4}},
 aqueduct:{name:'Aqueduct',cost:2,roof:false,materials:{brick:2}},
 study:{name:'Survey study',cost:4,roof:true,size:[2,2],levels:2,materials:{clay:4}},
};
export const buildMaterials=(kind:Kind)=>(Object.entries(META[kind].materials) as [BuildMaterial,number][]).filter(([,n])=>n>0);
export const blockSize=(kind:Kind):[number,number,number]=>{const [w,d]=META[kind].size??[1,1];return [w,META[kind].levels??1,d];};
export function centeredAnchor(cursor:Pos,kind:Kind,facing:Facing):Pos{
 const [w,,d]=blockSize(kind);
 if(w===1&&d===1)return cursor;
 const [rx,rz]=rotateOffset(w-1,d-1,facing);
 const spanX=Math.abs(rx),spanZ=Math.abs(rz);
 const minX=cursor.x-Math.floor(spanX/2),minZ=cursor.z-Math.floor(spanZ/2);
 return {x:rx<0?minX+spanX:minX,y:cursor.y,z:rz<0?minZ+spanZ:minZ};
}
export function baseCells(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Pos[]{
 const [w,,d]=blockSize(b.kind),f=orientation(b),out:Pos[]=[];
 for(let lx=0;lx<w;lx++)for(let lz=0;lz<d;lz++){
  const [dx,dz]=rotateOffset(lx,lz,f);
  out.push({x:b.x+dx,y:b.y,z:b.z+dz});
 }
 return out;
}
export function occupiedCells(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Pos[]{
 const [,h]=blockSize(b.kind),base=baseCells(b),out:Pos[]=[];
 for(let ly=0;ly<h;ly++)for(const c of base)out.push({x:c.x,y:c.y+ly,z:c.z});
 return out;
}
export function roofCells(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'|'site'>):Pos[]{
 if(b.site||!META[b.kind].roof)return [];
 const [,h]=blockSize(b.kind);
 return baseCells(b).map(c=>({x:c.x,y:c.y+h,z:c.z}));
}
export function blockBounds(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>){
 const cells=baseCells(b),[,h]=blockSize(b.kind);
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 for(const c of cells){if(c.x<minX)minX=c.x;if(c.x>maxX)maxX=c.x;if(c.z<minZ)minZ=c.z;if(c.z>maxZ)maxZ=c.z;}
 return {minX,maxX,minY:b.y,maxY:b.y+h,minZ,maxZ};
}
export function adjacentPerimeter(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Pos[]{
 const base=baseCells(b),own=new Set(base.map(key)),seen=new Set<string>(),out:Pos[]=[];
 for(const c of base)for(const s of sides(c)){
  const k=key(s);
  if(own.has(k)||seen.has(k))continue;
  seen.add(k);out.push(s);
 }
 return out;
}
export const PHASES=[{label:'Dawn',hour:'07:00',sun:[1,.75,.18]},{label:'Noon',hour:'12:00',sun:[.16,1,.66]},{label:'Afternoon',hour:'16:00',sun:[-1,.64,.10]},{label:'Dusk',hour:'19:00',sun:null}] as const;
export const key=(p:Pos)=>`${p.x},${p.y},${p.z}`;
export const up=(p:Pos,n=1)=>({...p,y:p.y+n});
export const sides=(p:Pos)=>[{...p,x:p.x-1},{...p,x:p.x+1},{...p,z:p.z-1},{...p,z:p.z+1}];
export const inside=(p:Pos)=>inBounds(p.x,p.z)&&p.y>=MIN&&p.y<=maxBuildLevel(p.x,p.z);
export const isVisibleAtCutaway=(y:number,level:number)=>level===SURFACE||y<=level;
export const visibleBlocksAtCutaway=(bs:Block[],level:number)=>level===SURFACE?bs:bs.filter(b=>b.y<=level);
export const cutawayPickable=(p:Pos,level:number)=>level===SURFACE?inBounds(p.x,p.z):inBounds(p.x,p.z)&&p.y===level&&p.y>=elevation(p.x,p.z);
export const camp={x:5,y:0,z:8};
export const hubTile=(bs:Block[]):Pos=>{const hub=bs.find(b=>b.fixed&&b.kind==='depot');return hub?entranceTile(hub):camp;};
export const start=():Block[]=>[{x:2,y:0,z:3,kind:'room',fixed:true},{x:3,y:0,z:3,kind:'nursery',fixed:true},{x:6,y:0,z:3,kind:'kiln',fixed:true}];
export const IRRIGATION_RANGE=5, AQUEDUCT_IRRIGATION_RANGE=3, RIVER_FERTILE_RANGE=3;
export const isNaturalPatch=(kind?:Kind)=>kind==='farm'||kind==='orchard'||kind==='brush'||kind==='pit';
export function isRiverFertile(p:Pos){
 if(!inBounds(p.x,p.z)||isRiverTile(p.x,p.z))return false;
 if(p.y!==elevation(p.x,p.z)||p.y>-1)return false;
 for(let dx=-RIVER_FERTILE_RANGE;dx<=RIVER_FERTILE_RANGE;dx++){
  const rem=RIVER_FERTILE_RANGE-Math.abs(dx);
  for(let dz=-rem;dz<=rem;dz++)if(isRiverTile(p.x+dx,p.z+dz))return true;
 }
 return false;
}
export const irrigationSources=(bs:Block[],p:Pos)=>bs.filter(b=>!b.site&&(
 (b.kind==='cistern'&&baseCells(b).some(c=>Math.abs(c.y-p.y)<=1&&Math.abs(c.x-p.x)+Math.abs(c.z-p.z)<=IRRIGATION_RANGE))||
 (b.kind==='aqueduct'&&p.y<=b.y&&b.y-p.y<=2&&Math.abs(b.x-p.x)+Math.abs(b.z-p.z)<=AQUEDUCT_IRRIGATION_RANGE)
));
export const isIrrigatedTile=(bs:Block[],p:Pos,riverFlowing=true)=>(riverFlowing&&isRiverFertile(p))||irrigationSources(bs,p).length>0;
export const COOLING_RANGE=4, GATHER_RANGE=7;
export const gatherPostTargets=(bs:Block[],p:Pos)=>bs.filter(b=>!b.site&&b.kind==='brush'&&Math.abs(b.x-p.x)+Math.abs(b.z-p.z)<=GATHER_RANGE&&Math.abs(b.y-p.y)<=2);
export const coolingSources=(bs:Block[],p:Pos)=>bs.filter(b=>!b.site&&b.kind==='windcatcher'&&Math.abs(b.x-p.x)+Math.abs(b.z-p.z)<=COOLING_RANGE&&Math.abs(b.y-p.y)<=2);
export const isCooledTile=(bs:Block[],p:Pos)=>coolingSources(bs,p).length>0;
export function homeCoolingLevel(bs:Block[],home:Block):number{
 if(home.site)return 0;
 const cells=baseCells(home);
 const hasTower=cells.some(c=>coolingSources(bs,c).length>0);
 const isCourt=home.kind==='courtyard';
 const shadedCourt=isCourt&&cells.some(c=>!lit(bs,c,2,.6));
 return (isCourt?1:0)+(hasTower?1:0)+(shadedCourt?1:0);
}
const cellIndexCache=new WeakMap<Block[],{len:number,first:Block|undefined,last:Block|undefined,map:Map<string,Block>}>();
function cellIndex(bs:Block[]){
 const hit=cellIndexCache.get(bs);
 if(hit&&hit.len===bs.length&&hit.first===bs[0]&&hit.last===bs[bs.length-1])return hit.map;
 const map=new Map<string,Block>();
 for(const b of bs){
  const [w,h,d]=blockSize(b.kind);
  if(w===1&&h===1&&d===1){map.set(key(b),b);continue;}
  for(const c of occupiedCells(b))map.set(key(c),b);
 }
 cellIndexCache.set(bs,{len:bs.length,first:bs[0],last:bs[bs.length-1],map});
 return map;
}
export const lookup=(bs:Block[],p:Pos)=>cellIndex(bs).get(key(p));
export const ground=(bs:Block[],p:Pos)=>{
 if(!inBounds(p.x,p.z))return false;
 const e=elevation(p.x,p.z);
 if(p.y===e)return true;
 if(p.y<e)return false;
 const below=lookup(bs,up(p,-1));
 if(!below||below.site||!META[below.kind].roof)return false;
 return p.y===below.y+blockSize(below.kind)[1];
};
export const MAX_CANTILEVER=2;
function isDirectBridgeAnchor(bs:Block[],p:Pos){
 if(ground(bs,p))return true;
 return sides(p).some(n=>{
  if(!inBounds(n.x,n.z))return false;
  if(elevation(n.x,n.z)>=p.y+1)return true;
  const nb=lookup(bs,n);
  return !!(nb&&!nb.site&&nb.kind!=='bridge'&&META[nb.kind].roof&&nb.y+blockSize(nb.kind)[1]>=p.y+1);
 });
}
export function bridgeSupportDistances(bs:Block[]){
 const bridges=bs.filter(b=>b.kind==='bridge');
 const byPos=new Map<string,Block>(bridges.map(b=>[key(b),b]));
 const dist=new Map<string,number>();
 const q:Block[]=[];
 for(const b of bridges){
  if(isDirectBridgeAnchor(bs,b)){dist.set(key(b),0);q.push(b);}
 }
 for(let i=0;i<q.length;i++){
  const cur=q[i],d=dist.get(key(cur))!;
  if(d>=MAX_CANTILEVER)continue;
  for(const n of sides(cur)){
   const nk=key(n),nb=byPos.get(nk);
   if(!nb||dist.has(nk))continue;
   if(cur.site&&!nb.site)continue;
   dist.set(nk,d+1);q.push(nb);
  }
 }
 return dist;
}
export function bridgeSpanSupport(bs:Block[],p:Pos){
 const probe:Block={...p,kind:'bridge',facing:2,site:true};
 const next=[...bs.filter(b=>key(b)!==key(p)),probe];
 const d=bridgeSupportDistances(next).get(key(p));
 return d!==undefined&&d<=MAX_CANTILEVER?{ok:true,span:d}:{ok:false,span:Infinity};
}
export function aqueductCheck(bs:Block[],p:Pos,facing:Facing):string{
 const {dx,dz}=FACINGS[facing];
 const nextX=p.x+dx,nextZ=p.z+dz;
 if(inBounds(nextX,nextZ)){
  if(elevation(nextX,nextZ)>p.y)return 'Aqueducts cannot flow uphill into higher terrain.';
  const upAhead=lookup(bs,{x:nextX,y:p.y+1,z:nextZ});
  if(upAhead&&(upAhead.kind==='aqueduct'||upAhead.kind==='cistern'))return 'Aqueducts cannot flow uphill into a higher channel or tank.';
 }
 // Reject continuing an existing lower aqueduct uphill into p.
 const prevX=p.x-dx,prevZ=p.z-dz;
 if(inBounds(prevX,prevZ)){
  const lowBehind=lookup(bs,{x:prevX,y:p.y-1,z:prevZ});
  if(lowBehind?.kind==='aqueduct'&&orientation(lowBehind)===facing)return 'Aqueducts cannot climb uphill from a lower channel.';
 }
 return '';
}
export function aqueductDownstream(bs:Block[],b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Block[]{
 const {dx,dz}=FACINGS[orientation(b)];
 const targets:Block[]=[],seen=new Set<string>();
 const addHighestAt=(x:number,z:number,maxY:number,requireOutward=false)=>{
  if(!inBounds(x,z))return;
  for(let y=maxY;y>=MIN;y--){
   const t=lookup(bs,{x,y,z});
   if(!t||t.site)continue;
   if(t.kind==='aqueduct'){
    if(requireOutward){
     const td=FACINGS[orientation(t)];
     if(t.x+td.dx===b.x&&t.z+td.dz===b.z)return; // don't flow back into upstream source
    }
    if(!seen.has(key(t))){seen.add(key(t));targets.push(t);}
    return;
   }
   if(t.kind==='cistern'||t.kind==='farm'||t.kind==='orchard'){
    if(!requireOutward&&!seen.has(key(t))){seen.add(key(t));targets.push(t);}
    return;
   }
   return; // solid building blocks gravity drop
  }
 };
 // Primary gravity flow straight ahead (same level or dropping down to a lower terrace).
 addHighestAt(b.x+dx,b.z+dz,b.y,false);
 // Side splits: adjacent aqueducts on the same level pointing away from b branch the flow.
 for(const s of sides(b)){
  if(s.x===b.x+dx&&s.z===b.z+dz)continue;
  const sideBlock=lookup(bs,s);
  if(sideBlock&&!sideBlock.site&&sideBlock.kind==='aqueduct'&&sideBlock.y===b.y){
   const sd=FACINGS[orientation(sideBlock)];
   if(!(sideBlock.x+sd.dx===b.x&&sideBlock.z+sd.dz===b.z)&&!seen.has(key(sideBlock))){
    seen.add(key(sideBlock));targets.push(sideBlock);
   }
  }
 }
 return targets;
}
export function aqueductConnections(bs:Block[],b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>){
 const outFace=orientation(b);
 const open:[boolean,boolean,boolean,boolean]=[false,false,false,false]; // N(0), E(1), S(2), W(3)
 const cisternSides:[boolean,boolean,boolean,boolean]=[false,false,false,false];
 open[outFace]=true;
 for(let f=0;f<4;f++){
  const {dx,dz}=FACINGS[f];
  const nx=b.x+dx,nz=b.z+dz;
  const same=lookup(bs,{x:nx,y:b.y,z:nz});
  const above=lookup(bs,{x:nx,y:b.y+1,z:nz});
  const below=lookup(bs,{x:nx,y:b.y-1,z:nz});
  const tank=(same&&!same.site&&(same.kind==='cistern'||same.kind==='intake'||same.kind==='pump'))?same:(above&&!above.site&&(above.kind==='cistern'||above.kind==='intake'))?above:null;
  if(tank){open[f]=true;if(tank.kind==='cistern')cisternSides[f]=true;continue;}
  if(same&&!same.site&&same.kind==='aqueduct'){
   const sf=orientation(same);
   const sd=FACINGS[sf];
   // Connect if same flows into b, or if b flows into same, or if same is a side-branch flowing away from b.
   if((same.x+sd.dx===b.x&&same.z+sd.dz===b.z)||f===outFace||!(same.x+sd.dx===b.x&&same.z+sd.dz===b.z))open[f]=true;
  }
  if(above&&!above.site&&above.kind==='aqueduct'){
   const ad=FACINGS[orientation(above)];
   if(above.x+ad.dx===b.x&&above.z+ad.dz===b.z)open[f]=true;
  }
  if(f===outFace&&below&&!below.site&&(below.kind==='aqueduct'||below.kind==='cistern'))open[f]=true;
 }
 return {open,cisternSides,hasCistern:cisternSides.some(Boolean)};
}
export function previewAqueductFlow(bs:Block[],p:Pos,facing:Facing):Pos[]{
 const probe:Block={...p,kind:'aqueduct',facing};
 const simBlocks=[...bs.filter(b=>key(b)!==key(p)),probe];
 const visited=new Set<string>([key(p)]),out:Pos[]=[p],queue:Block[]=[probe];
 for(let i=0;i<queue.length&&out.length<24;i++){
  const cur=queue[i];
  if(cur.kind!=='aqueduct')continue;
  for(const nxt of aqueductDownstream(simBlocks,cur)){
   const k=key(nxt);if(visited.has(k))continue;
   visited.add(k);out.push({x:nxt.x,y:nxt.y,z:nxt.z});
   if(nxt.kind==='aqueduct')queue.push(nxt);
  }
 }
 return out;
}
export function allBridgesSupported(bs:Block[]){
 const bridges=bs.filter(b=>b.kind==='bridge');
 if(!bridges.length)return true;
 const dist=bridgeSupportDistances(bs);
 return bridges.every(b=>(dist.get(key(b))??Infinity)<=MAX_CANTILEVER);
}
export function validation(bs:Block[],p:Pos,t:Tool,bricks:number,facing:Facing=0){
 const b=lookup(bs,p);
 if(t==='inspect'||t==='path')return '';
 if(t==='remove'){
  if(!b)return 'Nothing to reclaim.';
  if(b.fixed)return 'This original settlement feature stays in place.';
  if(roofCells(b).some(c=>!!lookup(bs,c)))return 'Reclaim the piece above it first.';
  if(!allBridgesSupported(bs.filter(x=>x!==b)))return 'Load-bearing support: reclaim overhanging bridge spans first.';
  return '';
 }
 const probe={...p,kind:t,facing};
 const cells=occupiedCells(probe),base=baseCells(probe);
 for(const c of cells){
  if(!inBounds(c.x,c.z)||c.y<MIN)return 'Choose a tile inside the grid.';
  const ceil=maxBuildLevel(c.x,c.z);
  if(c.y>ceil)return `The build limit above this terrace is level ${ceil}.`;
  if(c.y<elevation(c.x,c.z))return 'Solid terrain occupies this level.';
  if(isRiverTile(c.x,c.z)&&c.y===elevation(c.x,c.z)&&t!=='pillar')return 'River channel is underwater; place a stone pillar or bridge across.';
  if(lookup(bs,c))return 'A building already occupies this tile. Use Surface to build on its roof.';
  const hub=bs.find(b=>b.fixed&&b.kind==='depot');
  if(hub?key(c)===key(entranceTile(hub)):key(c)===key(camp))return hub?'Keep the Colony Center entrance clear.':'Keep the settlement gate clear.';
 }
 if(t==='bridge'){
  if(!bridgeSpanSupport(bs,p).ok)return `Unsupported span: bridges can cantilever at most ${MAX_CANTILEVER} tiles from a pillar, cliff ledge, or roof.`;
 }else{
  for(const c of base){
   if(!ground(bs,c))return base.length>1?'Needs level solid ground or flat roof under the entire footprint.':'Needs solid ground or a flat roof directly below.';
  }
 }
 if(t==='aqueduct'){
  const aqErr=aqueductCheck(bs,p,facing);
  if(aqErr)return aqErr;
 }
 if(t==='orchard'&&base.some(c=>c.y!==elevation(c.x,c.z)))return 'Terraced orchards need level natural terrace soil, not a rooftop.';
 if(t==='brush'&&p.y!==elevation(p.x,p.z))return 'Plant desert scrub on natural canyon ground, not a rooftop.';
 if(t==='intake'){
  const {dx,dz}=FACINGS[facing];
  if(base.some(c=>!isStreamBank(c.x,c.y,c.z)))return 'Place the 2-tile stream intake along a level riverbank directly beside the river.';
  if(base.some(c=>!isRiverTile(c.x+dx,c.z+dz)))return 'Rotate the stream intake so both suction lifts face the river.';
 }
 if(t==='stairs'&&Object.values(landings(p,facing)).some(n=>n.x<0||n.x>=W||n.z<0||n.z>=H))return 'Turn the stairs: a landing would be off the grid.';
 if(bricks<META[t].cost)return `Not enough bricks: ${bricks} available, ${META[t].cost} needed. Reclaim or run the day.`;
 return '';
}
// A stair tile has two ports, one at each end of its run, not four edges on each floor.
function stairPort(bs:Block[],p:Pos){
 const here=lookup(bs,p), below=lookup(bs,up(p,-1));
 if(here?.kind==='stairs'&&!here.site)return {stair:here,top:false};
 if(below?.kind==='stairs'&&!below.site)return {stair:below,top:true};
 return null;
}
export function walkable(bs:Block[],p:Pos){
 if(p.x<0||p.x>=W||p.z<0||p.z>=H||p.y<elevation(p.x,p.z)||p.y>maxBuildLevel(p.x,p.z)+1)return false;
 if(isRiverTile(p.x,p.z)&&p.y===elevation(p.x,p.z))return false;
 const block=lookup(bs,p),kind=block?.kind;
 if(block?.site)return ground(bs,p);
 return (!kind||isNaturalPatch(kind)||kind==='stairs'||kind==='awning'||kind==='deck'||kind==='bridge')&&(ground(bs,p)||stairPort(bs,p)?.top===true);
}
function faces(bs:Block[],from:Pos,to:Pos){
 const port=stairPort(bs,from);if(!port)return true;
 const {low,high}=landings(port.stair,port.stair.facing);
 return key(to)===key(port.top?high:low);
}
export function links(bs:Block[],p:Pos){
 const near=sides(p).filter(n=>faces(bs,p,n)&&faces(bs,n,p));
 const port=stairPort(bs,p);
 if(port)near.push(up(p,port.top?-1:1));
 return near.filter(n=>walkable(bs,n));
}
export function paths(bs:Block[]){
 const root=hubTile(bs),route=new Map<string,Pos>(),queue=[root];route.set(key(root),root);
 for(let i=0;i<queue.length;i++)for(const n of links(bs,queue[i])){const id=key(n);if(!route.has(id)){route.set(id,n);queue.push(n);}}
 return route;
}
export const accessible=(p:Pos,route:Map<string,Pos>,bs:Block[])=>walkable(bs,p)?route.has(key(p)):sides(p).some(n=>route.has(key(n))&&faces(bs,n,p));
// Match animation endpoints and cadence to the visible tread geometry.
export function walkPoint(bs:Block[],p:Pos):Pos{
 const port=stairPort(bs,p);if(!port)return p;
 const {dx,dz}=FACINGS[port.stair.facing??0], k=port.top?STAIR_EDGE:-STAIR_EDGE;
 return {...p,x:p.x+dx*k,z:p.z+dz*k};
}
export function sampleWalk(bs:Block[],from:Pos,to:Pos,t:number):Pos{
 const a=walkPoint(bs,from),b=walkPoint(bs,to);
 const stair=from.x===to.x&&from.z===to.z&&from.y!==to.y;
 const y=a.y+(b.y-a.y)*t;
 const rise=y-Math.min(a.y,b.y);
 return {x:a.x+(b.x-a.x)*t,y:stair?Math.min(a.y,b.y)+Math.ceil(rise*TREADS-1e-8)/TREADS:y,z:a.z+(b.z-a.z)*t};
}
function hit(o:number[],d:readonly number[],lo:number[],hi:number[]){
 let tmin=.001,tmax=30;
 for(let i=0;i<3;i++){
  if(d[i]===0){if(o[i]<lo[i]||o[i]>hi[i])return false;continue;}
  const a=(lo[i]-o[i])/d[i],b=(hi[i]-o[i])/d[i];tmin=Math.max(tmin,Math.min(a,b));tmax=Math.min(tmax,Math.max(a,b));if(tmin>tmax)return false;
 }
 return true;
}
const terrainInShade=(o:number[],d:readonly number[])=>{
 // Only columns whose tops can reach the sun ray need an intersection test.
 if(o[1]>=MAX_TERRAIN)return false;
 const span=(MAX_TERRAIN-o[1])/d[1];
 const x0=Math.min(o[0],o[0]+d[0]*span)-.501,x1=Math.max(o[0],o[0]+d[0]*span)+.501;
 const z0=Math.min(o[2],o[2]+d[2]*span)-.501,z1=Math.max(o[2],o[2]+d[2]*span)+.501;
 for(let z=Math.max(0,Math.ceil(z0));z<=Math.min(H-1,Math.floor(z1));z++)for(let x=Math.max(0,Math.ceil(x0));x<=Math.min(W-1,Math.floor(x1));x++){
  const y=landCells[z*W+x].y;
  if(y>o[1]&&hit(o,d,[x-.5,MIN-1,z-.5],[x+.5,y,z+.5]))return true;
 }
 return false;
};
export function lit(bs:Block[],p:Pos,phase:number,sensor=.82){
 const d=PHASES[phase].sun;if(!d)return false;
 const o=[p.x,p.y+sensor,p.z];
 if(terrainInShade(o,d))return false;
 const self=lookup(bs,p);
 return !bs.some(b=>{
  if(b.site||['stairs','rack','farm','pit','brush','woodpost','intake','aqueduct','shaft'].includes(b.kind))return false;
  if(b.kind==='awning'){
   // Vertical overhead cover only: shades paths and geckos directly beneath, never casts sideways wall shadows onto adjacent tiles.
   return b.x===p.x&&b.z===p.z&&p.y<=b.y&&b.y-p.y<=1&&o[1]<=b.y+.79;
  }
  if(self===b&&sensor>.1)return false;
  const {minX,maxX,minY,maxY,minZ,maxZ}=blockBounds(b);
  return hit(o,d,[minX-.47,minY+.02,minZ-.47],[maxX+.47,maxY,maxZ+.47]);
 });
}
export const SUN_SENSITIVE_KINDS=new Set<Kind>(['rack','farm','orchard','cistern','nursery','heat','mirror','awning']);
export function solarSensorFor(kind:Kind){
 return kind==='rack'||kind==='cistern'?.28:kind==='farm'||kind==='orchard'?.19:kind==='mirror'?.6:.82;
}
export function blockSunFraction(bs:Block[],b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>,phase:number,sensor=solarSensorFor(b.kind)){
 const cells=baseCells(b);
 let exposed=0;
 for(const c of cells)if(lit(bs,c,phase,sensor))exposed++;
 return exposed/cells.length;
}
export function blockSolarProfile(bs:Block[],b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>,sensor=solarSensorFor(b.kind)){
 const dawnFrac=blockSunFraction(bs,b,0,sensor),noonFrac=blockSunFraction(bs,b,1,sensor),afternoonFrac=blockSunFraction(bs,b,2,sensor);
 const dawn=dawnFrac>0,noon=noonFrac>0,afternoon=afternoonFrac>0;
 return {dawn,noon,afternoon,dawnFrac,noonFrac,afternoonFrac,avgSun:(dawnFrac+noonFrac+afternoonFrac)/3,sunlitPhases:Number(dawn)+Number(noon)+Number(afternoon)};
}
export function solarProfile(bs:Block[],p:Pos,sensor=.82){
 const dawn=lit(bs,p,0,sensor),noon=lit(bs,p,1,sensor),afternoon=lit(bs,p,2,sensor);
 return {dawn,noon,afternoon,sunlitPhases:Number(dawn)+Number(noon)+Number(afternoon)};
}
export function autoOrientTool(bs:Block[],p:Pos,tool:Kind,current:Facing):Facing{
 if(tool==='intake'){
  if(!validation(bs,centeredAnchor(p,'intake',current),'intake',Infinity,current))return current;
  for(const f of [0,1,2,3] as Facing[])if(!validation(bs,centeredAnchor(p,'intake',f),'intake',Infinity,f))return f;
  return current;
 }
 if(tool==='stairs'){
  const connects=(f:Facing)=>{
   if(validation(bs,p,'stairs',Infinity,f))return false;
   const {low,high}=landings(p,f);
   return walkable(bs,low)&&(walkable(bs,high)||!!lookup(bs,high));
  };
  if(connects(current))return current;
  const good=([0,1,2,3] as Facing[]).filter(connects);
  if(good.length)return good[0];
 }
 if(tool==='aqueduct'){
  const upstream=sides(p).find(s=>{
   const b=lookup(bs,s);if(!b||b.kind!=='aqueduct')return false;
   const d=FACINGS[orientation(b)];return b.x+d.dx===p.x&&b.z+d.dz===p.z;
  });
  if(upstream){
   const uFace=orientation(lookup(bs,upstream)!);
   if(!validation(bs,p,'aqueduct',Infinity,uFace))return uFace;
  }
  if(!validation(bs,p,'aqueduct',Infinity,current))return current;
  for(const f of [0,1,2,3] as Facing[])if(!validation(bs,p,'aqueduct',Infinity,f))return f;
 }
 return current;
}
export function report(bs:Block[]){
 const route=paths(bs), nurseries=bs.filter(b=>b.kind==='nursery'),kilns=bs.filter(b=>b.kind==='kiln');
 const active=PHASES.map((_,i)=>i===1||i===2?kilns.filter(k=>accessible(k,route,bs)&&lit(bs,k,i)).length:0);
 const kiln=active.map(n=>n>0), shaded=nurseries.filter(n=>accessible(n,route,bs)&&!lit(bs,n,2)).length;
 const cool=nurseries.length>0&&shaded===nurseries.length;
 const upper=bs.some(b=>b.kind==='room'&&b.y>0&&accessible(b,route,bs));
 return {kiln,cool,upper,pass:kiln[1]&&kiln[2]&&cool&&upper,active,shaded};
}

export function colony(bs:Block[],settlers:number){
 const r=report(bs),route=paths(bs);
 const capacity=bs.filter(b=>b.kind==='room'&&accessible(b,route,bs)).length*6;
 const labor=Math.floor(settlers/2);
 const working=r.active.map(n=>Math.min(n,labor));
 const arrivals=Math.max(0,Math.min(capacity-settlers,r.shaded*2));
 return {capacity,working,arrivals};
}
