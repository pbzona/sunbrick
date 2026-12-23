import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fastestRoute,traceCells,tracePathLine,trailCheck,travelCost,type TrailMap} from '@sunbrick/game/trails';
import {key,links,paths,entranceTile,type Block,type Pos} from '@sunbrick/game/sim';
import {addSite,buildingStatus,newEstablishedWorld as newWorld,paintTrail,pathConnected,reach,remove,stock,tick,trailsOf,blank} from '@sunbrick/game/economy';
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

test('paths provide fast paved streets while walkable dirt approaches still work and blocked/stairless doorways fail cleanly',()=>{
 const w=newWorld();
 for(const b of w.blocks){
  if(b.kind==='stairs'||b.kind==='deck')continue;
  assert.equal(reach(w,b),true,`starter ${b.kind} at ${key(b)} must be connected on newWorld`);
  assert.equal(pathConnected(w,b),true,`starter ${b.kind} at ${key(b)} must connect to starter path network`);
 }
 // Erasing the doorway path tile (6, 0, 5) in front of the Sun kiln removes fast paved status,
 // yet the kiln still operates over the walkable dirt approach instead of acting like a binary lock!
 const kiln=w.blocks.find(b=>b.kind==='kiln')!;
 const kilnDoor=entranceTile(kiln);
 assert.deepEqual(kilnDoor,pt(6,5));
 assert.equal(paintTrail(w,[kilnDoor],true).count,1);
 assert.equal(pathConnected(w,kiln),false,'unpaved doorway is no longer on the fast paved network');
 assert.equal(reach(w,kiln),true,'walkable dirt approach still allows the kiln to operate');
 // Blocking the doorway with a solid building DOES cut off access cleanly!
 const blocker:Block={x:6,y:0,z:5,kind:'room',facing:2};
 w.blocks=[...w.blocks,blocker];
 w.facilities[key(blocker)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(reach(w,kiln),false,'blocking the doorway cuts off access');
 assert.match(buildingStatus(w,kiln),/Doorway blocked/);
 w.facilities[key(kiln)].stock.green=4;w.facilities[key(kiln)].stock.fuel=2;
 for(let i=0;i<160;i++)tick(w,.125);
 assert.equal(w.facilities[key(kiln)].firing,0,'blocked kiln receives no service');
 // Clearing the blocker and restoring the paved tile reconnects fast paved service!
 assert.equal(remove(w,blocker),'');
 assert.equal(paintTrail(w,[kilnDoor]).count,1);
 assert.equal(pathConnected(w,kiln),true);
 assert.equal(reach(w,kiln),true);
 let fired=false;
 for(let i=0;i<240;i++){tick(w,.125);if(w.facilities[key(kiln)].firing>0){fired=true;break;}}
 assert.ok(fired,'clearing doorway and restoring path resumes kiln service');
});

test('organic dirt courtyards work without mandatory paving while pathConnected tracks continuous paved routes and stairless roofs remain unreachable',()=>{
 const w=newWorld();
 // A room at (4, 0, 5) facing North (doorway at unpaved (4, 0, 4)) works via dirt approach,
 // while rotating to South (paved (4, 0, 6)) upgrades it to pathConnected (fast paved street)!
 const northRoom:Block={x:4,y:0,z:5,kind:'room',facing:0};
 w.blocks=[...w.blocks,northRoom];
 w.facilities[key(northRoom)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.deepEqual(entranceTile(northRoom),pt(4,4));
 assert.equal(pathConnected(w,northRoom),false,'north-facing doorway on unpaved tile is dirt approach');
 assert.equal(reach(w,northRoom),true,'unpaved walkable courtyard doorway still operates organically');
 const southRoom:Block={x:4,y:0,z:5,kind:'room',facing:2};
 w.blocks=w.blocks.map(b=>b===northRoom?southRoom:b);
 assert.deepEqual(entranceTile(southRoom),pt(4,6));
 assert.equal(pathConnected(w,southRoom),true,'south-facing doorway on paved (4,0,6) connects to fast street');
 // Continuous route via stairs and paved roof connects an upper-floor room doorway to fast street,
 // while an upper room on a stairless roof remains genuinely unreachable.
 const upperRoom:Block={x:2,y:1,z:3,kind:'room',facing:1}; // East doorway at (3,1,3) on starter deck roof!
 w.blocks=[...w.blocks,upperRoom];
 w.facilities[key(upperRoom)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(pathConnected(w,upperRoom),false,'unpaved roof is not yet on the fast paved street');
 assert.equal(reach(w,upperRoom),true,'upper room with stair access is reachable even before roof paving');
 paintTrail(w,[pt(2,6),pt(1,6),pt(1,5),pt(1,4),pt(1,3),pt(1,2),pt(1,1),pt(1,0),pt(2,0),pt(3,0),pt(3,2,1),pt(3,3,1)]);
 assert.equal(pathConnected(w,upperRoom),true,'continuous ground -> stair -> paved roof connects upper-floor doorway');
 // A room on top of starter room (5,0,5) with NO stairs is truly unreachable!
 const stranded:Block={x:5,y:1,z:5,kind:'room',facing:2};
 w.blocks=[...w.blocks,stranded];
 w.facilities[key(stranded)]={stock:blank(),drying:0,firing:0,heat:50};
 assert.equal(reach(w,stranded),false,'upper room without stairs is genuinely unreachable');
 assert.match(buildingStatus(w,stranded),/No walking route/);
});

test('tracePathLine produces clean 1-tile-wide straight lines and single-corner 90-degree bends instead of paintbrush blobs',()=>{
 // Straight X and Z lines
 assert.deepEqual(tracePathLine(pt(2,5),pt(6,5),'x'),[pt(2,5),pt(3,5),pt(4,5),pt(5,5),pt(6,5)]);
 assert.deepEqual(tracePathLine(pt(2,5),pt(2,2),'z'),[pt(2,5),pt(2,4),pt(2,3),pt(2,2)]);
 // Single 90° L-bend: X-first vs Z-first (exact |dx| + |dz| + 1 cells, single corner, never stair-stepped)
 const bendX=tracePathLine(pt(1,1),pt(4,3),'x');
 assert.deepEqual(bendX,[pt(1,1),pt(2,1),pt(3,1),pt(4,1),pt(4,2),pt(4,3)]);
 const bendZ=tracePathLine(pt(1,1),pt(4,3),'z');
 assert.deepEqual(bendZ,[pt(1,1),pt(1,2),pt(1,3),pt(2,3),pt(3,3),pt(4,3)]);
 // Never jumps floors mid-drag
 assert.ok(tracePathLine(pt(1,1,2),pt(3,3,0),'x').every(p=>p.y===2));
});

test('Reclaim remove() deletes ground and rooftop paths cleanly without harming buildings below',()=>{
 const w=newWorld();
 const gTile=pt(14,5);
 assert.equal(paintTrail(w,[gTile]).count,1);
 assert.ok(trailsOf(w)[key(gTile)]);
 assert.equal(remove(w,gTile),'','Reclaim deletes ground path tile cleanly');
 assert.equal(trailsOf(w)[key(gTile)],undefined);
 assert.match(remove(w,gTile),/Nothing to reclaim/,'reclaiming empty tile still rejects cleanly');
 // Rooftop path on starter room (5,0,5) -> tile (5,1,5)
 const rTile=pt(5,5,1);
 assert.equal(paintTrail(w,[rTile]).count,1);
 assert.equal(remove(w,rTile),'','Reclaim deletes rooftop path cleanly');
 assert.equal(trailsOf(w)[key(rTile)],undefined);
 assert.ok(w.blocks.some(b=>b.x===5&&b.y===0&&b.z===5&&b.kind==='room'),'building under rooftop path stays intact');
});
