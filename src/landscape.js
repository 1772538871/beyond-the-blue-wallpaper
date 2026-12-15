import {grassMode,grassFragment,yarn,trainWake,slipstream} from './lea.js'
import {breeze,strength} from './breeze.js'
import * as THREE from './three.module.js'
import { bridgeStart, bridgeEnd, pierStations, trackStart, trackEnd, routeOffset, tangent, islands, islandHeight, mainlandHeight, registerGround, relief } from './route.js'

const groundGrass = new THREE.Color(0x4a843f)
const sage = new THREE.Color(0xa3b750)
const forest = new THREE.Color(0x326b42)
const scree = new THREE.Color(0xcdbea2)
const limestone = new THREE.Color(0xffdbb7)
const shadedRock = new THREE.Color(0x78809c)
const firn = new THREE.Color(0xfafcff)
const islandForest = new THREE.Color(0x547d28)
const islandFern = new THREE.Color(0x95b752)
const islandStone = new THREE.Color(0x9d9990)
const islandCoast = new THREE.Color(0x8a8a77)
const farIsland = new THREE.Color(0x688781)
const beach = new THREE.Color(0xe4d6ab)
const wetsand = new THREE.Color(0x9c9175)
const depth = new THREE.Color(0x578580)
const earth = new THREE.Color(0xa8997a)
const shade = new THREE.Color()
const stone = new THREE.Color()
const clamp = THREE.MathUtils.clamp
const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b)
const cloudClock = {value: 0}
// Night weight (0 day/dusk, 1 deep night) for the maritime concrete shader.
const seaNight = {value: 0}
const canopyTexture = {value:null}

// Tiled, mipmapped relief. The first two channels encode local slope and
// concavity. The other two carry weathering and a mask for the mossy seams.
function rockRelief() {
  const n=512, mask=n-1
  const data=new Uint8Array(n*n*4)
  const heights=new Float32Array(n*n)
  const at=(u,v)=>(v&mask)*n+(u&mask)
  const hash=new Float32Array(336*336)
  for(let y=0;y<336;y++)for(let x=0;x<336;x++) hash[y*336+x]=relief(x,y)
  function octave(x,z,f) {
    const u=x*f/n, v=z*f/n, a=Math.floor(u), b=Math.floor(v)
    const s=u-a, t=v-b
    const x0=(a+f)%f, y0=(b+f)%f
    const x1=x0+1===f?0:x0+1, y1=y0+1===f?0:y0+1
    return (1-t)*((1-s)*hash[y0*336+x0]+s*hash[y0*336+x1])+
          t*((1-s)*hash[y1*336+x0]+s*hash[y1*336+x1])
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y)
    const f=octave(x,y,41)
    const u=x+5*octave(x,y,17)+f*2.2, v=y+6*octave(x+67,y,21)+1.6*f
    const a=octave(u,v,7), b=octave(u,v,16), c=octave(u,v,37)
    const d=octave(u,v,83), e=octave(u,v,172), h=octave(u,v,336)
    const vein=1.-smooth(.01,.17,Math.abs(a+.33*b+.11*c))
    heights[i]=Math.abs(a)*1.2+.74*Math.abs(b)+.42*c+.21*Math.abs(d)+.097*e+.056*h
                +.27*smooth(-.05,.05,b+.25*c)-vein*.31
    data[4*i+2]=clamp(142+58*a+44*b+46*c+47*d+34*e+26*h-81*vein,0,255)
    data[4*i+3]=clamp(130+115*f+97*c+56*e+59*h,0,255)
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=at(x,y)
    let occlusion=0, lighting=0
    for(let k=1;k<=8;k*=2){
      const a=heights[at(x-k,y-k)], b=heights[at(x+k,y+k)]
      const c=heights[at(x-k,y+k)], d=heights[at(x+k,y-k)]
      occlusion+=(a+b+c+d-4*heights[i])/(1+k)
      lighting+=(a-b+.42*(c-d))/(1+k)
    }
    data[4*i]=clamp(128+175*lighting,0,255)
    data[4*i+1]=clamp(128-180*occlusion,0,255)
  }
  const texture=new THREE.DataTexture(data,n,n)
  texture.generateMipmaps=true
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.magFilter=THREE.LinearFilter
  texture.minFilter=THREE.LinearMipMapLinearFilter
  texture.needsUpdate=true
  return texture
}
const strata={value:null}

function surfaceMaterial(parameters, contrast, scale, cloudShadows = false, maritime = false) {
  const material = new THREE.MeshStandardMaterial(parameters)
  material.onBeforeCompile = shader => {
    shader.uniforms.landscapeTime = cloudClock
    shader.uniforms.seaNight = seaNight
    if(cloudShadows) {
      shader.uniforms.canopyShade=canopyTexture
      shader.uniforms.strata=strata
      shader.uniforms.bayWind=breeze
      shader.uniforms.trainWake=trainWake
      shader.uniforms.grassMode=grassMode;shader.uniforms.yarn=yarn
      shader.uniforms.seaAir=strength
    }
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGroundPoint;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 surfaceVertex = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          surfaceVertex = instanceMatrix * surfaceVertex;
        #endif
        vGroundPoint = (modelMatrix * surfaceVertex).xyz;`)
    if (cloudShadows) shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 geology;\nvarying vec2 vCliff; varying float vPass;\n'+slipstream)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vCliff=geology; vPass=slip(position.xz);')
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vGroundPoint;
        uniform float landscapeTime;
        uniform float seaNight;
        ${cloudShadows ? 'varying vec2 vCliff; varying float vPass; uniform sampler2D canopyShade; uniform sampler2D strata, bayWind, yarn; uniform float grassMode; uniform float seaAir;' : ''}
        float groundHash(vec2 p) {
          vec3 r = fract(vec3(p.xyx) * vec3(.1031, .0973, .1099));
          r += dot(r, r.yzx + 31.32);
          return fract((r.x + r.y) * r.z);
        }
        float groundNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f*f*(3.0-2.0*f);
          return mix(mix(groundHash(i),groundHash(i+vec2(1,0)),u.x),
                     mix(groundHash(i+vec2(0,1)),groundHash(i+1.0),u.x),u.y);
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 surfacePoint = (vGroundPoint.xz + vec2(0.61,0.92) * vGroundPoint.y) * ${scale.toFixed(3)};
        ${cloudShadows ? `surfacePoint = vGroundPoint.xz * 1.24 + vGroundPoint.y * vec2(.78,-.17);` : ''}
        float grit = ${cloudShadows?'grassMode>.5 && vCliff.x<.005 ? .5 :':''} 0.72*groundNoise(surfacePoint*0.23) + 0.28*groundNoise(surfacePoint*3.7);
        diffuseColor.rgb *= 1.0 + (grit-0.5)*${contrast.toFixed(3)};
        ${cloudShadows ? `
          vec3 p=vGroundPoint;
          float d=distance(cameraPosition,p);
          float farSoft=smoothstep(43.,480.,d);
          vec3 wallNormal=normalize(cross(dFdx(p),dFdy(p)));
          vec2 cloudUV=(p.xz + vec2(67.,263.) - landscapeTime*vec2(1.32,.41))*.0056;
          float shadow=smoothstep(.35,.72,groundNoise(cloudUV)*.77+.23*groundNoise(2.72*cloudUV));
          diffuseColor.rgb*=mix(vec3(1.04,1.,.97),vec3(.65,.78,.94),shadow*(1.-.53*vCliff.x));
          if(vCliff.x<.99){
            if(grassMode>.5){
             ${grassFragment}
            }else{
            // Broad bends in the meadow, then strands and flower flecks at eye level.
            vec2 p2=p.xz+vec2(.13,-.46)*p.y;
            float ridge=groundNoise(p2*.061);
            float stroke=groundNoise(p2*vec2(.21,.49)+ridge*1.2);
            float gust=texture2D(bayWind,(p.xz-vec2(6.,2.4)*landscapeTime)/128.).r;
            float blade=groundNoise(p2*vec2(2.18,4.14)+stroke*1.2+vec2(.4*gust*seaAir,0.));
            float fleck=groundNoise(p2*vec2(10.1,19.6)+blade*1.2);
            float w=(1.-vCliff.x)*smoothstep(1.35,4.3,p.y);
            float near=1.-smoothstep(27.,120.,d);
            float leaf=(blade-.5)*near+(fleck-.5)*near*near;
            vec4 hummock=texture2D(strata,p2*.0361);
            float wave=(stroke-.5)*.19+(ridge-.5)*.21+leaf*.29+dot(hummock.rgb-.5,vec3(.13,.11,.09));
            float along=groundNoise(p.xz*vec2(.021,.071)+blade*.039+ridge*.27);
            float swale=seaAir*(gust-.5)*(.28+.24*along);
            vec3 hue=mix(vec3(.70,.89,1.17),vec3(1.15,1.08,.90),along);
            diffuseColor.rgb*=mix(vec3(1.),hue*(1.+(swale+wave)*vec3(1.38,.9,.42)),w);
            diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.85,.9,.88),vec3(.44,.59,.73),1.-smoothstep(8.,53.,d)),w);
            diffuseColor.rgb+=vec3(.11,.105,.052)*smoothstep(.83,.971,fleck)*smoothstep(.53,.78,blade)*near*w;
            diffuseColor.rgb*=mix(vec3(1.),vec3(.47,.56,.66),texture2D(canopyShade,p.xz/4096.+.5).r);
            }
          }
          if(vCliff.x>.005){
            // Limestone beds cut across deep, near-vertical fractures.
            float across=dot(p.xz,vec2(.821,.579))+.12*p.y;
            float bed=p.y+.136*p.x-.128*p.z;
            float fault=groundNoise(vec2(across*.067,bed*.014));
            float fluting=groundNoise(p.xz*.24+.013*p.y+fault*.91);
            float thin=groundNoise(p.xz*.78+.071*p.y+.44*fluting);
            float aperture=abs(groundNoise(p.xz*.074+vec2(.007,-.011)*p.y+fluting*.17)-.5);
            float split=(1.-smoothstep(.008,.064,aperture))*smoothstep(.23,.49,thin);
            float folds=groundNoise(vec2(across*.066,bed*.57)+fault*1.8);
            float laminations=groundNoise(vec2(across*.15,bed*2.8)+folds*1.42+fluting*.91);
            float detail=(.23*(laminations-.5)+.31*(thin-.5))*(1.-smoothstep(115.,428.,d));
            vec3 q=vec3(p.x+.14*p.z,bed,p.z-.22*p.x);
            vec3 axis=pow(abs(wallNormal),vec3(3.));
            axis/=dot(axis,vec3(1.));
            vec4 weathered=texture2D(strata,q.xy*vec2(.024,.016))*axis.z+
                         texture2D(strata,q.zy*vec2(.024,.016))*axis.x+
                         texture2D(strata,q.xz*.026)*axis.y;
            vec4 chip=texture2D(strata,vec2(across+.14*bed,bed)*vec2(.094,.073));
            float wear=dot(weathered.rgb-.5,vec3(.79,.75,.53))+dot(chip.rgb-.5,vec3(.69,.57,.38));
            // A second scale of broken limestone. Vary the narrow gaps between
            // shelves independently of the mesh so they remain at grazing angles.
            float closeRock=1.-smoothstep(26.,112.,d);
            vec2 splinter=vec2(across,bed)*vec2(.68,1.26)+.125*(chip.rb-.5);
            vec4 rind=texture2D(strata,splinter*.267);
            float wedge=groundNoise(vec2(splinter.x*.9,splinter.y*.25)+rind.br*.21);
            float stepEdge=fract(splinter.y*.61+wedge*.32+chip.g*.13);
            float stepShadow=smoothstep(.48,.86,stepEdge)-smoothstep(.875,.988,stepEdge);
            float fissure=(1.-smoothstep(.0,.047,abs(wedge-.43)))*smoothstep(.24,.66,rind.g);
            float lamina=dot(rind.rgb-.5,vec3(.36,.41,.26))-.28*fissure-.18*stepShadow;
            wear+=closeRock*lamina;
            float shell=clamp(1.+(fluting-.5)*.43+(fault-.5)*.31+.24*(folds-.5)+detail-.31*split+wear,.14,2.2);
            float moss=smoothstep(.39,.67,.63*fault+.25*fluting+.19*weathered.a+.095*chip.a);
            moss*=1.-smoothstep(58.,140.,p.y);
            float verdigris=.38*fault+.19*fluting+.10*rind.a+.22*chip.b+.18*weathered.g;
            float wetShelf=smoothstep(.57,.705,verdigris+.083*wallNormal.y);
            moss=mix(moss,max(wetShelf,moss*.79),.76*(1.-smoothstep(86.,154.,p.y)));
            diffuseColor.rgb*=mix(vec3(1.),mix(vec3(.78,.82,.86),vec3(1.05,.99,.88),wedge),vCliff.x*closeRock);
            vec3 lichen=mix(vec3(.071,.135,.037),vec3(.28,.39,.096),weathered.g);
            diffuseColor.rgb=mix(diffuseColor.rgb,lichen,moss*vCliff.x*.94);
            // Fine crevices dissolve into the larger shapes with distance.
            diffuseColor.rgb*=mix(vec3(1.),vec3(shell),vCliff.x*mix(.77,.27,farSoft));
          }
          diffuseColor.rgb*=mix(vCliff.y,1.,farSoft*.51);
        ` : ''}
        ${maritime ? `
          vec2 horizontal = vGroundPoint.xz;
          float h = vGroundPoint.y;
          float tide = .26 + .22*groundNoise(horizontal*2.9) + .09*grit;
          float stain = smoothstep(.48,.88,groundNoise(horizontal*5.3+h*.4));
          // Night keeps the tide stain blue-grey instead of teal-green.
          vec3 tideStain = mix(vec3(.16,.34,.38), vec3(.10,.12,.19), seaNight);
          diffuseColor.rgb *= mix(tideStain, vec3(1.), smoothstep(tide-.04,tide+.16,h));
          diffuseColor.rgb *= mix(vec3(1.),vec3(.8,.63,.47),stain*smoothstep(1.4,4.9,h));
          diffuseColor.rgb *= 1. - .33*smoothstep(3.4,4.6,h);
        ` : ''}`)
    if (maritime) shader.fragmentShader = shader.fragmentShader
      .replace('#include <opaque_fragment>', `
        float pool = groundNoise(vGroundPoint.xz*2.6 + vec2(vGroundPoint.y*2.6, landscapeTime*.85));
        float edge = 1.-smoothstep(.0,.09,abs(pool-.58));
        float indirect = .035 + .17*edge*edge;
        // The daytime cyan water bounce would stain the piers at night; fade
        // it and shift it toward cool blue.
        vec3 bounceTint = mix(vec3(.13,.82,1.), vec3(.15,.24,.40), seaNight);
        indirect *= 1.0 - .86*seaNight;
        outgoingLight += bounceTint*indirect*(.15+diffuseColor.rgb)*
          (1.-smoothstep(.25,4.2,vGroundPoint.y)) * smoothstep(-.4,.3,vGroundPoint.y);
        #include <opaque_fragment>
      `)
  }
  material.customProgramCacheKey = () => `surface-${contrast}-${scale}-${cloudShadows}-${maritime}`
  return material
}

// Only the index buffer changes with distance. Leave tile borders at full
// resolution, and keep the midpoint of a shared edge if it carries a ridge
// or touches the waterfront. Both neighbours make the same decision.
function distantIndices(pos,stride,x0,z0,x1,z1,tolerance=.65){
  const out=[], y=i=>pos.array[3*i+1]
  const endX=x1-((x1-x0)&1),endZ=z1-((z1-z0)&1)
  const keep=(a,m,b)=>Math.abs(y(m)-.5*(y(a)+y(b)))>tolerance || Math.abs(y(m))<1.8
  const edge=(o,a,m,b,detail)=>{
    if(detail)out.push(o,a,m,o,m,b)
    else out.push(o,a,b)
  }
  for(let z=z0;z<z1;z+=2)for(let x=x0;x<x1;x+=2){
    const a=z*stride+x
    if(z===endZ||x===endX){
      for(let t=z;t<Math.min(z+2,z1);t++)for(let u=x;u<Math.min(x+2,x1);u++){
        const i=t*stride+u
        out.push(i,i+stride,i+1,i+stride,i+stride+1,i+1)
      }
      continue
    }
    const b=a+2*stride,c=b+2,d=a+2,o=a+stride+1
    if(Math.max(y(a),y(b),y(c),y(d),y(o))< -3.5)continue
    const ab=x===x0||keep(a,a+stride,b),bc=z+2===endZ||keep(b,b+1,c)
    const cd=x+2===endX||keep(c,d+stride,d),da=z===z0||keep(d,a+1,a)
    if(ab||bc||cd||da||keep(b,o,d)){
      edge(o,a,a+stride,b,ab);edge(o,b,b+1,c,bc)
      edge(o,c,d+stride,d,cd);edge(o,d,a+1,a,da)
    }else out.push(a,b,d,b,c,d)
  }
  return out
}

function addTerrain(scene, width, depthSize, centerX, centerZ, segmentsX, segmentsZ, getHeight, island = false, xAxis, zAxis) {
  const stride=segmentsX+1
  const count=stride*(segmentsZ+1)
  const islet = island && width < 185
  const positions = new THREE.BufferAttribute(new Float32Array(count*3),3)
  const normals = new THREE.BufferAttribute(new Float32Array(count*3),3)
  const colors = new Float32Array(count*3)
  const geology = new Float32Array(count*2)
  for (let i = 0; i < positions.count; i++) {
    const ix=i%stride, iz=Math.floor(i/stride)
    const x = xAxis ? xAxis[ix] : (ix/segmentsX-.5)*width+centerX
    const z = zAxis ? zAxis[iz] : (iz/segmentsZ-.5)*depthSize+centerZ
    positions.setXYZ(i, x, getHeight(x,z), z)
  }
  registerGround(stride,segmentsZ+1,positions.array)
  for (let i = 0; i < positions.count; i++) {
    const x=positions.getX(i), z=positions.getZ(i), y=positions.getY(i)
    geology[i*2+1]=1
    if(y< -4) {
      normals.setXYZ(i,0,1,0)
      depth.toArray(colors,i*3)
      continue
    }
    const left = i%stride===0 ? i : i-1, right = i%stride===segmentsX ? i : i+1
    const back = i<stride ? i : i-stride, front = i+stride>=positions.count ? i : i+stride
    const dx=(positions.getY(right)-positions.getY(left))/(positions.getX(right)-positions.getX(left))
    const dz=(positions.getY(front)-positions.getY(back))/(positions.getZ(front)-positions.getZ(back))
    const slope = Math.sqrt(dx*dx+dz*dz)
    const invLen=1/Math.sqrt(1+slope*slope)
    normals.setXYZ(i,-dx*invLen,invLen,-dz*invLen)
    const bands = .5+.29*relief(x*.021,z*.019)+.21*relief(x*.048,z*.053)
    let lithic=smooth(.47,1.0,slope)
    if (island) {
      const forestLine = smooth(7, 15, y)
      const canopy = 0.58 + 0.20 * Math.sin(x * 0.13 + z * 0.046) + 0.16 * Math.cos(x * 0.032 - z * 0.108)
      shade.copy(islandForest).lerp(islandFern, (0.53 * bands + 0.47 * canopy) ** 1.9)
      shade.lerp(islandStone, smooth(0.44, 0.98, slope) * (0.59 + 0.30 * bands))
      shade.lerp(islandCoast, 1 - forestLine)
      shade.lerp(farIsland, smooth(650, 1610, -centerZ) * 0.19)
    } else {
      const woods=smooth(30,85,y)*(1.-smooth(120,180,y))
      shade.copy(groundGrass).lerp(sage, bands * .81)
      shade.lerp(forest, woods*(.04+.63*(1.-bands)))
      const crest=smooth(142,193,y+18*(bands-.5))
      lithic=Math.max(lithic,crest)
      const incidence=(.75*dx+.44*dz+.43)*invLen
      const lit=smooth(-.3,.67,incidence)
      const warm=relief(x*.036,z*.041)*.07
      const talus=1.-smooth(.53,1.36,slope)
      stone.copy(shadedRock).lerp(limestone,clamp(.12+.88*lit+warm,0,1))
      stone.lerp(scree,talus*(1.-smooth(186,244,y))*.66)
      const snow=smooth(236,309,y+17*relief(x*.136,z*.116))*(1.-smooth(.2,1.35,slope))
      stone.lerp(firn,snow*.88)
      shade.lerp(stone,lithic)
      if(y>48) {
        let occlusion=0
        for(let step=2;step<=18;step*=3){
          if (i%stride<step || i%stride>segmentsX-step || i<step*stride || i+step*stride>=positions.count)continue
          const h=(positions.getY(i+step)+positions.getY(i-step)-2*y)/(positions.getX(i+step)-positions.getX(i-step))
          const v=(positions.getY(i+step*stride)+positions.getY(i-step*stride)-2*y)/(positions.getZ(i+step*stride)-positions.getZ(i-step*stride))
          occlusion+=clamp((h+v)/(1.+.47*slope),-.45,1.27)
        }
        geology[2*i+1]=1.-.162*occlusion
      }
    }
    if (islet) {
      const cliff = .5+.25*Math.sin(.61*x+.41*z)+.25*Math.cos(.34*x-.48*z)
      const rock = shade.copy(islandStone).lerp(islandForest, .2+.35*cliff)
      rock.lerp(groundGrass,smooth(.57,1.81,y-.4*cliff))
      rock.lerp(sage,smooth(1.85,3.0,y)*(.11+.32*cliff))
      rock.lerp(islandStone,smooth(.64,1.15,slope)*.93)
    } else if (y < 4.6) {
      const damp = shade.copy(depth).lerp(wetsand, smooth(-8.4, 1.1, y))
      damp.lerp(beach, smooth(0.05, 2.4, y))
      damp.lerp(island ? islandCoast : groundGrass, smooth(2.1, 5.0, y))
    }
    geology[2*i]=lithic
    shade.toArray(colors, i * 3)
  }
  // Slice by indices only so that adjacent tiles share smooth normals.
  const geologyBuffer=new THREE.BufferAttribute(geology,2)
  const colorBuffer=new THREE.BufferAttribute(colors,3)
  const material=surfaceMaterial({vertexColors:true,roughness:.96},.15,1.3,true)
  const tile=islet?128:91
  const p=new THREE.Vector3()
  for(let j=0;j<segmentsZ;j+=tile)for(let i=0;i<segmentsX;i+=tile){
    const indices=[]
    const patch=new THREE.BufferGeometry()
    const box=new THREE.Box3()
    for(let z=j;z<Math.min(j+tile,segmentsZ);z++)for(let x=i;x<Math.min(i+tile,segmentsX);x++){
      const a=z*stride+x,b=a+stride,c=b+1,d=a+1
      if(Math.max(positions.getY(a),positions.getY(b),positions.getY(c),positions.getY(d))< -1.4)continue
      indices.push(a,b,d,b,c,d)
      box.expandByPoint(p.fromBufferAttribute(positions,a))
      box.expandByPoint(p.fromBufferAttribute(positions,c))
      box.expandByPoint(p.fromBufferAttribute(positions,b))
      box.expandByPoint(p.fromBufferAttribute(positions,d))
    }
    if(!indices.length)continue
    patch.setIndex(indices)
    patch.setAttribute('position',positions)
    patch.setAttribute('normal',normals)
    patch.setAttribute('color',colorBuffer)
    patch.setAttribute('geology',geologyBuffer)
    patch.boundingBox=box
    patch.boundingSphere=box.getBoundingSphere(new THREE.Sphere())
    const mesh=new THREE.Mesh(patch,material)
    if(indices.length>3000){
      const coarse=distantIndices(positions,stride,i,j,Math.min(i+tile,segmentsX),Math.min(j+tile,segmentsZ))
      if(coarse.length>0 && coarse.length<indices.length*.85){
        const distant=new THREE.BufferGeometry()
        for(const [key,value] of Object.entries(patch.attributes))distant.setAttribute(key,value)
        distant.setIndex(coarse)
        distant.boundingBox=box
        distant.boundingSphere=patch.boundingSphere
        // The band beyond the flower heads only needs extra vertices
        // at changes of slope. Keep shorelines and all shared seams.
        let pasture=patch
        if(!island){
          const mid=distantIndices(positions,stride,i,j,Math.min(i+tile,segmentsX),Math.min(j+tile,segmentsZ),.085)
          if(mid.length&&mid.length<indices.length*.86){
            pasture=new THREE.BufferGeometry()
            for(const [key,value] of Object.entries(patch.attributes))pasture.setAttribute(key,value)
            pasture.setIndex(mid)
            pasture.boundingBox=box
            pasture.boundingSphere=patch.boundingSphere
          }
        }
        mesh.userData.landLevels={patch,pasture,distant,box}
      }
    }
    mesh.receiveShadow=true
    mesh.userData.reflect=true
    scene.add(mesh)
  }
}

function profile(scene, start, end, section, material, spacing = 2.8, lateral = 0) {
  const rows = Math.ceil((end - start) / spacing)
  const sectionAt = typeof section === 'function' ? section : () => section
  const size = sectionAt(start).length
  const positions = new Float32Array((rows + 1) * size * 3)
  const colours = material.vertexColors ? new Float32Array(positions.length) : null
  const palette = new THREE.Color()
  const indices = []
  for (let row = 0; row <= rows; row++) {
    const s = THREE.MathUtils.lerp(start, end, row / rows)
    const points = sectionAt(s)
    const center = routeOffset(s)
    const direction = tangent(s)
    const side = direction.set(direction.z, 0, -direction.x).normalize()
    for (let p = 0; p < size; p++) {
      const [offset, y, tint = 0xffffff] = points[p]
      const i = (row * size + p) * 3
      positions[i] = center.x + side.x * (offset + lateral)
      positions[i + 1] = center.y + y
      positions[i + 2] = center.z + side.z * (offset + lateral)
      if (colours) palette.setHex(tint).toArray(colours, i)
      if (row === rows || p === size - 1) continue
      const index = row * size + p
      indices.push(index, index + size, index + 1, index + 1, index + size, index + size + 1)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  if (colours) geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const mesh = new THREE.Mesh(geometry, material)
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

const baseBox = new THREE.BoxGeometry(1, 1, 1)
const matrix = new THREE.Matrix4()
const quaternion = new THREE.Quaternion()
const yAxis = new THREE.Vector3(0, 1, 0)
const sizeVector = new THREE.Vector3()

function boxes(scene, data, material, shadows = false, shape = baseBox) {
  const mesh = new THREE.InstancedMesh(shape, material, data.length)
  data.forEach(([s, side, y, x, height, z, tint], i) => {
    const point = routeOffset(s, side, y)
    const forward = tangent(s)
    quaternion.setFromAxisAngle(yAxis, Math.atan2(forward.z, -forward.x))
    sizeVector.set(x, height, z)
    matrix.compose(point, quaternion, sizeVector)
    mesh.setMatrixAt(i, matrix)
    if (tint !== undefined) mesh.setColorAt(i, new THREE.Color(tint))
  })
  mesh.castShadow = shadows
  mesh.receiveShadow = true
  scene.add(mesh)
  return mesh
}

// Subdivide fittings into short batches so the lens only pays for nearby detail.
function fittings(scene, details, pieces, material, range) {
  const sections = new Map()
  for (const piece of pieces) {
    const n = Math.floor(piece[0] / 116)
    if (!sections.has(n)) sections.set(n, [])
    sections.get(n).push(piece)
  }
  for (const [n, group] of sections) {
    const mesh = boxes(scene, group, material)
    details.push({ mesh, center: routeOffset((n + .5) * 116), limit: (range + 72) ** 2 })
  }
}

function oakMaterial() {
  const mat=surfaceMaterial({roughness:.86},.54,17)
  const addGrain=mat.onBeforeCompile
  mat.onBeforeCompile=shader=>{
    addGrain(shader)
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec3 localTie;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        localTie = position;`)
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 localTie;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        float knot = groundNoise(vGroundPoint.xz*vec2(4.0,.7));
        float fibre = groundNoise(vec2((localTie.x+localTie.y)*29.0+knot,localTie.z*3.2));
        float shadowBand = smoothstep(.035,.095,abs(abs(localTie.z)-.293));
        float fade = 1.-smoothstep(5.,33.,length(cameraPosition-vGroundPoint));
        float edgeTint = 1.-smoothstep(.01,.08,.5-abs(localTie.x));
        diffuseColor.rgb *= (.58+.42*shadowBand)*(.64+.36*smoothstep(-.35,.42,localTie.y));
        diffuseColor.rgb *= (1.+fade*(.93*(fibre-.52)+.19*edgeTint));`)
  }
  mat.customProgramCacheKey=()=> 'oak-sleeper'
  return mat
}

function buildRailway(scene, details) {
  const ballast = surfaceMaterial({vertexColors:true,roughness:.97,flatShading:true,side:THREE.DoubleSide},1.84,26)
  profile(scene, trackStart, trackEnd, s => {
    const approach = smooth(0,5, Math.max(s-bridgeEnd,bridgeStart-s))
    const shoulder = 1.77+approach*.42, base=-.48-.32*approach
    return [[-shoulder,base,0x877163],[-1.25,-.275,0x5d473d],[1.25,-.275,0x5d473d],[shoulder,base,0x877163]]
  },ballast)
  const sleeperMat = oakMaterial()
  const tieBlocks = [], clips = []
  const shades = [0x9b7158, 0x826049, 0x674937, 0x765242, 0x886451]
  let n = 0
  for (let s = trackStart; s < trackEnd; s += 0.69 * Math.abs(tangent(s).x)) {
    const oak = shades[n++ % shades.length]
    tieBlocks.push([s, 0, -0.23, 0.247, 0.194, 2.46, oak])
    for (const side of [-0.72, 0.72]) {
      clips.push([s, side, -0.118, 0.184, 0.041, 0.37, 0x503c33])
      for (const clip of [-.128,.128]) clips.push([s,side+clip,-.084,.07,.045,.06,0xb09671])
    }
  }
  fittings(scene, details, tieBlocks, sleeperMat, 175)
  fittings(scene, details, clips, new THREE.MeshStandardMaterial({roughness:.48, metalness:.44}), 53)
  const iron = new THREE.MeshStandardMaterial({vertexColors:true, metalness:.37, roughness:.57, side:THREE.DoubleSide, flatShading:true})
  const polish = new THREE.MeshStandardMaterial({color:0xf3e5cd, metalness:.46, roughness:.21, side:THREE.DoubleSide})
  for (const side of [-0.72, 0.72]) {
    const flange = [[-.08,-.132,0x4a3026],[-.079,-.11,0x9c623e],[-.021,-.09,0x743e27],
      [-.021,-.04,0x442d27],[-.048,-.035,0x6c4a39],[-.043,0,0xb8a993]]
    const section = [...flange,...flange.slice().reverse().map(([x,h,c])=>[-x,h,c])]
    profile(scene, trackStart, trackEnd, section, iron, 2.5, side)
    profile(scene, trackStart, trackEnd, [[-0.041,0.003],[0.041,0.003]], polish, 2.5, side)
  }
}

function buildApproaches(scene) {
  const riprap = surfaceMaterial({color: 0x898572, roughness: 0.98, side: THREE.DoubleSide}, 0.87, 6.4)
  const crossSection = (s, abutment) => {
    const crown = -0.46
    const flare = smooth(0.4, 21, Math.abs(s - abutment))
    const heightAt = side => {
      const pt = routeOffset(s, side)
      return mainlandHeight(pt.x, pt.z) - pt.y
    }
    const slope = side => {
      const shoulderGround = heightAt(side * 2.14)
      const fall = Math.max(0.25, crown - shoulderGround)
      const toe = side * THREE.MathUtils.lerp(2.17, THREE.MathUtils.clamp(2.14 + fall * 1.47, 3.55, 24), flare)
      return [
        [side * 2.14, crown],
        [side * THREE.MathUtils.lerp(2.15, 2.71, flare), crown - Math.min(0.56, fall * 0.58)],
        [toe, Math.min(crown - 0.48, heightAt(toe) - 0.42)],
      ]
    }
    return [...slope(-1).reverse(), ...slope(1)]
  }
  function closeFace(s, section) {
    const points = section(s)
    const bottom = Math.min(points[0][1], points.at(-1)[1]) - 1.0
    points.push([points.at(-1)[0], bottom], [points[0][0], bottom])
    const outline = points.map(([side, y]) => new THREE.Vector2(side, y))
    const geometry = new THREE.BufferGeometry()
    const vertices = points.flatMap(([side, y]) => routeOffset(s, side, y).toArray())
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3))
    geometry.setIndex(THREE.ShapeUtils.triangulateShape(outline, []).flat())
    geometry.computeVertexNormals()
    const mesh = new THREE.Mesh(geometry, riprap)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  for (const [start, end, abutment] of [
    [bridgeStart - 66, bridgeStart + 0.65, bridgeStart],
    [bridgeEnd - 0.65, bridgeEnd + 52, bridgeEnd],
  ]) {
    const section = s => crossSection(s, abutment)
    profile(scene, start, end, section, riprap, 1.1).castShadow = true
    closeFace(start, section)
    closeFace(end, section)
  }
}

// A single cast pier with clipped corners, tide footing, flared capital and drip edge.
// y values are measured from the rail. The waterline is at -6.4 m.
function pierShape() {
  const positions = [], indices = [], colors = []
  const courses = [
    [-8,1.045,1.445,.19,0x768d87],[-6.97,1.045,1.445,.19,0x85958c],
    [-6.88,.959,1.35,.17,0xb4ae99], [-6.28,.94,1.32,.16,0xcfcab9],
    [-3.0,.845,1.19,.13,0xe8d8bd], [-2.47,.83,1.18,.13,0xb4b2a7],
    [-2.22,1.06,1.73,.09,0xb3ad9b], [-2.16,1.24,1.84,.09,0xe0cdb2],
    [-1.68,1.24,1.84,.09,0xe9ddc7], [-1.64,1.27,1.87,.09,0x857a6b],
    [-1.55,1.27,1.87,.09,0xe9e2c8],[-1.5,1.21,1.81,.09,0xe0d3b9],
  ]
  for (const [y,w,d,c,tint] of courses) {
    const col = new THREE.Color(tint)
    const row = positions.length / 3
    for (const [x,z] of [[-w+c,-d],[w-c,-d],[w,-d+c],[w,d-c],[w-c,d],[-w+c,d],[-w,d-c],[-w,-d+c]]) {
      positions.push(x,y,z)
      colors.push(col.r,col.g,col.b)
    }
    if (row) for (let i=0; i<8; i++) {
      const a=row+i, b=row+(i+1)%8
      indices.push(a-8,a,b-8, b-8,a,b)
    }
  }
  const top = positions.length/3 - 8
  for (let i=1;i<7;i++) indices.push(top,top+i+1,top+i)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3))
  g.setAttribute('color',new THREE.Float32BufferAttribute(colors,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function buildBridge(scene, details) {
  const concrete = surfaceMaterial({vertexColors:true,roughness:.87,flatShading:true},.49,6.4,false,true)
  const iron = surfaceMaterial({vertexColors:true,metalness:.22,roughness:.64,flatShading:true,side:THREE.DoubleSide},.24,5.6)
  const paint = new THREE.MeshStandardMaterial({color:0xffedd2,metalness:.17,roughness:.55,side:THREE.DoubleSide})
  const hardware = new THREE.MeshStandardMaterial({roughness:.64,metalness:.29})
  const half = [
    [-1.39,-1.26,0x907568],[-1.39,-1.18,0xad8f74],[-1.25,-1.17,0x735443],
    [-1.25,-.76,0x392e2f],[-2.18,-.71,0x57565a],[-2.18,-.59,0xac8365],
    [-2.18,-.51,0xcda988],[-2.12,-.47,0xffe3b8],[-1.65,-.47,0x978375],
  ]
  const section = [...half,...half.slice().reverse().map(([x,h,c])=>[-x,h,c]),half[0]]
  profile(scene,bridgeStart,bridgeEnd,section,iron,3.1).castShadow = true
  for (const side of [-1,1]) {
    for (const [height,r] of [[-.106,.021],[.34,.03]]) {
      profile(scene,bridgeStart,bridgeEnd,[
        [-r,height], [0,height+r], [r,height], [0,height-r], [-r,height],
      ],paint,3.1,side*2.102)
    }
  }
  const piers = [], posts = [], bearings = [], plates = [], bolts = []
  for (let s=bridgeStart; s<=bridgeEnd; s+=2.36*Math.abs(tangent(s).x)) {
    for (const side of [-1,1]) {
      posts.push([s,side*2.102,-.064,.064,.87,.059])
      plates.push([s,side*2.105,-.441,.147,.112,.141,0x986d4d])
      plates.push([s,side*1.679,-.798,.099,.188,.901,0x765744])
      bolts.push([s,side*2.136,-.81,.118,.123,.05,0xeadccb])
      bolts.push([s,side*2.184,-.625,.083,.064,.045,0xded5c5])
    }
  }
  for (const s of pierStations) {
    piers.push([s,0,0,1,1,1])
    for (const d of [-.94,.94]) {
      bearings.push([s,d,-1.38,1.1,.25,.664,0x3b4141])
      bearings.push([s,d,-1.47,1.29,.09,.78,0xaa8263])
      plates.push([s,1.27*d,-1.043,.19,.5,.183,0x865240])
    }
  }
  for (const s of [bridgeStart+.55, bridgeEnd-.55]) {
    const p = routeOffset(s)
    const bottom = Math.min(-.9,mainlandHeight(p.x,p.z)-.7)
    const h = p.y - bottom - .61
    bearings.push([s,0,-.61-h*.5,2.15,h,4.27,0xbcb197])
  }
  boxes(scene,piers,concrete,true,pierShape())
  boxes(scene,bearings,hardware,true)
  boxes(scene,posts,paint)
  fittings(scene,details,plates,hardware,169)
  fittings(scene,details,bolts,hardware,102)
}

// Concentrate vertices at the two coastal meadows and around the tracks.
function terrainAxis(values) {
  const axis = [values[0]]
  for (let i=1; i<values.length; i+=2) {
    const start=axis.at(-1), end=values[i], n=Math.ceil((end-start)/values[i+1])
    for (let j=1; j<=n; j++) axis.push(THREE.MathUtils.lerp(start,end,j/n))
  }
  return axis
}

function headland(scene, xValues, zValues) {
  const x=terrainAxis(xValues), z=terrainAxis(zValues)
  addTerrain(scene,1,1,0,0,x.length-1,z.length-1,(a,b)=>{
    const taper = smooth(0,190,Math.min(a-x[0],x.at(-1)-a,z.at(-1)-b))
    const height = mainlandHeight(a,b)
    return THREE.MathUtils.lerp(-17, height, taper)
  },false,x,z)
}

export function createLandscape(scene) {
  strata.value ??= rockRelief()
  const start=scene.children.length
  headland(scene,[-1930,-1510,8,-1010,2,-840,1.3,-505,2,-415,5,-210,10],
    [-226,-79,7,-39,3,55,1.28,169,2,380,4,715,1.85,850,3.3,1210,10])
  headland(scene,[1100,1440,9,1650,3.7,2010,10],[-830,-725,8,-465,3.8,820,15])
  for (const island of islands) {
    const small = island[2]<66
    addTerrain(scene, island[2] * 2.8, island[3] * 4.2, island[0], island[1],
      small ? 107 : 103,small ? 87 : 81,(x,z)=>islandHeight(x,z,island),true)
  }
  const first=scene.children.length
  const tiles=scene.children.slice(start,first).filter(m=>m.geometry?.boundingBox)
  const planes=new THREE.Frustum(),vp=new THREE.Matrix4()
  const details=[]
  buildBridge(scene,details)
  buildRailway(scene,details)
  buildApproaches(scene)
  for (const mesh of scene.children.slice(first)) mesh.userData.reflect=true
  return {
    // The standard bounding spheres span entire headlands. Their tight
    // world-space boxes can reject whole hills behind the observer.
    mirror(viewProjection){
      planes.setFromProjectionMatrix(viewProjection)
      for(const mesh of tiles){
        if(planes.intersectsBox(mesh.geometry.boundingBox))mesh.layers.enable(1)
        else mesh.layers.disable(1)
      }
    },
    update(time,camera,night=0) {
      cloudClock.value = time
      seaNight.value = night
      if(camera){
        planes.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
        for(const mesh of tiles){
          const levels=mesh.userData.landLevels
          if(levels){
            const d=levels.box.distanceToPoint(camera.position)
            mesh.geometry=d>305?levels.distant:d>126?levels.pasture:levels.patch
          }
          if(planes.intersectsBox(mesh.geometry.boundingBox))mesh.layers.enable(0)
          else mesh.layers.disable(0)
        }
      }
      canopyTexture.value = scene.userData.canopyShade ?? null
      if (camera) for (const {mesh,center,limit} of details) {
        mesh.visible = camera.position.distanceToSquared(center)<limit
      }
    },
  }
}
