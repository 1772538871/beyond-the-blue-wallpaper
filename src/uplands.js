import * as T from './three.module.js'
import { terrainHeight } from './route.js'

// The mill sits just below the first shelf of limestone. All heights along
// the brook, the gravel banks and the approach are sampled on the final mesh.
const sin=Math.sin, cos=Math.cos, PI=Math.PI
const course=z=>-1089.5+1.5*sin((z-244)*.169)
const width=z=>1.44+.135*sin(z*.73)+.17*cos(z*.45)+.08*sin(z*1.7)
const trail=x=>235+1.85*sin((x+1095)*.337)+.06*(x+1095)
const deck=x=>105.26-.057*(x+1091)**2+.17*(x+1091)
export function millFloor(x,z,eye){
  if(x< -1121||x> -1068||z<206||z>271)return -99
  // A low approach to the porch stops at the wall, never on the roof.
  // From above, the pitched roof and the chimney both support the camera.
  if(eye&&eye.y<112.04&&x> -1091.8&&x< -1079&&z>239&&z<249){
    const avoid=(a,b,c,d)=>{
      const gap=Math.min(x-a,b-x,z-c,d-z)
      if(gap<=0)return
      if(gap===z-c)z=c
      else if(gap===d-z)z=d
      else if(gap===x-a)x=a
      else x=b
    }
    avoid(-1091.58,-1087.74,240.86,246.36)
    avoid(-1088.02,-1079.98,240.02,247.97)
    eye.x=x
    eye.z=z
  }
  const dx=Math.abs(x+1084)
  if((!eye||eye.y>=112.04)&&z>=239.49&&z<248.53&&dx<4.5){
    if(Math.abs(x+1085.64)<.65&&Math.abs(z-245.76)<.66)return 117.29
    return 116.43-dx*.86
  }
  const dz=Math.abs(z-243.6)
  if(Math.abs(x+1089.46)<.66&&dz<2.44)return 109.32+Math.sqrt(2.44**2-dz**2)
  if(Math.abs(x+1090.1)<1.34&&dz<.21)return 109.52
  if(Math.abs(z-235)<=1.075){
    if(x>=-1095&&x<=-1087)return deck(x)+.076
    if(x< -1095&&x> -1098.18)return 103.605+.212*Math.round((x+1095.149)/.313)
    if(x> -1087&&x< -1084)return 105.38+.191*Math.round((x+1086.74)/.495)
  }
  if(x> -1086.03&&x< -1083.93&&z>=236.075&&z<239)return 106.45+.208*Math.round((z-236.2)/.226)
  if(x> -1086.69&&x< -1082.17&&z>=239&&z<240.38)return 108.994
  if(z>=211&&z<=263&&Math.abs(x-course(z))<width(z)+.16)return waterY(z)+.025
  return -99
}
export function wildReserve(x,z,margin=0){
  if(x< -1121||x> -1068||z<206||z>271)return false
  if(margin>1&&((x+1089)/15)**2+((z-240)/15)**2<1)return true
  if(z>211-margin&&z<265+margin&&Math.abs(x-course(z))<width(z)+.01+margin)return true
  if(x> -1088-margin&&x< -1080+margin&&z>238.5-margin&&z<248.1+margin)return true
  if(x> -1086.7-margin&&x< -1083.7+margin&&z>233.8-margin&&z<240+margin)return true
  return x< -1085.4+margin&&x> -1116-margin&&Math.abs(z-(x> -1098?235:trail(x)))<1.03+margin
}

const point=(x,y,z)=>new T.Vector3(x,y,z)
const axis=point(0,1,0)
const cube=new T.BoxGeometry(), spindle=new T.CylinderGeometry(.50,.50,1,12)
const stone=new T.SphereGeometry(.5,7,4), petal=new T.OctahedronGeometry(.5)
// Weathered, asymmetrical rocks with a flatter upper shelf, not spheres.
{
  const p=stone.attributes.position
  for(let j=0;j<p.count;j++){
    const x=p.getX(j), y=p.getY(j), z=p.getZ(j)
    const f=1+.113*sin(x*15+y*11+z*6)+.079*sin(z*17-y*9)
    p.setXYZ(j,x*f+.19*y,y>0?Math.min(.38,y*f*1.12):y,z*f)
  }
  stone.computeVertexNormals()
}
const soot=0x3b4651, plank=0xb17b53, cedar=0x865337, chestnut=0x593d32, endgrain=0xd19966
const ecru=0xffefc9, blue=0x396585, green=0x41827d, copper=0xcc623b, tile=0xa4402c
const rockPalette=[0x9b9080,0x8c8475,0x777777,0x878888,0x8e9392,0x6e7a82,0xada494]
const planks=[plank,0xa96c46,0x94603a,0xbb7b46,0xb26e43,0xae7d4e,0xa0704a]
const colors=[0xf5eacf,0xffbc41,0xff9265,0xed4e59,0xf8d6e0]

function solids(mat,origin=point(0,0,0)){
  const xyz=[], shade=[], nrm=[], index=[]
  const m=new T.Matrix4(), normal=new T.Matrix3(), q=new T.Quaternion()
  const p=new T.Vector3(), c=new T.Color()
  function add(x,y,z,w,h,d,color,rx=0,ry=0,rz=0,shape=cube){
    let start=xyz.length/3
    if(rx?.isQuaternion) q.copy(rx)
    else q.setFromEuler(new T.Euler(rx,ry,rz,'YXZ'))
    m.compose(point(x,y,z),q,point(w,h,d))
    normal.getNormalMatrix(m)
    c.setHex(color)
    const {position,normal:n}=shape.attributes
    for(let i=0;i<position.count;i++){
      p.fromBufferAttribute(position,i).applyMatrix4(m)
      xyz.push(p.x,p.y,p.z)
      const f=shape===stone?.81+.54*position.getY(i):.93+.15*position.getY(i)
      shade.push(c.r*f,c.g*f,c.b*f)
      p.fromBufferAttribute(n,i).applyNormalMatrix(normal)
      nrm.push(p.x,p.y,p.z)
    }
    if(shape.index)for(const i of shape.index.array)index.push(i+start)
    else for(let i=0;i<position.count;i++)index.push(i+start)
  }
  add.beam=(a,b,w,color,d=w,shape=cube)=>{
    const u=b.clone().sub(a), h=u.length(), mid=a.clone().lerp(b,.5)
    add(mid.x,mid.y,mid.z,w,h,d,color,q.setFromUnitVectors(axis,u.normalize()),0,0,shape)
  }
  add.mesh=(parent,cast=true)=>{
    const geo=new T.BufferGeometry()
    for(const [key,a] of [['position',xyz],['normal',nrm],['color',shade]])geo.setAttribute(key,new T.Float32BufferAttribute(a,3))
    geo.setIndex(index)
    const mesh=new T.Mesh(geo,mat)
    mesh.position.copy(origin)
    mesh.castShadow=cast
    mesh.receiveShadow=true
    parent.add(mesh)
    return mesh
  }
  return add
}

function house(garden,detail,mat,r,pick){
  const origin=point(-1084,108.93,244)
  const put=solids(mat,origin), trim=solids(mat,origin)
  // Split stone plinth and a timber-framed flour mill.
  put(0,-1.68,0,7.39,3.33,7.19,0x6e726c)
  for(let row=0;row<8;row++){
    for(let j=0;j<10;j++){
      const k=-3.25+j*.71+(row%2)*.16
      for(const s of [-1,1]){
        trim(k,-row*.31-.17,3.61*s,.692,.30,.16,pick(rockPalette),0,r()*.1-.05)
        trim(3.70*s,-row*.31-.17,k,.19,.30,.692,pick(rockPalette),0,r()*.1-.05)
      }
    }
  }
  put(0,1.84,0,7.25,3.76,7.12,ecru)
  for(const s of [-1,1]){
    for(let j=0;j<=4;j++){
      put(-3.59+j*1.795,1.95,s*3.595,.16,3.95,.176,cedar)
      put(s*3.625,1.95,-3.49+j*1.745,.17,3.95,.16,cedar)
    }
    for(const y of [.06,.69,2.84,3.68]){
      put(0,y,s*3.59,7.4,.13,.19,chestnut)
      put(s*3.63,y,0,.18,.13,7.3,chestnut)
    }
    for(let k=0;k<4;k++){
      trim(0,.18+.14*k,s*3.584,7.17,.125,.069,pick(planks))
      trim(s*3.648,.18+.14*k,0,.091,.125,7.2,pick(planks))
    }
  }
  const pitch=.86
  const peak=7.21
  const l=Math.hypot(1,pitch)
  for(let j=0;j<17;j++){
    const h=j*.2
    put(0,3.80+h,0,Math.min(7.26,(peak-3.8-h)*2/pitch),.21,7.19,pick(planks))
  }
  for(const s of [-1,1]){
    const a=-s*Math.atan(pitch)
    put(s*2.205,peak-pitch*2.205,0,4.43*l,.28,8.92,tile,0,0,a)
    put(s*2.205,peak-pitch*2.205-.23,0,4.43*l,.19,9.02,cedar,0,0,a)
    put(s*4.43,peak-pitch*4.43-.09,0,.19,.29,9.05,chestnut)
    for(let j=0;j<23;j++){
      const z=(j-11)*.385
      trim(s*2.225,peak-pitch*2.225+.201,z,4.43*l,.067,.377,pick([0xcb5939,0xb45036,0xc66144,0xc2573e]),0,0,a)
      trim(s*2.213,peak-pitch*2.213+.251,z-.18,4.42*l,.044,.066,0xed956a,0,0,a)
    }
    for(let j=0;j<11;j++)trim(s*3.84,3.46,(j-5)*.82,.94,.18,.145,plank,0,0,a)
    for(const end of [-1,1]){
      put(s*2.2,peak-pitch*2.2,end*4.5,4.48*l,.22,.12,chestnut,0,0,a)
      trim(s*2.2,peak-pitch*2.2+.145,end*4.57,4.50*l,.054,.065,endgrain,0,0,a)
      put(s*1.83,4.65,end*3.605,.14,1.85,.18,chestnut)
      trim(s*1.4,4.46,end*3.71,1.8,.119,.11,endgrain,0,0,a)
      for(let j=0;j<4;j++){
        const x=s*(.38+j*1.02)
        trim(x,peak-pitch*Math.abs(x)-.44,end*3.95,.17,.21,.97,plank)
      }
    }
  }
  put(0,peak+.16,0,.28,.19,9.21,copper)
  put(-1.64,6.32,1.76,.94,2.63,.96,0xaf8d79)
  for(let j=0;j<9;j++)trim(-1.64,5.8+j*.24,1.76,.97,.229,.99,pick([0xa0826f,0xb99a82,0x897f76]))
  for(const s of [-1,1])trim(-1.64+s*.365,7.99,1.76,.12,.45,.91,0xab8b76)
  for(const y of [7.78,8.24])put(-1.64,y,1.76,1.19,.15,1.21,soot)
  const planter=(x,y,z,w,side)=>{
    const box=(a,b,c,l,h,d,tint,form)=>trim(x+(side?c:a),b+y,z+(side?a:c),side?d:l,h,side?l:d,tint,0,0,0,form)
    box(0,0,0,w,.21,.37,plank)
    box(0,.087,0,w+.054,.072,.406,chestnut)
    for(let j=0;j<16;j++){
      const dx=(r()-.5)*w,dy=.18+r()*.12,dz=.17*(r()-.5)
      box(dx,dy-.06,dz,.26,.19,.26,pick([0x457646,0x608b49,0x879c48]),petal)
      box(dx,dy+.043,dz,.117,.11,.12,pick(colors),petal)
    }
  }
  function window(x,y,z,yaw,w,h,shutters){
    const piece=(dx,dy,dz,l,b,d,c)=>trim(x+dx*cos(yaw)+sin(yaw)*dz,y+dy,z-sin(yaw)*dx+dz*cos(yaw),l,b,d,c,0,yaw)
    piece(0,0,0,w+.14,h+.16,.1,chestnut)
    piece(0,0,.06,w,h,.04,blue)
    piece(0,h*.23,.089,w,h*.47,.02,0x659396)
    for(const i of [-1,0,1]){
      piece(i*w*.48,0,.116,.047,h,.06,ecru)
      piece(0,i*h*.48,.12,w,.049,.062,ecru)
      if(shutters&&i){
        const dx=i*(w*.5+.231)
        piece(dx,0,.045,.31,h+.12,.082,green)
        for(let j=0;j<9;j++)piece(dx,h*(j-4)*.104,.092,.277,.039,.04,0x66a695)
      }
    }
    piece(0,-h*.5-.074,.09,w+.2,.088,.32,cedar)
    piece(0,h*.5+.092,.09,w+.26,.1,.32,plank)
  }
  for(const s of [-1,1]){
    window(0,4.82,3.65*s,s<0?PI:0,1.38,1.52,true)
    window(2.65,1.8,3.64*s,s<0?PI:0,1.21,1.43,false)
    window(-2.69,1.8,3.64*s,s<0?PI:0,1.21,1.43,false)
    for(const z of [-2.59,2.56])window(3.73*s,1.83,z,s*PI/2,1.04,1.38,false)
    for(const z of [-.87,.87])window(3.73,1.83,z,PI/2,1.06,1.38,false)
    for(const x of [-2.68,2.65])planter(x,.91,s*3.92,1.38,false)
    planter(s*3.98,.91,2.56,1.17,true)
  }
  put(-.915,1.31,-3.684,1.51,2.64,.17,chestnut)
  put(-.915,1.29,-3.79,1.33,2.51,.117,green)
  for(let k=0;k<7;k++)trim(-1.44+.175*k,.726,-3.854,.167,1.3,.049,0x467c76)
  window(-.91,1.95,-3.858,PI,.93,.82,false)
  trim(-.438,1.08,-3.92,.084,.27,.09,0xf6b955)
  // Narrow porch, railed attic balcony and an alpine geranium box.
  for(let i=0;i<14;i++)trim(-2.55+.32*i,-.016,-4.33,.311,.15,1.36,pick(planks))
  put(-.46,-1.57,-4.31,4.475,3.02,1.34,0x6a625b)
  for(let j=0;j<10;j++) {
    for(let k=0;k<7;k++)trim(-2.352+k*.632+.049*(j%2),-.238-.28*j,-4.998,.617,.268,.097,pick(rockPalette))
    for(const s of [-1,1])for(let k=0;k<3;k++)trim(-.46+s*2.237,-.238-.28*j,-4.76+.435*k,.103,.269,.42,pick(rockPalette))
  }
  for(const s of [-1,1]){
    put(s*1.25+(s<0?-.85:.0),1.8,-4.79,.15,3.62,.15,cedar)
    trim(s*1.05+(s<0?-.85:.0),3.3,-4.79,.77,.106,.12,endgrain,0,0,-s*.77)
    for(let k=0;k<4;k++)trim(s*1.26,4.04,-3.79-.33*k,.056,.87,.066,plank)
    trim(s*1.26,4.51,-4.25,.11,.115,1.11,endgrain)
  }
  put(-.43,3.577,-4.214,3.89,.18,1.49,chestnut)
  for(let k=0;k<15;k++)trim((k-7)*.176,4.064,-4.78,.073,.83,.076,plank)
  put(0,4.51,-4.78,2.72,.112,.119,endgrain)
  planter(0,4.19,-4.98,2.44,false)
  // Painted millstone sign and hanging lantern, fixed to the gallery joists.
  trim(.57,2.64,-4.93,.99,.097,.158,chestnut)
  for(const dx of [.29,.85])trim(dx,2.99,-4.93,.046,.79,.04,soot)
  trim(.57,2.18,-4.93,.94,.121,.94,cedar,PI/2,0,0,spindle)
  trim(.57,2.18,-5.002,.818,.034,.818,green,PI/2,0,0,spindle)
  trim(.57,2.171,-5.033,.038,.53,.02,0xfbcd76)
  for(const s of [-1,1])for(let j=0;j<3;j++)trim(.57+s*.087,2.088+j*.118,-5.047,.094,.23,.025,0xf7d089,0,0,-s*.70,stone)
  trim(-2.04,2.91,-4.94,.062,.79,.08,chestnut)
  trim(-2.04,2.55,-4.98,.333,.086,.33,soot)
  trim(-2.04,2.367,-4.98,.216,.33,.208,0xffcd66)
  trim(-2.04,2.188,-4.98,.301,.044,.282,soot)
  const barrel=(x,y,z)=>{
    trim(x,y+.385,z,.655,.762,.655,plank,0,0,0,spindle)
    for(const k of [.095,.59,.712])trim(x,y+k,z,.68,.055,.68,soot,0,0,0,spindle)
    trim(x,y+.767,z,.53,.016,.53,endgrain,0,0,0,spindle)
  }
  barrel(.633,.065,-4.412)
  barrel(-2.27,.065,-4.256)
  for(const s of [-1,1]){
    // Vines wind down from the sunlit edges of the geranium boxes.
    for(let j=0;j<32;j++){
      const dx=r()-.5, dy=.33+r()*(.63-Math.abs(dx))
      trim(s*2.65+dx,dy,-3.89,.188,.12,.105,pick([0x5f872d,0x418447,0x91af43]),r(),r(),r(),petal)
      if(j<11)trim(s*2.65+dx,dy,-3.957,.07,.09,.089,pick(colors),r(),r(),r(),petal)
    }
  }
  put.mesh(garden)
  trim.mesh(detail)
}

function millWheel(garden,mat){
  const origin=point(-1089.46,109.32,243.6)
  const put=solids(mat,origin)
  for(const side of [-1,1]){
    const x=.471*side
    put(x,0,0,.57,.23,.57,cedar,0,0,PI/2,spindle)
    for(let i=0;i<12;i++){
      const a=i*PI/6
      put(x,1.14*cos(a),1.14*sin(a),.118,2.05,.133,plank,a)
    }
    for(let i=0;i<36;i++){
      const a=i*PI/18
      put(x,2.183*cos(a),2.183*sin(a),.159,.251,.394,cedar,a)
      put(x+side*.088,2.167*cos(a),2.167*sin(a),.05,.052,.41,soot,a)
      put(x+side*.129,2.167*cos(a),2.167*sin(a),.056,.059,.059,endgrain,0,0,PI/2,spindle)
    }
  }
  for(let i=0;i<24;i++){
    const a=i*PI/12
    put(0,2.183*cos(a),2.183*sin(a),1.08,.45,.084,i%2?plank:0xa26f48,a+.13)
  }
  put(.16,0,0,.254,4.41,.254,chestnut,0,0,PI/2,spindle)
  put(-2.064,0,0,.29,.094,.29,soot,0,0,PI/2,spindle)
  const support=solids(mat,origin)
  support(-1.746,-1.4,0,.284,3.61,.28,chestnut)
  support(-1.746,.209,0,.49,.17,.51,cedar)
  for(const s of [-1,1])support.beam(point(-1.746,0,0),point(-1.746,-3.46,s*1.67),.17,cedar)
  support.mesh(garden)
  return put.mesh(garden)
}


// Indexed strip built in world coordinates, including stable stream UVs.
function strip(group,rows,cols,material,sample){
  const pos=[],rgb=[],uv=[],idx=[]
  for(let row=0;row<=rows;row++)for(let col=0;col<=cols;col++){
    const [x,y,z,c]=sample(row/rows,col/cols)
    pos.push(x,y,z)
    new T.Color(c).toArray(rgb,rgb.length)
    uv.push(col/cols,row/rows)
    if(row&&col){
      const d=row*(cols+1)+col,b=d-cols-1
      idx.push(b-1,d-1,b,b,d-1,d)
    }
  }
  const geo=new T.BufferGeometry()
  for(const [key,arr,n] of [['position',pos,3],['color',rgb,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(arr,n))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,material)
  group.add(mesh)
  mesh.receiveShadow=true
}
const waterY=z=>{
  const center=course(z)
  return terrainHeight(center,z)+.39+.038*sin(z*2.5)
}
function spring(garden,detail,mat,r,pick,tick,breeze,strength){
  const brook=new T.MeshLambertMaterial({side:T.DoubleSide})
  brook.onBeforeCompile=shader=>{
    shader.uniforms.millTime=tick
    shader.uniforms.millWind=strength
    if(breeze)shader.uniforms.millAir=breeze
    shader.vertexShader='varying vec2 flow; varying vec3 hillPos;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      flow=uv; hillPos=position;
      transformed.y+=.021*sin(19.*uv.x+190.*uv.y+3.5*millTime);
    `)
    shader.vertexShader='uniform float millTime;\n'+shader.vertexShader
    shader.fragmentShader=`
      uniform float millTime,millWind;
      ${breeze?'uniform sampler2D millAir;':''}
      varying vec2 flow;
      varying vec3 hillPos;
      float springhash(vec2 p){
        vec3 s=fract(p.xyx*vec3(.157,.103,.127));s+=dot(s,s.zxy+31.2);
        return fract((s.x+s.y)*s.z);
      }
      float current(vec2 p){
        vec2 q=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(springhash(q),springhash(q+vec2(1,0)),f.x),
        mix(springhash(q+vec2(0,1)),springhash(q+1.),f.x),f.y);
      }
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 p=vec2(flow.x*3.,flow.y*52.);
      float gust=${breeze?'texture2D(millAir,(hillPos.xz-vec2(6.,2.4)*millTime)/128.).r':'.5'}*millWind;
      vec2 q=p+vec2(.03*sin(p.y*4.+millTime*3.7),millTime*1.24);
      float c=current(q*vec2(7.,1.2));
      float eddy=current(q*vec2(1.6,3.7)+c*.66+vec2(.0,millTime*.49));
      float foam=current(q*vec2(16.,5.1)+eddy*1.76);
      float edge=smoothstep(.25,.47,abs(flow.x-.5)+.19*(c-.5));
      float blue=current(p*1.46+.17*eddy);
      float mill=1.-smoothstep(.4,2.1,length((hillPos.xz-vec2(-1089.53,242.7))*vec2(1.7,1.)));
      float spray=smoothstep(.65,.91,c*.43+foam*.57+.18*edge+.18*mill);
      float light=smoothstep(.725,.907,current(q*vec2(2.,10.6)+.87*c+.34*foam)+.096*gust);
      vec3 water=mix(vec3(.012,.088,.121),vec3(.095,.461,.43),blue*.6+c*.32+.18*eddy);
      water=mix(water,vec3(.32,.665,.683),.59*smoothstep(.35,.86,eddy));
      water*=1.-.39*edge-.18*mill;
      diffuseColor.rgb=mix(water,vec3(.94,1.06,1.15),min(1.,.91*spray+.53*light));
    `)
  }
  const bank=solids(mat),bits=solids(mat)
  strip(garden,232,9,brook,(v,u)=>{
    const z=211+52*v,x=course(z)+(u*2-1)*width(z)
    return [x,waterY(z),z,0xffffff]
  })
  for(const sign of [-1,1]){
    strip(garden,202,4,mat,(v,u)=>{
      const z=211+52*v, k=sign<0?1-u:u
      const x=course(z)+sign*(width(z)-.46+1.67*k)
      const y=waterY(z),bed=terrainHeight(x,z)
      const crest=Math.max(bed+.06,y+.17+.06*cos(z*8))
      const dy=[y-.29,crest,crest-.082,(crest+bed)*.5-.055,bed-.24][k*4]
      return [x,dy,z,[0x50685e,0x767e6f,0x9b966d,0x82934d,0x789745][k*4]]
    })
    for(let i=0;i<117;i++){
      const z=211+i*.445+.2*r(),x=course(z)+sign*(width(z)+r()*.55-.30)
      const s=.37+r()**1.53*.99,y=Math.max(waterY(z)+.01,terrainHeight(x,z))
      bank(x,y,z,s,s*(.64+r()*.55),s*(.91+r()*.78),pick(rockPalette),.47*r(),r()*2,.47*r(),stone)
      if(r()<.32)bank(x+.1,y+s*.26,z+.04,s*.81,s*.36,s*.71,pick([0x668038,0x7b953f,0x9f9f46]),.17,r(),.19,stone)
      if(i%3===0){
        for(let j=0;j<9;j++){
          const xx=x+sign*(.39+r()*.49),zz=z+(r()-.5)*.78
          const yy=Math.max(waterY(zz)+.08,terrainHeight(xx,zz))
          bits(xx,yy+.075,zz,.112,.39+.38*r(),.107,pick([0x528338,0x81a43a,0x91ac5d]),r()*1.1-.5,r(),r()-.5,petal)
        }
      }
    }
    for(let i=0;i<159;i++){
      const z=211+52*r(),x=course(z)+sign*(width(z)-.17-r()*.75)
      const s=.1+.37*r()
      bits(x,waterY(z)-.055,z,s,s*.86,s*1.26,pick(rockPalette),r(),r(),r(),petal)
    }
  }
  for(const z of [211,263])for(let j=0;j<24;j++){
    const x=course(z)+r()*4-2, zz=z+r()*2.2-1, k=1.14+r()*1.45
    bank(x,terrainHeight(x,zz)+.04,zz,k,k*.88,k,pick(rockPalette),.44*r(),r()*3,.33*r(),stone)
  }
  bank.mesh(garden)
  bits.mesh(detail)
}

function bridge(garden,detail,mat,r,pick){
  const b=solids(mat),d=solids(mat)
  for(let i=0;i<28;i++){
    const x=-1095+(i+.5)*8/28
    const a=Math.atan(.17-.114*(x+1091))
    b(x,deck(x),235,.284/Math.cos(a),.126,2.09,pick(planks),0,0,a)
    for(const rail of [-1,1])d(x,deck(x)+.064,235+rail*.85,.047,.023,.047,soot,0,0,a,spindle)
  }
  for(const s of [-1,1]){
    const z=235+.898*s
    for(let i=0;i<7;i++){
      const x=-1095.06+i*1.35,y=deck(x),bottom=Math.min(y-.26,terrainHeight(x,z)-.27)
      b(x,(y+1.07+bottom)/2,z,.148,y+1.07-bottom,.148,cedar)
      d(x,y+.989,z,.165,.12,.165,soot)
      b(x,y+1.093,z,.178,.063,.178,endgrain)
      if(i===6)continue
      const xx=x+1.35,yy=deck(xx)
      for(const h of [-.194,.503,.902]){
        b.beam(point(x,y+h,z),point(xx,yy+h,z),h<0?.29:.083,h<0?chestnut:plank,.123)
      }
    }
  }
  // Flight with a landing turning from the bridge towards the door.
  for(let k=0;k<6;k++){
    const x=-1086.74+k*.495
    const y=105.32+.191*k
    b(x,y-.61,235,.495,1.22,2.14,0x706b61)
    b(x,y,235,.493,.103,2.18,pick(rockPalette))
    for(const side of [-1,1])d(x,y-.176,235+side*1.074,.481,.243,.091,pick(rockPalette))
  }
  for(let k=0;k<10;k++){
    const x=-1095.149-k*.313, y=103.54-k*.212
    b(x,y-.97,235,.318,1.94,2.1,0x746d62)
    b(x,y,235,.305,.129,2.22,pick(rockPalette))
    for(const s of [-1,1]){
      if(k%3===0)b(x,y+.373,235+s*.95,.119,1.01,.11,cedar)
      if(k===0)b.beam(point(x,y+.82,235+s*.95),point(x-2.82,102.45,235+s*.95),.118,plank)
    }
  }
  for(let j=0;j<13;j++){
    const z=236.2+j*.226
    const y=106.38+j*.208
    b(-1084.97,y-1.47,z,1.971,2.94,.235,0x696662)
    b(-1084.97,y,z,2.05,.13,.232,pick(rockPalette))
    for(const s of [-1,1]){
      for(let v=0;v<10;v++){
        if(y-v*.298<terrainHeight(-1084.97+s,z)-.05)break
        d(-1084.97+s*.991,y-.216-v*.298,z,.076,.284,.216,pick(rockPalette))
      }
      if(j%4===0){
        b(-1084.97+s*.92,y+.387,z,.105,.997,.109,cedar)
        b(-1084.97+s*.92,y+.884,z,.148,.07,.15,endgrain)
      }
      if(j===0)b.beam(point(-1084.97+s*.92,107.2,236.2),point(-1084.97+s*.92,109.69,238.92),.09,plank)
    }
  }
  // A sloping timber cradle follows the rise of the bank beneath the logs.
  for(const x of [-1087.04,-1086.22]){
    d.beam(point(x,105.865,237.04),point(x,106.251,238.78),.21,chestnut)
    for(const z of [237.079,238.67]) {
      d(x,105.49,z,.168,1.87,.157,cedar)
      d(x,106.394,z,.209,.137,.196,endgrain)
    }
  }
  for(let j=0;j<3;j++)for(let k=0;k<5-j;k++){
    const z=237.237+k*.319+j*.15
    const x=-1086.59, y=106.168+(z-237.237)*.225+j*.297
    d(x,y,z,.342,1.22,.342,cedar,0,0,PI*.5,spindle)
    d(x-.621,y,z,.307,.019,.307,endgrain,0,0,PI*.5,spindle)
  }
  strip(garden,108,9,mat,(v,u)=>{
    const x=-1098-v*17,z=T.MathUtils.lerp(235,trail(x),T.MathUtils.smoothstep(v,0,.22))+(2*u-1)*(.98+.062*r())
    return [x,terrainHeight(x,z)+.048-.17*Math.abs(2*u-1)**9,z,pick([0xb4a278,0xc9b386,0xc5ae86,0xcebd9d])]
  })
  for(let j=0;j<=8;j++){
    const x=-1100-1.8*j,z=trail(x)+1.15
    const y=terrainHeight(x,z)
    b(x,y+.39,z,.137,1.14,.14,cedar,.02,r()*.31)
    if(j){
      const X=x+1.8,Z=trail(X)+1.15
      for(const k of [.32,.82])b.beam(point(x,y+k,z),point(X,terrainHeight(X,Z)+k,Z),.107,plank)
    }
  }
  b.mesh(garden)
  d.mesh(detail)
}

export function createUplands(scene,breeze){
  const garden=new T.Group(),detail=new T.Group()
  garden.name='Millbrook'
  garden.add(detail)
  const tick={value:0},strength={value:1}, amber={value:0}
  let wheel
  function plant(){
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    mat.onBeforeCompile=shader=>{
      shader.uniforms.millDusk=amber
      shader.vertexShader='varying vec3 millP;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        millP=position;
      `)
      shader.fragmentShader=`
        varying vec3 millP;
        uniform float millDusk;
        float millhash(vec2 p){
          vec3 a=fract(p.xyx*vec3(.1031,.173,.161));
          a+=dot(a,a.yzx+36.3);
          return fract((a.x+a.y)*a.z);
        }
        float stain(vec2 p){
          vec2 a=floor(p),s=fract(p);s=s*s*(3.-2.*s);
          return mix(mix(millhash(a),millhash(a+vec2(1,0)),s.x),
            mix(millhash(a+vec2(0,1)),millhash(a+1.),s.x),s.y);
        }
      `+shader.fragmentShader.replace('#include <color_fragment>',`
        #include <color_fragment>
        vec2 uvW=millP.xz+millP.y*vec2(.22,1.7);
        float mottling=stain(uvW*4.)-.5;
        float grain=stain(uvW*vec2(7.6,45.5)+mottling*1.5)-.5;
        float rock=stain(uvW*27.+mottling*1.11)-.5;
        float stonework=step(diffuseColor.r,diffuseColor.g*1.34);
        float taper=1.-smoothstep(24.,62.,1./gl_FragCoord.w);
        float glass=step(diffuseColor.r*1.73,diffuseColor.b)*step(.157,diffuseColor.b);
        diffuseColor.rgb*=1.+(.17*mottling+taper*mix(.20*grain,.23*rock,stonework))*(1.-glass);
        diffuseColor.rgb+=.029*glass*smoothstep(-.43,.35,mottling);
      `).replace('#include <opaque_fragment>',`
        outgoingLight=mix(outgoingLight,vec3(1.36,.604,.17)*(.93+.17*mottling),millDusk*.87*glass);
        #include <opaque_fragment>
      `)
    }
    let seed=98123
    const r=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
    const pick=items=>items[Math.floor(r()*items.length)]
    house(garden,detail,mat,r,pick)
    bridge(garden,detail,mat,r,pick)
    wheel=millWheel(garden,mat)
    spring(garden,detail,mat,r,pick,tick,breeze,strength)
    scene.add(garden)
  }
  const center=point(-1087,109,242)
  return {
    update(time,camera,dusk,wind=.82,altWind){
      const d2=center.distanceToSquared(camera.position)
      garden.visible=d2<485*485
      if(!garden.visible)return
      if(!wheel)plant()
      detail.visible=d2<121*121
      tick.value=time
      amber.value=dusk||0
      strength.value=typeof wind==='number'?wind:(altWind??.82)
      wheel.rotation.x=time*.31
    }
  }
}
