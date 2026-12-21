import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accessible,lit,paths,report,start,validation,type Block} from '../src/sim';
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
 const route=paths([...initial,west,stairs]);
 assert.equal(accessible(west,route),true);
 assert.equal(accessible({x:1,y:1,z:3},route),false);
});
