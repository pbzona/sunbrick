import * as T from 'three';
import { isRiverFertile } from '../sim/grid';
import { elevation, inBounds, isRiverTile, landCells, MIN, getMapId, MAPS, W, H, WATER_LEVEL } from '../sim/land';

const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const ease=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
// Sample each map once. The midpoint follows both narrow reaches and the lagoon.
const channels=new Map(MAPS.map(map=>[map.id,Array.from({length:W},(_,x)=>{
 let sum=0,count=0;
 for(let z=0;z<H;z++)if(map.river(x,z)){sum+=z;count++;}
 return {center:sum/count,radius:count/2};
})]));
const mouthRadius=(x:number)=>channels.get(getMapId())![x<0?0:W-1].radius;
export const channel=(x:number)=>{
 const centers=channels.get(getMapId())!;
 const u=Math.max(0,Math.min(W-1,x));
 const center=mix(centers[Math.floor(u)].center,centers[Math.ceil(u)].center,u%1);
 const outside=Math.max(-.5-x,x-(W-.5));
 return center+ease(0,7,outside)*(2.6*Math.sin((x-3)*.125)+.65*Math.sin(x*.31));
};
const ripple=(x:number,z:number)=>Math.sin(x*1.36+z*.77)*Math.cos(z*.97-x*.29)*.19+Math.sin(x*.48-z*.72)*.34+Math.cos(x*.21+z*.7)*.29;

/** Keep both outer banks aligned with the last wet half-tile of each map. */
function scenicGround(x:number,z:number){
 const d=z-channel(x), eroded=ripple(x,z),radius=mouthRadius(x);
 const bank=WATER_LEVEL+.22;
 if(Math.abs(d)<=radius)return mix(MIN,bank,ease(radius-.5,radius,Math.abs(d)));
 if(d>0){
  const farBank=4+.7*Math.sin(x*.28)+.36*Math.cos(x*1.22);
  const ridge=1.1+2.1*Math.sin(x*.126+z*.09)+1.35*Math.cos(x*.23-z*.13)+eroded*1.65;
  return mix(bank,Math.max(bank+.4,ridge),ease(radius,farBank+6,d));
 }
 const rimReach=-3.3+.9*Math.sin(x*.29)+.56*Math.sin(x*.72);
 const rise=ease(0,3,rimReach-z);
 const knolls=.84*Math.exp(-((x-1)**2/13+(z+4.8)**2/6))+.68*Math.exp(-((x-10.8)**2/5+(z+5.1)**2/13));
 const back=rise*(1.9+1.1*Math.cos(x*.29)+.5*Math.sin(x*.93))+knolls*2.7*ease(.5,2,-z);
 const flank=ease(1.8,8,Math.max(-x,x-W+1))*(.6+Math.sin(x*.44+z*.23)*1.15);
 return mix(bank,Math.max(bank,back+flank+eroded),ease(radius,5.5,-d));
}

const BED=MIN-1.4;
const topHeight=(y:number)=>y-.012;
/** Sample the stepped terrace on the map and blend its outer slopes into the canyon. */
export function groundHeight(x:number,z:number){
 const margin=Math.max(-.5-x,x-(W-.5),-.5-z,z-(H-.5));
 if(margin>=2.4){
  // Broad, flat-topped outcrops still read at overview scale. Keep the
  // foreground low and the outer river corridor open at shallow orbits.
  const mass=Math.sin(x*.13+z*.07)+Math.cos(z*.18-x*.06)+.3*ripple(x,z);
  const mesa=3*ease(.12,.68,mass)+2*ease(.95,1.45,mass);
  return scenicGround(x,z)+mesa*ease(8,21,margin)*ease(4,11,Math.abs(z-channel(x)));
 }
 const col=Math.max(0,Math.min(W-1,x)),row=Math.max(0,Math.min(H-1,z));
 const y=landCells[Math.round(row)*W+Math.round(col)].y;
 // At shared corners meet the lower of the two caps, never protrude through it.
 if(margin===0)return topHeight(Math.min(y,landCells[Math.ceil(row-.5)*W+Math.ceil(col-.5)].y));
 if(margin<0)return topHeight(y);
 const radius=mouthRadius(x);
 const blend=Math.max(ease(0,2.4,margin),1-ease(radius,radius+1,Math.abs(z-channel(x))));
 return mix(y-.10,scenicGround(x,z),blend);
}
// Freshly cut coping, exposed terraces, and the deeper weathered strata.
export const sandstone={pale:0xd8ba96,sand:0xc49e77,ochre:0xa8805a};
const surfaceColor=[sandstone.ochre,0xb18c69,0xb99671,sandstone.sand,0xc09570,0xb98864,0xb47e5c].map(n=>new T.Color(n));
const riverStone=new T.Color(0x827969),loam=new T.Color(0x828046);
/** Each stepped edge has one owner. Wall and cap use the same half-tile corners. */
export function terraceMesh(){
 const pts:number[]=[],rgb:number[]=[];
 const cap=new T.Color(),tone=new T.Color(),wall=new T.Color(0x975f49);
 type Vertex=[number,number,number];
 const quad=(a:Vertex,b:Vertex,c:Vertex,d:Vertex,color:T.Color)=>{
  pts.push(...a,...b,...c,...a,...c,...d);
  for(let i=0;i<6;i++)rgb.push(color.r,color.g,color.b);
 };
 for(const {x,y,z} of landCells){
  const x0=x-.5,x1=x+.5,z0=z-.5,z1=z+.5,h=topHeight(y);
  cap.copy(isRiverTile(x,z)?riverStone:surfaceColor[y-MIN]).multiplyScalar(1+.035*Math.sin(x*3.18+z*8.03)*Math.cos(x*.61+z*2.7));
  if(isRiverFertile({x,y,z}))cap.lerp(loam,.48+.09*Math.sin(x*1.2+z*.7));
  quad([x0,h,z0],[x0,h,z1],[x1,h,z1],[x1,h,z0],cap);
  const edges=[[-1,0,x0,z1,x0,z0],[1,0,x1,z0,x1,z1],[0,-1,x0,z0,x1,z0],[0,1,x1,z1,x0,z1]];
  for(const [dx,dz,ax,az,bx,bz] of edges){
   const outside=!inBounds(x+dx,z+dz);
   const lower=outside?BED-.05:topHeight(elevation(x+dx,z+dz));
   if(lower>=h)continue;
   // Split tall faces into strata without changing the shared edge positions.
   const layers=outside?Math.ceil((h-lower)*2):Math.round((h-lower)*2);
   for(let i=0;i<layers;i++){
    const hi=mix(h,lower,i/layers),lo=mix(h,lower,(i+1)/layers);
    tone.copy(wall).lerp(cap,i===0?.42:.15).multiplyScalar((i%2?.89:1.02)+.05*Math.cos(x*7.3+z*2.9));
    quad([ax,hi,az],[bx,hi,bz],[bx,lo,bz],[ax,lo,az],tone);
   }
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(pts,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));g.computeVertexNormals();
 const mesh=new T.Mesh(g,earthMaterial());mesh.castShadow=true;mesh.receiveShadow=true;
 return mesh;
}

/** Only the tops of these small stones protrude through the terrace caps. */
export function pebbleMesh(random:()=>number){
 const p:number[]=[],rgb:number[]=[],indices:number[]=[];
 const riverColors=[0x686455,0x9a8772,0xb5a18c].map(c=>new T.Color(c));
 const dryColors=[0xb68a63,0xd8af86,0xd8af86].map(c=>new T.Color(c));
 for(const {x,y,z} of landCells){
  const river=isRiverTile(x,z),colors=river?riverColors:dryColors;
  for(let k=0;k<(river?9:3);k++){
   const px=x+(random()-.5)*.83,pz=z+(random()-.5)*.83;
   const w=.025+random()*.052,d=.018+random()*.026,base=topHeight(y)+.001;
   const i=p.length/3;
   p.push(px-w,base,pz, px,base,pz+d, px+w,base,pz, px,base,pz-d, px+w*.18,base+(river?.038:.012),pz);
   indices.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
   for(let j=0;j<5;j++)colors[k%3].toArray(rgb,rgb.length);
  }
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute(p,3));
 g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 g.setIndex(indices);g.computeVertexNormals();
 const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}));
 mesh.receiveShadow=true;
 return mesh;
}

const sand=new T.Color(sandstone.sand), rust=new T.Color(0xa96348), pale=new T.Color(sandstone.pale);
const wash=new T.Color(0x9f886f), dark=new T.Color(0x794b3a);

// Keep half-tile detail near the settlement, then spread the distant rows
// out to cover low orbits and wide screens without adding more triangles.
const apron=42;
function stretch(v:number,size:number){
 const beyond=Math.max(0,-.5-v,v-(size-.5))-22;
 // The outermost rows must reach the near foreground even on tall screens
 // at minimum elevation. Keep the denser first part of the slope unchanged.
 return beyond<=0?v:v+Math.sign(v)*(beyond**2*.16+Math.max(0,beyond-7)**3*.29);
}
export function canyonSurface(){
 const width=W+2*apron,depth=H+2*apron;
 const geometry=new T.PlaneGeometry(width,depth,width*2,depth*2);
 geometry.rotateX(-Math.PI/2);
 geometry.translate((W-1)/2,0,(H-1)/2);
 // The terrace caps (also present in cutaway) already cover the entire map.
 // Omit the hidden quads so we don't shade the canyon under the city first.
 const indices=geometry.index!.array,rowSize=width*2*6,sideSize=apron*2*6;
 let written=0;
 for(let row=0;row<depth*2;row++){
  const start=row*rowSize,end=start+rowSize;
  if(row>=apron*2&&row<(apron+H)*2){
   indices.copyWithin(written,start,start+sideSize);written+=sideSize;
   indices.copyWithin(written,end-sideSize,end);written+=sideSize;
  }else{
   indices.copyWithin(written,start,end);written+=rowSize;
  }
 }
 geometry.setIndex(new T.BufferAttribute(indices.subarray(0,written),1));
 const pos=geometry.attributes.position;
 const colors=new Float32Array(pos.count*3), color=new T.Color();
 for(let i=0;i<pos.count;i++){
  const x=stretch(pos.getX(i),W),row=stretch(pos.getZ(i),H);
  // Leave all four terrace edges straight. Only the outlying columns bend,
  // with vertices at the exact same half-tile intervals as the stream.
  const z=row+(x<-.5||x>W-.5?channel(x)-channel(x<0?0:W-1):0);
  if(x>-.5&&x<W-.5&&z>-.5&&z<H-.5)continue;
  const y=groundHeight(x,z);
  pos.setXYZ(i,x,y,z);
  const d=Math.abs(z-channel(x)), stratum=y+.16*Math.sin(x*.65)+.11*z;
  const slope=Math.hypot(groundHeight(x+.2,z)-groundHeight(x-.2,z),groundHeight(x,z+.2)-groundHeight(x,z-.2))/.4;
  const layers=.5+.5*Math.sin(stratum*7.5+.28*Math.sin(x*1.7));
  const vein=.5+.5*Math.sin(stratum*3.3);
  color.copy(sand).lerp(pale,clamp(.23+ripple(x,z)*.34));
  color.lerp(rust,ease(.31,1.65,slope)*(.58+.32*layers));
  color.lerp(dark,ease(.74,1.55,slope)*(.14+.39*vein));
  color.lerp(wash,1-ease(1.36,3.3,d));
  color.multiplyScalar(.97+.06*Math.sin(x*4.9+z*3.4)*Math.cos(z*6.3-x*3.1));
  color.toArray(colors,i*3);
 }
 geometry.setAttribute('color',new T.BufferAttribute(colors,3));
 geometry.computeVertexNormals();
 const mesh=new T.Mesh(geometry,earthMaterial());
 mesh.receiveShadow=true;
 return mesh;
}

function earthMaterial(){
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.94});
 // Detail below mesh resolution: horizontal sediment seams on the canyon faces,
 // with subtler mottling on the work surface. Coordinates stay fixed as the camera moves.
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
    varying vec3 vEarth;
    varying float vBank;`).replace('#include <begin_vertex>',`#include <begin_vertex>
    vEarth=position; vBank=1.0-normal.y;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
    varying vec3 vEarth;
    varying float vBank;
    float mineral(vec2 p){
      vec2 i=floor(p),f=fract(p); f=f*f*(3.0-2.0*f);
      vec4 h=fract(sin(vec4(dot(i,vec2(71.3,51.7)))+vec4(0.0,71.3,51.7,123.0))*14386.76);
      return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
    }`).replace('#include <color_fragment>',`#include <color_fragment>
    vec2 plane=vEarth.xz;
    float speckle=mineral(plane*19.0), grain=mineral(plane*4.6+vEarth.y*3.2);
    float y=vEarth.y+vEarth.z*0.085+sin(vEarth.x*0.52)*0.10+(mineral(plane*0.59)-0.5)*0.11;
    float ledge=smoothstep(0.79,0.96,sin(y*12.4)+0.15*sin(y*3.9));
    float band=sin(y*5.4)*0.08-ledge*0.17;
    float face=smoothstep(0.08,0.58,vBank);
    diffuseColor.rgb*=1.0+face*band+(speckle-0.5)*0.10+(grain-0.5)*0.105;`);
 };
 return material;
}

/** One water mesh, with no transparent overdraw at the river mouths. */
export function canyonStream(){
 const p:number[]=[], rgb:number[]=[], uv:number[]=[], indices:number[]=[];
 const deep=new T.Color(0x3a7981), shallow=new T.Color(0x82b2a1), c=new T.Color();
 const vertex=(x:number,z:number,shore:number)=>{
  const f=z-channel(x);
  uv.push(x,f);p.push(x,WATER_LEVEL,z);
  c.copy(deep).lerp(shallow,shore**2*.82+.04*(1+Math.sin(x*4.3+f))).toArray(rgb,rgb.length);
 };
 const quad=(a:number,stride:number)=>indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
 for(const edge of [-.5-apron,W-.5]){
  const start=p.length/3,radius=mouthRadius(edge),segments=radius*4;
  for(let i=0;i<=apron*2;i++){
   const x=stretch(edge+i*.5,W);
   for(let j=0;j<=segments;j++){
    const offset=j*.5-radius;
    vertex(x,channel(x)+offset,j===0||j===segments?1:0);
    if(i<apron*2&&j<segments)quad(start+i*(segments+1)+j,segments+1);
   }
  }
 }
 // Continue the edge cells for shoreline tinting, so neither mouth gets a seam.
 const wet=(x:number,z:number)=>isRiverTile(Math.max(0,Math.min(W-1,x)),z);
 for(const {x,z} of landCells){
  if(!isRiverTile(x,z))continue;
  const start=p.length/3;
  for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
   const dx=i-1,dz=j-1;
   const bank=!wet(x+dx,z)||!wet(x,z+dz)||!wet(x+dx,z+dz);
   vertex(x+dx*.5,z+dz*.5,bank?1:0);
   if(i<2&&j<2)quad(start+i*3+j,3);
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geo.setIndex(indices);geo.computeVertexNormals();
 // Use along-channel coordinates so the glints follow bends without moving the banks.
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.38,metalness:.04,transparent:true,opacity:.83,depthWrite:false});
 const current=new T.Uniform(0);
 material.onBeforeCompile=shader=>{
  shader.uniforms.current=current;
  shader.vertexShader=shader.vertexShader.replace('#include <common>',`#include <common>
   varying vec2 vFlow;`).replace('#include <begin_vertex>',`#include <begin_vertex>
   vFlow=uv;`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 vFlow;
   uniform float current;`).replace('#include <color_fragment>',`#include <color_fragment>
   float x=vFlow.x-current*0.52;
   float z=vFlow.y+0.04*sin(x*2.6+current);
   float streak=sin(z*29.0+x)+cos(x*4.2-z*7.0)+0.45*sin(x*9.0+z*8.0);
   diffuseColor.rgb+=vec3(0.23,0.34,0.29)*smoothstep(1.85,2.42,streak);`);
 };
 return Object.assign(new T.Mesh(geo,material),{current});
}
