import * as T from './three.module.js'

// Span, leading edge, trailing edge and camber, in metres from the shoulder.
const profile=[
  [0,.112,-.164,.032],[.095,.15,-.174,.083],[.21,.175,-.144,.133],
  [.315,.197,-.125,.156],[.403,.212,-.073,.149],[.518,.185,-.061,.124],
  [.626,.113,-.086,.092],[.718,.028,-.129,.051],[.79,-.076,-.173,.013],
  [.86,-.202,-.228,-.043],
]

// A single rest pose for the whole flock, including the original gull-wing
// curve. The alula stays with the shoulder; the outer primaries lag behind.
function plumage() {
  const pos=[],colors=[],indices=[],span=[]
  function ell(x,y,z,a,b,c,paint=0xfffaf1,tilt=0,segments=8){
    const sphere=new T.SphereGeometry(1,segments,6)
    sphere.scale(a,b,c).rotateZ(tilt).translate(x,y,z)
    const offset=span.length, tint=new T.Color(paint)
    pos.push(...sphere.attributes.position.array)
    for(let i=0;i<sphere.attributes.position.count;i++){
      span.push(0);colors.push(tint.r,tint.g,tint.b)
    }
    for(const ix of sphere.index.array)indices.push(offset+ix)
    sphere.dispose()
  }
  ell(0,0,0,.289,.095,.085,0xfffaf1,0,10)
  ell(.223,.046,0,.081,.081,.072)
  ell(.326,.034,0,.087,.019,.025,0xfbaa31,-.06,6)
  ell(-.289,.03,0,.139,.015,.11,0xfffaf1,-.16)
  for(const side of [-1,1]){
    const start=span.length
    profile.forEach(([r,lead,tail,y],i)=>{
      pos.push(lead,y,side*r,.63*lead+.37*tail,y+.031*(1-r),side*r,tail,y-.017,side*r)
      for(let j=0;j<3;j++){
        const k=start+i*3+j
        const shade=new T.Color(i>7?(i===9?0x3c4658:0x7c8b9a):j===2?0xeef7fe:0xfff7e9)
        colors.push(shade.r,shade.g,shade.b)
        span.push(side*r)
        if(i&&j){
          if(side>0) indices.push(k,k-1,k-4,k,k-4,k-3)
          else indices.push(k,k-4,k-1,k,k-3,k-4)
        }
      }
    })
  }
  const geo=new T.BufferGeometry()
  geo.setIndex(indices)
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setAttribute('span',new T.Float32BufferAttribute(span,1))
  geo.computeVertexNormals()
  return geo
}

// x,z at t=8, altitude, circling radius, initial heading, rad/s, lift.
// Two pairs at the crossing and in open water; one bird around the light,
// a pair above the harbour masts and one rising off the meadow headland.
const orbits=[
  [-37,39,19,69,.534,.091,2.75],
  [-29,41.6,20.32,78,.591,.091,2.75],
  [154,-101,20.64,124,.648,.048,2.75],
  [161,-100,21.96,124,.705,.048,2.75],
  [181,108,19.8,24,Math.PI/4,.226,1.65],
  [-953.9,-15.7,20.8,36,.62,.159,2.2],
  [-942.8,-3.1,22.1,43,.23,.146,2.15],
  [-695,37,19,46,.91,.141,1.94]
].map(([x,z,h,r,f,w,lift])=>({cx:x+r*Math.sin(f),cz:z-r*Math.cos(f),h,r,f,w,lift}))

export function createGulls(scene){
  const geo=plumage()
  const pose=new T.InstancedBufferAttribute(new Float32Array(2*orbits.length),2)
  geo.setAttribute('stroke',pose.setUsage(T.DynamicDrawUsage))
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.78,side:T.DoubleSide})
  material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute float span; attribute vec2 stroke;\n'+shader.vertexShader
      .replace('#include <beginnormal_vertex>',`
        #include <beginnormal_vertex>
        float arm = max(0., abs(span)-.35);
        float sideSign=sign(span);
        float angle=sideSign*(stroke.x+arm*stroke.y);
        vec2 cs=vec2(cos(angle),sin(angle));
        objectNormal.yz=mat2(cs.x,-cs.y,cs.y,cs.x)*objectNormal.yz;
      `)
      .replace('#include <begin_vertex>',`
        #include <begin_vertex>
        // Integrate a smooth bend in the outer wing using the middle angle.
        float hand=stroke.x+.5*arm*stroke.y;
        transformed.y += min(abs(span),.35)*sin(stroke.x)+arm*sin(hand);
        transformed.z = span==0. ? position.z :
           sideSign*(min(abs(span),.35)*cos(stroke.x)+arm*cos(hand));
      `)
  }
  const flock=new T.InstancedMesh(geo,material,orbits.length)
  flock.name='On the sea breeze'
  flock.frustumCulled=false // cull each instance below before queuing one draw
  flock.instanceMatrix.setUsage(T.DynamicDrawUsage)
  scene.add(flock)
  const bounds=new T.Sphere(new T.Vector3(),1), frustum=new T.Frustum()
  const boundsScale=new T.Vector3(),vp=new T.Matrix4(),model=new T.Matrix4(),rot=new T.Euler(0,0,0,'YZX')
  return (t,camera)=>{
    if(camera)frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
    let count=0
    for(let i=0;i<orbits.length;i++){
      const o=orbits[i], a=(t-8)*o.w, f=a+o.f, phase=a*2.6+i*(i<4?1.148:1.37)
      const p=bounds.center.set(o.cx-o.r*Math.sin(f),o.h+o.lift*Math.sin(phase),o.cz+o.r*Math.cos(f))
      const d2=camera?p.distanceToSquared(camera.position):100
      if(d2>420*420 || (camera&&!frustum.intersectsSphere(bounds)))continue
      // Taper out at subpixel size and as the free camera passes through.
      const scale=T.MathUtils.smoothstep(d2,1,36)*(1-T.MathUtils.smoothstep(d2,285*285,420*420))
      if(!scale)continue
      rot.set(.19+.21*Math.sin(2*a+i),Math.PI-f,Math.atan(2.6*o.lift/o.r*Math.cos(phase)))
      model.makeRotationFromEuler(rot).scale(boundsScale.setScalar(scale)).setPosition(p)
      flock.setMatrixAt(count,model)
      const beat=t+i*4.17, strength=T.MathUtils.smoothstep(Math.sin(t*(1.16+.08*(i%4))+1.8*i),.53,.96)
      pose.setXY(count,.065*Math.sin(.93*beat)+strength*.68*Math.sin(beat*13.2),
        strength*.97*Math.sin(beat*13.2-1.15))
      count++
    }
    flock.count=count
    flock.visible=count>0
    if(count){flock.instanceMatrix.needsUpdate=true;pose.needsUpdate=true}
  }
}
