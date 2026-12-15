import * as THREE from './three.module.js'
// A low-frequency irradiance image for sunlit diffusion, sampled at two
// spatial scales. Keep the original, resolved frame for the water detail.
export function diffusionBuffer(source) {
  const target=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false,generateMipmaps:true,
      minFilter:THREE.LinearMipmapLinearFilter})
  const material=new THREE.ShaderMaterial({
    uniforms:{source:{value:source.texture},dx:{value:new THREE.Vector2()}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
      void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`varying vec2 st;
      uniform sampler2D source;
      uniform vec2 dx;
      vec3 exposed(vec2 delta){
        vec3 sampleRGB=texture2D(source,st+delta*dx).rgb;
        return min(sampleRGB,vec3(1.55))*.60;
      }
      void main(){
        vec3 light=exposed(vec2(0.))*.20;
        light+=(exposed(vec2(-1.,1.))+exposed(vec2(1.,1.))+exposed(vec2(-1.,-1.))+exposed(vec2(1.,-1.)))*.15;
        light+=(exposed(vec2(0.,2.))+exposed(vec2(0.,-2.))+exposed(vec2(2.,0.))+exposed(vec2(-2.,0.)))*.05;
        gl_FragColor=vec4(light,1.);
      }`
  })
  const plane=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material)
  plane.frustumCulled=false
  return {
    uniforms:{radiance:{value:target.texture},sunset:{value:0},dawn:{value:0},night:{value:0},travelTime:{value:0}},
    draw(renderer,camera,res){
      target.setSize(Math.max(1,Math.ceil(res.x*.25)),Math.max(1,Math.ceil(res.y*.25)))
      material.uniforms.dx.value.set(1.48/res.x,1.48/res.y)
      renderer.setRenderTarget(target)
      renderer.render(plane,camera)
    }
  }
}

export const coastalLight=/* glsl */`
  uniform sampler2D radiance;
  uniform float sunset,dawn,night,travelTime;
  vec3 softSun(vec3 rgb,float radius) {
    vec3 col=max(rgb,vec3(0.));
    float raw=texture2D(depthMap,vUv).r;
    vec4 wp=inverseViewProjection*vec4(vUv*2.-1.,raw*2.-1.,1.);
    vec3 world=wp.xyz/max(0.000001,wp.w);
    float z=eyeDepth(vUv);
    float opaque=1.-step(.999999,raw);
    float land=smoothstep(.26,1.22,world.y)*opaque;
    float sea=opaque-land;
    float sky=1.-opaque;
    float atmosphere=1.-exp(-max(z-2.,0.)*.000985);
    // Night keeps the air term off the land so distant ranges read as silhouettes.
    float blueAir=(.65-.35*sunset-.42*dawn)*(1.-night)*atmosphere*land;
    vec3 local=textureLod(radiance,vUv,.60).rgb*1.667;
    vec3 farLight=textureLod(radiance,vUv,2.53).rgb*1.667;
    float daylight=1.-sunset;
    float L=dot(col,vec3(.28,.58,.14));
    // Soften sub-pixel wires and sharp facets, keeping broad silhouettes and
    // wave caustics in focus. All radii are in physical screen pixels.
    if(land>.01 && radius<.45){
      vec2 r=vec2(.64,.64)/resolution;
      vec3 edge=texture2D(image,vUv+r).rgb+texture2D(image,vUv-r).rgb
              +texture2D(image,vUv+vec2(r.x,-r.y)).rgb+texture2D(image,vUv+vec2(-r.x,r.y)).rgb;
      col=mix(col,min(edge*.25,vec3(1.7)),land*(.19+.19*atmosphere));
    }
    float cloud=.5+.28*sin(dot(world.xz,vec2(.011,.025))+travelTime*.079)
       +.22*sin(dot(world.xz,vec2(.039,-.018))+travelTime*.041);
    col*=1.-.165*land*smoothstep(.28,.96,cloud)*smoothstep(7.,35.,z);
    // Cool shadows and warm high values share the reflected color of the bay.
    float shade=exp(-max(L,0.)*4.);
    col+=land*shade*mix(vec3(.010,.022,.041),vec3(.015,.010,.032),sunset)*(1.-.88*night);
    col+=land*mix(vec3(.005,.022,.033),vec3(.018,.01,.008),sunset)*
         (1.-smoothstep(0.,20.,world.y))*(.48+shade)*(1.-.9*night);
    col=mix(col,local,.049*land+.017*sky);
    vec3 air=mix(mix(vec3(.353,.622,.91),vec3(.589,.325,.457),sunset),vec3(.006,.011,.024),night);
    col=mix(col,air,blueAir*.88);
    float nearSun=max(0.,dot(local,vec3(.33,.52,.15))-.31);
    float wideSun=smoothstep(.22,.90,dot(farLight,vec3(.33,.52,.15)));
    col+=vec3(1.04,1.,.94)*(local*nearSun*.19+farLight*wideSun*.107)*(.36+.64*land+.27*sky)*(1.+.55*night);
    col+=farLight*(.038+.017*daylight)*land*shade;
    col*=mix(vec3(1.042,1.018,.994),vec3(1.),1.-land);
    float gray=dot(col,vec3(.235,.62,.145));
    col=mix(col,vec3(gray)+(col-vec3(gray))*1.11,land*.86);
    // Soft compression in linear light. Balanced per-channel towards cream.
    vec3 knee=max(col-.72,vec3(0.));
    vec3 outColor=min(col,vec3(.72))+.33*(1.-exp(-knee/.33));
    return mix(outColor,min(col,vec3(1.)),.45*sea+.43*sky);
  }
`
