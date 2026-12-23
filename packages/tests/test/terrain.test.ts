import { test } from 'node:test';
import assert from 'node:assert/strict';
import { H, W } from '@sunbrick/game/sim';
import { canyonStream, channel, groundHeight, terraceMesh } from '@sunbrick/game/terrain';

import { isRiverTile, isStreamBank, landCells, MAPS, setActiveMap, START_H, START_W, WATER_LEVEL } from '@sunbrick/game/land';
import { addSite, deserializeWorld, newEstablishedWorld as newWorld, newWorld as newBlankWorld, paintTrail, reach, serializeWorld, tick, trailsOf } from '@sunbrick/game/economy';
import { MAX, MAX_TERRAIN, MIN, SURFACE, elevation, ground, key, lit, maxBuildLevel, paths, validation, isVisibleAtCutaway, visibleBlocksAtCutaway, cutawayPickable, type Block } from '@sunbrick/game/sim';
import { trailCheck } from '@sunbrick/game/trails';

test('terrace caps and wall edges use exact tile corners at their measured terrain level',()=>{
 const mesh=terraceMesh();
 const pos=mesh.geometry.getAttribute('position');
 const vertices=new Set(Array.from({length:pos.count},(_,i)=>`${pos.getX(i)},${pos.getY(i)},${pos.getZ(i)}`));
 for(const {x,y,z} of landCells){
  if(x<START_W&&z<START_H)assert.equal(y,0,'legacy settlement coordinates are undisturbed');
  for(const dx of [-.5,.5])for(const dz of [-.5,.5])assert.ok(vertices.has(`${x+dx},${Math.fround(y-.012)},${z+dz}`));
 }
 const normals=mesh.geometry.getAttribute('normal');
 assert.ok(Array.from({length:normals.count},(_,i)=>normals.getY(i)).some(y=>y===0),'cliffs have actual vertical faces');
 mesh.geometry.dispose();mesh.material.dispose();
});

test('paths and foundations follow the land, not the old plane',()=>{
 for(const {x,y,z} of landCells){
  assert.ok(ground([],{x,y,z}));
  if(isRiverTile(x,z)){
   assert.match(trailCheck([],{x,y,z}),/underwater/i,'paths cannot be laid underwater on the riverbed');
   assert.match(validation([],{x,y,z},'room',9),/underwater/i,'rooms cannot be built underwater on the riverbed');
   assert.equal(validation([],{x,y,z},'pillar',9),'','stone pillars can anchor in the riverbed');
  }else{
   assert.equal(trailCheck([],{x,y,z}),'');
  }
  assert.ok(!ground([],{x,y:y+1,z}));
  assert.notEqual(validation([],{x,y:y-1,z},'room',9),'');
 }
 assert.equal(elevation(5,9),-1);
 assert.equal(elevation(49,5),2);
});

test('a sandstone face blocks low sun on the bench below',()=>{
 assert.equal(lit([],{x:5,y:-1,z:9},2,.28),true);
 assert.equal(lit([],{x:40,y:0,z:5},0,.07),false);
 assert.equal(lit([],{x:41,y:1,z:5},2,.28),true);
});

test('a stair can be built from above, then mudbricks can reach a building below',()=>{
 const w=newWorld(),stair={x:5,y:-1,z:9},room={x:4,y:-1,z:9};
 const depot=w.blocks.find(b=>b.kind==='depot')!;
 w.facilities[key(depot)].stock.clay=24;
 assert.ok(!paths(w.blocks).has(key(stair)));
 assert.equal(addSite(w,stair,'stairs',0),'');
 assert.equal(addSite(w,room,'room',2),'');
 assert.equal(reach(w,w.blocks.find(b=>key(b)===key(stair))!),true);
 assert.equal(reach(w,w.blocks.find(b=>key(b)===key(room))!),true,'builders can also reach 1 level down from the upper ledge without stairs first');
 for(let i=0;i<1350;i++)tick(w,.125);
 const completed=(p:typeof stair)=>w.blocks.some(b=>key(b)===key(p)&&!b.site);
 assert.ok(completed(stair));assert.ok(completed(room));
});

test('one flight connects neighbors a level above without allowing a gecko through the next cliff',()=>{
 const flight:Block={x:40,y:0,z:5,kind:'stairs',facing:1};
 assert.ok(!paths([]).has('41,1,5'));
 assert.ok(paths([flight]).has('41,1,5'));
 assert.ok(!paths([flight]).has('48,2,5'));
 assert.ok(paths([flight,{x:47,y:1,z:5,kind:'stairs',facing:1}]).has('48,2,5'));
});

test('the stream lies above its bed and below both banks',()=>{
 const stream=canyonStream();
 const y=stream.geometry.getAttribute('position').getY(0);
 for(let x=-24;x<=35;x++){
  const z=channel(x);
  assert.ok(groundHeight(x,z)<y);
  assert.ok(groundHeight(x,z-6)>y);
  assert.ok(groundHeight(x,z+6)>y);
 }
 stream.geometry.dispose();stream.material.dispose();
});

test('cutaway filters higher floors and negative levels without changing simulation or sunlight',()=>{
 const w=newWorld();
 // Add an upper-floor room on top of the starter deck at (3, 0, 2) to create a hidden street underneath.
 const upperRoom:Block={x:3,y:1,z:2,kind:'room',facing:2};
 w.blocks=[...w.blocks,upperRoom];
 const sunBefore=lit(w.blocks,{x:3,y:0,z:2},1,.07);
 // Cutting away to Level 0 hides Level 1 geometry and leaves the street under the deck pickable & editable.
 assert.equal(isVisibleAtCutaway(1,0),false);
 assert.equal(isVisibleAtCutaway(0,0),true);
 assert.equal(visibleBlocksAtCutaway(w.blocks,0).some(b=>b.y>0),false);
 assert.equal(cutawayPickable({x:3,y:0,z:2},0),true);
 assert.equal(paintTrail(w,[{x:3,y:0,z:2}]).count,1,'can lay path under roof/deck at cutaway level 0');
 assert.ok(trailsOf(w)[key({x:3,y:0,z:2})]);
 // Cutting away to negative levels (-1, -2) hides level 0+ blocks and allows valid lower-bench tiles while rejecting solid rock.
 assert.equal(visibleBlocksAtCutaway(w.blocks,-2).every(b=>b.y<=-2),true);
 assert.equal(cutawayPickable({x:3,y:-2,z:11},-2),true,'lower south bench is pickable at level -2');
 assert.equal(cutawayPickable({x:5,y:-2,z:5},-2),false,'solid underground rock at y=0 is not pickable at level -2');
 // Restoring full view (SURFACE) restores all blocks and sunlight/simulation stay completely unchanged.
 assert.equal(visibleBlocksAtCutaway(w.blocks,SURFACE).length,w.blocks.length);
 assert.equal(lit(w.blocks,{x:3,y:0,z:2},1,.07),sunBefore,'cutaway never alters real sunlight calculations');
});

test('expanded canyon deepens to -3, rises to +3, replaces fixed +4 ceiling with map-aware bounds, and connects extremes by continuous stairs',()=>{
 assert.equal(W,64,'large Timberborn-scale playable canyon width');
 assert.equal(H,64,'large Timberborn-scale playable canyon depth');
 assert.equal(MIN,-3,'playable canyon riverbed reaches -3');
 assert.equal(MAX_TERRAIN,3,'taller eastern cliff reaches +3');
 assert.ok(MAX>4,'map-aware ceiling exceeds old fixed +4 cap');
 assert.equal(elevation(10,13),-3);
 assert.equal(isRiverTile(10,13),true);
 assert.equal(isStreamBank(3,-2,12),true,'starter intake bank directly borders playable river tile (3,13)');
 assert.ok(WATER_LEVEL>-3&&WATER_LEVEL<-2,'water surface fills the -3 channel right below the -2 riverbank');
 assert.equal(elevation(55,5),3);
 // Taller +3 cliff allows stacking above old +4 limit up to map-aware maxBuildLevel(55,5)=8.
 const tower:Block[]=[];
 for(let y=3;y<=7;y++)tower.push({x:55,y,z:5,kind:'room'});
 assert.equal(validation(tower,{x:55,y:8,z:5},'room',10),'','can build up to map-aware ceiling level 8 on +3 cliff');
 tower.push({x:55,y:8,z:5,kind:'room'});
 assert.match(validation(tower,{x:55,y:9,z:5},'room',10),/build limit/);
 // Lower -3 riverbed enforces its own local map-aware ceiling (maxBuildLevel(10,13)=2).
 assert.equal(maxBuildLevel(10,13),2);
 // Taller +3 cliff casts morning shadow onto lower +2 terrace at (53, 2, 5).
 assert.equal(lit([],{x:53,y:2,z:5},0,.25),false,'+3 eastern cliff casts morning shadow onto +2 ledge');
 // Cutaway works across both extreme levels (-3 and +8).
 assert.equal(cutawayPickable({x:10,y:-3,z:13},-3),true,'deepest -3 riverbed is pickable in cutaway');
 assert.equal(cutawayPickable({x:55,y:8,z:5},8),true,'highest +8 build layer is pickable in cutaway');
 // Continuous stair route from riverbank (6,-2,12) through -1 -> 0 -> +1 -> +2 -> tallest +3 cliff (54,3,5)!
 const cleanRoute:Block[]=[
  {x:6,y:-1,z:9,kind:'stairs',facing:0},   // 0 -> -1: (6,0,8) <-> (6,-1,10)
  {x:6,y:-2,z:11,kind:'stairs',facing:0},  // -1 -> -2: (6,-1,10) <-> (6,-2,12)
  {x:40,y:0,z:5,kind:'stairs',facing:1},   // 0 -> +1: (39,0,5) <-> (41,1,5)
  {x:47,y:1,z:5,kind:'stairs',facing:1},   // +1 -> +2: (46,1,5) <-> (48,2,5)
  {x:53,y:2,z:5,kind:'stairs',facing:1},   // +2 -> +3: (52,2,5) <-> (54,3,5)
 ];
 const reached=paths(cleanRoute);
 assert.ok(reached.has(key({x:6,y:-2,z:12})),'continuous stair route reaches lower -2 riverbank');
 assert.ok(reached.has(key({x:54,y:3,z:5})),'continuous stair route reaches tallest +3 eastern cliff');
});

test('all starting maps have valid terrain, riverbanks, reachable Colony Centers, and persist mapId across reload',()=>{
 assert.ok(MAPS.length>=4,'at least 4 starting desert maps are available');
 for(const m of MAPS){
  const w=newBlankWorld(m.id);
  assert.equal(w.mapId,m.id);
  const hub=w.blocks.find(b=>b.fixed&&b.kind==='depot')!;
  assert.ok(hub,`${m.id} has a fixed Colony Center`);
  assert.equal(reach(w,hub),true,`${m.id} Colony Center is reachable at start`);
  assert.ok(w.blocks.filter(b=>b.kind==='pit').length>=2,`${m.id} provides natural clay banks`);
  assert.ok(w.blocks.filter(b=>b.kind==='brush').length>=2,`${m.id} provides natural desert plants`);
  const banks=landCells.filter(c=>isStreamBank(c.x,c.y,c.z));
  assert.ok(banks.length>=8,`${m.id} has buildable riverbanks bordering live water`);
  const reloaded=deserializeWorld(serializeWorld(w));
  assert.ok(reloaded);
  assert.equal(reloaded.mapId,m.id,`${m.id} persists mapId across save/reload`);
 }
 setActiveMap('canyon-terraces');
});
