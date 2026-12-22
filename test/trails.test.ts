import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fastestRoute,traceCells,trailCheck,travelCost,type TrailMap} from '../src/trails';
import {key,links,paths,entranceTile,type Block,type Pos} from '../src/sim';
import {addSite,buildingStatus,newEstablishedWorld as newWorld,paintTrail,pathConnected,reach,remove,stock,tick,trailsOf,blank} from '../src/economy';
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

test('starter paths connect every starting building doorway to the gate, and erasing/restoring a link stops and restarts service',()=>{
 const w=newWorld();
 for(const b of w.blocks){
  if(b.kind==='stairs'||b.kind==='deck')continue;
  assert.equal(reach(w,b),true,`starter ${b.kind} at ${key(b)} must be connected on newWorld`);
  assert.equal(pathConnected(w,b),true,`starter ${b.kind} at ${key(b)} must connect to starter path network`);
 }
 // Erase the doorway path tile (6, 0, 5) in front of the Sun kiln (6, 0, 4 facing South): service stops!
 const kiln=w.blocks.find(b=>b.kind==='kiln')!;
 const kilnDoor=entranceTile(kiln);
 assert.deepEqual(kilnDoor,pt(6,5));
 assert.equal(paintTrail(w,[kilnDoor],true).count,1);
 assert.equal(pathConnected(w,kiln),false);
 assert.equal(reach(w,kiln),false);
 assert.match(buildingStatus(w,kiln),/No path from the Colony Center to the doorway/);
 // Give the kiln ready materials: while disconnected, workers will not load or fire it.
 w.facilities[key(kiln)].stock.green=4;w.facilities[key(kiln)].stock.fuel=2;
 for(let i=0;i<160;i++)tick(w,.125);
 assert.equal(w.facilities[key(kiln)].firing,0,'disconnected kiln receives no ordinary service');
 // Restore the erased path link: kiln reconnects and workers resume firing it!
 assert.equal(paintTrail(w,[kilnDoor]).count,1);
 assert.equal(pathConnected(w,kiln),true);
 assert.equal(reach(w,kiln),true);
 let fired=false;
 for(let i=0;i<240;i++){tick(w,.125);if(w.facilities[key(kiln)].firing>0){fired=true;break;}}
 assert.ok(fired,'restoring the path link restarts kiln service');
});

test('rotated doorways require the facing tile to be paved, and off-path gathering/construction is bounded',()=>{
 const w=newWorld();
 // Build a room at (4, 0, 5) facing North (doorway at (4, 0, 4) which is UNPAVED) vs facing South (doorway at (4, 0, 6) which IS paved).
 const northRoom:Block={x:4,y:0,z:5,kind:'room',facing:0};
 w.blocks=[...w.blocks,northRoom];
 w.facilities[key(northRoom)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.deepEqual(entranceTile(northRoom),pt(4,4));
 assert.equal(pathConnected(w,northRoom),false,'north-facing doorway on unpaved tile is not path-connected');
 // Paving the north doorway via a continuous path connects it.
 paintTrail(w,[pt(4,5),pt(4,4)]); // (4,5) is occupied by northRoom so go around via (3,5)->(3,4 is rack)->(5,4)? Let's route via (6,5)->(5,5 room?) -> (7,5)->(7,4)... or simply rotate to South!
 const southRoom:Block={x:4,y:0,z:5,kind:'room',facing:2};
 w.blocks=w.blocks.map(b=>b===northRoom?southRoom:b);
 assert.deepEqual(entranceTile(southRoom),pt(4,6));
 assert.equal(pathConnected(w,southRoom),true,'south-facing doorway on paved (4,0,6) connects immediately');
 // Continuous route via stairs and paved roof connects an upper-floor room doorway.
 const upperRoom:Block={x:2,y:1,z:3,kind:'room',facing:1}; // East doorway at (3,1,3) on starter deck roof!
 w.blocks=[...w.blocks,upperRoom];
 w.facilities[key(upperRoom)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(pathConnected(w,upperRoom),false,'unpaved roof does not connect upper room yet');
 // Connect starter path from (3,0,6) around the clay pit (2,0,5) to the foot of starter stair at (3,0,1 facing South: low=(3,0,0), high=(3,1,2)) and pave roof (3,1,2)->(3,1,3)!
 paintTrail(w,[pt(2,6),pt(1,6),pt(1,5),pt(1,4),pt(1,3),pt(1,2),pt(1,1),pt(1,0),pt(2,0),pt(3,0),pt(3,2,1),pt(3,3,1)]);
 assert.equal(pathConnected(w,upperRoom),true,'continuous ground -> stair -> paved roof connects upper-floor doorway');
 // Off-path construction: close to paved network is buildable, far away (>4 steps off-path) is rejected until path extended.
 const farPos=pt(11,0); // >4 steps off-path from nearest paved tile
 assert.equal(addSite(w,farPos,'room',2),'');
 const farSite=w.blocks.find(b=>key(b)===key(farPos))!;
 assert.equal(reach(w,farSite),false,'construction far off-path requires extending a path closer');
 assert.match(buildingStatus(w,farSite),/Too far off-path/);
});
