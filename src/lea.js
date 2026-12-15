import * as T from './three.module.js'
import {relief,terrainHeight,route} from './route.js'
import {breeze,strength} from './breeze.js'

// All three approaches share a field of colour fixed to the ground. Only
// the direction of the light on the stalks and the tips moves with the air.
const arg=Number(new URLSearchParams(location.search).get('grass')??3)
export const grassMode={value:[0,1,2,3].includes(arg)?arg:3}
// The two-car train spans 39.3 m. The local chord approximates the rail
// to within a metre here. Feed both ground and plants the same slipstream,
// keyed to the train's position so a paused or scrubbed view is repeatable.
export const trainWake={value:new T.Vector4(-2000,0,0,0)}
export function setTrainWake(headS,speed){
  const w=trainWake.value
  if(headS<480||headS>1250){w.w=0;return}
  const z=route(headS).z, back=route(headS-39.3).z
  w.set(headS,z,(back-z)/39.3,Math.abs(speed))
}
export const slipstream=`
  uniform vec4 trainWake;
  float slip(vec2 xz){
    float along=trainWake.x+xz.x;
    if(trainWake.w<.01||along< -5.||along>70.)return 0.;
    float side=xz.y-(trainWake.y+along*trainWake.z);
    float envelope=1.-smoothstep(3.,9.8,abs(side));
    float pass=along-.38*(abs(side)-2.);
    float nose=smoothstep(-3.8,1.,pass)*(1.-.65*smoothstep(1.,9.,pass));
    float tail=smoothstep(34.,40.,pass);
    float rest=smoothstep(40.,40.+trainWake.w*1.92,pass);
    float force=(nose+.52*tail)*(1.-rest);
    return sign(side)*envelope*force*smoothstep(.1,7.,trainWake.w);
  }
`
export const modes=['原版草片','风纹','绒层','风草']
export function rand(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
}
function comb(){
  // Seamless dry brush marks at two sizes. Store light and shade in
  // separate channels so wind can reveal either side without sliding the soil.
  const n=512,r=rand(4387112),data=new Uint8Array(n*n*4)
  for(let i=0;i<n*n;i++){
    data[4*i+2]=255*r()
    data[4*i+3]=255*r()
  }
  for(let i=0;i<18000;i++){
    const a=r()*n,b=r()*n,angle=.38+1.48*(r()-.5)+.51*Math.sin(b*.0491+a*.02454)
    const x=Math.cos(angle),y=Math.sin(angle),length=3+18*r()**2
    const curve=(r()-.5)*3, lum=80+174*r(),width=.38+r()*.88
    for(let j=0;j<length;j+=.67){
      const q=j/length,dev=q*q*curve
      const u=a+j*x-y*dev,v=b+j*y+x*dev
      const w=width*(1.-q*q)
      for(let k=-2;k<=2;k++){
        const cx=Math.floor(u-y*k*.77),cy=Math.floor(v+x*k*.77)
        const idx=4*((cx&511)+n*(cy&511))
        const mask=Math.max(0,1-Math.abs((cy+.5-v)*x-(cx+.5-u)*y)/(w+.29))
        const cast=mask*lum*(1-q)
        data[idx]=Math.max(data[idx],mask*lum*q)
        data[idx+1]=Math.max(data[idx+1],cast)
      }
    }
  }
  const t=new T.DataTexture(data,n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true
  t.minFilter=T.LinearMipMapLinearFilter;t.magFilter=T.LinearFilter
  t.anisotropy=2; t.needsUpdate=true;return t
}
export const yarn={value:comb()}
// Southwind's cool hollows and straw-coloured ridges. Keep the two sizes
// of strokes mipmapped so fine blades resolve into larger drifts uphill.
export const grassFragment=`
  vec2 base=p.xz+vec2(.02,-.12)*p.y;
  float gust=texture2D(bayWind,(p.xz-vec2(6.,2.4)*landscapeTime)/128.).r;
  vec2 broad=texture2D(strata,base*.0094).ba-.5;
  vec2 streak=texture2D(strata,base*vec2(.021,.039)+.019*broad).ba-.5;
  float cover=texture2D(canopyShade,p.xz/4096.+.5).r;
  float sheen=(gust-.49)*seaAir;
  vec2 comb=base+vec2(.22,-.16)*broad.x+vec2(.052,.038)*streak.x+vec2(.061*sheen,.042*vPass);
  vec2 ripples=texture2D(yarn,comb*vec2(.029,.049),-.53).rg;
  vec2 fine=texture2D(yarn,comb*vec2(.106,.156),-.45).rg;
  float brush=dot(ripples,vec2(.52,-.43))+dot(fine,vec2(.73,-.68));
  float w=(1.-vCliff.x)*smoothstep(1.55,4.25,p.y)*(1.-smoothstep(163.,220.,p.y));
  float hue=clamp(.54+.94*broad.x+.53*streak.x+.42*sheen-.56*cover,0.,1.);
  vec3 tint=mix(vec3(.046,.156,.071),vec3(.298,.435,.080),hue);
  vec3 sward=mix(diffuseColor.rgb,tint,.78);
  sward*=.89+.17*smoothstep(6.,48.,d)+brush+.23*broad.y+.38*streak.y
         +sheen*vec3(.60,.39,.18)+abs(vPass)*vec3(.31,.26,.15);
  float seed=smoothstep(.40,.85,ripples.r)*smoothstep(.06,.41,streak.x+.31*broad.y);
  sward+=vec3(.62,.56,.30)*seed*smoothstep(13.,33.,d);
  sward*=mix(vec3(1.),vec3(.53,.67,.81),cover);
  diffuseColor.rgb=mix(diffuseColor.rgb,sward,w*.95);
`

// Exclude the actual platform, station house, steps and sea access. The
// remaining verge is clipped progressively, with wild borders at the foot.
export function verge(x,z,d){
  if(x< -968||x> -890||z<74||z>126)return 1
  const edge=Math.max(Math.abs(x+928.5-(-.05+.0035*(x+930))*d)-24.54,Math.abs(d-5.08)-3.13)
  const crossing=Math.max(Math.abs(x+901-.044*d)-1.32,Math.abs(d)-20.99)
  const house=Math.max(Math.abs(x+930.5)-6.38,Math.abs(d-16.45)-3.65)
  const steps=Math.max(Math.abs(x+930.5)-2.12,Math.abs(d-10.7)-2.85)
  const apron=Math.max(Math.abs(x+902.54)-1.91,Math.abs(d-5.05)-2.37)
  const t=Math.min(edge,crossing,house,steps,apron)
  if(t<=-.04)return 0
  return .25+.75*T.MathUtils.smoothstep(t+relief(x*2,z*2)*.22,0,1.72)
}

// Longer curved blades anchor the silhouette. Short single triangles
// only interrupt the ground colour, without any overlapping cutouts.
export function wisps(seed,plantMesh,short=false){
  const r=rand(seed),m=plantMesh()
  const root=new T.Color(0xa1b680),mid=new T.Color(0xe2edbe),tip=new T.Color(0xfff4b9)
  for(let k=0;k<(short?6:23);k++){
    const a=k*2.3999+.85*r(),u=Math.cos(a),v=Math.sin(a)
    const high=k<5
    const b=.31*Math.sqrt(r()),h=high?.38+.28*r():.23+.216*r(),l=.063+.119*r()
    const t=a+.34+r()*2.47,c=Math.cos(t),s=Math.sin(t)
    const w=(.011+.012*r())*(short?1.68:1.),val=.82+.43*r()
    const p=(q,side,color,lit)=>m.vertex((b+l*q*q)*u+w*side*c,h*(q*1.13-.13*q*q)-.027,(b+l*q*q)*v+w*side*s,color,lit*val)
    const heel=short?1.:high?.42:.87
    const i=p(0,-heel,root,.9);p(0,heel,root,1.)
    if(high&&!short){
      p(.44,-.80,mid,1.13);p(.44,.80,mid,1.10);p(1,0,tip,1.37)
      m.tri(i,i+1,i+2);m.tri(i+2,i+1,i+3);m.tri(i+2,i+3,i+4)
    }else{
      p(1,0,tip,1.44);m.tri(i,i+1,i+2)
    }
  }
  return m.geometry()
}

// A handful of tapered, opaque blades per square metre carry the skyline
// past the dense foreground. No transparent, camera-facing cutouts.
export function hillTuft(plantMesh){
  const m=plantMesh(),r=rand(772)
  const root=new T.Color(0x95ad80),tip=new T.Color(0xfff7c3)
  for(let i=0;i<6;i++){
    const a=i*2.4,u=Math.cos(a),v=Math.sin(a),b=.49*Math.sqrt(r())
    const w=.034+.030*r(),h=.28+.38*r()
    const n=m.vertex(b*u-w*v,-.068,b*v+w*u,root,.9)
    m.vertex(b*u+w*v,-.068,b*v-w*u,root,.97)
    m.vertex((b+.14)*u,h,(b+.14)*v,tip,1.13+.29*r())
    m.tri(n,n+1,n+2)
  }
  return m.geometry()
}

// Flowers smaller than a few screen pixels keep their original stem
// positions and silhouette but merge the petals into one scalloped disk.
export function smallDaisies(plantMesh){
  const m=plantMesh(),stem=new T.Color(0x6c983b),milk=new T.Color(0xfffce6),ochre=new T.Color(0xffbb27)
  for(const [x,z,h,dx,r] of [[-.19,.07,.67,-.12,.078],[.02,-.16,.88,.01,.088],[.22,.10,.58,.09,.061]]){
    const i=m.vertex(x-.012,-.03,z,stem,.42)
    m.vertex(x+.013,-.03,z,stem,.51);m.vertex(x+dx,h,z,ochre,1.24);m.tri(i,i+1,i+2)
    for(let k=0;k<7;k++){
      const t=6.283*k/7
      m.vertex(x+dx+Math.cos(t)*r,h+(.56*Math.sin(t)-.17)*r,z+Math.sin(t)*r*.84,milk,1.08)
      m.tri(i+2,i+3+(k+1)%7,i+3+k)
    }
  }
  return m.geometry()
}

// Sparse points of reflected light on the next hill. The tiny flower
// heads are skewed caps, each attached to a tapered stalk, never billboards.
export function fleurets(plantMesh,remote=false){
  const m=plantMesh(),tip=new T.Color(0xfffae4),stem=new T.Color(0x93b74f)
  for(const [x,z,y,r] of [[-.26,.16,.46,.088],[.08,-.18,.57,.082],[.32,.06,.39,.067]]){
    if(remote){
      // Below three pixels across, a single tilted stroke covers the
      // same area as the two petals. Keep its centre fixed on the bank.
      const i=m.vertex(x-r*1.23,y-r*.46,z-r*.54,tip,.88)
      m.vertex(x+r*1.18,y-r*.47,z-r*.67,tip,1.06)
      m.vertex(x,y+r*.73,z+1.22*r,tip,1.21)
      m.tri(i,i+2,i+1)
      continue
    }
    const i=m.vertex(x-.064,-.04,z,stem,.66)
    m.vertex(x-.039,-.04,z+.01,stem,.67);m.vertex(x,y,z,stem,.94)
    m.tri(i,i+1,i+2)
    for(let k=0;k<4;k++){
      const a=1.571*k+3*x
      m.vertex(x+r*Math.cos(a),y+r*(.66*Math.sin(a)-.16),z+r*Math.sin(a),tip,k===3?.76:1.21)
    }
    m.tri(i+3,i+6,i+4);m.tri(i+4,i+6,i+5)
  }
  return m.geometry()
}

// A small, terrain-conforming four layer shell. The outer layers use a
// subset of exactly the same seeds so they form continuous tufts.
export function makeVelvet(scene,clock,mask) {
  const n=66,row=n+1,N=row*row,step=.49
  const g=new T.InstancedBufferGeometry(),idx=[],pos=new Float32Array(N*3),attrs=new Float32Array(N*2)
  const p=new T.BufferAttribute(pos,3),a=new T.BufferAttribute(attrs,2)
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const k=i*row+j;idx.push(k,k+row,k+1,k+1,k+row,k+row+1)
  }
  g.setIndex(idx);g.setAttribute('position',p);g.setAttribute('tuft',a);g.instanceCount=4
  const mat=new T.ShaderMaterial({
    uniforms:{zephyr:breeze,force:strength,age:clock,yarn,shade:{value:scene.userData.canopyShade},dusk:{value:0}},
    vertexShader:`
      attribute vec2 tuft;
      uniform sampler2D zephyr,shade;
      uniform float age,force;
      varying vec2 yarnUV;
      varying vec4 vel;
      void main(){
        float q=float(gl_InstanceID+1)*.2;
        float wind=texture2D(zephyr,(position.xz-age*vec2(6.,2.4))/128.).r;
        float fade=1.-smoothstep(7.,15.1,distance(position,cameraPosition));
        float h=tuft.x*fade;
        float occ=texture2D(shade,position.xz/4096.+.5).r;
        vec3 p=position;
        p.y+=q*h*.29-.013;
        yarnUV=position.xz*.25-vec2(.034,.014)*q*q*h*wind*force;
        vel=vec4(q,h,clamp(tuft.y-.55*occ+.35*(wind-.5)*force,0.,1.),occ);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:`
      varying vec4 vel; varying vec2 yarnUV;
      uniform sampler2D yarn;
      uniform float dusk;
      void main(){
        vec4 seed=texture2D(yarn,yarnUV);
        float a=dot(seed,vec4(.27,-.15,.56,.32))+.045;
        if(a<.33+vel.x*.56+.58*(1.-vel.y))discard;
        vec3 c=mix(vec3(.070,.212,.059),vec3(.44,.56,.082),vel.z);
        c*=vec3(.65,.74,.72)+vel.x*vec3(.95,.69,.48);
        c*=(.91+.25*seed.r)*(1.-.4*vel.w);
        c*=mix(vec3(1.),vec3(.85,.52,.56),dusk);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  })
  const mesh=new T.Mesh(g,mat);mesh.frustumCulled=false;mesh.visible=false;scene.add(mesh)
  let oldX,oldZ
  const grad={}
  return (eye,dusk)=>{
    mesh.visible=grassMode.value===2&&eye.y-terrainHeight(eye.x,eye.z)<22
    if(!mesh.visible)return
    mat.uniforms.dusk.value=dusk
    const u=Math.round(eye.x/(4*step))*4,v=Math.round(eye.z/(4*step))*4
    if(oldX===u&&oldZ===v)return
    oldX=u;oldZ=v
    for(let i=0;i<N;i++){
      const x=(u+i%row-33)*step,z=(v+Math.floor(i/row)-33)*step
      const y=terrainHeight(x,z,grad)
      const f=y<2.7||!Number.isFinite(y)||y>180||grad.slope>.61?0:mask(x,z)
      const k=relief(x*.094,z*.145)
      p.setXYZ(i,x,Number.isFinite(y)?y:-20,z);a.setXY(i,f*(.94+.14*k),.60+.26*k)
    }
    p.needsUpdate=a.needsUpdate=true
  }
}
