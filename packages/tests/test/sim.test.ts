import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessible,allBridgesSupported,aqueductDownstream,autoOrientTool,baseCells,blockBounds,bridgeSpanSupport,centeredAnchor,entranceTile,ground,lit,lookup,MAX_CANTILEVER,occupiedCells,paths,previewAqueductFlow,report,roofCells,solarProfile,start,validation,links,landings,sampleWalk,turn,orientation,colony,walkable,type Block,type Facing} from '@sunbrick/game/sim';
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
 const b:Block={x:2,y:0,z:1,kind:'kiln'};assert.equal(validation([],b,'kiln',Infinity,1),'');
 assert.equal(report([b,{...b,z:5}]).active[2],2);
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
 const bs:Block[]=[{x:2,y:0,z:1,kind:'kiln'},{x:2,y:0,z:5,kind:'kiln'}];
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
 // Uneven ground rejection: at (40, 0, 5) facing 2, second tile is (41, 0, 5) whose elevation is 1 (cliff)!
 assert.match(validation([],{x:40,y:0,z:5},'hall',20,2),/Solid terrain/);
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

test('pillars, cantilever bridge spans, ledge crossing, access beneath, and load-bearing removal guards',()=>{
 // Two pillars at (2, 0, 5) and (7, 0, 5) on ground level 0, with pillars stacked on top at y=1 -> wait, build bridges at y=1 spanning the 4-tile air gap x=3..6!
 const leftPillar:Block={x:2,y:0,z:5,kind:'pillar'};
 const rightPillar:Block={x:7,y:0,z:5,kind:'pillar'};
 const leftTop:Block={x:2,y:1,z:5,kind:'pillar'};
 const rightTop:Block={x:7,y:1,z:5,kind:'pillar'};
 // Bridge at (3, 1, 5) is adjacent to leftTop (2,1,5) -> direct anchor (span 0)!
 const b3:Block={x:3,y:1,z:5,kind:'bridge'};
 const b4:Block={x:4,y:1,z:5,kind:'bridge'};
 const b5:Block={x:5,y:1,z:5,kind:'bridge'};
 const b6:Block={x:6,y:1,z:5,kind:'bridge'};
 const base=[leftPillar,rightPillar,leftTop,rightTop];
 assert.equal(validation(base,b3,'bridge',10),'');
 assert.equal(bridgeSpanSupport(base,b3).span,0);
 assert.equal(validation([...base,b3],b4,'bridge',10),'');
 assert.equal(bridgeSpanSupport([...base,b3],b4).span,1);
 assert.equal(validation([...base,b3,b4],b5,'bridge',10),'');
 assert.equal(bridgeSpanSupport([...base,b3,b4],b5).span,2);
 // Without rightTop, a 3rd cantilevered tile at (6,1,5) exceeds MAX_CANTILEVER=2 and is rejected!
 const noRight=[leftPillar,leftTop,b3,b4,b5];
 assert.equal(MAX_CANTILEVER,2);
 assert.match(validation(noRight,b6,'bridge',10),/Unsupported span/);
 // With rightTop present, b6 is directly anchored to rightTop so the 4-tile bridge completes cleanly!
 const full=[...base,b3,b4,b5,b6];
 assert.equal(allBridgesSupported(full),true);
 // Crossing between ledges at y=2: stairs climbing up to (2,2,5) let geckos cross across (3,2,5)..(6,2,5) to (7,2,5)!
 const stairL:Block={x:2,y:0,z:6,kind:'stairs',facing:0};
 const stairL2:Block={x:2,y:1,z:6,kind:'stairs',facing:0};
 // Even simpler: ground-level bridge at y=0 spanning from room (2,0,5) to room (7,0,5) with stair at (2,0,6)!
 const lowStair:Block={x:2,y:0,z:6,kind:'stairs',facing:0};
 const lowBridge:Block[]=[{x:2,y:0,z:5,kind:'pillar'},{x:3,y:0,z:5,kind:'bridge'},{x:4,y:0,z:5,kind:'bridge'},{x:5,y:0,z:5,kind:'pillar'},lowStair];
 const route=paths(lowBridge);
 assert.ok(route.has('5,1,5'),'gecko crosses from west pillar across elevated bridge deck to east pillar');
 // Access beneath: geckos walk freely at (3,0,5) and (4,0,5) underneath the bridge deck!
 assert.equal(walkable(lowBridge,{x:3,y:0,z:5}),true);
 assert.ok(route.has('3,0,5'),'access beneath the bridge remains walkable');
 // Load-bearing removal guard: cannot remove leftTop or b3 while b4/b5 cantilever off it!
 assert.match(validation([leftPillar,leftTop,b3,b4,b5],leftTop,'remove',0),/Load-bearing/);
 assert.match(validation([leftPillar,leftTop,b3,b4,b5],b3,'remove',0),/Load-bearing/);
 // Safe step-by-step reclaim from the tip (b5 -> b4 -> b3 -> leftTop -> leftPillar) succeeds cleanly!
 assert.equal(validation([leftPillar,leftTop,b3,b4,b5],b5,'remove',0),'');
 assert.equal(validation([leftPillar,leftTop,b3,b4],b4,'remove',0),'');
 assert.equal(validation([leftPillar,leftTop,b3],b3,'remove',0),'');
 assert.equal(validation([leftPillar,leftTop],leftTop,'remove',0),'');
});

test('solarProfile reports all three daytime sun phases and autoOrientTool snaps intakes to river water and stairs to cliffs',()=>{
 // Open terrace tile gets full 3/3 sun; placing a 2-story hall to its West casts Afternoon (PM) shade while leaving Dawn sunlit!
 const target={x:20,y:0,z:12};
 assert.deepEqual(solarProfile([],target,.28),{dawn:true,noon:true,afternoon:true,sunlitPhases:3});
 const westWall:Block={x:18,y:0,z:12,kind:'hall',facing:2};
 const prof=solarProfile([westWall],target,.28);
 assert.equal(prof.dawn,true,'west wall leaves Dawn (East sun) open');
 assert.equal(prof.afternoon,false,'west wall casts Afternoon (West sun) shade');
 // Stream intake on northern -2 riverbank (6,-2,12) auto-snaps from North (0) to South (2) facing river row z=13!
 assert.equal(autoOrientTool([],{x:6,y:-2,z:12},'intake',0),2);
 // Stairs at eastern cliff foot (40,0,5) auto-snap from South (2) to East (1) climbing onto +1 cliff (41,1,5)!
 assert.equal(autoOrientTool([],{x:40,y:0,z:5},'stairs',2),1);
});

test('centeredAnchor rotates 2x2, 3x3, and 2x1 buildings about their center instead of swinging around a corner tile',()=>{
 const cursor={x:14,y:0,z:12};
 // 2×2 Cistern & Kiln keep the EXACT same 4 footprint tiles and center (14.5, 12.5) across all 4 rotations!
 for(const kind of ['cistern','kiln','depot','windmill','study','orchard'] as const){
  for(const f of [0,1,2,3] as Facing[]){
   const a=centeredAnchor(cursor,kind,f);
   const bb=blockBounds({...a,kind,facing:f});
   assert.deepEqual([bb.minX,bb.maxX,bb.minZ,bb.maxZ],[14,15,12,13],`${kind} facing ${f} stays on exact same 2×2 tiles`);
  }
 }
 // 3×3 Courtyard villa stays centered DEAD ON cursor (14,12) -> exact same 9 tiles (13..15 × 11..13) across all 4 rotations!
 for(const f of [0,1,2,3] as Facing[]){
  const a=centeredAnchor(cursor,'courtyard',f);
  const bb=blockBounds({...a,kind:'courtyard',facing:f});
  assert.deepEqual([bb.minX,bb.maxX,bb.minZ,bb.maxZ],[13,15,11,13],`courtyard facing ${f} rotates dead-center around cursor`);
 }
 // 2×1 Terrace hall keeps exact same 2 tiles when flipping N↔S and E↔W, pivoting cleanly on cursor!
 const hallS=blockBounds({...centeredAnchor(cursor,'hall',2),kind:'hall',facing:2});
 const hallN=blockBounds({...centeredAnchor(cursor,'hall',0),kind:'hall',facing:0});
 assert.deepEqual([hallS.minX,hallS.maxX,hallS.minZ,hallS.maxZ],[hallN.minX,hallN.maxX,hallN.minZ,hallN.maxZ]);
 const hallE=blockBounds({...centeredAnchor(cursor,'hall',1),kind:'hall',facing:1});
 const hallW=blockBounds({...centeredAnchor(cursor,'hall',3),kind:'hall',facing:3});
 assert.deepEqual([hallE.minX,hallE.maxX,hallE.minZ,hallE.maxZ],[hallW.minX,hallW.maxX,hallW.minZ,hallW.maxZ]);
});

test('shade sail acts strictly as vertical overhead cover and does not cast sideways wall shadows onto adjacent tiles',()=>{
 const sail:Block={x:20,y:0,z:12,kind:'awning',facing:2};
 // Directly beneath the shade sail is shaded across all daytime phases (path & gecko heatwave cover).
 for(const ph of [0,1,2]){
  assert.equal(lit([sail],{x:20,y:0,z:12},ph,.35),false,`tile directly under shade sail is shaded at phase ${ph}`);
 }
 // Adjacent tiles to the East, West, North, and South are NOT shaded sideways by the canopy (unlike solid walls).
 for(const adj of [{x:21,y:0,z:12},{x:19,y:0,z:12},{x:20,y:0,z:11},{x:20,y:0,z:13}]){
  for(const ph of [0,1,2]){
   assert.equal(lit([sail],adj,ph,.28),true,`adjacent tile (${adj.x},${adj.z}) stays sunlit at phase ${ph}`);
  }
 }
});

test('aqueducts require support, reject uphill flow, and preview gravity flow paths',()=>{
 // Unsupported floating aqueduct rejected.
 assert.match(validation([],{x:5,y:1,z:5},'aqueduct',10,1),/solid ground|flat roof/);
 // Uphill into higher eastern cliff at (41, 1, 5) from (40, 0, 5) facing East (1) rejected!
 assert.match(validation([],{x:40,y:0,z:5},'aqueduct',10,1),/uphill/);
 // Downhill/level channel from pillar at (5,0,5) -> (6,0,5) -> lower bench (6,-1,9) works and previews downstream flow!
 const p1:Block={x:5,y:0,z:5,kind:'pillar'},p2:Block={x:6,y:0,z:5,kind:'pillar'};
 const aq1:Block={x:5,y:1,z:5,kind:'aqueduct',facing:1},aq2:Block={x:6,y:1,z:5,kind:'aqueduct',facing:1};
 const dst:Block={x:7,y:0,z:5,kind:'cistern',facing:2};
 assert.equal(validation([p1,p2,dst],aq1,'aqueduct',10,1),'');
 assert.equal(validation([p1,p2,dst,aq1],aq2,'aqueduct',10,1),'');
 const flow=previewAqueductFlow([p1,p2,dst,aq2],aq1,1);
 assert.equal(flow.length,3,'flow preview traces aq1 -> aq2 -> lower cistern');
 assert.equal(aqueductDownstream([p1,p2,dst,aq1,aq2],aq2)[0],dst);
});
