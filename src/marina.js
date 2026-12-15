import * as T from './three.module.js'
import { terrainHeight } from './route.js'
import { shopAtlas, pavers, textiles, harbourPlaster } from './quayside.js'

const colour=new T.Color(), white=0xfff8e9, gold=0xffb32e, navy=0x193955, turquoise=0x138d99, red=0xe14c36, green=0x31707a, iron=0x37434b
const timber=0x965932, rope=0xd8c6a0, stone=0xbdb7ac, glass=0x21516c, silver=0xcad8d7, cream=0xf1dcaf
const acc=[0xcf3b33,0x167ba1,0xfaa822,0x238979,0x2462a4,0xed7451]

// The beach is a crescent of pale sand laid over the steeper old shore.
// This is also the collision surface used by the free camera.
const beachLevel=(x,z)=> (z-18.6)*.131 - .0000064*(x+873)**4 + .065*Math.sin(x*.48+z*.37)
const houses=[
    [-951,31.18,8.9,2,0xffdfa3,navy,0xbd4c2e],
    [-942.48,33,7.23,3,0xf7e8c8,green,0xa95234],
    [-933.5,33.59,9.57,2,0xf8b589,0xb92f23,0xd96b38],
    [-921.1,33.26,9.39,2,0xffe7be,turquoise,0xc15d39],
    [-911.84,33.94,7.71,3,0xf1a46f,navy,0x9a422c],
    [-902,34.21,9.05,2,0xe8d9b8,0xb43323,0xb5492d]
  ]
const branches=[-18.44,-8.12,1.17,17.6]
const deck=2.36
export function marinaWalls(p){
  if(p.z<30||p.z>45||p.x< -962||p.x> -890)return
  for(const [x,z,w,n] of houses){
    if(p.y>=deck+4.4+(n-1)*2.85)continue
    const dx=w*.5+.34-Math.abs(p.x-x),dz=3.81-Math.abs(p.z-z-3.4)
    if(dx<=0||dz<=0)continue
    if(dx<dz)p.x+=p.x<x?-dx:dx
    else p.z+=p.z<z+3.4?-dz:dz
  }
}
export function marinaFloor(x,z){
  if(x < -971 || x > -845 || z>46 || z< -51) return -100
  let y=(x>=-897 && x<=-847 && z>=12) ? Math.min(2.68,beachLevel(x,z)) : -100
  if(x>=-957 && x<=-896 && z>=25 && z<=38) y=Math.max(y,deck)
  if(x>=-965 && x< -957 && Math.abs(z-26.24)<1.3)y=Math.max(y,deck)
  if(x>=-896 && x< -892.37 && Math.abs(z-30)<1.96)y=Math.max(y,deck-.159*(x+896)/.34)
  if(z>=30.8)for(const [cx,front,w,n] of houses){
    const u=Math.abs(cx-x)
    if(u<=w*.5+.24 && z>=front-.3 && z<=front+7.1){
      y=Math.max(y,deck+3.57+(n-1)*2.85+2.01*(1-2*u/w))
    }
  }
  const dx=Math.min(Math.abs(x+943),Math.abs(x+911))
  if(dx<1.43&&z>=-19.3&&z<25)y=Math.max(y,1.01+(Math.max(19,z)-19)*.225)
  if(dx<8.54&&branches.some(b=>Math.abs(b-z)<.62))y=Math.max(y,1.03)
  if(x>=-968&&x<=-943&&Math.abs(z+39.96+(x+955.28)*.344)<2.21)y=Math.max(y,2.3)
  if(x>=-969 && x<=-965 && z>=-36)y=Math.max(y,2.27)
  return y
}


// All static parts are baked to indexed, vertex-coloured batches. Moving boats
// share hull templates, each with its own heading, roll and heave.
const v=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
const up=v(0,1,0), unitBox=new T.BoxGeometry(), ball=new T.SphereGeometry(1,8,6), stick=new T.CylinderGeometry(1,1,1,7)
const rock=new T.DodecahedronGeometry(1,0)
const cylCache=new Map()
function drum(n){
 if(!cylCache.has(n))cylCache.set(n,new T.CylinderGeometry(1,1,1,n))
 return cylCache.get(n)
}
class Batch {
  p=[]; n=[]; c=[]; i=[]
  // Local object systems allow chairs, people and boats to be turned as a whole.
  frame=new T.Matrix4()
  at(x,y,z,a,s,fn){
    const old=this.frame
    this.frame=old.clone().multiply(new T.Matrix4().makeRotationY(a).scale(v(s,s,s)).setPosition(x,y,z))
    fn()
    this.frame=old
  }
  add(g,x,y,z,w,h,d,tint,q){
    const m=new T.Matrix4().compose(v(x,y,z),q||new T.Quaternion(),v(w,h,d))
    m.premultiply(this.frame)
    const nm=new T.Matrix3().getNormalMatrix(m),pt=v(),nn=v()
    const {position,normal}=g.attributes, first=this.p.length/3
    colour.set(tint)
    for(let i=0;i<position.count;i++){
      pt.fromBufferAttribute(position,i).applyMatrix4(m)
      nn.fromBufferAttribute(normal,i).applyMatrix3(nm).normalize()
      this.p.push(pt.x,pt.y,pt.z);this.n.push(nn.x,nn.y,nn.z)
      const ao=.94+.06*nn.y
      this.c.push(colour.r*ao,colour.g*ao,colour.b*ao)
    }
    if(g.index){for(let j=0;j<g.index.count;j++)this.i.push(first+g.index.getX(j))}
    else for(let j=0;j<position.count;j++)this.i.push(first+j)
  }
  box(x,y,z,w,h,d,c,rx=0,ry=0,rz=0){
    this.add(unitBox,x,y,z,w,h,d,c,new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ')))
  }
  oval(x,y,z,w,h,d,c){this.add(ball,x,y,z,w,h,d,c)}
  cyl(x,y,z,r,h,c,n=14){this.add(drum(n),x,y,z,r,h,r,c)}
  link(a,b,r,c){
    const dir=v().fromArray(b).sub(v().fromArray(a)), len=dir.length()
    this.add(stick,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,r,len,r,c,new T.Quaternion().setFromUnitVectors(up,dir.normalize()))
  }
  face(points,c,occlusion){
    const p=points.map(a=>v().fromArray(a).applyMatrix4(this.frame))
    const n=v().crossVectors(v().subVectors(p[1],p[0]),v().subVectors(p[2],p[0])).normalize()
    const base=this.p.length/3
    colour.set(c)
    p.forEach((q,i)=>{
      this.p.push(q.x,q.y,q.z);this.n.push(n.x,n.y,n.z)
      const k=occlusion?.[i]??1
      this.c.push(colour.r*k,colour.g*k,colour.b*k)
      if(i>=2)this.i.push(base,base+i-1,base+i)
    })
  }
  mesh(parent,material,name,reflect=true,castShadow=true){
    const g=new T.BufferGeometry()
    for(const [key,src] of [['position',this.p],['normal',this.n],['color',this.c]])g.setAttribute(key,new T.Float32BufferAttribute(src,3))
    g.setIndex(this.i);g.computeBoundingSphere()
    const m=new T.Mesh(g,material); m.castShadow=castShadow;m.receiveShadow=true
    m.name=name;m.userData.reflect=reflect;parent.add(m)
    return m
  }
}
function makeYacht(style,sail,paint){
  const g=new Batch()
  // Boat points toward local +Z. Bow and transom have different lofts.
  const sections=[[-4.2,1.14,1.03],[-3.8,1.35,.94],[-2.3,1.51,.86],[-.5,1.58,.82],[.8,1.49,.83],[2.5,1.08,.93],[3.62,.58,1.08],[4.52,.033,1.38]]
  const teak=0xc78e54
  const edge=([z,w,h],s)=>[[s*w*.49,-.59,z*.93],[s*w*.81,.04,z*.973],[s*w*.92,.27,z*.987],[s*w*.965,h-.216,z*.996],[s*w*.99,h-.14,z*.998],[s*w,h,z]]
  for(let i=0;i<sections.length;i++){
    const a=sections[i], l=edge(a,-1), r=edge(a,1)
    if(i===0||i===sections.length-1)for(let j=0;j<5;j++)g.face([l[j],r[j],r[j+1],l[j+1]],j===0?navy:paint)
    if(!i)continue
    const b=sections[i-1]
    g.face([edge(b,-1)[5],edge(b,1)[5],r[5],l[5]],teak)
    for(const s of [-1,1]){
      const p=edge(a,s), q=edge(b,s)
      for(let k=0;k<5;k++)g.face([p[k],q[k],q[k+1],p[k+1]],[0x2c4d63,navy,paint,paint===white?turquoise:white,white][k])
      g.link(p[5],q[5],.047,white)
      const top=t=>[t[0],t[1]+.55,t[2]]
      g.link(p[5],top(p[5]),.018,silver); g.link(top(p[5]),top(q[5]),.014,silver)
      if(i===2||i===4){
        g.link(top(p[5]),[p[5][0]+.086*s,.57,p[5][2]],.017,rope)
        g.oval(p[5][0]+.105*s,.51,p[5][2],.118,.315,.119,white)
        g.cyl(p[5][0]+.105*s,.758,p[5][2],.078,.086,navy,7)
      }
    }
  }
  // Cockpit, traveller, transom steps and cabin glazing.
  g.box(0,.93,-3.13,2.13,.19,1.87,white)
  g.box(0,1.05,-3.1,1.98,.068,1.8,teak)
  for(const s of [-1,1]){
    g.box(.96*s,1.19,-3.02,.26,.27,1.89,white)
    g.box(.96*s,1.35,-3.02,.27,.055,1.85,paint===white?navy:paint)
  }
  g.box(0,1.06,0,2.10,.435,4.40,white)
  g.box(0,1.40,-.23,1.91,.325,3.29,glass)
  for(const z of [-1.87,-.58,.46,1.41])g.box(0,1.398,z,1.945,.34,.08,white)
  g.box(0,1.595,-.225,2.12,.13,3.51,white)
  g.box(0,1.68,-.87,1.06,.075,.95,0x557f92)
  for(const s of [-1,1])g.link([s*.61,1.72,-1.78],[s*.61,1.72,1.44],.029,timber)
  if(style===2){
    g.box(0,1.92,-.6,1.73,.56,1.73,glass)
    g.box(0,2.23,-.75,1.97,.085,2.34,white)
    for(const s of [-1,1]){
      g.link([s*.81,1.71,.23],[s*.81,2.25,-.17],.056,white)
      g.link([s*.83,1.71,-1.5],[s*.83,2.25,-1.52],.056,white)
    }
    g.cyl(0,2.75,-1.32,.04,1.07,white)
    g.oval(0,2.63,-1.32,.45,.102,.12,white)
    g.box(0,.29,-4.42,1.4,.19,.58,teak)
    return g
  }
  const mast=style===1?11.47:10.22
  g.cyl(0,(mast+1.63)/2,.31,.058,mast-1.62,silver,10)
  g.link([0,2.41,.32],[.13,2.46,-3.81],.058,silver)
  g.link([0,mast-.27,.31],[0,1.43,4.43],.015,silver)
  g.link([0,mast-.1,.31],[0,1.65,-4.08],.011,rope)
  g.link([-.74,5.36,.31],[.74,5.36,.31],.032,white)
  for(const s of [-1,1]){
    const joint=[s*.74,5.36,.31]
    g.link([0,mast-.46,.31],joint,.012,silver)
    g.link(joint,[s*1.42,.97,.21],.014,rope)
    g.link(joint,[s*1.32,.96,-1.52],.013,rope)
  }
  g.flagTip=g.p.length+6
  g.face([[0,mast-.11,.295],[0,mast-.44,.295],[.4,mast-.28,-.51]],red)
  if(sail){
    g.sheetStart=g.p.length
    for(const fore of [false,true]){
      const pt=(u,v)=>{
        const l=(fore?3.92:-4.08)*(1.-v)
        const off=fore?1.44:2.54
        return [(1.-v)*(.087+Math.sin(u*3.141593)*.65+u*(fore?.13:.21)),off+v*(mast-off-(fore?.92:.45))+.16*u*(1-v),.31+l*u+(fore?.15:-.11)]
      }
      const bands=[0,.065,.15,.205,.285,.48,.68,.83,.932,.992]
      for(let i=0;i<bands.length-1;i++){
        const a=bands[i],b=bands[i+1]
        const cloth=(!fore && (i===1||i===3))? (paint===white?turquoise:paint) : fore?0xf6e7c7:0xfffefa
        for(let j=0;j<6;j++){
          const u=j/6,w=(j+1)/6
          g.face([pt(u,a),pt(w,a),pt(w,b),pt(u,b)],cloth,[.88+.18*u,.88+.18*w,.92+.18*w,.92+.18*u])
        }
      }
    }
  } else {
    g.link([0,2.54,.32],[.13,2.59,-3.69],.172,navy)
    for(let k=0;k<5;k++)g.link([.034*k,2.54,.22-k*.9],[.034*k,2.54,.13-k*.9],.178,white)
    g.link([0,mast-.85,.31],[0,1.40,4.48],.069,white)
  }
  return g
}

function addFleet(parent,mat){
  const boats=[], variants=new Map(),rigs=[]
  const ropes=new Batch()
  // Rock the pennants and curved sail panels, leaving their stays and masts fixed.
  function windRig(hull,m) {
    if(!hull.flagTip)return
    const attribute=m.geometry.getAttribute('position')
    const p=attribute.array, k=hull.flagTip
    const cloth=[]
    if(hull.sheetStart)for(let i=hull.sheetStart;i<p.length;i+=3){
      cloth.push([i,p[i],p[i]*.107,p[i+1]*.71+p[i+2]*.68])
    }
    attribute.setUsage(T.DynamicDrawUsage)
    const phase=rigs.length*3.61
    rigs.push(t=>{
      p[k]=.4+.21*Math.sin(t*8+phase)
      p[k+1]=p[k-2]+.16+.12*Math.sin(t*6.1+phase)
      for(const [i,x,a,b] of cloth)p[i]=x+a*Math.sin(b+t*2.85+phase)
      // Only the pennant and the fabric move. Never upload the whole hull.
      attribute.clearUpdateRanges()
      attribute.addUpdateRange(k,2)
      if(hull.sheetStart)attribute.addUpdateRange(hull.sheetStart,p.length-hull.sheetStart)
      attribute.needsUpdate=true
    })
  }
  function launch(x,z,heading,scale,style,unfurled,coat,moored=false){
    const key=[style,unfurled,coat].join('-')
    let m
    if(!variants.has(key)){
      const hull=makeYacht(style,unfurled,coat)
      m=hull.mesh(parent,mat,'Sloop · Aonami')
      windRig(hull,m)
      variants.set(key,m)
    }else{
      const a=variants.get(key)
      m=new T.Mesh(a.geometry,mat)
      m.name=a.name;m.userData.reflect=true;m.receiveShadow=m.castShadow=true;parent.add(m)
    }
    if(moored){
      const dock=x< -925?-943:-911,sign=Math.sign(x-dock)
      for(const s of [-1,1]){
        const from=[x-sign*4.1*scale,1.08*scale,z+.93*s*scale],to=[dock+1.16*sign,1.029,z+1.39*s]
        const mid=[(from[0]+to[0])*.5,.86,(from[2]+to[2])*.5]
        ropes.link(from,mid,.02,rope);ropes.link(mid,to,.02,rope)
      }
    }
    m.scale.setScalar(scale)
    m.position.set(x,0,z);m.rotation.order='YXZ'
    boats.push({m,x,z,heading,moored,phase:boats.length*4.79})
  }
  // Leave a broad centre fairway. Boats in a berth lie bow-out.
  for (const [x,z,s,n,m,coat] of [
    [-949,14,-1,.86,1,white],[-949,8,-1,.92,2,white],[-949,-5,-1,.88,1,navy],[-949,-12,-1,.98,0,white],
    [-936,11,1,1.03,1,navy],[-936,4,1,.91,0,white],[-936,-4,1,1.13,2,white],[-936,-15,1,1.02,1,turquoise],
    [-917,13,-1,.89,2,white],[-917,6,-1,.89,0,red],[-917,-2.68,-1,.82,1,white],[-917,-11,-1,.91,0,navy],
    [-905,11,1,.84,1,turquoise],[-905,4.23,1,.85,2,white],[-905,-11.73,1,.87,0,white]
  ])launch(x,z,s*1.57,n,m,false,coat,true)
  for(const b of [
    [-926,-30,2.61,1.10,1,true,white],[-896,-52,1.1,1.32,1,true,navy],[-969,-81,-2.34,1.61,1,true,turquoise],
    [-844,-21,-1.14,1.07,1,true,red],[-832,-68,.94,1.39,1,true,white],[-1013,-34,2.8,1.21,1,true,white],
    [-796,-139,-.75,1.76,1,true,turquoise],[-720,-77,1.41,1.61,1,true,white],[-640,-126,2.37,1.27,0,true,white],
    [-1012,-160,-1.24,1.93,1,true,red],[-1138,-107,1.22,1.64,1,true,white],[-1229,-174,-.9,1.49,0,true,white],
    [-936,-225,.71,1.54,1,true,white],[-870,-120,-1.46,1.06,2,false,white],[-776,-48,2.79,1.45,2,false,white]
  ])launch(...b)
  const lines=ropes.mesh(parent,mat,'Hemp lines',false,false)
  const marks=new Batch()
  for(const [x,z,c] of [[-958,-24,red],[-938,-29,red],[-902,-26,green],[-898,-16,gold],[-896,-8,gold],[-893,1,gold],[-889,7,gold]]){
    marks.oval(x,.071,z,.345,.321,.342,c)
    marks.cyl(x,.217,z,.32,.078,white,12)
    marks.cyl(x,.413,z,.076,.169,iron,8)
  }
  const buoys=marks.mesh(parent,mat,'Fairway buoys',true)
  let tick=-1
  return (time,camera,near)=>{
    lines.visible=near;buoys.visible=near
    buoys.position.y=.063*Math.sin(time*1.92)
    if(near && Math.floor(time*20)!==tick){
      tick=Math.floor(time*20)
      for(const rig of rigs)rig(time)
    }
    for(const {m,x,z,heading,moored,phase} of boats){
      const phi=time*.51+phase
      const glide=moored?0:9.6*Math.sin(time*.066+phase)
      m.visible=m.position.distanceToSquared(camera.position)<(moored?384**2:811**2)
      m.position.set(x+Math.sin(heading)*glide,.06+.075*Math.sin(1.96*phi)+.041*Math.cos(2.47*phi),z+Math.cos(heading)*glide)
      m.rotation.set(.022*Math.sin(2.16*phi), heading+Math.sin(phi*.151)*(moored?.021:.143),.043*Math.cos(phi*2.54)-(!moored?.055:0))
    }
  }
}


function parasol(g,x,y,z,r,c,h=2.26){
  // Twelve stitched fabric panels, with softly scalloped valances.
  g.cyl(x,y+h*.5,z,.036,h,0xaf7c4a,9)
  g.oval(x,y+h+.035,z,.089,.067,.089,white)
  const pt=(i,d,dh=0)=>[x+d*r*Math.sin(i*Math.PI/6),y+h-r*(.135*d+.218*d*d)+dh,z+d*r*Math.cos(i*Math.PI/6)]
  for(let i=0;i<12;i++){
    const tint=i%2?c:white
    for(let j=0;j<2;j++){
      const a=i+j*.5,b=a+.5
      g.face([[x,y+h,z],pt(a,.68),pt(b,.68)],tint)
      g.face([pt(a,.68),pt(a,1),pt(b,1),pt(b,.68)],tint)
      g.face([pt(a,1),pt(a,1,j?-.181:-.076),pt(b,1,j?-.076:-.181),pt(b,1)],tint)
    }
    g.link([x,y+h-.64,z],pt(i,.71,-.018),.012,rope)
  }
}

function visitor(g,x,y,z,a,variant=0,pose=0,scale=1){
  // Local +Z is the gaze direction. Pose 1 sits, 2 waves, 3 walks.
  const skin=[0xffc89c,0xd89160,0xf4bd8b,0xad6740,0xeab282,0xfcc696][variant%6]
  const tee=[0xfff4cf,0xcb492d,0x32639b,0x34a597,0xffcb43,0xfee6dd,0xeee8df][variant%7]
  const hair=[0x452f23,0x20222a,0xaf733d,0x542b20][variant%4]
  const shorts=variant%3===2?cream:navy
  g.at(x,y,z,a,scale,()=>{
    const seated=pose===1, h=seated?.53:.917
    const p=(a,b,c)=>[a,b+h,c]
    g.oval(0,h-.023,0,.182,.136,.131,shorts)
    g.oval(0,h+.224,0,.201,.303,.134,tee)
    g.oval(0,h+.414,.004,.231,.135,.137,tee)
    if(!seated && variant%3===1){
      g.add(new T.CylinderGeometry(.152,.304,.493,12),0,h-.16,0,1,1,.82,tee)
      g.cyl(0,h+.092,0,.165,.04,timber,11)
    }else{
      // A small canvas sling bag or a pair of narrow sailor stripes.
      if(variant%2){
        g.link([.109,h+.51,.089],[-.155,h+.08,.121],.017,0x65482f)
        g.link([.109,h+.51,-.081],[-.155,h+.08,-.117],.017,0x65482f)
        g.box(-.206,h+.058,.019,.101,.18,.29,0xb27845)
        g.box(-.217,h+.112,.017,.107,.063,.304,timber)
      }else for(const off of [.373,.414]){
        g.add(drum(14),0,h+off,.004,.235,.018,.14,variant%4===0?navy:white)
      }
    }
    g.cyl(0,h+.556,.018,.066,.109,skin,8)
    g.oval(0,h+.692,.034,.119,.149,.121,skin)
    g.oval(0,h+.741,.004,.127,.123,.134,hair)
    if(variant%3===0 || variant===5){
      g.cyl(0,h+.782,.022,.221,.021,cream,17)
      g.oval(0,h+.802,.018,.14,.102,.131,cream)
      g.cyl(0,h+.816,.018,.144,.037,navy,15)
    } else if(variant%2===0)g.oval(0,h+.667,-.123,.074,.091,.086,hair)
    else {
      g.oval(0,h+.789,.032,.135,.09,.137,tee)
      g.oval(0,h+.78,.139,.124,.018,.109,tee)
    }
    for(const s of [-1,1])g.oval(s*.051,h+.701,.143,.053,.034,.024,iron)
    g.link([-.038,h+.701,.154],[.038,h+.701,.154],.006,iron)
    g.oval(0,h+.659,.151,.019,.021,.017,skin)
    g.oval(0,h+.626,.14,.026,.006,.008,0x9d5639)
    for(const s of [-1,1]){
      const stride=pose===3?s*.17:s*.046
      const knee=[s*.121,seated?.501:.46,seated?.373:stride+.035]
      const end=[s*.121,.102,seated?.416:stride*1.54]
      const mid=p(s*.102,-.024,0).map((k,i)=>T.MathUtils.lerp(k,knee[i],.56))
      g.link(p(s*.102,-.024,0),mid,.093,shorts)
      g.link(mid,knee,.073,skin);g.oval(...knee,.071,.073,.073,skin)
      g.link(knee,end,.053,skin)
      g.oval(end[0],.067,end[2]+.045,.071,.057,.123,white)
      const waving=pose===2&&s>0
      const elbow=p(s*(waving?.379:.243),waving?.55:.178,seated?.105:-.045)
      const hand=p(s*(waving?.42:.183),waving?.823:seated?.053:-.057,seated?.307:.092-stride*.79)
      const upper=p(s*.185,.425,.01)
      const sleeve=elbow.map((k,j)=>T.MathUtils.lerp(upper[j],k,.59))
      g.link(upper,sleeve,.082,tee);g.oval(...upper,.077,.078,.078,tee)
      g.link(sleeve,elbow,.053,skin);g.link(elbow,hand,.044,skin);g.oval(...hand,.051,.071,.046,skin)
    }
  })
}
function deckchair(g,x,y,z,c){
  for(const s of [-1,1]){
    g.link([x+s*.307,y-.17,z+.606],[x+s*.307,y+.381,z-.632],.021,timber)
    g.link([x+s*.307,y-.1,z-.611],[x+s*.307,y+.354,z+.584],.021,timber)
    g.link([x+s*.307,y+.325,z+.278],[x+s*.307,y+.943,z+.944],.021,timber)
  }
  for(let j=-3;j<=3;j++){
    const tone=j%2===0?white:c
    g.box(x+j*.085,y+.351,z-.204,.085,.025,.972,tone)
    g.box(x+j*.085,y+.63,z+.611,.085,.025,.92,tone,-.716)
  }
}

function beach(parent,mat,rng){
  const sand=new Batch(), club=new Batch()
  const px=(x,z)=>{
    const edge=T.MathUtils.smoothstep(z,-1,14)*T.MathUtils.smoothstep(x,-900,-896)*(1-T.MathUtils.smoothstep(x,-848,-844))
    const y=T.MathUtils.lerp(terrainHeight(x,z)-.43,Math.min(2.68,beachLevel(x,z)),edge)
    return [x,y,z]
  }
  for(let x=-900;x< -844;x++)for(let z=-1;z<45;z++){
    const pts=[px(x,z),px(x,z+1),px(x+1,z+1),px(x+1,z)]
    const shades=pts.map(([u,h,w])=>.29+.39*T.MathUtils.smoothstep(h,-2.68,.0)+.049*Math.sin(.74*u+1.63*w)+.234*T.MathUtils.smoothstep(h,.18,.89))
    sand.face(pts,0xe8c994,shades)
  }
  sand.mesh(parent,mat,'Tidal crescent',false,false)
  for(const [i,row] of [[-888,32],[-881,35],[-875,34],[-869,36],[-862,33],[-856,37],[-883,26],[-877,27],[-870,25],[-864,27]].entries()){
    const [x,z]=row, y=beachLevel(x,z),c=acc[(i*5+1)%acc.length]
    parasol(club,x,y-.17,z,1.57,c,2.31)
    for(const d of [-.88,.88])deckchair(club,x+d,beachLevel(x+d,z-.62),z-.62,c)
    club.cyl(x,y+.179,z-.91,.233,.052,white)
    club.cyl(x,y+.019,z-.91,.046,.29,iron)
    if(i%3===1)visitor(club,x+.87,y-.047,z-.52,Math.PI-.19,i,1,.91)
  }
  for(const [i,x] of [-887,-881,-873,-867,-858].entries()){
    const y=beachLevel(x,22)
    club.box(x,y+.03,22,1.06,.032,1.98,acc[i],-.131)
    for(const s of [-1,1])club.box(x,y+.063+.103*s,22+.78*s,1.065,.016,.099,white,-.131)
  }
  for(const [x,z,a,k,p,f=1] of [[-878,22,1.12,6,2],[-876.86,22.1,-1.93,1,0],[-878.57,21.56,-.46,2,3,.78],[-885,29.4,1.6,5,3],[-884.4,30.15,1.28,7,0],[-860,26.4,-1.47,0,0],[-861.2,26,1.01,3,2],[-872,20,2.7,4,3,.7]]){
    visitor(club,x,beachLevel(x,z)-.029,z,a,k,p,f)
  }
  for(let j=0;j<5;j++){
    const x=-862-j*.77,z=39-.57*j
    const y=beachLevel(x,z)
    club.oval(x,y+.136,z,.39,.179,1.94,acc[j])
    club.oval(x,y+.275,z,.246,.114,.64,0x355566)
    club.oval(x,y+.39,z,.167,.03,.42,iron)
  }
  for(let i=0;i<50;i++){
    const x=-889+rng()*32,z=21+rng()*9
    club.oval(x,beachLevel(x,z),z,.061,.025,.045,i%3?cream:white)
  }
  club.mesh(parent,mat,'Lido · parasols and bathers',true)
}
function pontoons(parent,mat,rng){
  const g=new Batch()
  for(const x of [-943,-911]){
    for(const s of [-1,1]){
      g.box(x+s*.99,.767,0,.266,.37,38,0x72503a)
      for(let i=-18;i<=18;i+=6){
        g.cyl(x+s*1.29,.14,i,.173,2.814,timber,10)
        g.cyl(x+s*1.29,1.473,i,.18,.198,white,10)
        // The darker base, barnacle line and grain share the quay material.
        if((i===-6||i===0||i===12)){
          const ring=new T.TorusGeometry(.192,.025,5,14)
          for(let k=0;k<3;k++){
            const turn=new T.Quaternion().setFromEuler(new T.Euler(1.58+.034*k,0,s*.135))
            g.add(ring,x+s*1.29,1.11+k*.047,i,1,1,1,k?0xdabe88:0xa3865c,turn)
          }
        }
      }
    }
    for(let j=0;j<140;j++)g.box(x,.952,-19+(j+.5)*38/140,2.501,.126,.267,[0xb88457,0xc59268,0xb58259,0xd8a778][Math.floor(rng()*4)])
    for(let j=0;j<24;j++){
      g.box(x,1.018+j*.0563,19+(j+.5)*.25,2.462,.153,.236,timber)
    }
    for(const s of [-1,1]){
      g.link([x+s*1.16,1.694,19.05],[x+s*1.16,3.06,25.12],.045,white)
      for(let j=0;j<4;j++)g.cyl(x+s*1.16,1.354+.437*j,19.16+j*1.89,.042,.689,white,7)
    }
    for(const z of branches){
      g.box(x,.79,z,16.83,.319,1.09,0x755039)
      for(let j=0;j<5;j++)g.box(x,.986,z-.404+.202*j,16.87,.08,.196,j%2?0xc58f62:0xd4a976)
      for(const s of [-1,1]){
        g.cyl(x+s*8.24,.067,z,.128,2.61,timber,8)
        g.cyl(x+s*8.24,1.335,z,.145,.147,white,8)
        g.cyl(x+s*6.27,1.091,z,.103,.18,iron,8)
      }
    }
    for(let j=0;j<5;j++){
      const z=-13+j*6.31
      for(const side of [-1,1]){
        g.cyl(x+side*1.13,1.122,z,.092,.196,iron,10)
        g.cyl(x+side*1.13,1.208,z,.134,.063,iron,10)
      }
    }
  }
  visitor(g,-943,1.026,-11.55,1.7,6,2)
  visitor(g,-943.56,1.026,-12,1.6,2,0)
  visitor(g,-910.53,1.026,5.54,-1.44,1,3)
  visitor(g,-911.37,1.026,6.02,-1.73,0)
  visitor(g,-911,1.026,-18.37,2.411,4,0,.78)
  g.mesh(parent,mat,'Teak landing and pontoons')
}

function mole(parent,mat,rng){
  const g=new Batch()
  g.box(-967,.36,-4.51,3.97,3.56,64.2,stone)
  g.box(-967,2.19,-4.51,4.12,.22,64.33,0xf5e7d1)
  g.box(-968.79,2.58,-4.51,.49,.88,64.4,0xcabfad)
  g.box(-955.28,.36,-39.96,4.01,3.56,26.06,stone,0,-1.239)
  g.box(-955.28,2.19,-39.96,4.09,.22,26.13,0xf0e2cf,0,-1.239)
  for(let j=0;j<212;j++){
    const s=rng()
    const x=j<137?-969.31-rng()*1.22:-967.5+s*23.4
    const z=j<137?-37.1+62.6*s:-38.21-s*7.92-rng()*1.13
    g.add(rock,x,.088+rng()*.93,z,.81+rng()*1.1,.68+rng()*.71,.95+rng(),[0x5d6769,0x777575,0x78747a,0x889798][j%4],new T.Quaternion().setFromEuler(new T.Euler(rng()*4,rng()*4,rng()*4)))
  }
  for(let j=0;j<13;j++){
    g.box(-964.98,.91,23-j*4.51,.108,1.98,.165,0x847e74)
    g.cyl(-965.54,2.46,23-j*4.51,.201,.328,iron,10)
  }
  for(const [y,r,h,c] of [[2.47,1.26,.36,0xa49c87],[3.14,1.12,1.07,red],[3.88,.93,.57,white],[4.83,.79,1.36,red],[5.61,1.01,.204,0x9d3b25],[6.21,.47,1.13,0xffb551],[6.84,.65,.199,red],[7.15,.037,.57,silver]])g.cyl(-944.57,y,-43.58,r,h,c,18)
  g.mesh(parent,mat,'Sea wall and channel light')
}


function harbourHouse(g,x,z,w,floors,paint,trim,tiles,rng,front,id){
  // South-facing shopfronts, shuttered windows and pitched pantile roofs.
  g.at(x,deck,z,0,1,()=>{
    const h=3.52+(floors-1)*2.85, d=6.94
    g.box(0,h*.5-.14,d*.5,w,h+.28,d,paint)
    // Inset contact shade under eaves, bevelled corner quoins and copper drains.
    g.face([[-w*.5,.42,-.006],[w*.5,.42,-.006],[w*.5,h,-.006],[-w*.5,h,-.006]],paint,[.74,.86,1.12,.93])
    g.box(0,.22,-.05,w,.44,.16,stone)
    for(const sign of [-1,1]){
      g.box(sign*(w*.5-.14),h*.5,-.046,.23,h,.11,cream)
      if(sign===-1){
        g.cyl(sign*(w*.5-.16),h*.5,-.167,.062,h,0x62716d,7)
        for(let k=0;k<floors*2;k++)g.cyl(sign*(w*.5-.16),.78+k*1.44,-.167,.075,.065,0x485359,7)
      }else for(let k=0;k<h-.42;k+=.42)g.box(sign*(w*.5-.153),.22+k,-.101,.31,.405,.041,0xe9d6af)
    }
    for(let i=0;i<floors;i++){
      const y=i===0?3.42:3.42+i*2.85
      g.box(0,y,-.061,w+.132,.14,.18,white)
      for(const s of [-1,1])g.box(s*(w*.5+.022),y,d*.5,.093,.14,d+.16,white)
      if(i>0) {
        const n=w>8?3:2
        for(let j=0;j<n;j++){
          const u=w*((j+.5)/n-.5)
          g.box(u,y-1.46,-.051,1.227,1.941,.17,white)
          front.pane(x+u,deck+y-1.46,z-.166,1.11,1.82,(id+j+i)%6,1)
          g.box(u,y-1.46,-.18,.047,1.814,.039,cream)
          g.box(u,y-1.34,-.18,1.124,.043,.04,cream)
          for(const s of [-1,1]){
            g.box(u+s*.83,y-1.46,-.077,.398,1.772,.13,trim)
            for(let k=0;k<9;k++)g.face([[u+s*.83-.177,y-2.22+k*.18,-.15],[u+s*.83+.177,y-2.22+k*.18,-.15],[u+s*.83+.177,y-2.09+k*.18,-.15],[u+s*.83-.177,y-2.09+k*.18,-.15]],trim,[1.35,1.35,.71,.71])
          }
          g.box(u,y-2.46,-.13,1.44,.131,.35,0xf8deab)
          g.box(u,y-.447,-.107,1.41,.121,.26,cream)
          if(id%2===1&&i===1){
            // Slim wrought iron balconies with a shaded underside.
            g.box(u,y-2.591,-.467,2.29,.186,1.03,0xe3cba8)
            for(const s of [-1,1]){
              g.link([u+s*1.014,y-2.51,-.969],[u+s*1.014,y-1.6,-.969],.034,iron)
              g.link([u+s*1.014,y-1.6,-.964],[u+s*1.014,y-1.6,-.098],.036,iron)
              g.link([u+s*.81,y-3.007,-.112],[u+s*.81,y-2.653,-.817],.049,iron)
            }
            for(const t of [1.602,2.33])g.box(u,y-t,-.964,2.07,.064,.065,iron)
            for(let k=-4;k<=4;k++)g.box(u+k*.204,y-2.01,-.961,.027,.826,.028,iron)
          }
          if(j===0||i===2){
            g.box(u,y-2.27,-.311,1.164,.244,.294,0xbd654a)
            for(let k=-4;k<=4;k++){
              g.oval(u+k*.132,y-2.155+rng()*.061,-.311,.141,.146,.127,0x476a2a)
              if(k%2===0)g.oval(u+k*.132,y-2.053,-.381,.107,.094,.102,k%3?red:0xff8fbe)
            }
          }
        }
        for(const s of [-1,1])for(const j of [1.78,4.97]){
          g.box(s*(w*.5+.037),y-1.54,j,.13,1.79,1.14,cream)
          g.box(s*(w*.5+.108),y-1.54,j,.041,1.64,.982,glass)
          g.box(s*(w*.5+.13),y-1.54,j,.04,1.65,.061,white)
        }
      }
      // Watch from the hillside too. Little service entrances and rear blinds.
      g.box(0,y,d+.043,w,.11,.137,cream)
      for(const u of [-w*.311,0,w*.311]){
        const low=!i&&!u
        const cy=low?1.14:y-1.45
        g.box(u,cy,d+.035,1.47,low?2.3:1.83,.137,low?trim:cream)
        front.pane(x+u,deck+cy,z+d+.11,1.26,low?1.84:1.57,id,1,Math.PI)
        g.box(u,cy,d+.137,.051,1.66,.046,white)
        g.box(u,cy+.193,d+.137,1.34,.051,.046,white)
        g.box(u,cy+.91,d+.145,1.63,.098,.36,trim)
        if(!low)g.box(u,cy-.91,d+.145,1.55,.13,.36,0xe7cc9d)
      }
    }
    g.box(0,1.31,-.121,w-1,2.47,.11,trim)
    g.box(0,1.38,-.19,1.27,2.42,.068,timber)
    g.box(0,1.55,-.229,1.023,1.767,.075,glass)
    front.pane(x,deck+1.55,z-.27,1.012,1.726,id,1)
    g.box(.486,1.132,-.304,.056,.379,.054,gold)
    g.box(0,.051,-.384,1.74,.106,.832,stone)
    for(const s of [-1,1])g.box(s,3.275,-.177,.094,.138,.429,timber)
    if(x>-904||x< -949){
      const s=x>-904?1:-1
      for(const j of [1.46,4.53]){
        g.box(s*(w/2+.062),1.53,j,.126,1.72,2.22,trim)
        g.box(s*(w/2+.141),1.53,j,.073,1.52,2.013,glass)
        for(const q of [-1,1])g.box(s*(w/2+.185),1.53,j+q*.337,.063,1.55,.051,white)
        g.box(s*(w/2+.185),1.686,j,.064,.054,2.021,white)
        g.box(s*(w/2+.19),.664,j,.398,.133,2.34,stone)
        g.box(s*(w/2+.19),2.466,j,.413,.138,2.43,trim)
      }
    }
    for(const s of [-1,1]){
      const ww=w*.5-1.63
      front.pane(x+s*(ww*.5+.875),deck+1.48,z-.23,ww,1.8,id)
      for(const i of [1,2])g.box(s*(ww*i/3+.875),1.48,-.25,.05,1.82,.052,cream)
      g.box(s*(ww*.5+.875),1.838,-.25,ww,.055,.051,cream)
      g.box(s*(ww*.5+.875),.571,-.233,ww+.15,.1,.24,white)
    }
    const stripes=[17,1,21,17,1,19][id]
    for(let j=0;j<stripes;j++){
      const width=(w-.72)/stripes,c=j%2?0xffedcb:trim
      const a=(j-stripes*.5)*width,b=a+width
      g.face([[a,2.39,-1.80],[b,2.39,-1.80],[b,2.994,-.014],[a,2.994,-.014]],c,[1.11,1.08,.65,.65])
      const n=stripes===1?15:1
      for(let k=0;k<n;k++){
        const start=a+width*k/n,end=a+width*(k+1)/n
        g.face([[start,2.39,-1.80],[start,2.239,-1.826],[.85*start+.15*end,2.177,-1.837],[(start+end)*.5,2.154,-1.841],[.15*start+.85*end,2.177,-1.837],[end,2.239,-1.826],[end,2.39,-1.8]],c)
      }
    }
    for(const s of [-1,1]){
      const a=s*(w*.5-.36)
      g.link([a,2.367,-1.80],[a,1.99,-.112],.024,0x6d5e47)
      g.face([[a,2.393,-1.8],[a,2.994,-.014],[a,2.393,-.014]],trim,[.96,.62,.47])
    }
    const bw=[3.64,3.14,4.31,4.16,3.64,3.32][id]
    g.box(0,3.283,-.355,bw+.1,bw*.1875+.085,.11,0x794b30)
    front.pane(x,deck+3.283,z-.419,bw,bw*.1875,id,3)
    const dh=1.57+rng()*.57
    g.face([[-w/2,h,0],[w/2,h,0],[0,h+dh,0]],paint)
    g.face([[-w/2,h,d],[w/2,h,d],[0,h+dh,d]],paint)
    g.box(0,h+.51,-.08,.817,.611,.127,trim)
    for(let j=0;j<4;j++)g.box(0,h+.351+j*.102,-.155,.788,.04,.083,navy)
    const a=Math.atan2(dh,w*.5)
    for(const s of [-1,1]){
      const len=Math.hypot(dh,w/2)+.498
      g.box(s*len*.5*Math.cos(a),h+dh-len*.5*Math.sin(a),d*.5,len,.183,d+1.16,tiles,0,0,-s*a)
      for(let k=0;k<7;k++)g.box(s*len*.5*Math.cos(a),h+dh-len*.5*Math.sin(a)+.104,d*k/6,len,.079,.089,tiles,0,0,-s*a)
      for(const side of [-.6,d+.6])g.box(s*len*.5*Math.cos(a),h+dh-len*.5*Math.sin(a),side,len,.254,.116,0x89472e,0,0,-s*a)
    }
    g.link([0,h+dh+.074,-.61],[0,h+dh+.074,d+.61],.139,tiles)
    g.box(w*.24,h+dh-.466,4.78,.55,2.13,.621,cream)
    g.box(w*.24,h+dh+.609,4.78,.697,.164,.78,0x854129)
  })
}

function bistro(g,x,z,c,variant){
  parasol(g,x,deck,z,1.61,c,2.636)
  g.cyl(x,deck+.755,z,.611,.082,white,18)
  g.cyl(x,deck+.391,z,.072,.714,iron,8)
  g.cyl(x,deck+.055,z,.382,.094,timber,11)
  for(const s of [-1,1]){
    const u=x+.826*s
    g.box(u,deck+.473,z,.502,.087,.488,timber)
    for(const k of [-1,1]){
      g.cyl(u+s*.199,deck+.456,z+k*.21,.024,.91,iron,6)
      g.cyl(u-s*.199,deck+.228,z+k*.21,.024,.45,iron,6)
    }
    g.box(u+s*.203,deck+.827,z,.062,.16,.467,timber)
    g.cyl(x+s*.438,deck+.865,z,.058,.136,white,9)
    g.cyl(x+s*.438,deck+.938,z,.049,.005,0x573521,9)
    g.cyl(x+s*.438,deck+.807,z,.089,.018,cream,9)
    if(s===1 || variant%2===0) visitor(g,u,deck,z,-s*1.571,variant+(s+1)*2,1)
  }
}

// Short run of market barrows, flowerpots and fishing hardware. Batched
// separately from the houses so fine details can disappear at a distance.
function streetDetails(parent,mat){
  const g=new Batch()
  let seed=31789
  const r=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const ring=new T.TorusGeometry(.357,.081,5,20)
  const bouquet=(x,y,z,size,c)=>{
    for(let j=0;j<20;j++){
      const a=2.3984*j,t=Math.sqrt(j/20),w=(.152-.053*t)*size
      const X=x+Math.cos(a)*t*size*.31,Y=y+size*((1-t)*.16+.054*r()),Z=z+Math.sin(a)*t*size*.31
      const k=(.066+t*.198)*size,dx=Math.cos(a)*k,dz=Math.sin(a)*k,side=.256+.21*r()
      const p=[X+dx,Y+(.259-t*.187+r()*.091)*size,Z+dz]
      const leaf=[0x73994c,0x2f653e,0x6f8944,0x639244][j%4]
      g.face([[X,Y-.12*size,Z],[X+dx*.5-dz*side,Y+.14*size,Z+dz*.5+dx*side],p,[X+dx*.5+dz*side,Y+.14*size,Z+dz*.5-dx*side]],leaf,[.46,.91,1.35,.72])
      if(j%3===1){
        const d=w*.66
        const h=Y+(.163+.086*r())*size
        for(let i=0;i<5;i++){
          const b=i*1.2566+3.8*j,C=Math.cos(b),S=Math.sin(b)
          g.face([[X,h,Z],[X+d*(.66*C-.37*S),h+.026+.039*S,Z+d*(.66*S+.37*C)],[X+d*C,h+.043*r()+.066*S,Z+d*S],[X+d*(.66*C+.37*S),h+.025+.039*S,Z+d*(.66*S-.37*C)]],c,[.78,1.1,1.43,.93])
        }
      }
    }
  }
  for(const [id,[x,z,w,f]] of houses.entries()){
    for(const s of [-1,1]){
      const u=x+s*(w*.5-.56)
      g.cyl(u,deck+.256,z-.821,.278,.51,0xb26145,11)
      g.cyl(u,deck+.501,z-.821,.315,.123,0xe89a6b,11)
      g.cyl(u,deck+.567,z-.821,.28,.034,0x604737,11)
      bouquet(u,deck+.624,z-.821,.95,[0xe45061,0xffe7be,0xcf6699][(s+id+2)%3])
      const y=deck+2.03
      g.box(x+s*.767,y,z-.22,.133,.334,.127,iron)
      g.link([x+s*.767,y+.134,z-.22],[x+s*.767,y+.134,z-.42],.026,iron)
      g.cyl(x+s*.767,y-.015,z-.405,.093,.183,0xffd690,7)
      for(const t of [-1,1])g.cyl(x+s*.767,y-.012+t*.113,z-.405,t===1?.129:.107,.041,iron,7)
    }
    if(id===1||id===2||id===4){
      const sign=id===4?-1:1
      const pts=[],first=[x+sign*(w*.5-.14),deck,z-.247]
      g.link(first,[first[0],deck+3.665,z-.33],.043,0x685238)
      for(let j=0;j<17;j++){
        const walk=j*.251
        const pt=[x+sign*(w*.5-.192-.045*j-.136*Math.sin(j*1.64)),deck+3.61+walk+.12*Math.sin(2.3*j),z-.423-.21*Math.sin(j*.93)]
        if(j)g.link(pts[j-1],pt,.026,0x604d2e)
        pts.push(pt)
        bouquet(pt[0],pt[1],pt[2]-.064,.84+.36*r(),j%4===0?0xf099a7:0xdb4b7c)
      }
    }
  }
  // Display crates of citrus, postcards and ice cream cones.
  for(const [x,z,style,tint] of [[-918.68,30.21,0,0x347f77],[-944.65,30.27,1,0xae6840],[-904.22,31.86,2,0x9c413a]]){
    g.at(x,deck,z,0,1,()=>{
      g.box(0,.575,0,1.77,.55,.744,tint)
      for(const a of [-1,1]){
        g.add(ring,a*.616,.281,-.369,.644,.644,.644,iron)
        for(let i=0;i<4;i++)g.box(a*.616,.281,-.369,.016,.452,.025,iron,0,0,Math.PI*.25*i)
        g.box(.66*a,.189,.315,.04,.381,.056,timber)
        g.box(.78*a,1.40,.293,.041,1.8,.041,0x6c4f33)
        g.link([.78*a,2.32,.293],[.78*a,2.19,-.55],.024,timber)
      }
      g.box(0,.851,0,1.864,.083,.816,0xe9c38a)
      for(let k=-5;k<=5;k++){
        const tone=k%2?tint:0xffedca
        g.box(k*.18,2.29,-.13,.18,.045,1.172,tone,-.155)
        g.box(k*.18,2.113,-.696,.18,.18,.04,tone,-.07)
      }
      if(style===0){
        for(let j=-1;j<=1;j++){
          g.box(.56*j,.955,0,.542,.149,.611,0xa76234)
          g.box(.56*j,1.028,0,.497,.035,.558,0x79452a)
          for(let k=0;k<12;k++){
            const A=.56*j+.151*(k%3-1),B=.137*(Math.floor(k/3)-1.5)
            g.add(rock,A,1.081+.03*r(),B,.083,.075,.085,[0xffaf27,0xed5b31,0xb4cb4e][j+1])
          }
        }
      } else if(style===1) {
        for(let i=0;i<3;i++){
          g.box(0,.938+i*.15,.2*i-.203,1.66,.106,.191,0xa9603c)
          for(let j=-4;j<=4;j++){
            g.box(j*.174,1.073+i*.15,.2*i-.203,.158,.197,.06,white,-.22)
            g.box(j*.174,1.083+i*.15,.2*i-.233,.14,.133,.012,[0x3988aa,0x9dbbae,0xeaba6f,0x83adbd][(j+i+4)%4],-.22)
          }
        }
      } else {
        for(let i=0;i<6;i++){
          const u=(i-2.5)*.269
          g.box(u,.939,.03,.248,.122,.59,white)
          g.oval(u,1.02,.023,.108,.054,.26,[0xd59087,0xcc9b76,0x9dbc75,0xffdc89,0xfff2e2,0x8f664d][i])
        }
      }
    })
  }
  // Rubber fenders are lashed to the wall just above the tide.
  for(const x of [-953,-947,-940,-934,-929,-924,-918,-914,-908,-903,-898]){
    g.add(ring,x,1.39,24.76,1.014,1.012,1.73,0x35444a)
    for(const s of [-1,1])g.link([x+s*.114,1.71,24.617],[x+s*.252,2.326,24.969],.018,rope)
  }
  for(const x of [-943,-911]){
    for(const z of [-17.93,17.672]){
      g.cyl(x-.864,1.674,z,.042,1.33,white,7)
      g.add(ring,x-.864,1.873,z-.076,.88,.88,.88,0xf36935)
      for(let i=0;i<4;i++){
        const a=.7854+1.570796*i
        g.box(x-.864+.314*Math.cos(a),1.873+.314*Math.sin(a),z-.076,.157,.11,.152,white,0,0,a)
      }
    }
    for(const z of [-13.22,-.75,9.318,14.78]){
      for(let k=0;k<3;k++)g.add(ring,x+.932,1.051+.052*k,z,.562,.562,.321,0xe5c288,new T.Quaternion().setFromAxisAngle(v(1,0,0),Math.PI*.5))
    }
  }
  for(const x of [-950,-940,-932,-923,-915,-902,-897.61]){
    for(const d of [-.49,0,.49])bouquet(x+d,deck+.587,25.624,.914,d?0xe55049:0xffddb2)
  }
  return g.mesh(parent,mat,'Agapanthus, stands and moorings',false,false)
}

function promenade(parent,mat,rng){
  const g=new Batch()
  g.box(-926.5,.393,32,61,3.73,14,0x969287)
  g.box(-926.5,2.293,32.23,61,.075,13.54,0xf5dfbe)
  pavers(parent,houses,deck)
  for(let j=0;j<61;j++){
    const x=-956.5+j
    g.box(x,2.237,25.24,.991,.273,.616,j%2?0xe1d2b8:0xd9c7ad)
    for(let i=0;i<4;i++){
      g.box(x+(i%2===0?.39:0),.229+i*.534,24.971,.986,.518,.086,[0xc0b3a3,0xb2a898,0xb6a691,0xc6bbae][Math.floor(rng()*4)])
    }
    if(j%4===1 && Math.abs(x+943)>2 && Math.abs(x+911)>2){
      g.cyl(x,deck+.114,25.45,.112,.263,iron,10)
      g.cyl(x,deck+.277,25.45,.169,.075,iron,10)
      g.box(x,.855,24.82,.238,1.881,.21,timber)
    }
  }
  for(let j=0;j<11;j++){
    const y=deck-.159*j,x=-896+.34*j
    g.box(x,y-2.313,30,.34,4.626,3.88,stone)
    g.box(x,y-.011,30,.343,.031,3.88,0xedd3a0)
  }
  g.box(-961,1.67,26.24,8.02,1.181,2.477,stone)
  g.box(-961,2.301,26.24,8.02,.117,2.54,0xf0dfbf)
  const front=shopAtlas()
  for(const [i,data] of houses.entries()){
    harbourHouse(g,...data,rng,front,i)
    const [cx,z]=data
    const x=cx+(i%2===0?1.34:-1.39)
    g.box(x,deck+.68,z-2.11,.86,.692,.068,0xa57041)
    front.pane(x,deck+.68,z-2.15,.78,.579,i,2)
    for(const s of [-1,1]){
      g.box(x+s*.388,deck+.19,z-2.09,.052,.396,.054,0x845335)
      g.link([x+s*.37,deck+.96,z-2.08],[x+s*.37,deck,z-1.67],.026,timber)
    }
  }
  for(const [x,z,c,k] of [[-940,28.63,turquoise,3],[-935.83,28.57,red,6],[-931.49,28.64,red,1],[-921.71,28.91,green,4],[-905.21,28.92,navy,2],[-900.71,28.89,navy,9]])bistro(g,x,z,c,k)
  for(const [x,z,a,k,p,f=1] of [[-943.53,26.262,.73,6,3],[-943.14,27.664,2.91,5,0],[-928.5,25.97,1.5,2,2],[-927.2,25.98,-1.55,5,0],[-926.8,26.317,-1.99,1,3,.67],[-917.31,29.34,.94,5,3],[-911.6,26.42,-1.55,4,3],[-910.78,26.84,-2.12,8,0],[-901.74,32.86,-.48,2,0],[-899.7,26.25,-2.01,11,2]])visitor(g,x,deck,z,a,k,p,f)
  g.mesh(parent,mat,'Waterfront · houses and coffee terraces')
  return front.mesh(parent)
}

function palm(g,x,y,z,h,rng,potted=true){
  const angle=rng()*6.28,lean=(rng()-.54)*h*.179
  const trunk=t=>[x+lean*Math.sin(t*1.78),y+h*t,z+lean*Math.cos(t*1.74)*t]
  if(potted) {
    g.cyl(x,y+.387,z,.604,.76,0xb65633,18)
    g.cyl(x,y+.731,z,.664,.14,0xe38653,18)
    g.cyl(x,y+.802,z,.61,.027,0x67442e,18)
    for(let j=0;j<29;j++){
      const a=j*2.399,dx=Math.cos(a),dz=Math.sin(a)
      const X=x+dx*.36,Z=z+dz*.36,H=y+.813, spread=.32+.125*Math.sin(j*5.132)
      const u=X+dx*spread,v=Z+dz*spread
      const high=.174+.103*Math.sin(j*2.)
      g.face([[X,H,Z],[X+.35*dx*spread-.087*dz,H+high,Z+.35*dz*spread+.087*dx],[u,H+high*.21,v],[X+.35*dx*spread+.087*dz,H+high,Z+.35*dz*spread-.087*dx]],j%2?0x7d9d46:0x517039,[.56,.91,1.28,.94])
    }
  }
  for(let k=0;k<17;k++){
    const a=trunk(k/17),b=trunk((k+1)/17)
    const r=(1-k*.019)*.038*h
    g.link(a,b,r,k%2===0?0x8f6345:0x98704f)
    g.cyl(b[0],b[1],b[2],r*1.052,h*.006,0xab8056,7)
  }
  const [u,top,w]=trunk(1)
  // Arched fronds have a central spine and separate, drooping leaflets.
  for(let j=0;j<19;j++){
    const a=angle+j*2.403,l=(.399+rng()*.19)*h,rise=.035+j*.058
    const leaf=[0x446f33,0x829942,0x457739,0x83a34b,0x567d43][j%5]
    const pt=(t,b)=>{
      const depth=l*(t*.97+t*b*b*.032)
      const side=l*.105*b*Math.pow(Math.sin(t*Math.PI),.71)
      return [u+Math.cos(a)*depth-Math.sin(a)*side,top+l*(rise*t-.66*t*t+.19*Math.sin(t*Math.PI))-.81*Math.abs(side),w+Math.sin(a)*depth+Math.cos(a)*side]
    }
    for(let k=0;k<11;k++){
      const t=k/11,t2=(k+1)/11
      for(const s of [-1,1]){
        const a=pt(t,0),b=pt(t2,0)
        if(k===10)g.face([a,b,pt(.965,s)],leaf)
        else if(k===9)g.face([a,pt(.944,s),b],leaf,[.83,1.32,.94])
        else {
          const c=pt(t+.098,s),d=pt(t+.154,s*(1+.14*Math.sin(j*k)))
          g.face([a,c,d,b],leaf,[.76,.94,1.29,1.02])
        }
      }
    }
  }
}

function festival(parent,mat,rng,canvas){
  const g=new Batch(),lights=new Batch()
  for(const [x,z,h] of [[-955,27,5.14],[-947.87,28.56,4.83],[-926.95,31.26,5.91],[-916.72,30.77,4.35],[-907.92,29.95,5.37],[-897.51,31.78,5.05]])palm(g,x,deck,z,h,rng)
  for(const [x,z,h] of [[-893.64,35.6,6.82],[-890.49,38.32,4.36],[-884.6,38.9,5.24],[-852.71,36.37,5.4],[-854.75,39.47,4.18]]){
    palm(g,x,Math.max(terrainHeight(x,z),beachLevel(x,z))-.27,z,h,rng,false)
  }
  // Pots of geraniums on the sea side of the little square.
  for(const x of [-950,-940,-932,-923,-915,-902,-897.61]){
    g.box(x,deck+.222,25.705,1.54,.437,.636,0xa45b40)
    g.box(x,deck+.428,25.705,1.616,.153,.682,0xd57848)
    for(let i=0;i<19;i++){
      const u=x+(rng()-.5)*1.333,z=25.73+(rng()-.5)*.48
      const h=deck+.5+rng()*.21
      g.add(rock,u,h,z,.178,.155,.171,i%3===0?0x367142:0x679439)
      if(i%2===0)g.add(rock,u,h+.141,z,.111,.109,.116,i%3===0?white:0xda313e)
    }
  }
  // Curved garlands between the lantern posts, unbroken sightlines to the sea.
  const poles=[-953,-942.18,-929.06,-917.97,-907.07,-897.36]
  for(const [j,x] of poles.entries()){
    const z=30.53, y=deck+4.23
    g.cyl(x,y-2.114,z,.052,4.228,iron,8)
    g.cyl(x,deck+.21,z,.119,.42,navy,8)
    g.cyl(x,y,z,.153,.148,iron,8)
    lights.oval(x,y+.224,z,.192,.241,.191,0xffe5b4)
    g.cyl(x,y+.448,z,.224,.076,navy,8)
    g.cyl(x,y+.546,z,.077,.168,gold,8)
    if(j===0)continue
    const n=17,start=poles[j-1]
    const pt=t=>[T.MathUtils.lerp(start,x,t),y-.091-.65*Math.sin(t*Math.PI),z]
    for(let k=0;k<n;k++){
      g.link(pt(k/n),pt((k+1)/n),.011,iron)
      const [u,v,w]=pt((k+.5)/n)
      if(k%2===0)lights.oval(u,v-.063,w,.065,.078,.066,0xffdc92)
      else canvas.pennant(pt((k+.181)/n),pt((k+.821)/n),acc[((k-1)/2+j)%6])
    }
  }
  g.cyl(-954.1,deck+3.23,25.58,.058,6.46,white,8)
  g.cyl(-954.1,deck+.34,25.58,.125,.68,navy,8)
  g.oval(-954.1,deck+6.47,25.58,.087,.112,.087,0xe8b14c)
  for(const s of [-1,1])g.link([-954.1,deck+6.21,25.58],[-953.58,deck+6.21+.26*s,25.58],.012,iron)
  canvas.streamer(-953.58,deck+6.21,25.58,1,2.085)
  g.mesh(parent,mat,'Lanterns, bunting and palms')
  const bulb=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
  lights.mesh(parent,bulb,'Evening lights',true,false)
  return dusk=>bulb.color.setRGB(.75+2.1*dusk,.68+1.07*dusk,.61+.208*dusk)
}


// A band of refracted light rises from the water, on the hull only.
// Use the bay's existing ripple field and clock with no extra render pass.
function hullPaint(tide){
  const paint=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  paint.onBeforeCompile=shader=>{
    shader.uniforms.foil=tide.swell
    shader.uniforms.bayTime=tide.elapsed
    shader.uniforms.eveningLight=tide.dusk
    shader.vertexShader='varying vec3 hull;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n hull=(modelMatrix*vec4(position,1.)).xyz;')
    shader.fragmentShader='varying vec3 hull; uniform sampler2D foil; uniform float bayTime,eveningLight;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(hull.y<1.32){
        vec3 eye=hull-cameraPosition;
        float proximity=1.-smoothstep(18.,43.,dot(eye,eye)/43.);
        if(proximity>0.){
          vec2 p=(hull.xz+hull.y*vec2(1.31,-1.68))*.145;
          float shimmer=texture2D(foil,p+bayTime*vec2(.031,-.021)).a;
          shimmer*=.26+texture2D(foil,mat2(.8,.6,-.6,.8)*p+bayTime*vec2(.013,.015)).a;
          float light=(1.-smoothstep(.12,1.32,hull.y))*proximity;
          outgoingLight+=light*mix(vec3(.21,.70,.78),vec3(.42,.15,.08),eveningLight)*
                         (.075+1.28*shimmer)*(.4+.6*diffuseColor.g);
        }
      }
      #include <opaque_fragment>`)
  }
  return paint
}

export function createMarina(scene,breeze,tide){
  const root=new T.Group(), quay=new T.Group()
  scene.add(root);root.add(quay)
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  let seed=74419
  const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const stucco=harbourPlaster(),canvas=textiles(new Batch(),quay,breeze)
  beach(quay,mat,rng);pontoons(quay,stucco,rng);mole(quay,stucco,rng)
  const displays=promenade(quay,stucco,rng),close=streetDetails(quay,mat)
  const lamps=festival(quay,mat,rng,canvas),banners=canvas.mesh()
  const fleet=addFleet(root,hullPaint(tide)),centre=v(-916,3,5)
  return {update(time,camera,dusk,quality,wind=.82){
    if(!camera)return
    const d=camera.position.distanceToSquared(centre)
    close.visible=d<144**2
    root.visible=d<1160**2;quay.visible=d<615**2
    if(root.visible)fleet(time,camera,d<252**2)
    if(quay.visible){lamps(dusk??0);displays(dusk??0);banners(time,wind)}
  }}
}
