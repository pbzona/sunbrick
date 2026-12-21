import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessible,lit,paths,report,start,validation,links,landings,sampleWalk,turn,type Block,type Facing} from '../src/sim';
const west:Block={x:2,y:1,z:3,kind:'room'};
const stairs:Block={x:2,y:0,z:4,kind:'stairs'};
const initial=start();
test('starter site has a working kiln and an overheated nursery',()=>{
 assert.deepEqual(report(initial),{kiln:[false,true,true,false],cool:false,upper:false,pass:false});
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
 assert.match(validation(initial,{x:4,y:0,z:6},'room',6),/gate/);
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
