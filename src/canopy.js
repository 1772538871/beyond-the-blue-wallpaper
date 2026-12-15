// Windward woods. One mesh per tree type, at two resolutions. The same
// scaffold grows the twigs and the low-detail crowns, so the outer forks
// and gaps are shared as the travelling camera crosses a detail boundary.
import * as T from './three.module.js'

function sequence(seed) {
  return () => ((seed = (Math.imul(1664525,seed)+1013904223) >>> 0) / 4294967296)
}

const v = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
const ray = (a,r,y) => v(r*Math.cos(a),y,r*Math.sin(a))
const pi = Math.PI, golden = pi*(3-Math.sqrt(5))

// Botanical cutouts include the little branching twigs and their negative
// spaces. Leave a transparent gutter around each brush, even on mipmaps.
function brushes() {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const c=canvas.getContext('2d'), rnd=sequence(45227)
  for(let id=0;id<16;id++){
    const pine=id%8>=4, distant=id>=8, broad=id%4<2
    const X=(id%4)*256, Y=768-(id>>2)*256
    c.save()
    c.translate(X,Y)
    function line(x,y,u,w,width,style){
      c.lineWidth=width
      c.strokeStyle=style
      c.beginPath(); c.moveTo(x,y); c.lineTo(u,w); c.stroke()
    }
    function petal(x,y,len,a,lum){
      if(x<6+len||x>250-len||y<6+len||y>250-len)return
      const side=pinch*(.65+.6*rnd())*len
      c.save();c.translate(x,y);c.rotate(a)
      const t=Math.max(.24,Math.min(1.13,lum))
      c.fillStyle='rgb('+Math.round(277*t-25)+','+Math.round(251*t)+','+Math.round(156*t+76)+')'
      c.beginPath()
      c.moveTo(-len,0)
      c.bezierCurveTo(-.53*len,-side,.36*len,-1.37*side,len,0)
      c.bezierCurveTo(.11*len,side,-.55*len,side,-len,0)
      c.fill()
      if(!pine && rnd()<.28)line(-.89*len,0,.8*len,0,.66,'rgba(237,252,207,.5)')
      c.restore()
    }
    const pinch=pine?.24:broad?.77:.57
    const num=distant?31:20
    for(let b=0;b<num;b++){
      const angle=b*golden+(rnd()-.5)*.43
      const size=.29+rnd()*.71
      const tx=128+Math.cos(angle)*size*104
      // Needled sprays hang from the spine. The far cutout retains the
      // triangular profile where individual scales become sub-pixel.
      const ty=126+Math.sin(angle)*size*(pine?75:88)+(pine?.47*(Math.abs(tx-128)-42):0)
      const mx=125+(tx-125)*.54+32*(rnd()-.5),my=128+(ty-128)*.48+23*(rnd()-.5)
      line(mx,my,tx,ty,1.27,'#887457')
      const light=.43+.48*rnd()
      const n=distant?16:10
      for(let i=0;i<n;i++){
        const f=(i+rnd())/(n-.2),side=i%2?-1:1
        const x=mx+(tx-mx)*f,y=my+(ty-my)*f
        const a=pine?.56*side+1.01*rnd()+.43:angle+side*(.41+1.12*rnd())
        const L=9+rnd()*28
        const ex=x+Math.cos(a)*L,ey=y+Math.sin(a)*L
        if(ex<=10||ey<=10||ex>=246||ey>=246)continue
        line(x,y,ex,ey,.64,'#b2ac78')
        const mult=pine?10:6
        for(let j=0;j<mult;j++){
          const t=(j+rnd())/mult
          const m=(.54+.51*rnd())*(pine?13:broad?10.4:11.8)
          const rot=a+(.39+rnd()*.86)*(j%2?1:-1)
          petal(x+(ex-x)*t+Math.cos(rot)*m*.6,y+(ey-y)*t+Math.sin(rot)*m*.6,
                m,rot,light+.11*f+.09*t+(rnd()-.5)*.45+(108-y)*.0009)
        }
      }
    }
    c.restore()
  }
  // A small opaque chip at the atlas origin supplies the bark.
  c.fillStyle='white';c.fillRect(0,1012,12,12)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.NoColorSpace
  return texture
}

// stem height / crown radius / crown start / number of scaffolds / trunk bend
const habits=[
  [5.94,2.29,1.45,12,.53], [8.45,1.46,2.11,15,.16],
  [5.37,2.92,1.16,13,1.16],[7.06,1.68,2.3,10,.68],
  [6.22,2.15,2.14,11,1.74],[7.64,1.37,1.45,12,.3]
]

function specimen(kind,full){
  const [H,R,base,count,lean]=habits[kind]
  const pine=kind===1||kind===4
  const shape=sequence(45627+kind*788), detail=sequence(1080+kind*2533)
  const P=[],C=[],U=[],N=[],I=[],Bill=[]
  function point(p,n,color,u=.005,w=.005,bx=0,by=0){
    P.push(p.x,p.y,p.z);N.push(n.x,n.y,n.z)
    C.push(color.r,color.g,color.b);U.push(u,w)
    if(!full)Bill.push(bx,by)
  }
  const bark=new T.Color([0x746150,0x684f3e,0x836c54,0x93826b,0x795a46,0x928573][kind])
  function stem(a,b,ra,rb,sides,light=1){
    const offset=P.length/3, axis=b.clone().sub(a).normalize()
    const A=axis.clone().cross(v(0,0,1)).normalize(),B=axis.clone().cross(A)
    for(let i=0;i<sides;i++){
      const phi=2*pi*i/sides
      const n=A.clone().multiplyScalar(Math.cos(phi)).addScaledVector(B,Math.sin(phi))
      const color=bark.clone().multiplyScalar((.78+.29*detail())*light)
      point(a.clone().addScaledVector(n,ra),n,color)
      point(b.clone().addScaledVector(n,rb),n,color)
      const j=offset+i*2,k=offset+((i+1)%sides)*2
      I.push(j,k,j+1,j+1,k,k+1)
    }
  }
  const rootTint=new T.Color(pine?0x18515a:0x205a4d)
  const topTint=new T.Color([0x90be51,0x62a665,0x9fc562,0x86c75f,0x7caf63,0xa4c763][kind])
  function leaf(p,w,h,az,tilt,normal,lum){
    const off=P.length/3
    const U=ray(az,1,0), V=ray(az+pi*.5,Math.sin(tilt),Math.cos(tilt))
    const id=Math.floor(detail()*4)+(pine?4:0)+(full?0:8)
    const flip=detail()<.5
    const shade=rootTint.clone().lerp(topTint,Math.min(.98,Math.max(.025,(p.y-base)/(H-base)*.75)))
    const fold=U.clone().cross(V).multiplyScalar(.15*w)
    for(let j=0;j<(full?5:4);j++){
      const u=j===4?.5:j%2,f=j===4?.5:j>>1
      const D=U.clone().multiplyScalar(u-.5).addScaledVector(V,f-.5)
      const pos=p.clone().addScaledVector(U,(u-.5)*w).addScaledVector(V,(f-.5)*h)
      if(j===4)pos.add(fold)
      const n=normal.clone().addScaledVector(D,full?1.88:.82).normalize()
      const col=shade.clone().multiplyScalar(lum*(.47+.99*f))
      if(f)col.lerp(topTint,.23*f)
      point(full?pos:p,n,col,(id%4+.018+(flip?1-u:u)*.964)*.25,((id>>2)+.018+f*.964)*.25,(u-.5)*w,(f-.5)*h)
    }
    if(full){
      for(const [a,b] of [[0,1],[1,3],[3,2],[2,0]])I.push(off+a,off+b,off+4)
    }else I.push(off,off+1,off+2,off+1,off+3,off+2)
  }
  const axisAt=y=>{
    const f=y/H
    return v(lean*(f+.17*Math.sin(8.4*f)),y,.21*Math.sin((6+kind)*f)*Math.min(1,f*3))
  }
  const trunkY=[-.78,.15,.56,base,(base+H)*.5,H]
  const stemAt=y=>{
    let k=1
    while(k<5&&y>trunkY[k])k++
    return axisAt(trunkY[k-1]).lerp(axisAt(trunkY[k]),(y-trunkY[k-1])/(trunkY[k]-trunkY[k-1]))
  }
  const radius=[.235,.183,.298,.174,.25,.162][kind]
  if(full){
    const z=trunkY
    const widths=[1.7,1.26,1,.84,.42,.038]
    for(let i=1;i<z.length;i++)stem(stemAt(z[i-1]),stemAt(z[i]),radius*widths[i-1],radius*widths[i],i<4?7:5)
    for(let i=0;i<6;i++)stem(stemAt(.26),ray(i*golden,.51+detail()*.43,-.26),radius*.75,.045,4)
  }else stem(v(0,-.64,0),stemAt(H*.88),radius,.03,3)
  for(let i=0;i<count;i++){
    const f=i/(count-1)
    const a=golden*i+shape()*.52+kind
    const taper=kind===1?1.-.94*f:kind===5?.55+.53*Math.sin((.08+.88*f)*pi):Math.sqrt(1.-f*f)
    const r=R*taper*(.66+.4*shape())
    const y=base+(H-base)*f
    const climb=kind===1?-.08:kind===4?.58:kind===5?.29:.42
    const top=Math.min(H+.09,y+(H-y)*(climb+(.48-shape())*(kind===1?.073:.28)))
    const A=stemAt(pine?y:base+(y-base)*.66)
    const B=stemAt(Math.max(top*.9,y)).add(ray(a,r,0)); B.y=top
    const M=A.clone().lerp(B,.49).add(ray(a+pi*.5,(shape()-.5)*.44,-.106*r))
    const thick=radius*(.46-.29*f)*(pine?.65:1)
    if(full){stem(A,M,thick,thick*.64,4);stem(M,B,thick*.67,.018,3)}
    const size=(kind===1?2.64-1.69*f:kind===2?2.9:kind===5?1.98:kind===4?2.35:kind===3?2.1:2.66)*(.85+.26*shape())
    const normal=ray(a,.64,.32+f*.54).normalize()
    const tone=(.8+shape()*.39)*(kind===1?1.19:1)
    if(!full){
      leaf(B,size*1.54,size*(pine?1.33:1.5),a,.45,normal,tone)
      if(kind===1&&i===count-1)leaf(B.clone().add(v(0,.26,0)),size*.76,size*2.19,a,.45,normal,tone)
      continue
    }
    if(kind===1){
      // The fir has one continuous skirt of needles following the trunk.
      // Several irregular, down-curved boughs break its outer profile.
      const brim=A.clone().lerp(B,.52)
      leaf(brim,size*1.10,size*.88,a+pi*.5,-.20,normal,tone*.92)
      leaf(brim,size*.89,size*.74,a+pi*.43,.87,normal,tone)
      leaf(B,size*.98,size*.62,a+pi*.48,.62,normal,tone)
      leaf(B,size*.88,size*.68,a-.23,-.16,normal,tone)
      if(i===count-1)for(let k=0;k<2;k++)leaf(B.clone().add(v(0,.27,0)),size*.72,size*2.18,k*pi*.5,.08,normal,tone)
      continue
    }
    for(let j=0;j<3;j++){
      const fork=a+(j===0?0:(j%2?-1:1)*(1.28+detail()*1.22))
      const tip=B.clone().add(ray(fork,size*(j?.16+detail()*.22:.08),size*(j===0?.24:detail()*.35-.23)))
      const center=tip.clone().add(v(0,.1,0))
      stem(B.clone().lerp(M,.22),tip,.026,.009,3)
      const up=normal.clone().addScaledVector(ray(fork,.72,0),.8).normalize()
      const w=size*(j===0?.96:.62+detail()*.24),h=w*(pine?.79:.96)
      for(let k=0;k<2;k++)leaf(center,w,h,fork+pi*.5*k+detail()*.34,k===0?.58+detail()*.74:-.48*detail(),up,tone*(.86+detail()*.25))
    }
  }
  const mesh=new T.BufferGeometry()
  for(const [name,data,n] of [['position',P,3],['normal',N,3],['color',C,3],['uv',U,2]])mesh.setAttribute(name,new T.Float32BufferAttribute(data,n))
  if(!full)mesh.setAttribute('crownOffset',new T.Float32BufferAttribute(Bill,2))
  mesh.setIndex(I)
  return mesh
}

// A small tiling set of nested, broken ridges. Sampling this texture only
// on trunks keeps the leaf shader light in dense woodland.
function barkGrain(){
  const surface=document.createElement('canvas'),r=sequence(3826)
  surface.width=256;surface.height=512
  const c=surface.getContext('2d')
  c.fillStyle='#bdc2c9';c.fillRect(0,0,256,512)
  for(let i=0;i<1620;i++){
    const x=r()*256,y=r()*512,len=3+94*r()**2,w=1+11*r()**3
    const shade=r()
    c.fillStyle=shade<.49?'#7f756d':shade<.86?'#e1d2ba':'#61666c'
    c.globalAlpha=.12+.35*r()
    for(const du of [0,x>128?-256:256])for(const dv of [0,y>256?-512:512]){
      c.beginPath();c.moveTo(x+du,y+dv)
      c.lineTo(x+du+w,y+dv+len*.32)
      c.lineTo(x+du+w*.32,y+dv+len)
      c.lineTo(x+du-w*.13,y+dv+len*.46)
      c.fill()
    }
  }
  const tex=new T.CanvasTexture(surface)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  return tex
}

function canopyMaterials(clock){
  const map=brushes(),grain=barkGrain()
  const near=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true,map,alphaTest:.31})
  const far=near.clone()
  const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking,map,alphaTest:.31})
  function shade(s,distant,shadow){
    s.uniforms.woodTime=clock
    s.uniforms.woodWind=clock.wind
    if(clock.breeze)s.uniforms.woodGust=clock.breeze
    s.vertexShader=(distant?'attribute vec2 crownOffset;\n':'varying vec3 vTimber;\n')+
      'uniform float woodTime, woodWind; uniform sampler2D woodGust;\n'+s.vertexShader.replace(
      '#include <begin_vertex>', `
        #include <begin_vertex>
        vec3 treeBase=instanceMatrix[3].xyz;
        vec3 offset=mat3(instanceMatrix)*position;
        ${distant?'':'vTimber=position;'}
        float h=max(0.,position.y);
        vec2 plane=treeBase.xz+offset.xz;
        float gust=${clock.breeze?'texture2D(woodGust,(plane-vec2(6.,2.4)*woodTime)/128.).r':'.5+.25*sin(.74*woodTime-.23*plane.x)'};
        float tip=smoothstep(.011,.026,uv.x+uv.y);
        float bow=h*.025*sin(dot(treeBase.xz,vec2(.871,.621)));
        float windBend=.0031*h*h*(.23+1.47*gust);
        float flutter=.037*tip*sin(woodTime*3.6-dot(plane,vec2(2.27,-1.18))+h*4.07);
        vec2 gustWay=vec2(1.,.4)*(woodWind*(windBend+flutter)+bow);
        transformed.x+=dot(gustWay,normalize(instanceMatrix[0].xz));
        transformed.z+=dot(gustWay,normalize(instanceMatrix[2].xz));
        transformed.y+=flutter*.42*woodWind;
        ${distant?`
        // Only the tiny distant branch tips face the eye. Their centers,
        // individual depth, shading and silhouette stay in crown space.
        vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);
        vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
        vec3 billboard=right*crownOffset.x+up*crownOffset.y;
        transformed.x+=dot(billboard.xz,normalize(instanceMatrix[0].xz));
        transformed.y+=billboard.y;
        transformed.z+=dot(billboard.xz,normalize(instanceMatrix[2].xz));
        transformed*=1.-smoothstep(697.,880.,distance(treeBase,cameraPosition));
        `:''}
      `)
    if(shadow)return
    s.uniforms.grain={value:grain}
    s.fragmentShader=(distant?'':'varying vec3 vTimber;uniform sampler2D grain;\n')+s.fragmentShader.replace('#include <normal_fragment_begin>',
      T.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', 'if(vMapUv.y<.009 && vMapUv.x<.009) normal *= faceDirection;'))
      .replace('#include <alphatest_fragment>',`
        #include <alphatest_fragment>
        if(gl_FragCoord.w>.71&&fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))>smoothstep(.38,1.42,1./gl_FragCoord.w))discard;
        bool bark=vMapUv.y<.009&&vMapUv.x<.009;
        ${distant?'':`
        if(bark){
          vec2 cord=vec2(vTimber.x+vTimber.z*.72,vTimber.y+.27*vTimber.z);
          vec3 ridges=texture2D(grain,cord*vec2(.86,.79)).rgb;
          vec3 grain2=texture2D(grain,cord*vec2(2.34,1.47)+ridges.r*.07).rgb;
          diffuseColor.rgb*=max(vec3(.34),ridges*1.61+grain2*1.21-1.03);
          diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.52,.72,.68),diffuseColor.rgb,smoothstep(-.02,.94,vTimber.y));
        }
        `}
      `)
      .replace('#include <opaque_fragment>',`
        if(!bark){
          float leafBalance=dot(normal,vec3(viewMatrix[1].xyz))*.5+.5;
          // Cooler, denser underleaf shade. Sharper sunlit accents on
          // high foliage and a soft glimmer of transmitted light.
          vec3 indirect=reflectedLight.indirectDiffuse;
          vec3 sunlit=reflectedLight.directDiffuse;
          float facingSun=dot(normal,directionalLights[0].direction);
          float transmission=smoothstep(.60,.99,-dot(normalize(vViewPosition),directionalLights[0].direction));
          indirect*=mix(vec3(.41,.58,.83),vec3(.98,1.08,1.14),leafBalance);
          outgoingLight=indirect+sunlit*vec3(1.34,1.03,.76)+diffuseColor.rgb*(.11+leafBalance*.13);
          outgoingLight+=diffuseColor.rgb*vec3(1.,.97,.39)*(.09+.24*transmission)*smoothstep(.0,.9,-facingSun);
        }
        #include <opaque_fragment>
      `)
  }
  for(const m of [near,far,depth]){
    m.onBeforeCompile=s=>shade(s,m===far,m===depth)
    m.customProgramCacheKey=()=>m===depth?'wood-shadow':m===far?'grove-outer':'grove-inner'
  }
  return {near,far,depth}
}

export function createCanopy(scene,clock,stand){
  const mat=canopyMaterials(clock)
  const near=habits.map((_,i)=>stand(scene,specimen(i,true),mat.near,420,true))
  const far=habits.map((_,i)=>stand(scene,specimen(i,false),mat.far,8200))
  for(const t of near)if(t.mesh)t.mesh.customDepthMaterial=mat.depth
  return {near,far}
}
