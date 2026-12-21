import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isPanKey,keyboardPan} from '../src/camera';
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} ≈ ${b}`);
const move=(keys:string[],az=0,zoom=1)=>keyboardPan(new Set(keys),az,zoom,1)!;

test('camera-relative panning follows orbit direction',()=>{
 const north=move(['KeyW']);close(north.x,0);close(north.z,-5.6);
 const afterOrbit=move(['KeyW'],Math.PI/2);close(afterOrbit.x,-5.6);close(afterOrbit.z,0);
 const right=move(['KeyD'],Math.PI/2);close(right.x,0);close(right.z,-5.6);
});

test('diagonals are normalized, opposite keys cancel, and arrows are aliases',()=>{
 const diagonal=move(['KeyW','KeyD']);close(Math.hypot(diagonal.x,diagonal.z),5.6);
 assert.equal(move(['KeyW','ArrowDown']),null);
 assert.deepEqual(move(['KeyW','ArrowUp']),move(['KeyW']));
 assert.ok(isPanKey('ArrowRight'));assert.equal(isPanKey('KeyR'),false);
});

test('camera movement scales with frame time and zoom',()=>{
 const start=move(['KeyD']);close(move(['KeyD'],0,2).x,start.x/2);
 close(keyboardPan(new Set(['KeyD']),0,1,.05)!.x,start.x*.05);
});
