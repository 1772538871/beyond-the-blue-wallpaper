import * as T from './three.module.js'

// Small sulphur and cabbage butterflies. One instanced draw, with two forewings
// and two rounded hindwings hinged at the thorax. Each stays near its flowers.
export function createSkippers(scene,ground,clock){
  const P=[],C=[],I=[]
  function vertex(x,y,z,tint){
    P.push(x,y,z)
    C.push(...new T.Color(tint).toArray())
    return P.length/3-1
  }
  for(const side of [-1,1])for(const fore of [false,true]){
    const v=vertex(side*.006,.003,fore?.008:-.009,0xd2aa53)
    const start=fore?-.54:-1.11
    for(let i=0;i<=13;i++){
      const a=start+2.61*i/13
      const z=(fore?.013:-.012)+(fore?.028:.020)*Math.sin(a)
      const x=side*(.008+Math.cos(a)*(fore?.036:.030))
      vertex(x,0,z,(fore&&i>=4&&i<8)?0x52413b:0xfff7c9)
      if(i) I.push(v,v+i,v+i+1)
    }
  }
  const b=vertex(-.003,0,-.023,0x453427)
  vertex(.003,0,-.023,0x453427);vertex(0,.005,.022,0x251d18)
  I.push(b,b+1,b+2)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(P,3))
  g.setAttribute('color',new T.Float32BufferAttribute(C,3))
  g.setIndex(I)
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=s=>{
    s.uniforms.hour=clock
    s.vertexShader='uniform float hour;\n'+s.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float phase=dot(instanceMatrix[3].xz,vec2(.629,1.85));
      float beat=sin(hour*39.+phase+1.7*sin(hour*3.+phase));
      float angle=.45+.9*beat;
      transformed.y+=abs(position.x)*sin(angle);
      transformed.x*=cos(angle);
    `)
  }
  const swarm=new T.InstancedMesh(g,mat,16)
  swarm.frustumCulled=false
  swarm.visible=false
  scene.add(swarm)
  const local=new T.Object3D(),tint=new T.Color()
  const places=[[ -704,60],[-778,107],[-1096,232],[-922,122],[-731,98],[-767,189],[-932,92],[-638,63]]
  return function flutter(t,camera,dusk){
    let n=0
    for(const [x,z] of places){
      const d=Math.hypot(camera.position.x-x,camera.position.z-z)
      if(d>27)continue
      for(let i=0;i<3;i++){
        const f=x*.7+i*13.51, a=.58*t+f
        const u=x+i*1.26+1.56*Math.cos(a)+.46*Math.sin(2.88*a)
        const v=z-i*.95+1.92*Math.sin(a)+.40*Math.cos(2.93*a)
        const y=ground(x+i*1.26,z-i*.95)
        local.position.set(u,Math.max(y,ground(u,v))+.76+.24*Math.sin(4.7*a)+.046*Math.sin(t*9+f),v)
        local.rotation.set(.28*Math.sin(a*6),-a+.48*Math.cos(a*3),.36*Math.cos(a*2.9),'YXZ')
        local.scale.setScalar((1.25+.225*i)*(1.-T.MathUtils.smoothstep(d,16,27))*(1.-dusk))
        local.updateMatrix()
        swarm.setMatrixAt(n,local.matrix)
        swarm.setColorAt(n,tint.setHex(i===1?0xffbd51:0xfffff9).multiplyScalar(1.25))
        n++
      }
    }
    swarm.visible=n>0 && dusk<.998
    swarm.count=n
    if(n){swarm.instanceMatrix.needsUpdate=true;swarm.instanceColor.needsUpdate=true}
  }
}