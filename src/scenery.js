import {createSkippers} from './skippers.js'
import {onPath} from './footpath.js'
import {grassMode,verge,wisps,hillTuft,makeVelvet,fleurets,smallDaisies} from './lea.js'
import {rushes,brushMap,brushGeometry,ferns,meadowLight} from './meadow.js'
import {wildReserve} from './uplands.js'
import {createCanopy} from './canopy.js'
import {breeze,strength} from './breeze.js'
import {relief} from './route.js'
import * as THREE from './three.module.js';
import { shoreLine } from './route.js';
import { isVillageLot } from './villages.js';

const dummy = new THREE.Object3D();
const rgb = (hex) => new THREE.Color(hex);

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function instances(scene, geometry, material, transforms, receiveShadow = true) {
  if (!transforms.length) return;
  const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
  for (let i = 0; i < transforms.length; i++) {
    const { x, y, z, angle = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1, color } = transforms[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set(pitch, angle, roll);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    if (color) mesh.setColorAt(i, color);
  }
  mesh.receiveShadow = receiveShadow;
  mesh.computeBoundingSphere();
  scene.add(mesh);
  return mesh;
}

function partBuilder() {
  const vertices = [];
  const normals = [];
  const colors = [];
  const a = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const sides = new THREE.Matrix3();
  return {
    add(geometry, position, quaternion, scale, color) {
      const matrix = new THREE.Matrix4().compose(position, quaternion, scale);
      sides.getNormalMatrix(matrix);
      const sourcePosition = geometry.attributes.position;
      const sourceNormal = geometry.attributes.normal;
      const index = geometry.index;
      for (let i = 0; i < (index?.count ?? sourcePosition.count); i++) {
        const j = index ? index.getX(i) : i;
        a.fromBufferAttribute(sourcePosition, j).applyMatrix4(matrix);
        normal.fromBufferAttribute(sourceNormal, j).applyMatrix3(sides).normalize();
        vertices.push(a.x, a.y, a.z);
        normals.push(normal.x, normal.y, normal.z);
        colors.push(color.r, color.g, color.b);
      }
    },
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      return g;
    },
  };
}

// A ribbon changes width along each leaf or petal. The per-vertex colour
// also bakes the occlusion at the bottom of a tuft, even with shadows off.
function plantMesh() {
  const positions = [], shades = [], indices = [];
  return {
    vertex(x, y, z, color, intensity = 1) {
      positions.push(x, y, z);
      shades.push(color.r * intensity, color.g * intensity, color.b * intensity);
      return positions.length / 3 - 1;
    },
    tri(a, b, c) { indices.push(a, b, c); },
    geometry() {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      return geometry;
    },
  };
}

function flowersGeometry(random) {
  const out = plantMesh();
  const stem = rgb(0x789737), tip = rgb(0xc5cf42), heart = rgb(0xf99c17);
  const milk = rgb(0xfffdf1), warm = rgb(0xffdb67);
  for (let i = 0; i < 3; i++) {
    const x = [-0.19, 0.02, 0.22][i], z = [0.07, -0.16, 0.1][i];
    const h = [0.67, 0.88, 0.58][i];
    const dx = [-0.12, 0.01, 0.09][i];
    const b = out.vertex(x - 0.009, -0.02, z, stem, 0.25);
    out.vertex(x + 0.009, -0.02, z, stem, 0.32);
    out.vertex(x + dx * 0.48 - 0.006, h * 0.61, z - 0.005, stem);
    out.vertex(x + dx * 0.48 + 0.006, h * 0.61, z + 0.005, stem);
    out.vertex(x + dx, h, z + 0.006, tip);
    out.vertex(x + dx, h, z - 0.006, tip);
    out.tri(b, b + 1, b + 2);
    out.tri(b + 2, b + 1, b + 3);
    out.tri(b + 2, b + 3, b + 4);
    out.tri(b + 3, b + 5, b + 4);
    for (const sign of [1, -1]) {
      const l = out.vertex(x + dx * 0.48 + sign * 0.16, h * 0.71, z + sign * 0.03, tip, 0.95);
      out.vertex(x + dx * 0.48 + sign * 0.075, h * 0.70, z - 0.045, stem, 1.17);
      out.vertex(x + dx * 0.48 + sign * 0.075, h * 0.65, z + 0.042, stem, 0.82);
      out.tri(b + 2, l + 1, l);
      out.tri(b + 2, l, l + 2);
    }
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(
      [0.64, 0.9, -0.21][i], 0, [-0.62, 0.44, 0.55][i]));
    const diameter = [0.90, 1, 0.64][i];
    const ring = (a, r, y, color, scale = 1) => {
      const local = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyQuaternion(tilt).multiplyScalar(diameter);
      return out.vertex(x + dx + local.x, h + local.y, z + local.z, color, scale);
    };
    const center = ring(0, 0, 0.018, rgb(0xffdb28), 1.5);
    const count = 11;
    for (let k = 0; k < count; k++) ring(6.283 * k / count, 0.028, 0, heart);
    for (let k = 0; k < count; k++) {
      const a = 6.283 * k / count;
      const c = center + k + 1, next = center + (k + 1) % count + 1;
      out.tri(center, next, c);
      const r = 0.077 + random() * 0.018, rise = 0.004 + random() * 0.018;
      const p = ring(a + 0.28, 0.021, 0.001, warm, 1.13);
      ring(a + 0.01, r * 0.68, rise, milk, 1.04);
      ring(a + 0.56, r * 0.68, rise + 0.006, milk, 1.06);
      ring(a + 0.12, r * 0.96, rise * 0.48, milk, 1.14);
      ring(a + 0.43, r, rise * 0.58, milk, 1.11);
      ring(a + 0.26, r*1.036, rise * 0.52, milk, 1.17);
      out.tri(p+3,p+4,p+5);
      out.tri(p, p + 2, p + 1);
      out.tri(p + 1, p + 2, p + 3);
      out.tri(p + 3, p + 2, p + 4);
    }
  }
  return out.geometry();
}

// Fine awns catch the low light above the grass, fading before they become subpixel noise.
function oatGeometry(random) {
  const out=plantMesh(), sparse=plantMesh(), cream=rgb(0xffecb8), wheat=rgb(0xd6b85e), green=rgb(0x85a348)
  for(let k=0;k<4;k++){
    const a=2.4*k,x=.24*Math.cos(a),z=.23*Math.sin(a)
    const h=.68+.32*random(),lean=.07+.09*random(),u=Math.cos(a+.8),v=Math.sin(a+.8)
    const ear=mesh=>(t,w,c,l=1)=>mesh.vertex(x+u*lean*t*t+v*w,t*h,z+v*lean*t*t-u*w,c,l)
    const at=ear(out), point=ear(sparse)
    const root=point(-.04,-.006,green,.58);point(-.04,.006,green,.58)
    point(.80,0,wheat);point(.88,-.021,cream,.93);point(.89,.021,cream,1.03);point(1,0,cream,1.13)
    sparse.tri(root,root+1,root+2);sparse.tri(root+2,root+3,root+4);sparse.tri(root+3,root+5,root+4)
    let b=at(-.04,-.004,green,.58);at(-.04,.004,green,.58)
    for(const t of [.56,.79,.885,.949,1]){
      const w=t===1?.0006:t>.8?.016:.0033,col=t>.9?cream:t>.57?wheat:green
      const n=at(t,-w,col);at(t,w,col,1.08)
      out.tri(b,b+1,n);out.tri(n,b+1,n+1);b=n
    }
    for(let j=0;j<11;j++){
      const t=.79+j*.015, len=(j%2?1:-1)*(.015+.019*random())
      const l=at(t,0,wheat);at(t+.061,len*.56,cream);at(t+.087,len,cream,1.13)
      out.tri(l,l+1,l+2)
    }
  }
  return [out.geometry(),sparse.geometry()]
}

// Wind at the edge of the cliff, constrained at the woody base.
function climbingLeaves(clock,atlas) {
  const mat=new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide,map:atlas,alphaTest:.40})
  mat.onBeforeCompile=s=>{
    s.uniforms.bayAir=clock.breeze;s.uniforms.airAmount=clock.wind;s.uniforms.vineTime=clock
    s.vertexShader='uniform sampler2D bayAir; uniform float airAmount,vineTime;\n'+s.vertexShader.replace('#include <begin_vertex>', `
      #include <begin_vertex>
      vec3 base=instanceMatrix[3].xyz;
      float gust=texture2D(bayAir,(base.xz-vec2(6.,2.4)*vineTime)/128.).r;
      float whip=sin(vineTime*2.+dot(base.xz,vec2(1.07,.98)));
      transformed.x+=.064*position.y*airAmount*(gust+.23*whip);
      transformed*=1.-smoothstep(276.,420.,length(cameraPosition-base));
    `)
    s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>', `
      outgoingLight=outgoingLight*.72+diffuseColor.rgb*vec3(.22,.31,.35);
      #include <opaque_fragment>
    `)
  }
  return mat
}

function leafAtlas(){
  const c=document.createElement('canvas')
  c.width=c.height=1024
  const pen=c.getContext('2d'), r=randomGenerator(2295007)
  const grey=(v)=>{let k=Math.max(0,Math.min(255,v|0));return 'rgb('+k+','+k+','+k+')'}
  const stroke=(x,y,u,v,w,col)=>{
    pen.lineWidth=w
    pen.strokeStyle=col
    pen.beginPath()
    pen.moveTo(x,y)
    pen.lineTo(u,v)
    pen.stroke()
  }
  const leaf=(x,y,a,b,angle,col)=>{
    pen.fillStyle=col
    pen.beginPath()
    pen.ellipse(x,y,a,b,angle,0,Math.PI*2)
    pen.fill()
  }
  pen.save()
  pen.beginPath()
  pen.rect(5,5,502,502)
  pen.clip()
  // Broadleaf branches are lobed. Pale young leaves catch sun at their tips.
  for(let i=0;i<81;i++){
    const theta=i*2.3999, dist=194*Math.sqrt(r())
    const x=256+Math.cos(theta)*dist, y=242+Math.sin(theta)*dist*.85
    const value=189+(218-y)*.29+69*(r()-.5)
    stroke(253,386,x,y,3.8,grey(103))
    for(let k=0;k<42;k++){
      const a=r()*6.283, len=62*Math.sqrt(r())
      const px=x+Math.cos(a)*len, py=y+Math.sin(a)*len*.81
      const size=3.4+r()*7.9
      leaf(px,py,size,size*(.35+r()*.4),Math.cos(theta)*.75+.7-r()*1.6,grey(value+58*(.5-r())-1.26*(py-y)))
    }
  }
  pen.restore()
  const tex=new THREE.CanvasTexture(c)
  tex.colorSpace=THREE.SRGBColorSpace
  tex.anisotropy=2
  return tex
}

// An upright lupine or the arch of a hydrangea.
function summerFlowers(spire,small=false){
  const mesh=plantMesh()
  const rng=randomGenerator(spire?981:401)
  const green=rgb(0x39773c),shade=rgb(0x175630),lit=rgb(0x7da252)
  const petals=spire?[0xb58bff,0xd4acff,0x925edd]:[0x346adb,0x8a85ec,0x577bea,0x91abef]
  const up=new THREE.Vector3(0,1,0)
  const white=rgb(0xfffae1)
  for(let j=0;j<(spire?4:3);j++){
    const a=j*2.399
    const radius=spire?.137:.237
    const x=Math.cos(a)*radius,z=Math.sin(a)*radius
    const h=spire?.67+.33*rng():.6+.27*rng()
    for(let s=0;s<2;s++){
      const dx=s?.009:0,dz=s?0:.009
      const b=mesh.vertex(x-dx,-.14,z-dz,shade)
      mesh.vertex(x+dx,-.14,z+dz,green);mesh.vertex(x+dx,h,z+dz,lit);mesh.vertex(x-dx,h,z-dz,green)
      mesh.tri(b,b+1,b+2);mesh.tri(b,b+2,b+3)
    }
    for(let i=0;i<(spire?7:15);i++){
      const a=i*2.39, l=(spire?.13:.22)+.13*rng()
      const w=spire?.03:.085,y=.064+i*(h-.175)/(spire?9:16)
      if(small){
        if(i%2===0)continue
        const u=Math.cos(a),v=Math.sin(a)
        const b=mesh.vertex(x,y,z,shade,.76)
        for(let k of [-1,1])mesh.vertex(x+u*l*.54+k*v*w*1.15,y+.073,z+v*l*.54-k*u*w*1.15,green,.7+y*.53)
        mesh.vertex(x+u*l,y+.08,z+v*l,lit,.98)
        mesh.tri(b,b+1,b+2);mesh.tri(b+2,b+1,b+3)
        continue
      }
      const b=mesh.vertex(x,y,z,shade,.8)
      for(let t of [.33,.69]){
        const span=w*(t<.5?1:.81)
        for(let k of [-1,0,1]){
          mesh.vertex(x+Math.cos(a)*l*t+k*Math.sin(a)*span,y+.073-(k?.009:.0)+(t<.5?.0:.019),
            z+Math.sin(a)*l*t-k*Math.cos(a)*span,k?green:lit,.57+y*.65)
        }
      }
      mesh.vertex(x+Math.cos(a)*l,y+.08,z+Math.sin(a)*l,green,1.17)
      for(let k=1;k<=2;k++){
        mesh.tri(b,b+k,b+k+1);mesh.tri(b+k+1,b+k,b+k+3)
        mesh.tri(b+k+1,b+k+3,b+k+4);mesh.tri(b+k+3,b+k+4,b+7)
      }
    }
    const n=spire?17:37
    for(let i=0;i<n;i++){
      const t=i/n
      const theta=i*2.3999+a
      const d=spire?.05*(1.-.64*t):.155*Math.sqrt(1.-t*t)
      const cx=x+d*Math.cos(theta),cz=z+d*Math.sin(theta),cy=spire?h-.3+t*.31:h+.16*t
      const q=new THREE.Quaternion().setFromUnitVectors(up,new THREE.Vector3(Math.cos(theta),spire?.5:2*t,Math.sin(theta)).normalize())
      const put=(r,b,y,c,light)=>{
        const p=new THREE.Vector3(Math.cos(b)*r,y,Math.sin(b)*r).applyQuaternion(q)
        return mesh.vertex(cx+p.x,cy+p.y,cz+p.z,c,light)
      }
      const tint=rgb(petals[Math.floor(rng()*petals.length)])
      const size=(spire?.033:.052)*(.82+.29*rng())
      const lum=.51+.43*t+.17*rng()
      if(small){
        // Same stems and blossom centres; four tapered petals become
        // one softly shaded diamond once they occupy a few pixels.
        if(!spire && i%3===0)continue
        const b=put(size*1.55,theta,0,tint,lum*.78)
        put(size*1.55,theta+1.571,0,tint,lum)
        put(size*1.55,theta+3.142,.012,white,lum)
        put(size*1.55,theta+4.712,0,tint,lum)
        mesh.tri(b,b+1,b+2);mesh.tri(b,b+2,b+3)
        continue
      }
      const mid=put(0,0,.012,white,1.35)
      const b=put(0,0,-.016,green,.9)
      for(let k=0;k<4;k++){
        const a=theta+k*1.571
        const l=put(size*.83,a-.65,0,tint,lum*.83)
        put(size,a,.008,tint,lum*1.09)
        put(size*.83,a+.65,0,tint,lum)
        mesh.tri(mid,l,l+1);mesh.tri(mid,l+1,l+2);mesh.tri(l+1,l,b)
      }
    }
  }
  return mesh.geometry()
}

function groundCover(){
  const points=[],shades=[],norm=[],uv=[],idx=[]
  const r=randomGenerator(21643)
  for(let i=0;i<12;i++){
    const f=i/12,a=i*2.3999
    const width=(i>4?.67:1.)*(1.04+r()*.57)
    const center=new THREE.Vector3(.55*Math.sin(a)*(1-.83*f),.33-1.6*f,.1+1.6*f)
    const wc=new THREE.Vector3(Math.cos(a),0,Math.sin(a)*.53).multiplyScalar(width)
    const up=new THREE.Vector3(.23*Math.sin(a),.94,-.47*r()).multiplyScalar(width)
    for(let j=0;j<4;j++){
      const x=j%2,y=j>>1
      const color=rgb(y?0x78a445:0x1d5332).multiplyScalar(.9+.46*r())
      const p=center.clone().addScaledVector(wc,x-.5).addScaledVector(up,y-.5)
      points.push(...p)
      shades.push(...color)
      norm.push(0,.81,.59)
      uv.push(.004+x*.492,.504+y*.492)
    }
    const k=i*4
    idx.push(k,k+1,k+2,k+1,k+3,k+2)
  }
  const g=new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(points,3))
  g.setAttribute('normal',new THREE.Float32BufferAttribute(norm,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(shades,3))
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx)
  return g
}

// Reuse instance buffers when a new strip of meadow comes into range.
// Entries in the cache are in fixed world coordinates, independent of the view.
function stand(scene,geometry,material,capacity,shadow=false){
  const mesh=new THREE.InstancedMesh(geometry,material,capacity)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(3*capacity),3)
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
  mesh.castShadow=shadow
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.count=0
  scene.add(mesh)
  const tm=mesh.instanceMatrix.array,col=mesh.instanceColor.array
  return {
    mesh,clear(){mesh.count=0},
    add(p) {
      if(mesh.count>=capacity) return
      const i=mesh.count++, k=i*16
      const cs=p.cs*p.size, sn=p.sn*p.size
      tm[k]=cs;tm[k+2]=-sn
      tm[k+5]=p.height
      tm[k+8]=sn;tm[k+10]=cs
      tm[k+12]=p.x;tm[k+13]=p.y;tm[k+14]=p.z
      col[i*3]=p.c.r*p.lum
      col[i*3+1]=p.c.g*p.lum
      col[i*3+2]=p.c.b*p.lum
    },
    commit(){
      mesh.visible=mesh.count>0
      if(!mesh.visible)return
      for(const a of [mesh.instanceMatrix,mesh.instanceColor]){
        a.clearUpdateRanges()
        a.addUpdateRange(0,mesh.count*a.itemSize)
        a.needsUpdate=true
      }
    }
  }
}

function vegetation(scene,clock,route,terrainHeight){
  const atlas=leafAtlas(), gradient={}
  const choose=(list,r)=>list[Math.floor(r()*list.length)]
  const sample=(x,y,z,size,height,c,lum,r)=>{
    const a=r()*6.283
    return {x,y,z,size,height,c,lum,cs:Math.cos(a),sn:Math.sin(a)}
  }
  const atPort=(x,z,tree)=>x>=-971 && x<=-849 && z<(tree?46.8:42)
  function railway(x,z){
    if(x < -1185 || x>1605 || (x>-503 && x<1400)) return Infinity
    return z-route(-x).z
  }
  function reserved(x,z,d,tree){
    if(onPath(x,z,tree?2.7:.075)||wildReserve(x,z,tree?3:.05))return true
    if(!tree&&grassMode.value!==0&&x>=-968&&x<=-890&&z>=74&&z<=126)return Math.abs(d)<2.75||verge(x,z,d)===0
    const gravel=x< -904&&x> -958&&z>117.3&&z<121
    if(atPort(x,z,tree) || (!(gravel&&!tree) && isVillageLot(x,z,tree?4:0)))return true
    if((x-199)**2+(z-91)**2<38*38)return true
    if(Math.abs(d)<(tree?23:2.77))return true
    if(Math.abs(x+901)<3 && d>-17 && d<23)return true
    return x<-902 && x>-956 && d>0 && d<10
  }

  // Radial occlusion follows the ground triangles even on steep slopes.
  const shade=new Uint8Array(2048*2048)
  function placeShade(x,z,r){
    const cx=1023.5+.5*x,cz=1023.5+.5*z
    for(let i=Math.floor(cx-r);i<=cx+r;i++)for(let j=Math.floor(cz-r);j<=cz+r;j++){
      const f=1-((cx-i)**2+(cz-j)**2)/(r*r)
      if(f<=0||i<0||i>2047||j<0||j>2047) continue
      const ix=i+j*2048
      shade[ix]+=Math.round((255-shade[ix])*f*f*.93)
    }
  }
  const forest=[]
  const treeTones=[0xf7ffe3,0xeeffe8,0xffffff,0xe3fff4,0xdbecf3,0xd3e1f7,0xffeda8].map(rgb)
  // Bands of broken woodland punctuated by groves and open lawns.
  const r=randomGenerator(196507)
  for(let a=-2012;a<2012;a+=5.72)for(let b=-1810;b<2012;b+=5.72){
    const x=a+4.7*r(),z=b+4.7*r()
    const y=terrainHeight(x,z,gradient)
    if(y<3.25||y>182||gradient.slope>.81)continue
    const d=railway(x,z)
    if(reserved(x,z,d,true))continue
    const standShape=relief(x*.018,z*.017)+.44*relief(x*.052,z*.046)+.24*relief(x*.118,z*.087)
    const mountain=THREE.MathUtils.smoothstep(y,48,122)
    const inland=THREE.MathUtils.smoothstep(z,122,234)
    let density=.39+.56*standShape+.17*inland
    if(x>-970&&x< -850&&z<54)density=.48
    if(d< -18 && z>-205 && x<0)density*=.29
    if(r()>density*(1-THREE.MathUtils.smoothstep(y,133,177)))continue
    const fall=relief(x*.034+80,z*.032)
    const evergreen=r()<mountain*(.72+fall*.24)
    const dice=r()*.74+.13+.20*fall
    const kind=evergreen?1:((d< -18||x>500) && r()<.42+.32*fall)?4:
      dice<.35?0:dice<.53?2:dice<.80?3:5
    const size=(.67+r()*.57)*(.86+Math.min(y*.014,.14))*(.97+standShape*.1)
    const p=sample(x,y-.025,z,size*(.85+.38*r()),size,choose(treeTones,r),.81+r()*.35,r)
    p.species=kind
    forest.push(p)
    placeShade(x,z,p.size*[2.4,1.8,2.98,2.1,2.35,1.76][kind])
  }
  const thickets=[]
  for(let a=-1760;a< -470;a+=2.8)for(let b=-35;b<530;b+=2.8){
    const x=a+2.79*r(),z=b+2.79*r()
    const y=terrainHeight(x,z,gradient)
    if(y<4.6||y>168 || gradient.slope>2.54)continue
    if(reserved(x,z,railway(x,z),false))continue
    const density=Math.sin(.119*x-.082*z)+.9*Math.cos(.24*x+.11*z)+.48*Math.cos(.61*z-.37*x)
    const ridge=gradient.slope>.56
    const quay=x>-1000&&x< -785&&z>=48&&z<72&&Math.abs(railway(x,z))>10
    if(!ridge && !quay && density<1.9) continue
    if(r()> (quay?.52:ridge?.47+.44*density:.22))continue
    const span=(ridge?.73:1.)+1.45*r()
    const angle=Math.atan2(-gradient.dx,-gradient.dz)
    const p=sample(x,y,z,span,span*Math.max(.61,gradient.slope),choose(treeTones,r),.86+.37*r(),r)
    p.cs=Math.cos(angle);p.sn=Math.sin(angle)
    thickets.push(p)
    placeShade(x,z,.97*span)
  }
  // Root smaller, trailing plants in the sheltered cracks beside the stairs.
  for(let i=0;i<3600;i++){
    const x=-951+105*r(),z=122+53*r()
    const y=terrainHeight(x,z,gradient)
    if(gradient.slope<.59 || onPath(x,z,.84) || isVillageLot(x,z,1))continue
    const patch=relief(x*.143,z*.23)+relief(x*.26,z*.31)*.46
    if(patch<.24)continue
    const size=.38+r()*.68
    const p=sample(x,y,z,size,size*Math.min(1.15,gradient.slope),choose(treeTones,r),.81+.27*r(),r)
    const turn=Math.atan2(-gradient.dx,-gradient.dz)
    p.cs=Math.cos(turn);p.sn=Math.sin(turn)
    thickets.push(p)
  }
  const tex=new THREE.DataTexture(shade,2048,2048,THREE.RedFormat)
  tex.minFilter=tex.magFilter=THREE.LinearFilter
  tex.needsUpdate=true
  scene.userData.canopyShade=tex

  const {near,far}=createCanopy(scene,clock,stand)
  const creeper=climbingLeaves(clock,atlas)
  const ivy=stand(scene,groundCover(),creeper,7600)
  const rng=randomGenerator(637)
  const reeds=brushMap(randomGenerator(4732))
  const swale=meadowLight(clock,'blade',13)
  const grass=stand(scene,rushes(rng,plantMesh),swale,6400)
  const silk=stand(scene,rushes(rng,plantMesh,1),swale,4900)
  const blades=meadowLight(clock,'brush',61,reeds)
  const middle=[0,1].map(i=>stand(scene,brushGeometry(i),blades,i?4700:12500))
  const distant=stand(scene,brushGeometry(false),meadowLight(clock,'far',127,reeds),6100)
  const petal=meadowLight(clock,'flower',23)
  const daisy=stand(scene,flowersGeometry(rng),petal,780)
  const [oats,grain]=oatGeometry(rng).map(g=>stand(scene,g,petal,1080))
  const blue=stand(scene,summerFlowers(false),petal,65)
  const violet=stand(scene,summerFlowers(true),petal,100)
  const smallBlue=stand(scene,summerFlowers(false,true),petal,120)
  const smallViolet=stand(scene,summerFlowers(true,true),petal,120)
  const fern=stand(scene,ferns(rng,plantMesh),meadowLight(clock,'fern',24),440)
  const flecks=stand(scene,smallDaisies(plantMesh),petal,2200)
  // Each band starts before its predecessor fades. Keep one camera
  // update's travel in reserve and include the diagonal of a half tile.
  const capRange=110, hillRange=48, leafRange=19, petalRange=26.2
  const caps=meadowLight(clock,'caps',capRange)
  const dots=stand(scene,fleurets(plantMesh),caps,1950)
  const farDots=stand(scene,fleurets(plantMesh,true),caps,5400)
  // At long range use the canopy shade already baked into each cluster.
  farDots.mesh.receiveShadow=false
  const hill=stand(scene,hillTuft(plantMesh),meadowLight(clock,'hill',hillRange),3300)
  const quill=meadowLight(clock,'wisp',leafRange)
  const lean=[517,378].map(n=>stand(scene,wisps(n,plantMesh),quill,4200))
  const skim=[517,378].map(n=>stand(scene,wisps(n,plantMesh,true),quill,3200))
  // These are fully opaque. Fill the depth buffer before shading the
  // hillside concealed behind the nearest blades and broad petals.
  for(const t of [...lean,daisy,oats,blue,violet])t.mesh.renderOrder=-1
  const velvet=makeVelvet(scene,clock,(x,z)=>{
    const d=railway(x,z)
    return reserved(x,z,d,false)?0:verge(x,z,d)
  })
  const low=[flecks,dots,farDots,hill,...lean,...skim,grass,silk,daisy,oats,grain,blue,violet,smallBlue,smallViolet,fern]
  // Hue is coherent across a patch. A ridge has warm straw tips while
  // the littoral shade and the hollows behind houses stay cool.
  const fresh=[0x568764,0x789a51,0x90b84f,0xacbf4c,0xc0ce63,0xe2d578].map(rgb)
  const tones=[0x407949,0x649748,0x84ac51,0x9fbc55,0xbdc55f,0xdfcf72].map(rgb)
  const petals=[0xffecde,0xffbc5b,0xffdd83,0xffb3ac,0xffe9fe,0xfff6da].map(rgb)
  const white=rgb(0xfff8f4),blush=rgb(0xe3adfb),pink=rgb(0xf6b4cc)
  const cache=new Map()
  function tile(a,b,detail){
    const x0=a*10,z0=b*10
    const seed=(Math.imul(a,73856093)^Math.imul(b,19349663))>>>0
    const local=randomGenerator(seed+(detail===2?8124:detail?1083:5264))
    const entries=[]
    const mode=grassMode.value
    const leaves=randomGenerator(seed^8374)
    const scatter=randomGenerator(seed^661092)
    const n=mode?(detail===2?7:23):detail===2?5:detail?32:14
    if(terrainHeight(x0+5,z0+5)<0 && terrainHeight(x0,z0)<0 && terrainHeight(x0+10,z0)<0 &&
       terrainHeight(x0,z0+10)<0 && terrainHeight(x0+10,z0+10)<0)return entries
    for(let i=0;i<n;i++)for(let j=0;j<n;j++){
      const x=x0+(i+local())*10/n, z=z0+(j+local())*10/n
      const y=terrainHeight(x,z,gradient)
      if(y<2.25+1.41*local()||y>162+19*local()||gradient.slope>.58+.27*local())continue
      const d=railway(x,z)
      if(reserved(x,z,d,false))continue
      const cover=(shade[(1024+(x*.5)|0)+2048*(1024+(z*.5)|0)]||0)/255
      if(detail===2&&mode){
        // Use the same flower banks as the foreground. The cheaper tier
        // only samples those banks, not the full set of individual plants.
        const bank=relief(.13*x+31,.15*z-79)+.46*relief(.35*x+31,.56*z)
        const bloom=THREE.MathUtils.smoothstep(bank,-.25,.62)
        const margin=verge(x,z,d)
        if(mode===3){
          const c=fresh[Math.floor(1.5+2*bloom+scatter())]
          put(hill,1.23+.58*scatter(),margin*(.72+.45*scatter()),c,(1.-.52*cover)*.97)
        }
        if(scatter()<(mode===3?.072+.86*bloom:.35*bloom)*(1.-.93*cover)){
          const c=scatter()<.78?white:choose(petals,scatter)
          put(dots,.91+.44*scatter(),margin*(.96+.43*scatter()),c,(1.-.58*cover)*(.88+.2*scatter()))
        }
        continue
      }
      const hollow=relief(x*.046+130,z*.078)+.36*relief(x*.21,z*.24)
      const reef=relief(x*.082,z*.157)+.49*relief(.265*x,.28*z)
      const pasture=THREE.MathUtils.clamp(.53+.34*hollow-.38*cover,.0,.999)
      const tint=tones[Math.floor(5*pasture+local())]
      const hedgerow=(Math.abs(d)<5.7&&Math.abs(d)>3.35)
      const light=1.-.54*cover
      const lum=light*(.89+.16*local())
      const size=.78+.39*local()
      const border=mode?verge(x,z,d):1
      const h=(.66+.4*pasture+.15*reef)*(.87+local()*.37)*border
      function put(set,scale,height,c,brightness=lum){
        const p=sample(x,y-.025,z,scale,height,c,brightness,local)
        p.set=set
        entries.push(p)
      }
      if(detail===2){
        put(distant,2.25*size,h*.96,tint,lum)
        continue
      }
      if(!detail){
        const plume=hollow>.45 && local()<.32
        put(middle[+plume],size*1.26,h*(plume?1.38:1.1),tint,lum*1.02)
        continue
      }
      if(!mode)put(reef>.16?silk:grass,size,h,tint,lum*1.02)
      else {
        const line=mode===3?.985:mode===2?.49:.29
        const leafColor=fresh[Math.floor(4.6*pasture+leaves())]
        const p=sample(x,y-.021,z,size*1.12,h*(1.05+reef*.11),leafColor,lum*1.02,leaves)
        const pick=leaves()
        if(mode===3&&pick<.011&&cover<.22&&reef>-.44){
          // A few sunlit ears in the open gaps between the oat banks.
          p.set=oats;p.height=.94*border+.26*h;p.size*=1.07;p.lum*=1.12;p.c=white
          entries.push(p)
        }else if(pick<line){p.set=lean[+(reef>.04)];entries.push(p)}
      }
      const vergeFlowers=mode&&x<-901&&x>-956&&d>8.18&&d<10.16&&border>.48
      if(vergeFlowers&&reef>-.13&&local()<.25){
         put(blue,size*.81,size*border*.87,white,.77*lum);continue
      }
      if((cover>.31 && local()<.108*cover)||(x< -853&&x> -937&&z>118&&z<179&&onPath(x,z,1.16)&&local()<.12)){
        put(fern,size*1.08,size*1.12,white,lum)
        continue
      }
      const bank=relief(.13*x+31,.15*z-79)+.46*relief(.35*x+31,.56*z)
      const field=Math.abs(d)<22
      const bloom=THREE.MathUtils.smoothstep(bank,-.16,.77)*(1.-.85*cover)
      const chance=(mode?(.021+.205*bloom)*(field?1.82:1.21):(.020+.122*bloom)*(field?1.77:.93))
      const flower=local()
      if(flower<chance){
        const c=reef<.10||local()<.41 ? white:choose(petals,local)
        put(daisy,(mode===3?.97:.90)*size,.13+.84*h,c,lum)
      } else if(flower>1.-.13*THREE.MathUtils.smoothstep(hollow,.14,.83))put(oats,size*1.18,h*1.09,white,lum*.94)
      // An independent stream keeps the existing flowers, lupines and
      // hydrangeas in place. Fill out the banks without carpeting the gaps.
      if(mode===3&&flower>=chance&&scatter()<(.018+.135*bloom)*(field?1.34:1)){
        const c=scatter()<.74?white:choose(petals,scatter)
        const p=sample(x,y-.025,z,size*(.74+.2*scatter()),.12+h*(.6+.32*scatter()),c,lum,scatter)
        p.set=daisy
        entries.push(p)
      }
      const patch=relief(x*.14,z*.16+143)
      const shrub=(hedgerow&&patch>.03)||cover>.27||gradient.slope>.5
      if(local()<(shrub?.032:.0009+(patch>.58?.012:0))){
        const hydrangea=hedgerow || patch>.65 || cover>.38
        const c=local()<.27 ? (hydrangea?blush:pink) : white
        put(hydrangea?blue:violet,size*.89,size*(shrub?.88:.75),c,lum*(mode?.79:.98))
      }
    }
    return entries
  }
  let aspect=-1
  const pos=new THREE.Vector3(Infinity,0,0), treePos=pos.clone(), dir=new THREE.Vector3(), before=dir.clone()
  const herbDir=dir.clone()
  let previous=-1
  return (camera,dusk)=>{
    const eye=camera.position,mode=grassMode.value
    if(mode!==previous){cache.clear();previous=mode;pos.x=Infinity}
    velvet(eye,dusk)
    camera.getWorldDirection(dir)
    // A padded cone leaves room for the flying camera to move and turn
    // before the next buffer update. Shadow-casting trees are kept all round.
    const lens=Math.atan(Math.tan(.00872665*camera.fov)*Math.hypot(1,camera.aspect))
    const cone=Math.cos(lens+.21)
    if(Math.abs(lens-aspect)>.075){aspect=lens;pos.x=Infinity;treePos.x=Infinity}
    // Camera-local padded planes preserve the canopy casting shadows in
    // from the side. No hard roll-off within the visible cone.
    const e=camera.matrixWorld.elements
    const yTan=Math.tan(.00872665*camera.fov+.167),xTan=Math.tan(Math.min(1.553,Math.atan(Math.tan(.00872665*camera.fov)*camera.aspect)+.167))
    function outside(x,y,z,dot,margin){
      const z0=Math.max(dot,0)
      return Math.abs(x*e[0]+y*e[1]+z*e[2])>z0*xTan+margin ||
             Math.abs(x*e[4]+y*e[5]+z*e[6])>z0*yTan+margin
    }
    if(treePos.distanceToSquared(eye)>42||dir.dot(before)<.983){
      treePos.copy(eye);before.copy(dir)
      for(const t of [...near,...far]) t.clear()
      ivy.clear()
      for(const p of thickets){
        const x=p.x-eye.x, z=p.z-eye.z, y=p.y-eye.y
        const d=x*x+y*y+z*z
        const dot=x*dir.x+y*dir.y+z*dir.z
        if(d<440*440 && dot>Math.sqrt(d)*cone-19&&!outside(x,y,z,dot,21)) ivy.add(p)
      }
      ivy.commit()
      for(const p of forest){
        const x=p.x-eye.x, z=p.z-eye.z, y=p.y+4-eye.y
        const d=x*x+y*y+z*z
        if(d>880*880)continue
        const dot=x*dir.x+y*dir.y+z*dir.z
        if(d<66*66){
          if(dot> -25&&!outside(x,y,z,dot,27))near[p.species].add(p)
        }else if(dot>Math.sqrt(d)*cone-16&&!outside(x,y,z,dot,20))far[p.species].add(p)
      }
      for(const t of [...near,...far]) t.commit()
    }
    if(pos.distanceToSquared(eye)<2 && dir.dot(herbDir)>.986)return
    herbDir.copy(dir)
    pos.copy(eye)
    for(const set of [...middle,...low,distant])set.clear()
    const cx=Math.floor(eye.x/10),cz=Math.floor(eye.z/10)
    for(const key of cache.keys()){
      const record=cache.get(key)
      const limit=record.detail===2?(mode?13:19):record.detail?4:10
      if(Math.abs(record.a-cx)>limit || Math.abs(record.b-cz)>limit)cache.delete(key)
    }
    const outer=mode===3?capRange+9:mode?64:138
    const reach=Math.ceil(outer/10)
    for(let a=cx-reach;a<=cx+reach;a++)for(let b=cz-reach;b<=cz+reach;b++){
      const dist=Math.sqrt((eye.x-a*10-5)**2+(eye.z-b*10-5)**2)
      if(dist>outer)continue
      const h=terrainHeight(a*10+5,b*10+5)
      if(Math.abs(eye.y-h)>(mode?outer+8:183)||h< -15) continue
      const facing=(a*10+5-eye.x)*dir.x+(b*10+5-eye.z)*dir.z+(h-eye.y)*dir.y
      if(facing<dist*cone-23)continue
      if(mode&&outside(a*10+5-eye.x,h-eye.y,b*10+5-eye.z,facing,24))continue
      for(let detail=mode?1:dist>71?2:0;detail<=2;detail++){
        if(detail===1&&(dist>(mode===3?petalRange+9:33)||Math.abs(eye.y-h)>42))continue
        if(!mode&&detail===2&&dist<17&&Math.abs(eye.y-h)<10)continue
        const key=((a+2048)*4096+b)*3+detail
        let record=cache.get(key)
        if(record===undefined){
          record={a,b,detail,plants:tile(a,b,detail)}
          cache.set(key,record)
        }
        for(const p of record.plants){
          const x=p.x-eye.x, y=p.y-eye.y, z=p.z-eye.z
          const d=x*x+y*y+z*z
          if(mode&&p.set===hill&&d>(hillRange+1.5)**2)continue
          if(mode&&detail===1&&d>(mode===3?petalRange+1.5:24.6)**2)continue
          const dot=x*dir.x+y*dir.y+z*dir.z
          if(dot<Math.sqrt(d)*cone-2.7)continue
          if(mode&&outside(x,y,z,dot,3.7))continue
          if(mode&&detail===2){
            if(p.set===hill){
              if(d>6.5**2)hill.add(p)
            }else if(d<((mode===3?capRange:55)+1.5)**2&&d>10.5**2){
              if(d>(34+8*Math.abs(p.sn))**2)farDots.add(p)
              else dots.add(p)
            }
            continue
          }
          if(mode&&p.set===oats&&d>(9+3*Math.abs(p.sn))**2){
            grain.add(p)
            continue
          }
          if(mode&&(p.set===blue||p.set===violet)&&d>(8.5+Math.abs(p.sn)*3.5)**2){
            (p.set===blue?smallBlue:smallViolet).add(p)
            continue
          }
          if(mode&&p.set===daisy&&d>(6.7+Math.abs(p.cs)*2.6)**2){
            flecks.add(p)
            continue
          }
          if(mode&&(p.set===lean[0]||p.set===lean[1])){
            if(mode===3&&d>(7.3+1.9*Math.abs(p.cs))**2){
              if(d<(leafRange+1.5)**2)skim[+(p.set===lean[1])].add(p)
            }else if(mode===3||d<(mode===2?13:9)**2)p.set.add(p)
            continue
          }
          if(mode||(detail===2 ? d<129**2 : (detail?((p.set===grass||p.set===silk)?d<14.8**2:d<25.8**2):d<63**2)))p.set.add(p)
        }
      }
    }
    for(const set of [...middle,...low,distant])set.commit()
  }
}

function roughRock(seed) {
  const random = randomGenerator(seed);
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  const cache = new Map();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const key = [x, y, z].map((v) => v.toFixed(5)).join(',');
    if (!cache.has(key)) cache.set(key, 0.83 + 0.32 * random());
    const scale = cache.get(key);
    p.setXYZ(i, x * scale, y * scale, z * scale);
  }
  g.computeVertexNormals();
  return g;
}

function architecture(scene, station) {
  const cream = new THREE.MeshStandardMaterial({ color: 0xfaf8e7, roughness: 0.92 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc35538, roughness: 0.73 });
  const base = new THREE.MeshStandardMaterial({ color: 0x91836f, roughness: 1 });
  const roof = new THREE.MeshStandardMaterial({ color: 0x244b56, roughness: 0.86 });
  const green = new THREE.MeshStandardMaterial({ color: 0x335044, roughness: 0.78 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x71959b, metalness: 0.25, roughness: 0.24 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x26343b, roughness: 0.89 });

  function mesh(group, geometry, material, x, y, z, cast = true) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.castShadow = cast;
    part.receiveShadow = true;
    group.add(part);
    return part;
  }
  const box = (group, material, x, y, z, w, h, d) => mesh(group, new THREE.BoxGeometry(w, h, d), material, x, y, z);

  const buildings = [];
  function batchParts(group) {
    const builders = new Map();
    for (const part of group.children) {
      if (!builders.has(part.material)) builders.set(part.material, partBuilder());
      builders.get(part.material).add(part.geometry, part.position, part.quaternion, part.scale, rgb(0xffffff));
      part.geometry.dispose();
    }
    group.clear();
    for (const [material, builder] of builders) mesh(group, builder.geometry(), material, 0, 0, 0);
  }

  if (station) {
    const house = new THREE.Group();
    house.position.set(station.x, station.y, station.z);
    house.rotation.y = station.angle;
    scene.add(house);
    buildings.push(house);
    box(house, base, 0, -0.82, 0, 12.8, 2.49, 8.2);
    box(house, cream, 0, 2.25, 0, 11.5, 3.8, 6.2);
    box(house, green, 0, 0.70, 0, 11.67, 0.48, 6.32);
    const roofShape = new THREE.Shape();
    roofShape.moveTo(-3.6, 0);
    roofShape.lineTo(3.6, 0);
    roofShape.lineTo(0, 2.15);
    roofShape.lineTo(-3.6, 0);
    const gable = new THREE.ExtrudeGeometry(roofShape, { depth: 12.15, bevelEnabled: false });
    gable.translate(0, 0, -6.075).rotateY(Math.PI / 2);
    mesh(house, gable, roof, 0, 4.04, 0);
    box(house, red, -3.65, 5.63, -0.91, 0.78, 2.43, 0.78);
    box(house, dark, -3.65, 6.88, -0.91, 0.94, 0.15, 0.94);
    for (const side of [-1, 1]) {
      for (const x of [-3.65, 0, 3.65]) {
        const isDoor = x === 0;
        const y = isDoor ? 1.67 : 2.49;
        const w = isDoor ? 0.98 : 1.3;
        const h = isDoor ? 2.45 : 1.32;
        box(house, green, x, y, side * 3.13, w + 0.21, h + 0.18, 0.17);
        box(house, isDoor ? dark : glass, x, y, side * 3.24, w, h, 0.05);
        if (!isDoor) {
          box(house, cream, x, y, side * 3.28, 0.063, h, 0.045);
          box(house, cream, x, y, side * 3.28, w, 0.063, 0.045);
        }
      }
    }
    box(house, green, 0, 3.43, -4.09, 8.7, 0.13, 2.03).rotation.x = -0.1;
    for (const x of [-4.15, 4.15]) box(house, green, x, 1.89, -4.97, 0.15, 3.04, 0.15);
    for (const side of [-1, 1]) {
      box(house, glass, side * 5.81, 2.40, 0, 0.13, 1.14, 1.58);
      box(house, green, side * 5.91, 1.77, 0, 0.28, 0.11, 1.78);
    }
  }
  buildings.forEach(batchParts);
}

function sailboat(scene) {
  const group = new THREE.Group();
  const hullMat = new THREE.MeshStandardMaterial({ color: 0x243c42, roughness: 0.73, side: THREE.DoubleSide });
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xada188, roughness: 0.86, side: THREE.DoubleSide });
  const sailMat = new THREE.MeshStandardMaterial({ color: 0xfff8e5, emissive: 0xfff4d6, emissiveIntensity: 0.53, roughness: 0.91, side: THREE.DoubleSide });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x8a7d69, roughness: 0.75 });
  const vertices = [];
  const triangles = [];
  const deck = [];
  const shape = [
    [-3.65, 0.58, 0.32], [-2.90, 1.13, 0.46], [-0.93, 1.28, 0.58],
    [1.23, 1.04, 0.64], [2.80, 0.49, 0.78], [4.06, 0.025, 0.92],
  ];
  shape.forEach(([z, w, y], i) => {
    vertices.push(-w, y, z, -w * 0.66, -0.42, z, w * 0.66, -0.42, z, w, y, z);
    deck.push(-w, y, z, w, y, z);
    if (i === 0) return;
    for (let edge = 0; edge < 3; edge++) {
      const a = i * 4 + edge;
      triangles.push(a - 4, a, a - 3, a, a + 1, a - 3);
    }
  });
  triangles.push(0, 1, 3, 1, 2, 3);
  function mesh(points, indices, material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    group.add(new THREE.Mesh(g, material));
  }
  mesh(vertices, triangles, hullMat);
  mesh(deck, shape.slice(1).flatMap((_, i) => [2 * i, 2 * i + 2, 2 * i + 1, 2 * i + 2, 2 * i + 3, 2 * i + 1]), deckMat);
  mesh([
    0, 7.70, 0.35, 0, 1.66, 0.32, 0.03, 1.89, -2.88,
    0.26, 4.92, -0.91, 0.20, 2.0, -1.45, 0.10, 4.35, -1.42,
  ], [0, 1, 3, 0, 3, 5, 5, 3, 4, 5, 4, 2, 4, 1, 2, 3, 1, 4], sailMat);
  mesh([
    0, 5.99, 0.48, 0, 1.18, 3.46, -0.03, 1.18, 1.17, -0.29, 2.61, 1.75,
  ], [0, 1, 3, 0, 3, 2, 1, 2, 3], sailMat);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.053, 7.44, 8), mastMat);
  mast.position.set(0, 4.34, 0.37);
  group.add(mast);
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.89, 0.40, 1.57), deckMat);
  cabin.position.set(0, 0.77, -0.68);
  group.add(cabin);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 3.24, 6), mastMat);
  boom.rotation.x = Math.PI / 2 + 0.066;
  boom.position.set(0, 1.7, -1.29);
  group.add(boom);
  const fleet = [[-30, -166, 0.0, 1.25], [242, -505, 1.8, 0.98], [-728, -254, 1.24, 1.18]].map(
    ([x, z, phase, scale], i) => {
      const boat = i === 0 ? group : group.clone();
      boat.scale.setScalar(scale);
      boat.traverse(child => { if (child.isMesh) child.userData.reflect = true; });
      scene.add(boat);
      return { boat, x, z, phase };
    },
  );
  return time => {
    for (const { boat, x, z, phase } of fleet) {
      const angle = time * 0.012 + phase;
      boat.position.set(x + 72 * Math.sin(angle), 0.044 * Math.sin(time * 1.41 + phase), z + 28 * Math.cos(angle));
      boat.rotation.set(0.024 * Math.sin(time * 1.26 + phase), Math.atan2(72 * Math.cos(angle), -28 * Math.sin(angle)), -0.07 + 0.035 * Math.cos(time * 1.70 + phase));
    }
  };
}

export function buildScenery(scene, { route, tangent, right, terrainHeight }) {
  const rng = randomGenerator(61524), clock = { value: 0, wind:strength, breeze };
  const rocks = [[], []];
  const rockPalette = [0x6d7678, 0x646a75, 0xa19996, 0x8b8986, 0x736f74].map(rgb);
  const countryPoint = (s, side) => {
    const center = route(s), normal = right(s);
    const x = center.x + normal.x * side, z = center.z + normal.z * side;
    return { x, y: terrainHeight(x, z), z };
  };
  const admissible = (point, low = 0.42) => Number.isFinite(point.y) && point.y > low;
  const distort = (point, size, height = size) => ({
    ...point, angle: rng() * 6.283, sx: size, sz: size, sy: height,
  });
  const stationS = 930;
  const station = countryPoint(stationS, 16.5);
  const stationTangent = tangent(stationS);
  station.angle = Math.atan2(stationTangent.z, -stationTangent.x);
  const flora=vegetation(scene,clock,route,terrainHeight);
  const flutter=createSkippers(scene,terrainHeight,clock)

  for (let cluster = 0; cluster < 35; cluster++) {
    const x0 = -581 - 569 * rng();
    for (let j = 0; j < 11; j++) {
      const x = x0 + (rng() - 0.5) * 18;
      const z = shoreLine(x) + (rng() - 0.53) * 13;
      const y = terrainHeight(x, z);
      if (y>4.8 || y< -1.6 || (x> -972 && x< -848 && z<47)) continue;
      const size = 0.53 + Math.pow(rng(), 1.8) * 2.75;
      const rock = distort({ x, y: y - size * 0.23, z }, size * (1.37 + rng() * 0.63), size * (0.45 + rng() * 0.49));
      rock.pitch = (rng() - 0.5) * 0.46;
      rock.roll = (rng() - 0.5) * 0.66;
      rock.color = rockPalette[Math.floor(rng() * rockPalette.length)];
      rocks[j % 2].push(rock);
    }
  }
  const rockMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, flatShading: true });
  for (let i = 0; i < rocks.length; i++) {
    const mesh = instances(scene, roughRock(552 + 37 * i), rockMaterial, rocks[i]);
    if (mesh) mesh.castShadow = true;
  }

  const moveSailboat = sailboat(scene);

  architecture(scene, admissible(station, 2.0) ? station : null);
  return {
    update(time, camera, dusk, quality, wind = .82) {
      clock.value = time;
      clock.wind.value = wind;
      if(camera) { flora(camera,dusk); flutter(time,camera,dusk) }
      moveSailboat(time);
    },
  };
}
