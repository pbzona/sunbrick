import * as T from 'three';
import { aqueductConnections, blockBounds, blockSize, entranceTile, FACINGS, hasDirectionalEntrance, isVisibleAtCutaway, key, lookup, occupiedCells, orientation, TREADS, walkable, type Block, type Pos } from '../sim';
import { batch, beamLight, beamShape, brass, bronze, box, cyl, fireFalloff, firelight, jar, loads, mat, mesquite, oval, palette, part, pivot, rock, slab, straw, timber, tileNoise, twig, upAxis, ventStone, wood, type Swatch } from './materials';
import { brushwoodPost, plant, soilBed, woodpostFrame } from './flora';

// Bake once per kind and doorway state. Clones share geometry and materials,
// just like completed buildings; only the parent turns around the build anchor.
const planFrames=new Map<string,T.Group>();
export function planFrame(bs:Block[],b:Block){
 if(b.kind==='woodpost')return woodpostFrame.clone();
 const door=hasDirectionalEntrance(b.kind)?entranceTile(b):null;
 const blocked=door&&!walkable(bs,door),id=`${b.kind}/${blocked}`;
 const cached=planFrames.get(id);if(cached)return cached.clone();
 const g=new T.Group(),[w,h,d]=blockSize(b.kind),cx=(w-1)/2,cz=(d-1)/2;
 const left=-.44,right=w-.56,front=d-.56,rope=0xefbd80;
 const accent=blocked?0xd96350:0x238c83;
 function inlay(x:number,z:number,sign=1){
  slab(g,x,.036,z,.68,.068,.51,palette.cream).castShadow=false;
  for(const side of [-1,1]){
   const arm=slab(g,x+side*.124,.079,z,.351,.024,.119,accent,blocked?0x491712:0x073731);
   arm.rotation.y=sign*side*.65;arm.castShadow=false;
  }
 }
 for(const x of [left,right])for(const z of [left,front])slab(g,x,h/2,z,.049,h,.049,0x724d38);
 for(let level=1;level<=h;level++){
  for(const x of [left,right])slab(g,x,level-.07,cz,.03,.03,d-.12,rope);
  slab(g,cx,level-.07,left,w-.12,.03,.03,rope);
  if(!door)slab(g,cx,level-.07,front,w-.12,.03,.03,rope);
 }
 if(door){
  // Project the exact approach tile into scaffold space, not the middle
  // of the facade: even-width buildings have an off-center doorway.
  const {minX,maxX,minZ,maxZ}=blockBounds(b),{dx,dz}=FACINGS[orientation(b)];
  const u=door.x-(minX+maxX)/2,v=door.z-(minZ+maxZ)/2;
  const x=cx+u*dz-v*dx,z=cz+u*dx+v*dz;
  for(const side of [-1,1]){
   const post=x+side*.317,end=side<0?left:right;
   slab(g,post,(h+.13)/2,front,.097,h+.13,.106,timber);
   for(let level=1;level<=h;level++)slab(g,(post+end)/2,level-.07,front,Math.abs(post-end),.03,.03,rope);
  }
  slab(g,x,h+.056,front,.847,.112,.143,timber);
  slab(g,x,h+.12,front,.41,.024,.145,accent);
  slab(g,x,.032,front+.082,.56,.064,.413,accent);
  inlay(x,z-.22);
 }
 if(b.kind==='stairs'||b.kind==='aqueduct'||b.kind==='pump'||b.kind==='intake'){
  // The stair model (and thus its parent rotation) climbs toward local -Z.
  inlay(cx,b.kind==='intake'?front-.216:cz,b.kind==='stairs'?-1:1);
 }else for(let i=0;i<3;i++)slab(g,cx-.15+i*.15,.026,cz,.128,.05,.33,0xb78661);
 batch(g);planFrames.set(id,g);return g.clone();
}
function struts(g:T.Object3D,c:Swatch){for(const x of [-.39,.39])for(const z of [-.38,.38])slab(g,x,.43,z,.052,.86,.052,c);}
function bricks(g:T.Group){
 for(const z of [-.392,.392])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  const x=-.324+.215*i+(j%2?.033:0);if(i===3&&j%2)continue;
  if(z>0&&Math.abs(x)<.18&&j<3)continue;
  slab(g,x,.165+.173*j,z,.187,.129,.029,[palette.clay,0xcb8a64,0xc0805d,0xba7351][(i+j*3)%4]);
 }
 for(const x of [-.394,.394])for(let j=0;j<4;j++)for(let i=0;i<4;i++){
  if(i===3&&j%2)continue;
  slab(g,x,.165+.173*j,-.324+.215*i+(j%2?.03:0),.025,.133,.185,[0xbd7653,palette.clay,0xc18963][(i+j)%3]);
 }
}
// The skirt reaches the recessed ground caps; the upper course meets the sill.
function plinth(g:T.Group,w=.94,d=w,x=0,z=0){
 slab(g,x,.024,z,w,.072,d,palette.grout);
 slab(g,x,.08,z,w-.04,.04,d-.04,palette.roof);
}
// A continuous cap and inset trim under a flush walking surface. Tile mosaics
// and the study compass fill the opening without raising the parapet.
function coping(g:T.Group,trim:Swatch,level=1,bays=1,depth=1){
 const x=(bays-1)/2,z=(depth-1)/2,w=bays-.04,d=depth-.04;
 slab(g,x,level-.111,z,w-.03,.082,d-.03,palette.roof);
 slab(g,x,level-.046,z,w,.048,d,trim);
 for(const sign of [-1,1]){
  slab(g,x,level-.011,z+sign*(d-.034)/2,w,.022,.034,palette.cream);
  slab(g,x+sign*(w-.034)/2,level-.011,z,.034,.022,d-.068,palette.cream);
 }
}
// Panels on a square footprint share the front wall's frame, rotated about the center.
function facade(g:T.Group,side:number,bays=2){
 const wall=new T.Group(),center=(bays-1)/2;
 wall.position.set(center,0,center);wall.rotation.y=side*Math.PI/2;g.add(wall);return wall;
}
function shutters(g:T.Group,x:number,z:number,trim:Swatch){
 slab(g,x,.46,z,.256,.327,.031,palette.dark);
 for(const dx of [-.082,0,.082])slab(g,x+dx,.46,z+.022,.041,.327,.028,trim);
 slab(g,x,.282,z+.029,.29,.047,.084,palette.cream);
 slab(g,x,.643,z+.028,.298,.053,.084,timber);
}
function arch(g:T.Group,glow=0){
 slab(g,0,.237,.411,.34,.35,.021,palette.dark,glow);oval(g,0,.406,.424,.17,.164,.013,palette.dark,glow);
 for(const x of [-.194,.194])slab(g,x,.233,.441,.052,.36,.04,palette.cream);
 for(let i=0;i<7;i++){
  const a=(i+.5)*Math.PI/7;
  slab(g,Math.cos(a)*.19,.408+Math.sin(a)*.19,.444,.082,.065,.048,palette.cream).rotation.z=a-Math.PI/2;
 }
 slab(g,0,.08,.442,.43,.044,.10,palette.cream);
}
// Two-storey workshops share a stone footing and a deep, left-bay portal.
function workshop(g:T.Group,kind:'study'|'kiln'|'glazer'){
 const study=kind==='study',glazed=kind==='glazer';
 const {cream:stone,roof:sand,clay,brick,turquoise,cobalt}=palette;
 const trim=study?palette.jade:glazed?cobalt:brick;
 plinth(g,1.96,1.96,.5,.5);
 slab(g,.5,.505,.49,1.8,.838,1.77,study?clay:brick);
 const entry=new T.Group();entry.position.z=.98;entry.scale.set(1.56,1.3,1);g.add(entry);
 arch(entry,study?0:0x351209);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  if(study){
   for(const x of side===0?[.33,.67]:[-.52,0,.52])shutters(wall,x,.908,trim);
  }else{
   // Running bond, interrupted at the arch and the courses of glazed tile.
   for(let row=0;row<4;row++)for(let i=0;i<6;i++){
    const x=(i-2.5)*.28+(row%2?1:-1)*.043;
    if(side===0&&x<0)continue;
    slab(wall,x,.2+row*.187,.905,.268,.171,.065,(i+row)%3?palette.adobe:clay);
   }
   if(side===0)for(const x of [.29,.49,.69]){
    slab(wall,x,.478,.944,.102,.23,.019,palette.dark);
    slab(wall,x,.339,.95,.151,.05,.064,stone);
   }
  }
  slab(wall,-.875,.49,.873,.127,.785,.137,study?sand:clay);
  slab(wall,-.875,.177,.873,.188,.166,.19,stone);
  slab(wall,0,.895,.929,1.918,.117,.074,trim);
  for(let i=-4;i<=4;i++){
   if(glazed)slab(wall,i*.201,.893,.971,.182,.086,.018,i%2?stone:turquoise);
   if(study)slab(wall,i*.19,.893,.971,.059,.059,.018,brass).rotation.z=Math.PI/4;
  }
 }
 slab(g,.5,.99,.5,1.96,.084,1.96,sand);
 coping(g,trim,2,2,2);
 if(study)surveyStudy(g);else fireChamber(g,glazed);
}
function surveyStudy(g:T.Group){
 const {jade,cream:stone,roof:sand}=palette;
 // Open gallery around a recessed drafting room. Its arches support the roof.
 slab(g,.5,1.45,.5,1.32,.85,1.32,palette.brick);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  for(let i=-1;i<=1;i++){
   const mid=i*.56;
   slab(wall,mid,1.389,.661,.205,.475,.026,palette.dark);
   slab(wall,mid-.28,1.297,.84,.104,.545,.123,sand);
   slab(wall,mid-.28,1.55,.84,.145,.068,.159,stone);
   for(let j=0;j<7;j++){
    const a=(j+.5)*Math.PI/7;
    slab(wall,mid+.277*Math.cos(a),1.54+.277*Math.sin(a),.84,.131,.077,.12,j===3?stone:sand).rotation.z=a-Math.PI/2;
   }
  }
  slab(wall,0,1.133,.853,1.678,.203,.098,sand);
  slab(wall,0,1.234,.864,1.685,.049,.127,jade);
 }
 // Brass sighting rings are mounted on the front parapet, not in the path.
 for(const width of [1,.46])part(g,new T.TorusGeometry(.219,.019,5,20),.5,1.503,1.428,width,1,1,brass).rotation.z=.52;
 slab(g,.5,1.503,1.46,.035,.526,.038,brass).rotation.z=.52;
 part(g,cyl,.5,1.503,1.462,.058,.05,.058,brass).rotation.x=Math.PI/2;
 slab(g,.5,1.983,.5,1.88,.012,1.88,stone);
 part(g,cyl,.5,1.988,.5,.84,.008,.84,brass);
 part(g,cyl,.5,1.991,.5,.777,.008,.777,jade);
 const rose=new T.Shape();rose.moveTo(0,.714);
 for(let i=1;i<16;i++){
  const a=i*Math.PI/8,r=i%2?.213:i%4?.445:.714;
  rose.lineTo(Math.sin(a)*r,Math.cos(a)*r);
 }
 rose.closePath();
 part(g,new T.ShapeGeometry(rose),.5,1.998,.5,1,1,1,stone).rotation.x=-Math.PI/2;
 part(g,cyl,.5,1.997,.5,.134,.006,.134,brass);
 for(const x of [0,1])for(const z of [0,1])part(g,cyl,x,1.997,z,.048,.006,.048,brass);
}
function fireChamber(g:T.Group,glazed:boolean){
 const {cobalt,turquoise,cream:stone,clay,adobe,brick}=palette;
 slab(g,.5,1.165,.5,1.73,.28,1.73,adobe);
 slab(g,.5,1.335,.5,1.66,.085,1.66,glazed?turquoise:brick);
 slab(g,.5,1.605,.5,1.47,.483,1.47,clay);
 slab(g,.5,1.754,.5,1.564,.114,1.564,glazed?cobalt:adobe);
 for(let side=0;side<4;side++){
  const wall=facade(g,side);
  // Corner flues terminate in grates level with the paving.
  slab(wall,-.801,1.46,.801,.259,.846,.259,brick);
  for(const y of [1.205,1.68,1.803])slab(wall,-.801,y,.801,.307,.08,.307,glazed?turquoise:clay);
  for(let i=-3;i<=3;i++){
   if(glazed)slab(wall,i*.178,1.532,.744,.138,.138,.03,i%2?cobalt:turquoise).rotation.z=Math.PI/4;
   else slab(wall,i*.171,1.521,.741,.058,.177,.023,brick);
  }
 }
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const ring=Math.abs(i)+Math.abs(j),x=.5+i*.268,z=.5+j*.268;
  if(ring===6){
   slab(g,x,1.986,z,.254,.016,.254,palette.dark);
   for(const dx of [-.08,0,.08])slab(g,x+dx,1.997,z,.04,.006,.25,bronze);
  }else slab(g,x,1.989,z,.258,.022,.258,glazed?[stone,turquoise,cobalt][ring%3]:[brick,adobe,clay,palette.roof][Math.min(ring,3)]);
 }
}
function terraceHall(g:T.Group){
 const stone=palette.cream,sand=palette.roof,glaze=palette.teal;
 // The left bay owns the entrance. The second bay extends along local +X.
 plinth(g,1.96,.96,.5);
 slab(g,.5,.52,0,1.79,.85,.78,palette.adobe);
 for(const z of [-.392,.392])for(let row=0;row<4;row++)for(let j=0;j<8;j++){
  const x=(j-1.5)*.22+.06*(row%2);
  if(z>0&&Math.abs(x)<.22&&row<3)continue;
  slab(g,x,.25+row*.187,z,.209,.165,.036,(row+j)%3?palette.clay:palette.adobe);
 }
 arch(g);
 for(const x of [-.395,.5,1.395])for(const z of [-.395,.395]){
  slab(g,x,.527,z,.109,.84,.105,sand);
  slab(g,x,.206,z,.145,.123,.147,stone);
 }
 for(const x of [.78,1.16]){
  slab(g,x,.49,.419,.215,.346,.03,palette.dark);
  for(const dx of [-.055,.055])slab(g,x+dx,.49,.443,.038,.318,.03,glaze);
  slab(g,x,.304,.436,.256,.049,.078,stone);
 }
 slab(g,.5,.915,0,1.91,.052,.9,glaze);
 slab(g,.5,.974,0,1.96,.092,.96,stone);
 // Recessed gallery with four vaulted bays and open stone balustrades.
 slab(g,.5,1.435,0,1.72,.85,.48,palette.brick);
 for(const x of [-.38,1.38])slab(g,x,1.435,0,.095,.85,.76,palette.clay);
 for(const side of [-1,1]){
  for(const z of [-.146,.146]){
   slab(g,.5+side*.432,1.505,z,.022,.29,.16,palette.dark);
   slab(g,.5+side*.45,1.505,z,.018,.29,.026,glaze);
   slab(g,.5+side*.446,1.34,z,.062,.043,.218,stone);
  }
  const wall=new T.Group();wall.position.x=.5;wall.rotation.y=side===1?0:Math.PI;g.add(wall);
  for(let i=-2;i<=2;i++){
   const x=i*.44;
   slab(wall,x,1.312,.39,.081,.605,.113,sand);
   slab(wall,x,1.59,.39,.116,.071,.149,stone);
   if(i===2)continue;
   const mid=x+.22;
   slab(wall,mid,1.358,.245,.235,.49,.036,palette.dark);
   for(const dx of [-.105,0,.105])slab(wall,mid+dx,1.126,.391,.043,.195,.047,stone);
   for(let j=0;j<7;j++){
    const a=(j+.5)*Math.PI/7;
    slab(wall,mid+.216*Math.cos(a),1.6+.216*Math.sin(a),.39,.108,.068,.118,j===3?stone:sand).rotation.z=a-Math.PI/2;
   }
  }
  slab(wall,0,1.224,.406,1.84,.048,.083,glaze);
 }
 slab(g,.5,1.83,0,1.93,.045,.915,sand);
 coping(g,glaze,2,2);
 for(let i=0;i<6;i++)for(let j=0;j<3;j++){
  slab(g,.5+(i-2.5)*.31,1.989,(j-1)*.30,.3,.022,.29,(i+j)%2?palette.cream:palette.roof);
 }
}
// Both the idle timber frames and the firing slits use the same vent centers.
export function clampVents(g:T.Group,litVents:boolean){
 const vents=[];
 for(let i=0;i<6;i++){
  const a=i*Math.PI/3,vent=new T.Group();vent.position.set(.06,.18,-.065);vent.rotation.y=a;g.add(vent);
  if(litVents){
   const ember=slab(vent,0,0,.376,.123,.028,.009,0xff9837,0xff5310);
   ember.castShadow=false;ember.visible=false;vents.push(ember);
  }else{
   slab(vent,0,0,.35,.176,.11,.044,palette.dark);
   for(const y of [-.049,.049])slab(vent,0,y,.362,.195,.042,.057,mesquite);
  }
 }
 return vents;
}
function charcoalClamp(g:T.Group){
 slab(g,.5,.023,0,1.93,.07,.929,palette.grout);
 part(g,cyl,.06,.158,-.065,.36,.2,.36,palette.brick);
 const dome=new T.SphereGeometry(1,16,7,0,Math.PI*2,0,Math.PI/2);
 part(g,dome,.06,.248,-.065,.36,.423,.36,palette.adobe);
 for(const [y,r] of [[.263,.369],[.427,.334],[.558,.25]])part(g,cyl,.06,y,-.065,r,.034,r,palette.brick);
 clampVents(g,false);
 for(let i=0;i<3;i++)for(const d of [-.079,.079]){
  const cross=i===1;
  slab(g,.06+(cross?d:0),.65+i*.05,-.065+(cross?0:d),cross?.05:.224,.05,cross?.224:.05,timber);
 }
 part(g,cyl,.06,.684,-.065,.068,.044,.068,palette.dark);
 // Bark and pale cut ends on a crib of stacked mesquite behind the coal pile.
 for(const x of [.69,1.28])slab(g,x,.103,-.211,.078,.09,.462,timber);
 for(let tier=0;tier<3;tier++)for(let i=0;i<4-tier;i++){
  const y=.207+tier*.114,z=-.211+(i-(3-tier)/2)*.132;
  part(g,cyl,.985,y,z,.067,.866,.067,mesquite).rotation.z=Math.PI/2;
  for(const x of [.55,1.42])part(g,cyl,x,y,z,.05,.009,.05,palette.ochre).rotation.z=Math.PI/2;
 }
 for(let tier=0;tier<3;tier++)for(let row=0;row<3-tier;row++)for(let j=0;j<5-tier;j++){
  const lump=part(g,rock,.96+(j-2+tier/2)*.155,.126+tier*.112,.224+(row-1+tier/2)*.138,.103,.091,.092,0x2b2d30);
  lump.rotation.set(j*.46,row+j,.26);
 }
}

export function focusSun(m:T.Group,kiln:Block){
 const head=mirrorHead(m);
 for(const angle of [0,Math.PI/2]){
  const glint=oval(head,0,.042,0,.165,.009,.018,0xffd979,0xffa122);
  glint.rotation.y=angle+.3;glint.castShadow=false;
 }
 // Work in the rotated mirror's local frame; its parent is not yet in the scene.
 const beam=new T.Mesh(beamShape,beamLight);
 beam.position.copy(head.position).add(new T.Vector3(0,.055,0).applyQuaternion(head.quaternion));
 const {minX,maxX,minZ,maxZ,maxY}=blockBounds(kiln);
 const aim=m.worldToLocal(new T.Vector3((minX+maxX)/2,maxY,(minZ+maxZ)/2)).sub(beam.position);
 beam.scale.y=aim.length();beam.quaternion.setFromUnitVectors(upAxis,aim.normalize());m.add(beam);
}
function mirrorHead(g:T.Group){
 const head=new T.Group();head.position.y=.61;head.rotation.x=.67;g.add(head);return head;
}
function solarMirror(g:T.Group){
 plinth(g,.62,.6);
 slab(g,0,.138,0,.49,.076,.48,palette.cream);
 part(g,cyl,0,.292,0,.158,.25,.158,palette.roof);
 part(g,cyl,0,.418,0,.19,.074,.19,bronze);
 for(const x of [-.235,.235]){
  slab(g,x*.82,.455,-.062,.06,.226,.079,bronze).rotation.z=-Math.sign(x)*.3;
  part(g,cyl,x,.544,-.062,.059,.099,.059,brass).rotation.z=Math.PI/2;
 }
 // A honeycomb of individually tilted silvered ceramics in brass bezels.
 const head=mirrorHead(g),hex=new T.CylinderGeometry(1,1,1,6);
 for(let i=0;i<7;i++){
  const a=i*Math.PI/3,r=i===6?0:.248,facet=new T.Group();
  facet.position.set(Math.cos(a)*r,0,Math.sin(a)*r);
  facet.rotation.set(-facet.position.z*.52,0,facet.position.x*.52);head.add(facet);
  part(facet,hex,0,-.025,0,.153,.054,.153,bronze);
  part(facet,hex,0,.006,0,.149,.021,.149,brass);
  part(facet,hex,0,.021,0,.132,.012,.132,{color:[0xb8cacc,0xe0e6d8,0x97b4bd][i%3],roughness:.22,metalness:.32});
 }
}
// Bake moving parts about their own axle before placing them on the housing.
function rotor(g:T.Group,parts:T.Group,x:number,y:number,z:number,speed:number){
 batch(parts);parts.position.set(x,y,z);parts.userData.spin=speed;g.add(parts);
}
function spur(g:T.Group,x:number,y:number,z:number,r:number,teeth:number){
 part(g,cyl,x,y,z,r,.058,r,bronze).rotation.x=Math.PI/2;
 for(let i=0;i<teeth;i++){
  const a=i*Math.PI*2/teeth;
  slab(g,x+r*Math.cos(a),y+r*Math.sin(a),z,.054,.04,.063,brass).rotation.z=a;
 }
 for(const dz of [-.031,.031]){
  part(g,cyl,x,y,z+dz,r*.77,.012,r*.77,brass).rotation.x=Math.PI/2;
  part(g,cyl,x,y,z+dz*1.2,r*.35,.02,r*.35,palette.dark).rotation.x=Math.PI/2;
 }
}
function windmill(root:T.Group){
 // Center the tower on all four pads; keep the sails in independent axle space.
 const g=new T.Group();g.position.set(.5,0,.5);g.scale.set(2,1.59,2);root.add(g);
 part(g,cyl,0,.044,0,.49,.112,.49,palette.grout);
 part(g,cyl,0,.14,0,.439,.08,.439,palette.roof);
 part(g,new T.CylinderGeometry(.26,.414,1.46,12),0,.91,0,1,1,1,palette.adobe);
 const entry=new T.Group();entry.position.z=.058;entry.scale.z=.89;g.add(entry);
 arch(entry);
 slab(g,0,.148,.46,.348,.148,.026,palette.dark);
 for(const [y,r] of [[.77,.371],[1.48,.292]])part(g,cyl,0,y,0,r,.056,r,palette.cream);
 for(let i=0;i<6;i++){
  const wall=new T.Group();wall.rotation.y=(i+.5)*Math.PI/3;g.add(wall);
  slab(wall,0,1.115,.321,.086,.244,.024,palette.dark).rotation.x=-.105;
  slab(wall,0,.991,.342,.133,.038,.043,palette.grout);
 }
 part(g,cyl,0,1.56,0,.306,.112,.306,palette.teal);
 part(g,cyl,0,1.647,0,.365,.073,.365,timber);
 part(g,new T.CylinderGeometry(.095,.371,.23,12),0,1.795,0,1,1,1,palette.brick);
 part(g,cyl,0,1.93,0,.091,.04,.091,brass);
 part(g,cyl,0,1.34,.335,.065,.216,.065,timber).rotation.x=Math.PI/2;
 const sails=new T.Group();
 for(let i=0;i<4;i++){
  const blade=new T.Group();blade.rotation.z=Math.PI*(i*.5+.2);sails.add(blade);
  slab(blade,0,.32,0,.036,.64,.038,timber);
  for(let j=0;j<4;j++){
   const width=.094+j*.03;
   slab(blade,width/2,.222+j*.112,0,width,.108,.016,j===3?palette.ochre:palette.cream);
   slab(blade,width/2,.275+j*.112,.009,width+.028,.014,.021,bronze);
  }
 }
 part(sails,cyl,0,0,.01,.102,.071,.102,brass).rotation.x=Math.PI/2;
 part(sails,cyl,0,0,.053,.047,.022,.047,palette.dark).rotation.x=Math.PI/2;
 rotor(root,sails,.5,1.34*g.scale.y,1.37,-.72);
 sails.scale.setScalar(1.45);
}
function driveShaft(g:T.Group){
 const axle=new T.Group();
 part(axle,cyl,0,0,0,.065,.99,.065,timber).rotation.x=Math.PI/2;
 for(const side of [-1,1]){
  const z=side*.316;
  plinth(g,.54,.216,0,z);
  slab(g,0,.161,z,.334,.154,.146,timber);
  part(g,cyl,0,.278,z,.124,.144,.124,bronze).rotation.x=Math.PI/2;
  part(g,cyl,0,.278,z,.091,.162,.091,brass).rotation.x=Math.PI/2;
  spur(axle,0,0,side*.118,.164,12);
 }
 rotor(g,axle,0,.278,0,1.35);
}
function brickPress(g:T.Group){
 plinth(g,1.92,.87,.5);
 for(const x of [-.255,.255,.745,1.255]){
  slab(g,x,.37,-.084,.12,.53,.45,palette.clay);
  for(const y of [.206,.524])slab(g,x,y,-.084,.14,.047,.48,palette.roof);
 }
 slab(g,.5,.637,-.084,1.706,.112,.51,timber);
 part(g,cyl,.5,.397,-.076,.05,1.8,.05,bronze).rotation.z=Math.PI/2;
 // A single clay hopper feeds paired rams and their sloped mold chutes.
 part(g,new T.CylinderGeometry(.37,.19,.22,4).rotateY(Math.PI/4),.5,.802,-.084,2,1,1,palette.roof);
 slab(g,.5,.912,-.084,.923,.012,.454,palette.brick);
 for(const bay of [0,1]){
  slab(g,bay,.485,.104,.108,.276,.122,bronze);
  slab(g,bay,.347,.108,.38,.068,.278,brass);
  slab(g,bay,.156,.259,.482,.062,.46,timber).rotation.x=.12;
  for(const x of [-.105,.105])slab(g,bay+x,.206,.302,.17,.061,.281,loads.green).rotation.x=.12;
 }
 for(const side of [-1,1]){
  const wheel=new T.Group();
  part(wheel,new T.TorusGeometry(.22,.036,6,24),0,0,0,1,1,1,timber);
  for(let i=0;i<3;i++)slab(wheel,0,0,0,.422,.033,.041,timber).rotation.z=i*Math.PI/3;
  spur(wheel,0,0,0,.111,10);
  rotor(g,wheel,.5+side*.89,.397,-.076,.92*side);wheel.rotation.y=side*Math.PI/2;
  const pinion=new T.Group();spur(pinion,0,0,0,.074,7);
  rotor(g,pinion,.5+side*.906,.251,-.222,-.92*side*10/7);pinion.rotation.y=side*Math.PI/2;
 }
}
function waterPump(g:T.Group){
 const glaze=palette.teal,lip=palette.turquoise;
 plinth(g,.91,.84);
 slab(g,0,.122,0,.86,.059,.8,palette.roof);
 slab(g,-.085,.154,0,.644,.018,.39,glaze);
 // Paired masonry bearings carry the wheel between them on a local Z axle.
 for(const z of [-.244,.244]){
  slab(g,-.085,.265,z,.325,.244,.123,palette.clay);
  slab(g,-.085,.425,z,.202,.225,.117,palette.grout);
  slab(g,-.085,.548,z,.27,.055,.163,palette.cream);
  part(g,cyl,-.085,.485,z,.086,.204,.086,bronze).rotation.x=Math.PI/2;
 }
 const wheel=new T.Group(),rim=new T.TorusGeometry(.236,.025,6,24);
 for(const z of [-.101,.101]){
  part(wheel,rim,0,0,z,1,1,1,timber);
  for(let i=0;i<4;i++)slab(wheel,0,0,z,.474,.034,.035,bronze).rotation.z=i*Math.PI/4;
 }
 for(let i=0;i<8;i++){
  const bucket=new T.Group();bucket.rotation.z=i*Math.PI/4;wheel.add(bucket);
  slab(bucket,0,.264,0,.135,.063,.232,timber);
  slab(bucket,0,.297,0,.136,.012,.234,brass);
  slab(bucket,0,.305,0,.096,.006,.183,palette.dark);
 }
 part(wheel,cyl,0,0,0,.052,.735,.052,timber).rotation.x=Math.PI/2;
 spur(wheel,0,0,.365,.111,10);
 rotor(g,wheel,-.085,.485,0,.76);
 const drive=new T.Group();spur(drive,0,0,0,.092,8);
 part(g,cyl,-.085,.258,.33,.052,.136,.052,timber).rotation.x=Math.PI/2;
 rotor(g,drive,-.085,.258,.365,-.76*10/8);
 // Brass collars and an open glazed elbow mark the +Z discharge edge.
 slab(g,.323,.959,-.136,.19,1.616,.287,palette.clay);
 for(const y of [.399,1.029,1.67]){
  slab(g,.323,y,-.122,.25,.094,.375,palette.cream);
  slab(g,.323,y,.119,.081,.058,.232,bronze);
 }
 slab(g,.323,1.78,-.136,.257,.069,.361,glaze);
 part(g,cyl,.323,1,.218,.092,1.7,.092,glaze);
 for(const y of [.196,.399,1.029,1.67])part(g,cyl,.323,y,.218,.108,.075,.108,brass);
 oval(g,.323,1.848,.218,.099,.099,.099,glaze);
 part(g,cyl,.323,1.848,.348,.093,.258,.093,glaze).rotation.x=Math.PI/2;
 part(g,cyl,.323,1.848,.462,.102,.058,.102,lip).rotation.x=Math.PI/2;
 part(g,cyl,.323,1.848,.493,.067,.006,.067,palette.dark).rotation.x=Math.PI/2;
}
function courtyardHome(g:T.Group){
 const {cream:stone,teal:glaze,roof:sand,clay}=palette;
 plinth(g,2.96,2.96,1,1);
 // Wrap an actual sunken patio, with the approach in the middle of the third row.
 const entry=new T.Group();entry.position.set(1,0,2);entry.scale.set(1.42,1.13,1);g.add(entry);arch(entry);
 for(let i=0;i<4;i++){
  const wall=facade(g,i,3);
  slab(wall,-.4,.46,.99,1.98,.78,.8,clay);
  for(const x of [-1.35,-.455,.455]){
   slab(wall,x,.465,1.384,.117,.77,.105,sand);
   slab(wall,x,.157,1.384,.154,.153,.131,stone);
  }
  for(const x of [-1.087,-.725,.725,1.087])shutters(wall,x,1.396,glaze);
  if(i!==0)for(const x of [-.178,.178])shutters(wall,x,1.396,glaze);
  slab(wall,0,.748,1.407,2.83,.057,.066,glaze);
  slab(wall,0,.816,1.409,2.842,.077,.092,stone);
  // Pinwheel corners: each wing owns one corner, with no coplanar overlaps.
  slab(wall,-.44,.909,1.03,2.06,.142,.88,palette.brick);
  slab(wall,-.043,.99,1.427,2.854,.02,.086,stone);
  for(let j=0;j<7;j++)for(let k=0;k<3;k++){
   const x=-1.243+j*.282;
   slab(wall,x,.99,.723+k*.264,.272,.02,.254,k===0?glaze:(j+k)%3?sand:clay);
  }
  // Each garden wall is lined with a shaded sage bed.
  slab(wall,0,.5,.49,.69,.17,.172,sand);
  slab(wall,0,.59,.49,.63,.025,.139,palette.brick);
  for(const x of [-.224,0,.224])plant(wall,x,.594,.49,.245,'agave');
 }
 slab(g,1,.38,1,1.18,.11,1.18,0x774438);
 part(g,cyl,1,.501,1,.377,.128,.377,stone);
 part(g,cyl,1,.573,1,.325,.02,.325,palette.water,0x072529);
 part(g,cyl,1,.641,1,.071,.139,.071,glaze);
 part(g,cyl,1,.728,1,.163,.054,.163,stone);
 part(g,cyl,1,.757,1,.139,.011,.139,palette.turquoise);
 oval(g,1,.799,1,.041,.073,.041,0x9fcbbb);
 for(const dx of [-.51,-.307,.307,.51])slab(g,1+dx,.968,1,.033,.056,1.18,timber);
 for(const z of [.5,1.5])slab(g,1,.917,z,1.18,.046,.055,mesquite);
 const glass=new T.Mesh(box,new T.MeshStandardMaterial({color:0xb5d5cb,roughness:.42,transparent:true,opacity:.12,depthWrite:false}));
 glass.position.set(1,.998,1);glass.scale.set(1.18,.004,1.18);g.add(glass);
}
function windcatcher(g:T.Group){
 const stone=palette.cream,glaze=palette.jade;
 plinth(g,.934);
 slab(g,0,.158,0,.849,.116,.849,stone);
 slab(g,0,.274,0,.706,.118,.706,palette.clay);
 slab(g,0,1.043,0,.604,1.471,.604,palette.clay);
 slab(g,0,1.758,0,.745,.103,.745,stone);
 slab(g,0,1.834,0,.691,.054,.691,glaze);
 slab(g,0,2.401,0,.538,1.103,.538,palette.dark);
 for(let i=0;i<4;i++){
  const face=new T.Group();face.rotation.y=i*Math.PI/2;g.add(face);
  for(const x of [-.256,.256])slab(face,x,1.016,.305,.083,1.381,.07,palette.roof);
  for(const y of [.675,1.36])for(const sign of [-1,1])slab(face,0,y,.322,.042,.82,.041,timber).rotation.z=sign*.62;
  slab(face,0,1.017,.316,.588,.052,.07,glaze);
  slab(face,-.29,2.397,.29,.094,1.1,.094,stone);
  for(const x of [-.085,.085])slab(face,x,2.395,.307,.047,1.09,.07,palette.roof);
  for(let j=0;j<7;j++)slab(face,0,1.992+j*.135,.28,.506,.028,.055,timber).rotation.x=.32;
  slab(face,0,2.932,.33,.739,.052,.07,timber);
 }
 slab(g,0,2.982,0,.788,.065,.788,glaze);
 // The sloped glazed hood opens toward local +Z, even in rotated previews.
 slab(g,0,3.042,.211,.572,.081,.128,palette.dark);
 for(const x of [-.311,.311])slab(g,x,3.025,.187,.063,.089,.32,stone).rotation.x=-.16;
 slab(g,0,3.059,.025,.776,.049,.807,palette.turquoise).rotation.x=-.16;
 slab(g,0,3.116,.417,.806,.068,.063,glaze);
}
function storehouse(g:T.Group,civic:boolean){
 const {cream:stone,jade:glaze,ochre,roof:sand}=palette;
 plinth(g,1.96,1.96,.5,.5);
 // Set the hall back a third of a tile to shelter the cargo apron under the roof.
 slab(g,.5,.468,.355,1.779,.754,1.49,palette.adobe);
 for(const x of [-.384,.5,1.384])for(const z of [-.384,1.377]){
  slab(g,x,.46,z,.124,.79,.124,sand);
  slab(g,x,.164,z,.173,.13,.173,stone);
  slab(g,x,.78,z,.174,.124,.174,stone);
 }
 for(const side of [1,2,3]){
  const wall=facade(g,side);
  for(const x of [-.58,0,.58]){
   if(civic)shutters(wall,x,.896,glaze);
   else{
    slab(wall,x,.562,.899,.317,.133,.034,mesquite);
    for(const dx of [-.086,0,.086])slab(wall,x+dx,.562,.923,.037,.135,.03,timber);
   }
  }
 }
 for(const x of civic?[0]:[0,1]){
  const entry=new T.Group();entry.position.set(x,.024,.701);entry.scale.set(1.58,1.117,1);g.add(entry);arch(entry);
  if(x===1)for(let i=-2;i<=2;i++)slab(g,x+i*.097,.324,1.144,.088,.4,.04,timber);
 }
 for(let i=0;i<6;i++)slab(g,-.292+i*.316,.805,.509,.078,.085,1.926,mesquite);
 coping(g,civic?glaze:palette.grout,1,2,2);
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const ring=Math.abs(i)+Math.abs(j);
  const mosaic=ring===0||ring===2?ochre:ring===1||ring===3?glaze:stone;
  slab(g,.5+i*.268,.989,.5+j*.268,.258,.022,.258,civic?mosaic:(i===0?palette.teal:(i+j)%2?sand:0xd4aa7c));
 }
 if(civic){
  // Striped canopy with a brass sun medallion on the valance.
  for(let i=0;i<11;i++){
   const x=.5+(i-5)*.169,cloth=i%3===0?ochre:glaze;
   slab(g,x,.749,1.296,.169,.049,.38,cloth).rotation.x=.195;
   slab(g,x,.674,1.475,.169,.096,.028,cloth);
  }
  slab(g,0,.67,1.482,.116,.116,.022,stone).rotation.z=Math.PI/4;
  part(g,cyl,0,.67,1.493,.041,.013,.041,brass).rotation.x=Math.PI/2;
  for(const x of [-.311,.336]){
   jar(g,x,.101,1.225,.274,x<0?glaze:palette.brick);
   part(g,cyl,x,.262,1.225,.101,.038,.101,stone);
  }
  for(const x of [.717,.995]){
   slab(g,x,.224,1.268,.247,.245,.25,timber);
   for(const dx of [-.095,.095])slab(g,x+dx,.224,1.399,.03,.25,.035,mesquite);
   slab(g,x,.224,1.399,.03,.275,.031,sand).rotation.z=.73;
  }
 }
}
function nursery(g:T.Group){
 const {teal,turquoise,cream:stone}=palette;
 plinth(g,1.96,.96,.5);
 slab(g,.5,.476,-.033,1.78,.76,.712,palette.clay);
 const entry=new T.Group();entry.position.z=-.064;entry.scale.set(1.35,1.11,1);g.add(entry);arch(entry);
 for(const x of [-.378,.453,1.378]){
  slab(g,x,.46,.399,.091,.761,.098,stone);
  slab(g,x,.184,.399,.135,.164,.14,palette.roof);
 }
 for(const x of [.748,1.079])shutters(g,x,.333,turquoise);
 for(const x of [-.134,.283,.717,1.134]){
  const back=new T.Group();back.position.x=x;back.rotation.y=Math.PI;g.add(back);shutters(back,0,.398,teal);
 }
 for(let i=0;i<11;i++)slab(g,.5+(i-5)*.17,.736,.4,.17,.084,.172,i%2?stone:turquoise).rotation.x=.24;
 slab(g,.5,.814,.416,1.894,.07,.12,teal);
 coping(g,teal,1,2);
 for(let i=0;i<6;i++)for(let j=-1;j<=1;j++){
  slab(g,.5+(i-2.5)*.314,.989,j*.299,.302,.022,.289,j===0?stone:i%2?teal:turquoise);
 }
}

export const walled=(kind:Block['kind'])=>hasDirectionalEntrance(kind)||kind==='heat';
export function vigas(g:T.Group,kind:Block['kind']){
 const [w,,d]=blockSize(kind);
 for(const x of [-.437,w-.563])for(let bay=0;bay<d;bay++)for(const z of [-.25,0,.25]){
  const y=kind==='glazer'||kind==='study'?.661:.793;
  part(g,cyl,x,y,bay+z,.031,.114,.031,mesquite).rotation.z=Math.PI/2;
 }
}
export function plaster(g:T.Group,b:Block){
 // Seven sun-baked shades share the material cache; never recolor a prototype.
 const tint=1+.01*(Math.floor(tileNoise(b,b.y+5)*7)-3);
 for(const mesh of g.children)if(mesh instanceof T.Mesh&&(mesh.material===mat(palette.adobe)||mesh.material===mat(palette.clay))){
  mesh.material=mat(mesh.material.color.clone().multiplyScalar(tint).getHex());
 }
}
function wallTie(door:boolean){
 const g=new T.Group();
 if(!door){
  slab(g,0,.027,0,.942,.078,.156,palette.grout);
  slab(g,0,.084,0,.914,.042,.174,palette.roof);
  slab(g,0,.474,0,.875,.776,.244,palette.adobe);
 }
 // Narrow plaster piers leave the center open on a doorway edge.
 for(const x of [-.404,.404])slab(g,x,.474,0,.094,.792,.156,palette.roof);
 slab(g,0,.887,0,.93,.102,.135,palette.roof);
 slab(g,0,.954,0,.958,.058,.074,palette.grout);
 slab(g,0,.99,0,.96,.02,.04,palette.cream);
 batch(g);return g;
}
const ties=[wallTie(false),wallTie(true)];
export function joinWalls(objects:T.Group,blocks:Block[],floor:number){
 // Match one storey at a time so a terrace neighbor can meet just the upper
 // gallery and the cutaway can never leave floating second-storey seams.
 const walls=new Map<string,{b:Block,p:Pos}>();
 for(const b of blocks)if(!b.site&&walled(b.kind)){
  for(const p of occupiedCells(b))if(isVisibleAtCutaway(p.y,floor))walls.set(key(p),{b,p});
 }
 for(const {b,p} of walls.values())for(const {dx,dz} of [FACINGS[1],FACINGS[2]]){
  const q={x:p.x+dx,y:p.y,z:p.z+dz},other=walls.get(key(q))?.b;
  if(!other||other===b)continue;
  const door=hasDirectionalEntrance(b.kind)&&key(entranceTile(b))===key(q)||
             hasDirectionalEntrance(other.kind)&&key(entranceTile(other))===key(p);
  const tie=ties[door?1:0].clone();
  tie.position.set(p.x+dx*.5,p.y,p.z+dz*.5);tie.rotation.y=dx*Math.PI/2;objects.add(tie);
 }
}
export type ModelKind=Exclude<Block['kind'],'farm'|'orchard'|'brush'|'pit'>|'colonyCenter';
export function model(kind:ModelKind){
 const g=new T.Group();
 if(kind==='woodpost'){brushwoodPost(g);return g;}
 if(kind==='windmill'){windmill(g);return g;}
 if(kind==='shaft'){driveShaft(g);return g;}
 if(kind==='mill'){brickPress(g);return g;}
 if(kind==='pump'){waterPump(g);return g;}
 if(kind==='hall'){terraceHall(g);return g;}
 if(kind==='courtyard'){courtyardHome(g);return g;}
 if(kind==='windcatcher'){windcatcher(g);return g;}
 if(kind==='charburner'){charcoalClamp(g);return g;}
 if(kind==='mirror'){solarMirror(g);return g;}
 if(kind==='stairs'){
  const run=1/TREADS;
  for(let i=0;i<TREADS;i++){
   const h=(i+1)/TREADS,z=.5-(i+.5)*run;
   slab(g,0,h/2,z,.76,h,run+.003,i%2?palette.adobe:palette.clay);
   slab(g,0,h-.014,z+.054,.8,.028,.024,palette.cream);
  }
  // High and low sills deliberately use different finishes.
  slab(g,0,.013,.471,.8,.026,.057,palette.roof);
  slab(g,0,.982,-.47,.85,.036,.059,palette.teal);
  for(const x of [-.405,.405]){
   for(let i=0;i<4;i++)slab(g,x,.197+i*.25,.434-i*.25,.045,.245,.045,mesquite);
   const rail=slab(g,x,.657,-.003,.048,.051,1.32,timber);rail.rotation.x=.79;
  }
  return g;
 }
 if(kind==='awning'){
  struts(g,timber);
  for(let i=0;i<7;i++)slab(g,.12*(i-3),.735+Math.abs(i-3)*.011,0,.123,.035,.94,i%2?palette.roof:0xa3a67c);
  for(const x of [-.431,.431])slab(g,x,.765,0,.024,.08,.965,palette.cream);
  slab(g,0,.712,.471,.91,.094,.026,palette.teal);
  for(let i=0;i<5;i++)slab(g,(i-2)*.163,.677,.487,.029,.038,.013,palette.cream);
  return g;
 }
 if(kind==='rack'){
  const yard=new T.Group();yard.position.x=.5;g.add(yard);
  soilBed(yard,.97,.48,0xb67b50);
  for(const x of [-.75,-.25,.25,.75]){
   for(const z of [-.29,.29])slab(yard,x,.071,z,.076,.139,.076,mesquite);
   slab(yard,x,.139,0,.074,.063,.754,mesquite);
  }
  for(let i=0;i<9;i++)slab(yard,0,.19,(i-4)*.09,1.76,.044,.071,i%3?timber:0xa97449);
  for(const x of [-.87,.87])slab(yard,x,.21,0,.037,.064,.805,mesquite);
  return g;
 }
 if(kind==='cistern'){
  const tank=new T.Group();tank.position.set(.5,0,.5);g.add(tank);
  part(tank,cyl,0,.079,0,.98,.18,.98,palette.grout);
  part(tank,cyl,0,.173,0,.81,.018,.81,0x764939);
  // Inner apothem .72; the dodecagonal water surface meets all twelve walls.
  for(let i=0;i<12;i++){
   const panel=new T.Group();panel.rotation.y=(i+.5)*Math.PI/6;tank.add(panel);
   slab(panel,0,.435,.797,.47,.54,.154,i%2?palette.clay:palette.adobe);
   slab(panel,0,.62,.875,.48,.088,.03,palette.teal);
   slab(panel,0,.741,.815,.498,.078,.211,i%3?palette.cream:palette.roof);
   if(i%2===1){
    slab(panel,0,.32,.899,.22,.47,.136,palette.roof);
    slab(panel,0,.565,.898,.24,.072,.151,palette.cream);
    slab(panel,0,.205,.91,.271,.166,.166,palette.grout);
   }
  }
  // Graduated sight glass faces the approach, readable even at low water.
  slab(tank,0,.458,.923,.158,.57,.064,palette.cream);
  slab(tank,0,.458,.957,.096,.534,.012,palette.dark);
  for(let i=1;i<4;i++)slab(tank,.073,.19+i*.133,.967,.054,.016,.009,palette.cream);
  return g;
 }
 if(kind==='intake'){
  plinth(g,1.94,.94,.5);
  slab(g,.5,.091,0,1.355,.04,.86,mesquite);
  for(const x of [-.135,1.135]){
   slab(g,x,.18,0,.09,.20,.86,palette.clay);
   for(let i=-1;i<=1;i++)slab(g,x,.29,i*.28,.105,.055,.272,i?palette.cream:palette.grout);
  }
  for(const z of [-.38,.38]){
   slab(g,.5,.18,z,1.18,.2,.10,palette.brick);
   for(let i=0;i<4;i++)slab(g,.5+(i-1.5)*.295,.29,z,.285,.055,.105,palette.cream);
  }
  for(const x of [-.32,1.32])for(let i=0;i<4;i++)slab(g,x,.115,(i-1.5)*.22,.26,.07,.214,i%2?palette.grout:palette.roof);
  // One cantilever per bank tile, both facing the river (+Z).
  for(const x of [0,1]){
   for(const dx of [-.079,.079]){
    slab(g,x+dx,.505,.36,.058,.414,.07,mesquite);
    slab(g,x+dx,.606,.36,.064,.052,.079,palette.teal);
   }
   part(g,cyl,x,.69,.36,.037,.25,.037,palette.cream).rotation.z=Math.PI/2;
   slab(g,x,.686,.34,.07,.072,1.1,timber).rotation.x=-.18;
   part(g,rock,x,.59,-.18,.098,.097,.118,palette.grout);
   // The dipper hangs 13 cm into live water, clear of the exposed bed in drought.
   part(g,cyl,x,.33,.85,.016,.92,.016,palette.cream);
   part(g,cyl,x,-.24,.85,.105,.22,.105,palette.brick);
   part(g,cyl,x,-.137,.85,.117,.042,.117,palette.teal);
   part(g,cyl,x,-.113,.85,.084,.009,.084,palette.dark);
   part(g,cyl,x,-.303,.85,.109,.028,.109,palette.cream);
  }
  return g;
 }
 if(kind==='pillar'){
  // Fluted sandstone shaft, with stepped shoes and a full-tile bearing plate.
  const course=(y:number,h:number,w:number,c:number)=>slab(g,0,y,0,w,h,w,c);
  plinth(g,.66);
  course(.132,.084,.55,palette.roof);
  course(.204,.06,.45,palette.cream);
  course(.478,.5,.336,palette.clay);
  for(const x of [-.153,.153])for(const z of [-.153,.153])slab(g,x,.478,z,.079,.49,.079,palette.grout);
  for(const y of [.26,.69])course(y,.037,.403,palette.brick);
  course(.747,.074,.47,palette.cream);
  course(.821,.075,.61,palette.clay);
  course(.887,.06,.78,palette.roof);
  course(.958,.084,.996,palette.cream);
  return g;
 }
 if(kind==='bridge'){
  // A shallow stepped arch on each side, clear of the street below.
  for(const side of [-1,1]){
   const x=side*.395;
   slab(g,x,.906,0,.113,.067,1,mesquite);
   for(const end of [-1,1]){
    slab(g,x,.847,end*.348,.134,.058,.304,palette.roof);
    slab(g,x,.802,end*.424,.155,.044,.152,palette.clay);
   }
   for(let i=-1;i<=1;i++)slab(g,side*.461,.966,i/3,.078,.068,.326,palette.brick);
  }
  slab(g,0,.938,0,.88,.064,1,palette.grout);
  for(let i=0;i<4;i++)slab(g,0,.985,(i-1.5)*.25,.844,.03,.243,i%2?palette.cream:palette.roof);
  return g;
 }
 if(kind==='deck'){
  for(const x of [-.32,.32])for(const z of [-.32,.32])slab(g,x,.47,z,.14,.94,.14,timber);
  for(const z of [-.36,.36])slab(g,0,.84,z,.87,.13,.12,mesquite);
  // Batch the canopy separately from the cedar posts for cutaway transparency.
  slab(g,0,.939,0,.96,.082,.95,mesquite);
  for(let i=0;i<5;i++)slab(g,(i-2)*.184,.99,0,.168,.02,.935,i%2?wood(0xc59968):wood(0xb48559));
  return g;
 }
 if(kind==='heat'){
  plinth(g,.93,.91);
  slab(g,0,.48,0,.87,.78,.84,palette.brick);
  for(let y=0;y<5;y++)for(let i=0;i<4;i++)slab(g,(i-1.5)*.205,.105+y*.169,.417,.193,.131,.037,(i+y)%2?palette.adobe:palette.clay);
  coping(g,palette.adobe);
  // Three recessed thermal flues, below the walkable coping. Keep the
  // inserts together through batching so they cost one draw per Sun wall.
  for(const z of [-.38,.38])slab(g,0,.989,z,.88,.022,.12,palette.roof);
  for(const x of [-.37,-.13,.13,.37])slab(g,x,.989,0,Math.abs(x)>.2?.14:.18,.022,.64,palette.roof);
  for(const x of [-.26,0,.26]){
   slab(g,x,.983,0,.08,.01,.64,palette.dark).material=ventStone;
   slab(g,x,.954,.482,.156,.043,.012,palette.brick);
   slab(g,x,.954,.489,.12,.023,.006,palette.dark).material=ventStone;
  }
  for(const y of [.19,.528])slab(g,0,y,.422,.76,.031,.008,palette.dark).material=ventStone;
  return g;
 }
 if(kind==='colonyCenter'||kind==='depot'){storehouse(g,kind==='colonyCenter');return g;}
 if(kind==='study'||kind==='glazer'||kind==='kiln'){workshop(g,kind);return g;}
 if(kind==='nursery'){nursery(g);return g;}
 plinth(g,.92);
 slab(g,0,.48,0,.779,.82,.779,palette.adobe);bricks(g);
 for(const x of [-.42,.42])for(const z of [-.42,.42])slab(g,x,.503,z,.075,.82,.075,palette.roof);
 arch(g);coping(g,palette.grout);
 for(const side of [1,2,3])shutters(facade(g,side,1),0,.415,palette.teal);
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)slab(g,i*.298,.989,j*.298,.288,.022,.288,(i+j)%2?0xcfaa81:palette.roof);
 for(const x of [-.31,0,.31])slab(g,x,.78,0,.052,.052,.952,mesquite);
 return g;
}

// World-aligned channels have just 15 possible opening masks. Bake the dry
// masonry and the independently scaled water once per mask, not per rebuild.
const channels=new Map<number,{stone:T.Group,water:T.Group}>();
function channelModel(open:boolean[]){
 const mask=open.reduce((bits,on,i)=>on?bits|1<<i:bits,0);
 const cached=channels.get(mask);if(cached)return cached;
 const g=new T.Group(),water=new T.Group();
 for(const z of [-.31,.27]){
  plinth(g,.69,.19,0,z);
  slab(g,0,.147,z,.44,.15,.13,palette.roof);
  for(const side of [-1,1])slab(g,side*.235,.18,z,.114,.24,.126,palette.clay).rotation.z=-side*.65;
  slab(g,0,.286,z,.77,.068,.174,palette.cream);
 }
 slab(g,0,.352,0,.7,.08,.7,palette.brick);
 slab(g,0,.398,0,.42,.024,.42,palette.jade);
 slab(water,0,.5,0,.42,1,.42,palette.water,0x06252b).castShadow=false;
 for(const [f,{dx,dz}] of FACINGS.entries()){
  const edge=pivot(g,0,0,0);edge.rotation.y=Math.atan2(dx,dz);
  // A square corner post joins the coping of either neighboring wall.
  slab(edge,.28,.475,.28,.14,.19,.14,palette.clay);
  slab(edge,.28,.595,.28,.14,.05,.14,palette.cream);
  if(!open[f]){
   slab(edge,0,.475,.28,.42,.19,.14,palette.clay);
   slab(edge,0,.595,.28,.42,.05,.14,palette.roof);
   continue;
  }
  slab(edge,0,.352,.425,.7,.08,.15,palette.brick);
  slab(edge,0,.398,.355,.42,.024,.29,palette.jade);
  for(const side of [-1,1]){
   slab(edge,side*.28,.475,.425,.14,.19,.15,palette.clay);
   slab(edge,side*.28,.595,.425,.14,.05,.15,palette.cream);
  }
  slab(water,dx*.355,.5,dz*.355,dx?.29:.42,1,dz?.29:.42,palette.water,0x06252b).castShadow=false;
 }
 batch(g);batch(water);
 const model={stone:g,water};channels.set(mask,model);return model;
}
// The cistern is round and spans two cells: reach over its curved parapet,
// rather than stopping at the square tile boundary. Local +Z faces the tank.
function sluiceModel(){
 const g=new T.Group();
 slab(g,0,.774,.708,.31,.085,.744,palette.cream);
 for(const x of [-.134,.134]){
  slab(g,x,.842,.708,.05,.077,.744,bronze);
  slab(g,x,.646,.451,.068,.21,.108,palette.roof);
 }
 slab(g,0,.778,.339,.355,.097,.056,bronze);
 batch(g);return g;
}
const sluice=sluiceModel();
export type Sluice={ribbon:T.Group,tank:string};
export function aqueductPiece(bs:Block[],b:Block,level:number){
 const {open,cisternSides}=aqueductConnections(bs,b),model=channelModel(open);
 const group=model.stone.clone(),sluices:Sluice[]=[];
 for(const [f,{dx,dz}] of FACINGS.entries())if(cisternSides[f]){
  const near={x:b.x+dx,y:b.y,z:b.z+dz};
  const same=lookup(bs,near),tank=same?.kind==='cistern'&&!same.site?same:lookup(bs,{...near,y:b.y+1});
  if(!tank||!isVisibleAtCutaway(tank.y,level))continue;
  const rise=tank.y-b.y,edge=pivot(group,0,rise,0);edge.rotation.y=Math.atan2(dx,dz);
  edge.add(sluice.clone());
  const ribbon=pivot(edge,0,0,0);
  slab(ribbon,0,.836,.693,.213,.025,.76,palette.water,0x06252b).castShadow=false;
  slab(ribbon,0,.626-rise/2,.304,.196,.434+rise,.035,palette.water,0x06252b).castShadow=false;
  ribbon.visible=false;sluices.push({ribbon,tank:key(tank)});
 }
 return {group,water:model.water,open,sluices};
}
