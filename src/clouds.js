import * as THREE from './three.module.js'
const densityUrl=new URL('../artwork/cumulus.bin',import.meta.url)

// March a shell of cumulus once per session. Store optical properties rather
// than RGB so the sky and its reflection can be lit together as the sun sets.
export function weatherLayer(){
  const data=fetch(densityUrl).then(r=>r.arrayBuffer())
  const cloudField={value:null}, useClouds={value:0}
  let target
  function bake(renderer,bytes){
    const noise=new THREE.Data3DTexture(new Uint8Array(bytes),96,96,96)
    noise.wrapS=noise.wrapT=noise.wrapR=THREE.RepeatWrapping
    noise.minFilter=noise.magFilter=THREE.LinearFilter
    noise.needsUpdate=true
    target=new THREE.WebGLRenderTarget(6144,768,{
      depthBuffer:false,generateMipmaps:true, minFilter:THREE.LinearMipmapLinearFilter,
      wrapS:THREE.RepeatWrapping
    })
    const mat=new THREE.ShaderMaterial({
      uniforms:{field3:{value:noise}},depthTest:false,depthWrite:false,
      vertexShader:`varying vec2 xy;
      void main(){xy=uv;gl_Position=vec4(position.xy,0.,1.);}`,
      fragmentShader:`
      precision highp sampler3D;
      uniform sampler3D field3;
      varying vec2 xy;
      const float tau=6.283185307;
      vec4 field(vec3 p){return texture(field3,p);}
      float form(vec3 p){
        float a=p.x;
        float mass=.481+.302*cos(8.*a-1.36)+.095*cos(16.*a-2.83)+.066*sin(26.*a+.55);
        float h=.019+.234*pow(max(0.,mass),1.19);
        h*=1.-.91*exp(-pow(abs(a+.23)*4.7,2.));
        float deck=.036+.008*sin(17.*a);
        float radius=1.-length(vec2((p.y-(deck+h*.44))/(h*.59+.018),(p.z-.18)/.144));
        vec4 air=field(p*1.95+vec3(.72,.4,.11));
        vec3 v=(p+vec3(.016,.008,.016)*(air.agb-.5))*2.66;
        vec4 cloud=field(v);
        float tower=radius*.48+(cloud.r-.537)*.90+(air.b-.5)*.48;
        float sheet=.018-abs(p.y-.055)*7.6-abs(p.z-.215)*1.53+(air.b-.49)*.84+(cloud.g-.48)*.62;
        return min((p.y-deck)*8.,max(tower,sheet-.041));
      }
      float detail(vec3 p,float d){
        vec4 micro=field(p*8.1);
        return d+.207*(micro.r-.49)+.093*(micro.g-.48)+.038*(field(p*34.).r-.54);
      }
      void main(){
        float a=(xy.x-.5)*tau;
        float h=xy.y*.785398;

        float jitter=.28+.42*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
        float T=1., light=0., rim=0.;
        vec3 sun=normalize(vec3(.62,.76,.27));
        if(h<.51)for(int i=0;i<60;i++){
          float z=.006*(float(i)+jitter);
          vec3 p=vec3(a+.015*z,h*(.84+z),z);
          float base=form(p);
          if(base<-.22)continue;
          float f=detail(p,base);
          if(f<0.)continue;
          float opacity=smoothstep(0.,.13,f)*.82;
          float ao=max(0.,form(p+sun*.045))+.8*max(0.,form(p+sun*.105));
          vec3 pt=p+sun*.011;
          float scatter=clamp(.54+3.5*(f-detail(pt,form(pt))),0.,1.);
          float illum=exp(-7.2*ao);
          float weight=T*opacity;
          light+=weight*min(1.,.04+(.162+scatter*.679)*illum+clamp(h*.40,0.,.091));
          rim+=weight*illum*scatter;
          T*=1.-opacity;
          if(T<.012)break;
        }
        vec3 w=vec3(a*.9,h*3.+.49*sin(3.*a),.362);
        float cirrus=smoothstep(.53,.86,.68*field(w).b+.28*field(w*2.8).a+.16*field(w*5.6).r);
        gl_FragColor=vec4(light,rim,1.-T,cirrus);
      }`
    })
    const mesh=new THREE.Mesh(new THREE.PlaneGeometry(2,2),mat)
    mesh.frustumCulled=false
    const old=renderer.getRenderTarget()
    renderer.setRenderTarget(target)
    renderer.render(mesh,new THREE.Camera())
    renderer.setRenderTarget(old)
    cloudField.value=target.texture
    noise.dispose()
    mesh.geometry.dispose()
    mat.dispose()
  }
  return {uniforms:{cloudField,useClouds},data,
    select(renderer,bytes,volume){
      if(volume&&!target)bake(renderer,bytes)
      useClouds.value=volume?1:0
    }}
}
export const cloudShader=/*glsl*/`
  uniform sampler2D cloudField;
  uniform float useClouds;
  vec4 fetchCloud(float x,float y,float lod){
    float u=fract(x);
    vec4 center=textureLod(cloudField,vec2(.045+.91*u,y),lod);
    if(abs(u-.5)>.452){
      float l=fract(x+.5)-.5;
      center=mix(textureLod(cloudField,vec2(.955+.91*l,y),lod),textureLod(cloudField,vec2(.045+.91*l,y),lod),smoothstep(-.048,.048,l));
    }
    return center;
  }
  vec3 summerClouds(vec3 n,float az,float lat,float lod){
    float t=elapsed*.00032;
    float a=az+t*(.8+1.6*lat)+.00079*sin(lat*32.+elapsed*.15+az*15.);
    float h=max(0.,lat)+.00067*sin(a*39.+elapsed*.11+lat*45.);
    vec4 sky=fetchCloud(.5+a*.15915494,h*1.27323954,lod);
    vec4 base=fetchCloud(.34+a*.4774648+t*.3,(h+.005)*4.86,lod+.24);
    float facing=dot(solar,n.xz);
    float depth=exp(-h*5.8);
    float horizon=exp(-h*20.);
    float glow=pow(max(0.,dot(n,normalize(vec3(solar.x,.41,solar.y)))),9.);
    vec3 blue=mix(vec3(.006,.165,.73),vec3(.056,.475,1.),depth);
    blue+=vec3(.325,.22,.025)*horizon+vec3(.078,.119,.087)*glow;
    blue=mix(blue,vec3(.005,.041,.202),smoothstep(.45,1.50,h));
    float sunDist=length(n-normalize(vec3(solar.x,.072,solar.y)));
    float halo=exp(-sunDist*2.);
    vec3 twilight=mix(vec3(.045,.054,.208),vec3(.55,.185,.198),exp(-h*4.));
    twilight+=vec3(1.,.38,.12)*halo*exp(-h*4.);
    blue=mix(blue,twilight,dusk);
    vec3 lit=mix(vec3(1.09,1.072,1.048),vec3(.71,.34,.325)+vec3(1.2,.41,.04)*halo,dusk);
    vec3 shade=mix(vec3(.149,.34,.677)+depth*vec3(.088,.12,.12),vec3(.092,.086,.22)+vec3(.31,.081,.04)*halo,dusk);
    float wisps=sky.a*.145*smoothstep(.02,.29,h)*(1.-smoothstep(.61,.785,h));
    blue=mix(blue,lit,wisps);
    vec3 banks=shade*base.b+(lit-shade)*base.r;
    float mist=smoothstep(.0,.021,h)*.89;
    blue=blue*(1.-base.b*mist)+banks*mist;
    vec3 cumulus=shade*sky.b+(lit-shade)*smoothstep(.122,.857,sky.r/max(.001,sky.b))*sky.b;
    cumulus+=vec3(.245,.24,.21)*sky.g*(.55+.36*glow);
    float presence=smoothstep(.02,.098,h);
    blue=blue*(1.-sky.b*presence)+cumulus*presence;
    blue+=dusk*vec3(1.4,.92,.29)*(exp(-sunDist*19.)+.18*halo);
    if(lod<.1)blue+=dusk*vec3(1.,1.46,1.45)*(1.-smoothstep(.012,.014,sunDist));
    return blue;
  }
`
