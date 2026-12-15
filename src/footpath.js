import * as T from './three.module.js'
import {terrainHeight as ground} from './route.js'

// A switchback on the east shoulder of the hollow behind Nagisa Station.
// Sample the actual terrain under each tread rather than the analytical hill.
const V=(x,y,z)=>new T.Vector3(x,y,z)
const radius=1.04, deck={x:-868.15,z:168.05,w:2.54,d:2.04,y:72.48}
const waypoints=[
 [-931.18,118.98],[-931.19,120.62],[-929.43,122.31],[-919.9,122.83],
 [-905.8,121.64],[-892.1,124.42],[-884.5,126.22],[-878.8,129.57],
 [-862.2,133.82],[-860.28,136.07],[-862.45,138.4],[-877.39,141.59],
 [-879.03,143.77],[-877.57,145.95],[-862.37,149.36],[-860.52,151.8],
 [-862.54,154.21],[-875.32,156.77],[-876.09,158.89],[-873.96,161.1],
 [-864.27,163.35],[-862.28,165.7],[-863.94,168.55],[-870.92,169.45],
 [-872.46,171.75],[-870.5,175.65],[-867.91,178.94],[-863.91,179.83]
]
const curve=new T.CatmullRomCurve3(waypoints.map(([x,z])=>V(x,0,z)))
curve.arcLengthDivisions=1800
const count=Math.ceil(curve.getLength()/.313)
const nodes=curve.getSpacedPoints(count)
export function walkNodes(){return nodes}
const grid=new Map()
const key=(x,z)=>Math.floor(x/4)*128+Math.floor(z/4)
for (let i=0;i<nodes.length;i++){
  const a=nodes[i],b=nodes[Math.min(count,i+1)],c=nodes[Math.max(0,i-1)]
  const d=b.clone().sub(c).normalize()
  a.nx=-d.z; a.nz=d.x
  for(let x=-8;x<=8;x+=4)for(let z=-8;z<=8;z+=4){
    const k=key(a.x+x,a.z+z)
    if(!grid.has(k))grid.set(k,[])
    grid.get(k).push(i)
  }
}
const nearby=(x,z)=> x< -938||x> -854||z<112||z>187 ? undefined : grid.get(key(x,z))
export function onPath(x,z,margin=0) {
  const rows=nearby(x,z)
  if(!rows)return false
  if(Math.abs(x-deck.x)<deck.w+.18+margin && Math.abs(z-deck.z)<deck.d+.18+margin)return true
  const r=(radius+.13+margin)**2
  for(const i of rows) {
    const p=nodes[i]
    if((x-p.x)**2+(z-p.z)**2<r)return true
  }
  return false
}
export function footLevel(x,z) {
  const rows=nearby(x,z)
  if(!rows)return -99
  let y=-99
  const level=Math.abs(x-deck.x)<deck.w+.06 && Math.abs(z-deck.z)<deck.d+.06?deck.y:-99
  let best=1.21**2
  for(const i of rows){
    const p=nodes[i],d=(p.x-x)**2+(p.z-z)**2
    if(d<best){best=d;y=p.y}
  }
  return Math.max(y,level)
}
function grade(){
  const rise=.193
  for(const p of nodes){
    p.y=-100
    for(const s of [-1.08,-.7,-.35,0,.35,.7,1.08])
      p.y=Math.max(p.y,ground(p.x+s*p.nx,p.z+s*p.nz)+.11)
    if(Math.abs(p.x-deck.x)<deck.w+.2&&Math.abs(p.z-deck.z)<deck.d+.2)
      p.y=Math.max(p.y,deck.y)
  }
  for(let i=count-1;i>=0;i--)nodes[i].y=Math.max(nodes[i].y,nodes[i+1].y-rise)
  for(let i=1;i<=count;i++)nodes[i].y=Math.max(nodes[i].y,nodes[i-1].y-rise)
  const ys=nodes.map(p=>p.y)
  for(let i=1;i<count;i++){
    let sm=0
    for(let k=-5;k<=5;k++)sm+=ys[Math.max(0,Math.min(i+k,count))]/11
    nodes[i].y=Math.max(ys[i],sm)
  }
  for(let i=count-8;i<=count;i++){
    const p=nodes[i]
    p.taper=T.MathUtils.smoothstep(i,count-9,count)
    p.y=T.MathUtils.lerp(p.y,ground(p.x,p.z)+.148,p.taper)
  }
}



// One batch per material. Reuse origin-relative stone coordinates for the
// mortar courses to wrap continuously around the hairpin bends.
const black=0x31363b, bronze=0x426669, oak=0x905733, honey=0xc28b52
const trim=0xd7bf98, shadow=0x66564b, red=0xbe3825, copper=0xd29b48
const basalt=0x636869, granite=0xa5a296, stone=0xbfb5a2, ivory=0xe4d3b2
const rail=0xac7048
const cube=new T.BoxGeometry(), pillar=new T.CylinderGeometry(.47,.50,1,14)
const cone=new T.CylinderGeometry(.13,.51,1,4,1,false,Math.PI/4)
const column=new T.CylinderGeometry(.49,.50,1,8)
const axis=V(0,1,0)
const col=new T.Color()
const tmp=V(0,0,0), q=new T.Quaternion(), transform=new T.Matrix4(), normalMat=new T.Matrix3()
class Batch {
  constructor(){this.xy=[];this.co=[];this.no=[];this.i=[];this.uv=[]}
  quad(a,b,c,d,tint,tex){
    const offset=this.xy.length/3
    const n=b.clone().sub(a).cross(c.clone().sub(a)).normalize()
    col.set(tint)
    for(const v of [a,b,c,d]){
      this.xy.push(v.x,v.y,v.z)
      this.no.push(n.x,n.y,n.z);this.co.push(col.r,col.g,col.b)
    }
    if(tex)this.uv.push(...tex)
    this.i.push(offset,offset+1,offset+2,offset,offset+2,offset+3)
  }
  add(shape,p,size,quat,tint){
    const k=this.xy.length/3
    transform.compose(p,quat,size)
    normalMat.getNormalMatrix(transform)
    col.set(tint)
    for(let i=0;i<shape.attributes.position.count;i++){
      tmp.fromBufferAttribute(shape.attributes.position,i).applyMatrix4(transform)
      this.xy.push(tmp.x,tmp.y,tmp.z)
      tmp.fromBufferAttribute(shape.attributes.normal,i).applyMatrix3(normalMat).normalize()
      this.no.push(tmp.x,tmp.y,tmp.z);this.co.push(col.r,col.g,col.b)
    }
    for(const i of shape.index.array)this.i.push(k+i)
  }
  at(x,y,z,w,h,d,tint,shape=cube,yaw=0) {
    this.add(shape,V(x,y,z),V(w,h,d),q.setFromAxisAngle(axis,yaw),tint)
  }
  link(a,b,w,tint,shape=cube) {
    const mid=a.clone().lerp(b,.5),dir=b.clone().sub(a)
    this.add(shape,mid,V(w,dir.length()+.01,w),q.setFromUnitVectors(axis,dir.normalize()),tint)
  }
  done(scene,mat,cast){
    const g=new T.BufferGeometry()
    for(const [k,a] of [['position',this.xy],['color',this.co],['normal',this.no]])g.setAttribute(k,new T.Float32BufferAttribute(a,3))
    if(this.uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    const mesh=new T.Mesh(g,mat)
    mesh.castShadow=cast;mesh.receiveShadow=true
    scene.add(mesh);return mesh
  }
}

function stonework(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=512
  const c=canvas.getContext('2d'),colours=['#9e9582','#b8a890','#ab9987','#989182','#c7b9a6','#938e80','#aaa794','#bbaf99']
  c.fillStyle='#665f54';c.fillRect(0,0,512,512)
  let seed=159
  const pick=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let r=0;r<14;r++){
    const y=512*r/14
    const x0=-pick()*42
    let a=x0
    for(let j=0;j<8;j++){
      const b=x0+(j+1)*64+(j===7?0:26*(pick()-.5))
      const tint=colours[Math.floor(pick()*colours.length)]
      for(const u of [0,512]){
        c.beginPath()
        c.moveTo(a+u+4,y+1);c.lineTo(b+u-4,y+.8)
        c.lineTo(b+u-1,y+6);c.lineTo(b+u-1,y+31);c.lineTo(b+u-4,y+35)
        c.lineTo(a+u+4,y+35);c.lineTo(a+u+1,y+32);c.lineTo(a+u+1,y+5);c.closePath()
        c.fillStyle=tint;c.fill()
        c.fillStyle='#fff5d93a';c.fillRect(a+u+4,y+1,b-a-8,2)
        c.fillStyle='#32283540';c.fillRect(a+u+3,y+32,b-a-6,3)
        c.fillStyle='#344a3b22';c.fillRect(b+u-4,y+4,3,26)
      }
      a=b
    }
  }
  for(let i=0;i<12000;i++){
    const r=pick()*4
    c.fillStyle=i%3?'#47473615':'#fffce530'
    c.fillRect(pick()*512,pick()*512,r,r*.55)
  }
  const map=new T.CanvasTexture(canvas)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=2
  return map
}


function cross(p,s,y=p.y) {
  const x=p.x+s*p.nx,z=p.z+s*p.nz
  if(p.taper) y+=p.taper*(ground(x,z)-ground(p.x,p.z))
  return V(x,y,z)
}
const towards=(a,b,t)=>a.clone().lerp(b,t)
function approach(base,wall,hardware,lit){
  const steps=[0xc0b5a2,0xc5bca7,0xb1aea3,0xb6af9e,0xbfb3a1,0xbeb8a5,0xb6ac98]
  for(let i=0;i<count;i++){
    const a=nodes[i],b=nodes[i+1],c=nodes[Math.min(i+2,count)]
    const y=Math.max(a.y,b.y),next=Math.max(b.y,c.y)
    const curb=.93
    const seam=.31*Math.sin(i*1.93)
    const span=(l,h,tint)=>{
      const start=cross(a,l,y),end=cross(a,h,y)
      const left=cross(b,l,y),right=cross(b,h,y)
      base.quad(start,end,right,left,tint)
    }
    span(-radius,-curb,trim); span(curb,radius,trim)
    span(-curb,seam,steps[(i*3+2)%7])
    span(seam,curb,steps[(i*5)%7])
    if(Math.abs(next-y)>.0008)
      base.quad(cross(b,-radius,y),cross(b,radius,y),cross(b,radius,next),cross(b,-radius,next),granite)
    if(i%2===0||Math.abs(y-next)>.058){
      const v=cross(b,-radius,y+.002),w=cross(b,radius,y+.002)
      const k=Math.abs(y-next)>.05?.06:.027
      hardware.quad(v,w,towards(w,cross(a,radius,y+.002),k),towards(v,cross(a,-radius,y+.002),k),i%2?ivory:granite)
    }
    if(i===0||i===count-1){
      const p=i===0?a:b
      base.quad(cross(p,-radius,y),cross(p,radius,y),cross(p,radius,y-1),cross(p,-radius,y-1),granite)
    }
    for (const s of [-radius,radius]){
      const x=cross(a,s,y),z=cross(b,s,y)
      const bottom=Math.min(ground(x.x,x.z),ground(z.x,z.z),y)-.65
      const A=cross(a,s,bottom),B=cross(b,s,bottom)
      const xs=i*.307/4.67,xe=(i+1)*.307/4.67
      wall.quad(x,z,B,A,0xf6f4ea,[xs,y/4.7,xe,y/4.7,xe,bottom/4.7,xs,bottom/4.7])
    }
  }
  const gap=p=> Math.abs(p.x-deck.x)<deck.w+.34 && Math.abs(p.z-deck.z)<deck.d+.18
  for(const side of [-1,1]){
    let previous=null
    for(let i=5;i<count-5;i+=5){
      const a=nodes[i]
      const b=cross(a,.947*side)
      if(gap(b)||b.x< -888 && side<0 || (b.x< -908 && side>0)) { previous=null;continue }
      const yaw=Math.atan2(a.nz,-a.nx)
      const at=(h,w,tint,len=w)=>base.at(b.x,b.y+h,b.z,w,len,w,tint,cube,yaw)
      at(.055,.164,basalt,.25);at(.459,.089,oak,.871)
      at(.901,.128,bronze,.095);at(.959,.119,copper,.025)
      if(i%20===0 && b.z>125){
        at(1.012,.292,black,.075);at(1.018,.295,honey,.025)
        lit.at(b.x,b.y+1.215,b.z,.219,.352,.219,0xffebbb,cube,yaw)
        for(const x of [-1,1])for(const z of [-1,1]){
          const sx=.102*x,sz=.102*z
          hardware.at(b.x+sx*Math.cos(yaw)+sz*Math.sin(yaw),b.y+1.221,b.z+sz*Math.cos(yaw)-sx*Math.sin(yaw),.028,.36,.028,black,cube,yaw)
        }
        at(1.38,.346,bronze,.052)
        base.at(b.x,b.y+1.48,b.z,.495,.16,.495,bronze,cone,yaw)
        at(1.578,.085,copper,.072)
      }
      if(previous){
        const a=previous
        for(const [h,w,tint] of [[.889,.089,rail],[.522,.041,oak]]){
          base.link(V(a.x,a.y+h,a.z),V(b.x,b.y+h,b.z),w,tint)
        }
      }
      previous=b
    }
  }
}

function shrine(base,wall,hardware){
  const {x,y,z,w,d}=deck
  const local=(u,v,t)=>V(x+u,y+v,z+t)
  const put=(u,v,t,a,b,c,color,shape=cube)=>base.at(x+u,y+v,z+t,a,b,c,color,shape)
  const beam=(a,b,wd,tint)=>base.link(local(...a),local(...b),wd,tint)
  // An overlook cut into the uphill edge. Cyclopean masonry below a cedar deck.
  for(let j=0;j<4;j++){
    const c=[[-w,-d],[w,-d],[w,d],[-w,d]]
    const [u,v]=c[j],[m,n]=c[(j+1)%4]
    const a=local(u,-.08,v),b=local(m,-.08,n)
    const l=a.distanceTo(b)/4.7
    wall.quad(a,b,local(m,-5.92,n),local(u,-5.92,v),0xe4e2da,[0,1.19,l,1.19,l,0,0,0])
  }
  put(0,-.12,0,2*w+.064,.195,2*d+.064,granite)
  for(let j=0;j<21;j++)
    put(0,-.026,-d+(j+.5)*(2*d/21),w*2,.111,2*d/21-.009,[0xb58b69,0xaa825f,0xb99a74,0xb18a63][j%4])
  for(const side of [-1,1]){
    const ex=side*(w-.11)
    put(ex,.394,-.615,.105,.97,.123,oak)
    put(ex,.898,-.615,.135,.088,.145,bronze)
    put(ex,.395,-1.93,.116,.976,.134,oak)
    put(ex,.908,-1.93,.15,.075,.15,bronze)
    put(ex,.794,-1.265,.09,.091,1.451,honey)
    put(ex,.407,-1.265,.057,.053,1.45,rail)
  }
  for(let i=0;i<=4;i++){
    const u=(i-2)*1.214
    if(i>0 && i<4)put(u,.394,-1.93,.081,.92,.081,oak)
  }
  put(0,.795,-1.93,4.95,.081,.082,honey)
  put(0,.429,-1.93,4.95,.049,.049,rail)
  // Small coastal myojin torii. Ribbon roof shaped with a lifted profile.
  const v=-1.099
  for(const side of [-1,1]){
    const u=side*1.39,cap=u*.937
    put(u,.117,v,.462,.253,.46,basalt)
    put(u,.241,v,.429,.106,.428,granite)
    base.link(local(u,.279,v),local(cap,3.52,v),.257,red,pillar)
    put(u,.48,v,.289,.42,.289,black,pillar)
    put(u,.707,v,.292,.051,.292,copper,pillar)
    put(cap,3.43,v,.342,.17,.342,black,pillar)
    put(cap,3.51,v,.454,.089,.452,copper,pillar)
    put(cap*1.16,2.966,v,.532,.052,.151,honey)
  }
  put(0,2.852,v,3.92,.181,.169,red)
  put(0,3.214,v,.25,.661,.223,red)
  for(const side of [-1,1]){
    put(0,3.141,v+side*.13,.435,.695,.072,copper)
    put(0,3.141,v+side*.17,.38,.624,.029,black)
  }
  const roof=u=>.236*Math.pow(Math.abs(u/2.48),3.14)
  for(let i=0;i<18;i++){
    const u=(i/9-1)*2.48,u1=u+2.48/9
    for(const [offset,size,tint] of [[3.584,.224,red],[3.737,.102,black],[3.802,.043,bronze]]){
      const a=local(u,offset+roof(u),v),b=local(u1,offset+roof(u1),v)
      const wd=size===.224?.274:.418
      const length=a.distanceTo(b)+.016
      base.add(cube,towards(a,b,.5),V(length,size,wd),q.setFromAxisAngle(V(0,0,1),Math.atan2(b.y-a.y,b.x-a.x)),tint)
    }
  }
  // A braided rice rope with folded paper.
  const hanging=u=>2.488+.145*u*u
  for(let i=0;i<22;i++){
    const t=-1.329+i*.121
    beam([t,hanging(t),v],[t+.121,hanging(t+.121),v],.041,i%2?honey:trim)
    if(i%4===3){
      for(let k=0;k<4;k++){
        const x=t-.01+.018*k,h=hanging(t)-.044*k
        hardware.quad(local(x-.048,h,v),local(x+.043,h,v+.017),local(x+.004,h-.056,v+.051),local(x-.079,h-.053,v+.012),0xfff8e4)
      }
    }
  }
  // A cedar bench for the western end.
  for(const s of [-1,1]){
    put(-2.15,.221,s*.557,.491,.409,.086,bronze)
    put(-2.371,.524,s*.557,.078,.806,.081,bronze)
  }
  for(let i=0;i<4;i++)put(-2.377+.128*i,.459,0,.11,.071,1.39,rail)
  for(let i=0;i<3;i++)put(-2.324,.643+.121*i,0,.063,.108,1.39,honey)
}


function inscription(scene) {
  const canvas=document.createElement('canvas')
  canvas.width=156;canvas.height=256
  const p=canvas.getContext('2d')
  p.fillStyle='#22343a';p.fillRect(0,0,156,256)
  p.strokeStyle='#bf8c53';p.lineWidth=2;p.strokeRect(7,7,142,242)
  p.fillStyle='#f2cb81'
  p.font='bold 95px "Yu Mincho",KaiTi,SimSun,serif'
  p.textAlign='center';p.textBaseline='middle'
  p.fillText('海',78,78);p.fillText('守',78,181)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const m=new T.Mesh(new T.PlaneGeometry(.376,.621),new T.MeshBasicMaterial({map}))
  m.position.set(deck.x,deck.y+3.141,deck.z-1.099+.186)
  scene.add(m)
  return m
}

function garden(b,lit) {
  const {x,y,z}=deck
  const v=(a,h,t)=>V(x+a,y+h,z+t)
  // Pots of ajisai outside the approach, clusters of tiny four-petalled flowers.
  for(const side of [1,-1]){
    const u=side*2.092,t=side===1?-.28:.90
    b.at(x+u,y+.233,z+t,.53,.432,.52,0x4c7286,pillar)
    b.at(x+u,y+.435,z+t,.568,.064,.548,0x31464c,pillar)
    for(let j=0;j<54;j++){
      const a=2.4*j,r=.39*Math.sqrt(j/55),l=.146+.052*Math.sin(j*7.9)
      const u0=u+r*Math.cos(a),t0=t+r*Math.sin(a)
      const h=.829-r*.85
      const c=[0x427045,0x628348,0x3f7946,0x6b9b4c,0x749844][j%5]
      const p=v(u0-l*Math.cos(a),h-.15,t0-l*Math.sin(a))
      const q=v(u0+l*Math.cos(a),h+.088-.14*r,t0+l*Math.sin(a))
      const k=v(u0,h+.031,t0),f=v(u0+Math.sin(a)*.094,h-.021,t0-Math.cos(a)*.094)
      const g=v(u0-Math.sin(a)*.094,h-.036,t0+Math.cos(a)*.094)
      b.quad(p,f,q,k,c)
      b.quad(k,q,g,p,c)
    }
    for(let j=0;j<4;j++){
      const u0=u+.203*Math.cos(j*1.82),t0=t+.189*Math.sin(j*1.82),h=.805+.119*Math.cos(j*4.92)
      b.link(v(u,.405,t),v(u0,h,t0),.019,0x406542)
      for(let n=0;n<36;n++){
        const a=n*2.4,r=.168*Math.sqrt(1-(n/36)**2)
        const b0=v(u0+Math.cos(a)*r,h+.142*n/36,t0+Math.sin(a)*r)
        const c=[0x7486da,0x778bd4,0x9a9aef,0xadbcf4,0x93b6ff,0xdae1ff][(j+n)%6]
        for(let l=0;l<4;l++){
          const t=a+l*Math.PI*.5
          const petal=(r,q)=>b0.clone().add(V(r*Math.cos(t+q),-.022*Math.cos(t-a)+.009,r*Math.sin(t+q)))
          b.quad(b0,petal(.041,-.63),petal(.053,0),petal(.039,.69),c)
        }
      }
    }
  }
  const lantern=(h,r,dy,c,shape=cube)=>b.at(x+1.972,y+h,z-1.366,r,dy,r,c,shape)
  lantern(.111,.454,.165,granite)
  lantern(.227,.39,.089,stone)
  lantern(.421,.241,.334,granite,column)
  lantern(.598,.373,.109,granite)
  lantern(.673,.423,.068,stone)
  lit.at(x+1.972,y+.871,z-1.366,.243,.351,.243,0xffdfa4)
  for(const s of [-1,1])for(const t of [-1,1]) b.at(x+1.972+s*.123,y+.871,z-1.366+t*.123,.083,.347,.083,granite)
  lantern(1.042,.484,.092,basalt)
  lantern(1.156,.829,.188,granite,cone)
  lantern(1.239,.198,.051,stone)
  lantern(1.295,.122,.096,bronze,pillar)
}

function woodAndStone(){
  const m=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  m.onBeforeCompile=s=>{
    s.vertexShader='varying vec3 vPass;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n vPass=position;')
    s.fragmentShader=`
      varying vec3 vPass;
      float grain(vec2 p) {
        vec3 a=fract(p.xyx*.1031);
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
      float fibre(vec2 p) {
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(grain(i),grain(i+vec2(1.,0.)),f.x),
                   mix(grain(i+vec2(0.,1.)),grain(i+1.),f.x),f.y);
      }
    `+s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 q=vPass-vec3(-868.15,72.48,168.05);
      float nearPass=1.-smoothstep(19.,84.,distance(vPass,cameraPosition));
      if(nearPass>.01){
        vec2 uv=vec2(q.x+.37*q.y,q.z+.53*q.y);
        float wear=fibre(uv*3.);
        float isDeck=1.-smoothstep(.036,.042,abs(q.y));
        vec2 stretch=mix(vec2(14.,18.),vec2(1.,94.),isDeck);
        float effect=.27*(wear-.5)+.19*(fibre(uv*stretch+wear*3.)-.5)+.094*(grain(uv*87.)-.5);
        diffuseColor.rgb*=1.+nearPass*effect;
        if(isDeck>.01&&abs(q.x)<2.55){
          vec2 delta=vec2(abs(q.x)-1.39,q.z+1.09);
          float ao=1.-smoothstep(.15,.72,length(delta));
          diffuseColor.rgb*=1.-.45*ao;
        }
      }
    `)
  }
  return m
}

export function createFootpath(scene){
  grade()
  const path=new Batch(),wall=new Batch(),detail=new Batch(),lit=new Batch()
  approach(path,wall,detail,lit)
  shrine(path,wall,detail)
  garden(detail,lit)
  const sign=inscription(scene)
  const surface=woodAndStone()
  const stone=new T.MeshLambertMaterial({vertexColors:true,map:stonework(),side:T.DoubleSide})
  const lamps=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  const base=path.done(scene,surface,true),masonry=wall.done(scene,stone,false)
  const near=detail.done(scene,surface,false),lights=lit.done(scene,lamps,false)
  return {update(time,camera,dusk){
    const p=camera.position
    const dist=(p.x+891)**2+(p.y-48)**2+(p.z-150)**2
    base.visible=masonry.visible=dist<445**2
    near.visible=lights.visible=sign.visible=dist<157**2
    lamps.color.setRGB(.69+dusk*1.49,.754+dusk*.44,.88-dusk*.24)
  }}
}
