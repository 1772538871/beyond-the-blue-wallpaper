import * as T from './three.module.js'

// Independent little shoals at the east finger pier, the beach, the western
// fairway, either side of the viaduct and off the beacon. Never in the mirror.
const locations = [
  [-906.85,-2.95], [-876.5,6.6], [-928.5,14.3],
  [-34,10], [9,-8], [166,70]
]

// One indexed batch. Each fish has a dark back, a silver lateral stripe,
// pectoral fins, two translucent tail lobes and a diffuse shadow below it.
function minnows(){
  const p=[], tone=[], lane=[], index=[]
  const school=[
    [-.79,.22,.48],[-.35,.69,.59],[.24,.96,.49],[.62,.27,.61],
    [.03,.07,.55],[-.46,-.51,.51],[.32,-.79,.43]
  ]
  const rings=[
    [-.33,.023,.014],[-.24,.034,.022],[-.125,.067,.041],[.012,.087,.056],
    [.148,.094,.062],[.26,.081,.055],[.34,.061,.045],[.406,.035,.027],[.448,.012,.009],[.462,0,0]
  ]
  for(let k=0;k<school.length;k++){
    const put=(x,y,z,s,a=1)=>{
      p.push(x,y,z);tone.push(s,a);lane.push(...school[k],k*2.39996)
      return p.length/3-1
    }
    const mid=put(0,0,0,-2,.68)
    for(let a=0;a<10;a++){
      const t=.62831853*a
      put(.55*Math.cos(t),0,.136*Math.sin(t),-2,0)
      index.push(mid,mid+1+(a+1)%10,mid+1+a)
    }
    for(let j=0;j<rings.length;j++){
      const [x,h,w]=rings[j]
      for(let a=0;a<10;a++){
        const t=.62831853*a
        const i=put(x,h*Math.cos(t),w*Math.sin(t),Math.cos(t))
        if(j){
          const next=a===9?i-9:i+1
          index.push(i-10,next-10,i,i,next-10,next)
        }
      }
    }
    const fin=(a,b,c,d)=>{
      const i=put(...a,2,.87)
      put(...b,2,.68);put(...c,2,.42);put(...d,2,.64)
      index.push(i,i+1,i+2,i,i+2,i+3,i,i+2,i+1,i,i+3,i+2)
    }
    for(const dir of [-1,1]){
      fin([-.30,0,0],[-.35,.046*dir,.018*dir],[-.56,.132*dir,.064*dir],[-.43,0,0])
      fin([.206,.002,.043*dir],[.16,.025,.057*dir],[.023,-.035,.135*dir],[.125,-.032,.073*dir])
    }
    fin([.124,.074,0],[.044,.142,0],[-.07,.13,0],[-.115,.041,0])
  }
  const geo=new T.BufferGeometry()
  for(const [name,data,size] of [['position',p,3],['tone',tone,2],['lane',lane,4]])
    geo.setAttribute(name,new T.Float32BufferAttribute(data,size))
  geo.setIndex(index)
  geo.boundingSphere=new T.Sphere(new T.Vector3(0,-.45,0),3.9)
  return geo
}

const vertexShader=/*glsl*/`
  uniform float t, wind, dusk;
  attribute vec4 lane;
  attribute vec2 tone;
  varying vec4 tint;
  varying vec3 anatomy;
  varying vec2 waterUV;
  void main(){
    vec2 origin=modelMatrix[3].xz;
    float phase=(origin.x+906.85)*.733;
    float k=lane.w;
    float a=(t-8.)*.386+phase+.042*sin(k+.94*t)+lane.y*.21;
    vec2 arc=vec2(.872*cos(a),1.17*sin(a));
    vec2 yaw=normalize(vec2(-.872*sin(a),1.17*cos(a)));
    vec2 across=vec2(-yaw.y,yaw.x);
    vec2 center=origin+arc+lane.xy+.093*vec2(cos(.82*t+k),sin(.78*t+k));
    vec3 q=position;
    q.yz*=vec2(1.16,1.39);
    float beat=sin(t*(13.2-3.*lane.z)+k+q.x*7.);
    q.z+=beat*(.008+.56*pow(max(0.,-.02-q.x),2.));
    float turn=.22*sin(a*2.4+k)+.31*sin(t*1.12+k*2.)+.48;
    q.yz=mat2(cos(turn),sin(turn),-sin(turn),cos(turn))*q.yz;
    vec2 pos=center+(yaw*q.x+across*q.z)*lane.z*1.12;
    bool shade=tone.x< -1.5;
    if(shade) pos+=vec2(-.18,.16);
    float z=.53+.10*sin(k+t*1.42)-q.y*lane.z+(shade?.45:0.);
    vec3 eye=cameraPosition-vec3(pos.x,0.,pos.y);
    vec3 v=normalize(eye);
    // Snell's law compresses apparent depth at oblique views. The first two
    // long wave components and travelling crest are shared with the sea.
    float h=dot(pos,vec2(.19,.22))-1.689*t;
    float l=dot(pos,vec2(-.12,.41))-2.047*t;
    float band=dot(pos,vec2(-1.03,.52))-3.31*t+.67*sin(dot(pos,vec2(.24,.61))-.82*t);
    float crest=pow(.5+.5*cos(band),3.)*(.60+.4*sin(dot(pos,vec2(.41,.42))-.8*t));
    float level=wind*(.118*sin(h)+.074*sin(l)+(.405*crest-.088)*(1.-smoothstep(1.2,7.5,eye.y)));
    float d=.75*v.y*inversesqrt(.4375+.5625*v.y*v.y);
    float ripple=sin(dot(pos,vec2(3.9,6.4))-4.87*t+.53*sin(band));
    pos+=wind*z*vec2(.04*sin(band),.016*ripple);
    vec3 apparent=vec3(pos.x,level*(1.-d)-d*z,pos.y);
    // Short-wave texture, projected at the ray's water entry point.
    vec2 entering=pos+eye.xz*(level-apparent.y)/max(.14,eye.y-apparent.y);
    waterUV=(mat2(.8,.6,-.6,.8)*entering+vec2(.13,-.25)*t)/3.8;
    gl_Position=projectionMatrix*viewMatrix*vec4(apparent,1.);
    // The ocean writes opaque depth. Test at the ray's entry into water,
    // preserving screen position and occlusion by the nearby dock and hulls.
    float clipW=max(.09,gl_Position.w*max(.14,eye.y-level-.26*wind)/(eye.y-apparent.y));
    gl_Position.z=gl_Position.w*(-projectionMatrix[2][2]+projectionMatrix[3][2]/clipW);
    float visibility=smoothstep(.21,.56,v.y)*(1.-smoothstep(8.,17.,length(eye)));
    float side=smoothstep(.44,.95,abs(dot(across,v.xz))+.34*sin(k+t*1.12)+.17);
    float glimmer=(.89+.11*ripple+.24*crest)*(.79+.33*side);
    vec3 silver=vec3(.47,.79,.88)*glimmer;
    vec3 color=mix(silver,vec3(.011,.139,.23),smoothstep(-.24,.79,tone.x));
    if(tone.x>1.5)color=vec3(.009,.087,.165);
    if(shade)color=vec3(.012,.154,.162);
    color=mix(color,color*vec3(.56,.31,.42)+vec3(.041,.024,.054),dusk);
    tint=vec4(color,tone.y*visibility*(.82-.12*ripple*wind-.23*dusk));
    anatomy=vec3(position.xy,tone.x);
  }
`
const fragmentShader=/*glsl*/`
  varying vec4 tint;
  varying vec3 anatomy;
  varying vec2 waterUV;
  uniform sampler2D wave;
  void main(){
    vec3 c=tint.rgb;
    float film=texture2D(wave,waterUV).a;
    if(abs(anatomy.z)<1.1){
      float stripe=1.-smoothstep(.013,.26,abs(anatomy.z-.19));
      c+=vec3(.075,.11,.09)*stripe;
      float r=length(anatomy.xy-vec2(.338,.024));
      c=mix(c,vec3(.02,.08,.114),1.-smoothstep(.016,.027,r));
    }
    gl_FragColor=vec4(c,tint.a*(1.-.29*film));
    #include <colorspace_fragment>
  }
`

export function createShoal(scene,tide){
  const t={value:0}, dusk={value:0}, wind={value:1}
  const mat=new T.ShaderMaterial({uniforms:{t,dusk,wind,wave:tide.swell},vertexShader,fragmentShader,
    transparent:true,depthWrite:false,toneMapped:false})
  const geometry=minnows()
  const schools=locations.map(([x,z])=>{
    const batch=new T.Mesh(geometry,mat)
    batch.name='Silver shoal'
    batch.position.set(x,0,z)
    batch.visible=false
    batch.renderOrder=-1
    scene.add(batch)
    return batch
  })
  return {update(age,camera,lightMix,quality,breeze){
    t.value=age; wind.value=breeze; dusk.value=lightMix
    const eye=camera.position
    for(const batch of schools){
      const dx=eye.x-batch.position.x, dz=eye.z-batch.position.z
      batch.visible=eye.y>.35 && dx*dx+dz*dz+eye.y*eye.y < 21*21
    }
  }}
}
