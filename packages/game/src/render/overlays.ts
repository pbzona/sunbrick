import * as T from 'three';
import { blockBounds, lit, PHASES, solarSensorFor, type Block, type Facing, type Pos } from '../sim';
import { pivot } from './materials';

export const guides={teal:0x58b9a6,mint:0x96dfbc,ochre:0xf0ba61,coral:0xe7795d,stone:0xffe4b9,ink:0x513831};
export const coolingTint=0x559eb5,coolingRim=0x9cd3de;
// Clones share geometry and materials; only the pulse transform changes.
export const workRing=new T.Group();workRing.visible=false;workRing.position.y=.078;
for(const [inner,outer,color] of [[.413,.49,0x166967],[.43,.476,0xffda79]]){
 const band=new T.Mesh(new T.RingGeometry(inner,outer,48),new T.MeshBasicMaterial({color,transparent:true,opacity:.94,depthWrite:false,toneMapped:false}));
 band.rotation.x=-Math.PI/2;band.renderOrder=inner>.42?5:4;workRing.add(band);
}
export const guideGeometry=(points:number[])=>new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points,3));
export function guideLines(group:T.Group,points:number[],color:number,opacity:number){
 if(!points.length)return;
 const line=new T.LineSegments(guideGeometry(points),new T.LineBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false}));
 line.renderOrder=3;group.add(line);
}
export const solarTints={
 sun:{fill:0xf7b535,rim:0xffdf86},shade:{fill:0x385674,rim:0x92bed1},
 comfort:{fill:0x178c83,rim:0x70ffe0},caution:{fill:0xe2612e,rim:0xffad55},
};
export function solarTint(bs:Block[],b:Block,phase:number){
 const exposed=lit(bs,b,phase,solarSensorFor(b.kind));
 if(b.kind==='nursery'||b.kind==='cistern')return exposed?'caution':'comfort';
 return exposed?'sun':'shade';
}
export function tileOverlay(group:T.Group,tiles:Pos[],color=0x398c84,rimColor=guides.mint,opacity=.24,rimOpacity=.58){
 if(!tiles.length)return;
 const faces:number[]=[],edges:number[]=[];
 for(const {x,y,z} of tiles){
  const h=y+.058,d=.459;
  const a=[x-d,h,z-d],b=[x-d,h,z+d],c=[x+d,h,z+d],e=[x+d,h,z-d];
  faces.push(...a,...b,...c,...a,...c,...e);
  edges.push(...a,...b,...b,...c,...c,...e,...e,...a);
 }
 const fill=new T.Mesh(guideGeometry(faces),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,toneMapped:false}));
 fill.renderOrder=1;group.add(fill);guideLines(group,edges,rimColor,rimOpacity);
}
// The whole rotated footprint gets one rim, not one box per occupied cell.
export function footprint(group:T.Group,block:Block,color:number,blocked=false){
 const {minX,maxX,minY,minZ,maxZ}=blockBounds(block),y=minY+.03;
 const left=minX-.515,right=maxX+.515,back=minZ-.515,front=maxZ+.515;
 guideLines(group,[left,y,back,right,y,back,right,y,back,right,y,front,right,y,front,left,y,front,left,y,front,left,y,back],color,.64);
 // Flat triangles give the corners a consistent width on terrain and rooftops.
 for(const outline of [true,false]){
  const points:number[]=[],w=outline?.056:.035,len=outline?.245:.225;
  for(const sx of [-1,1])for(const sz of [-1,1]){
   const x=sx<0?left:right,z=sz<0?back:front;
   const rect=(a:number,b:number,c:number,d:number)=>{
    const x0=x-a*sx,x1=x-c*sx,z0=z-b*sz,z1=z-d*sz;
    points.push(x0,y,z0,x1,y,z0,x1,y,z1,x0,y,z0,x1,y,z1,x0,y,z1);
   };
   rect(-w,-w,len,w);rect(-w,w,w,len);
  }
  const material=new T.MeshBasicMaterial({color:outline?guides.ink:color,side:T.DoubleSide,transparent:true,opacity:outline?.52:1,depthTest:!blocked,depthWrite:false,toneMapped:false});
  const ticks=new T.Mesh(guideGeometry(points),material);ticks.renderOrder=outline?4:5;group.add(ticks);
 }
}
// Local +Z is the exit direction. A dark keyline keeps the inlaid marker
// legible even on an existing path, under a ghost or at a blocked doorway.
export function chevron(group:T.Group,p:Pos,facing:Facing,color:number){
 for(const outline of [true,false]){
  const w=outline?.208:.172,t=outline?.14:.088;
  const shape=new T.Shape();
  shape.moveTo(-w,-.04-t/2);shape.lineTo(0,.09-t/2);shape.lineTo(w,-.04-t/2);
  shape.lineTo(w,-.04+t/2);shape.lineTo(0,.09+t/2);shape.lineTo(-w,-.04+t/2);shape.closePath();
  const mark=new T.Mesh(new T.ShapeGeometry(shape),new T.MeshBasicMaterial({color:outline?guides.ink:color,transparent:true,opacity:outline?.82:1,depthTest:false,depthWrite:false,toneMapped:false}));
  mark.rotation.x=-Math.PI/2;mark.rotateZ(-facing*Math.PI/2);
  mark.position.set(p.x,p.y+.04,p.z);mark.renderOrder=outline?6:7;group.add(mark);
 }
}
// Local +Z points toward the sun. Start at the edge of the rotated footprint
// so even the largest ghost leaves the incoming ray and shadow easy to see.
export function sunRay(group:T.Group,bounds:ReturnType<typeof blockBounds>,sun:NonNullable<typeof PHASES[number]['sun']>){
 const {minX,maxX,minY,minZ,maxZ}=bounds;
 const ray=pivot(group,(minX+maxX)/2,minY+.065,(minZ+maxZ)/2);
 ray.rotation.y=Math.atan2(sun[0],sun[2]);
 const edge=.5*Math.min((maxX-minX+1)/Math.abs(sun[0]),(maxZ-minZ+1)/Math.abs(sun[2]))*Math.hypot(sun[0],sun[2]);
 const mark=(points:number[],color:number,opacity:number,order:number)=>{
  const mesh=new T.Mesh(guideGeometry(points),new T.MeshBasicMaterial({color,transparent:true,opacity,side:T.DoubleSide,depthTest:false,depthWrite:false,toneMapped:false}));
  mesh.renderOrder=order;ray.add(mesh);
 };
 const tail=-edge-.08;
 mark([-.12,0,tail,.12,0,tail,.035,0,tail-.86,-.12,0,tail,.035,0,tail-.86,-.035,0,tail-.86],0x344e62,.86,6);
 for(const outline of [true,false]){
  const tip=edge+(outline?-.09:-.025),w=outline?.41:.34,t=outline?.26:.17,r=outline?.105:.065;
  const points:number[]=[];
  for(const x of [-w,w])points.push(0,0,tip,x,0,tip+.36,x,0,tip+.36+t,0,0,tip,x,0,tip+.36+t,0,0,tip+t);
  points.push(-r,0,tip+t,r,0,tip+t,r,0,edge+.86,-r,0,tip+t,r,0,edge+.86,-r,0,edge+.86);
  mark(points,outline?guides.ink:0xffc448,outline?.85:1,outline?6:7);
 }
}
export function freeOverlay(group:T.Group){
 group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){o.geometry.dispose();if(!Array.isArray(o.material))o.material.dispose();}});
 group.clear();
}
