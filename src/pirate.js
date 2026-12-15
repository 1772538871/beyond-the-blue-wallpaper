// Pirate ship & treasure, built from procedural geometry and batched into a few draw calls.
// The galleon is authored for the 20-30 m viewing distance: strong silhouette,
// clear colour blocking (walnut hull, crimson cheatline, navy upper strakes,
// gold wales), carved stern gallery, a full rigging hierarchy and soft cloth.
import * as THREE from './three.module.js'
import { terrainHeight } from './route.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2
const { sin, cos, abs, min, max, pow, PI } = Math
const clamp01 = t => min(1, max(0, t))
const hash = (a, b) => { const s = sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s) }
const hex = (h, k = 1) => new THREE.Color(h).multiplyScalar(k)

const identity = new THREE.Quaternion()
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const ballGeo = new THREE.SphereGeometry(1, 8, 6)
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 8)
const coneGeo = new THREE.ConeGeometry(1, 1, 6)
const torusGeo = new THREE.TorusGeometry(1, .24, 5, 10)
const c0 = new THREE.Color(), vA = new THREE.Vector3(), vB = new THREE.Vector3()
const m4 = new THREE.Matrix4(), nm3 = new THREE.Matrix3(), eul = new THREE.Euler(), q4 = new THREE.Quaternion()

class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.uv = []; this.s = [] }
  add(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, q = identity) {
    const pos = geo.attributes.position, nor = geo.attributes.normal, uvs = geo.attributes.uv
    const off = this.p.length / 3
    m4.compose(V(x, y, z), q, V(sx, sy, sz))
    nm3.getNormalMatrix(m4)
    c0.set(color)
    for (let j = 0; j < pos.count; j++) {
      vA.fromBufferAttribute(pos, j).applyMatrix4(m4)
      vB.fromBufferAttribute(nor, j).applyMatrix3(nm3).normalize()
      this.p.push(vA.x, vA.y, vA.z); this.n.push(vB.x, vB.y, vB.z); this.c.push(c0.r, c0.g, c0.b)
      if (uvs) { this.uv.push(uvs.getX(j), uvs.getY(j)); this.s.push(uvs.getX(j), uvs.getY(j)) } else { this.uv.push(0, 0); this.s.push(0, 0) }
    }
    const ids = geo.index ? geo.index.array : null
    const n = ids ? ids.length : pos.count
    for (let k = 0; k < n; k++) this.i.push(off + (ids ? ids[k] : k))
  }
  box(col, x, y, z, a, b, c, ry = 0, rz = 0, rx = 0) {
    q4.setFromEuler(eul.set(rx, ry, rz, 'YXZ'))
    this.add(boxGeo, col, x, y, z, a, b, c, q4)
  }
  ball(col, x, y, z, a, b = a, c = a) { this.add(ballGeo, col, x, y, z, a, b, c) }
  cone(col, x, y, z, a, b, c, rx = 0, rz = 0, ry = 0) {
    q4.setFromEuler(eul.set(rx, ry, rz, 'YXZ'))
    this.add(coneGeo, col, x, y, z, a, b, c, q4)
  }
  torus(col, x, y, z, R, rx = 0, ry = 0, rz = 0, tube = 1) {
    q4.setFromEuler(eul.set(rx, ry, rz, 'YXZ'))
    this.add(torusGeo, col, x, y, z, R, R * tube, R, q4)
  }
  bar(col, a, b, r) {
    const axis = b.clone().sub(a), c = a.clone().lerp(b, .5), len = axis.length()
    if (len < 1e-4) return
    q4.setFromUnitVectors(V(0, 1, 0), axis.normalize())
    this.add(cylGeo, col, c.x, c.y, c.z, r, len, r, q4)
  }
  chain(col, pts, r0, r1) {
    for (let i = 0; i < pts.length - 1; i++) {
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1)
      const ra = r0 + (r1 - r0) * t0, rb = r0 + (r1 - r0) * t1
      this.bar(col, pts[i], pts[i + 1], (ra + rb) / 2)
      if (i > 0) this.ball(col, pts[i].x, pts[i].y, pts[i].z, (ra + rb) / 2)
    }
  }
  quad(a, b, c, d, color, uvs = null) {
    const off = this.p.length / 3
    vA.copy(b).sub(a); vB.copy(c).sub(a); vA.cross(vB).normalize()
    c0.set(color)
    for (const p of [a, b, c, d]) { this.p.push(p.x, p.y, p.z); this.n.push(vA.x, vA.y, vA.z); this.c.push(c0.r, c0.g, c0.b) }
    if (uvs) for (const t of uvs) this.uv.push(t); else for (let k = 0; k < 4; k++) this.uv.push(0, 0)
    for (let k = 0; k < 4; k++) this.s.push(0, 0)
    this.i.push(off, off + 1, off + 2, off, off + 2, off + 3)
  }
  // Smooth surface from a parametric grid; normals come from finite differences.
  grid(rows, cols, pos, col, uv, sail) {
    const off = this.p.length / 3
    const P = new Array(rows * cols)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) P[r * cols + c] = pos(r, c)
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c
      const a = P[min(rows - 1, r + 1) * cols + c].clone().sub(P[max(0, r - 1) * cols + c])
      const b = P[r * cols + min(cols - 1, c + 1)].clone().sub(P[r * cols + max(0, c - 1)])
      const n = a.cross(b)
      if (n.lengthSq() < 1e-10) n.set(0, 1, 0); else n.normalize()
      this.p.push(P[i].x, P[i].y, P[i].z); this.n.push(n.x, n.y, n.z)
      c0.set(col(r, c)); this.c.push(c0.r, c0.g, c0.b)
      const t = uv ? uv(r, c) : null
      if (t) this.uv.push(t[0], t[1]); else this.uv.push(0, 0)
      const q = sail ? sail(r, c) : t
      if (q) this.s.push(q[0], q[1]); else this.s.push(0, 0)
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const i = off + r * cols + c
      this.i.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1)
    }
  }
  mesh(parent, material, cast = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    const sailArr = this.s.length * 3 === this.p.length * 2 ? this.s : new Array(this.p.length / 3 * 2).fill(0)
    g.setAttribute('sail', new THREE.Float32BufferAttribute(sailArr, 2))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, material)
    m.castShadow = cast; m.receiveShadow = true
    m.userData.reflect = true
    parent.add(m)
    return m
  }
}

const NOISE_GLSL = [
  'float phash(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+31.32); return fract((a.x+a.y)*a.z); }',
  'float pnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);',
  '  return mix(mix(phash(i),phash(i+vec2(1.,0.)),f.x),mix(phash(i+vec2(0.,1.)),phash(i+vec2(1.,1.)),f.x),f.y); }'
].join('\n')

const WOOD_FRAG = [
  'vec3 wn = normalize(vObjN);',
  'float deckness = smoothstep(.55,.8,abs(wn.y));',
  'float g1 = pnoise(vec2(vWoodP.x*1.35 + vWoodP.z*2.1, vWoodP.y*15.0 + vWoodP.z*1.2));',
  'float g2 = pnoise(vec2(vWoodP.x*5.5+vWoodP.y*3.0, vWoodP.z*8.0+vWoodP.y*2.0));',
  'float fine = phash(vec2(floor(vWoodP.x*70.0), floor(vWoodP.y*170.0+vWoodP.z*40.0)));',
  'vec3 grain = vec3(.72 + .40*g1 + .16*g2 + .05*fine);',
  // hull strakes: horizontal seams with staggered plank butts
  'float plank = vWoodP.y*3.05 + .08*sin(vWoodP.x*.45+vWoodP.z*.6);',
  'float pk = fract(plank);',
  'float seam = smoothstep(.455,.5, abs(pk-.5));',
  'float row = floor(plank);',
  'float butt = smoothstep(.965,1.0, fract(vWoodP.x*.37 + row*.371 + vAnchor.x*.137));',
  'float plankTone = .88 + .24*pnoise(vec2(row*7.1+vAnchor.x*11.0, 3.3));',
  // deck planks run fore-aft with seams across z and nail dots
  'float dplank = vWoodP.z*4.4 + .06*sin(vWoodP.x*1.4);',
  'float dseam = smoothstep(.44,.5, abs(fract(dplank)-.5));',
  'vec2 nuv = vec2(fract(vWoodP.x*1.15), fract(dplank));',
  'float nail = smoothstep(.055,.02, length(nuv-vec2(.18,.5))) + smoothstep(.055,.02, length(nuv-vec2(.82,.5)));',
  'vec3 hullCol = diffuseColor.rgb * grain * plankTone * (1. - .42*seam) * (1. - .34*butt);',
  'vec3 deckCol = diffuseColor.rgb * grain * (1. - .34*dseam) * (1. - .45*nail);',
  'diffuseColor.rgb = mix(hullCol, deckCol, deckness);',
  // fake AO: low hull, cavity under overhangs and around the waterline
  'float ao = mix(.62 + .38*smoothstep(-.3,2.1,vWoodP.y), 1.0, deckness);',
  'diffuseColor.rgb *= ao;',
  // wet band & tar near the waterline (ship-local y ~ 0)
  'float wet = 1.0 - smoothstep(.02,.62,vWoodP.y + .1*sin(vWoodP.x*1.3));',
  'diffuseColor.rgb *= mix(vec3(1.), vec3(.40,.43,.40), wet);',
  'float sheen = smoothstep(.5,.9,g1);',
  'diffuseColor.rgb *= .94 + .12*sheen;'
].join('\n')

function makeWoodMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .03, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'pirate-wood-v2'
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vWoodP;\nvarying vec3 vObjN;\nvarying vec3 vAnchor;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWoodP = position;\nvObjN = normal;\nvAnchor = vec3(modelMatrix[3].x, modelMatrix[3].y, modelMatrix[3].z);')
    shader.fragmentShader = 'varying vec3 vWoodP;\nvarying vec3 vObjN;\nvarying vec3 vAnchor;\n' + NOISE_GLSL + '\n' +
      shader.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + WOOD_FRAG)
  }
  return m;
}

function sailTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512
  const g = c.getContext('2d');
  const base = g.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, '#ece2ca'); base.addColorStop(.6, '#e4d8bd'); base.addColorStop(1, '#cdbf9e');
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = i % 2 ? 'rgba(120,100,70,.045)' : 'rgba(255,250,235,.05)';
    g.fillRect(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 3, 1 + Math.random() * 2);
  }
  // cloth panels: vertical double-stitched seams
  for (const x of [70, 144, 218, 292, 366, 440]) {
    g.fillStyle = 'rgba(96,80,58,.34)'; g.fillRect(x, 0, 2.2, 512);
    g.fillStyle = 'rgba(255,250,236,.26)'; g.fillRect(x + 2.2, 0, 1.4, 512);
    g.fillStyle = 'rgba(90,74,52,.26)'; g.fillRect(x + 7, 0, 1.0, 512);
  }
  // reef band with reef points
  g.fillStyle = 'rgba(118,98,68,.18)'; g.fillRect(0, 146, 512, 30);
  g.fillStyle = 'rgba(92,76,52,.45)'; g.fillRect(0, 146, 512, 2.2); g.fillRect(0, 174, 512, 2.2);
  for (let x = 30; x < 512; x += 42) {
    g.fillStyle = 'rgba(80,64,44,.55)'; g.beginPath(); g.arc(x, 160, 2.6, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(80,64,44,.34)'; g.lineWidth = 1.6; g.beginPath();
    g.moveTo(x, 160); g.lineTo(x - 3, 178); g.moveTo(x, 160); g.lineTo(x + 3, 178); g.stroke();
  }
  // torn, solid-tinted patches with coarse stitches (readable at distance)
  const patch = (cx, cy, w, h, rot, fill, light) => {
    g.save(); g.translate(cx, cy); g.rotate(rot);
    g.beginPath();
    g.moveTo(-w/2 + 6, -h/2); g.lineTo(w/2 - 10, -h/2 + 2); g.lineTo(w/2, -h/2 + 9); g.lineTo(w/2 - 2, -h/2 + h*.35);
    g.lineTo(w/2 - 7, -h/2 + h*.42); g.lineTo(w/2 + 1, -h/2 + h*.58); g.lineTo(w/2 - 4, h/2 - 4); g.lineTo(w/2 - 14, h/2);
    g.lineTo(-w/2 + 8, h/2 - 1); g.lineTo(-w/2, h/2 - 10); g.lineTo(-w/2 + 3, h/2 - h*.45); g.lineTo(-w/2 - 1, h/2 - h*.7); g.closePath();
    g.fillStyle = fill; g.fill();
    const pg = g.createLinearGradient(-w/2, 0, w/2, 0);
    if (light) { pg.addColorStop(0, 'rgba(255,252,240,.5)'); pg.addColorStop(1, 'rgba(60,48,30,.08)'); }
    else { pg.addColorStop(0, 'rgba(255,240,210,.14)'); pg.addColorStop(1, 'rgba(40,30,18,.22)'); }
    g.fillStyle = pg; g.fill();
    g.strokeStyle = 'rgba(62,46,28,.85)'; g.lineWidth = 2.6; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(-w/2 + 8, -h/2 + 4); g.lineTo(w/2 - 11, -h/2 + 6); g.lineTo(w/2 - 5, h/2 - 6); g.lineTo(-w/2 + 9, h/2 - 5); g.closePath(); g.stroke(); g.setLineDash([]);
    g.lineWidth = 1.9; g.beginPath();
    for (let k = -w/2 + 10; k < w/2 - 14; k += 8) { g.moveTo(k, -h/2 + 4); g.lineTo(k + 2.5, -h/2 - 3); g.moveTo(k, h/2 - 5); g.lineTo(k - 2.5, h/2 + 2); }
    for (let k = -h/2 + 8; k < h/2 - 8; k += 8) { g.moveTo(-w/2 + 7, k); g.lineTo(-w/2 + 1, k + 2); g.moveTo(w/2 - 6, k); g.lineTo(w/2 + 1, k - 2); }
    g.stroke(); g.restore();
  };
  patch(112, 330, 86, 56, -.22, 'rgba(170,144,106,.92)', false);
  patch(394, 402, 70, 52, .34, 'rgba(249,244,229,.94)', true);
  patch(300, 86, 66, 40, .12, 'rgba(178,154,116,.9)', false);
  const stain = g.createRadialGradient(430, 470, 10, 430, 470, 180);
  stain.addColorStop(0, 'rgba(82,70,50,.24)'); stain.addColorStop(1, 'rgba(82,70,50,0)');
  g.fillStyle = stain; g.fillRect(0, 0, 512, 512);
  const stain2 = g.createRadialGradient(40, 30, 6, 40, 30, 130);
  stain2.addColorStop(0, 'rgba(250,246,234,.22)'); stain2.addColorStop(1, 'rgba(250,246,234,0)');
  g.fillStyle = stain2; g.fillRect(0, 0, 512, 512);
  g.fillStyle = 'rgba(78,64,44,.42)'; g.fillRect(0, 500, 512, 12);
  g.strokeStyle = 'rgba(96,80,56,.35)'; g.lineWidth = 1;
  for (let k = 0; k < 80; k++) { const x = Math.random() * 512; g.beginPath(); g.moveTo(x, 500); g.lineTo(x + (Math.random() - .5) * 8, 512); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const clothUniforms = { uTime: { value: 0 }, uWind: { value: .82 }, uDusk: { value: 0 } }
const CLOTH_COLOR = [
  'float foldA = sin(vSail.x*18. + sin(vSail.y*7.)*1.2);',
  'float foldB = sin(vSail.x*31. - vSail.y*9. + 1.3);',
  'float fold = .5 + .5*(foldA*.6 + foldB*.4);',
  'diffuseColor.rgb *= .83 + .24*fold;',
  // vertical volume: lit head -> shadowed, slightly cool foot (vSail.y=1 at the head)
  'float vgrad = smoothstep(0.05, 1.0, vSail.y);',
  'diffuseColor.rgb *= mix(.70, 1.09, vgrad);',
  'diffuseColor.rgb = mix(diffuseColor.rgb * vec3(.86,.92,1.06) + vec3(.006,.009,.016), diffuseColor.rgb, vgrad);',
  'diffuseColor.rgb *= 1. - .15*smoothstep(.22, 0., vSail.y);',
  'diffuseColor.rgb *= .97 + .06*fold*smoothstep(.3,.9,vSail.y);'
].join('\n')
const CLOTH_OUT = [
  'float thin = .5 + .5*sin(vSail.x*12.57 + vSail.y*4.0);',
  'float nightF = smoothstep(.35, .85, uDusk);',
  // fake translucency: warm by day; weak and cool at dusk/night so cloth is not uniformly warm',
  'vec3 transTint = mix(vec3(1.0,.80,.58), vec3(.50,.63,.92), nightF);',
  'float transAmp = mix(0.13, 0.024, nightF);',
  'vec3 trans = diffuseColor.rgb * transTint * transAmp * (0.55 + .75*thin) * (0.55 + .45*uWind);',
  // warm lantern spill stays local to the stern lanterns',
  'float lampDist = distance(vClothP, vec3(-5.6, 5.0, .5));',
  'float lampFall = smoothstep(8.0, 1.0, lampDist);',
  'vec3 lamp = vec3(1.0,.55,.20) * nightF * lampFall * lampFall * 0.55 * (.55 + .45*thin);',
  'outgoingLight += trans + lamp;',
  '#include <opaque_fragment>'
].join('\n')
function makeClothMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: sailTexture(), vertexColors: true, roughness: .9, metalness: 0, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'pirate-cloth-v2'
  m.onBeforeCompile = shader => {
    shader.uniforms.uTime = clothUniforms.uTime;
    shader.uniforms.uWind = clothUniforms.uWind;
    shader.uniforms.uDusk = clothUniforms.uDusk;
    shader.vertexShader = 'uniform float uTime, uWind;\nattribute vec2 sail;\nvarying vec3 vClothP;\nvarying vec2 vClothUV;\nvarying vec2 vSail;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvClothP = position;\nvClothUV = uv;\nvSail = sail;\nfloat sway = sin(uTime*1.5 + position.y*1.15 + position.z*.75) + .45*sin(uTime*2.7 - position.y*2.1 + position.x*1.9);\ntransformed.x += sway * .07 * (1.-vSail.y) * (.5 + .65*uWind);')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.x += cos(uTime*1.5 + position.y*1.15 + position.z*.75) * .05 * (1.-vSail.y) * (.45 + .6*uWind);');
    shader.fragmentShader = 'uniform float uTime, uWind, uDusk;\nvarying vec3 vClothP;\nvarying vec2 vClothUV;\nvarying vec2 vSail;\n' + NOISE_GLSL + '\n' + shader.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + CLOTH_COLOR)
      .replace('#include <opaque_fragment>', CLOTH_OUT);
  };
  return m;
}

const flagUniforms = { uTime: { value: 0 } }
function skullTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 320
  const g = c.getContext('2d');
  g.beginPath(); g.moveTo(0, 0); g.lineTo(512, 0);
  const edge = [[512, 24], [486, 38], [510, 62], [494, 94], [508, 122], [470, 144], [496, 172], [478, 202], [504, 232], [470, 252], [490, 282], [462, 300], [468, 320]];
  for (const [x, y] of edge) g.lineTo(x, y);
  g.lineTo(0, 320); g.closePath();
  const bg = g.createLinearGradient(0, 0, 0, 320); bg.addColorStop(0, '#1c1c24'); bg.addColorStop(1, '#0f0f15');
  g.fillStyle = bg; g.fill();
  // cloth folds
  for (let x = 0; x < 512; x += 54) {
    const fd = g.createLinearGradient(x, 0, x + 54, 0); fd.addColorStop(0, 'rgba(255,255,255,0)'); fd.addColorStop(.5, 'rgba(255,255,255,.07)'); fd.addColorStop(1, 'rgba(0,0,0,.16)');
    g.fillStyle = fd; g.fillRect(x, 0, 54, 320);
  }
  g.strokeStyle = 'rgba(236,222,190,.55)'; g.lineWidth = 3; g.setLineDash([9, 6]);
  g.beginPath(); g.moveTo(10, 12); g.lineTo(10, 306); g.moveTo(14, 12); g.lineTo(470, 12); g.stroke(); g.setLineDash([]);
  // crossbones
  g.strokeStyle = '#eadfc4'; g.lineCap = 'round'; g.lineWidth = 22;
  g.beginPath(); g.moveTo(150, 226); g.lineTo(330, 112); g.moveTo(150, 112); g.lineTo(330, 226); g.stroke();
  g.fillStyle = '#eadfc4';
  for (const [x, y] of [[140, 232], [160, 220], [140, 106], [160, 118], [320, 118], [340, 106], [320, 220], [340, 232]]) { g.beginPath(); g.arc(x, y, 15, 0, TAU); g.fill(); }
  // skull
  g.fillStyle = '#efe4c9';
  g.beginPath(); g.arc(240, 148, 64, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(196, 192); g.quadraticCurveTo(200, 246, 222, 250); g.lineTo(258, 250); g.quadraticCurveTo(280, 246, 284, 192); g.closePath(); g.fill();
  g.fillStyle = '#12121a';
  g.beginPath(); g.ellipse(214, 148, 19, 23, .15, 0, TAU); g.fill();
  g.beginPath(); g.ellipse(266, 148, 19, 23, -.15, 0, TAU); g.fill();
  g.beginPath(); g.moveTo(240, 168); g.lineTo(230, 190); g.lineTo(250, 190); g.closePath(); g.fill();
  g.fillStyle = '#12121a'; for (let k = 0; k < 4; k++) g.fillRect(222 + k * 10, 214, 4, 32);
  g.strokeStyle = 'rgba(120,96,60,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(222, 120); g.lineTo(232, 136); g.lineTo(226, 150); g.stroke();
  // frayed holes near the fly
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of [[438, 52, 9], [470, 118, 7], [446, 196, 11], [480, 266, 8], [402, 288, 6], [492, 300, 10], [456, 26, 6]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function pennantTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 72
  const g = c.getContext('2d');
  g.beginPath(); g.moveTo(0, 5);
  for (let x = 0; x <= 512; x += 32) g.lineTo(x, 5 + (x > 400 ? (hash(x, 3) - .5) * 6 : 0));
  g.lineTo(512, 10); g.lineTo(452, 24); g.lineTo(512, 38); g.lineTo(512, 62); g.lineTo(468, 66); g.lineTo(488, 72); g.lineTo(0, 72); g.closePath();
  const bg = g.createLinearGradient(0, 0, 0, 72); bg.addColorStop(0, '#c23129'); bg.addColorStop(.55, '#a3241f'); bg.addColorStop(1, '#761714');
  g.fillStyle = bg; g.fill();
  for (let x = 20; x < 512; x += 46) { g.fillStyle = 'rgba(0,0,0,.14)'; g.fillRect(x, 0, 12, 72); g.fillStyle = 'rgba(255,180,120,.10)'; g.fillRect(x + 14, 0, 8, 72); }
  g.fillStyle = 'rgba(240,200,110,.75)'; g.fillRect(0, 6, 14, 60);
  g.globalCompositeOperation = 'destination-out';
  for (const [x, y, r] of [[470, 20, 6], [496, 44, 7], [446, 58, 4], [500, 16, 5]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  g.globalCompositeOperation = 'source-over';
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function nameTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128
  const g = c.getContext('2d');
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = '#2c1a0f'; g.strokeStyle = '#c89a4a'; g.lineWidth = 6;
  g.beginPath(); g.roundRect(6, 10, 500, 108, 14); g.fill(); g.stroke();
  g.strokeStyle = 'rgba(200,154,74,.55)'; g.lineWidth = 2; g.beginPath(); g.roundRect(18, 22, 476, 84, 8); g.stroke();
  const gl = g.createLinearGradient(0, 30, 0, 104); gl.addColorStop(0, '#f4d58c'); gl.addColorStop(.55, '#d7ac5c'); gl.addColorStop(1, '#9c7434');
  g.fillStyle = gl; g.font = '700 62px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('SEA  WOLF', 256, 68);
  g.fillStyle = '#d7ac5c'; for (const x of [42, 470]) { g.beginPath(); g.arc(x, 64, 7, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function waveMaterial(map, key) {
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .92, metalness: 0 })
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = sh => {
    sh.uniforms.uTime = flagUniforms.uTime;
    sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat fw = smoothstep(0.0, 1.0, uv.x);\ntransformed.z += (sin(uTime*3.1 + position.x*2.4 + position.y*1.8)*.22 + sin(uTime*5.3 + position.x*5.2 + position.y*.7)*.07) * fw;\ntransformed.y += sin(uTime*2.2 + position.x*2.1) * .11 * fw * fw;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat fwN = smoothstep(0.0, 1.0, uv.x);\nobjectNormal.z += cos(uTime*3.1 + position.x*2.4 + position.y*1.8) * .35 * fwN;');
  };
  return m;
}

function makeFlag(w, h, segW, segH, mat, x, y, z) {
  const geo = new THREE.PlaneGeometry(w, h, segW, segH);
  geo.translate(w / 2, 0, 0);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z); mesh.rotation.y = Math.PI; mesh.castShadow = false; mesh.userData.reflect = true;
  return mesh;
}

function buildShip(scene, materials) {
  const SX = 170.46, SZ = 109.26;
  const ship = new THREE.Group();
  ship.position.set(SX, 0, SZ);
  const toIsland = V(25, 0, -16).normalize();
  ship.rotation.y = Math.atan2(-toIsland.z, toIsland.x) + 0.14;
  scene.add(ship);

  const wood = new Batch(), gold = new Batch(), cloth = new Batch(), glow = new Batch();
  const linePts = [];
  const addLine = (a, b) => linePts.push(a.x, a.y, a.z, b.x, b.y, b.z);

  // ---------- hull parametric surface ----------
  const Lh = 10.5, B = 2.75;
  const sheer = x => { const u = x / Lh; return 2.95 + (u < 0 ? 1.0 * pow(-u, 1.3) : 1.05 * pow(max(0, (u - 0.2) / 0.8), 1.25)); };
  const keel = x => -1.15 + 0.55 * pow(abs(x / Lh), 2.4);
  const half = x => { const u = x / Lh; if (u >= 0) return B * pow(max(0, 1 - pow(min(1, u), 2.2)), .55); const t = min(1, -u * .86); return B * pow(max(.03, 1 - pow(t, 2.6)), .5); };
  const sect = (x, v) => { const b = half(x), d = sheer(x), k = keel(x); const w = b * pow(sin(v * PI / 2), .62) * (1 - .11 * pow(v, 3)); const y = k + (d - k) * pow(v, .84); return [y, w]; };
  const wAt = (x, y) => { const k = keel(x), d = sheer(x); const v = clamp01((y - k) / (d - k)); return half(x) * pow(sin(v * PI / 2), .62) * (1 - .11 * pow(v, 3)); };
  const deckY = () => 2.25;

  const strakePal = [0x2a221a, 0x4d2c19, 0x653a20, 0x57301b, 0x74221f, 0x1b2d4a, 0x223654, 0x17263f];
  const strakeCol = (x, v) => {
    const i = v < .12 ? 0 : v < .26 ? 1 : v < .40 ? 2 : v < .53 ? 3 : v < .62 ? 4 : v < .74 ? 5 : v < .88 ? 6 : 7;
    const col = hex(strakePal[i], .88 + .22 * hash(Math.round(x * 3.1), i));
    if (v < .3) col.lerp(hex(0x1e2a24), .5 * (1 - v / .3));
    return col;
  };
  const HR = 37, HC = 21, HM = 10;
  wood.grid(HR, HC, (r, c) => {
    const x = -Lh + 2 * Lh * r / (HR - 1);
    let side, v; if (c <= HM) { side = -1; v = 1 - c / HM; } else { side = 1; v = (c - HM) / HM; }
    const [y, w] = sect(x, v);
    return V(x, y, side * w);
  }, (r, c) => {
    const x = -Lh + 2 * Lh * r / (HR - 1);
    const v = c <= HM ? 1 - c / HM : (c - HM) / HM;
    return strakeCol(x, v);
  });

  const waleGrid = (v0, v1, color, off, batch) => {
    for (const side of [-1, 1]) {
      batch.grid(37, 2, (r, c) => {
        const x = -Lh + 2 * Lh * r / 36;
        const v = c ? v1 : v0;
        const [y, w] = sect(x, v);
        return V(x, y, side * (w + off));
      }, (r, c) => hex(color, .86 + .26 * hash(r, c + v0 * 40)));
    }
  };
  waleGrid(.62, .655, 0xc89a4a, .032, gold);
  waleGrid(.90, .93, 0xc89a4a, .032, gold);
  waleGrid(.125, .155, 0x2a2018, .025, wood);
  // sheer cap rail
  for (const side of [-1, 1]) {
    wood.grid(37, 2, (r, c) => {
      const x = -Lh + 2 * Lh * r / 36;
      return V(x, sheer(x) + (c ? .085 : -.02), side * (half(x) * .89 + .02));
    }, (r, c) => hex(c ? 0x6b4526 : 0x4a2d1a));
  }

  // keel, stem post, rudder
  const keelPts = [];
  for (let i = 0; i <= 16; i++) { const x = -Lh * .94 + 2 * Lh * .94 * i / 16; keelPts.push(V(x, keel(x) - .02, 0)); }
  wood.chain(0x2f2418, keelPts, .16, .14);
  wood.chain(0x4a2d1a, [V(9.8, -0.55, 0), V(10.4, .45, 0), V(10.72, 1.55, 0), V(10.82, 2.65, 0), V(10.7, 3.4, 0)], .23, .15);
  gold.ball(0xc89a4a, 10.68, 3.46, 0, .17, .11, .17);
  wood.box(0x3a2416, -10.74, -0.6, 0, .5, 1.45, .12);
  gold.box(0xb08a48, -10.74, 0.0, 0, .54, .07, .15);
  gold.box(0xb08a48, -10.74, -0.9, 0, .54, .07, .15);
  wood.bar(0x3a2416, V(-10.62, .18, 0), V(-9.9, 1.95, 0), .05);

  // ---------- stern transom (curved) ----------
  const transomX = (z, y) => -10.42 - 0.30 * cos(z / 1.55 * PI / 2) + 0.05 * (y - 3.0);
  wood.grid(9, 9, (r, c) => {
    const y = 1.25 + (4.42 - 1.25) * r / 8;
    const z = -1.52 + 3.04 * c / 8;
    return V(transomX(z, y), y, z);
  }, (r, c) => {
    const y = 1.25 + (4.42 - 1.25) * r / 8;
    const k = .88 + .2 * hash(r, c + 31);
    if (y < 1.95) return hex(0x1f2b25, k);
    if (y > 4.12) return hex(0x17263f, k);
    if (y > 3.62 && y < 3.8) return hex(0xc89a4a, k);
    if (y > 2.72 && y < 2.92) return hex(0x74221f, k);
    return hex(0x59331e, k);
  });

  const sternWindow = (cy, cz, w, h, detail) => {
    const x = transomX(cz, cy) - .045;
    wood.box(0x2a1a0e, x + .01, cy, cz, .11, h + .22, w + .22);
    gold.box(0xc89a4a, x - .055, cy + h / 2 + .13, cz, .075, .055, w + .32);
    gold.box(0xc89a4a, x - .055, cy - h / 2 - .13, cz, .075, .065, w + .36);
    glow.box(0xffc066, x - .045, cy, cz, .05, h, w);
    glow.box(0xffe0a0, x - .058, cy + h * .12, cz, .03, h * .55, w * .55);
    wood.box(0x1c120a, x - .08, cy, cz, .05, h, .055);
    wood.box(0x1c120a, x - .08, cy + (detail ? h * .18 : 0), cz, .05, .05, w);
    if (detail) wood.box(0x1c120a, x - .08, cy - h * .18, cz, .05, .05, w);
    gold.box(0xc89a4a, x - .09, cy, cz + w / 2 + .05, .04, h + .14, .04);
    gold.box(0xc89a4a, x - .09, cy, cz - w / 2 - .05, .04, h + .14, .04);
  };
  for (const zz of [-1.02, 0, 1.02]) sternWindow(3.13, zz, .70, .86, true);
  for (const zz of [-1.04, 0, 1.04]) sternWindow(3.99, zz, .42, .32, false);

  // quarter galleries
  for (const side of [-1, 1]) {
    const gx0 = -10.15, gx1 = -8.35, gy0 = 3.15, gy1 = 4.3, gz0 = 1.42, gz1 = 1.82;
    wood.box(0x4a2d1a, (gx0 + gx1) / 2, (gy0 + gy1) / 2, side * (gz0 + gz1) / 2, gx1 - gx0, gy1 - gy0, gz1 - gz0);
    wood.bar(0x5a3a22, V(gx0, gy1 + .05, side * (gz0 + gz1) / 2), V(gx1, gy1 + .05, side * (gz0 + gz1) / 2), .24);
    gold.box(0xc89a4a, (gx0 + gx1) / 2, gy1 - .01, side * (gz1 + .02), gx1 - gx0 + .1, .06, .06);
    gold.box(0xc89a4a, (gx0 + gx1) / 2, gy0 - .01, side * (gz1 + .02), gx1 - gx0 + .1, .07, .07);
    for (const wx of [gx0 + .55, gx1 - .45]) {
      wood.box(0x2a1a0e, wx, 3.74, side * (gz1 + .01), .50, .64, .06);
      glow.box(0xffc066, wx, 3.74, side * (gz1 + .028), .38, .50, .05);
      wood.box(0x1c120a, wx, 3.74, side * (gz1 + .055), .04, .50, .04);
      gold.box(0xc89a4a, wx, 3.74, side * (gz1 + .065), .03, .58, .03);
    }
  }

  // ---------- decks ----------
  const mainDeck = (x0, x1, yf, seed, rows = 14, cols = 7) => {
    wood.grid(rows + 1, cols + 1, (r, c) => {
      const x = x0 + (x1 - x0) * r / rows;
      const hw = max(.15, wAt(x, yf(x)) * .93);
      const z = -hw + 2 * hw * c / cols;
      return V(x, yf(x) + .07 * (1 - pow(c / cols * 2 - 1, 2)), z);
    }, (r, c) => {
      const edge = c === 0 || c === cols;
      return hex(edge ? 0x6a4829 : (c % 2 ? 0x8b6a44 : 0x7f603d), .86 + .22 * hash(r, c + seed));
    });
  };
  mainDeck(-4.2, 6.0, () => 2.25, 3, 15, 7);
  const qdY = x => 3.02 + .26 * clamp01((-x - 4.2) / 6.1);
  mainDeck(-10.25, -4.2, qdY, 7, 12, 6);
  const fcY = x => 3.0 + .22 * clamp01((x - 6.0) / 4.0);
  mainDeck(6.0, 10.05, fcY, 11, 8, 5);

  // quarterdeck front bulkhead + balustrade + stairs
  wood.box(0x4f3120, -4.2, 2.64, 0, .14, .78, 4.1);
  wood.box(0x1c120a, -4.27, 2.62, .85, .06, .62, .6);
  gold.box(0xc89a4a, -4.29, 2.95, .85, .04, .05, .72);
  const houseY = 4.5;
  for (const side of [-1, 1]) {
    let prev = null;
    for (let k = 0; k <= 9; k++) {
      const x = -10.2 + (10.2 - 4.35) * k / 9;
      const z = side * (wAt(x, qdY(x)) * .9 + .02);
      const yb = qdY(x);
      wood.bar(0x3a2416, V(x, yb, z), V(x, yb + .52, z), .04);
      gold.ball(0xd7ac5c, x, yb + .56, z, .055);
      if (prev) wood.bar(0x3a2416, prev, V(x, yb + .52, z), .038);
      prev = V(x, yb + .52, z);
    }
  }
  for (let k = 0; k <= 8; k++) {
    const z = -wAt(-4.25, 3.0) * .88 + 2 * wAt(-4.25, 3.0) * .88 * k / 8;
    wood.bar(0x3a2416, V(-4.25, 3.02, z), V(-4.25, 3.56, z), .038);
    gold.ball(0xd7ac5c, -4.25, 3.6, z, .05);
  }
  wood.bar(0x3a2416, V(-4.25, 3.56, -wAt(-4.25, 3.0) * .88), V(-4.25, 3.56, wAt(-4.25, 3.0) * .88), .045);
  for (let k = 0; k < 5; k++) wood.box(0x7a5632, -3.3 - k * .22, 2.32 + k * .17, .95, .26, .09, 1.1);
  wood.bar(0x3a2416, V(-3.3, 3.28, .42), V(-4.15, 3.86, .42), .045);
  wood.bar(0x3a2416, V(-3.3, 2.3, .42), V(-3.3, 3.28, .42), .05);
  wood.bar(0x3a2416, V(-4.15, 3.02, .42), V(-4.15, 3.86, .42), .05);
  gold.ball(0xd7ac5c, -3.3, 3.3, .42, .06);
  gold.ball(0xd7ac5c, -4.15, 3.88, .42, .06);

  // poop deck (roof of the stern house) + deckhouse walls + windows
  wood.grid(9, 7, (r, c) => {
    const x = -10.42 + 3.72 * r / 8;
    const z = -1.34 + 2.68 * c / 6;
    return V(x, houseY + .07 * (1 - pow(z / 1.4, 2)) + .07 * clamp01((-x - 6.7) / 3.7), z);
  }, (r, c) => hex(c % 2 ? 0x8b6a44 : 0x7f603d, .86 + .2 * hash(r, c + 17)));
  wood.box(0x4a2d1a, -6.7, 3.86, 0, .14, 1.34, 2.6);
  wood.box(0x1c120a, -6.62, 3.55, .74, .06, .68, .56);
  wood.box(0x1c120a, -6.62, 3.82, -.55, .06, .44, .56);
  glow.box(0xffc066, -6.6, 3.82, -.55, .04, .34, .44);
  wood.box(0x1c120a, -6.6, 3.82, -.55, .05, .34, .04);
  for (const side of [-1, 1]) {
    wood.box(0x4a2d1a, -8.5, 3.86, side * 1.3, 3.6, 1.34, .12);
    wood.box(0x2a1a0e, -7.55, 3.95, side * 1.33, .55, .55, .07);
    glow.box(0xffc066, -7.55, 3.95, side * 1.36, .42, .42, .05);
    wood.box(0x1c120a, -7.55, 3.95, side * 1.38, .04, .42, .04);
  }

  // taffrail: curved gold rail, balusters, crest, lanterns
  {
    const railPts = [];
    for (let k = 0; k <= 8; k++) { const z = -1.52 + 3.04 * k / 8; railPts.push(V(transomX(z, 4.42) - .06, 5.12, z)); }
    for (let k = 0; k < 8; k++) gold.bar(0xc89a4a, railPts[k], railPts[k + 1], .055);
    for (let k = 0; k <= 12; k++) {
      const z = -1.42 + 2.84 * k / 12;
      const x = transomX(z, 4.42) - .05;
      const base = 5.12 - .56;
      wood.bar(0x3a2416, V(x, houseY + .06, z), V(x, base, z), .045);
      gold.ball(0xd7ac5c, x, (houseY + .06 + base) / 2, z, .085, .13, .085);
    }
    for (const side of [-1, 1]) {
      let prev = null;
      for (let k = 0; k <= 8; k++) {
        const x = -10.25 + 3.5 * k / 8;
        const z = side * 1.34;
        wood.bar(0x3a2416, V(x, houseY + .04, z), V(x, 5.28, z), .045);
        gold.ball(0xd7ac5c, x, 5.32, z, .05);
        if (prev) gold.bar(0xc89a4a, prev, V(x, 5.26, z), .045);
        prev = V(x, 5.26, z);
      }
    }
    // carved gold crest in the centre of the taffrail
    gold.torus(0xe2b25e, transomX(0, 4.42) - .12, 5.46, 0, .27, 0, PI / 2, 0, .55);
    gold.ball(0xf2c14e, transomX(0, 4.42) - .12, 5.46, 0, .12);
    for (const s of [-1, 1]) gold.cone(0xd7ac5c, transomX(0, 4.42) - .12, 5.62, s * .30, .09, .42, .09, 0, s * .7);
  }
  const lantern = (x, y, z, s = 1) => {
    wood.bar(0x2a1d14, V(x + .62 * s, y - .72 * s, z), V(x + .30 * s, y - .20 * s, z), .055 * s);
    wood.bar(0x2a1d14, V(x + .30 * s, y - .20 * s, z), V(x, y, z), .05 * s);
    gold.torus(0xc89a4a, x + .22 * s, y - .28 * s, z, .17 * s, 0, 0, 0, .85);
    glow.ball(0xffb347, x, y + .18 * s, z, .20 * s);
    glow.ball(0xffe0a0, x, y + .18 * s, z, .12 * s);
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + PI / 4;
      gold.bar(0xc89a4a, V(x + cos(a) * .17 * s, y, z + sin(a) * .17 * s), V(x + cos(a) * .15 * s, y + .40 * s, z + sin(a) * .15 * s), .02 * s);
    }
    gold.torus(0xc89a4a, x, y + .40 * s, z, .16 * s, PI / 2, 0, 0, .8);
    gold.cone(0xd7ac5c, x, y + .52 * s, z, .18 * s, .17 * s, .18 * s);
    gold.ball(0xf2c14e, x, y + .64 * s, z, .06 * s);
    wood.torus(0x2a1d14, x, y - .01 * s, z, .17 * s, PI / 2, 0, 0, .7);
  };
  lantern(-10.78, 5.42, 1.42, 1.0);
  lantern(-10.78, 5.42, -1.42, 1.0);
  lantern(-10.95, 6.08, 0, .82);

  // ---------- forecastle, bow, figurehead, bowsprit ----------
  wood.box(0x4f3120, 6.02, 2.63, 0, .15, .76, 3.15);
  wood.box(0x1c120a, 6.1, 2.6, .5, .06, .62, .62);
  gold.box(0xc89a4a, 6.12, 2.94, .5, .04, .05, .74);
  for (let k = 0; k < 3; k++) wood.box(0x7a5632, 6.3 + k * .24, 2.32 + k * .23, -1.0, .26, .09, .95);
  for (const side of [-1, 1]) {
    let prev = null;
    for (let k = 0; k <= 6; k++) {
      const x = 6.15 + 3.7 * k / 6;
      const yb = fcY(x);
      const z = side * (wAt(x, yb) * .9 + .03);
      wood.bar(0x3a2416, V(x, yb - .02, z), V(x, yb + .55, z), .042);
      gold.ball(0xd7ac5c, x, yb + .58, z, .05);
      if (prev) wood.bar(0x3a2416, prev, V(x, yb + .52, z), .038);
      prev = V(x, yb + .52, z);
    }
  }
  const bw = wAt(9.85, fcY(9.85)) * .9;
  wood.bar(0x3a2416, V(9.85, fcY(9.85) + .52, -bw), V(10.15, fcY(10) + .56, 0), .04);
  wood.bar(0x3a2416, V(10.15, fcY(10) + .56, 0), V(9.85, fcY(9.85) + .52, bw), .04);
  // bell arch
  wood.bar(0x3a2416, V(7.3, fcY(7.3), -.42), V(7.3, fcY(7.3) + .74, -.42), .045);
  wood.bar(0x3a2416, V(7.3, fcY(7.3), .42), V(7.3, fcY(7.3) + .74, .42), .045);
  wood.bar(0x3a2416, V(7.3, fcY(7.3) + .74, -.5), V(7.3, fcY(7.3) + .74, .5), .05);
  gold.ball(0xd7ac5c, 7.3, fcY(7.3) + .52, 0, .16, .2, .16);
  wood.bar(0x3a2416, V(7.3, fcY(7.3) + .6, 0), V(7.3, fcY(7.3) + .78, 0), .02);
  // bow lantern
  wood.bar(0x3a2416, V(9.15, fcY(9.15), 0), V(9.15, fcY(9.15) + 1.3, 0), .05);
  wood.bar(0x3a2416, V(9.15, fcY(9.15) + 1.24, 0), V(9.52, fcY(9.15) + 1.36, 0), .04);
  glow.ball(0xffb347, 9.6, fcY(9.15) + 1.18, 0, .14);
  glow.ball(0xffe0a0, 9.6, fcY(9.15) + 1.18, 0, .08);
  gold.cone(0xd7ac5c, 9.6, fcY(9.15) + 1.32, 0, .11, .11, .11);
  // main-deck and forecastle lantern posts (practicals at dusk/night)
  wood.bar(0x3a2416, V(1.9, 2.25, -1.62), V(1.9, 3.4, -1.62), .045);
  wood.bar(0x3a2416, V(1.9, 3.34, -1.62), V(1.72, 3.52, -1.62), .036);
  glow.ball(0xffb347, 1.66, 3.42, -1.62, .13);
  gold.cone(0xd7ac5c, 1.66, 3.56, -1.62, .1, .1, .1);
  wood.bar(0x3a2416, V(6.75, fcY(6.75), 1.56), V(6.75, fcY(6.75) + .95, 1.56), .04);
  wood.bar(0x3a2416, V(6.75, fcY(6.75) + .9, 1.56), V(6.6, fcY(6.75) + 1.06, 1.56), .032);
  glow.ball(0xffb347, 6.55, fcY(6.75) + .99, 1.56, .11);
  gold.cone(0xd7ac5c, 6.55, fcY(6.75) + 1.11, 1.56, .09, .09, .09);
  // bowsprit, jib boom, spritsail yard, dolphin striker
  wood.chain(0x4a2d1a, [V(9.2, 3.25, 0), V(12.6, 4.98, 0), V(16.5, 6.85, 0), V(19.8, 8.75, 0)], .24, .13);
  wood.chain(0x4a2d1a, [V(16.0, 6.68, 0), V(19.5, 8.3, 0), V(23.2, 10.25, 0)], .11, .06);
  wood.chain(0x4a2d1a, [V(16.9, 7.05, -2.35), V(16.9, 7.05, 0), V(16.9, 7.05, 2.35)], .055, .085);
  for (const s of [-1, 1]) gold.ball(0xd7ac5c, 16.9, 7.05, s * 2.38, .07);
  wood.bar(0x3a2416, V(18.05, 7.72, 0), V(18.4, 5.5, 0), .045);
  wood.bar(0x3a2416, V(18.4, 5.5, 0), V(10.4, .95, 0), .032);
  for (const side of [-1, 1]) {
    wood.bar(0x3a2416, V(12.7, 5.08, 0), V(8.6, sheer(8.6), side * wAt(8.6, sheer(8.6)) * .95), .03);
    wood.bar(0x3a2416, V(18.2, 5.6, 0), V(10.3, 1.1, side * .55), .026);
    wood.bar(0x3a2416, V(16.9, 7.0, side * 2.3), V(9.6, 3.2, 0), .024);
  }
  gold.ball(0xc89a4a, 23.24, 10.27, 0, .09);
  gold.ball(0xc89a4a, 19.84, 8.79, 0, .15);
  // figurehead: gilded sea serpent, enlarged so it reads from the stern-quarter hero view
  {
    const fw = 0x9a6634, fg = 0xd9a94f;
    gold.torus(fg, 10.16, 2.6, 0, .26, 0, 0, 0, .8);
    wood.chain(fw, [V(10.35, 2.5, 0), V(11.05, 2.82, 0), V(11.75, 3.28, 0), V(12.25, 3.82, 0), V(12.62, 4.18, 0)], .25, .18);
    wood.ball(fw, 11.3, 3.05, 0, .32, .26, .27);
    wood.ball(fw, 12.78, 4.22, 0, .40, .32, .30);
    wood.ball(fw, 13.22, 4.08, 0, .31, .18, .20);
    gold.cone(fg, 13.45, 3.9, 0, .15, .30, .16, 0, -1.35);
    wood.cone(0x7a4a22, 13.38, 4.26, 0, .14, .25, .15, 0, -1.2);
    gold.chain(fg, [V(12.74, 4.42, .12), V(12.34, 4.66, .24), V(11.86, 4.64, .3)], .062, .022);
    gold.chain(fg, [V(12.74, 4.42, -.12), V(12.34, 4.66, -.24), V(11.86, 4.64, -.3)], .062, .022);
    wood.ball(0x2a1509, 12.98, 4.32, .21, .07); wood.ball(0x2a1509, 12.98, 4.32, -.21, .07);
    for (let k = 0; k < 6; k++) {
      const t = k / 5, x = 12.5 - t * 1.85, y = 4.32 - t * .86;
      gold.cone(k % 2 ? fg : 0xc08a40, x, y + .2, 0, .12, .38, .07, 0, -.85 - t * .4);
    }
    wood.chain(fw, [V(10.3, 2.44, 0), V(9.85, 2.24, 0), V(9.5, 2.44, 0)], .16, .1);
    gold.torus(fg, 9.38, 2.6, 0, .17, 0, 0, 0, .8);
  }

  // ---------- masts, yards ----------
  const main = { x: -.5, h: 16.4, rake: -.9, top: 9.9, deck: 2.25 };
  const fore = { x: 4.4, h: 12.6, rake: -.5, top: 8.0, deck: 2.25 };
  const miz = { x: -6.2, h: 10.6, rake: -.9, top: 7.4, deck: 3.15 };
  const masts = [main, fore, miz];
  const mAt = (m, y) => m.x + m.rake * clamp01((y - m.deck) / (m.h - m.deck));
  const MP = (m, y) => V(mAt(m, y), y, 0);
  for (const m of masts) {
    wood.chain(0x4a2d1a, [MP(m, m.deck - .8), MP(m, (m.deck + m.top) / 2), MP(m, m.top)], .30, .255);
    wood.chain(0x3f2716, [MP(m, m.top), MP(m, (m.top + m.h * .82) / 2), MP(m, m.h * .82)], .17, .14);
    wood.chain(0x3f2716, [MP(m, m.h * .82), MP(m, m.h)], .11, .082);
    const cx = mAt(m, m.top + .1);
    wood.box(0x2f1d10, cx, m.top + .14, 0, .58, .18, .44);
    wood.box(0x2f1d10, mAt(m, m.h * .82 + .08), m.h * .82 + .1, 0, .44, .14, .34);
    wood.box(0x3a2416, cx, m.top + .30, 0, .95, .09, .13);
    wood.box(0x3a2416, cx, m.top + .30, 0, .13, .09, .95);
    wood.add(new THREE.CylinderGeometry(1, .72, 1, 8), 0x5a3a22, cx, m.top - .12, 0, .66, .22, .66);
    gold.torus(0xc89a4a, cx, m.top + .02, 0, .62, PI / 2, 0, 0, .09);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU;
      wood.bar(0x3a2416, V(cx + cos(a) * .60, m.top + .02, sin(a) * .60), V(cx + cos(a) * .60, m.top + .44, sin(a) * .60), .028);
    }
    gold.torus(0xc89a4a, cx, m.top + .44, 0, .60, PI / 2, 0, 0, .07);
    for (const fy of [.22, .38, .52]) {
      const wy = m.deck + (m.top - m.deck) * fy, wx = mAt(m, wy);
      wood.torus(0x2a1d14, wx, wy, 0, .27, PI / 2, 0, 0, .24);
    }
    wood.bar(0x3a2416, MP(m, m.h - .25), V(mAt(m, m.h), m.h + .1, 0), .05);
    gold.ball(0xf2c14e, mAt(m, m.h), m.h + .16, 0, .12);
  }
  const yardAt = [];
  const yard = (m, y, halfW, r = .085) => {
    yardAt.push([m, y, halfW]);
    const x = mAt(m, y);
    wood.chain(0x4a2d1a, [V(x, y, -halfW), V(x, y, 0)], r * .58, r);
    wood.chain(0x4a2d1a, [V(x, y, 0), V(x, y, halfW)], r, r * .58);
    for (const s of [-1, 1]) gold.ball(0xd7ac5c, x, y, s * (halfW + .04), .075);
    wood.torus(0x2a1d14, x, y, 0, r + .02, PI / 2, 0, 0, .3);
    return V(x, y, 0);
  };
  yard(main, 7.0, 4.5); yard(main, 10.9, 3.7); yard(main, 14.2, 2.75);
  yard(fore, 6.6, 3.95); yard(fore, 10.0, 3.1); yard(fore, 12.15, 1.85);
  yard(miz, 9.15, 1.9);
  // gaff & boom for the spanker
  const gaffF = MP(miz, 8.5), gaffA = V(-9.9, 9.5, 0);
  const boomF = MP(miz, 5.75), boomA = V(-10.0, 5.5, 0);
  wood.chain(0x4a2d1a, [gaffF, gaffA], .09, .055);
  wood.chain(0x4a2d1a, [boomF, boomA], .1, .06);
  gold.ball(0xd7ac5c, gaffA.x, gaffA.y, 0, .07); gold.ball(0xd7ac5c, boomA.x, boomA.y, 0, .07);

  // ---------- sails ----------
  const sailCol = (u, v, seed) => {
    const shade = .84 + .16 * sin(seed * 1.3 + u * 5.5 + v * 3.1);
    const edge = 1 - .16 * pow(abs(u * 2 - 1), 4) - .1 * clamp01((v - .75) / .25);
    return hex(0xfff1d8, shade * edge);
  };
  const sailTexUV = (seed, R, C) => {
    let su = .40 + .14 * hash(seed, 11), ou = hash(seed, 12) * (1 - su);
    let sv = .72 + .24 * hash(seed, 13), ov = hash(seed, 14) * (1 - sv);
    let mir = hash(seed, 15) > .5;
    if (seed === 14) { su = .50; ou = .44; sv = .86; ov = .03; mir = false; }
    return (r, c) => [ou + (mir ? 1 - c / C : c / C) * su, ov + (1 - r / R) * sv];
  };
  const sailCoord = (R, C) => (r, c) => [c / C, 1 - r / R];
  const squareSail = (m, yTop, yBot, hTop, hBot, bulge, seed) => {
    const R = 10, C = 13, mx = mAt(m, yTop);
    cloth.grid(R + 1, C + 1, (r, c) => {
      const v = r / R, u = c / C, uu = u * 2 - 1;
      const hw = hTop + (hBot - hTop) * v;
      let y = yTop + (yBot - yTop) * v;
      y += v * v * (.16 * uu * uu - .10);
      const z = uu * hw * (1 + .02 * sin(v * 3.3 + seed) - .05 * pow(v, 3));
      const bell = sin(PI * u) * pow(sin(PI * min(1, .08 + .88 * v)), .8);
      let x = mx + bulge * bell;
      x += .045 * sin(u * PI * 7 + seed) * (.3 + v) * sin(PI * u);
      x += .05 * sin(v * 8.2 + seed * 1.9) * sin(PI * u);
      return V(x, y, z);
    }, (r, c) => sailCol(c / C, r / R, seed), sailTexUV(seed, R, C), sailCoord(R, C));
  };
  const triSail = (head, tack, clew, belly, seed) => {
    const R = 9, C = 9;
    cloth.grid(R + 1, C + 1, (r, c) => {
      const v = r / R, u = c / C;
      const l = head.clone().lerp(tack, v), rr = head.clone().lerp(clew, v);
      const p = l.lerp(rr, u);
      const bell = sin(PI * u) * sin(PI * min(1, v * 1.02));
      p.z += belly * bell + .04 * sin(u * PI * 6 + seed) * sin(PI * u);
      p.x += .05 * sin(v * 6.5 + seed) * bell;
      return p;
    }, (r, c) => sailCol(c / C, r / R, seed), sailTexUV(seed, R, C), sailCoord(R, C));
  };
  const spanker = () => {
    const R = 10, C = 7;
    cloth.grid(R + 1, C + 1, (r, c) => {
      const v = r / R, u = c / C;
      const b = boomF.clone().lerp(boomA, u), g = gaffF.clone().lerp(gaffA, u);
      const p = b.lerp(g, v);
      p.x -= .16 * sin(PI * v) * u;
      p.z += .30 * sin(PI * u) * sin(PI * v) + .04 * sin(u * PI * 5 + v * 3);
      return p;
    }, (r, c) => sailCol(c / C, r / R, 7), sailTexUV(7, R, C), sailCoord(R, C));
  };
  squareSail(main, 6.85, 3.95, 4.1, 3.55, .95, 2);
  squareSail(main, 10.75, 7.3, 3.45, 3.0, .88, 4);
  squareSail(main, 14.0, 11.2, 2.55, 2.05, .62, 6);
  squareSail(fore, 6.45, 4.15, 3.6, 3.1, .82, 8);
  squareSail(fore, 9.85, 6.85, 2.9, 2.45, .74, 10);
  spanker();
  triSail(MP(fore, 12.1), V(22.2, 10.0, 0), V(9.6, 6.45, 0), .5, 12);
  triSail(MP(fore, 10.2), V(13.6, 6.3, 0), V(7.5, 4.95, 0), .38, 14);
  // furled sails on the fore topgallant and mizzen topsail yards
  const furled = (m, y, halfW) => {
    const x = mAt(m, y), pts = [];
    for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(V(x + .035 * sin(t * 9), y - .10 + .05 * sin(t * PI), -halfW + 2 * halfW * t)); }
    cloth.chain(0xf2e7cf, pts, .10, .19);
    for (let k = 1; k < 6; k++) { const z = -halfW + 2 * halfW * k / 6; wood.torus(0x2a1d14, x, y - .07, z, .12, PI / 2, 0, 0, .28); }
  };
  furled(fore, 12.15, 1.85);
  furled(miz, 9.15, 1.9);
  // jib stay / luff rope
  wood.bar(0x3a3030, V(MP(fore, 12.1).x, 12.1, 0), V(22.2, 10.0, 0), .022);
  wood.bar(0x3a3030, V(MP(fore, 10.2).x, 10.2, 0), V(13.6, 6.3, 0), .02);

  // ---------- gun ports with hinged lids, cannon barrels, carriages ----------
  for (const side of [-1, 1]) {
    for (const gx of [-3.5, -1.5, 0.5, 2.5, 4.5]) {
      const gy = 0.85, wz = wAt(gx, gy), zs = side * wz;
      wood.box(0x120c0a, gx, gy, side * (wz - .05), .56, .48, .05);
      for (const dy of [-.30, .30]) wood.box(0x7a4c28, gx, gy + dy, side * (wz + .005), .74, .06, .07);
      for (const dx of [-.31, .31]) wood.box(0x7a4c28, gx + dx, gy, side * (wz + .005), .06, .64, .07);
      gold.box(0xc89a4a, gx, gy - .36, side * (wz + .03), .82, .035, .05);
      gold.box(0xc89a4a, gx, gy + .36, side * (wz + .03), .82, .025, .04);
      const yTop = gy + .30, ang = -1.15 * side;
      const cy2 = yTop + (-.275 * cos(ang) - (.03 * side) * sin(ang));
      const cz2 = zs + (-.275 * sin(ang) + (.03 * side) * cos(ang));
      wood.box(0x7a4a28, gx, cy2, cz2, .62, .55, .065, 0, 0, ang);
      const ny = -side * sin(ang), nz = side * cos(ang);
      for (const dx of [-.19, .19]) gold.box(0x3a3630, gx + dx, cy2 + ny * .045, cz2 + nz * .045, .07, .5, .028, 0, 0, ang);
      gold.box(0xc89a4a, gx, cy2 + ny * .05, cz2 + nz * .05, .6, .05, .03, 0, 0, ang);
      for (const dx of [-.25, .2]) gold.bar(0xb08a48, V(gx + dx, yTop, zs + side * .01), V(gx + dx + .09, yTop, zs + side * .01), .03);
      gold.bar(0x2a2d30, V(gx, gy + .02, side * (wz - .3)), V(gx, gy + .05, side * (wz + .5)), .095);
      gold.bar(0x2a2d30, V(gx, gy + .045, side * (wz + .36)), V(gx, gy + .058, side * (wz + .5)), .13);
      gold.ball(0x2a2d30, gx, gy + .02, side * (wz - .28), .14, .13, .13);
      wood.box(0x5a3a20, gx, gy - .2, side * (wz - .1), .34, .3, .34);
      wood.box(0x3a2416, gx, gy - .34, side * (wz - .08), .46, .08, .5);
    }
  }

  // ---------- deck furniture ----------
  // anchor (stowed at the bow)
  wood.bar(0x2c2a26, V(9.0, 3.0, 1.0), V(8.9, 1.3, 1.05), .055);
  wood.bar(0x2c2a26, V(8.45, 1.45, 1.05), V(9.35, 1.45, 1.05), .055);
  wood.bar(0x2c2a26, V(8.5, 1.45, 1.05), V(8.3, 1.85, 1.05), .04);
  wood.bar(0x2c2a26, V(9.3, 1.45, 1.05), V(9.5, 1.85, 1.05), .04);
  gold.torus(0xc89a4a, 8.95, 3.03, 1.0, .1, 0, 0, 0, .8);
  // helm wheel
  {
    const wx = -5.05, wy = 3.94, wz = 0;
    wood.box(0x3a2416, wx, 3.55, wz, .34, .62, .5);
    gold.ball(0xc89a4a, wx, 3.94, wz, .12);
    gold.torus(0xc89a4a, wx, wy, wz, .54, 0, PI / 2, 0, .14);
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU;
      wood.bar(0x7a4a26, V(wx, wy + sin(a) * .1, wz + cos(a) * .1), V(wx, wy + sin(a) * .72, wz + cos(a) * .72), .035);
      gold.ball(0xd7ac5c, wx, wy + sin(a) * .74, wz + cos(a) * .74, .045);
    }
    for (const s of [-1, 1]) { wood.bar(0x3a2416, V(wx, 3.3, wz + s * .42), V(wx, 4.28, wz + s * .42), .05); gold.ball(0xd7ac5c, wx, 4.33, wz + s * .42, .06); }
  }
  // capstan
  {
    const cx = 0.9, cz = -0.9, cy = 2.25;
    wood.bar(0x6a4a28, V(cx, cy + .03, cz), V(cx, cy + .62, cz), .27);
    wood.bar(0x7a5530, V(cx, cy + .62, cz), V(cx, cy + .72, cz), .36);
    for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; wood.box(0x4f3320, cx + cos(a) * .3, cy + .32, cz + sin(a) * .3, .08, .55, .1, -a + PI / 2); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; wood.bar(0x8a6034, V(cx + cos(a) * .18, cy + .75, cz + sin(a) * .18), V(cx + cos(a) * 1.05, cy + .75, cz + sin(a) * 1.05), .035); }
  }
  // hatch grating with frame and dark hold
  {
    const hx = 2.85, hz = 0;
    wood.box(0x1a110b, hx, 2.27, hz, 1.86, .05, 1.46);
    for (const dz of [-.78, .78]) wood.box(0x6a4828, hx, 2.34, hz + dz, 2.02, .1, .1);
    for (const dx of [-.96, .96]) wood.box(0x6a4828, hx + dx, 2.34, hz, .1, .1, 1.66);
    for (let k = 0; k < 6; k++) wood.box(0x8a6440, hx - .62 + k * .25, 2.345, hz, .06, .035, 1.35);
    for (let k = 0; k < 5; k++) wood.box(0x8a6440, hx, 2.35, hz - .5 + k * .25, 1.4, .035, .06);
  }
  // longboat on chocks
  {
    const bx = -2.45, by = 2.42, bz = .15, R = 8, C = 6;
    for (const side of [-1, 1]) {
      wood.grid(R + 1, C + 1, (r, c) => {
        const t = r / R, s = c / C;
        const x = bx - 1.35 + 2.7 * t;
        const wid = .52 * pow(sin(PI * min(1, .08 + .88 * t)), .6) * s;
        const y = by + .34 * pow(s, 1.6) * (.55 + .45 * sin(PI * t));
        return V(x, y, bz + side * (wid + .02));
      }, (r, c) => hex(c === 0 ? 0x5a3a20 : (c > C - 2 ? 0x2c4a5e : 0xe4d5b4), .86 + .2 * hash(r, c + (side + 2) * 7)));
    }
    wood.box(0x4a2d1a, bx - 1.05, by - .13, bz, .12, .26, .32);
    wood.box(0x4a2d1a, bx + 1.05, by - .13, bz, .12, .26, .32);
    for (const k of [-.55, .15, .8]) wood.box(0x7a5a36, bx + k, by + .27, bz, .16, .05, .86);
  }
  // barrels, crates, rope coils, spare spars
  for (const [bx, bz] of [[-3.05, .62], [-3.25, -.5], [5.35, 1.25], [5.45, .45]]) {
    wood.bar(0x6a4a28, V(bx, 2.22, bz), V(bx, 2.95, bz), .26);
    gold.torus(0xb08a48, bx, 2.42, bz, .262, PI / 2, 0, 0, .2);
    gold.torus(0xb08a48, bx, 2.8, bz, .262, PI / 2, 0, 0, .2);
    wood.bar(0x8a6a42, V(bx, 2.95, bz), V(bx, 2.98, bz), .22);
  }
  for (const [cxx, czz, cw, ch] of [[1.5, -1.55, .7, .6], [3.6, -1.35, .6, .5], [4.3, 1.5, .65, .45], [2.2, 1.62, .5, .4]]) {
    wood.box(0x7a5a35, cxx, 2.26 + ch / 2, czz, cw, ch, cw * .95, cxx * .7);
    gold.box(0xb08a48, cxx, 2.26 + ch / 2, czz, cw * 1.01, .05, cw * .97, cxx * .7);
  }
  for (const [rx, rz] of [[-1.5, 1.45], [4.85, -1.2], [.3, 1.62]]) {
    for (let k = 0; k < 3; k++) wood.torus(0x8a7250, rx + k * .02, 2.3 + k * .075, rz, .15, PI / 2, 0, 0, .3);
  }
  for (const [sz, sy] of [[1.74, 2.42], [1.82, 2.46]]) {
    wood.chain(0x5a4128, [V(-3.8, sy, sz), V(-1.0, sy + .02, sz), V(1.9, sy, sz)], .065, .05);
    for (const sx of [-2.6, .9]) wood.box(0x3a2416, sx, sy - .13, sz, .1, .26, .12);
  }

  // ---------- rigging ----------
  const rigCol = 0x2b2118;
  const shroudLines = [];
  for (const m of masts) {
    const cx = m.x - .85, cy = sheer(cx) - .1, cw = wAt(cx, cy);
    for (const side of [-1, 1]) {
      wood.box(0x3a2416, cx, cy, side * (cw + .24), 1.5, .09, .42);
      const lines = [];
      for (let k = 0; k < 3; k++) {
        const px = cx - .5 + k * .5, pz = side * (cw + .42);
        gold.ball(0xb08a48, px, cy + .075, pz, .085, .035, .085);
        const top = V(mAt(m, m.top - .2), m.top - .2, side * .1);
        const bot = V(px, cy + .08, pz);
        wood.bar(rigCol, top, bot, .026);
        lines.push([top, bot]);
      }
      shroudLines.push([m, side, lines, cy]);
    }
  }
  for (const [m, side, lines, cy] of shroudLines) {
    const a = lines[0], b = lines[2];
    for (let y = cy + .72; y < m.top - 1.05; y += .42) {
      const t = (y - cy) / ((m.top - .2) - cy);
      addLine(a[1].clone().lerp(a[0], t), b[1].clone().lerp(b[0], t));
    }
  }
  const stay = (a, b, r = .034) => wood.bar(rigCol, a, b, r);
  stay(MP(main, main.top - .25), MP(fore, fore.deck + .4), .042);
  stay(MP(main, main.h * .82), MP(fore, fore.top - .1), .034);
  stay(MP(fore, fore.top - .2), V(12.6, 4.85, 0), .04);
  stay(MP(fore, fore.h * .82), V(18.4, 8.25, 0), .03);
  stay(MP(miz, miz.top - .2), MP(main, 4.2), .03);
  for (const m of masts) {
    for (const side of [-1, 1]) {
      const bx = m.x - 2.2, by = sheer(bx) - .05, bz = side * (wAt(bx, by) * .92 + .03);
      stay(V(mAt(m, m.top - .15), m.top - .15, side * .12), V(bx, by, bz), .024);
    }
  }
  for (const [m, y, hw] of yardAt) {
    let tgt;
    if (m === fore) tgt = s => V(mAt(main, 8.4), 8.4, s * .35);
    else if (m === main) tgt = s => V(mAt(miz, 7.2), 7.2, s * .28);
    else tgt = s => V(-10.2, 5.2, s * 1.4);
    for (const s of [-1, 1]) wood.bar(rigCol, V(mAt(m, y), y, s * hw), tgt(s), .02);
  }
  for (const [m, yBot, hw] of [[main, 3.95, 3.55], [fore, 4.15, 3.1]]) {
    for (const s of [-1, 1]) {
      const dx = m.x - .9, dy = sheer(dx) + .22, dz = s * (half(dx) * .9);
      wood.bar(rigCol, V(mAt(m, yBot) + .15, yBot, s * hw), V(dx, dy, dz), .018);
    }
  }
  for (const [m, y, hw] of yardAt) {
    const mt = V(mAt(m, m.top + .2), m.top + .2, 0);
    addLine(V(mAt(m, y), y, hw - .1), mt); addLine(V(mAt(m, y), y, -hw + .1), mt);
    addLine(V(mAt(m, y) + .04, y, 0), V(mAt(m, m.top - .6), m.top - .6, 0));
    wood.box(0x6a4a28, mAt(m, y) + .07, y - .1, 0, .12, .16, .14);
  }
  // hammock netting along the waist
  for (const side of [-1, 1]) {
    let prev = null;
    for (let x = -3.8; x <= 5.31; x += .65) {
      const yb = sheer(x), zr = side * (half(x) * .93 + .22);
      wood.bar(0x3a2416, V(x, yb - .05, zr - side * .1), V(x, yb + .48, zr), .03);
      if (prev) wood.bar(0x5a3f24, prev, V(x, yb + .48, zr), .03);
      prev = V(x, yb + .48, zr);
    }
    for (let x = -3.6; x < 5.2; x += .32) {
      const yb = sheer(x), yb2 = sheer(x + .22);
      addLine(V(x, yb + .04, side * (half(x) * .93 + .03)), V(x + .22, yb2 + .47, side * (half(x + .22) * .93 + .22)));
      addLine(V(x + .22, yb + .04, side * (half(x) * .93 + .03)), V(x, yb2 + .47, side * (half(x + .22) * .93 + .22)));
    }
  }

  // ---------- flags, pennant, nameplate ----------
  const mainTopX = mAt(main, main.h);
  wood.bar(0x3a2416, V(mainTopX, main.h + .1, 0), V(mainTopX - .02, 18.95, 0), .045);
  gold.ball(0xf2c14e, mainTopX - .02, 19.03, 0, .09);
  addLine(V(mainTopX - .02, 18.4, .05), V(mAt(main, 9.95) + .2, 9.95, .2));
  const flag = makeFlag(3.1, 1.85, 18, 10, waveMaterial(skullTexture(), 'pirate-flag'), mainTopX - .02, 17.6, 0);
  ship.add(flag);
  const pennant = makeFlag(4.6, .62, 22, 4, waveMaterial(pennantTexture(), 'pirate-pennant'), mainTopX - .05, 15.62, .05);
  ship.add(pennant);
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.5, .32), new THREE.MeshStandardMaterial({ map: nameTexture(), transparent: true, alphaTest: .2, roughness: .55, metalness: .15, side: THREE.DoubleSide }));
  plate.position.set(transomX(0, 4.3) - .13, 4.3, 0);
  plate.rotation.y = -PI / 2;
  plate.userData.reflect = true;
  ship.add(plate);

  wood.mesh(ship, materials.wood);
  gold.mesh(ship, materials.metal);
  cloth.mesh(ship, materials.cloth);
  glow.mesh(ship, materials.glow, false);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePts, 3));
  const lineMesh = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x2b2118 }));
  lineMesh.frustumCulled = false;
  lineMesh.userData.reflect = true;
  ship.add(lineMesh);

  return { group: ship, flag, pennant, plate };
}

function buildTreasure(scene, materials) {
  const wood = new Batch(), metal = new Batch(), glow = new Batch();
  const pierY = 1.25;
  const deckY = (x, z) => (z > 85.4 && z < 88.4 && x > 168 && x < 175.4) ? pierY : terrainHeight(x, z);
  const chests = [[172.4, 86.9, 0.3], [174.0, 86.9, -0.25], [176.4, 87.4, 0.6]];
  for (const [x, z, ry] of chests) {
    const y0 = deckY(x, z);
    wood.box(0x5a3a1c, x, y0 + 0.40, z, 1.7, .8, 1.0, ry);
    wood.box(0x4a2f16, x, y0 + 0.05, z, 1.74, .12, 1.04, ry);
    wood.ball(0x6a4522, x, y0 + 0.82, z, .86, .42, .54);
    metal.box(0xd9a441, x, y0 + 0.42, z, 1.74, .12, 1.04, ry);
    metal.ball(0xf2c14e, x, y0 + 1.02, z, .62, .26, .40);
    metal.box(0xf2c14e, x, y0 + .86, z, .2, .22, .16, ry);
    glow.ball(0xfff0b0, x + .2, y0 + 1.2, z, .10);
  }
  wood.mesh(scene, materials.wood);
  metal.mesh(scene, materials.metal);
  glow.mesh(scene, materials.glow, false);

  const coinGeo = new THREE.CylinderGeometry(.14, .14, .035, 10);
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .3, metalness: .85, emissive: 0x3a2600, emissiveIntensity: .25 });
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, 72);
  const dummy = new THREE.Object3D();
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 72; i++) {
    const a = rnd() * TAU, r = 0.6 + rnd() * 2.6;
    const x = 173.2 + cos(a) * r, z = 86.9 + sin(a) * r * 0.55;
    dummy.position.set(x, deckY(x, z) + .05, z);
    dummy.rotation.set(0.25 * (rnd() - .5), rnd() * TAU, 0.25 * (rnd() - .5));
    dummy.updateMatrix();
    coins.setMatrixAt(i, dummy.matrix);
  }
  coins.castShadow = false;
  scene.add(coins);
}

export function createPirate(scene) {
  const materials = {
    wood: makeWoodMaterial(),
    cloth: makeClothMaterial(),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: .72, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  const ship = buildShip(scene, materials);
  buildTreasure(scene, materials);
  const baseShipY = ship.group.position.y;
  return {
    update(time, camera, dusk = 0, quality, wind = .82) {
      ship.group.position.y = baseShipY + sin(time * .7) * .2;
      ship.group.rotation.z = sin(time * .55) * .017;
      ship.group.rotation.x = sin(time * .66 + .7) * .010;
      clothUniforms.uTime.value = time;
      clothUniforms.uWind.value = wind;
      clothUniforms.uDusk.value = dusk;
      flagUniforms.uTime.value = time;
      materials.glow.color.setScalar(.38 + dusk * 1.65);
    },
  };
}