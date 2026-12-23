import { elevation,ground,inside,isRiverTile,key,lookup,type Block,type Pos } from './grid';

export type TrailMap=Record<string,Pos>;
export const PATH_FACTOR=.64;
export function trailCheck(blocks:Block[],p:Pos){
 if(!inside(p))return 'Choose a tile inside the build grid.';
 if(!ground(blocks,p))return 'A path needs ground or a finished flat roof.';
 if(isRiverTile(p.x,p.z)&&p.y===elevation(p.x,p.z))return 'Paths cannot be laid underwater on the riverbed.';
 const b=lookup(blocks,p);
 if(b&&(b.site||b.kind!=='awning'&&b.kind!=='deck'&&b.kind!=='bridge'))return b.kind==='stairs'?'Stairs already connect their two landings. Add a path beside them.':'A building occupies this tile.';
 return '';
}
// Follow a straight line or clean single-corner 90° L-bend (1 tile wide, never a smeared brush or stair-step diagonal).
export function tracePathLine(from:Pos,to:Pos,axis:'x'|'z'='x'):Pos[]{
 const sx=Math.sign(to.x-from.x),sz=Math.sign(to.z-from.z);
 const line:Pos[]=[{...from}];
 let x=from.x,z=from.z;
 const stepX=()=>{while(x!==to.x){x+=sx;line.push({x,y:from.y,z});}};
 const stepZ=()=>{while(z!==to.z){z+=sz;line.push({x,y:from.y,z});}};
 if(axis==='x'){stepX();stepZ();}else{stepZ();stepX();}
 return line;
}
// Follow the drag with edge-connected cells, never a diagonal gap.
export function traceCells(from:Pos,to:Pos):Pos[]{
 const dx=Math.abs(to.x-from.x),dz=Math.abs(to.z-from.z),sx=Math.sign(to.x-from.x),sz=Math.sign(to.z-from.z);
 let ix=0,iz=0;const line=[{...from}];
 while(ix<dx||iz<dz){
  if((ix+.5)/dx<=(iz+.5)/dz)ix++;else iz++;
  line.push({x:from.x+ix*sx,y:from.y,z:from.z+iz*sz});
 }
 return line;
}
export function travelCost(trails:TrailMap,a:Pos,b:Pos){
 if(a.y!==b.y)return 1.35;
 const count=Number(!!trails[key(a)])+Number(!!trails[key(b)]);
 return 1-(1-PATH_FACTOR)*count/2;
}
// Dijkstra over walkable surfaces: a longer, paved route can beat a dirt shortcut.
export function fastestRoute(edges:Map<string,Pos[]>,trails:TrailMap,from:Pos,targets:Set<string>):Pos[]|null{
 const fromId=key(from);
 if(!targets.size||!edges.has(fromId))return null;
 const dist=new Map<string,number>([[fromId,0]]),previous=new Map<string,Pos>(),queue:{p:Pos;d:number}[]=[];
 const push=(v:{p:Pos;d:number})=>{let i=queue.length;queue.push(v);while(i>0){const parent=(i-1)>>1;if(queue[parent].d<=v.d)break;queue[i]=queue[parent];i=parent;}queue[i]=v;};
 const pop=()=>{const root=queue[0],end=queue.pop()!;if(queue.length){let i=0;while(i*2+1<queue.length){let child=i*2+1;if(child+1<queue.length&&queue[child+1].d<queue[child].d)child++;if(queue[child].d>=end.d)break;queue[i]=queue[child];i=child;}queue[i]=end;}return root;};
 push({p:from,d:0});
 while(queue.length){
  const {p,d}=pop(),id=key(p);if(d!==(dist.get(id)??Infinity))continue;
  if(targets.has(id)){const out=[p];while(key(out[out.length-1])!==fromId)out.push(previous.get(key(out[out.length-1]))!);return out.reverse();}
  for(const q of edges.get(id)??[]){const k=key(q),next=d+travelCost(trails,p,q);if(next>=(dist.get(k)??Infinity)-1e-9)continue;dist.set(k,next);previous.set(k,p);push({p:q,d:next});}
 }
 return null;
}
