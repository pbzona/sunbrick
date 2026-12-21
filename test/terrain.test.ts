import { test } from 'node:test';
import assert from 'node:assert/strict';
import { H, W } from '../src/sim';
import { canyonStream, channel, groundHeight } from '../src/terrain';

test('the graded terrace stays level all the way to each build tile edge',()=>{
 for(let x=-.5;x<=W-.5;x+=.25)for(let z=-.5;z<=H-.5;z+=.25)assert.equal(groundHeight(x,z),-.012);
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
