import * as T from './three.module.js'
import {route,tangent} from './route.js'
import {yarn} from './lea.js'
import {breeze,strength} from './breeze.js'

// Bake longitudinal distance, transverse offset and height above the
// railway into the vertices. The masonry and paving follow the actual curve.
export function stationUV(g) {
  const p=g.attributes.position,coords=new Float32Array(3*p.count)
  const memo=new Map()
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i)
    const key=Math.round(1000*x)*1000000+Math.round(1000*z)
    let v=memo.get(key)
    if(!v){
      const u=-x,dir=tangent(u)
      const s=u+(z-route(u).z)*dir.z*(-dir.x)
      const q=route(s)
      v=[s-930,(x+s)*dir.z-(z-q.z)*dir.x,q.y+.79]
      memo.set(key,v)
    }
    coords[3*i]=v[0];coords[3*i+1]=v[1];coords[3*i+2]=p.getY(i)-v[2]
  }
  g.setAttribute('localRail',new T.BufferAttribute(coords,3))
}
let leafShadow
// Sunlight broken up by the trellis. Blur in texture space once, not in
// the render loop. Its projection follows the fixed azimuth of the sun.
function penumbra(){
  if(leafShadow)return leafShadow
  const c=document.createElement('canvas'),n=512
  c.width=c.height=n
  const b=c.getContext('2d')
  let seed=1102
  function r(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  b.fillStyle='black';b.fillRect(0,0,n,n)
  b.fillStyle='white'
  for(let k=0;k<33;k++){
     const a=r()*6.28,d=152*Math.pow(r(),.63)
     const cx=256+d*Math.cos(a),cy=256+d*Math.sin(a)
     for(let i=0;i<17;i++){
       const theta=r()*6.28,q=66*r()
       b.beginPath()
       b.ellipse(cx+Math.cos(theta)*q,cy+Math.sin(theta)*q,7+r()*12,5+r()*5,theta,0,6.283)
       b.fill()
     }
  }
  const t=new T.CanvasTexture(c);t.magFilter=T.LinearFilter;leafShadow=t
  return t
}
export function saltAir(clock,botany=false) {
  const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.87})
  mat.userData.platform=true
  mat.onBeforeCompile=s=>{
    s.uniforms.dayHour=clock.time
    s.uniforms.night=clock.evening
    s.uniforms.patina=yarn
    s.uniforms.parasol={value:penumbra()}
    s.uniforms.windMap=breeze
    s.uniforms.airPower=strength
    s.vertexShader='attribute vec3 localRail; varying vec3 nagisa;uniform float dayHour,airPower;uniform sampler2D windMap;\n'+s.vertexShader
    s.vertexShader=s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      nagisa=localRail;
      ${botany?`float leafWind=texture2D(windMap,(position.xz-dayHour*vec2(6.,2.4))/128.).r;
       float sway=.028*airPower*(leafWind+.29*sin(position.y*4.+dayHour*3.));
       transformed.x+=sway;transformed.y+=.47*sway;`:''}
    `)
    s.fragmentShader=`varying vec3 nagisa;
    uniform sampler2D patina,parasol;
    uniform float dayHour,night,airPower;
    float joint(vec2 st,float width){
      vec2 r=abs(fract(st+.5)-.5);
      vec2 k=fwidth(st);
      vec2 mortar=1.-smoothstep(vec2(.001),max(vec2(.002),k+width),r);
      mortar*=1.-smoothstep(.08,.5,k);
      return max(mortar.x,mortar.y);
    }
    float saltNoise(vec2 p){return texture2D(patina,p/512.).b;}
    float shadowFoot(vec2 p,vec2 center,vec2 extent,float pen){
      vec2 d=max(vec2(0.),abs(p-center)-extent);
      return 1.-smoothstep(.0,pen,length(d));
    }\n`+s.fragmentShader
    s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 pos=nagisa.xy;
      float x=pos.x,y=pos.y,h=nagisa.z;
      float above=abs(h);
      float warm=1.-night*.71;
      vec2 uv=vec2(x+.46*y,y+1.08*h);
      float veil=saltNoise(uv*1.16)-.5;
      float fleck=saltNoise(uv*57.)-.5;
      float silt=saltNoise(uv*5.8)-.5;
      float shade=1.;
      vec3 baseColor=diffuseColor.rgb;
      ${botany?`
        diffuseColor.rgb*=vec3(1.01,1.06,.97)+.14*veil;
        shade=.69+.34*smoothstep(.09,1.01,above);
        if(baseColor.g>baseColor.r*1.24)diffuseColor.rgb*=vec3(.79,.93,.93);
        else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.49,.55,.85),.13);
      `:`
      float oil=texture2D(patina,vec2(.014*(x+y),.18*(y+h))+.0025*veil).r;
      float wood=smoothstep(.06,.17,baseColor.r-baseColor.g);
      diffuseColor.rgb*=.974+veil*.086+silt*.078+fleck*.14+wood*(oil-.18)*.40;
      // Sea-facing dark paint carries cool reflected light. Sun-bleached
      // edges are warmer and more desaturated than the iron shoes below.
      float paint=smoothstep(.015,.07,baseColor.g-baseColor.r);
      diffuseColor.rgb+=paint*vec3(.02,.035,.026)*(.78+.42*veil);
      float recess=1.-smoothstep(9.12,10.68,abs(x));
      float under=recess*(1.-smoothstep(2.52,3.21,abs(y-5.41)));
      float post=length(vec2(mod(x+2.33,4.66)-2.33,abs(y-5.41)-2.244));
      float joints=1.-smoothstep(.025,.18,abs(above-.576));
      if(above<.032 && y>1.971 && y<8.26 && abs(x+1.5)<24.7){
        float aggregate=saltNoise(pos*20.)-.5;
        vec2 slabs=vec2(x*.5,(y-3.01)*.91);
        float tone=saltNoise(floor(slabs)*1.87)-.5;
        float gap=joint(slabs,.012);
        float band=step(2.47,y)*(1.-step(2.912,y));
        diffuseColor.rgb*=1.+.19*tone+.07*aggregate-.21*gap*(1.-band);
        diffuseColor.rgb*=mix(vec3(1.018,1.01,.986),vec3(1.,.80,.66),band*.87);
        float baseShadow=1.-smoothstep(.098,.61,post);
        float longShadow=1.-smoothstep(.04,.36,abs(y-8.14));
        float bench=0.;
        for(int i=0;i<6;i++){
          float k=i==0?-21.:i==1?-12.:i==2?-7.:i==3?6.:i==4?15.:20.;
          bench=max(bench,shadowFoot(pos,vec2(k,7.11),vec2(1.13,.28),.65));
          if(i!=3)bench=max(bench,shadowFoot(pos,vec2(k+1.82,7.47),vec2(.76,.25),.43));
        }
        float mottled=texture2D(patina,vec2(x+1.14,y+.88)*.063+sin(dayHour*1.4)*.0007).r;
        shade*=(1.-.19*under)*(1.-.54*baseShadow*recess)*(1.-.50*bench)*(1.-.31*longShadow);
        shade*=1.-.20*smoothstep(.15,.70,mottled)*smoothstep(7.2,8.4,abs(x))*(1.-smoothstep(9.,11.,abs(x)));
        diffuseColor.rgb*=mix(vec3(1.05,1.,.91),vec3(.95,1.,1.09),under);
        vec2 shadowUV=(pos-vec2(7.25,1.58)+vec2(.024,.018)*sin(.8*dayHour)*airPower)*vec2(.28,.27)+.5;
        float speckle=texture2D(parasol,shadowUV,1.38).r;
        float mirrored=texture2D(parasol,(pos-vec2(-11.25,1.68))*.248+.5,1.62).r;
        shade*=1.-.35*warm*(speckle+mirrored);
        float cove=(1.-smoothstep(.0,.7,length(vec2(x+4.,y-6.6))));
        shade*=1.-.28*cove;
      }else if(h<-.17&&y>1.83&&y<8.36){
        // Split sandstone with offset courses, salt marks and lichen.
        float along=abs(x+1.5)>24.46?y:x;
        vec2 blocks=vec2(along*1.08+.45*mod(floor(h*2.63),2.),h*2.63);
        float split=joint(blocks,.047);
        float tone=saltNoise(floor(blocks)*3.3)-.5;
        float stain=smoothstep(.69,2.26,-h+.66*veil+.31*silt);
        vec3 stone=mix(vec3(.45,.378,.294),vec3(.186,.188,.132),stain);
        diffuseColor.rgb=mix(stone,vec3(.108,.141,.071),stain*smoothstep(.12,.35,silt));
        shade*=(.96+.39*tone+.16*silt+.14*fleck)*(1.-split*.36);
      }else{
        shade*=.61+.39*smoothstep(0.,.26,above);
        shade*=1.-under*.26*smoothstep(2.16,3.8,h);
        shade*=1.-.20*joints*recess*(1.-smoothstep(.10,.24,post));
      }
      `}
      diffuseColor.rgb*=shade;
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=vec3(.985,.994,1.);
      outgoingLight+=warm*vec3(.012,.034,.041)*max(.0,.92-.60*diffuseColor.r)*shade;
      #include <opaque_fragment>
    `)
  }
  mat.customProgramCacheKey=()=>botany?'station-flora':'station-wood'
  return mat
}
