import { elevation, inBounds, isStreamBank, landCells, MIN, SURFACE, W, H } from './land';
export { elevation, isStreamBank, W, H, MIN, SURFACE } from './land';
export const MAX=4;
export type Kind='room'|'stairs'|'awning'|'kiln'|'glazer'|'nursery'|'rack'|'depot'|'farm'|'pit'|'brush'|'heat'|'deck'|'intake'|'cistern'|'study';
export type BuildMaterial='green'|'brick'|'glazed';
export type Tool=Kind|'inspect'|'remove'|'path';
export const isBuild=(tool:Tool):tool is Kind=>tool!=='inspect'&&tool!=='remove'&&tool!=='path';
export type Pos={x:number,y:number,z:number};
export type Facing=0|1|2|3;
export type Block=Pos&{kind:Kind,fixed?:boolean,facing?:Facing,site?:boolean};
export const FACINGS=[{label:'North',mark:'N',dx:0,dz:-1},{label:'East',mark:'E',dx:1,dz:0},{label:'South',mark:'S',dx:0,dz:1},{label:'West',mark:'W',dx:-1,dz:0}] as const;
export const orientation=(b:Pick<Block,'kind'|'facing'>):Facing=>b.facing??(b.kind==='stairs'?0:2);
export const hasDirectionalEntrance=(kind:Kind)=>kind==='room'||kind==='kiln'||kind==='glazer'||kind==='depot'||kind==='nursery'||kind==='study';
export function entranceTile(b:Pick<Block,'x'|'y'|'z'|'kind'|'facing'>):Pos{
 const {dx,dz}=FACINGS[orientation(b)];
 return {x:b.x+dx,y:b.y,z:b.z+dz};
}
export const turn=(f:Facing,delta=1)=>((f+delta+4)%4) as Facing;
export const address=(p:Pos)=>`${String.fromCharCode(65+p.x)}${p.z+1}`;
export const TREADS=8, STAIR_EDGE=.5;
export function landings(p:Pos,facing:Facing=0){
 const {dx,dz}=FACINGS[facing];
 return {low:{x:p.x-dx,y:p.y,z:p.z-dz},high:{x:p.x+dx,y:p.y+1,z:p.z+dz}};
}
type MetaEntry={name:string,cost:number,roof:boolean,materials:Partial<Record<BuildMaterial,number>>};
export const META:Record<Kind,MetaEntry>={
 room:{name:'Terrace room',cost:4,roof:true,materials:{brick:4}},
 stairs:{name:'Stairs',cost:2,roof:false,materials:{brick:2}},
 awning:{name:'Shade sail',cost:2,roof:false,materials:{green:2}},
 kiln:{name:'Sun kiln',cost:6,roof:true,materials:{green:6}},
 glazer:{name:'Glaze kiln',cost:6,roof:true,materials:{green:2,brick:4}},
 nursery:{name:'Nursery',cost:6,roof:true,materials:{brick:4,glazed:2}},
 rack:{name:'Drying rack',cost:3,roof:false,materials:{green:3}},
 depot:{name:'Storehouse',cost:5,roof:true,materials:{brick:5}},
 farm:{name:'Food plot',cost:2,roof:false,materials:{green:2}},
 pit:{name:'Clay bank',cost:0,roof:false,materials:{}},
 brush:{name:'Brushwood grove',cost:0,roof:false,materials:{}},
 heat:{name:'Sun wall',cost:3,roof:true,materials:{brick:3}},
 deck:{name:'Terrace deck',cost:2,roof:true,materials:{brick:2}},
 intake:{name:'Stream intake',cost:3,roof:false,materials:{brick:3}},
 cistern:{name:'Cistern',cost:4,roof:false,materials:{brick:4}},
 study:{name:'Survey study',cost:5,roof:true,materials:{green:2,brick:3}},
};
export const buildMaterials=(kind:Kind)=>(Object.entries(META[kind].materials) as [BuildMaterial,number][]).filter(([,n])=>n>0);
export const PHASES=[{label:'Dawn',hour:'07:00',sun:[1,.75,.18]},{label:'Noon',hour:'12:00',sun:[.16,1,.66]},{label:'Afternoon',hour:'16:00',sun:[-1,.64,.10]},{label:'Dusk',hour:'19:00',sun:null}] as const;
export const key=(p:Pos)=>`${p.x},${p.y},${p.z}`;
export const up=(p:Pos,n=1)=>({...p,y:p.y+n});
export const sides=(p:Pos)=>[{...p,x:p.x-1},{...p,x:p.x+1},{...p,z:p.z-1},{...p,z:p.z+1}];
export const inside=(p:Pos)=>inBounds(p.x,p.z)&&p.y>=MIN&&p.y<=MAX;
export const isVisibleAtCutaway=(y:number,level:number)=>level===SURFACE||y<=level;
export const visibleBlocksAtCutaway=(bs:Block[],level:number)=>level===SURFACE?bs:bs.filter(b=>b.y<=level);
export const cutawayPickable=(p:Pos,level:number)=>level===SURFACE?inBounds(p.x,p.z):inBounds(p.x,p.z)&&p.y===level&&p.y>=elevation(p.x,p.z);
export const camp={x:5,y:0,z:8};
export const start=():Block[]=>[{x:2,y:0,z:3,kind:'room',fixed:true},{x:3,y:0,z:3,kind:'nursery',fixed:true},{x:5,y:0,z:3,kind:'kiln',fixed:true}];
export const IRRIGATION_RANGE=3;
export const irrigationSources=(bs:Block[],p:Pos)=>bs.filter(b=>!b.site&&b.kind==='cistern'&&b.y===p.y&&Math.abs(b.x-p.x)+Math.abs(b.z-p.z)<=IRRIGATION_RANGE);
export const isIrrigatedTile=(bs:Block[],p:Pos)=>irrigationSources(bs,p).length>0;
export const lookup=(bs:Block[],p:Pos)=>bs.find(b=>key(b)===key(p));
export const ground=(bs:Block[],p:Pos)=>{const below=lookup(bs,up(p,-1));return inBounds(p.x,p.z)&&(p.y===elevation(p.x,p.z)||p.y>elevation(p.x,p.z)&&!!(below&&!below.site&&META[below.kind].roof));};
export function validation(bs:Block[],p:Pos,t:Tool,bricks:number,facing:Facing=0){
 const b=lookup(bs,p);
 if(t==='inspect'||t==='path')return '';
 if(p.y>MAX)return `The build limit is level ${MAX}.`;
 if(!inside(p))return 'Choose a tile inside the grid.';
 if(p.y<elevation(p.x,p.z))return 'Solid terrain occupies this level.';
 if(t==='remove')return !b?'Nothing to reclaim.':b.fixed?'This original settlement feature stays in place.':lookup(bs,up(p))?'Reclaim the piece above it first.':'';
 if(b)return 'A building already occupies this tile. Use Surface to build on its roof.';
 if(key(p)===key(camp))return 'Keep the settlement gate clear.';
 if(!ground(bs,p))return 'Needs solid ground or a flat roof directly below.';
 if(t==='intake'&&!isStreamBank(p.x,p.y,p.z))return 'Place a stream intake on the lowest southern bank overlooking the stream.';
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
 if(p.x<0||p.x>=W||p.z<0||p.z>=H||p.y<elevation(p.x,p.z)||p.y>MAX+1)return false;
 const block=lookup(bs,p),kind=block?.kind;
 if(block?.site)return ground(bs,p);
 return (!kind||kind==='stairs'||kind==='awning'||kind==='deck')&&(ground(bs,p)||stairPort(bs,p)?.top===true);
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
 const route=new Map<string,Pos>(),queue=[camp];route.set(key(camp),camp);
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
 if(o[1]>=2)return false;
 const span=(2-o[1])/d[1];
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
 return !bs.some(b=>{
  if(b.site||(key(b)===key(p)&&b.kind!=='awning'&&sensor>.1)||['stairs','rack','farm','pit','brush','intake'].includes(b.kind))return false;
  const low=b.kind==='awning'?.68:.02, high=b.kind==='awning'?.79:1, side=b.kind==='awning'?.49:.47;
  return hit(o,d,[b.x-side,b.y+low,b.z-side],[b.x+side,b.y+high,b.z+side]);
 });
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
