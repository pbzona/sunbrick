import { test } from 'node:test';
import assert from 'node:assert/strict';
import { H, W } from '../src/sim';
import { canyonStream, channel, groundHeight, terraceMesh } from '../src/terrain';

import { landCells, START_H, START_W } from '../src/land';
import { addSite, newWorld, reach, tick } from '../src/economy';
import { elevation, ground, key, lit, paths, validation, type Block } from '../src/sim';
import { trailCheck } from '../src/trails';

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
  assert.equal(trailCheck([],{x,y,z}),'');
  assert.ok(!ground([],{x,y:y+1,z}));
  assert.notEqual(validation([],{x,y:y-1,z},'room',9),'');
 }
 assert.equal(elevation(5,9),-1);
 assert.equal(elevation(17,5),2);
});

test('a sandstone face blocks low sun on the bench below',()=>{
 assert.equal(lit([],{x:5,y:-1,z:9},2,.28),true);
 assert.equal(lit([],{x:11,y:0,z:5},0,.07),false);
 assert.equal(lit([],{x:12,y:1,z:5},2,.28),true);
});

test('a stair can be built from above, then bricks can reach a building below',()=>{
 const w=newWorld(),stair={x:5,y:-1,z:9},room={x:4,y:-1,z:9};
 assert.ok(!paths(w.blocks).has(key(stair)));
 assert.equal(addSite(w,stair,'stairs',0),'');
 assert.equal(addSite(w,room,'room',2),'');
 assert.equal(reach(w,w.blocks.find(b=>key(b)===key(stair))!),true);
 assert.equal(reach(w,w.blocks.find(b=>key(b)===key(room))!),false);
 for(let i=0;i<1350;i++)tick(w,.125);
 const completed=(p:typeof stair)=>w.blocks.some(b=>key(b)===key(p)&&!b.site);
 assert.ok(completed(stair));assert.ok(completed(room));
});

test('one flight connects neighbors a level above without allowing a gecko through the next cliff',()=>{
 const flight:Block={x:11,y:0,z:5,kind:'stairs',facing:1};
 assert.ok(!paths([]).has('12,1,5'));
 assert.ok(paths([flight]).has('12,1,5'));
 assert.ok(!paths([flight]).has('16,2,5'));
 assert.ok(paths([flight,{x:15,y:1,z:5,kind:'stairs',facing:1}]).has('16,2,5'));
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
