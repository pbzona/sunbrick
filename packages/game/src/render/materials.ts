import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sandstone } from './terrain';
import { blockSize, type Block, type Pos } from '../sim';
import type { Good } from '../economy';

export const height=(kind:Block['kind'])=>(({windcatcher:3.15,windmill:3.1,shaft:.48,mill:.92,pump:1.95,charburner:.78,mirror:.87,intake:.82,aqueduct:.62,cistern:.78,rack:.35,farm:.25,orchard:.95,pit:.27,brush:.71,woodpost:.92,deck:1,awning:.8} as Partial<Record<Block['kind'],number>>)[kind]??blockSize(kind)[1]);
// Matte earth is the default. Fired glaze, planed timber and worked metal
// carry their own finish so the same swatch also works on cargo and trim.
export type Finish={color:number;roughness:number;metalness:number};
export type Swatch=number|Finish;
export const ceramic=(color:number):Finish=>({color,roughness:.48,metalness:0});
export const wood=(color:number):Finish=>({color,roughness:.92,metalness:0});
export const metal=(color:number):Finish=>({color,roughness:.44,metalness:.42});
export const timber=wood(0x7b583f),mesquite=wood(0x5c402e),brass=metal(0xd5a055),bronze=metal(0x9e633e);
export const palette={
 cream:sandstone.pale,roof:sandstone.sand,grout:sandstone.ochre,
 clay:0xc9835c,adobe:0xb46748,brick:0x934d38,dark:0x382923,
 teal:ceramic(0x477a72),jade:ceramic(0x386968),turquoise:ceramic(0x5d978c),
 cobalt:ceramic(0x3a6e8c),indigo:ceramic(0x2f627d),water:ceramic(0x49989e),
 sage:0x738252,leaf:0x5e6e44,olive:0x8e9865,ochre:0xd69a4e,
};
export const loads:Record<Good,Swatch>={clay:palette.clay,green:palette.cream,fuel:timber,charcoal:0x343231,
 brick:0xb95539,glazed:palette.cobalt,food:0x9cab55,water:palette.water};
const matlib=new Map<string,T.MeshStandardMaterial>();
export const box=new T.BoxGeometry(1,1,1), sphere=new T.SphereGeometry(1,12,8), cyl=new T.CylinderGeometry(1,1,1,12), rock=new T.DodecahedronGeometry(1,0);
export function mat(swatch:Swatch,emissive=0){
 const {color,roughness,metalness}=typeof swatch==='number'?{color:swatch,roughness:.9,metalness:0}:swatch;
 const key=`${color}/${roughness}/${metalness}/${emissive}`;
 let material=matlib.get(key);
 if(!material){
  material=new T.MeshStandardMaterial({color,roughness,metalness,emissive});
  matlib.set(key,material);
 }
 return material;
}
export function part(g:T.Object3D,geo:T.BufferGeometry,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0){const o=new T.Mesh(geo,mat(c,e));o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
export const slab=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0)=>part(g,box,x,y,z,w,h,d,c,e);
export const oval=(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,c:Swatch,e=0)=>part(g,sphere,x,y,z,w,h,d,c,e);
export const jar=(g:T.Object3D,x:number,y:number,z:number,s:number,c:Swatch=palette.adobe)=>{oval(g,x,y+s*.51,z,s*.36,s*.52,s*.36,c);part(g,cyl,x,y+s*.93,z,s*.22,s*.12,s*.22,mesquite);part(g,cyl,x,y+s*.992,z,s*.15,.012,s*.15,palette.dark);};

// A folded, pointed leaf with its pivot at the root. Both rosettes and dry
// grasses use this shape, but with different widths, fans and growth angles.
export const blade=new T.OctahedronGeometry(1).translate(0,1,0);
export const twig=new T.CylinderGeometry(.63,1,1,7),upAxis=new T.Vector3(0,1,0);
export const sageBlue=0x73988b,sageShade=0x497669,straw=0xd6ae67;

// Local variation must not advance the canyon scenery's random stream.
export function tileNoise({x,z}:Pos,salt=0){
 const n=Math.sin(12.9898*x+78.233*z+37.719*salt)*43758.5453;
 return n-Math.floor(n);
}

// Cached meshes share these shapes across rebuilds; only stored heat needs a
// material per building. Vertex alpha keeps the soft edges free of textures.
export const ventStone=new T.MeshStandardMaterial({color:0x632c1c,roughness:.96,emissive:0xff621d,emissiveIntensity:0});
export function softPlane(detail:number,alpha:(x:number,z:number)=>number){
 const g=new T.PlaneGeometry(1,1,detail,detail).rotateX(-Math.PI/2),p=g.attributes.position;
 const rgba=[];
 for(let i=0;i<p.count;i++)rgba.push(1,1,1,alpha(p.getX(i)*2,p.getZ(i)*2));
 g.setAttribute('color',new T.Float32BufferAttribute(rgba,4));return g;
}
export const fireFalloff=softPlane(14,(x,z)=>Math.max(0,1-x*x-z*z)**2);
export const firelight=new T.MeshBasicMaterial({color:0xff6f18,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
export const shadePool=softPlane(26,(x,z)=>{
 const edge=T.MathUtils.smoothstep(x**4+z**4,.22,1);
 const flecks=Math.sin(14*x+3*z)*Math.cos(17*z-6*x)+.5*Math.sin(25*x+8*z);
 return (1-edge)*(1-.65*T.MathUtils.smoothstep(flecks,.24,1.15));
});
export const dustBand=softPlane(20,(x,z)=>{
 const wisp=z+.17*Math.sin(x*6)+.1*Math.cos(x*11);
 return (1-x*x)**2*(1-T.MathUtils.smoothstep(Math.abs(wisp),0,.72))*(.8+.2*Math.cos(13*x+5*z));
});
export const beamShape=new T.CylinderGeometry(.05,.155,1,12,1,true).translate(0,.5,0);
export const beamLight=new T.MeshBasicMaterial({color:0xffc04f,transparent:true,opacity:.16,blending:T.AdditiveBlending,depthWrite:false});

// Bake decoration into a handful of meshes. The source primitives stay shared.
export function batch(root:T.Group){
 root.updateMatrixWorld(true);
 const groups=new Map<string,{m:T.Material,cast:boolean,geos:T.BufferGeometry[]}>();
 root.traverse(obj=>{
  if(!(obj instanceof T.Mesh)||Array.isArray(obj.material))return;
  const id=`${obj.material.id}/${obj.castShadow}`, g=obj.geometry.index?obj.geometry.toNonIndexed():obj.geometry.clone();
  // The baked group is at the world origin when called.
  g.applyMatrix4(obj.matrixWorld);
  const entry=groups.get(id)??{m:obj.material,cast:obj.castShadow,geos:[] as T.BufferGeometry[]};entry.geos.push(g);groups.set(id,entry);
 });
 root.clear();
 for(const {m,cast,geos} of groups.values()){
  const geo=mergeGeometries(geos);geos.forEach(g=>g.dispose());
  if(!geo)continue;
  const o=new T.Mesh(geo,m);o.castShadow=cast;o.receiveShadow=true;root.add(o);
 }
}

export function pivot(parent:T.Group,x:number,y:number,z:number){
 const node=new T.Group();node.position.set(x,y,z);parent.add(node);return node;
}
