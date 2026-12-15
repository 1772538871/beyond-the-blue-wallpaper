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
  // Two drifting cumulus decks: the high deck moves ~6 deg/min, the lower
  // near deck ~17 deg/min (2.7x), giving visible parallax without new assets.
  float volumeCover(float az,float lat,float lod){
    float ts=elapsed*.00190, tf=elapsed*.0049;
    float warp=.00079*sin(lat*32.+elapsed*.15+az*15.);
    vec4 far=fetchCloud(.5+(az+ts*(.88+.55*lat)+warp)*.15915494,max(0.,lat)*1.30,lod);
    vec4 near=fetchCloud(.5+(az+tf*(.9+1.1*lat)+.37+1.4*warp)*.15915494,max(0.,lat)*1.75+.05,lod+.12);
    return 1.-(1.-near.b)*(1.-far.b);
  }
  vec3 summerClouds(vec3 n,float az,float lat,float lod,float tone){
    float isDusk=step(.5,tone)*step(tone,1.5);
    float isDawn=step(1.5,tone);
    float ts=elapsed*.00190, tf=elapsed*.0049;
    float warp=.00079*sin(lat*32.+elapsed*.15+az*15.);
    float a=az+ts*(.88+.55*lat)+warp;
    float h=max(0.,lat)+.00067*sin(a*39.+elapsed*.11+lat*45.);
    vec4 sky=fetchCloud(.5+a*.15915494,h*1.30,lod);
    vec4 near=fetchCloud(.5+(az+tf*(.9+1.1*lat)+.37+1.4*warp)*.15915494,h*1.75+.05,lod+.12);
    vec4 base=fetchCloud(.34+az*.4774648+tf*.40,(h+.005)*4.86*.9,lod+.24);
    float cosSun=sqrt(max(0.,1.-sunHeight*sunHeight));
    vec3 sunDir=normalize(vec3(solar.x*cosSun,sunHeight,solar.y*cosSun));
    float depth=exp(-h*5.8);
    float horizon=exp(-h*20.);
    float glow=pow(max(0.,dot(n,normalize(vec3(solar.x,max(sunHeight,.12),solar.y)))),9.);
    vec3 blue=mix(vec3(.006,.165,.73),vec3(.056,.475,1.),depth);
    blue+=vec3(.325,.22,.025)*horizon+vec3(.078,.119,.087)*glow;
    blue=mix(blue,vec3(.005,.041,.202),smoothstep(.45,1.50,h));
    float sunDist=length(n-sunDir);
    float halo=exp(-sunDist*2.);
    float sunAz=atan(sunDir.z,sunDir.x);
    float sunLat=asin(clamp(sunDir.y,-1.,1.));
    float sunCover=volumeCover(sunAz,sunLat,.3);
    float trans=1.-clamp(sunCover*1.2,0.,1.);
    vec3 twilight=mix(vec3(.045,.054,.208),vec3(.55,.185,.198),exp(-h*4.));
    twilight+=vec3(1.,.38,.12)*halo*exp(-h*4.)*mix(.25,1.,trans);
    blue=mix(blue,twilight,isDusk);
    vec3 dawnSky=mix(vec3(.10,.17,.42),vec3(.52,.60,.84),exp(-h*3.2));
    dawnSky+=vec3(.95,.62,.62)*halo*exp(-h*3.2)*.8*mix(.25,1.,trans);
    dawnSky=mix(dawnSky,vec3(.045,.085,.24),smoothstep(.45,1.5,h));
    blue=mix(blue,dawnSky,isDawn);
    vec3 lit=mix(vec3(1.09,1.072,1.048),vec3(.71,.34,.325)+vec3(1.2,.41,.04)*halo,isDusk);
    vec3 shade=mix(vec3(.149,.34,.677)+depth*vec3(.088,.12,.12),vec3(.092,.086,.22)+vec3(.31,.081,.04)*halo,isDusk);
    lit=mix(lit,vec3(.98,.88,.88)+vec3(.45,.32,.30)*halo,isDawn);
    shade=mix(shade,vec3(.25,.33,.56)+depth*vec3(.10,.12,.16)+vec3(.20,.16,.20)*halo,isDawn);
    float wisps=sky.a*.145*smoothstep(.02,.29,h)*(1.-smoothstep(.61,.785,h));
    blue=mix(blue,lit,wisps);
    vec3 banks=shade*base.b+(lit-shade)*base.r;
    float mist=smoothstep(.0,.021,h)*.89;
    blue=blue*(1.-base.b*mist)+banks*mist;
    vec3 cumulus=shade*sky.b+(lit-shade)*smoothstep(.122,.857,sky.r/max(.001,sky.b))*sky.b;
    cumulus+=vec3(.245,.24,.21)*sky.g*(.55+.36*glow);
    float presence=smoothstep(.02,.098,h);
    blue=blue*(1.-sky.b*presence)+cumulus*presence;
    vec3 cumulusN=shade*near.b+(lit-shade)*smoothstep(.122,.857,near.r/max(.001,near.b))*near.b;
    cumulusN+=vec3(.245,.24,.21)*near.g*(.55+.36*glow);
    blue=mix(blue,cumulusN,clamp(near.b*.92,0.,1.));
    blue+=isDusk*vec3(1.4,.92,.29)*(exp(-sunDist*19.)+.18*halo)*mix(.22,1.,trans);
    blue+=isDawn*vec3(.95,.55,.55)*halo*exp(-h*4.)*.55*mix(.25,1.,trans);
    if(lod<.1){
      float disc=1.-smoothstep(.0046,.0062,sunDist);
      blue+=isDusk*vec3(1.,1.46,1.45)*disc*1.7*mix(.15,1.,trans);
      blue+=isDawn*vec3(1.25,1.2,1.25)*disc*1.4*mix(.15,1.,trans);
      float here=1.-(1.-near.b)*(1.-sky.b);
      float toward=volumeCover(az+(sunAz-az)*.035,lat+(sunLat-lat)*.035,.3);
      float rim=max(0.,here-toward);
      blue+=vec3(1.3,1.15,.95)*rim*(.4+2.2*halo);
    }
    return blue;
  }
`
