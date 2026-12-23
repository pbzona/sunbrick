import {
 adjacentPerimeter,
 baseCells,
 entranceTile,
 fastestRoute,
 hasDirectionalEntrance,
 hubTile,
 key,
 landings,
 links,
 orientation,
 paths,
 trailCheck,
 travelCost,
 up,
 type Block,
 type Pos,
 type TrailMap,
} from '../sim';
import {
 OFF_PATH_CONSTRUCTION_RANGE,
 roleForBlock,
 type Agent,
 type Job,
 type Role,
 type RoleCaps,
 type World,
} from './types';

export type Nav={
 trailVersion:number,
 reachable:Map<string,Pos>,
 edges:Map<string,Pos[]>,
 door:Map<string,Pos[]>,
 paved:Set<string>,
 pavedDist:Map<string,number>,
 byKey:Map<string,Block>,
};

const mapCache=new WeakMap<Block[],Nav>();
const stairEnds=(b:Block)=>landings(b,orientation(b));
const emptyTrails:TrailMap={};

export const trailsOf=(w:World)=>w.trails??emptyTrails;

export function nav(w:World){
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

export function pruneTrails(w:World){
 // Don't disturb a path merely because construction is queued on it.
 const solid=w.blocks.filter(b=>!b.site),tr=trailsOf(w),dead=Object.values(tr).filter(p=>trailCheck(solid,p));
 if(dead.length)paintTrail(w,dead,true);
}

export function route(w:World,n:Nav,from:Pos,to:string){
 return fastestRoute(n.edges,trailsOf(w),from,new Set(n.door.get(to)?.map(key)??[]));
}

export function routeCostActual(w:World,n:Nav,from:Pos,to:string){
 const r=route(w,n,from,to);
 if(!r)return Infinity;
 const tr=trailsOf(w);let cost=0;
 for(let i=0;i<r.length-1;i++)cost+=travelCost(tr,r[i],r[i+1]);
 return cost;
}

export function assignPath(w:World,a:Agent,n:Nav,target:string){
 const r=route(w,n,a.pos,target);if(!r)return false;
 a.route=r.slice(1);a.step=0;a.trailVersion=w.trailVersion??0;return true;
}

export function componentFrom(blocks:Block[],startPos:Pos){
 const seen=new Set<string>([key(startPos)]),queue=[startPos];
 for(let i=0;i<queue.length;i++)for(const next of links(blocks,queue[i])){const id=key(next);if(!seen.has(id)){seen.add(id);queue.push(next);}}
 return seen;
}

export function canReachBlock(blocks:Block[],area:{has(k:string):boolean},b:Block){
 if(hasDirectionalEntrance(b.kind)&&!b.site)return area.has(key(entranceTile(b)));
 return baseCells(b).some(c=>area.has(key(c)))||adjacentPerimeter(b).some(s=>area.has(key(s)));
}

export function reserves(w:World){
 const from:Record<string,number>={},to:Record<string,number>={},busy=new Set<string>();
 for(const a of w.agents){const j=a.job;if(j?.type==='haul'){if(!j.picked)from[`${j.from}/${j.good}`]=(from[`${j.from}/${j.good}`]??0)+j.amount;to[`${j.to}/${j.good}`]=(to[`${j.to}/${j.good}`]??0)+j.amount;}else if(j?.type==='work')busy.add(j.at);}
 return {from,to,busy};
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
