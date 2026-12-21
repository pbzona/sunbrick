const panKeys=['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowLeft','ArrowDown','ArrowRight'];
export const PAN_SPEED=14;
export const PAN_BOOST=1.65;
export const isPanKey=(code:string)=>panKeys.includes(code);

/** Translate the orbit target along its ground-plane forward/right axes. */
export function keyboardPan(held:ReadonlySet<string>,azimuth:number,zoom:number,seconds:number,boost=false){
 const down=(wasd:string,arrow:string)=>Number(held.has(wasd)||held.has(arrow));
 const right=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft');
 const forward=down('KeyW','ArrowUp')-down('KeyS','ArrowDown');
 const length=Math.hypot(right,forward);
 if(!length||seconds<=0)return null;
 const distance=PAN_SPEED*(boost?PAN_BOOST:1)*seconds/(Math.max(.05,zoom)*length);
 const sin=Math.sin(azimuth),cos=Math.cos(azimuth);
 return {x:(cos*right-sin*forward)*distance,z:(-sin*right-cos*forward)*distance};
}
