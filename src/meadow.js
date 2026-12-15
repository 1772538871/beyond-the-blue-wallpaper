import {grassMode,trainWake,slipstream} from './lea.js'
import * as T from './three.module.js'

// Blades curve along their own axes. The bending imposed by the travelling
// front is then applied in world space, independent of the rotation of a clump.
export function rushes(rand,create,mode=0) {
  const m=create()
  const root=new T.Color(0x62816f), stem=new T.Color(0xd2e3ac), light=new T.Color(0xfff2cb)
  for(let i=0;i<12;i++){
    const a=i*2.39996+rand()*.45, u=Math.cos(a),v=Math.sin(a)
    const o=.26*Math.sqrt(rand()), x=o*u,z=o*v
    const r=rand()*2.3+a,c=Math.cos(r),s=Math.sin(r)
    const h=.29+.29*rand()+mode*.073
    const w=.006+.010*rand()
    const lean=.045+rand()*.155+mode*.056
    const dull=.79+rand()*.39
    let last
    for(const t of [0,.42,.77,1]){
      const bend=lean*t*t
      const y=h*(t*1.1-.1*t*t)-.044
      const dx=x+u*bend, dz=z+v*bend
      const col=t===0?root:t<.5?stem:light
      const k=.70+.68*t
      const w0=w*(1.-t*t)
      const base=m.vertex(dx+c*w0,y,dz+s*w0,col,dull*k)
      if(t<1) m.vertex(dx-c*w0,y,dz-s*w0,col,dull*k*.96)
      if(t>0){
        m.tri(last,last+1,base)
        if(t<1)m.tri(base,last+1,base+1)
      }
      last=base
    }
  }
  return m.geometry()
}

// The middle layer consists of textured, bent ribbons. Draw a seamless
// comb of blades and scatter a few seed heads, never a wall of white petals.
export function brushMap(random){
  const c=document.createElement('canvas')
  c.width=1024;c.height=512
  const b=c.getContext('2d')
  const gray=u=>'rgb('+[u,u,u].join(',')+')'
  for(let s=0;s<4;s++){
    b.save()
    b.translate(256*s,0);b.beginPath();b.rect(3,4,250,505);b.clip()
    const wave=(s-1.5)*5
    for(let i=0;i<136;i++){
      const x=10+random()*236
      const curl=(random()-.5)*46+(x-128)*.14+wave
      const top=66+random()*133+Math.abs(x-128)*.67+43*Math.sin(x*.056+s)
      const w=1.35+random()*3.2
      const lum=194+random()*60
      b.fillStyle=gray(lum)
      b.beginPath();b.moveTo(x-w,507)
      b.bezierCurveTo(x-w,360,x-w+curl*.25,top+50,x+curl,top)
      b.bezierCurveTo(x+w+curl*.25,top+78,x+w,360,x+w,507)
      b.fill()
    }
    if(s===3)for(let j=0;j<14;j++){
      const x=24+random()*194,y=21+84*random(),a=18*random()+4
      b.strokeStyle='#eadf9b';b.lineWidth=1.3
      b.beginPath();b.moveTo(x,379);b.quadraticCurveTo(x,147,x+a,y);b.stroke()
      b.fillStyle='#fff9dc'
      b.beginPath();b.ellipse(x+a,y,2.8,21,-.23,0,6.283);b.fill()
    }
    b.restore()
  }
  const map=new T.CanvasTexture(c)
  map.anisotropy=2
  return map
}
export function brushGeometry(reed){
  const P=[],N=[],C=[],uv=[],I=[]
  const root=new T.Color(0x869e83),mid=new T.Color(0xe4efca),light=new T.Color(0xfff1be)
  for(let j=0;j<3;j++){
    const a=j*2.094+(reed?.32:.0),c=Math.cos(a),s=Math.sin(a)
    const start=P.length/3
    const u=reed?3:j
    for(const t of [0,.55,1]){
      for(const side of [-.5,.5]){
        const x=side*(.87+.04*j),z=.072+.09*t*t-.027*j
        P.push(x*c-z*s,-.138+t*(.74-.05*j),x*s+z*c)
        N.push(-s*.18,.98,c*.18)
        uv.push((u+.5+side*.967)*.25,.007+t*.98)
        const v=t===0?root:t===1?light:mid
        C.push(v.r,v.g,v.b)
      }
    }
    for(let i=start;i<=start+2;i+=2)I.push(i,i+1,i+2,i+1,i+3,i+2)
  }
  const g=new T.BufferGeometry()
  for(const [name,arr,n] of [['position',P,3],['normal',N,3],['color',C,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(arr,n))
  g.setIndex(I);return g
}

// Soft clumps under the tree line, with paired leaflets offset along arching stems.
export function ferns(rand,create){
  const m=create()
  const olive=new T.Color(0x6b9e59),teal=new T.Color(0x195641),lime=new T.Color(0xb6c966)
  for(let j=0;j<8;j++){
    const a=j*2.4,dx=Math.cos(a),dz=Math.sin(a)
    const h=.31+rand()*.38,span=.27+rand()*.25
    const put=(t,l,d,c,k)=>m.vertex(span*t*dx-l*dz,h*(t*1.68-t*t)-.052+d,span*t*dz+l*dx,c,k)
    let b=put(0,-.006,0,teal,.6);put(0,.006,0,teal,.6)
    for(let i=1;i<=7;i++){
      const t=i/7,k=.74+.32*t,sz=.072*Math.sin(t*2.72)
      const c=put(t,-.005,0,olive,k);put(t,.005,0,olive,k)
      m.tri(b,b+1,c);m.tri(c,b+1,c+1);b=c
      for(const side of [-1,1]){
        const l=side*sz
        const t0=put(t-.08,0,-.008,teal,k)
        put(t-.03,l*.63,.016,olive,k);put(t+.082,l*.51,.019,olive,k)
        put(t+.11,l,.003,lime,k*.93)
        m.tri(t0,t0+1,t0+2);m.tri(t0+1,t0+3,t0+2)
      }
    }
  }
  return m.geometry()
}

// Shared light across both sides of a translucent blade. Preserve the
// directional shadows of trees and buildings across a low, rippling canopy.
export function meadowLight(clock,kind,range,map=null){
  const petal=kind==='flower', leaf=kind==='fern', far=kind==='far', card=!!map
  const caps=kind==='caps'
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,map,alphaTest:map?.34:0})
  mat.onBeforeCompile=s=>{
    s.uniforms.grassMode=grassMode
    s.uniforms.zephyr=clock.breeze;s.uniforms.tide=clock;s.uniforms.airStrength=clock.wind
    s.uniforms.trainWake=trainWake
    s.vertexShader=slipstream+'uniform sampler2D zephyr;uniform float tide,airStrength,grassMode;\n'+s.vertexShader
    const main=s.vertexShader.indexOf('void main() {')
    if(main<0)throw new Error('Missing vegetation vertex entry')
    s.vertexShader=s.vertexShader.replace('void main() {',`void main() {
      vec3 origin=instanceMatrix[3].xyz;
      float metres=length(cameraPosition-origin);
      vec2 air=(origin.xz-vec2(6.,2.4)*tide)/128.;
      float gust=texture2D(zephyr,air).r;
      float pulse=gust*gust;
      float field=airStrength*(.19+1.03*pulse);
      float stalk=max(0.,position.y);
      float wake=slip(origin.xz);
      float swish=sin(dot(origin.xz,vec2(3.93,1.21))-5.2*tide);
      float fold=stalk*stalk*(field+airStrength*swish*.105);
    `).replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float reach=1.-smoothstep(${(range*.64).toFixed(2)},${range.toFixed(2)},metres);
      ${far?'reach*=smoothstep(26.,52.,metres);':card?'reach*=.69+.31*smoothstep(1.5,11.,metres);':''}
      ${kind==='wisp'?'if(grassMode<2.5){float rad=grassMode>1.5?11.:7.;reach=1.-smoothstep(.42*rad,rad,metres);}':''}
      ${kind==='hill'?'reach*=smoothstep(8.,16.,metres);':''}
      ${caps?`
        if(grassMode<2.5)reach=1.-smoothstep(35.,55.,metres);
        reach*=smoothstep(12.,22.,metres);
        transformed.xz*=reach*(1.+.46*smoothstep(24.,81.,metres));
        // Beyond the next ridge the flowers sit lower in the turf.
        transformed.y*=1.-.46*smoothstep(25.,65.,metres);
      `:''}
      ${petal?'if(grassMode>.5){float nearEnd=(grassMode>2.5?20.4:17.)+5.8*fract(dot(origin.xz,vec2(.673,.245)));reach=1.-smoothstep(.68*nearEnd,nearEnd,metres);}':''}
      vec2 bend=fold*vec2(1.,.40+.13*swish)*${petal?'.29':leaf?'.23':'.68'};
      bend+=vec2(-.42*abs(wake),wake)*stalk*stalk*${petal?'.45':leaf?'.25':'1.06'};
      transformed.x+=dot(bend,normalize(instanceMatrix[0].xz));
      transformed.z+=dot(bend,normalize(instanceMatrix[2].xz));
      transformed.y-=length(bend)*(.24*field+.26*abs(wake));
      transformed.y*=reach;
      transformed.y-=(1.-reach)*.09;
      ${petal||leaf?'transformed.xz*=.08+.92*reach;':''}
    `).replace('#include <color_vertex>',`
      #include <color_vertex>
      ${petal?'if(color.g>max(color.r,color.b)*1.07)vColor.rgb=color*max(instanceColor.r,max(instanceColor.g,instanceColor.b));':''}
      ${kind==='wisp'||kind==='hill'?`
        vColor.rgb=mix(vColor.rgb,vec3(.17,.296,.060)*(.60+1.64*stalk),.36);
      `:''}
      ${caps?`
        float horizon=1.-smoothstep(.015,.21,abs(origin.y-cameraPosition.y)/max(metres,1.));
        float haze=smoothstep(18.,69.,metres);
        vColor.rgb=mix(vColor.rgb,vec3(.235,.347,.102),
          (.13+.29*haze+.45*horizon*smoothstep(24.,49.,metres))*smoothstep(.1,.33,stalk));
      `:''}
      float caress=${petal?'.06':'.33'}*airStrength*(gust-.43)+.21*abs(wake);
      vColor.rgb*=1.+caress*vec3(1.58,1.,.66);
      ${!petal&&!leaf?'vColor.rgb+=vec3(.065,.057,.025)*pulse*airStrength*stalk;':''}
    `)
    if(!petal&&!leaf){
      s.vertexShader=s.vertexShader.replace('#include <defaultnormal_vertex>',`
        #include <defaultnormal_vertex>
        transformedNormal=mat3(viewMatrix)*normalize(vec3(.29*(field-.45),1.,.11*swish));
      `)
      s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_begin>',T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''))
    }
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`
      ${petal?'outgoingLight=.66*outgoingLight+.26*diffuseColor.rgb;':
       'outgoingLight=.68*outgoingLight+.27*diffuseColor.rgb*vec3(.93,1.,1.07);'}
      #include <opaque_fragment>
    `)
  }
  mat.customProgramCacheKey=()=> 'windmeadow-'+kind+'-'+range
  return mat
}
