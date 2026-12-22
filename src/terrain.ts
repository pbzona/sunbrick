import * as T from 'three';
import { isRiverFertile } from './sim';
import { elevation, inBounds, isRiverTile, landCells, MIN, START_W as W, W as MAP_W, H as MAP_H, WATER_LEVEL } from './land';

const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const ease=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
const riverZ=MAP_H-1;
export const channel=(x:number)=>{
 const outside=Math.max(-.5-x,x-(MAP_W-.5));
 return riverZ+ease(0,7,outside)*(2.6*Math.sin((x-3)*.125)+.65*Math.sin(x*.31));
};
const ripple=(x:number,z:number)=>Math.sin(x*1.36+z*.77)*Math.cos(z*.97-x*.29)*.19+Math.sin(x*.48-z*.72)*.34+Math.cos(x*.21+z*.7)*.29;

/** A graded, buildable terrace cut into the north wall of a continuous canyon. */
function scenicGround(x:number,z:number){
 const d=z-channel(x), eroded=ripple(x,z);
 const bank=WATER_LEVEL+.22;
 if(Math.abs(d)<=.5)return mix(MIN,bank,ease(.42,.5,Math.abs(d)));
 if(d>0){
  const farBank=4+.7*Math.sin(x*.28)+.36*Math.cos(x*1.22);
  const ridge=1.1+2.1*Math.sin(x*.126+z*.09)+1.35*Math.cos(x*.23-z*.13)+eroded*1.65;
  return mix(bank,Math.max(bank+.4,ridge),ease(.5,farBank+6,d));
 }
 const rimReach=-3.3+.9*Math.sin(x*.29)+.56*Math.sin(x*.72);
 const rise=ease(0,3,rimReach-z);
 const knolls=.84*Math.exp(-((x-1)**2/13+(z+4.8)**2/6))+.68*Math.exp(-((x-10.8)**2/5+(z+5.1)**2/13));
 const back=rise*(1.9+1.1*Math.cos(x*.29)+.5*Math.sin(x*.93))+knolls*2.7*ease(.5,2,-z);
 const flank=ease(1.8,8,Math.max(-x,x-W+1))*(.6+Math.sin(x*.44+z*.23)*1.15);
 return mix(bank,Math.max(bank,back+flank+eroded),ease(.5,5.5,-d));
}

const BED=MIN-1.4;
const topHeight=(y:number)=>y-.012;
/** Sample the stepped terrace on the map and blend its outer slopes into the canyon. */
export function groundHeight(x:number,z:number){
 const margin=Math.max(-.5-x,x-(MAP_W-.5),-.5-z,z-(MAP_H-.5));
 const scenic=scenicGround(x,z);
 if(z>=MAP_H-.5||margin>=2.4)return scenic;
 const y=elevation(Math.max(0,Math.min(MAP_W-1,Math.round(x))),Math.max(0,Math.round(z)));
 if(margin<=0)return topHeight(y);
 const blend=Math.max(ease(0,2.4,margin),1-ease(.5,2,Math.abs(z-channel(x))));
 return mix(y-.10,scenic,blend);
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

const sand=new T.Color(sandstone.sand), rust=new T.Color(0xa96348), pale=new T.Color(sandstone.pale);
const wash=new T.Color(0x9f886f), dark=new T.Color(0x794b3a);

export function canyonSurface(){
 const geometry=new T.PlaneGeometry(116,105,232,210);
 geometry.rotateX(-Math.PI/2);
 geometry.translate((MAP_W-1)/2,0,4);
 const pos=geometry.attributes.position;
 const colors=new Float32Array(pos.count*3), color=new T.Color();
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),row=pos.getZ(i)-riverZ;
  // Concentrate two rows just inside the lips, then bend the whole cross-section
  // with the water. The coincident half-tile edges leave no gaps at either end.
  const offset=Math.abs(row)<=.5?row*.84:row-Math.sign(row)*.5;
  const z=channel(x)+offset;
  const underGrid=x>=-.5&&x<=MAP_W-.5&&z>=-.5&&z<MAP_H-.5;
  const y=underGrid?BED:groundHeight(x,z);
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

/** A narrow, shallow ribbon rather than a flat plane covering the valley. */
export function canyonStream(){
 const p:number[]=[], rgb:number[]=[], uv:number[]=[], indices:number[]=[];
 const deep=new T.Color(0x3a7981), shallow=new T.Color(0x82b2a1), c=new T.Color();
 const rows=228, across=6;
 // Keep one continuous flow coordinate across the southern ribbon and any
 // adjoining spring cells. Only exposed banks receive a pale shallow edge.
 const vertex=(x:number,z:number,f:number,shore:number)=>{
  uv.push(x,f);p.push(x,WATER_LEVEL,z);
  c.copy(deep).lerp(shallow,shore**2*.82+.04*(1+Math.sin(x*4.3+f))).toArray(rgb,rgb.length);
 };
 const quad=(a:number,stride:number)=>indices.push(a,a+1,a+stride,a+1,a+stride+1,a+stride);
 for(let i=0;i<=rows;i++){
  const x=(MAP_W-1)/2-57+i*114/rows;
  const middle=channel(x);
  const inlet=isRiverTile(Math.floor(x+.5),riverZ-1)&&isRiverTile(Math.ceil(x-.5),riverZ-1);
  for(let j=0;j<=across;j++){
   const f=2*j/across-1;
   vertex(x,middle+f*.5,f,inlet?Math.max(0,f):Math.abs(f));
   if(i<rows&&j<across)quad(i*(across+1)+j,across+1);
  }
 }
 for(const {x,z} of landCells){
  if(z===riverZ||!isRiverTile(x,z))continue;
  // Half-tile subdivisions meet the ribbon exactly, with no overlapping faces.
  const start=p.length/3;
  for(let i=0;i<=2;i++)for(let j=0;j<=2;j++){
   const px=x+(i-1)*.5,pz=z+(j-1)*.5;
   const bank=!isRiverTile(x+i-1,z)||!isRiverTile(x,z+j-1)||!isRiverTile(x+i-1,z+j-1);
   vertex(px,pz,2*(pz-riverZ),bank?1:0);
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
