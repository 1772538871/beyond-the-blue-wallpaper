import {saltAir,stationUV} from './patina.js'
import {paintSwallow} from './swallow.js'
import * as T from './three.module.js'
import {route, routeOffset, terrainHeight, tangent} from './route.js'

// The hamlet is laid out on two contour roads. Vegetation uses the same lots.
const street=(i,x)=>[174,215][i]+6*Math.sin((x+712)/34)
const lotX=(i,n,side)=>-648-18*n-3*i-(side>0?0:5)+1.4*Math.sin(n*15.1+i)
const vacant=(i,n,side)=>(n*7+i*11+side*5+39)%9===0 || (side<0 && (n===5||n===10)) || n===7 || (n===11&&i===0&&side===1)
export function isVillageLot(x,z,margin=0) {
  if(x>-795.75-margin&&x<-776.29+margin&&z>153.97-margin&&z<167.61+margin)return true
  if(margin>0 && x>=-750-margin && x<=-744+margin && Math.abs(z-190)<margin+1.54)return true
  if(x>-866.62-margin && x<-861.38+margin&&z>177.3-margin&&z<223+margin)return true
  if (x<-900+margin && x>-958-margin && z>94-margin && z<121+margin) return true
  if (Math.abs(x+901)<2.25+margin && z>76-margin && z<120+margin)return true
  if (x < -874-margin || x > -628+margin || z < 150-margin || z > 241+margin)return false
  for(let i=0;i<2;i++){
    const d=z-street(i,x)
    if(Math.abs(d)<2.55+margin)return true
    if (i===0&&Math.abs(x+783)<4.1+margin&&z>169-margin&&z<182.5+margin)return true
    if(Math.abs(d)>16+margin)continue
    const side=d<0?-1:1
    const node=Math.round((-x-648-i*3-(side<0?5:0))/18)
    for(let n=Math.max(0,node-1);n<=Math.min(11,node+1);n++){
      if(!vacant(i,n,side)&&Math.abs(x-lotX(i,n,side))<6.4+margin)return true
    }
  }
  return Math.abs(x+775)<1.9+margin&&z>158&&z<225
}

const lots=[]
// At low altitude slide along the plaster rather than teleporting onto a roof.
export function villageWalls(p){
  if(p.x< -955 || p.x> -626 || p.z<105 || p.z>244)return
  for(const lot of lots){
    if(!lot.solid||p.y>lot.y+.8)continue
    const dx=p.x-lot.x,dz=p.z-lot.z
    if(Math.abs(dx)>11||Math.abs(dz)>11)continue
    const u=dx*lot.c-dz*lot.s,v=dz*lot.c+dx*lot.s
    const du=lot.a+.045-Math.abs(u),dv=lot.b+.045-Math.abs(v)
    if(du<=0||dv<=0)continue
    if(du<dv){const d=u<0?-du:du;p.x+=lot.c*d;p.z-=lot.s*d}
    else{const d=v<0?-dv:dv;p.x+=lot.s*d;p.z+=lot.c*d}
  }
}
export function villageFloor(x,z) {
  if(x < -955 || x > -626 || z < 105 || z > 244)return 0
  let h=0
  for(const lot of lots){
    const dx=x-lot.x,dz=z-lot.z
    if(Math.abs(dx)>10||Math.abs(dz)>10)continue
    if(Math.abs(dx*lot.c-dz*lot.s)<lot.a && Math.abs(dz*lot.c+dx*lot.s)<lot.b)h=Math.max(h,lot.y)
  }
  return h
}

const vec=(...a)=>new T.Vector3(...a)
const yAxis=vec(0,1,0)
const cube=new T.BoxGeometry(), pipe=new T.CylinderGeometry(.5,.5,1,9)
const bead=new T.IcosahedronGeometry(.5,1), bud=new T.IcosahedronGeometry(.5,0)
const cone=new T.CylinderGeometry(.34,.5,1,9)
const PI=Math.PI
const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.79,side:T.DoubleSide})
const lamp=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const dark=0x405e70, sage=0x508b80, teal=0x356876, white=0xfff5d6, iron=0x526877,
      wood=0x976244, honey=0xd69655, brown=0x785451, glass=0x49798c, red=0xc74333,
      flag=0xf4c74d, brass=0xe2a661, cream=0xf4e7c3
const mat4=new T.Matrix4(), normMat=new T.Matrix3(), temp=vec(), c=new T.Color()

// Bake all the pieces of a neighbourhood into one indexed mesh per detail tier.
class Batch {
  constructor(){this.xyz=[];this.rgb=[];this.nrm=[];this.idx=[]}
  add(shape,point,quat,size,tint) {
    const start=this.xyz.length/3
    mat4.compose(point,quat,size)
    normMat.getNormalMatrix(mat4)
    c.setHex(tint)
    const {position:p,normal:n}=shape.attributes
    for(let i=0;i<p.count;i++){
      temp.fromBufferAttribute(p,i).applyMatrix4(mat4)
      this.xyz.push(temp.x,temp.y,temp.z)
      temp.fromBufferAttribute(n,i).applyNormalMatrix(normMat)
      this.nrm.push(temp.x,temp.y,temp.z)
      const shade=.945+.055*p.getY(i)
      this.rgb.push(c.r*shade,c.g*shade,c.b*shade)
    }
    if(shape.index)for(const index of shape.index.array)this.idx.push(start+index)
    else for(let i=0;i<p.count;i++)this.idx.push(start+i)
  }
  quad(a,b,d,e,color){
    const i=this.xyz.length/3
    const n=b.clone().sub(a).cross(d.clone().sub(a)).normalize()
    c.setHex(color)
    for(const p of [a,b,d,e]){
      this.xyz.push(p.x,p.y,p.z)
      this.rgb.push(c.r,c.g,c.b)
      this.nrm.push(n.x,n.y,n.z)
    }
    this.idx.push(i,i+1,i+2,i,i+2,i+3)
  }
  bake(scene,range,tiers,mat=material,cast=false){
    if(!this.xyz.length)return
    const g=new T.BufferGeometry()
    for(const [attr,list]of [['position',this.xyz],['normal',this.nrm],['color',this.rgb]])g.setAttribute(attr,new T.Float32BufferAttribute(list,3))
    g.setIndex(this.idx)
    if(mat.userData.platform)stationUV(g)
    g.computeBoundingSphere()
    const mesh=new T.Mesh(g,mat)
    mesh.castShadow=cast
    mesh.receiveShadow=true
    scene.add(mesh)
    tiers.push({mesh,range,center:g.boundingSphere.center,r:g.boundingSphere.radius})
    this.xyz=this.nrm=this.rgb=this.idx=null
  }
  link(a,b,r,tint,shape=pipe){
    const delta=b.clone().sub(a)
    const h=delta.length()
    if(h<.00001)return
    this.add(shape,a.clone().lerp(b,.5),new T.Quaternion().setFromUnitVectors(yAxis,delta.normalize()),vec(r*2,h,r*2),tint)
  }
}

function frame(batch,origin,yaw=0) {
  const q=new T.Quaternion().setFromAxisAngle(yAxis,yaw)
  const point=(x,y,z)=>vec(x,y,z).applyQuaternion(q).add(origin)
  function put(x,y,z,w,h,d,tint,rx=0,ry=0,rz=0,shape=cube){
    const attitude=rx||ry||rz ? q.clone().multiply(new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'))):q
    batch.add(shape,point(x,y,z),attitude,vec(w,h,d),tint)
  }
  put.point=point
  put.line=(p1,p2,r,tint,shape)=>batch.link(point(...p1),point(...p2),r,tint,shape)
  put.sub=(x,y,z,dy=0)=>frame(batch,point(x,y,z),yaw+dy)
  put.petal=(a,b,c,d,tint)=>batch.quad(point(...a),point(...b),point(...c),point(...d),tint)
  return put
}
const heading=s=>{const v=tangent(s);return Math.atan2(v.z,-v.x)}
const track=(batch,s,d=0,h=0)=>frame(batch,routeOffset(s,d,h),heading(s))
function landAt(s,d){
  const p=routeOffset(s,d,0)
  p.y=terrainHeight(p.x,p.z)
  return p
}

function wireLine(scene,tiers){
  const sites=[584,615,647,677,708,739,772,805,839,872,897,918,943,967,996,1026,1055,1082,1111,1141,1170]
  let previous=null
  for(let j=0;j<sites.length;j+=5){
    const structures=new Batch(),extras=new Batch()
    for(let k=j;k<Math.min(j+5,sites.length);k++){
      const s=sites[k]
      const d=(s>=647&&s<=839)?19.3:(s>=897&&s<=967)?10.54:6.4
      const base=landAt(s,d),put=frame(structures,base,heading(s)),detail=frame(extras,base,heading(s))
      // Adjust pole length to keep the suspended lines high over the cutting.
      const height=Math.max(8.5,route(s).y-base.y+7.7)+.36*Math.sin(k*2.583)
      put(0,height*.5-.34,0,.272,height+.82,.272,0x856752,0,0,0,cone)
      put(0,.39,0,.316,1.05,.316,0x50493e,0,0,0,pipe)
      put(0,height+.14,0,.211,.177,.211,iron,0,0,0,pipe)
      for(const y of [height-.38,height-1.86]){
        const half=y===height-.38?1.48:.96
        put(0,y,0,.16,.14,2*half,0x70503e)
        for(const side of [-1,1]){
          put.line([0,y-.67,0],[0,y,side*.92*half],.033,iron)
          if(half>1)put(0,y,side*.7,.173,.15,.07,iron)
          for(const a of (half>1?[.55,1.3]:[.82])){
            const z=side*a
            put(0,y+.18,z,.055,.38,.055,dark,0,0,0,pipe)
            for(let i=0;i<3;i++)detail(0,y+.17+i*.057,z,.137,.041,.137,0xc9dccc,0,0,0,pipe)
          }
        }
      }
      for(const y of [1.2,2.1,height-1.64,height-.54])detail(0,y,0,.28,.082,.28,iron,0,0,0,pipe)
      for(let i=0;i<11;i++){
        const side=i%2?-1:1
        detail(0,2+i*.34,side*.18,.038,.037,.21,iron)
      }
      if(k%4===1){
        put(0,height-2.46,.48,.52,.98,.52,0x768989,0,0,0,pipe)
        put(0,height-2,.48,.58,.088,.58,dark,0,0,0,pipe)
        put(0,height-2.9,.34,.4,.07,.68,iron)
      }
      const ends=[[-1.3,0],[-.55,0],[.55,0],[1.3,0],[.82,-1.48]].map(([z,o])=>put.point(0,height+o-.044,z))
      if(previous){
        for(let m=0;m<ends.length;m++){
          let a=previous[m]
          const span=a.distanceTo(ends[m])
          for(let i=1;i<=12;i++){
            const t=i/12,b=previous[m].clone().lerp(ends[m],t)
            b.y-=4*t*(1-t)*span*(m===4?.047:.030)
            structures.link(a,b,m===4?.023:.014,0x404350, cube)
            a=b
          }
        }
      }
      previous=ends
    }
    structures.bake(scene,360,tiers,material,true)
    extras.bake(scene,110,tiers)
  }
}

function board(scene,tiers,origin,yaw,w,h,kind,range=77){
  const canvas=document.createElement('canvas')
  canvas.width=768;canvas.height=Math.round(768*h/w)
  const ctx=canvas.getContext('2d'),H=canvas.height
  const rect=(x,y,a,b,color)=>{ctx.fillStyle=color;ctx.fillRect(x,y,a,b)}
  const text=(s,x,y,size,color,bold=500)=>{
    ctx.fillStyle=color;ctx.font=bold+' '+size+'px "Yu Gothic", "Microsoft YaHei",sans-serif'
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s,x,y)
  }
  const navy='#2d5565', mint='#35888c', milk='#fff6da'
  rect(0,0,768,H,navy)
  if(kind==='main'){
    rect(9,9,750,H-18,milk)
    text('な ぎ さ',384,H*.28,H*.34,navy,700)
    text('渚　　N A G I S A',384,H*.555,H*.105,navy,600)
    rect(9,H*.656,750,H*.25,mint)
    text('←　青　岬',156,H*.786,H*.12,'white',600)
    text('夏　野　→',612,H*.786,H*.12,'white',600)
    text('07',384,H*.785,H*.165,milk,700)
    for(let x of [22,746])for(let y of [22,H-22]){
      ctx.fillStyle='#8f897a';ctx.beginPath();ctx.arc(x,y,4.5,0,2*PI);ctx.fill()
    }
  }else if(kind==='time'){
    rect(7,7,754,H-14,milk)
    rect(8,8,752,86,mint)
    text('時 刻 表   TIMETABLE',384,51,39,milk,600)
    text('青岬 方面',385,149,49,navy,600)
    for(let j=0;j<12;j++){
      const y=196+(H-260)/12*j
      rect(26,y,716,(H-260)/12-3,j%2?'#eee8ce':'#fbf6e5')
      rect(26,y,104,(H-260)/12-3,navy)
      text(String(j+7),78,y+33,37,milk)
      text(['04   26   57','12   45','09   34','06   19   58'][j%4],415,y+33,44,j%3===2?'#bb4220':navy)
    }
    text('NAGISA  /  07',384,H-39,28,mint,700)
  }else if(kind==='menu'){
    rect(0,0,768,H,'#254546');rect(24,28,720,H-56,'#ebe6d1');rect(30,34,708,H-68,'#254546')
    text('海 風   /   MENU',384,H*.138,85,milk,600)
    for(const [j,s]of ['珈 琲    420','ソーダ   380','レモン氷  500'].entries())text(s,383,H*(.317+j*.153),74,milk,500)
    text('OPEN',384,H*.849,112,'#f8c47d',700)
  }else if(kind==='clock'){
    const r=H*.47,x=384,y=H*.5
    ctx.fillStyle=milk;ctx.beginPath();ctx.arc(x,y,r,0,2*PI);ctx.fill()
    for(let i=0;i<12;i++)text(String(i+1),x+Math.sin((i+1)*PI/6)*r*.77,y-Math.cos((i+1)*PI/6)*r*.77,64,navy,600)
    for(const [angle,l,width,ink] of [[2.26,.54,21,navy],[1.61,.78,13,navy],[-.76,.86,6,'#d4522c']]){
      ctx.beginPath();ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.moveTo(x,y);ctx.lineTo(x+r*l*Math.sin(angle),y-r*l*Math.cos(angle));ctx.stroke()
    }
  }else{
    rect(12,12,744,H-24,'#df722f')
    rect(22,22,724,H-44,milk)
    text(kind,384,H*.52,Math.min(118,H*.55),navy,700)
  }
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  const m=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshLambertMaterial({map:tex,emissive:0x242221}))
  m.position.copy(origin);m.rotation.y=yaw+PI;m.receiveShadow=true
  scene.add(m);tiers.push({mesh:m,range,center:origin,r:2})
}

function flowerBox(put,x,y,z,len,lilac){
  put(x,y+.18,z,len,.35,.48,0xbc7150)
  put(x,y+.35,z,len+.055,.081,.52,0xd89a68)
  put(x,y+.397,z,len-.06,.03,.41,0x55462c)
  const colors=lilac?[0x8e9dec,0x79aceb,0xa7a3ec,0x9fd4f1]:[0xffca5b,0xfff9d5,0xf67c55,0xf4ad32]
  for(let k=0;k<len*11;k++){
    const px=x-len*.45+(k/(11*len))*len*.91,pz=z+Math.sin(k*1.53)*.127
    const py=y+.5+.125*Math.sin(k*.58)**2
    put(px,py-.076,pz,.032,.287,.031,0x52783d)
    for(let j=0;j<9;j++){
      const leaf=put.sub(px,py-.066-(j%3)*.032,pz,k*.764+j*2.398)
      const up=.064+.066*Math.sin(k*1.6+j)
      leaf.petal([0,0,0],[.077,.032+up*.5,.108],[0,up,.19],[-.072,.036+up*.5,.107],j%3===2?0x83a04e:j%2?0x4e7939:0x35664a)
      leaf.petal([0,0,0],[.014,.033+up*.5,.108],[0,up,.19],[-.009,.039+up*.5,.107],0x799451)
    }
    put(px,py+.115,pz,.153,.144,.159,colors[k%4],0,0,k*.7,bud)
    for(let j=0;j<12;j++){
      const a=j*2.4+.783*k,h=-.23+j*.101
      const x=px+.081*Math.cos(a)*(1-h*h),y=py+.129+.082*h,z=pz+.081*Math.sin(a)*(1-h*h)
      const shade=colors[(k+j)%4]
      const floret=put.sub(x,y,z,PI*.5-a)
      const crown=(u,v,offset=.004)=>[u,.021-v*(1-h)+offset,v]
      for(let l=0;l<4;l++){
        const u=.034*Math.cos(l*PI*.5),v=.033*Math.sin(l*PI*.5)
        floret.petal(crown(0,0,0),crown(u*.72-v*.61,v*.72+u*.61),crown(u*1.33,v*1.33,.015),crown(u*.72+v*.61,v*.72-u*.61),shade)
      }
      floret.petal(crown(.009,0),crown(0,-.009),crown(-.009,0),crown(0,.009),0xfff2ba)
    }
  }
}


function bench(put){
  for(const x of [-.92,.92]){
    for(const z of [-.18,.18]){
      put(x,.235,z,.084,.48,.084,teal)
      put(x,.028,z,.174,.055,.168,iron)
    }
    put(x,.394,0,.08,.075,.63,teal)
    put.line([x,.31,.196],[x,1.02,.334],.047,teal,cube)
    put.line([x,.65,-.22],[x,.65,.248],.043,teal,cube)
    put.line([x,.43,-.21],[x,.65,-.21],.043,teal,cube)
  }
  for(let i=-2;i<=2;i++)put(0,.468,i*.112,2.42,.068,.099,i%2?0xac6c3f:0xc0814e)
  for(let j=0;j<3;j++)put(0,.657+j*.134,.224+j*.028,2.42,.115,.061,0xbb7444,-.198)
}

function levelCrossing(scene,tiers,base){
  const signal=new Batch()
  const planks=track(base,901,0,0)
  for(const sign of [-1,1]){
    const end=landAt(901,sign*6)
    for(let j=0;j<6;j++) {
      const w=.302
      planks(0,-.13,sign*(1.01+j*w),2.8,.18,w-.015,j%2?0xba8657:wood)
    }
    const p=routeOffset(901,sign*2.65,0)
    const drop=p.y-end.y,tilt=sign*Math.atan2(drop,3.34)
    planks(0,-.19-drop*.5,sign*4.32,2.84,.49,Math.hypot(3.34,drop),0x82786d,tilt)
    for(let j=0;j<15;j++){
      const q=landAt(901,sign*(6.5+j))
      const r=landAt(901,sign*(7.05+j)),l=landAt(901,sign*(5.95+j))
      frame(base,q,heading(901))(0,-.08,0,2.76,.25,1.1,0xb89d76,sign*Math.atan2(l.y-r.y,1.1))
    }
    const foot=landAt(899.15,sign*4)
    const post=frame(base,foot,heading(899.15)),bright=frame(signal,foot,heading(899.15))
    post(0,.065,0,.47,.33,.49,0x736961)
    for(let k=0;k<14;k++)post(0,.378+k*.28,0,.158,.281,.158,k%2?dark:flag,0,0,0,pipe)
    for(const side of [-1,1]){
      const bar=post.sub(0,3.745,side*.072)
      for(let i=-2;i<=2;i++)bar(i*.235,i*.213*side,0,.319,.18,.086,i%2?dark:flag,0,0,side*.737)
      const x=side*.295
      post(x,2.88,0,.521,.521,.25,dark,0,0,0,bead)
      post(x,3.062,sign*.134,.403,.064,.34,iron)
      bright(x,2.88,sign*.116,.35,.35,.092,0xff432a,0,0,0,bead)
    }
  }
  for(let i=-2;i<=2;i++)planks(0,-.119,.223*i,2.8,.18,.215,i%2?0xb07b51:wood)
  const flashes=new T.MeshBasicMaterial({vertexColors:true})
  signal.bake(scene,178,tiers,flashes)
  return flashes
}


function climber(put,nearSign){
  const colors=[0x89b24a,0x478149,0x608e38,0x357259,0x94ad4f,0x51864c]
  function leaf(p,k,f){
    const w=.079*f,l=.185*f
    const arch=.042*f,tip=[0,-.039,l]
    const mid=[0,arch,l*.54]
    const left=colors[k%6],right=colors[(k+1)%6]
    for(const side of [-1,1]){
      const a=[side*w*.64,.025,l*.12],b=[side*w,.013,l*.36]
      const color=side===1?left:right
      p.petal([0,0,0],a,b,mid,color)
      p.petal(mid,b,[side*w*.63,-.003,l*.72],tip,color)
    }
    p.petal([0,.002,0],[-.004,arch+.001,l*.54],tip,[.004,arch+.001,l*.54],0x99b565)
  }
  for(let i=0;i<3;i++){
    const path=k=>[.135*Math.sin(.328*k+2*i),.54+.082*k,.14*Math.cos(.328*k+2*i)]
    for(let j=1;j<=32;j++){
      put.line(path(j-1),path(j),.006,0x70813f,cube)
      if(nearSign&&j>6&&j<23)continue
      const a=.328*j+2*i+(j%2?.64:-.64)
      leaf(put.sub(...path(j),a),i+j,.62+.42*Math.sin(j*23+i*2)**2)
    }
  }
  for(let i=-3;i<=3;i++){
    const top=i*.238, count=3+Math.round(6*Math.sin(3.57*i+.43)**2)
    const path=k=>[top+.05*Math.cos(k*.79+i),3.185-.076*k,.163+.069*Math.sin(i+1.35*k)]
    for(let j=1;j<=count;j++){
      put.line(path(j-1),path(j),.0048,0x789440,cube)
      leaf(put.sub(...path(j),(j%2?1:-1)*1.27+i*.29),i+6+j,1.05-.47*j/count)
      if((i+4*j)%5===0&&j>2){
        const flower=put.sub(...path(j),-2.7+j*.14)
        const bud=(q,r,z)=>[r*Math.cos(q),r*Math.sin(q),z]
        for(let k=0;k<8;k++){
          const a=k*PI/4,b=a+PI/4
          flower.petal(bud(a,.012,.062),bud(a,.058,.10),bud(b,.058,.10),bud(b,.012,.062),k%2?0xb3beef:0x919be3)
          flower.petal([0,0,.071],bud(a,.018,.086),bud((a+b)*.5,.035,.092),bud(b,.018,.086),0xffefd5)
        }
      }
    }
  }
}

// The swallow ticket reappears on the wind bell's washi slip. Unwrap the
// enamel wave band and the slip into a single small, local texture.
function windbellPaint(){
  const paper=document.createElement('canvas')
  paper.width=512;paper.height=256
  const a=paper.getContext('2d')
  a.fillStyle='#ffffff';a.fillRect(0,0,512,128)
  const blue=a.createLinearGradient(0,0,0,124)
  blue.addColorStop(0,'#78bde2');blue.addColorStop(.5,'#b4e8fc');blue.addColorStop(1,'#e0fbff')
  a.fillStyle=blue;a.fillRect(0,0,410,124)
  a.strokeStyle='#f4fffd';a.lineWidth=2
  for(const y of [7,117]){a.beginPath();a.moveTo(0,y);a.lineTo(410,y);a.stroke()}
  for(let j=0;j<3;j++){
    a.strokeStyle=['#4d99ba','#eefeff','#eefeff'][j]
    a.beginPath()
    for(let y=5;y<120;y++)a.lineTo(66+j*9+6*Math.sin(.112*y)+2*Math.cos(.213*y),y)
    a.stroke()
  }
  a.fillStyle='#c6883b';a.beginPath();a.arc(18,61,7,0,2*PI);a.fill()
  a.fillStyle='#36495e';a.beginPath();a.arc(18,61,4,0,2*PI);a.fill()
  a.save();a.translate(303,62);a.rotate(-.85)
  paintSwallow(a,0,0,97,'#11508b');a.restore()
  // Five cobalt breakers wrap around the globe, with fine foam lines.
  for(let i=0;i<4;i++){
    a.beginPath()
    for(let x=0;x<=512;x++){
      const u=x*10*PI/512-i*.16
      a.lineTo(x,214+i*5+5*Math.sin(u)+2.2*Math.sin(2*u+.8))
    }
    a.strokeStyle=['#2772ad','#0a467e','#136394','#f5ffff'][i];a.lineWidth=i===3?2:6;a.stroke()
    a.lineWidth=1;a.strokeStyle='#e4ffff';a.stroke()
  }
  for(let i=0;i<10;i++){
    a.beginPath();a.fillStyle='#247ab9';a.arc(i*51.2+33,201+6*(i%2),2.3,0,PI*2);a.fill()
  }
  const texture=new T.CanvasTexture(paper)
  texture.colorSpace=T.SRGBColorSpace
  return texture
}
// One draw, only at the seaward corner of the station. The bell and reed
// share an anchor; the free tip responds later than the pinned end.
function windbell(scene,tiers,clock,air,anchor){
  const xyz=[],idx=[],uv=[],rgb=[],part=[]
  function vertex(x,y,z,u,v,tint,id){
    xyz.push(x,y,z);uv.push(u/512,1-v/256);part.push(id)
    c.setHex(tint);rgb.push(c.r,c.g,c.b)
  }
  function turn(profile,n,id,tint){
    for(let j=0;j<profile.length;j++){
      const [y,r,v]=profile[j]
      for(let i=0;i<=n;i++){
        const angle=i*PI*2/n,k=part.length
        vertex(Math.sin(angle)*r,y,Math.cos(angle)*r,id===2?512*i/n:470,v||60,tint,id)
        if(i&&j)idx.push(k-n-2,k-n-1,k,k-n-2,k,k-1)
      }
    }
  }
  turn([[.004,.005],[-.185,.0035]],7,0,0x785744)
  turn([[-.156,.004],[-.164,.017],[-.18,.016],[-.185,.009]],10,0,0xe8aa58)
  turn([[-.18,.0025],[-.531,.0025]],6,1,0x6f6261)
  turn([[-.36,.007],[-.386,.022],[-.411,.015],[-.416,.005]],10,1,0xcd8438)
  turn([[-.491,.003],[-.497,.01],[-.504,.004]],8,1,0x1c6987)
  for(let j=0;j<=10;j++){
    const k=part.length
    for(let side of [-1,1])vertex(.055*side,-.51-.039*j,0,3+40*j,62-57*side,0xffffff,3)
    if(j)idx.push(k-2,k-1,k,k-1,k+1,k)
  }
  turn([[-.393,.071],[-.397,.076],[-.402,.074],[-.403,.068]],30,0,0x74bdd4)
  turn([[-.391,.071],[-.394,.074]],30,0,0xebffff)
  const dome=[]
  for(let j=0;j<=13;j++){
    const theta=.01+2.54*j/13
    dome.push([-.298+.119*Math.cos(theta),.125*Math.sin(theta),130+j*9.3])
  }
  turn(dome,32,2,0xffffff)
  const geometry=new T.BufferGeometry()
  for(const [name,data,n] of [['position',xyz,3],['uv',uv,2],['color',rgb,3],['piece',part,1]])
    geometry.setAttribute(name,new T.Float32BufferAttribute(data,n))
  geometry.setIndex(idx)
  geometry.boundingSphere=new T.Sphere(vec(0,-.43,0),.73)
  const mat=new T.ShaderMaterial({
    uniforms:{ink:{value:windbellPaint()},time:clock.time,wind:clock.wind,dusk:clock.evening,air},
    transparent:true,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:`
      uniform float time,wind;
      uniform sampler2D air;
      attribute float piece;attribute vec3 color;
      varying vec2 st; varying vec3 tint,normalBell,viewRay;varying float glass;
      mat2 tilt(float t){float s=sin(t),c=cos(t);return mat2(c,s,-s,c);}
      void main(){
        vec3 p=position;
        float gust=texture2D(air,(modelMatrix[3].xz-vec2(6.,2.4)*time)/128.).r;
        float sway=wind*(.018+.075*gust+.037*sin(time*3.1)+.015*sin(time*4.3));
        float reed=.246*sin(min(1.57,wind*(.32+.96*gust+.48*sin(time*4.4)+.19*cos(time*6.1))));
        st=uv;tint=color;glass=float(piece>1.5&&piece<2.5);
        if(piece>2.5){
          float h=-p.y-.525;
          float gustAngle=min(1.18,wind*(.52+.49*gust+.13*sin(2.75*time)+.09*sin(5.3*time)));
          float bend=wind*(.18+.21*sin(4.2*time-3.*h)+.11*sin(6.6*time-6.*h));
          vec2 dir=vec2(sin(gustAngle+h*bend),-cos(gustAngle+h*bend));
          float roll=.38+wind*(.4*sin(time*2.1-h*3.)+.36*h);
          p=vec3(vec2(0.,-.525)+h*dir+tilt(gustAngle+2.*h*bend)*vec2(p.x*cos(roll),0.),
            p.x*sin(roll)+wind*h*(.12+.13*sin(3.2*time-5.*h)));
          tint*=.95+.1*cos(6.*h+roll);
        }
        if(piece>2.5||piece==1.)p.xy=tilt(reed)*(p.xy+vec2(0.,.18))-vec2(0.,.18);
        p.xy=tilt(sway)*p.xy;
        vec3 n=position+vec3(0.,.298,0.);
        n.xy=tilt(sway)*n.xy;
        normalBell=normalMatrix*n;
        vec4 eye=modelViewMatrix*vec4(p,1.);
        viewRay=-eye.xyz;
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:`
      uniform sampler2D ink;uniform float dusk;
      varying vec2 st;varying vec3 tint,normalBell,viewRay;varying float glass;
      void main(){
        vec4 paint=texture2D(ink,st);
        gl_FragColor=vec4(paint.rgb*tint,1.);
        if(glass>.5){
          vec3 n=normalize(normalBell);
          float facing=dot(n,normalize(viewRay));
          if(facing<0.)discard;
          float rim=pow(1.-clamp(facing,0.,1.),3.);
          float shine=1.-smoothstep(.036,.079,length((n.xy-vec2(-.49,.48))*vec2(.65,1.19)));
          shine+=1.-smoothstep(.014,.045,length(n.xy-vec2(-.63,.39)));
          float line=smoothstep(.26,.98,n.y)*.37;
          vec3 frost=mix(vec3(.21,.67,.92),vec3(1.),rim+line)+shine*1.35;
          gl_FragColor=mix(vec4(frost,.16+rim*.84+line+shine),paint,paint.a);
        }
        gl_FragColor.rgb*=mix(vec3(1.),vec3(.84,.54,.49),dusk);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const m=new T.Mesh(geometry,mat)
  m.position.copy(anchor)
  scene.add(m)
  tiers.push({mesh:m,center:anchor,range:27,r:1})
}
function station(scene,tiers,clock,air) {
  const base=new Batch(), accents=new Batch(), blooms=new Batch(), bulbs=new Batch()
  const sign=(s,d,h,w,u,kind,angle=0)=>{
    const f=track(base,s,d,.79+h).sub(0,0,0,angle)
    f(0,0,0,w+.064,u+.064,.106,teal)
    board(scene,tiers,f.point(0,0,-.055),heading(s)+angle,w,u,kind)
    return f
  }
  // Sweep cross-sections along the grade, with flush stone edging and recessed expansion joints.
  for(let i=0;i<49;i++){
    const s=904+i,p=track(base,s+.5,0,.79),grade=-Math.asin(tangent(s+.5).y)
    const strip=(d,y,b,h,tint)=>base.quad(routeOffset(s,d,y),routeOffset(s+1,d,y),
          routeOffset(s+1,b,h),routeOffset(s,b,h),tint)
    strip(2.08,-2.15,2.08,.51,i%4?0x8c8072:0x83786d)
    strip(2.08,.51,1.98,.57,dark)
    strip(1.98,.57,1.98,.79,0xd8c9af)
    strip(1.98,.79,8.24,.79,i%3?0xcbbda5:0xcebea7)
    strip(8.24,.79,8.24,-2.32,0x988675)
    strip(1.99,.796,2.23,.796,white)
    strip(2.49,.796,2.90,.796,0xffbe3b)
    if(i%2===0)p(.48,.009,5.563,.02,.008,5.43,0xa3917d,0,0,grade)
    const q=track(accents,s+.5,0,.79)
    for(let n=0;n<5;n++)q(-.374+n*.2,.011,2.69,.067,.018,.33,0xffdb69,0,0,grade)
    if(s<928||s>931){
      if(s%2===0)p(0,.524,8.09,.117,1.15,.117,cream)
      for(const h of [.33,.71,1.035])base.link(routeOffset(s,8.09,.79+h),routeOffset(s+1,8.09,.79+h),.043,h>1?sage:white,cube)
    }
  }
  for(const s of [904,953])track(base,s,5.128,.79)(0,-1.38,0,.14,2.75,6.20,0x948373)
  // Foot access from the sea path to the platform.
  for(let j=0;j<11;j++){
    const h=.79-(j+1)*.17
    track(base,904-j*.283,0,h)(.15,-1.1,5.12,.302,2.16,4.5,0xaaa08d)
  }
  const foot=landAt(930,16.5),exit=frame(base,foot,heading(930))
  const rise=route(930).y+.79-foot.y-.44
  exit(0,.12,-3.85,8.92,.641,1.93,0xc6b6a1)
  for(let j=0;j<13;j++){
    const h=.44+(1-j/13)*rise
    exit(0,h*.5,-8.19+j*.276,3.98,h,.282,0xb1a18c)
    exit(0,h,-8.19+j*.276,3.98,.047,.295,0xdacab1)
  }
  for(const x of [-1.92,1.92]){
    for(let t of [0,.5,1])exit(x,.95+(1-t)*rise,-8.26+3.5*t,.09,1.02,.09,teal)
    exit.line([x,1.44+rise,-8.29],[x,1.44,-4.74],.05,teal)
  }
  board(scene,tiers,exit.point(0,3.024,-3.285),heading(930),2.01,.416,'なぎさ駅')
  // Timber shelter with painted braces, copper flashing and exposed purlins.
  const roof=track(base,930,5.41,.79)
  const slope=Math.asin(-tangent(930).y)
  windbell(scene,tiers,clock,air,roof.point(-9.82,3.212-9.82*slope,-2.795))
  for(const side of [-1,1]){
    roof(0,3.72,side*1.387,19.98,.126,2.92,0x578777,side*.275,0,slope)
    roof(0,3.299,side*2.795,20.03,.184,.098,0x3a6570,0,0,slope)
    roof(0,3.221,side*2.244,19.98,.202,.159,brown,0,0,slope)
    for(let k=0;k<=34;k++)roof((k-17)*.581,3.8+(k-17)*.581*slope,side*1.38,.034,.05,2.94,0x4e7971,side*.275)
    for(let j=0;j<6;j++)roof(0,3.966-j*.123,side*(.064+j*.438),19.85,.109,.097,wood,side*.275,0,slope)
  }
  roof(0,4.175,0,20.01,.153,.222,teal,0,0,slope)
  for(let i=-2;i<=2;i++){
    const truss=roof.sub(i*4.66,i*4.66*slope,0)
    truss(0,3.132,0,.184,.165,5.47,0x816553)
    truss(0,3.546,0,.142,.868,.135,wood)
    for(const side of [-1,1]){
      const z=side*2.243
      truss(0,1.505,z,.17,3.201,.17,0x5e9388)
      if(i%2===0)climber(track(blooms,930,5.41,.79).sub(i*4.66,i*4.66*slope,z),i===-2&&side===1)
      truss(0,.27,z,.242,.662,.242,teal)
      truss(0,.608,z,.24,.095,.24,cream)
      truss(0,2.747,z,.241,.21,.241,cream)
      truss.line([0,2.19,z],[0,3.137,z-side*.93],.064,0x457067,cube)
      truss.line([0,3.96,0],[0,3.21,side*2.763],.079,honey,cube)
      for(const branch of [-1,1])if(Math.abs(i+branch)<=2)
        truss.line([0,2.324,z],[branch*.93,3.178,z],.062,0x6c8a72,cube)
    }
    if(i!==-2){
      truss.line([0,3.027,0],[0,2.874,0],.019,dark)
      truss(0,2.826,0,.405,.105,.405,teal,0,0,0,cone)
      track(bulbs,930-i*4.66,5.41,.79)(0,2.729,0,.187,.195,.187,0xffe7ae,0,0,0,bead)
    }
  }
  for(let s of [909,918,923,936,945,950]){
    bench(track(accents,s,7.058,.797))
    if(s!==936)flowerBox(track(blooms,s+1.819,7.454,.802),0,0,0,1,s%2===0)
  }
  for(const s of [914,938.346]){
    const f=sign(s,6.97,1.834,2.495,.951,'main',s<930?.22:.66)
    for(let x of [-1.02,1.02])f(x,-.932,.012,.106,1.914,.086,teal)
    flowerBox(track(blooms,s,6.97,.8).sub(0,0,0,s<930?.22:.66),0,0,-.357,2.344,true)
  }
  sign(932.27,7.67,1.625,.823,1.186,'time')(0,-.78,.013,.12,1.69,.093,sage)
  sign(938.932,5.37,2.615,.743,.743,'clock',PI/2)(0,.476,0,.046,.242,.046,iron)
  // Postbox and a kiosk with a striped awning.
  const post=track(accents,927.067,7.27,.794)
  post(0,.45,0,.167,.88,.167,red,0,0,0,pipe)
  post(0,1.184,0,.497,.741,.441,red)
  post(0,1.578,0,.562,.11,.482,0xd84b38)
  post(0,1.385,-.232,.331,.069,.041,dark)
  post(0,1.098,-.232,.167,.157,.026,white)
  const booth=track(base,906.11,7.195,.79)
  booth(0,.981,0,1.784,1.953,1.54,cream)
  booth(0,1.385,-.771,1.528,.883,.11,dark)
  booth(0,.898,-.855,1.72,.09,.399,honey)
  for(let k=-4;k<=4;k++){
    const tint=k%2===0?0xcd5942:white
    booth(k*.243,2.022,-.458,.243,.1,2.728,tint,-.206)
    booth(k*.243,1.674,-1.792,.243,.214,.055,tint)
  }
  board(scene,tiers,booth.point(0,.513,-.782),heading(906.11),1.32,.377,'ラムネ・氷')
  // A traveller has left a bicycle and a pair of suitcases beside the bench.
  const cycle=track(accents,933.812,6.99,.8)
  const tyre=new T.TorusGeometry(.342,.027,5,25)
  for(const x of [-.546,.546]){
    cycle(x,.364,0,1,1,1,iron,0,0,0,tyre)
    cycle(x,.364,0,.102,.101,.076,iron,0,0,0,bead)
    for(let i=0;i<14;i++){
      const a=i*PI/7
      cycle.line([x,.364,0],[x+.337*Math.cos(a),.364+.337*Math.sin(a),0],.0055,0xabb9b4,cube)
    }
  }
  for(const [x,y,u,v]of [[-.55,.36,-.415,1.06],[-.45,.751,.165,.803],[-.45,.753,0,.335],[0,.335,.182,.875],[.551,.36,.155,.805],[0,.341,.549,.36]])
    cycle.line([x,y,0],[u,v,0],.023,0xb95e49)
  cycle.line([-.415,1.067,-.233],[-.415,1.067,.233],.02,iron)
  cycle(.191,.911,0,.242,.095,.192,wood,.033,0,0,bead)
  cycle(-.64,.885,0,.315,.256,.326,honey,0,0,0,cone)
  cycle(-.64,1.004,0,.309,.053,.312,wood,0,0,0,pipe)
  cycle.line([0,.344,0],[.061,0,-.159],.015,iron)
  const casework=track(accents,935.566,6.901,1.299)
  casework(0,.198,0,.659,.414,.279,0xc9894d)
  casework(0,.444,0,.173,.067,.065,brown)
  for(const x of [-.204,.204]){
    casework(x,.198,0,.048,.431,.296,0x965039)
    casework(x,.239,-.15,.058,.061,.022,brass)
  }
  const flashes=levelCrossing(scene,tiers,base)
  const woodAndStone=saltAir(clock)
  base.bake(scene,490,tiers,woodAndStone,true)
  accents.bake(scene,110,tiers,woodAndStone,true)
  blooms.bake(scene,65,tiers,saltAir(clock,true))
  bulbs.bake(scene,103,tiers,lamp)
  return flashes
}


const terrainPoint=(x,z,h=0)=>vec(x,terrainHeight(x,z)+h,z)
function lanes(batch){
  // Sample each lane across its width as well as along it, following the actual terrain triangles.
  function pave(start,end,sample,h){
    function row(u){return [-2.04,-1.83,-1.373,-.915,-.458,0,.458,.915,1.373,1.83,2.04].map(d=>sample(u,d,h))}
    let last=row(start)
    for(let t=start+.48;t<=end+.4;t+=.48){
      const next=row(t)
      for(const ix of [0,10]){
        const a=last[ix],b=next[ix]
        batch.quad(a,b,b.clone().add(vec(0,-.38,0)),a.clone().add(vec(0,-.38,0)),0xab9983)
      }
      for(let i=0;i<10;i++){
        const tint=(i===0||i===9)?0xd0c1a4:0xb49e84
        batch.quad(last[i],last[i+1],next[i+1],next[i],tint)
      }
      last=next
    }
  }
  for(let i=0;i<2;i++)pave(-864,-638,(x,d,h)=>terrainPoint(x,street(i,x)+d,h),.105)
  pave(street(0,-775),street(1,-775),(z,d,h)=>terrainPoint(-775-d*.79,z,h),.164)
  pave(street(0,-864),street(1,-864),(z,d,h)=>terrainPoint(-864-d*.94,z,h),.144)
}

const profiles=[0xfff1d2,0xf5d3aa,0xead6b7,0xf6dea8,0xeee3c8,0xf2b78b,0xe2e2c6,0xf3c19c]
const roofs=[0xab6658,0xc06a54,0x527783,0xa85446,0xd3825a,0x657d90,0x91695e]
const shutters=[0x50827d,0x537b8d,0xad5d44,0x4a7c72,0x538187,0x647277,0x5d7c91]
const gable=new T.BufferGeometry()
gable.setAttribute('position',new T.Float32BufferAttribute([0,0,-.5,0,1,0,0,0,.5],3))
gable.computeVertexNormals()

function stoneWalls(batch,center,yaw,w,d,floor,low,lotNumber){
  // Block courses run into the hillside. The wall behind the joints is solid.
  const stone=[0xb3a592,0xbdb099,0xc7b6a3,0xbbb29f,0xbaaa94,0x9f978e,0xb1aba0,0xccb7a1]
  const hedge=[0x4d7534,0x708739,0x597627,0x417338,0x698b2c,0x597f34]
  const leaf=[0x87a341,0x7f9238,0x668c3e,0x498243,0x8aa741,0x9ab647]
  for(let side=0;side<4;side++){
    const span=side%2?d:w, z=-(side%2?w:d)*.5-.049
    const f=frame(batch,center,yaw+side*PI*.5)
    for(let r=0;r<Math.min(17,(floor-low)/.365);r++){
      const top=-.049-r*.365,base=top-.346
      let start=-span*.5-.039,k=r*107+lotNumber*7
      while(start<span*.5){
        const end=Math.min(start+.74+Math.sin(k*54)*.212,span*.5+.048)
        const point=f.point((start+end)*.5,0,z)
        if(terrainHeight(point.x,point.z)<floor+top+.34){
          f.petal([start,top,z],[end-.015,top,z],[end-.022,base,z],[start,base,z],stone[k%stone.length])
        }
        k+=1;start=end
      }
    }
    for(let j=0;j<=span-.314;j++){
      const u=j-span*.5+.44,k=j*7+lotNumber+side*5
      if(!side&&Math.abs(u)<2.166)continue
      if(side!==2&&Math.sin(3.42*k)>.68)continue
      const p=f.point(u,0,z-.477)
      const g=terrainHeight(p.x,p.z)-floor
      const scale=.84+.26*Math.cos(k*1.313)
      const q=f.sub(u,g+scale*.317,z-.477)
      q(0,0,0,1.338*scale,1.22*scale,.947,hedge[k%6],.184,k,.14,bud)
      for(let a=0;a<15;a++){
        const phi=a*2.4+k,c=Math.cos(phi),s=Math.sin(phi)
        const lift=(a+1)/15
        const x=.64*c*scale*Math.sqrt(1-lift*lift),y=.589*lift*scale,t=.487*s*Math.sqrt(1-lift*lift)
        const tint=a>12&&k%4===2?[0x9f9cdd,0xe7cae0][a%2]:leaf[(k+a)%6]
        q.petal([x-.05*c,y-.142,t-.04*s],[x-.163*s,y+.038,t+.136*c],
          [x+.19*c,y+.136,t+.146*s],[x+.166*s,y+.024,t-.165*c],tint)
      }
    }
  }
}

function cottage(block,detail,porches,i,n,side,scene,tiers,sails){
  const id=(n+13*i)*2+(side===1?4:1)
  const x=lotX(i,n,side), z=street(i,x)+(10.08+Math.cos(id*4.15))*side
  const yaw=(side===-1?PI:0)-.169*Math.cos((x+712)/34)+Math.sin(7.4*id)*.14
  const w=8.52+1.056*Math.sin(id*4.083),d=6.96+Math.cos(id*1.845)
  const a=w*.5,b=d*.5
  const temp=frame(block,vec(x,0,z),yaw)
  const ground=(dx,dz)=>{const pt=temp.point(dx,0,dz);return terrainHeight(pt.x,pt.z)}
  const corners=[ground(-a,-b),ground(a,-b),ground(a,b),ground(-a,b)]
  const depth=10.08+Math.cos(id*4.15)-b-1.728-1.72
  const road=ground(0,-b-1.639-depth)
  const floor=Math.max(road-.067,ground(0,-b),ground(-1.27,-b),ground(1.27,-b))+.245
  const low=Math.min(...corners,ground(0,0))-1.26
  const center=vec(x,floor,z), put=frame(block,center,yaw), q=frame(detail,center,yaw)
  const upper=Math.max(...corners,ground(0,b))-floor
  const shopname=({13:'森 の パ ン 屋',16:'青 岬 書 店',20:'な ぎ さ 花 店',22:'写 真 館',8:'喫 茶 ゆ う な ぎ',42:'夏野郵便局',43:'海　猫　堂'})[id]
  const h=upper>4.59?8.67:(!shopname&&((id%7===2||id%3===0)&&upper<1.92||upper<2.6&&id%5===0))?3.35:id%6===4?7.88:5.94
  const face=profiles[(n*7+i+side+8)%8], color=roofs[(n*5+i+side+7)%7], shutter=shutters[(id*5+1)%7]
  const stone=id%3===0?0x987e6a:0x958473
  stoneWalls(detail,center,yaw,w,d,floor,low,id)
  put(0,(low-floor)*.5,0,w+.07,floor-low,d+.07,stone)
  put(0,h*.5,0,w,h,d,face)
  put(0,.082,0,w+.169,.227,d+.166,0xe2cfad)
  const tilt=.452+.109*Math.sin(id*9.41),rise=(b+.539)*Math.tan(tilt)
  lots.push({solid:true,x,z,a:a+.55,b:b+.62,c:Math.cos(yaw),s:Math.sin(yaw),y:floor+h+rise+.31})
  for(const back of [-1,1]){
    put(back*a,h-.012,0,.01,rise+.065,d,face,0,0,0,gable)
    const wing=put.sub(0,0,0,back===1?PI:0), adorn=q.sub(0,0,0,back===1?PI:0)
    const pitch=-tilt, half=(b+.54)*.5
    wing(0,h+rise*.5,-half,w+.968,.19,half*2/Math.cos(tilt),color,pitch)
    wing(0,h-.061,-b-.54,w+1.01,.213,.099,0x795c57)
    wing(0,h-.345,-b-.113,w+.04,.18,.275,id%2?0xa38a6e:0xd3b890)
    if((id%3===0||id%5===1)&&back!==1&&tilt>.35)attic(wing,adorn,a*.273,h,b,tilt,face,color,shutter,1.08)
    for(const end of [-1,1]){
      adorn(end*(a+.458),h+rise*.5-.05,-half,.145,.255,half*2/Math.cos(tilt),brown,pitch)
      adorn(end*(a-.112),h*.5,-b-.034,.173,h,.115,0xc89e79)
      adorn(end*(a+.14),h*.5,-b-.504,.094,h+.04,.094,iron)
    }
    for(let j=0;j<Math.floor(half*6);j++){
      const offset=(j+.5)/3
      adorn(0,h+offset*Math.tan(tilt)+.098,-2*half+offset,w+.91,.052,.099,color,pitch)
    }
    for(let j=0;j<w/.405;j++){
      adorn(-a+j*.405,h+rise*.5+.118,-half,.058,.064,half*2/Math.cos(tilt),color,pitch)
    }
    function windowSet(m,l,cx,cy,depth,scale,main){
      const pt=m.point(cx,cy,-depth)
      if(terrainHeight(pt.x,pt.z)>pt.y-.724)return
      const u=1.19*scale,v=1.356*scale
      m(cx,cy,-depth-.04,u+.202,v+.213,.135,main?shutter:cream)
      m(cx,cy,-depth-.116,u,v,.05,glass)
      l(cx,cy+.234,-depth-.156,u-.035,.05,.066,cream)
      l(cx,cy,-depth-.151,.063,v,.068,cream)
      l(cx,cy-v*.5-.132,-depth-.115,u+.414,.101,.302,white)
      if((id%3===2&&main||(!main&&cx>1&&id%3!==0))&&cy>1.4)sill(l,cx,cy-v*.5-.039,-depth-.283,u*.96,id)
      if(main)for(const f of [-1,1]){
        l(cx+f*(u*.5+.257),cy,-depth-.045,.337,v+.132,.088,shutter)
        for(const dy of [-.373,.373])l(cx+f*(u*.5+.257),cy+dy,-depth-.111,.34,.067,.047,shutter)
      }
    }
    for(const y of h<4?[1.785]:h>7?[1.785,4.21,h-.999]:[1.785,4.37]){
      if(!(shopname&&y<2&&back===-1))for(const dx of [-w*.319,w*.319])windowSet(wing,adorn,dx,y,b,.914,true)
      if(y>3||back===1)windowSet(wing,adorn,0,y,b,.814,false)
      const g=wing.sub(0,0,0,PI*.5), trim=adorn.sub(0,0,0,PI*.5)
      for(const dz of [-d*.217,d*.217])windowSet(g,trim,dz,y,a,.795,false)
    }
    if(Math.min(ground(-2,back*b),ground(2,back*b))<floor-2.16){
      for(const dx of [-2,2])if(ground(dx,back*b)<floor-1.73)windowSet(wing,adorn,dx,-1.04,b,.63,false)
    }
    if(back===1&&h>4){
      // The secondary sill and its downspout face uphill. This is the side
      // a traveller actually sees on the way down the village steps.
      wing(0,2.946,-b-.077,w-.14,.168,.154,id%2?0xb9906a:0xe1cdac)
      for(let dx of [-w*.319,w*.319])if(ground(-dx,b)<floor+3.7&&id%2===0){
        adorn(dx,5.054,-b-.318,1.738,.088,.713,shutter,-.191)
        adorn(dx,4.943,-b-.643,1.76,.156,.064,cream)
      }
    }
    const end=wing.sub(0,0,0,PI*.5)
    const rafters=adorn.sub(0,0,0,PI*.5)
    for(let x of [-d*.217,d*.217]){
      const p=end.point(x,0,-a)
      if(terrainHeight(p.x,p.z)<floor-1.744)windowSet(end,rafters,x,-1.051,a,.632,false)
    }
    rafters(0,h-.16,-a-.055,d,.137,.125,0xb78566)
    if(id%3===2||shopname){
      for(const sign of [-1,1])rafters.line([0,h+rise-.1,-a-.051],[sign*(b-.1),h+.132,-a-.05],.063,wood,cube)
      rafters(0,h+rise*.5,-a-.042,.11,rise,.089,wood)
    }
    rafters(0,h+rise*.35,-a-.12,.75,.915,.131,shutter)
    for(let t=-2;t<=2;t++)rafters(0,h+rise*.35+t*.151,-a-.229,.78,.049,.102,cream,-.2)
    // Narrow wooden balcony looking out over the bay.
    if((back===-side||back===1&&id%5===0)&&h>5&&(id%3!==1||id%4===0)&&!(shopname&&back===-1)&&ground(0,back*b)<floor+2.61){
      const len=w*.88
      wing(0,2.89,-b-.575,len,.181,1.299,brown)
      for(let e of [-1,1]){
        adorn(e*(len*.5-.063),3.858,-b-.652,.096,.097,1.146,wood)
        adorn.line([e*(len*.44),1.916,-b],[e*(len*.44),2.865,-b-1.073],.081,wood,cube)
      }
      wing(0,3.871,-b-1.147,len,.111,.105,wood)
      for(let j=0;j<=17;j++)adorn((j/17-.5)*(len-.11),3.399,-b-1.147,.067,.975,.068,wood)
      if(id%3!==0){
        for(let k of [-1,1])adorn(k*len*.467,4.47,-b-1.159,.051,1.36,.054,teal)
        adorn.line([-len*.467,5.115,-b-1.159],[len*.467,5.115,-b-1.159],.016,iron,cube)
        for(let k=0;k<4;k++){
          const w=k===1?1.477:.839
          const x=[-1.964,-.642,.745,1.889][k]
          sails.shirt(adorn,x,5.115,-b-1.159,w,[.865,1.136,.878,1.01][k],
              [0xa4ccdf,0xfff9e4,0xffd088,0xfff6e0][k],k===0||k===2?'shirt':'sail',k===0?0x547e97:0x86a3b5)
        }
      }else for(let dx of [-1,1])sill(adorn,dx*2.083,3.744,-b-1.274,1.864,id)
    }
  }
  put(0,h+rise+.113,0,.247,w+1.125,.22,color,0,0,PI*.5,pipe)
  const flueX=a*.63*(id%2===0?1:-1)
  put(flueX,h+rise*.83,b*.33,.727,2.599,.672,0xb97b61)
  put(flueX,h+rise*.83+1.301,b*.33,.882,.176,.814,0xe3cbb2)
  q(flueX,h+rise*.83+1.41,b*.33,.656,.108,.59,0x61505a)
  put(0,1.284,-b-.063,1.397,2.546,.195,shutter)
  q(0,1.213,-b-.188,1.135,2.409,.099,brown)
  q(0,1.706,-b-.265,.847,.913,.056,glass)
  q(0,1.706,-b-.316,.056,.913,.056,cream)
  q(.39,1.061,-b-.27,.129,.089,.139,brass,0,0,0,bead)
  if(shopname)cafeFront(scene,tiers,sails,center,yaw,put,q,a,b,id,shutter,shopname)
  else{
    q(0,2.598,-b-.802,2.983,.134,1.871,color,-.18)
    for(const end of [-1,1])q(end*1.295,1.235,-b-1.401,.132,2.49,.119,wood)
  }
  put(0,-.104,-b-.831,3.156,.321,1.759,0x917157)
  const steps=Math.max(3,Math.round(depth/.316))
  const level=road-floor+.097
  for(let j=0;j<steps;j++){
    const py=.044+j*level/steps
    put(0,py-.631,-b-1.652-(j+.5)*depth/steps,2.035,1.263,depth/steps+.016,0xc6b89d)
  }
  for(const end of [-1,1]){
    const y0=ground(end*1.39,-b-1.488)-floor
    put(end*1.386,y0*.5-.127,-b-1.502,.218,Math.abs(y0)+.325,.218,wood)
  }
  // The parapet follows the contour, with a gap for the path up to the door.
  const fenceZ=-b-depth-1.3
  for(const side of [-1,1]){
    let p
    for(let k=0;k<4;k++){
      const dx=(1.4+k*1.22)*side,dy=ground(dx,fenceZ)-floor
      q(dx,dy+.368,fenceZ,.121,.957,.126,id%2?cream:wood)
      const end=[dx,dy+.677,fenceZ]
      if(p){
        q.line(p,end,.056,id%2?cream:wood,cube)
        q.line([p[0],p[1]-.357,p[2]],[end[0],end[1]-.357,end[2]],.046,id%2?cream:wood,cube)
      }
      p=end
    }
  }
  if(id%4===1)flowerBox(frame(porches,center,yaw),-.89,.072,-b-.624,.643,true)
  if(id%5===3&&!shopname){
    const g=frame(porches,center,yaw)
    for(let k=-5;k<=5;k++){
      const tint=k%2?0xcca055:cream
      g(k*.52,2.716,-b-.998,.521,.115,2.45,tint,-.174)
      g(k*.52,2.434,-b-2.164,.521,.206,.05,tint)
    }
  }
}


const pyramid=new T.CylinderGeometry(.03,.707,1,4,1,false,PI/4)
const bell=new T.LatheGeometry([[.024,.46],[.19,.41],[.272,.222],[.32,.038],[.448,-.213],[.509,-.254],[.508,-.312],[.43,-.308],[.378,-.223],[.202,.197],[.022,.325]].map(([x,y])=>new T.Vector2(x,y)),16)
function overlook(scene,tiers){
  const b=new Batch(), trim=new Batch(), garden=new Batch()
  const base=terrainPoint(-783,179,.872), f=frame(b,base), near=frame(trim,base)
  lots.push({solid:true,x:base.x,z:base.z,a:2.84,b:2.84,c:1,s:0,y:base.y+20.2})
  lots.push({x:base.x,z:base.z-1.04,a:3.82,b:5.08,c:1,s:0,y:base.y+.072})
  // A small community clock tower above the fishing cove.
  f(0,-1.044,-1.038,7.47,2.13,10.02,0xbcad95)
  f(0,.018,-1.038,7.63,.111,10.14,0xe0c9a5)
  f(0,5.333,0,4.29,10.585,4.29,0xf6d7ac)
  for(const y of [.5,.96,6.66,10.83,14.66]){
    f(0,y,0,4.638,y===.5?.883:.31,4.638,y===.5?0xad9480:white)
    f(0,y+.197,0,4.821,.089,4.821,y>10?teal:0xcea675)
  }
  f(0,10.51,0,5.035,.155,5.035,0xad6651)
  for(let i=0;i<4;i++){
    const yaw=PI*.5*i, face=f.sub(0,0,0,yaw), frame=near.sub(0,0,0,yaw)
    face(-1.991,5.74,-1.991,.429,9.675,.429,cream)
    face(-1.895,12.697,-1.895,.627,3.722,.627,0xf6dcb4)
    for(const dy of [11.337,14.117])face(-1.895,dy,-1.895,.842,.362,.842,white)
    for(const sign of [-1,1])face.line([sign*1.68,13.039,-1.911],[sign*.852,14.265,-1.911],.124,0x9d5739,cube)
    face(0,8.694,-2.181,2.776,2.768,.201,teal)
    face(0,8.694,-2.294,2.607,2.607,.103,brass)
    board(scene,tiers,face.point(0,8.694,-2.349),yaw,2.453,2.453,'clock',179)
    if(i===0){
      face(0,1.723,-2.272,2.068,3.362,.201,teal)
      frame(0,1.628,-2.398,1.754,3.072,.068,wood)
      for(let x=-.765;x<.82;x+=.219)frame(x,1.612,-2.453,.022,3.067,.038,brown)
      frame(0,1.492,-2.534,.138,.146,.105,brass,0,0,0,bead)
    }else{
      for(const x of [-.545,.545]){
        face(x,3.917,-2.163,.539,2.419,.187,teal)
        frame(x,3.917,-2.279,.641,.086,.096,honey)
        frame(x,2.715,-2.301,.934,.139,.348,cream)
      }
    }
    face(0,14.266,-1.92,3.719,.279,.242,wood)
  }
  f(0,14.361,0,4.25,.399,4.25,brown)
  f(0,13.86,0,.199,.98,.183,iron)
  f(0,12.863,0,2.23,2.417,2.23,0xc18141,0,0,0,bell)
  f(0,12.102,0,.29,.43,.289,brass,0,0,0,bead)
  f(0,15.59,0,5.659,1.627,5.659,0x42706b,0,0,0,pyramid)
  f(0,17.196,0,3.804,3.732,3.804,teal,0,0,0,pyramid)
  f(0,19.439,0,.093,1.679,.096,iron)
  f(0,19.267,0,.385,.373,.385,brass,0,0,0,bead)
  f(0,19.854,0,1.764,.084,.084,brass)
  f(.646,19.854,0,.33,.286,.134,brass,0,0,.68)
  for(let n of [-1,1]){
    flowerBox(frame(garden,base),n*2.325,.089,-2.902,1.581,n===1)
    bench(near.sub(n*2.755,.075,-4.663,n*PI*.5))
  }
  // Descend to the road in equal risers, with a rail on either side.
  const roadEnd=street(0,-783)+1.54
  const top=.074,height=base.y+top-terrainHeight(-783,roadEnd)-.082
  const depth=base.z-6.04-roadEnd,steps=Math.max(3,Math.ceil(height/.182))
  for(let j=0;j<steps;j++){
    const stairY=top-height*(j+1)/steps
    const z=-6.04-(j+.5)*depth/steps
    lots.push({x:base.x,z:base.z+z,a:1.61,b:depth*.501/steps,c:1,s:0,y:base.y+stairY+.036})
    near(0,stairY-.537,z,3.158,1.064,depth/steps+.011,0xab9c87)
    near(0,stairY,z,3.191,.073,depth/steps+.043,0xe8d6b7)
  }
  for(let sign of [-1,1]){
    const x=sign*1.524
    near.line([x,1.137,-5.849],[x,1.112-height,-6.04-depth],.047,teal)
    for(let j=0;j<3;j++)near(x,.598-height*j*.5,-5.849-(depth+.191)*j*.5,.079,1.128,.079,teal)
    for(let k=0;k<3;k++)near(sign*2.653,-.159-k*.321,-6.077,2.115,.292,.06,[0xb2a28f,0xbda98f,0xb1a189][k])
  }
  board(scene,tiers,f.point(0,4.279,-2.169),0,2.881,.718,'なぎさ時計台')
  for(let side of [-1,1]){
    near(side*1.483,2.913,-2.313,.318,.742,.346,0xffdd97)
    near(side*1.483,3.318,-2.313,.533,.31,.539,teal,0,0,0,pyramid)
    near(side*1.483,2.583,-2.313,.417,.123,.45,teal)
  }
  b.bake(scene,537,tiers,material,true)
  trim.bake(scene,136,tiers,material,true)
  garden.bake(scene,44,tiers)
}

function verge(row,side,x){
  // Slide the lamp along its verge when a stairway or path is in the way.
  for(let k=0;k<16;k++){
    const u=x+(k%2?-1:1)*Math.ceil(k/2)*.52
    if(Math.abs(u+775)<2.26)continue
    if(row===0 && side>0 && Math.abs(u+783)<2.22)continue
    let clear=true
    for(let n=0;n<12;n++){
      if(vacant(row,n,side))continue
      const id=(n+13*row)*2+(side===1?4:1),cx=lotX(row,n,side)
      const a=-.169*Math.cos((cx+712)/34)+Math.sin(7.4*id)*.14
      if(Math.abs(u-cx+side*7.5*Math.sin(a))<1.39)clear=false
    }
    if(clear)return u
  }
  return x
}

function festivities(b, row, x,sails){
  // Cloth pennants strung between lamp posts around the village square.
  const pts=[]
  for(const sign of [-1,1]){
    const u=verge(row,sign,x+sign*.82)
    const p=terrainPoint(u,street(row,u)+sign*3.042)
    const mast=frame(b,p)
    mast(0,2.917,0,.108,6.155,.115,iron,0,0,0,cone)
    mast(0,.447,0,.183,1.032,.183,teal,0,0,0,pipe)
    mast(0,5.885,0,.295,.44,.295,white,0,0,0,pipe)
    mast(0,6.192,0,.58,.221,.579,teal,0,0,0,pyramid)
    pts.push(mast.point(0,5.603,0))
  }
  const at=t=>{const p=pts[0].clone().lerp(pts[1],t);p.y-=3.4*t*(1-t);return p}
  for(let i=0;i<13;i++){
    const a=at(i/13),e=at((i+1)/13)
    b.link(a,e,.013,iron,cube)
    sails.pennant(a,e,[0xba554b,0xf4d690,0x4f9294,0xfafbe3][i%4])
  }
}

function gardens(scene,tiers,sails){
  for(let row=0;row<2;row++){
    const signs=new Batch()
    for(let x of [-793,-780.5,-763,-751])festivities(signs,row,x,sails)
    for(let j=0;j<11;j++){
      const x=verge(row,-1,-655-j*18.4),z=street(row,x)
      const post=frame(signs,terrainPoint(x,z-2.525))
      post(0,1.86,0,.106,3.869,.106,0x486775,0,0,0,cone)
      post(0,.274,0,.234,.873,.234,teal,0,0,0,pipe)
      post(0,3.695,0,.288,.436,.288,cream)
      post(0,3.955,0,.491,.222,.49,0x476875,0,0,0,pyramid)
      post(0,3.482,0,.4,.101,.4,0x476875)
      for(let t of [-1,1])for(let u of [-1,1])post(.141*t,3.699,.141*u,.046,.418,.043,teal)
    }
    signs.bake(scene,144,tiers,material,true)
  }
}

function village(scene,tiers,sails,facade){
  lots.length=0
  const ground=new Batch()
  overlook(scene,tiers)
  gardens(scene,tiers,sails)
  lanes(ground)
  ground.bake(scene,446,tiers,pavedStone())
  piazza(scene,tiers,sails,facade)
  rearGardens(scene,tiers,sails)
  for(let i=0;i<2;i++)for(let start=0;start<12;start+=3){
    const homes=new Batch(),joinery=new Batch(),porches=new Batch()
    for(let n=start;n<start+3;n++)for(const side of [-1,1]){
      if(!vacant(i,n,side))cottage(homes,joinery,porches,i,n,side,scene,tiers,sails)
    }
    homes.bake(scene,530,tiers,facade,true)
    joinery.bake(scene,93,tiers,facade,false)
    porches.bake(scene,41,tiers)
  }
}



// Hand painted masonry, laid in staggered courses. Baked into a tiny seamless
// atlas so the steps, roads and cast-iron gutters read equally well from orbit.
function pavedStone(){
  const cvs=document.createElement('canvas')
  cvs.width=512;cvs.height=512
  const ctx=cvs.getContext('2d')
  let seed=186482
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  ctx.fillStyle='#998f82';ctx.fillRect(0,0,512,512)
  for(let j=0;j<16;j++){
    for(let i=0;i<8;i++){
      const x=(i*64+(j%2)*32),y=j*32
      const v=197+rnd()*38,warm=rnd()*11
      for(const xx of [x,x-512]){
        ctx.fillStyle='rgb('+v+','+(v-5)+','+(v-warm-8)+')'
        ctx.beginPath();ctx.roundRect(xx+.7,y+.85,62.5,30.7,1.6);ctx.fill()
        ctx.fillStyle='rgba(255,252,230,.36)';ctx.fillRect(xx+2,y+1,60,1.2)
        ctx.fillStyle='rgba(97,87,74,.31)';ctx.fillRect(xx+2,y+30,60,1.2)
      }
    }
  }
  const tex=new T.CanvasTexture(cvs)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4
  const m=material.clone()
  m.onBeforeCompile=sh=>{
    sh.uniforms.paving={value:tex}
    sh.vertexShader='varying vec3 vQuay;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQuay=position;')
    sh.fragmentShader='uniform sampler2D paving; varying vec3 vQuay;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      vec2 st=vQuay.xz+vec2(.2,.57)*vQuay.y;
      float wash=.93+.07*cos(vQuay.x*.72+vQuay.z*.26)*sin(vQuay.z*1.6-vQuay.x*.44);
      diffuseColor.rgb*=wash*mix(vec3(.89), 1.27*texture2D(paving,st/4.).rgb, .96);`)
  }
  m.customProgramCacheKey=()=> 'nagisa-paving'
  return m
}

// Facade material retains the blue of the sea in windows in daytime. Dusk
// lights appear room-by-room. Cavity shadows are baked at the wall vertices.
function plaster(clock){
  const m=material.clone()
  m.onBeforeCompile=sh=>{
    sh.uniforms.duskBlue=clock.evening
    sh.vertexShader='varying vec3 vTown;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvTown=position;')
    sh.fragmentShader='uniform float duskBlue;varying vec3 vTown;\n'+sh.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float close=1.-smoothstep(18.,90.,length(cameraPosition-vTown));
      vec3 grainPoint=vTown*vec3(23.,6.,23.);
      float wash=.989+.023*sin(3.42*vTown.x+2.9*vTown.z)*sin(2.3*vTown.y+vTown.z)
                        +close*.035*sin(grainPoint.x+grainPoint.z+sin(vTown.y*11.))*cos(grainPoint.y);
      diffuseColor.rgb*=wash;
      if(vColor.b>vColor.r*3.68&&vColor.g<vColor.b*.84&&vColor.r<.081){
        float snd=sin(floor(vTown.y*.17)*4.7+sin(vTown.x*.085)+vTown.z*.04);
        float edge=1.-abs(dot(normalize(cameraPosition-vTown),inverseTransformDirection(normalize(vNormal),viewMatrix)));
        vec3 vgy=normalize(cameraPosition-vTown);
        float glint=.35+.65*smoothstep(-.04,.17,-vgy.y+.13*sin(vTown.x*.348+vTown.z*.432));
        diffuseColor.rgb*=vec3(.57,.78,.89)+.21*edge;
        totalEmissiveRadiance+=vec3(.06,.13,.19)*glint*(1.-duskBlue);
        totalEmissiveRadiance+=vec3(.026,.069,.118)*(.72+.27*cos(vTown.y*2.))*(1.-duskBlue)
          +vec3(1.31,.683,.257)*duskBlue*(.55+.34*snd);
      }`)
  }
  m.customProgramCacheKey=()=> 'nagisa-plaster'
  return m
}

// Subdivided hems are pinned to their own clothesline. Their free edges are
// carried by exactly the same velocity map as the trees and fields.
function laundry(scene,tiers,breeze){
  const clock={time:{value:0},wind:{value:0},evening:{value:0}}
  const canvas=new Batch(), weights=[]
  const pennant=(a,b,tint)=>{
    const phase=1.61*a.z+.13*a.x
    const left=a.clone().lerp(b,.046),right=a.clone().lerp(b,.954)
    const tip=a.clone().lerp(b,.54)
    tip.y-=.468
    for(let j=0;j<3;j++){
      const u=j/3,v=(j+1)/3
      canvas.quad(left.clone().lerp(tip,u),right.clone().lerp(tip,u),
        right.clone().lerp(tip,v),left.clone().lerp(tip,v),tint)
      for(let t of [u,u,v,v])weights.push(.472*t,phase)
    }
  }
  const shirt=(f,x,y,z,w,h,tint,cut='sail',stripe=0)=>{
    const nu=8,nv=10, stop=cut==='shirt',flag=cut==='flag',base=weights.length
    const world=f.point(x,y,z)
    const phase=world.x*1.96+world.z*2.78
    for(let j=0;j<=nv;j++){
      const v=j/nv
      for(let i=0;i<=nu;i++){
        const u=i/nu-.5
        const width=flag?1-v:stop?(v<.07?.66:v<.39?1:.63):1
        const neck=stop?Math.min(.17,Math.cos(u*PI*2)*.19+.02):0
        const vertex=f.point(x+w*u*width,y-h*(v+Math.max(0,neck)*(1-v)*.52),z+Math.sin(7*PI*u+.64)*w*(.024+.016*v))
        canvas.xyz.push(vertex.x,vertex.y,vertex.z)
        canvas.nrm.push(.44,.33,-.816)
        c.setHex(stripe&&(cut==='shirt'?(j%2):j===nv-1)?stripe:tint)
        const shade=.91+.16*Math.cos(u*PI*7-.75)
        canvas.rgb.push(shade*c.r,shade*c.g,shade*c.b)
        weights.push(h*v,phase)
        if(i<nu&&j<nv){
          const a=base*.5+i+j*(nu+1)
          canvas.idx.push(a,a+1,a+nu+1,a+nu+1,a+1,a+nu+2)
        }
      }
    }
  }
  function finish(){
    const m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,emissive:0x1f2533})
    m.onBeforeCompile=sh=>{
      sh.uniforms.airTime=clock.time;sh.uniforms.airWind=clock.wind
      if(breeze) sh.uniforms.airStream=breeze
      sh.vertexShader='attribute vec2 hem;uniform float airTime, airWind;uniform sampler2D airStream;\n'+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float gust=${breeze?'texture2D(airStream,(position.xz-vec2(6.,2.4)*airTime)/128.).r':'.55'};
        float wave=sin(airTime*3.9+hem.y+hem.x*4.+position.x*2.1);
        float lift=airWind*clamp(.13+gust*.51+.12*wave,.0,.73);
        transformed.x+=hem.x*lift;
        transformed.z+=hem.x*(lift*.51+.22*airWind*wave);
        transformed.y+=hem.x*(.423*lift*lift+.035*wave*airWind);`)
    }
    m.customProgramCacheKey=()=> 'nagisa-linen'
    canvas.bake(scene,117,tiers,m)
    tiers.at(-1).mesh.geometry.setAttribute('hem',new T.Float32BufferAttribute(weights,2))
  }
  return {clock,shirt,pennant,finish}
}

// Narrow wooden flower troughs against the railings and window sills.
function sill(f,x,y,z,len,seed){
  const plant=f.sub(x,y,z)
  plant(0,0,0,len,.2,.223,0xb86843)
  plant(0,.073,0,len+.042,.055,.274,0xd99a6b)
  for(let i=0;i<9;i++){
    const leaf=plant.sub((i-4)*len*.1,.118,.002,i*2.393)
    const k=i+seed
    for(let j=0;j<3;j++){
      const ox=.17*Math.sin(2.389*j+k),oz=.164*Math.cos(2.389*j+k)
      leaf.petal([0,0,0],[ox*.53-oz*.58,.092,oz*.52+ox*.55],[ox,.115*Math.sin(k),oz],[ox*.42+oz*.61,.13,oz*.46-ox*.5],j%2?0x46704d:0x86a44e)
    }
    leaf(0,.127+.056*Math.sin(k),-.023,.127,.104,.137,[0xf88170,0xf6c982,0xffeed1,0xfde4b6,0xe98b73][k%5],0,k,.2,bud)
  }
}


// Bay-facing tearoom and market overlook. The slab is level; the individual
// landing steps meet the sloping street at its actual mesh height.
function piazza(scene,tiers,sails,facade){
  const core=new Batch(),details=new Batch(),pots=new Batch()
  const x=-786,z=160,y=terrainHeight(-792,165)+.64
  const center=vec(x,y,z),p=frame(core,center),q=frame(details,center)
  p(0,-5.01,0,17.61,9.97,10.9,0x948672)
  terraceEdge(frame(pots,center))
  p(0,-.14,0,17.99,.245,11.09,0xe1c79e)
  for(let j=0;j<42;j++)p(0,-.02,(j-20.5)*.2634,17.94,.083,.254,[0xc9986c,0xcc9e71,0xd3a977,0xcda273][j%4])
  lots.push({x,y:y+.027,z,c:1,s:0,a:8.98,b:5.54})
  for(let side=0;side<4;side++){
    const m=side%2?5.37:8.87,d=side%2?8.86:5.37
    const turn=q.sub(0,0,0,side*PI*.5)
    for(let j=0;j<=Math.round(m*2);j++){
      const u=m*(j*2/Math.round(m*2)-1)
      if(side===2&&Math.abs(u-.5)<2)continue
      turn(u,.538,-d,.088,1.042,.088,teal)
      turn(u,1.071,-d,.119,.089,.119,honey)
      if(j<Math.round(m*2)&&!(side===2&&Math.abs(u)<2)){
        turn(u+.49,1.015,-d,1.025,.087,.128,wood)
        turn(u+.49,.414,-d,1.025,.056,.074,teal)
      }
    }
  }
  for(let j=0;j<5;j++){
    const a=5.57+(j+.5)*.281
    const g=terrainHeight(x-.5,z+7.04)
    const level=(g+.09-y)*(j+1)/5
    p(-.5,level-.78,a,3.89,1.512,.288,0xb19680)
    p(-.5,level,a,3.932,.085,.32,0xe5c99b)
    lots.push({x:x-.5,z:z+a,y:y+level+.045,c:1,s:0,a:1.968,b:.16})
  }
  // Narrow summer tea shop, striped awning and glass cases.
  const store=p.sub(-4.61,.019,-.973,PI),trim=q.sub(-4.61,.019,-.973,PI)
  lots.push({solid:true,x:x-4.61,z:z-.973,y:y+4.76,c:1,s:0,a:3.68,b:2.729})
  store(0,1.606,0,6.439,3.204,4.51,0xe9d7af)
  store(0,1.346,0,6.51,2.69,4.615,0x437970)
  for(let side of [-1,1]){
    store(3.218*side,3.18,0,.02,1.127,4.51,0xffe5b7,0,0,0,gable)
    store(0,3.677,1.371*side,7.27,.161,3.026,0x4b6269,side*.418)
    for(let j=0;j<16;j++)trim(-3.535+j*.47,3.766,1.371*side,.048,.043,3.019,0x637982,side*.418)
    trim(3.302*side,1.788,0,.119,1.337,3.85,glass)
    for(let t=-2;t<=2;t++)trim(3.369*side,1.8,.968*t,.077,1.465,.106,wood)
    for(let t of [1.071,2.458])trim(3.359*side,t,0,.145,.102,4.06,wood)
    const glazing=trim.sub(0,0,0,side===1?PI:0)
    glazing(0,1.625,-2.325,5.965,1.628,.07,glass)
    for(let j=-6;j<=6;j++)glazing(j*.496,1.631,-2.391,.056,1.731,.07,0xf5ddb0)
    for(let t of [.778,1.969,2.457])glazing(0,t,-2.401,6.021,.076,.06,cream)
    glazing(0,.847,-2.447,6.572,.123,.57,honey)
    for(let j=0;j<32;j++)glazing(-3.129+j*.202,.383,-2.32,.18,.745,.04,0x41665b)
  }
  store(0,4.298,0,7.36,.169,.23,0x344d58)
  for(let j=0;j<17;j++){
    const tint=j%2?0xf6e8ca:0xb7503a
    store((j-8)*.394,2.647,-3.155,.394,.093,1.708,tint,-.24)
    trim((j-8)*.394,2.32,-3.98,.392,.265,.061,tint)
    trim((j-8)*.394,2.205,-3.98,.388,.143,.058,tint,0,0,0,bud)
  }
  for(const side of [-1,1]){
    const dx=side*3.17
    trim(dx,1.27,-3.958,.098,2.51,.084,brown)
    trim.line([dx,1.801,-3.958],[dx,2.47,-3.229],.035,wood,cube)
  }
  store(0,3.271,-3.222,3.467,.778,.094,teal)
  for(const u of [-1.408,1.408])trim(u,3.013,-3.222,.066,.687,.068,brown)
  board(scene,tiers,store.point(0,3.271,-3.271),PI,3.401,.727,'喫 茶　海　風',123)
  board(scene,tiers,store.point(0,3.271,-3.173),0,3.401,.727,'海　風　CAFE',79)
  for(let j=0;j<7;j++){
    const qx=-2.16+j*.151
    trim(qx,1.02,-2.535,.112,.233,.112,[0x4fa59b,0x907142,0x477984][j%3],0,0,0,pipe)
    trim(qx,1.148,-2.535,.065,.13,.065,0x388585,0,0,0,pipe)
    trim(qx,1.041,-2.535,.118,.079,.118,white,0,0,0,pipe)
  }
  // A chalkboard on a little easel at the end of the bar.
  const easel=trim.sub(-3.539,0,-3.357,-.26)
  easel(0,.763,0,.771,1.065,.111,wood)
  board(scene,tiers,easel.point(0,.763,-.057),PI-.26,.719,1.014,'menu',34)
  for(let k of [-1,1]){
    easel(k*.321,.23,0,.047,.413,.053,wood)
    easel.line([k*.321,.107,.522],[k*.321,1.231,0],.028,wood,cube)
  }
  // Handrail-side doorway and a small transom on the east wall.
  const opening=trim.sub(0,0,0,PI*.5)
  opening(0,1.186,-3.455,1.322,2.32,.17,0x85573c)
  opening(0,1.638,-3.555,1.056,1.09,.043,glass)
  opening(0,1.628,-3.59,.06,1.174,.047,cream)
  opening(0,1.628,-3.59,1.061,.061,.047,cream)
  opening(.482,1.084,-3.591,.119,.092,.149,brass,0,0,0,bead)
  for(let j=-3;j<=3;j++)opening(j*.151,.583,-3.563,.13,.758,.041,0xa96f44)
  for(const k of [-1,1])sill(opening,k*1.492,1.038,-3.544,1.321,k+1)
  for(let j=0;j<3;j++){
    const t=trim.sub(-.98+j*.85,.065,-3.384)
    t(0,.671,0,.442,.102,.442,0xb96740,0,0,0,pipe)
    for(let k=0;k<4;k++)t(.131*Math.cos(k*1.571),.316,.131*Math.sin(k*1.571),.046,.639,.046,brown)
  }
  function umbrella(a,b,shade,phase){
    const f=q.sub(a,.039,b,phase)
    f(0,1.32,0,.046,2.674,.046,wood,0,0,0,pipe)
    f(0,2.747,0,.102,.204,.102,brass,0,0,0,bead)
    f(0,.752,0,1.31,.087,1.31,0xb67945,0,0,0,pipe)
    f(0,.663,0,1.242,.104,1.242,brown,0,0,0,pipe)
    f(0,.384,0,.168,.726,.168,teal,0,0,0,pipe)
    const ray=(a,r,h)=>[r*Math.cos(a),h,r*Math.sin(a)]
    for(let i=0;i<12;i++){
      const a=i*PI/6,b=a+PI/6,tint=i%2?0xffefd4:shade
      const A=ray(a,.706,2.529),B=ray(b,.706,2.529),C=ray(a,1.73,2.121),D=ray(b,1.73,2.121)
      f.petal([0,2.71,0],B,A,A,tint)
      f.petal(A,B,D,C,tint)
      f.petal(C,D,ray(b,1.73,1.976),ray(a,1.73,1.976),tint)
      f.line(A,C,.011,cream,cube)
    }
    for(let j of [0,1,2]){
      const r=f.sub(0,0,0,2*PI*j/3)
      r(0,.438,.952,.407,.078,.462,wood)
      for(let k of [-1,1]){
        r(k*.176,.23,.775,.034,.474,.044,teal)
        r(k*.176,.415,1.144,.035,.828,.044,teal,.092)
      }
      for(let h of [.72,.842])r(0,h,1.126+h*.09,.434,.084,.058,wood)
    }
    for(let sign of [-1,1]){
      f(sign*.36,.835,.044,.277,.027,.277,white,0,0,0,pipe)
      f(sign*.36,.919,.044,.138,.149,.138,cream,0,0,0,pipe)
      f(sign*.36,.989,.044,.119,.02,.119,brown,0,0,0,pipe)
      f(sign*.431,.919,.044,.074,.066,.022,cream,0,0,0,bead)
    }
  }
  umbrella(1.517,-2.855,0x478887,.92)
  umbrella(5.927,-2.85,0xeaac4f,.47)
  umbrella(5.934,2.255,0xce7355,.12)
  for(let i=0;i<5;i++)sill(frame(pots,center),-7.2+i*3.54,.91,-5.414,2.2,i)
  for(let n of [-1,1])flowerBox(frame(pots,center),-.5+n*3.86,.048,4.928,2.25,n===1)
  // Rippling entrance curtains on the storefront.
  trim.line([.785,2.12,-3.811],[2.986,2.12,-3.811],.027,wood,cube)
  for(let i=0;i<4;i++)sails.shirt(trim,1.1+i*.524,2.12,-3.811,.5,.623,0x385b67,'sail',0xf3d8a5)
  core.bake(scene,319,tiers,facade,true)
  details.bake(scene,113,tiers,facade,true)
  pots.bake(scene,57,tiers)
}


// Timber bays disrupt the eaves at irregular intervals. On some roofs the
// cross-gable reaches the ground; the others carry a recessed dormer.
function attic(u,t,x,h,b,tilt,wall,tint,shutter,span=1.13){
  const run=Math.tan(tilt)
  const back=3.2, base=h+.346, front=-b-.324, step=.727, rise=span*.72
  const pitch=Math.atan(.72)
  const cap=t.sub(x,base,front)
  cap(0,step*.5,.772,span*2,step,1.52,wall)
  cap(0,step,.009,1,rise,span*2,wall,0,PI*.5,0,gable)
  for(let k of [-1,1]){
    const r=Math.max(.57,(step+rise+.31)/run-.1)
    cap(k*span*.5,step+rise*.5+.079,r*.5-.206,(span+.328)/Math.cos(pitch),.118,r+.26,tint,0,0,-k*pitch)
    cap(k*span*.5,step+rise*.5+.022,-.34,(span+.38)/Math.cos(pitch),.133,.103,brown,0,0,-k*pitch)
    cap(k*span*.829,.339,-.035,.093,.82,.112,wood)
  }
  cap(0,.493,-.036,span*1.35,.945,.143,shutter)
  cap(0,.493,-.12,span*1.09,.771,.07,glass)
  cap(0,.496,-.163,.052,.77,.049,cream)
  cap(0,.04,-.158,span*1.51,.095,.283,white)
  cap(0,step+rise+.105,1.183,.11,.099,3.031,brown)
}

function cafeFront(scene,tiers,sails,center,yaw,put,q,a,b,id,shutter,shoptitle){
  const shop=put.sub(0,0,-b),f=q.sub(0,0,-b)
  const color=[0x995046,0x507d79,0xd59052,0x4d7185][id%4]
  for(const side of [-1,1]){
    const k=(a+1.18)*.5*side
    shop(k,1.382,-.208,a-1.29,2.308,.28,0x775441)
    shop(k,1.57,-.39,a-1.451,1.718,.13,glass)
    for(let j=0;j<5;j++)f(k+(j*.25-.5)*(a-1.405),1.593,-.484,.05,1.789,.044,0xf4d2a7)
    f(k,2.04,-.49,a-1.388,.058,.042,cream)
    f(k,.733,-.584,a-1.119,.095,.485,wood)
    for(let j=0;j<4;j++){
      const u=k+j*.159-.22
      f(u,.928,-.649,.118,.35,.11,[0xd2a658,0x427c73,0x9e6545,0x419490][j],0,0,0,pipe)
      f(u,1.106,-.649,.075,.108,.075,teal,0,0,0,pipe)
      f(u,.933,-.649,.127,.091,.127,white,0,0,0,pipe)
    }
  }
  for(let j=0;j<19;j++){
    const k=a*.106, dx=(j-9)*k
    const tint=j%2?0xfae8c9:color
    shop(dx,2.842,-1.201,k,.099,2.48,tint,-.204)
    f(dx,2.483,-2.41,k,.228,.062,tint)
  }
  for(const side of [-1,1]){
    const dx=(a-.29)*side
    const post=shop.point(dx,0,-2.338),floor=terrainHeight(post.x,post.z)-center.y
    shop(dx,(floor+2.453)*.5,-2.338,.102,Math.max(.285,2.703-floor),.106,wood)
    f.line([dx,1.764,-2.338],[dx,2.678,-1.488],.043,wood,cube)
    const z=-1.973
    f(dx-side*.32,2.113,z,.277,.435,.274,0xf4a362,0,0,0,bead)
    f(dx-side*.32,2.478,z,.042,.39,.047,dark)
  }
  f.line([-.928,2.423,-.771],[.914,2.423,-.771],.028,wood,cube)
  for(let i=0;i<4;i++)sails.shirt(f,-.646+i*.43,2.413,-.771,.409,.54,shutter,'sail',white)
  const panel=f.sub(.32,2.701,-2.474)
  panel(0,0,0,3.44,.648,.124,0x4b493d)
  board(scene,tiers,panel.point(0,0,-.063),yaw,3.36,.572,shoptitle,66)
  for(const side of [-1,1])sill(f,side*(a-.756),.547,-.789,1.216,id)
}

function vending(scene,tiers,p,yaw){
  p(0,.934,0,.978,1.823,.762,0x458287)
  p(0,1.273,-.389,.899,.959,.073,0xf9ecdb)
  p(0,.63,-.394,.379,.247,.071,0xc5c4ac)
  p(0,.63,-.436,.157,.044,.023,iron)
  p(.292,.639,-.431,.087,.14,.038,red)
  p(0,.273,-.398,.797,.225,.093,0x30414c)
  p(0,.193,-.454,.752,.044,.151,iron)
  for(let j=0;j<3;j++){
    const y=1.507-.279*j
    p(0,y-.091,-.435,.82,.041,.082,teal)
    for(let i=0;i<6;i++){
      const dx=.134*(i-2.5)
      p(dx,y,-.433,.092,.149,.092,[0xefb346,teal,0x527fb4,red,sage,0xebe1cd][(i+j)%6],0,0,0,pipe)
      p(dx,y+.079,-.433,.062,.026,.062,iron,0,0,0,pipe)
      p(dx,y-.113,-.47,.063,.036,.029,honey)
    }
  }
  board(scene,tiers,p.point(0,1.702,-.441),yaw,.82,.115,'N A G I S A',28)
}

function stationTrim(scene,tiers,sails){
  const origin=landAt(930,16.5),yaw=heading(930),work=new Batch(),fine=new Batch()
  const f=frame(work,origin,yaw),q=frame(fine,origin,yaw)
  const pitch=Math.atan2(2.15,3.6)
  for(const side of [-1,1]){
    const row=f.sub(0,0,0,side<0?0:PI)
    row(0,5.105,-1.856,12.772,.14,4.62,0x446271,-pitch)
    for(let i=-13;i<=13;i++)row(i*.48,5.196,-1.856,.051,.042,4.58,0x557484,-pitch)
    row(0,3.896,-3.808,12.848,.166,.127,teal)
    for(let end of [-1,1]){
      row(end*6.342,5.076,-1.875,.168,.182,4.546,wood,-pitch)
      row(end*5.667,2.264,-3.178,.154,3.62,.162,0x356465)
      for(let y of [1.096,3.324])row(end*3.579,y,-3.363,3.722,.129,.359,teal)
      for(let j=0;j<6;j++)row(end*(1+j*.678),2.321,-3.117,.057,2.716,.062,0xc7b88e)
    }
    row(0,3.759,-3.307,11.651,.211,.447,brown)
    for(let i=-9;i<=9;i++)row(i*.601,3.729,-3.527,.09,.111,.597,wood,-pitch)
    const end=row.sub(0,0,0,PI*.5)
    end(0,3.945,-5.866,6.494,.242,.223,wood)
    for(let i=-2;i<=2;i++)end(i*.744,4.894-Math.abs(i)*.212,-6.072,.105,1.706-Math.abs(i)*.424,.093,wood)
    end(0,4.782,-6.147,1.349,.833,.072,teal)
    for(let k=-3;k<=3;k++)end(0,4.782+k*.105,-6.211,1.248,.057,.068,0xdabf91)
  }
  f(0,6.286,0,12.984,.195,.244,0x455565)
  const back=f.sub(0,0,0,PI),a=terrainHeight(-931.2,119.1)-origin.y
  back(0,.013,-4.055,11.792,.821,1.938,0xbfa88d)
  for(let j=0;j<5;j++){
    const yy=.428+(a-.334)*(j+1)/5
    back(0,yy-.473,-5.129-j*.225,3.66,.88,.247,0xa29d89)
    back(0,yy-.035,-5.129-j*.225,3.812,.089,.256,cream)
  }
  back(0,3.614,-4.12,11.747,.117,2.143,0x437b70,-.135)
  for(const dx of [-5.417,-2.031,2.031,5.417]){
    back(dx,1.963,-4.951,.135,3.157,.128,teal)
    back.line([dx,2.711,-4.96],[dx,3.453,-4.187],.054,wood,cube)
  }
  back(0,3.213,-4.99,3.132,.724,.198,teal)
  back(0,1.662,-3.337,.93,2.351,.087,0x855336)
  back(0,2.02,-3.402,.731,1.127,.065,0x536c72)
  for(let j of [-1,0,1])back(j*.158,2.01,-3.456,.037,1.158,.055,wood)
  back(0,2.011,-3.464,.792,.049,.056,wood)
  back(.279,1.476,-3.474,.134,.135,.15,brass,0,0,0,bead)
  for(const side of [-1,1]){
    const tr=back.sub(0,0,0,side*PI*.5)
    tr(0,2.412,-5.915,1.334,.054,.057,cream)
    tr(0,2.412,-5.924,.064,1.16,.069,cream)
    tr(0,3.136,-5.997,2.011,.139,.689,teal,-.217)
    for(const k of [-1,1]){
      tr(k*1.354,2.221,-5.797,.142,3.564,.14,teal)
      tr(k*.846,2.36,-5.894,.355,1.276,.11,teal)
      tr(k*.846,2.36,-5.966,.151,1.276,.11,sage)
    }
    sill(tr,0,1.709,-5.994,1.422,side+1)
  }
  board(scene,tiers,back.point(0,3.213,-5.092),yaw+PI,3.029,.636,'な ぎ さ 駅')
  for(let x of [-3.732,3.732])bench(back.sub(x,.429,-3.769))
  const flower=frame(fine,origin,yaw+PI)
  for(let x of [-3.706,3.706])flowerBox(flower,x,.439,-4.732,2.461,x>0)
  const stationMachine=track(fine,920.819,7.418,.799)
  vending(scene,tiers,stationMachine,heading(920.819))
  const kiosk=track(fine,906.11,7.195,.79)
  for(let j=0;j<8;j++){
    const x=-.663+.101*j
    kiosk(x,1.036,-.913,.078,.188,.078,j%2?0x50a8b7:0x4e9290,0,0,0,pipe)
    kiosk(x,1.139,-.913,.047,.062,.047,cream,0,0,0,pipe)
  }
  kiosk.line([.203,1.723,-1.461],[.889,1.723,-1.461],.019,brown,cube)
  sails.shirt(kiosk,.545,1.723,-1.461,.642,.603,teal,'sail',white)
  for(let k of [-1,1]){
    const x=4.67*k
    const corner=f.point(x,0,-4.685),drop=terrainHeight(corner.x,corner.z)-origin.y
    flowerBox(q,x,drop-.024,-4.685,1.951,k>0)
  }
  work.bake(scene,197,tiers,material,true)
  fine.bake(scene,75,tiers)
}


// Sea wall at the tearoom, with weathered brick and hanging nasturtiums.
function terraceEdge(q){
  for(let side=0;side<4;side++){
    const span=side%2?10.904:17.616,d=side%2?8.81:5.455
    const turn=q.sub(0,0,0,side*PI*.5)
    for(let i=0;i<22;i++){
      const y=-.232-i*.388
      let x=-span*.5
      for(let j=0;x<span*.5;j++){
        const r=Math.min(x+.881+.29*Math.sin(i*32+j*55),span*.5)
        const m=turn.point((x+r)*.5,y,-d)
        if(terrainHeight(m.x,m.z)<m.y+.488){
          turn.petal([x,y,-d],[x,y-.373,-d],[r-.019,y-.373,-d],[r-.019,y,-d],[0xaf9d85,0xb5a693,0xc3b49c,0xb2a28c,0xac9680][(i*31+j*47)%5])
        }
        x=r
      }
    }
    for(let l=0;l<span*1.638;l++){
      const u=Math.sin(l*22.529+1.47)*span*.482
      if(side===2&&Math.abs(u+.5)<2.77)continue
      let last=[u,0,-d-.039]
      for(let j=0;j<6+4*Math.sin(l*2.687);j++){
        const t=u+.08*Math.sin(j*1.7)
        const here=[t,-.12-.149*j,-d-.113]
        turn.line(last,here,.012,0x437448,cube);last=here
        const m=turn.sub(...here,j%2?.55:-.39)
        for(const k of [-1,1]){
          m.petal([0,0,.017],[k*.075,-.118,-.032],[k*.24,-.09,-.141],[k*.136,.07,-.055],[0x608445,0x769343,0x59904d,0xa1af57][(l*k+400+j)%4])
        }
        if((j+l)%5===1)m(.057,-.083,-.116,.104,.118,.12,j%2?0xff9e61:0xffcc74,0,0,0,bud)
      }
    }
  }
}
function rearGardens(scene,tiers,sails){
  const fine=new Batch()
  // Hand-trimmed terraces above the square, shaded pergola and a washing line
  // between two old timbers. All posts are extended into the sampled hill.
  function gardenLine(x,z,angle,count){
    const origin=terrainPoint(x,z),f=frame(fine,origin,angle)
    const y=(u,v)=>{const k=f.point(u,0,v); return terrainHeight(k.x,k.z)-origin.y}
    let prev
    for(let j=0;j<=count;j++){
      const u=j*1.249,k=y(u,0)
      f(u,k+.302,0,.133,1.137,.146,0xab8361)
      f(u,k+.879,0,.172,.068,.179,white)
      if(j>0){
        for(let h of [.29,.682])f.line([u-1.249,prev+h,0],[u,k+h,0],.048,0xc9a876,cube)
      }
      prev=k
    }
  }
  for(const w of [[-752,187,-.04,8],[-751.26,187.04,-1.42,8],[-751.3,198,.09,7],[-787,189,-.27,7],[-781.7,191,-1.45,9],[-770.6,193,.31,7]])gardenLine(...w)
  const origin=terrainPoint(-747,190,2.45)
  const cloth=frame(fine,origin,.09)
  for(let side of [-1,1]){
    const k=cloth.point(3.135*side,0,0)
    const level=k.y-terrainHeight(k.x,k.z)
    cloth(3.135*side,-level*.5,0,.087,level+.37,.083,wood)
    cloth(3.135*side,0,0,.138,.127,.126,cream)
  }
  const sagAt=x=>-.177*Math.cos(x*.49)
  for(let j=0;j<6;j++){
    const x=(j-2.5)*.98
    const h=sagAt(x)
    cloth.line([x-.47,h,0],[x+.47,h,0],.013,iron,cube)
    if(j===0)cloth.line([-3.135,0,0],[x-.47,h,0],.013,iron,cube)
    if(j===5)cloth.line([x+.47,h,0],[3.135,0,0],.013,iron,cube)
    else cloth.line([x+.47,h,0],[x+.51,sagAt(x+.98),0],.013,iron,cube)
    sails.shirt(cloth,x,h,0,.922,j===2?1.42:1.023,[0x89bdd5,0xfffae9,0xfff9df,0xe5af82,0xf1d89d,0xfff3ed][j],j%2===0?'sail':'shirt',j===4?0xc08763:0x8cbecc)
  }
  fine.bake(scene,128,tiers,material,true)
}

export function createVillages(scene,breeze=null) {
  const tiers=[]
  const sails=laundry(scene,tiers,breeze),facade=plaster(sails.clock)
  wireLine(scene,tiers)
  const flashes=station(scene,tiers,sails.clock,breeze)
  stationTrim(scene,tiers,sails)
  village(scene,tiers,sails,facade)
  const exit=landAt(930,16.5),yaw=heading(930)
  lots.push({solid:true,x:exit.x,z:exit.z,a:6.245,b:3.565,c:Math.cos(yaw),s:Math.sin(yaw),y:exit.y+6.55})
  sails.finish()
  return {update(time,camera,dusk,quality,wind,s=0) {
    sails.clock.time.value=time
    sails.clock.evening.value=dusk
    sails.clock.wind.value=wind
    const lod=quality==='low'?.58:1
    for(const t of tiers){
      const range=t.r+t.range*(t.range<220?lod:1)
      t.mesh.visible=camera.position.distanceToSquared(t.center)<range*range
    }
    flashes.color.setScalar(Math.abs(s-901)<74&&Math.sin(time*9)>0?1.55:.19)
    lamp.color.setScalar(1+dusk*2.2)
  }}
}
