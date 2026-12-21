import * as T from 'three';
import { H, W } from './sim';

const clamp=(n:number)=>Math.min(1,Math.max(0,n));
const ease=(a:number,b:number,n:number)=>{const t=clamp((n-a)/(b-a));return t*t*(3-2*t);};
const mix=(a:number,b:number,t:number)=>a+(b-a)*t;
export const channel=(x:number)=>H+5.6+2.6*Math.sin((x-3)*.125)+.65*Math.sin(x*.31);
const ripple=(x:number,z:number)=>Math.sin(x*1.36+z*.77)*Math.cos(z*.97-x*.29)*.19+Math.sin(x*.48-z*.72)*.34+Math.cos(x*.21+z*.7)*.29;

/** A graded, buildable terrace cut into the north wall of a continuous canyon. */
export function groundHeight(x:number,z:number){
 const margin=Math.max(-.5-x,x-(W-.5),-.5-z,z-(H-.5));
 if(margin<=.12)return -.012;
 const bend=channel(x), d=bend-z;
 const nearBank=bend-5.6+.5*Math.sin(x*.92)+.6*Math.sin(x*.48)+1.6*ease(10,21,Math.abs(x-(W-1)/2));
 const farBank=bend+6+.7*Math.sin(x*.28)+.36*Math.cos(x*1.22);
 const valley=-5.9+ease(.60,2.95,Math.abs(d))*.78;
 const eroded=ripple(x,z), ravines=ease(.17,1,Math.sin(x*.46-z*.11))*.83;
 const foot=ease(.9,nearBank, z);
 const northFace=ease(0,1.72,z-nearBank);
 const north=mix(-northFace*4.5-.57*foot+eroded*(.32+.56*foot),valley,ease(nearBank+.85,bend-1.6,z));
 const southFace=ease(-.8,3.4,z-farBank);
 const south=mix(valley,1.1+2.1*Math.sin(x*.126+z*.09)+1.35*Math.cos(x*.23-z*.13)+eroded*1.65-ravines,southFace);
 const rimReach=-3.3+.9*Math.sin(x*.29)+.56*Math.sin(x*.72);
 const rise=ease(0,3,rimReach-z);
 const knolls=.84*Math.exp(-((x-1)**2/13+(z+4.8)**2/6))+.68*Math.exp(-((x-10.8)**2/5+(z+5.1)**2/13));
 const back=rise*(1.9+1.1*Math.cos(x*.29)+.5*Math.sin(x*.93))+knolls*2.7*ease(.5,2,-z);
 const flank=ease(1.8,8,Math.max(-x,x-W+1))*(.6+Math.sin(x*.44+z*.23)*1.15);
 return mix(-.012,(d>=0?north+back+flank*(1-foot):south),ease(.12,1.7,margin));
}

const sand=new T.Color(0xc69167), rust=new T.Color(0xab6244), pale=new T.Color(0xd4a87b);
const wash=new T.Color(0xa38b71), dark=new T.Color(0x794b3a);

export function canyonSurface(){
 const geometry=new T.PlaneGeometry(116,104,248,224);
 geometry.rotateX(-Math.PI/2);
 geometry.translate((W-1)/2,0,(H-1)/2);
 const pos=geometry.attributes.position;
 const colors=new Float32Array(pos.count*3), color=new T.Color();
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),y=groundHeight(x,z);
  pos.setY(i,y);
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
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.98});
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
 const mesh=new T.Mesh(geometry,material);
 mesh.receiveShadow=true;
 return mesh;
}

/** A narrow, shallow ribbon rather than a flat plane covering the valley. */
export function canyonStream(){
 const p:number[]=[], rgb:number[]=[], indices:number[]=[];
 const deep=new T.Color(0x4e7973), shallow=new T.Color(0x87a081), c=new T.Color();
 const rows=208, across=6;
 for(let i=0;i<=rows;i++){
  const x=(W-1)/2-57+i*114/rows;
  const middle=channel(x)+.16*Math.sin(x*.7), width=.88+.18*Math.sin(x*.48)+.08*Math.cos(x*1.8);
  for(let j=0;j<=across;j++){
   const f=2*j/across-1;
   p.push(x,-5.762,middle+f*width);
   c.copy(deep).lerp(shallow,Math.abs(f)**2*.82+.08*(1+Math.sin(x*4.3+f))*0.5).toArray(rgb,rgb.length);
   if(i<rows&&j<across){const a=i*(across+1)+j;indices.push(a,a+1,a+across+1,a+1,a+across+2,a+across+1);}
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3));geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geo.setIndex(indices);geo.computeVertexNormals();
 return new T.Mesh(geo,new T.MeshStandardMaterial({vertexColors:true,roughness:.56,metalness:.04}));
}
