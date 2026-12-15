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
  vec3 sunVector() {
    float c = sqrt(max(0., 1. - sunHeight*sunHeight));
    return vec3(solar.x*c, sunHeight, solar.y*c);
  }
  // Triangle wave with period 2: a mirror-repeated tile coordinate.
  float mirroredTile(float t) {
    t = mod(t, 2.0);
    return 1.0 - abs(t - 1.0);
  }
  // Seam-blended wrap for the smooth painted sky gradient (no cloud detail).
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
  float starLayer(vec3 n, float scale, float thresh, float radius) {
    vec3 p = n * scale;
    vec3 id = floor(p);
    vec3 f = fract(p) - .5;
    float h = fract(sin(dot(id, vec3(127.1,311.7,74.7))) * 43758.5453);
    float h2 = fract(sin(dot(id, vec3(269.5,183.3,246.1))) * 45589.13);
    float tw = .78 + .22*sin(elapsed*1.6 + h2*60.);
    return step(thresh, h) * (1. - smoothstep(radius*.15, radius, length(f))) * tw;
  }
  // Night sky: deep navy zenith, faint airglow at the horizon, a low-contrast
  // galactic band and layered stars (bright rare ones, many dim ones).
  vec3 nightSkyBase(vec3 n, float az, float lod) {
    float up = clamp(n.y, 0., 1.);
    vec3 col = mix(vec3(.0034,.0088,.0280), vec3(.0016,.0040,.0150), smoothstep(0.0,.72,up));
    col = mix(vec3(.0090,.0190,.0450), col, smoothstep(0.0,.22,up));
    // The galactic band crosses the coast frame diagonally (sky az ~48 deg
    // low-left to ~100 deg upper-right), so a faint Milky Way reads in the
    // upper sky. Low contrast (~2-4% linear) with a soft dust lane.
    vec3 bandAxis = normalize(vec3(.2244, -.9539, .1994));
    float bd = dot(n, bandAxis);
    float band = exp(-bd*bd*9.5);
    float mw = .50 + .36*sin(dot(n,vec3(11.,7.,5.))*2.1 + sin(dot(n,vec3(23.,-17.,9.)))*1.3) + .14*sin(dot(n,vec3(31.,13.,-7.))*4.0);
    float lane = smoothstep(.35,.75, .5 + .5*sin(dot(n,vec3(17.,-9.,13.))*3.0 + 1.2));
    col += band*mw*vec3(.0105,.0125,.0260)*(1.0 - .55*lane)*smoothstep(.02,.16,up)*(lod<.25?1.0:.30);
    if (lod < .25) {
      float fade = smoothstep(.015,.22,up);
      float ext = smoothstep(.0,.055,up);
      col += starLayer(n, 68., .9958, .26) * vec3(.95,.97,1.) * 1.55 * fade;
      col += starLayer(n, 130., .9902, .24) * vec3(.84,.90,1.) * .95 * fade;
      col += starLayer(n, 235., .9815, .32) * vec3(.74,.82,1.) * .52 * fade;
      col += starLayer(n, 360., .9735, .30) * vec3(.64,.74,.94) * .28 * fade * ext;
      col += starLayer(n, 520., .9680, .28) * vec3(.60,.70,.90) * .15 * fade * ext;
      col += starLayer(n, 68., .9992, .82) * vec3(.55,.65,.85) * .55 * fade;
    }
    return col;
  }
  // Painted cloud decks. The far deck (4 mirror tiles per turn = 90 deg of
  // unique texture) drifts ~6.4 deg/min and is fainter; the near deck (2
  // mirror tiles per turn = 180 deg) is larger, brighter and drifts ~17
  // deg/min. Their composite period is 360 deg, so no cloud repeats exactly.
  struct PaintedClouds { vec4 far; vec4 near; };
  vec4 mirrorCloud(float u, float v, float lod) {
    float m = mirroredTile(u);
    return textureLod(cloudMap, vec2(.070 + .860*m, clamp(v, 0.0, 1.0)), lod);
  }
  PaintedClouds paintedClouds(float az, float lat, float lod) {
    PaintedClouds c;
    float q = lat*2.58;
    float uf = az*(2.0/PI) + .34 + elapsed*.00133;
    float vf = .010 + q*1.06 + .013*sin(az*7.+.17)*q;
    c.far = mirrorCloud(uf, vf, lod);
    if (lod < .3) {
      float un = az/PI - .22 + elapsed*.00162;
      float vn = .004 + q*.82 + .020*sin(az*5.+1.7)*q;
      c.near = mirrorCloud(un, vn, lod);
    } else c.near = vec4(0.);
    c.far.a *= .95;
    c.near.a *= .26;
    // the near deck reads a little bluer/hazier so the far deck keeps the detail
    c.near.rgb = mix(c.near.rgb, vec3(.62,.78,.96), .14);
    return c;
  }
  float pcCover(PaintedClouds c) { return c.near.a + c.far.a*(1.0 - c.near.a); }
  float paintedCoverAt(float az, float lat, float lod) { return pcCover(paintedClouds(az,lat,lod)); }
  // Day sky: painted gradient + two cloud decks, with the sun and its halo
  // occluded by the cloud cover at the sun direction, and silver linings on
  // cloud edges facing the sun.
  vec3 paintedDay(vec3 n, float az, float lat, float lod, PaintedClouds cl) {
    float q = lat*2.58;
    float v = .004 + q + .015*sin(az*7.+.17)*q;
    float u = (az + .24)*(4.0/(2.0*PI)) + .506;
    vec3 sky = paintedSample(environmentMap, u, v, lod).rgb;
    sky = mix(sky, vec3(.012,.141,.57), smoothstep(.755,1.015,v));
    sky = mix(sky, vec3(.006,.056,.28), smoothstep(.47,1.5,lat));
    sky = mix(sky, cl.far.rgb, cl.far.a);
    sky = mix(sky, cl.near.rgb, cl.near.a);
    sky = sky*vec3(1.11,1.06,1.01) + vec3(.004,.095,.049)*(1.0 - sky.b*.46);
    vec3 sd3 = sunVector();
    float sd = max(dot(n, sd3), 0.0);
    float ang = acos(clamp(dot(n, sd3), -1.0, 1.0));
    sky += vec3(.105,.15,.09) * pow(sd, 10.0);
    sky = mix(vec3(.43,.715,.985), sky, smoothstep(-.006,.032,lat));
    if (lod < .3) {
      float sunAz = atan(sd3.z, sd3.x);
      float sunLat = asin(clamp(sd3.y, -1.0, 1.0));
      float cover = paintedCoverAt(sunAz, sunLat, .25);
      float trans = 1.0 - clamp(cover*1.2, 0.0, 1.0);
      sky += vec3(.10,.14,.09) * pow(sd, 10.0) * mix(.20, 1.0, trans);
      float disc = 1.0 - smoothstep(.0046, .0062, ang);
      sky += vec3(1.35,1.18,.92) * disc * 2.0 * smoothstep(.16,.80,trans);
      sky += vec3(1.0,.86,.66) * exp(-ang*34.0) * .55 * mix(.10,1.0,trans);
      float aHere = pcCover(cl);
      float dAz = atan(sin(sunAz-az), cos(sunAz-az));
      float dLat = sunLat - lat;
      float aToward = paintedCoverAt(az + dAz*.026, lat + dLat*.026, lod);
      float rim = clamp(aHere - aToward, 0.0, 1.0);
      sky += vec3(1.6,1.35,1.0) * rim * (.28 + 2.3*exp(-ang*1.7));
      sky += vec3(1.1,.95,.72) * (cover*(1.0-cover)*4.0) * exp(-ang*2.2) * .30;
    }
    return sky;
  }
  // Dusk / dawn painted sky. Two mirror tiles per turn around the sun (the
  // same window as the base mapping no longer repeats every 120 deg). Dawn
  // mirrors the mapping and re-grades the palette to a cool, high-key pastel.
  vec3 paintedEvening(vec3 n, float az, float lat, float lod, float isDawn) {
    float rel = atan(n.z*solar.x - n.x*solar.y, dot(n.xz, solar));
    float dir = mix(1.0, -1.0, isDawn);
    float t = dir*rel/PI + .494 + elapsed*.00062;
    float y = clamp(mix(.058, .085, isDawn) + lat*mix(2.17, 1.92, isDawn), .052, 1.0);
    float u = .070 + .860*mirroredTile(t);
    vec3 eve = textureLod(evening, vec2(u, y), lod).rgb;
    // Remove the repeated copies of the painted sun glow in sunset.png; only
    // the analytic sun at rel=0 is drawn.
    float spot = (1.0 - smoothstep(.030, .075, abs(u - .495))) * (1.0 - smoothstep(.085, .16, y));
    if (lod < .3 && spot > .001) {
      float u2 = .070 + .860*mirroredTile(t + .11);
      eve = mix(eve, textureLod(evening, vec2(u2, y), lod).rgb, spot);
    }
    eve = mix(eve, vec3(.026,.044,.161), smoothstep(.72,.94,lat*2.17));
    eve *= mix(vec3(.44,.55,.79), vec3(1.05), exp(-1.20*rel*rel));
    // Dawn: high-key lilac/mauve pastel with lifted cloud bodies (no slate
    // storm clouds), eased contrast and a soft peach tint on the warm tops.
    // Dusk: keep the violet-orange drama; acid lime highlights become amber /
    // peach-gold (lower G, a little more R) and the magenta is eased.
    float lum = dot(eve, vec3(.299,.587,.114));
    if (isDawn > .5) {
      float lift = pow(max(lum, 0.0), .68);
      vec3 pastel = mix(vec3(.40,.46,.80), vec3(.98,.80,.86), smoothstep(.08,.62,lift));
      pastel = mix(vec3(lift), pastel, .78);
      pastel = pastel*vec3(.90,.95,1.08) + vec3(.018,.020,.040);
      float tops = smoothstep(.40,.60,lift)*(1.0 - smoothstep(.78,.95,lift));
      pastel += vec3(.090,.034,.018)*tops*.95;
      eve = pastel;
    } else {
      float hi = smoothstep(.16,.52,lum);
      float greenish = smoothstep(.0, .10, eve.g - max(eve.r, eve.b)*.92);
      vec3 amber = vec3(eve.r*1.10 + .03, eve.g*.72, eve.b*.94);
      eve = mix(eve, amber, clamp(hi*.85 + greenish*.40, 0.0, 1.0));
      eve.g -= max(0.0, eve.g - max(eve.r, eve.b)*.92)*.35;
      eve = mix(eve, vec3(lum), .06);
    }
    vec3 sd3 = sunVector();
    float sunAz = atan(sd3.z, sd3.x);
    float sunLat = asin(clamp(sd3.y, -1.0, 1.0));
    float radius = length(vec2(rel, lat - sunLat));
    vec3 glowCol = mix(vec3(1.,.60,.21), vec3(1.0,.78,.72), isDawn);
    if (lod < .3) {
      float cover = paintedCoverAt(sunAz, sunLat, .25);
      float trans = 1.0 - clamp(cover*1.2, 0.0, 1.0);
      eve += glowCol * (.20*exp(-4.2*radius) + .55*exp(-22.*radius)) * mix(.22,1.0,trans);
      vec3 discCol = mix(vec3(1.45,1.22,.95), vec3(1.35,1.28,1.22), isDawn);
      eve += discCol * 2.0 * (1.0 - smoothstep(.0046,.0062,radius)) * smoothstep(.16,.80,trans);
      eve += glowCol * exp(-radius*30.) * .45 * mix(.10,1.0,trans);
      float toward = paintedCoverAt(az + (sunAz-az)*.026, lat + (sunLat-lat)*.026, .3);
      float rim = clamp(paintedCoverAt(az,lat,lod) - toward, 0.0, 1.0);
      eve += mix(vec3(1.6,1.3,.95), vec3(1.25,1.2,1.18), isDawn) * rim * (.3 + 2.0*exp(-radius*1.7));
    } else {
      eve += glowCol * .20 * exp(-4.2*radius);
    }
    return eve;
  }
  // Crescent/gibbous moon disc using the real illuminated fraction. The dark
  // limb keeps a faint earthshine so even a new moon stays readable.
  vec3 addMoonDisc(vec3 col, vec3 n, float lod, float trans) {
    if (lod >= .25) return col;
    vec3 mdir = normalize(moonDir);
    vec3 upv = abs(mdir.y) > .985 ? vec3(1.,0.,0.) : vec3(0.,1.,0.);
    vec3 mx = normalize(cross(upv, mdir));
    vec3 my = cross(mdir, mx);
    float R = .0072;
    vec2 p = vec2(dot(n, mx), dot(n, my)) / R;
    float r = length(p);
    float mask = 1.0 - smoothstep(.94, 1.02, r);
    if (mask <= .001) return col;
    float zc = sqrt(max(0., 1.0 - r*r));
    vec3 sdir = sunVector();
    vec3 tSun = sdir - mdir*dot(sdir, mdir);
    vec2 L2 = vec2(dot(tSun, mx), dot(tSun, my));
    float ll = length(L2);
    L2 = ll > 1e-4 ? L2/ll : vec2(1., 0.);
    float illumF = clamp(moonPhase, .085, 1.0);
    float lit = max(0., dot(p, L2) + zc*(2.0*illumF - 1.0));
    lit = smoothstep(0., .035, lit);
    vec3 discCol = vec3(1.0,.965,.90) * (lit*1.7 + .028);
    return col + discCol * mask * smoothstep(.16, .62, trans);
  }
  // Full night layer: gradient + stars, moon disc + double halo, then
  // moonlit clouds (cool bodies with a rim toward the moon) on top.
  vec3 nightSky(vec3 n, float az, float lat, float lod) {
    vec3 mdir = normalize(moonDir);
    float mAz = atan(mdir.z, mdir.x);
    float mLat = asin(clamp(mdir.y, -1., 1.));
    float ang = acos(clamp(dot(n, mdir), -1., 1.));
    float trans = 1.0;
    if (lod < .25) {
      float coverM = useClouds > .5 ? volumeCover(mAz, mLat, .25) : paintedCoverAt(mAz, mLat, .25);
      trans = 1.0 - clamp(coverM*1.25, 0., 1.);
    }
    vec3 col = nightSkyBase(n, az, lod);
    // Reflections only carry a whisper of the halo/clouds so the water stays
    // deep navy; the moon path itself is built from glints in the water shader.
    float haloMul = lod < .25 ? 1.0 : .10;
    col += vec3(.56,.68,.96)*(exp(-ang*86.)*.58 + exp(-ang*24.)*.155 + exp(-ang*7.)*.040) * mix(.05, 1.0, trans) * haloMul;
    col = addMoonDisc(col, n, lod, trans);
    if (useClouds > .5) {
      float ts = elapsed*.00190, tf = elapsed*.0049;
      float warp = .00079*sin(lat*32.+elapsed*.15+az*15.);
      vec4 s1 = fetchCloud(.5+(az+ts*(.88+.55*lat)+warp)*.15915494, max(0.,lat)*1.30, lod);
      vec4 s2 = fetchCloud(.5+(az+tf*(.9+1.1*lat)+.37+1.4*warp)*.15915494, max(0.,lat)*1.75+.05, lod+.12);
      float cover = (s2.b + s1.b*(1.-s2.b))*.68;
      if (cover > .002) {
        float moonDot = pow(max(dot(n,mdir),0.), 1.5);
        vec3 body = mix(vec3(.0028,.0048,.0112), vec3(.0205,.0300,.0520), s1.r);
        body += vec3(.0235,.0335,.0560)*moonDot*(.3+.7*s1.r);
        body += vec3(.30,.40,.64)*(s1.g*.5 + s2.g*.32)*(.15+.85*moonDot)*(.35+.65*clamp(moonPhase,.085,1.));
        col = mix(col, body, cover*(lod < .25 ? 1.0 : .10));
      }
    } else {
      PaintedClouds cl = paintedClouds(az, lat, lod);
      // The night keeps both decks sparser so stars and the galactic band read.
      cl.far.a *= .70;
      cl.near.a *= .50;
      float a = pcCover(cl);
      if (a > .002) {
        float lumC = dot(mix(cl.far.rgb, cl.near.rgb, cl.near.a), vec3(.299,.587,.114));
        float shape = smoothstep(.26,.90,lumC);
        float moonDot = pow(max(dot(n,mdir),0.), 1.5);
        vec3 body = mix(vec3(.0023,.0040,.0096), vec3(.0140,.0200,.0350), shape);
        body += vec3(.0215,.0305,.0500)*moonDot*(.22+.78*shape);
        if (lod < .3) {
          float dAz = atan(sin(mAz - az), cos(mAz - az));
          float dLat = mLat - lat;
          PaintedClouds ct = paintedClouds(az + dAz*.026, lat + dLat*.026, lod);
          ct.far.a *= .70;
          ct.near.a *= .50;
          float aToward = pcCover(ct);
          float rim = clamp(a - aToward, 0., 1.);
          body += vec3(.44,.56,.84)*rim*(.55 + 2.1*moonDot)*(.35 + .65*clamp(moonPhase,.085,1.));
        }
        col = mix(col, body, a*(lod < .25 ? 1.0 : .10));
      }
    }
    return col;
  }
  // One pixel shows one sky layer (plus a narrow soft edge at the moving
  // reveal line), so no double sun or double cloud print can appear.
  vec3 sampleSky(vec3 ray, float lod) {
    vec3 n = normalize(ray);
    float lat = asin(clamp(n.y, -1., 1.));
    float az = atan(n.z, n.x);
    float pUp = 1.0 - smoothstep(.0349, .1760, sunHeight);
    float pDown = 1.0 - smoothstep(-.1390, -.0349, sunHeight);
    float wobble = .070*sin(az*6.0+1.3) + .045*sin(az*13.0-.7) + .030*sin(az*23.0+2.1);
    float band = .085;
    float eveEdge = mix(-.40, 2.30, pow(pUp, 1.20));
    float nightEdge = mix(2.30, -.34, pow(pDown, 1.00));
    float eveMask = 1.0 - smoothstep(eveEdge - band, eveEdge + band, lat + wobble);
    float nightMask = smoothstep(nightEdge - band, nightEdge + band, lat + wobble);
    float isDawn = step(dusk + 1e-4, dawn);
    vec3 col = vec3(0.0);
    if (nightMask >= .999) {
      col = nightSky(n, az, lat, lod);
    } else {
      vec3 base = vec3(0.0);
      if (useClouds > .5) {
        base = summerClouds(n, az, lat, lod, 0.0);
        if (eveMask > .002) base = mix(base, summerClouds(n, az, lat, lod, 1.0 + isDawn), eveMask);
      } else if (eveMask <= .002) {
        base = paintedDay(n, az, lat, lod, paintedClouds(az, lat, lod));
      } else if (eveMask >= .998) {
        base = paintedEvening(n, az, lat, lod, isDawn);
      } else {
        vec3 dayCol = paintedDay(n, az, lat, lod, paintedClouds(az, lat, lod));
        vec3 eveCol = paintedEvening(n, az, lat, lod, isDawn);
        base = mix(dayCol, eveCol, eveMask);
      }
      col = nightMask > .002 ? mix(base, nightSky(n, az, lat, lod), nightMask) : base;
    }
    return col;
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
    // Night: the water body drops its daytime turquoise for deep navy; only
    // a faint density pattern of the shoals survives.
    float seaLum=dot(sea,vec3(.25,.6,.15));
    vec3 nightSea=mix(vec3(.0009,.0028,.0105),vec3(.0045,.0115,.0320),smoothstep(.03,.42,seaLum));
    nightSea*=.82+.30*s0.b;
    sea=mix(sea,nightSea,night);
    // Dawn: the bay reflects the cool pastel sky, slightly desaturated.
    float dawnLum=dot(sea,vec3(.25,.6,.15));
    vec3 dawnSea=mix(vec3(dawnLum),sea,.72)*vec3(.91,.97,1.06);
    sea=mix(sea,dawnSea,dawn);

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
    fresnel+=.09*night;
    cloudStrength *= 1.-.63*dusk;
    vec3 color=mix(sea,sky*vec3(.76,.914,.995),min(.94,fresnel+cloudStrength));
    color=mix(color,mix(mix(vec3(.139,.433,.797),vec3(.59,.28,.31),dusk),vec3(.010,.020,.046),night),.65*haze);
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
      color=color*(1.-occlusion)+amount*obj.rgb*mix(vec3(.82,.95,.998),vec3(1.0,.98,.92),night);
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
    glints*=(1.-night)*smoothstep(.0,.11,wind)*(1.-smoothstep(530.,1290.,dist));
    // Filmic shoulder keeps the eye-level glimmer translucent even on a tall wave.
    float closeGlare=(1.-smoothstep(3.,48.,dist))*(1.-dusk);
    float energy=glints*(1.-occlusion*.89);
    float exposure=mix(.96,.68,closeGlare);
    float glimmer=1.-exp(-energy*exposure);
    vec3 sunlight=mix(vec3(1.055,1.048,1.01),vec3(.87,1.,1.),closeGlare);
    color=mix(mix(color,sunlight,glimmer*mix(.98,.81,closeGlare)),
              color+vec3(1.55,.658,.227)*energy,dusk*(1.-night));

    // Moon path: a narrow ribbon of silver sparkles broken by wave crests,
    // from the horizon into the foreground. No continuous grey wash: the
    // reflected sky is kept dark, the path is made of glint fragments.
    vec2 moonAzVec=moonDir.xz/max(length(moonDir.xz),1e-4);
    float moonSin=clamp(moonDir.y,.02,.6);
    float moonFacing=max(dot(fwd,moonAzVec),0.);
    float moonAz=dot(side,moonAzVec);
    float moonFan=exp(-moonAz*moonAz*430.)*smoothstep(.82,.997,moonFacing);
    float moonReach=exp(-pow(abs(v.y-moonSin)*3.1,1.7))*smoothstep(.0015,.035,v.y);
    float moonSkew=dot(slope,side)+.275*moonAz;
    float moonAlign=exp(-moonSkew*moonSkew*240.);
    float moonRib=crestLight*crestLight*(.34+1.55*moonAlign)*(.037/(width+.009));
    float moonSpark=smoothstep(.30,.64,crestLight)*smoothstep(.34,.66,.5+.55*(s2.b+s3.b)+.30*s0.b);
    float moonPath=moonFan*moonReach*mix(1.,.42,glass);
    float moonEnergy=moonPath*(moonRib*5.8+moonSpark*4.5+.090+.040*far);
    moonEnergy*=smoothstep(.0,.11,wind)*(1.-smoothstep(900.,1600.,dist));
    float moonGlitter=1.-exp(-moonEnergy*1.2);
    color=mix(color,vec3(.82,.90,1.0),clamp(pow(moonGlitter,1.22)*night,0.,1.));
    color+=vec3(.022,.029,.046)*night*moonFan*moonReach*(.4+.6*s0.b);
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
    color=mix(color,mix(mix(vec3(.95,1.06,1.13),vec3(.44,.30,.42),dusk),vec3(.05,.075,.12),night),clamp(foam+contact.y+.3*rings,0.,1.));
    color=mix(color,horizonTint,.957*smoothstep(690.,1580.,dist));
    color=mix(color,mix(mix(vec3(.535,.792,1.),vec3(.82,.285,.189),dusk),vec3(.006,.013,.032),night),smoothstep(2400.,8200.,dist));
    vec3 seaMist=mix(mix(vec3(.137,.431,.76),vec3(.593,.289,.308),dusk),vec3(.009,.018,.042),night);
    color=mix(color,seaMist,.41*(1.-smoothstep(.0,.055,v.y)));
    if(dist>3800.)color=mix(color,sampleSky(vec3(fwd.x,.002,fwd.y),1.6),smoothstep(3800.,7500.,dist));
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
