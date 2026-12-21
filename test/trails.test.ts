import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fastestRoute,traceCells,trailCheck,travelCost,type TrailMap} from '../src/trails';
import {key,links,paths,type Pos} from '../src/sim';
import {addSite,newWorld,paintTrail,remove,stock,tick,trailsOf} from '../src/economy';
const pt=(x:number,z:number,y=0):Pos=>({x,y,z});

test('a drag fills orthogonal gaps without jumping floors',()=>{
 const a=pt(3,5,2),b=pt(8,1,0),cells=traceCells(a,b);
 assert.equal(cells.length,10);assert.deepEqual(cells[0],a);assert.deepEqual(cells.at(-1),pt(8,1,2));
 for(let i=1;i<cells.length;i++){assert.equal(cells[i].y,2);assert.equal(Math.abs(cells[i].x-cells[i-1].x)+Math.abs(cells[i].z-cells[i-1].z),1);}
 assert.deepEqual(traceCells(a,a),[a]);
});

test('haulers take a longer route when paved travel beats the dirt shortcut',()=>{
 const from=pt(0,0),to=pt(7,0),terrain=paths([]),edges=new Map([...terrain.values()].map(p=>[key(p),links([],p)]));
 const paved=[from,to,...Array.from({length:8},(_,i)=>pt(i,1))],trails:TrailMap=Object.fromEntries(paved.map(p=>[key(p),p]));
 const dirt=fastestRoute(edges,{},from,new Set([key(to)]))!;
 const road=fastestRoute(edges,trails,from,new Set([key(to)]))!;
 const cost=(l:Pos[])=>l.slice(1).reduce((n,p,i)=>n+travelCost(trails,l[i],p),0);
 assert.equal(dirt.length,8);assert.ok(road.length>dirt.length);assert.ok(cost(road)<cost(dirt));assert.ok(road.some(p=>p.z===1));
 assert.equal(travelCost(trails,from,{...from,y:1}),1.35);
});

test('paths can be laid free on ground and finished roofs, not on occupied or unsupported cells',()=>{
 const w=newWorld(),r=pt(3,2,1), dirt=pt(4,2),blocked=pt(6,4),air=pt(10,4,2);
 const bricks=stock(w).brick;
 assert.deepEqual(paintTrail(w,[r,dirt,blocked,air]),{count:2,blocked:2});
 assert.equal(stock(w).brick,bricks);assert.ok(trailsOf(w)[key(r)]);assert.ok(trailsOf(w)[key(dirt)]);
 assert.match(trailCheck(w.blocks,pt(3,1)),/stairs/i);
 assert.deepEqual(paintTrail(w,[r,dirt],true),{count:2,blocked:0});
 assert.equal(trailsOf(w)[key(r)],undefined);
 assert.equal(w.blocks.find(b=>b.x===3&&b.z===2)?.kind,'deck');
});

test('removing a support removes its roof path, without touching adjacent spans',()=>{
 const w=newWorld(),a=pt(3,2,1),b=pt(3,3,1);
 paintTrail(w,[a,b]);assert.equal(remove(w,pt(3,2)), '');
 assert.equal(trailsOf(w)[key(a)],undefined);assert.ok(trailsOf(w)[key(b)]);
});

test('a queued build leaves the path usable until a finished room occupies the tile',()=>{
 const w=newWorld(),p=pt(5,6);
 assert.ok(trailsOf(w)[key(p)]);assert.equal(addSite(w,p,'room',2),'');assert.ok(trailsOf(w)[key(p)]);
 for(let i=0;i<300;i++)tick(w,.125);
 assert.equal(w.sites[key(p)],undefined);assert.equal(trailsOf(w)[key(p)],undefined);
});

test('old settlement saves can start painting without a path field',()=>{
 const w=newWorld();delete w.trails;delete w.trailVersion;
 assert.equal(Object.keys(trailsOf(w)).length,0);assert.equal(paintTrail(w,[pt(0,0)]).count,1);assert.equal(w.trailVersion,1);
});
