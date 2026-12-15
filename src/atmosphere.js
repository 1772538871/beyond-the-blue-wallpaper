import {weatherLayer,cloudShader} from './clouds.js'
import * as THREE from './three.module.js'
import {islandHeight, islands, mainlandHeight, pierStations, route, tangent, pierPitch} from './route.js'

const coastOrigin = new THREE.Vector2(-1770, -1530)
const coastSize = new THREE.Vector2(3540, 2660)
const skyUrl = new URL('../artwork/august-base.png', import.meta.url)
const cloudUrl = new URL('../artwork/august-clouds.png', import.meta.url)
const eveningUrl = new URL('../artwork/sunset.png', import.meta.url)
const swellUrl = new URL('../artwork/swell.bin', import.meta.url)
const reefUrl = new URL('../artwork/reef.bin', import.meta.url)

// Lines of sight in air and below the surface share this sky.
const environment = /* glsl */ `
  uniform float elapsed;
  uniform sampler2D environmentMap;
  uniform sampler2D cloudMap;
  uniform vec2 solar;
  uniform float dusk;
  uniform float dawn;
  uniform float night;
  uniform float sunHeight;
  uniform vec3 moonDir;
  uniform float moonPhase;
  uniform sampler2D evening;
  const float PI = 3.141592653589793;
  ${cloudShader}
  // Night sky: deep gradient + hashed stars. No extra assets.
  float starLayer(vec3 n, float scale, float thresh, float radius) {
    vec3 p = n * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - .5;
    float h = fract(sin(dot(id, vec3(127.1,311.7,74.7))) * 43758.5453);
    float h2 = fract(sin(dot(id, vec3(269.5,183.3,246.1))) * 45589.13);
    float tw = .78 + .22*sin(elapsed*1.6 + h2*60.);
    return step(thresh, h) * (1. - smoothstep(radius*.15, radius, length(f))) * tw;
  }
  vec4 paintedSample(sampler2D tex, float u, float v, float lod) {
    float fx = fract(u);
    float edge = smoothstep(-.087,.087, fract(u+.5)-.5);
    vec4 c = textureLod(tex, vec2(.078+.844*fx,clamp(v,.0,1.)), lod);
    if (abs(fx-.5)>.412) {
      float uu = fract(u+0.5)-0.5;
      vec4 border = textureLod(tex,vec2(.922+.844*uu,clamp(v,.0,1.)),lod);
      vec4 overlap=textureLod(tex,vec2(.078+.844*uu,clamp(v,.0,1.)),lod);
      c = mix(border,overlap,edge);
    }
    return c;
  }
  vec3 nightSky(vec3 n) {
    float up = clamp(n.y, 0., 1.);
    vec3 col = mix(vec3(.014,.036,.086), vec3(.0015,.005,.020), smoothstep(0., .72, up));
    col = mix(col, vec3(.022,.052,.104), exp(-up*9.));
    float fade = smoothstep(.02, .22, n.y);
    col += starLayer(n, 210., .994, .34) * vec3(.78,.86,1.) * .9 * fade;
    col += starLayer(n, 120., .997, .20) * vec3(.95,.97,1.) * 1.7 * fade;
    col += starLayer(n, 320., .9985, .40) * vec3(.72,.80,.95) * .55 * fade;
    return col;
  }
  vec3 sampleSky(vec3 ray, float lod) {
    vec3 n = normalize(ray);
    float lat = asin(clamp(n.y,-1.,1.));
    float az = atan(n.z,n.x);
    float sunSin = clamp(sunHeight, -1., 1.);
    float sunCos = sqrt(max(0., 1. - sunSin*sunSin));
    vec3 sunDir = normalize(vec3(solar.x*sunCos, sunSin, solar.y*sunCos));
    vec3 sky;
    if (useClouds>.5) {
      sky = summerClouds(n,az,lat,lod);
    } else {
    float q = lat * 2.58;
    float v = 0.004 + q + 0.015*sin(az*7.+.17)*q;
    float u = (az + 0.24) * (4. / (2. * PI)) + 0.506;
    sky = paintedSample(environmentMap, u, v, lod).rgb;
    float cloudDrift = elapsed * 0.00022 * (0.6 + 0.4*q);
    vec4 cloudTex = paintedSample(cloudMap, u + cloudDrift, v, lod);
    sky = mix(sky, cloudTex.rgb, cloudTex.a);
    sky=mix(sky,vec3(.012,.141,.57),smoothstep(.755,1.015,v));
    sky = mix(sky,vec3(.006,.056,.28),smoothstep(.47,1.5,lat));
    float sun = pow(max(0.,dot(n,sunDir)),10.);
    sky = sky * vec3(1.11,1.06,1.01) + vec3(.004,.095,.049) * (1.0-sky.b*.46);
    sky += vec3(.105,.15,.09) * sun;
    sky=mix(vec3(.43,.715,.985),sky,smoothstep(-.006,.032,lat));
    if (dusk>.001){
      float rel=atan(n.z*solar.x-n.x*solar.y, dot(n.xz,solar));
      float x=fract(rel*.477465+.482 + elapsed*0.00015);
      float y=clamp(lat*2.17+.058,.058,1.);
      vec3 sunset=textureLod(evening,vec2(.075+.85*x,y),lod).rgb;
      if(abs(x-.5)>.414){
        float h=fract(x+.5)-.5;
        sunset=mix(textureLod(evening,vec2(.925+.85*h,y),lod).rgb, textureLod(evening,vec2(.075+.85*h,y),lod).rgb,smoothstep(-.085,.085,h));
      }
      float radius=length(vec2(rel,lat-.071));
      sunset=mix(sunset,vec3(.026,.044,.161),smoothstep(.72,.94,lat*2.17));
      sunset*=mix(vec3(.44,.55,.79),vec3(1.05),exp(-1.20*rel*rel));
      sunset+=vec3(1.,.60,.21)*(.24*exp(-4.5*radius)+.82*exp(-25.*radius));
      if(lod<.1) sunset+=vec3(1.4,1.7,1.62)*(1.-smoothstep(.013,.015,radius));
      sunset=mix(sunset, sunset*vec3(.88,.94,1.08) + vec3(.055,.028,.035), dawn);
      sky=mix(sky,sunset,dusk);
    }
    }
    if (night > .001) {
      sky = mix(sky, nightSky(n), night);
      float md = max(dot(n, moonDir), 0.);
      float disc = smoothstep(.99987, .99995, md);
      float halo = pow(md, 420.)*.50 + pow(md, 48.)*.10;
      sky += (vec3(.92,.95,1.) * disc * 1.25 + vec3(.18,.26,.42) * halo * (.35 + .65*moonPhase)) * night;
    }
    return sky;
  }
`
const skyVertex = /* glsl */ `
  varying vec3 direction;
  void main() {
    direction = position;
    vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
    gl_Position = clip.xyww;
  }
`


const skyFragment = /* glsl */ `
  varying vec3 direction;
  ${environment}
  void main(){
    gl_FragColor=vec4(sampleSky(direction,0.),1.);
    #include <colorspace_fragment>
  }
`

// The coastline follows the terrain height field. Underwater slopes continue to
// the open-ocean floor, including the outer edges of each island's local mesh.
function seabedDepth(x, z) {
  let surface = mainlandHeight(x, z)
  for (const island of islands) {
    const [cx, cz, radiusX, radiusZ] = island
    const edge = Math.max(Math.abs(x - cx) / (radiusX * 1.7), Math.abs(z - cz) / (radiusZ * 2.3))
    if (edge >= 1) continue
    const height = islandHeight(x, z, island)
    const seabed = height + 2.9 * Math.min(0, height + 1)
    const blend = THREE.MathUtils.smoothstep(edge, 0.71, 1)
    surface = Math.max(surface, THREE.MathUtils.lerp(seabed, -32, blend))
  }
  return -surface
}
function coastTexture() {
  const width = 1024
  const height = 768
  const pixels = new Uint8Array(width * height)
  for (let row = 0; row < height; row++) {
    const z = coastOrigin.y + coastSize.y * (row + 0.5) / height
    for (let col = 0; col < width; col++) {
      const x = coastOrigin.x + coastSize.x * (col + 0.5) / width
      const depth = seabedDepth(x, z)
      pixels[row * width + col] = Math.round(THREE.MathUtils.clamp((depth + 3) / 32, 0, 1) * 255)
    }
  }
  const texture = new THREE.DataTexture(pixels, width, height, THREE.RedFormat)
  texture.magFilter = THREE.LinearFilter
  texture.minFilter = THREE.LinearFilter
  texture.needsUpdate = true
  return texture
}

function oceanGeometry() {
  const half = 108
  const side = half * 2 + 1
  const positions = new Float32Array(side * side * 3)
  const indices = new Uint16Array(6 * (side - 1) ** 2)
  const axis = i => Math.sign(i) * (0.14 * Math.abs(i) + 200 * (Math.abs(i) / half) ** 4 + 13500 * (Math.abs(i) / half) ** 15)
  for (let z = 0; z < side; z++) {
    for (let x = 0; x < side; x++) {
      const j = (x + z * side) * 3
      positions[j] = axis(x - half)
      positions[j + 2] = axis(z - half)
    }
  }
  let j = 0
  for (let z = 0; z < side - 1; z++) {
    for (let x = 0; x < side - 1; x++) {
      const a = x + z * side
      indices.set([a, a + side, a + 1, a + 1, a + side, a + side + 1], j)
      j += 6
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  geometry.setIndex(new THREE.BufferAttribute(indices, 1))
  return geometry
}


const waterVertex = /* glsl */ `
  uniform float elapsed;
  uniform float wind;
  varying vec3 waterPoint;
  varying vec2 gradient;
  varying float peak;
  // Deep-water dispersion, with horizontal drift to sharpen crests.
  void trainWave(vec2 p, vec2 k, float a, inout vec3 d, inout vec2 g) {
    float f=length(k);
    float phase=dot(p,k)-elapsed*sqrt(9.81*f);
    float A=a*wind;
    d.y+=A*sin(phase);
    d.xz+=A*(k/f)*cos(phase)*.69;
    g+=k*A*cos(phase);
  }
  void main(){
    vec2 p = position.xz + cameraPosition.xz;
    float dist=length(position.xz);
    vec3 d=vec3(0.);
    vec2 g=vec2(0.);
    trainWave(p,vec2(.19,.22),.118,d,g);
    trainWave(p,vec2(-.12,.41),.074,d,g);
    trainWave(p,vec2(.57,-.16),.052,d,g);
    trainWave(p,vec2(.39,.72),.044,d,g);
    trainWave(p,vec2(-.53,.86),.022,d,g);
    trainWave(p,vec2(1.38,.64),.015,d,g);
    float w=1.-smoothstep(18.,80.,dist);
    float lift=1.-smoothstep(1.2,7.5,cameraPosition.y);
    float a=clamp(wind*lift,0.,1.15);
    float band=dot(p,vec2(-1.03,.52))-3.31*elapsed+.67*sin(dot(p,vec2(.24,.61))-.82*elapsed);
    float crest=pow(.5+.5*cos(band),3.);
    float wrap=.60+.4*sin(dot(p,vec2(.41,.42))-.8*elapsed);
    d.y+=a*(crest*.405*wrap-.088);
    d.xz+=a*vec2(.129,-.066)*sin(band)*wrap;
    g+=a*vec2(.56,-.27)*sin(band)*pow(.5+.5*cos(band),2.)*wrap;
    peak=d.y;
    gradient=g*w;
    waterPoint=vec3(p.x,0.,p.y) + w*d;
    gl_Position=projectionMatrix*(viewMatrix*vec4(waterPoint,1.));
  }
`

const waterFragment = /* glsl */ `
  uniform vec3 horizonTint;
  uniform sampler2D bathymetry;
  uniform vec2 coastOrigin;
  uniform vec2 coastSize;
  uniform sampler2D swell;
  uniform sampler2D reef;
  uniform sampler2D mirror;
  uniform mat4 reflectedVP;
  uniform sampler2D viaduct;
  uniform float wind;
  uniform float glass;
  uniform float showMirror;
  uniform vec4 taps[5];
  varying vec3 waterPoint;
  varying vec2 gradient;
  varying float peak;
  ${environment}

  // Nearest span in the track data texture. Its tangent fixes the local frame.
  vec3 pierWater(vec2 p, float grain, float lace){
    float idx=clamp(floor((-p.x+1473.)/19.+.5),0.,106.);
    vec4 pier=texelFetch(viaduct,ivec2(int(idx),0),0);
    vec2 delta=p-pier.xy;
    vec2 uv=vec2(dot(delta,pier.zw), dot(delta,vec2(-pier.w,pier.z)));
    if(abs(uv.x)>17. || abs(uv.y)>16.) return vec3(0.);
    vec2 limit=abs(uv)-vec2(.75,1.13);
    float r=length(max(limit,0.))+min(max(limit.x,limit.y),0.)-.19;
    float wave=r+grain*.36 + sin(1.72*elapsed + dot(uv,vec2(1.8,.69)) + idx)*.23;
    float froth=1.-smoothstep(.06,.48,wave);
    froth += (1.-smoothstep(.03,.19,abs(wave-.67))) * smoothstep(.3,.85,lace);
    float shadow=1.-smoothstep(1.84,2.65,abs(uv.y-4.25));
    shadow=max(shadow,(1.-smoothstep(1.1,1.4,abs(uv.x+.72*uv.y)))*(1.-smoothstep(1.4,3.4,abs(uv.y-1.5))));
    froth+=.63*smoothstep(.43,.75,lace)*exp(-.63*max(.0,wave-.14))*(.5+.5*sin(4.*wave-3.*elapsed));
    return vec3(shadow,clamp(froth*(.55+1.67*lace),0.,1.),1.-smoothstep(0.,2.5,r));
  }

  void main(){
    vec2 p=waterPoint.xz;
    vec3 eye=cameraPosition-waterPoint;
    float dist=length(eye);
    vec3 v=normalize(eye);
    float t=elapsed;
    float far=smoothstep(30.,270.,dist);
    float grazing=1.-smoothstep(.015,.35,v.y);
    vec2 fwd=normalize(-v.xz+vec2(.00001));
    vec2 side=vec2(-fwd.y,fwd.x);
    mat2 rot=mat2(.8,.6,-.6,.8);
    // The short wave packets move more slowly than the broad swells.
    vec4 s0=texture2D(swell,(p-vec2(.52,1.82)*t)/117.)-.5;
    vec4 s1=texture2D(swell,(rot*p-vec2(-.48,.82)*t)/36.)-.5;
    vec4 s2=texture2D(swell,(p-vec2(.32,.50)*t+.15*s1.rg)/11.5)-.5;
    vec4 s3=texture2D(swell,(rot*p+vec2(.13,-.25)*t)/3.8)-.5;
    vec2 coarse=s0.rg*.214+(s1.rg*rot)*.182;
    vec2 fine=s2.rg*.135+(s3.rg*rot)*.10;
    float phase=texture2D(reef,(p+vec2(t*.72,.22*t))/96.).r;
    float strength=wind*(.48+.93*phase);
    vec2 slopes=gradient*.54+(coarse+fine)*strength;
    float rings=0.;
    for(int i=0;i<5;i++){
      float dt=t-taps[i].z;
      if(taps[i].w>0. && dt>=0. && dt<5.5){
        vec2 dr=p-taps[i].xy;
        float r=length(dr);
        float e=r-dt*2.1;
        float pulse=exp(-1.5*e*e-.59*dt);
        slopes+=dr/max(.01,r)*.32*pulse*cos(e*10.);
        rings+=pulse*smoothstep(.52,1.,sin(e*10.));
      }
    }
    vec3 normal=normalize(vec3(-slopes.x,1.,-slopes.y));
    vec2 coastUV=(p-coastOrigin)/coastSize;
    vec2 borders=min(coastUV,1.-coastUV);
    float depth=mix(29.,texture2D(bathymetry,coastUV).r*32.-3.,smoothstep(.0,.019,min(borders.x,borders.y)));
    if(p.x>-900. && p.x< -844. && p.y>-1. && p.y<45.){
      float beach=(18.6-p.y)*.131+.0000064*pow(abs(p.x+873.),4.)-.065*sin(p.x*.48+p.y*.37);
      float apron=smoothstep(-1.,14.,p.y)*smoothstep(-900.,-896.,p.x)*(1.-smoothstep(-848.,-844.,p.x));
      depth=mix(depth,min(depth,beach),apron);
    }
    vec2 bent=refract(-v,normal,.751).xz;
    vec2 bedP=p+bent*3.85;
    vec4 map=texture2D(reef,bedP/296.);
    vec4 broken=texture2D(reef,rot*bedP/67.);
    vec4 rock=texture2D(reef,bedP/25.);
    float shallowness=.59*map.r+.26*broken.r+.15*map.g;
    float sandbar=smoothstep(.30,.68,shallowness);
    float nearWater=1.-smoothstep(72.,375.,dist);
    float shoal=clamp(sandbar*.87+.15+.26*(1.-smoothstep(10.,32.,dist)),0.,1.)*nearWater;
    shoal=max(shoal,exp(-.145*max(depth,0.)));
    float bed=map.g*.44+broken.r*.25+broken.g*.18+rock.g*.13;
    float coral=smoothstep(.48,.62,bed);
    vec3 deep=mix(vec3(.001,.084,.277),vec3(.001,.173,.431),.28+phase*.61);
    vec3 turquoise=mix(vec3(.0,.34,.49),vec3(.009,.735,.646),sandbar);
    vec3 reefColor=mix(vec3(.005,.092,.15),vec3(.059,.435,.375),rock.b*.65+broken.b*.35);
    reefColor+=vec3(.496,.438,.187)*pow(rock.b,4.)*sandbar;
    vec3 floorColor=mix(turquoise,reefColor,coral*.95);
    vec2 causticUV=(bedP-.43*bent+s2.rg*.29)/13.0;
    float ca=texture2D(swell,causticUV+t*vec2(.031,-.021)).a;
    ca*=texture2D(swell,rot*causticUV+t*vec2(.013,.015)).a+.21;
    floorColor+=vec3(.395,.56,.29)*ca;
    vec3 sea=mix(deep,floorColor,shoal*(1.-.42*grazing));
    sea*=.94+dot(slopes,solar)*1.38+peak*.33*nearWater+.32*s0.b;
    sea+=vec3(.0,.15,.124)*smoothstep(.085,.36,peak)*nearWater;
    sea=mix(sea,vec3(.008,.59,.475),.46*smoothstep(.16,.465,peak)*nearWater);

    float haze=smoothstep(330.,1620.,dist);
    vec2 reflectedSlope=slopes*mix(.53,.165,far)*mix(1.,.66,glass);
    reflectedSlope+=.055*wind*far*s0.rg;
    vec3 bounce=reflect(-v,normalize(vec3(-reflectedSlope.x,1.,-reflectedSlope.y)));
    bounce.y=abs(bounce.y)*.85+.007;
    vec3 sky=sampleSky(bounce,0.5+.31*far);
    float fresnel=.049+.215*pow(max(0.,1.-max(0.,dot(normal,v))),3.5);
    fresnel+=.18*glass*(.8+.2*grazing);
    float white=smoothstep(.18,.94,sky.r);
    float cloudStrength=mix(.12,.14,far)*white*smoothstep(.0,.068,v.y);
    sea=mix(sea,sea*vec3(.32,.19,.34)+vec3(.034,.026,.059),dusk);
    fresnel=mix(fresnel,.44+.18*grazing+.16*glass,dusk);
    cloudStrength *= 1.-.63*dusk;
    vec3 color=mix(sea,sky*vec3(.76,.914,.995),min(.94,fresnel+cloudStrength));
    color=mix(color,mix(vec3(.139,.433,.797),vec3(.59,.28,.31),dusk),.65*haze);
    vec4 bubbles=texture2D(reef,(p+coarse*1.85+t*vec2(.19,-.30))/16.);
    vec3 contact=pierWater(p,s1.b,bubbles.a);
    color*=1.-.43*contact.x-.35*contact.z;
    float occlusion=0.;
    if(showMirror>.5){
      vec4 clip=reflectedVP*vec4(p.x,0.,p.y,1.);
      vec2 proj=.5+.5*clip.xy/clip.w;
      float wobble=.51*wind*mix(1.,.3,glass)*mix(1.,.25,far);
      vec2 offset=vec2(dot(slopes,side)*.26,dot(slopes,fwd))*wobble;
      proj+=offset;
      vec4 obj=texture2D(mirror,proj);
      float rim=min(min(proj.x,proj.y),min(1.-proj.x,1.-proj.y));
      float amount=(.65+.182*glass)*smoothstep(.0,.028,rim)*(.63+.37*smoothstep(.006,.079,v.y));
      occlusion=obj.a*amount;
      color=color*(1.-occlusion)+amount*obj.rgb*vec3(.82,.95,.998);
    }

    // Resolve reflected sunlight on the same travelling wave field as the normal.
    // Average the unresolved facets into a soft lobe as their footprint grows.
    float facing=max(dot(fwd,solar),0.);
    float az=dot(side,solar);
    float fan=exp(-az*az*58.)*smoothstep(.55,.97,facing);
    float reach=exp(-pow(abs(v.y-.124)*5.9,1.65))*smoothstep(.002,.042,v.y);
    vec2 slope=clamp(gradient*.22,vec2(-.032),vec2(.032))+strength*(coarse*.85+fine*.88);
    float tilt=dot(slope,fwd)+.045*s1.b+.115*s2.b+.044*s3.b;
    float skew=dot(slope,side)+.275*az;
    float footprint=min(.14,.48*fwidth(tilt));
    float width=.016+footprint;
    float target=mix(.059,.016,far)+.105*abs(v.y-.145);
    float crestLight=smoothstep(target-width,target+width,tilt);
    float align=exp(-skew*skew*275.);
    float ribbons=crestLight*crestLight*(.34+1.55*align)*(.037/(width+.009));
    float path=fan*reach*mix(1.,.46,glass);
    float ripple=s0.b*.67+s1.b*.48+s1.g*.48;
    float streaks=smoothstep(.115,.234,ripple+far*.085);
    float glints=path*(.10+.17*far+ribbons*2.1+streaks*(.28+.81*far));
    glints+=dusk*exp(-abs(az)*32.)*path*(.48+ribbons*2.2);
    glints+=.065*crestLight*reach*facing*(1.-far);
    glints*=smoothstep(.0,.11,wind)*(1.-smoothstep(530.,1290.,dist));
    // Filmic shoulder keeps the eye-level glimmer translucent even on a tall wave.
    float closeGlare=(1.-smoothstep(3.,48.,dist))*(1.-dusk);
    float energy=glints*(1.-occlusion*.89);
    float exposure=mix(.96,.68,closeGlare);
    float glimmer=1.-exp(-energy*exposure);
    vec3 sunlight=mix(vec3(1.055,1.048,1.01),vec3(.87,1.,1.),closeGlare);
    color=mix(mix(color,sunlight,glimmer*mix(.98,.81,closeGlare)),
              color+vec3(1.55,.658,.227)*energy,dusk);
    float wash=depth-.57*sin(t*1.48+4.4*phase)-.74*s0.b+.6*s1.b;
    float foam=(1.-smoothstep(.05,1.39,abs(wash-.2)))*(.56+.79*bubbles.a);
    foam+=exp(-3.*abs(wash-2.-.61*phase))*(.22+.78*bubbles.a);
    float crest=smoothstep(.52,.89,s0.b+.61*s1.b+.82*peak+.09*bubbles.b);
    foam+=smoothstep(.255,.48,peak+s1.b*.23)*(bubbles.a*1.3+.094)*nearWater;
    float skerry=length((p-vec2(199.,91.))/vec2(29.,17.));
    float reefSurge=skerry-.97+.089*sin(1.35*t+phase*6.)+.073*s0.b;
    foam+=exp(-12.*abs(reefSurge))*(bubbles.a+.46+1.24*s0.b);
    color+=vec3(.034,.14,.095)*smoothstep(.13,.4,peak)*nearWater*(1.-dusk);
    foam+=crest*(.16+.65*bubbles.a)*nearWater*wind;
    color=mix(color,mix(vec3(.95,1.06,1.13),vec3(.44,.30,.42),dusk),clamp(foam+contact.y+.3*rings,0.,1.));
    color=mix(color,horizonTint,.957*smoothstep(690.,1580.,dist));
    color=mix(color,mix(vec3(.535,.792,1.),vec3(.82,.285,.189),dusk),smoothstep(2400.,8200.,dist));
    vec3 seaMist=mix(vec3(.137,.431,.76),vec3(.593,.289,.308),dusk);
    color=mix(color,seaMist,.41*(1.-smoothstep(.0,.055,v.y)));
    if(dist>3800.)color=mix(color,sampleSky(vec3(fwd.x,.002,fwd.y),1.6),smoothstep(3800.,7500.,dist));
    color=mix(color, color*vec3(.30,.38,.58) + vec3(.004,.010,.022), night);
    gl_FragColor=vec4(max(color,vec3(0.)),1.);
    #include <colorspace_fragment>
  }
`

function field(url, width) {
  const texture = new THREE.DataTexture(new Uint8Array(width*width*4), width, width)
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping
  texture.generateMipmaps=true
  texture.minFilter=THREE.LinearMipmapLinearFilter
  texture.magFilter=THREE.LinearFilter
  const ready=fetch(url).then(response=>response.arrayBuffer()).then(bytes=>{
    texture.image.data=new Uint8Array(bytes)
    texture.needsUpdate=true
  })
  return {texture,ready}
}

function spanTable() {
  const values=new Float32Array(pierStations.length*4)
  pierStations.forEach((s,i)=>{
    const p=route(s),dir=tangent(s)
    values.set([p.x,p.z,dir.x,dir.z],i*4)
  })
  const tex=new THREE.DataTexture(values,pierStations.length,1,THREE.RGBAFormat,THREE.FloatType)
  tex.needsUpdate=true
  return tex
}

export function createAtmosphere(scene,renderer) {
  const weather=weatherLayer()
  let bytes
  const elapsed={value:0}, solar={value:new THREE.Vector2(1,.015).normalize()}
  const load=new THREE.TextureLoader()
  const skyTex={value:null}, cloudTex={value:null}, evening={value:null}, dusk={value:0}, dawn={value:0}, night={value:0}, sunHeight={value:.7}, moonDir={value:new THREE.Vector3(0,-1,0)}, moonPhase={value:.5}
  const nightReady=load.loadAsync(eveningUrl.href).then(t=>{t.colorSpace=THREE.SRGBColorSpace; evening.value=t})
  const skyReady=load.loadAsync(skyUrl.href).then(map=>{
    map.colorSpace=THREE.SRGBColorSpace
    skyTex.value=map
  })
  const cloudReady=load.loadAsync(cloudUrl.href).then(map=>{
    map.colorSpace=THREE.SRGBColorSpace
    cloudTex.value=map
  })
  const swell=field(swellUrl,512),reef=field(reefUrl,768)
  const sky=new THREE.Mesh(new THREE.SphereGeometry(1,48,24),new THREE.ShaderMaterial({
    uniforms:{...weather.uniforms,elapsed,solar,environmentMap:skyTex,cloudMap:cloudTex,dusk,dawn,night,sunHeight,moonDir,moonPhase,evening},vertexShader:skyVertex,fragmentShader:skyFragment,
    side:THREE.BackSide,depthWrite:false,toneMapped:false
  }))
  sky.frustumCulled=false
  // The sky has clip depth 1. Draw last among opaque surfaces so terrain,
  // the train and water can reject covered sky pixels before shading.
  sky.renderOrder=20
  const reflected=new THREE.PerspectiveCamera()
  reflected.layers.set(1)
  const mirror=new THREE.WebGLRenderTarget(1,1,{type:THREE.UnsignedByteType,depthBuffer:true})
  mirror.texture.colorSpace=THREE.SRGBColorSpace
  const vp=new THREE.Matrix4(),dir=new THREE.Vector3(),clear=new THREE.Color()
  const taps=Array.from({length:5},()=>new THREE.Vector4(0,0,0,0))
  const u={...weather.uniforms,
    environmentMap:skyTex, cloudMap:cloudTex, elapsed, solar, dusk, dawn, night, sunHeight, moonDir, moonPhase, evening, reef:{value:reef.texture},swell:{value:swell.texture},
    horizonTint:{value:scene.fog.color},coastOrigin:{value:coastOrigin},coastSize:{value:coastSize},bathymetry:{value:coastTexture()},
    wind:{value:1}, glass:{value:0},viaduct:{value:spanTable()},taps:{value:taps},
    mirror:{value:mirror.texture},reflectedVP:{value:vp},showMirror:{value:0}
  }
  const water=new THREE.Mesh(oceanGeometry(),new THREE.ShaderMaterial({
    uniforms:u, vertexShader:waterVertex,fragmentShader:waterFragment,toneMapped:false
  }))
  water.frustumCulled=false
  water.renderOrder=10
  scene.add(sky,water)
  const waterline=[new THREE.Plane(new THREE.Vector3(0,1,0),.035)]
  let initialized=false
  return {
    ready:Promise.all([swell.ready,reef.ready,skyReady,cloudReady,nightReady,weather.data.then(d=>{bytes=d})]),
    skyLight:{uniforms:sky.material.uniforms,shader:environment},
    tide:{swell:u.swell,elapsed,dusk},
    setSky(mode){if(bytes)weather.select(renderer,bytes,mode==="volume")},
    update(time,camera,wind=1,glass=0,azimuth=.01, sunset=0, nightValue=0, sunElevationSin=0.7, dawnValue=0, moonDirection=null, moonPhaseValue=.5){
      dusk.value=sunset
      dawn.value=dawnValue
      night.value=nightValue
      sunHeight.value=sunElevationSin
      moonPhase.value=moonPhaseValue
      if(moonDirection) moonDir.value.copy(moonDirection)
      u.elapsed.value=time
      u.wind.value=wind
      u.glass.value=glass
      solar.value.set(Math.cos(azimuth),Math.sin(azimuth))
    },
    ripple(x,z,time){
      const tap=taps.shift()
      taps.push(tap.set(x,z,time,1))
    },
    reflect(renderer,camera,train,size,quality,visible,clipLand){
      if(!initialized){
        scene.traverse(o=>{ if(o.isLight||o.userData.reflect)o.layers.enable(1) })
        train.traverse(o=>{
          if(!o.isMesh)return
          // Light passing through a carriage window is below a reflection
          // pixel. Keep glazing and the entire exterior in the mirror.
          if(o.userData.interiorOnly)o.layers.disable(1)
          else o.layers.enable(1)
        })
        initialized=true
      }
      u.showMirror.value=visible ? 1:0
      if(!visible) return
      const scale=quality==='high'?.72:quality==='low'?.32:.49
      mirror.setSize(Math.max(64,Math.round(size.x*scale)),Math.max(64,Math.round(size.y*scale)))
      reflected.position.copy(camera.position)
      reflected.position.y*=-1
      camera.getWorldDirection(dir)
      dir.y*=-1
      reflected.up.set(0,-1,0)
      reflected.lookAt(dir.add(reflected.position))
      reflected.projectionMatrix.copy(camera.projectionMatrix)
      reflected.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      reflected.updateMatrixWorld()
      vp.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse)
      clipLand?.(vp)
      const bg=scene.background, a=renderer.getClearAlpha(), last=renderer.getRenderTarget()
      renderer.getClearColor(clear)
      scene.background=null
      const auto=renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate=false
      renderer.setClearColor(0x000000,0)
      renderer.setRenderTarget(mirror)
      const priorClip=renderer.clippingPlanes
      renderer.clippingPlanes=waterline
      renderer.render(scene,reflected)
      renderer.clippingPlanes=priorClip
      renderer.setRenderTarget(last)
      renderer.setClearColor(clear,a)
      renderer.shadowMap.autoUpdate=auto
      scene.background=bg
    }
  }
}
