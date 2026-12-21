import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessible,baseCells,blockBounds,entranceTile,ground,lit,lookup,occupiedCells,paths,report,roofCells,start,validation,links,landings,sampleWalk,turn,orientation,colony,type Block,type Facing} from '../src/sim';
const west:Block={x:2,y:1,z:3,kind:'room'};
const stairs:Block={x:2,y:0,z:4,kind:'stairs'};
const initial=start();
test('starter site has a working kiln and an overheated nursery',()=>{
 assert.deepEqual(report(initial),{kiln:[false,true,true,false],cool:false,upper:false,pass:false,active:[0,1,1,0],shaded:0});
});
test('upper shadow protects the nursery but a staircase is required for room access',()=>{
 const tall=[...initial,west];
 assert.equal(lit(initial,initial[1],2),true);assert.equal(lit(tall,initial[1],2),false);
 assert.equal(report(tall).cool,true);assert.equal(report(tall).upper,false);
 assert.equal(report([...tall,stairs]).pass,true);
});
test('sun angle changes with the forecast, and dusk has no direct sun',()=>{
 assert.equal(lit([...initial,west],initial[1],0),true);
 assert.equal(lit([...initial,west],initial[1],1),true);
 assert.equal(lit([...initial,west],initial[1],2),false);
 assert.equal(lit(initial,initial[2],3),false);
});
test('a badly placed roof blocks both the nursery and the kiln from afternoon sun',()=>{
 const bs=[...initial,west,stairs] as Block[];
 bs.push({x:1,y:0,z:3,kind:'room'},{x:2,y:2,z:3,kind:'room'},{x:2,y:3,z:3,kind:'room'});
 assert.equal(report(bs).cool,true);assert.equal(report(bs).kiln[2],false);
});
test('validate costs, stacking, original structures, and gate',()=>{
 assert.equal(validation(initial,west,'room',6),'');
 assert.match(validation(initial,west,'room',2),/brick/);
 assert.match(validation(initial,{...west,x:0},'room',6),/flat roof/);
 assert.match(validation(initial,{x:5,y:0,z:8},'room',6),/gate/);
 assert.match(validation(initial,initial[0],'remove',6),/original/);
 assert.match(validation([...initial,west,{...west,y:2}],west,'remove',6),/above/);
});
test('stairs connect neighboring roof cells but not diagonal rooms',()=>{
 const bs=[...initial,west,stairs],route=paths(bs);
 assert.equal(accessible(west,route,bs),true);
 assert.equal(accessible({x:1,y:1,z:3},route,bs),false);
});

test('all four stair orientations have one low port and one high port',()=>{
 for(const facing of [0,1,2,3] as Facing[]){
  const b:Block={x:4,y:0,z:3,kind:'stairs',facing};const b1={...b,y:1};
  const {low,high}=landings(b,facing);
  const roof:Block={x:high.x,y:0,z:high.z,kind:'room'};
  const bs=[b,roof];
  const asPos=({x,y,z}:Block)=>({x,y,z});
  assert.deepEqual(links(bs,b).map(n=>asPos(n as Block)),[low,asPos(b1)]);
  assert.deepEqual(links(bs,b1).map(n=>asPos(n as Block)),[high,asPos(b)]);
 }
 assert.equal(turn(0,-1),3);
});
test('an otherwise valid staircase facing away from the room cannot fulfill the goal',()=>{
 for(const facing of [1,2,3] as Facing[])assert.equal(report([...initial,west,{...stairs,facing}]).upper,false);
 assert.equal(report([...initial,west,{...stairs,facing:0}]).pass,true);
});
test('a blocked foot does not let geckos cut in from the side',()=>{
 const blocked:Block={x:2,y:0,z:5,kind:'room'};
 const bs=[...initial,west,stairs,blocked];
 assert.equal(report(bs).upper,false);
 assert.equal(accessible(stairs,paths(bs),bs),false);
});
test('reject flights whose endpoints would exit the grid',()=>{
 assert.match(validation(initial,{x:0,y:0,z:4},'stairs',6,1),/landing/);
 assert.equal(validation(initial,{x:0,y:0,z:4},'stairs',6,0),'');
});
test('walking samples the stair treads and reaches the same landings in reverse',()=>{
 const bs=[stairs],top={...stairs,y:1};
 assert.deepEqual(sampleWalk(bs,stairs,top,0),{x:2,y:0,z:4.5});
 assert.deepEqual(sampleWalk(bs,stairs,top,.3),{x:2,y:.375,z:4.2});
 assert.deepEqual(sampleWalk(bs,stairs,top,1),{x:2,y:1,z:3.5});
 assert.deepEqual(sampleWalk(bs,top,stairs,.5),sampleWalk(bs,stairs,top,.5));
});

test('unlimited materials allow both ground rooms and a high stack without a budget check',()=>{
 const bs=start();
 for(let x=0;x<8;x++){const p={x,y:0,z:5};assert.equal(validation(bs,p,'room',Infinity),'');bs.push({...p,kind:'room'});}
 assert.equal(validation(bs,{x:0,y:1,z:5},'room',Infinity),'');
 assert.match(validation(bs,{x:0,y:2,z:5},'room',Infinity),/flat roof/);
});
test('free build can remove or add all production buildings without breaking the forecast',()=>{
 assert.deepEqual(report([]),{kiln:[false,false,false,false],cool:false,upper:false,pass:false,active:[0,0,0,0],shaded:0});
 const b:Block={x:0,y:0,z:0,kind:'kiln'};assert.equal(validation([],b,'kiln',Infinity,1),'');
 assert.equal(report([b,{...b,z:2}]).active[2],2);
});
test('rotation applies to all constructible types and legacy models keep their original facing',()=>{
 for(const kind of ['room','awning','nursery','kiln','stairs'] as const){
  const b={kind};const facing=orientation(b);
  assert.equal(facing,kind==='stairs'?0:2);
  assert.equal(orientation({...b,facing:turn(facing)}),turn(facing));
 }
});

test('colony growth needs both reachable housing and afternoon shade',()=>{
 assert.equal(colony(initial,6).capacity,6);
 assert.equal(colony(initial,6).arrivals,0);
 assert.equal(colony([...initial,west],6).arrivals,0);
 assert.deepEqual(colony([...initial,west,stairs],6),{capacity:12,working:[0,1,1,0],arrivals:2});
 assert.equal(colony([...initial,west,stairs],11).arrivals,1);
});
test('firing scales with sunlight and available kiln staff',()=>{
 const bs:Block[]=[{x:0,y:0,z:0,kind:'kiln'},{x:0,y:0,z:2,kind:'kiln'}];
 assert.equal(colony(bs,1).working[1],0);
 assert.equal(colony(bs,2).working[1],1);
 assert.equal(colony(bs,4).working[1],2);
});

test('rotated multi-tile and multi-height buildings share occupied cells, roof heights, entrances, shadows, and owner lookup',()=>{
 // Test all 4 rotations of the 2x1x2 Terrace hall anchored at (6, 0, 5).
 const expectedSecond:Record<Facing,[number,number]>={2:[7,5],1:[6,4],0:[5,5],3:[6,6]};
 const expectedDoor:Record<Facing,[number,number]>={2:[6,6],1:[7,5],0:[6,4],3:[5,5]};
 for(const facing of [0,1,2,3] as Facing[]){
  const hall:Block={x:6,y:0,z:5,kind:'hall',facing};
  const base=baseCells(hall),occ=occupiedCells(hall),roof=roofCells(hall);
  assert.equal(base.length,2);
  assert.equal(occ.length,4,'2x1x2 hall occupies 4 voxel cells');
  assert.equal(roof.length,2,'roof has 2 cells at y+2');
  assert.deepEqual([base[1].x,base[1].z],expectedSecond[facing]);
  const door=entranceTile(hall);
  assert.deepEqual([door.x,door.z],expectedDoor[facing]);
  assert.ok(!base.some(c=>c.x===door.x&&c.z===door.z),'doorway never points into own footprint');
  // Every occupied cell selects the exact same owner block!
  for(const c of occ)assert.equal(lookup([hall],c),hall);
  // Roof ground exists ONLY at y+2, never inside at y+1!
  for(const r of roof){
   assert.equal(r.y,2);
   assert.equal(ground([hall],r),true);
   assert.equal(ground([hall],{x:r.x,y:1,z:r.z}),false);
  }
 }
 // Uneven ground rejection: at (11, 0, 5) facing 2, second tile is (12, 0, 5) whose elevation is 1 (cliff)!
 assert.match(validation([],{x:11,y:0,z:5},'hall',20,2),/Solid terrain/);
 // Adjacent structure collision: a room at (7, 0, 5) collides with hall at (6, 0, 5) facing 2, but NOT facing 0 (extends west to (5,0,5)).
 const neighbor:Block={x:7,y:0,z:5,kind:'room',facing:2};
 assert.match(validation([neighbor],{x:6,y:0,z:5},'hall',20,2),/already occupies/);
 assert.equal(validation([neighbor],{x:6,y:0,z:5},'hall',20,0),'');
 // Tall 2-story hall casts shade farther across adjacent tiles than a 1-story room!
 const tallHall:Block={x:4,y:0,z:5,kind:'hall',facing:2}; // spans x=4..5, y=0..2
 const bounds=blockBounds(tallHall);
 assert.deepEqual(bounds,{minX:4,maxX:5,minY:0,maxY:2,minZ:5,maxZ:5});
 assert.equal(lit([tallHall],{x:6,y:1,z:5},2,.07),false,'2-story hall shades an upper level tile to its east at afternoon');
 // Removal is blocked if any tile on its roof (y+2) has a building, and allowed once cleared from ANY occupied tile!
 const roofRoom:Block={x:5,y:2,z:5,kind:'room',facing:2};
 assert.match(validation([tallHall,roofRoom],{x:4,y:0,z:5},'remove',0),/above/);
 assert.equal(validation([tallHall],{x:5,y:1,z:5},'remove',0),'','can reclaim multi-tile hall from any of its occupied cells');
});
