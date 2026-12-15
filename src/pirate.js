// Pirate ship & treasure, built from procedural geometry and batched into a few draw calls.
import * as THREE from './three.module.js'
import { terrainHeight } from './route.js'

const V = (x, y, z) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2
const { sin, cos, abs } = Math

const identity = new THREE.Quaternion()
const boxGeo = new THREE.BoxGeometry(1, 1, 1)
const ballGeo = new THREE.SphereGeometry(1, 14, 10)
const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10)
const c0 = new THREE.Color(), vA = new THREE.Vector3(), vB = new THREE.Vector3()
const m4 = new THREE.Matrix4(), nm3 = new THREE.Matrix3(), eul = new THREE.Euler(), q4 = new THREE.Quaternion()

class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.i = []; this.uv = [] }
  add(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, q = identity) {
    const pos = geo.attributes.position, nor = geo.attributes.normal
    const uvs = geo.attributes.uv
    const off = this.p.length / 3
    m4.compose(V(x, y, z), q, V(sx, sy, sz))
    nm3.getNormalMatrix(m4)
    c0.set(color)
    for (let j = 0; j < pos.count; j++) {
      vA.fromBufferAttribute(pos, j).applyMatrix4(m4)
      vB.fromBufferAttribute(nor, j).applyMatrix3(nm3).normalize()
      this.p.push(vA.x, vA.y, vA.z)
      this.n.push(vB.x, vB.y, vB.z)
      this.c.push(c0.r, c0.g, c0.b)
      if (uvs) this.uv.push(uvs.getX(j), uvs.getY(j)); else this.uv.push(0, 0)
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
  bar(col, a, b, r) {
    const axis = b.clone().sub(a), c = a.clone().lerp(b, 0.5), len = axis.length()
    if (len < 1e-4) return
    q4.setFromUnitVectors(V(0, 1, 0), axis.normalize())
    this.add(cylGeo, col, c.x, c.y, c.z, r, len, r, q4)
  }
  quad(a, b, c, d, color, uvs = null) {
    const off = this.p.length / 3
    vA.copy(b).sub(a); vB.copy(c).sub(a); vA.cross(vB).normalize()
    c0.set(color)
    for (const p of [a, b, c, d]) {
      this.p.push(p.x, p.y, p.z); this.n.push(vA.x, vA.y, vA.z); this.c.push(c0.r, c0.g, c0.b)
    }
    if (uvs) for (const t of uvs) this.uv.push(t); else for (let k = 0; k < 4; k++) this.uv.push(0, 0)
    this.i.push(off, off + 1, off + 2, off, off + 2, off + 3)
  }
  mesh(parent, material, cast = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, material)
    m.castShadow = cast; m.receiveShadow = true
    m.userData.reflect = true
    parent.add(m)
    return m
  }
}

const NOISE_GLSL = `
  float phash(vec2 p){ vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973)); a+=dot(a,a.yzx+31.32); return fract((a.x+a.y)*a.z); }
  float pnoise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(phash(i),phash(i+vec2(1.,0.)),f.x),mix(phash(i+vec2(0.,1.)),phash(i+vec2(1.,1.)),f.x),f.y); }
`

function makeWoodMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .84, metalness: .02, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'pirate-wood'
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vWoodP;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvWoodP = position;')
    shader.fragmentShader = 'varying vec3 vWoodP;\n' + NOISE_GLSL + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float wg = pnoise(vec2(vWoodP.x*1.7 + vWoodP.z*2.1, vWoodP.y*11.0 + vWoodP.z*1.5));
      float wg2 = pnoise(vec2(vWoodP.y*3.0 + 4.0, vWoodP.x*6.0 + vWoodP.z*5.0));
      float seam = smoothstep(.40,.5, abs(fract(vWoodP.y*2.6 + .35) - .5));
      diffuseColor.rgb *= .70 + .42*wg;
      diffuseColor.rgb *= .80 + .28*wg2;
      diffuseColor.rgb *= 1. - .26*seam;
    `)
  }
  return m
}

function sailTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 256
  const g = c.getContext('2d')
  g.fillStyle = '#d8ccb0'; g.fillRect(0, 0, 256, 256)
  for (let i = 0; i < 3200; i++) {
    g.fillStyle = i % 2 ? 'rgba(110,90,60,.07)' : 'rgba(255,250,235,.07)'
    g.fillRect(Math.random() * 256, Math.random() * 256, 2 + Math.random() * 3, 1 + Math.random() * 2)
  }
  for (let x = 42; x < 256; x += 56) {
    g.fillStyle = 'rgba(92,74,52,.42)'; g.fillRect(x, 0, 2.5, 256)
    g.fillStyle = 'rgba(255,250,235,.22)'; g.fillRect(x + 2.5, 0, 1.2, 256)
  }
  g.fillStyle = 'rgba(92,74,52,.28)'; g.fillRect(0, 26, 256, 3); g.fillRect(0, 210, 256, 3)
  g.fillStyle = 'rgba(150,128,98,.5)'; g.fillRect(150, 118, 54, 42)
  g.strokeStyle = 'rgba(80,62,42,.6)'; g.lineWidth = 2; g.strokeRect(150, 118, 54, 42)
  g.strokeStyle = 'rgba(70,55,38,.45)'; g.lineWidth = 1
  for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(150 + i * 7, 118); g.lineTo(150 + i * 7 + 5, 124); g.stroke(); }
  const grd = g.createLinearGradient(0, 0, 0, 256)
  grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(.8, 'rgba(70,55,35,.12)'); grd.addColorStop(1, 'rgba(60,45,30,.30)')
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

const clothUniforms = { uTime: { value: 0 } }
function makeClothMaterial() {
  const m = new THREE.MeshStandardMaterial({ map: sailTexture(), vertexColors: true, roughness: .92, metalness: 0, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'pirate-cloth'
  m.onBeforeCompile = shader => {
    shader.uniforms.uTime = clothUniforms.uTime
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed.x += sin(uTime * 1.35 + position.y * 1.1 + position.z * .8) * (1. - uv.y) * .085;
    `)
  }
  return m
}

function skullTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 80
  const g = c.getContext('2d')
  g.fillStyle = '#111116'; g.fillRect(0, 0, 128, 80)
  g.fillStyle = '#e8dcc2'
  g.beginPath(); g.arc(64, 31, 17, 0, TAU); g.fill()
  g.fillRect(51, 40, 26, 12)
  g.fillStyle = '#111116'
  g.beginPath(); g.arc(57, 30, 5, 0, TAU); g.arc(71, 30, 5, 0, TAU); g.fill()
  g.fillRect(62, 38, 4, 6)
  g.strokeStyle = '#e8dcc2'; g.lineWidth = 5; g.lineCap = 'round'
  g.beginPath(); g.moveTo(32, 62); g.lineTo(96, 32); g.moveTo(32, 32); g.lineTo(96, 62); g.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}

function buildShip(scene, materials) {
  const SX = 174, SZ = 107
  const ship = new THREE.Group()
  ship.position.set(SX, 0, SZ)
  const toIsland = V(199 - SX, 0, 91 - SZ).normalize()
  ship.rotation.y = Math.atan2(-toIsland.z, toIsland.x)
  scene.add(ship)

  const wood = new Batch(), gold = new Batch(), glow = new Batch(), cloth = new Batch()
  const L = 10, N = 26
  const deckY = x => 2.1 + 0.5 * Math.max(0, -x / L)
  const ring = x => {
    const u = x / L
    const w = u < 0
      ? 2.55 * Math.pow(Math.max(0, 1 - Math.pow(abs(u) * 0.94, 2.2)), 0.55)
      : 2.55 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.55)
    const deck = deckY(x), mid = 0.45, keel = -0.85 - 0.3 * (1 - u * u)
    return [V(x, deck, -w), V(x, mid, -w * 0.82), V(x, keel, 0), V(x, mid, w * 0.82), V(x, deck, w)]
  }
  const cross = (r, s) => s < .5 ? r[0].clone().lerp(r[1], s * 2) : r[1].clone().lerp(r[2], (s - .5) * 2)
  const strakes = [
    [0.00, 0.12, 0x6a3a22], [0.12, 0.24, 0x5c2b1e], [0.24, 0.38, 0x6b3f24], [0.38, 0.52, 0x5c321c],
    [0.52, 0.66, 0x4c2815], [0.66, 0.80, 0x3b2313], [0.80, 0.90, 0x2f3f38], [0.90, 1.00, 0x26221a],
  ]
  const rings = []
  for (let i = 0; i <= N; i++) rings.push(ring(-L + 2 * L * i / N))
  for (let i = 0; i < N; i++) {
    const a = rings[i], b = rings[i + 1]
    for (const [s0, s1, col] of strakes) {
      wood.quad(cross(a, s0), cross(b, s0), cross(b, s1), cross(a, s1), col)              // port
      wood.quad(cross(a, s0).setZ(-cross(a, s0).z), cross(a, s1).setZ(-cross(a, s1).z),
                cross(b, s1).setZ(-cross(b, s1).z), cross(b, s0).setZ(-cross(b, s0).z), col)  // starboard
    }
    // deck planks
    const x0 = -L + 2 * L * i / N, x1 = -L + 2 * L * (i + 1) / N
    const da = deckY(x0), db = deckY(x1), wa = a[4].z, wb = b[4].z
    for (let k = 0; k < 5; k++) {
      const za0 = wa * (-1 + 2 * k / 5), za1 = wa * (-1 + 2 * (k + 1) / 5)
      const zb0 = wb * (-1 + 2 * k / 5), zb1 = wb * (-1 + 2 * (k + 1) / 5)
      wood.quad(V(x0, da, za0), V(x1, db, zb0), V(x1, db, zb1), V(x0, da, za1), k % 2 ? 0x8c6c46 : 0x7f603d)
    }
  }
  const r0 = rings[0], rN = rings[N]
  wood.quad(r0[0], r0[4], r0[3], r0[2], 0x4a2b17)
  wood.quad(rN[0], rN[1], rN[2], rN[4], 0x4a2b17)

  // gold wale line just under the gunwale
  for (let i = 0; i < N; i++) {
    const a = rings[i], b = rings[i + 1]
    gold.bar(0xb08a48, cross(a, .12), cross(b, .12), .045)
    gold.bar(0xb08a48, cross(a, .12).setZ(-cross(a, .12).z), cross(b, .12).setZ(-cross(b, .12).z), .045)
  }

  // stern castle (two tiers + gallery)
  wood.box(0x4f3120, -8.2, 3.02, 0, 3.7, 1.72, 3.5)
  wood.box(0x6a3f24, -8.2, 3.93, 0, 3.9, .16, 3.7)
  wood.box(0x7a4a2c, -7.6, 4.45, 0, 2.4, .9, 2.9)        // upper deckhouse
  wood.box(0x8a5a34, -7.6, 4.96, 0, 2.6, .14, 3.1)
  // railings around the upper deck
  for (const zz of [-1.55, 1.55]) {
    wood.bar(0x3a2416, V(-8.6, 5.55, zz), V(-6.5, 5.55, zz), .045)
    for (let i = 0; i < 6; i++) wood.box(0x3a2416, -8.5 + i * .4, 5.15, zz, .07, .85, .07)
  }
  for (const xx of [-8.95, -6.4]) {
    wood.bar(0x3a2416, V(xx, 5.55, -1.55), V(xx, 5.55, 1.55), .045)
    for (let i = 0; i < 4; i++) wood.box(0x3a2416, xx, 5.15, -1.55 + i * 1.03, .07, .85, .07)
  }
  // stern windows with frames
  for (const zz of [-1.1, 0, 1.1]) {
    wood.box(0x2c1a0e, -9.99, 3.3, zz, .10, .82, .78)
    glow.box(0xffc768, -10.02, 3.3, zz, .06, .62, .58)
    gold.box(0xc89a4a, -10.03, 3.3, zz, .04, .70, .05)
  }
  for (const zz of [-.75, .75]) {
    wood.box(0x2c1a0e, -8.75, 4.45, zz, .10, .72, .6)
    glow.box(0xffd27e, -8.78, 4.45, zz, .06, .54, .44)
  }
  // stern lanterns on carved brackets
  for (const zz of [-1.15, 1.15]) {
    wood.bar(0x3a2416, V(-9.6, 4.6, zz), V(-10.2, 5.3, zz), .05)
    glow.ball(0xffb347, -10.25, 5.5, zz, .17)
    wood.ball(0x2c1a0e, -10.25, 5.75, zz, .09, .07, .09)
  }
  // balusters under the upper gallery (gold)
  for (let i = 0; i < 9; i++) gold.box(0xc89a4a, -10.0, 4.15, -1.6 + i * .4, .08, .30, .14)

  // bowsprit + jib boom
  wood.bar(0x4a3018, V(9.4, 2.7, 0), V(14.8, 4.4, 0), .17)
  wood.bar(0x4a3018, V(11.2, 3.3, 0), V(14.2, 1.9, 0), .06)
  wood.bar(0x4a3018, V(13.4, 3.9, 0), V(17.2, 5.0, 0), .07)
  // figurehead: carved dragon-ish neck
  {
    const base = V(9.55, 2.55, 0), neck1 = V(10.15, 2.95, 0), neck2 = V(10.5, 3.55, 0)
    wood.bar(0x8a5a2c, base, neck1, .17)
    wood.bar(0x8a5a2c, neck1, neck2, .13)
    wood.ball(0x8a5a2c, 10.6, 3.72, 0, .22, .18, .16)
    gold.bar(0xc89a4a, V(10.72, 3.8, .08), V(10.95, 4.0, .12), .035)
    gold.bar(0xc89a4a, V(10.72, 3.8, -.08), V(10.95, 4.0, -.12), .035)
  }

  // masts, yards, crow nests
  const masts = [[4.2, 12.6, 3.5], [-0.2, 15.8, 3.7], [-6.0, 9.4, 2.1]]
  for (const [mx, mh, ylen] of masts) {
    wood.bar(0x4a3018, V(mx, 1.8, 0), V(mx, mh, 0), .24)
    wood.bar(0x3a2416, V(mx, 1.8, 0), V(mx, 2.4, 0), .30)
    wood.bar(0x4a3018, V(mx, mh - 1.3, -ylen), V(mx, mh - 1.3, ylen), .10)
    wood.bar(0x4a3018, V(mx, mh * .70, -ylen * .85), V(mx, mh * .70, ylen * .85), .085)
    wood.bar(0x4a3018, V(mx, mh * .42, -ylen * .88), V(mx, mh * .42, ylen * .88), .08)
    wood.bar(0x4a3018, V(mx, mh - 3.8, -ylen * .55), V(mx, mh - 3.8, ylen * .55), .075)
  }
  // crow's nests with railings
  for (const [mx, yy, r] of [[-0.2, 12.2, .62], [4.2, 10.0, .5]]) {
    wood.bar(0x3a2416, V(mx, yy, -r), V(mx, yy, r), .09)
    wood.bar(0x3a2416, V(mx, yy - 0.55, -r), V(mx, yy - 0.55, r), .09)
    for (const zz of [-r, 0, r]) wood.bar(0x3a2416, V(mx, yy - .55, zz), V(mx, yy, zz), .04)
    wood.bar(0x5a3a22, V(mx, yy - .6, 0), V(mx + .0, yy - .6, 0), .01)
  }

  // shrouds with ratlines + stays/backstays/braces/sheets
  const rig = 0x221810
  for (const [mx, mh] of [[4.2, 12.6], [-0.2, 15.8], [-6.0, 9.4]]) {
    for (const side of [-1, 1]) {
      const w = ring(mx)[4].x * 0.92
      for (let k = 0; k < 4; k++) {
        wood.bar(rig, V(mx + .1, mh - 1.8, 0), V(mx - 1.5 + k * 0.5, 2.4, side * w), .022)
      }
      for (let k = 1; k < 9; k++) {
        const yy = 2.6 + k * .85
        const ww = w * Math.max(0, 1 - (yy - 2.5) / (mh - 3.5))
        if (ww > 0.25) wood.bar(rig, V(mx - 0.6 - 0.06 * k, yy, side * ww * 1.12), V(mx - 1.25, yy, side * ww * 0.78), .014)
      }
    }
  }
  wood.bar(rig, V(-0.2, 15.75, 0), V(11.0, 2.6, 0), .032)      // forestay
  wood.bar(rig, V(-0.2, 15.75, 0), V(14.6, 4.3, 0), .028)
  wood.bar(rig, V(4.2, 12.55, 0), V(9.8, 2.5, 0), .028)
  wood.bar(rig, V(4.2, 12.55, 0), V(-0.2, 15.75, 0), .028)
  wood.bar(rig, V(-0.2, 15.75, 0), V(-6.0, 9.35, 0), .028)
  wood.bar(rig, V(-6.0, 9.35, 0), V(-10.0, 3.7, 0), .028)
  wood.bar(rig, V(-0.2, 15.75, 0), V(-9.9, 3.8, 1.1), .025)    // backstays
  wood.bar(rig, V(-0.2, 15.75, 0), V(-9.9, 3.8, -1.1), .025)
  wood.bar(rig, V(4.2, 12.55, 0), V(0.0, 2.5, 1.9), .025)
  wood.bar(rig, V(4.2, 12.55, 0), V(0.0, 2.5, -1.9), .025)
  // yard-arm braces down to the deck edge
  for (const [mx, yy, yl] of [[-0.2, 15.8 - 1.3, 3.7], [-0.2, 15.8 * .7, 3.1], [4.2, 12.6 - 1.3, 3.5]]) {
    wood.bar(rig, V(mx, yy, yl), V(mx - 3.2, 2.6, ring(mx - 3.2)[4].x * .9), .02)
    wood.bar(rig, V(mx, yy, -yl), V(mx - 3.2, 2.6, -ring(mx - 3.2)[4].x * .9), .02)
  }

  // deck rails (posts + top rail) along both sides for the main deck
  for (const side of [-1, 1]) {
    for (let i = -6; i <= 6; i++) {
      const x = i * 1.1
      const rr = ring(x)[4]
      wood.box(0x3a2416, x, rr.y + 0.34, side * rr.x * 0.94, .09, .68, .09)
    }
    for (let i = -6; i < 6; i++) {
      const x0 = i * 1.1, x1 = x0 + 1.1
      const w0 = ring(x0)[4].x * .94 * side, w1 = ring(x1)[4].x * .94 * side
      wood.bar(0x3a2416, V(x0, ring(x0)[4].y + .66, w0), V(x1, ring(x1)[4].y + .66, w1), .035)
    }
  }
  // gun ports with frames and cannon barrels, 5 per side
  for (const side of [-1, 1]) {
    for (const gx of [-4.6, -2.3, 0.0, 2.3, 4.6]) {
      const rr = ring(gx)[4]
      const ww = rr.x * 0.94
      wood.box(0x1c120b, gx, rr.y - .45, side * ww * 0.985, .38, .38, .08)
      // frame
      for (const dy of [-.21, .21]) wood.box(0x8a5a30, gx, rr.y - .45 + dy, side * ww * .99, .44, .05, .06)
      for (const dx of [-.21, .21]) wood.box(0x8a5a30, gx + dx, rr.y - .45, side * ww * .99, .05, .42, .06)
      wood.bar(0x2a2118, V(gx, rr.y - .45, side * ww * 0.98), V(gx, rr.y - .42, side * (ww + .48)), .085)
      wood.bar(0x3a2f22, V(gx, rr.y - .45, side * (ww + .34)), V(gx, rr.y - .42, side * (ww + .48)), .105)
    }
  }
  // anchor with flukes
  wood.bar(0x2c2a26, V(9.0, 2.3, 1.05), V(9.0, 0.4, 1.05), .05)
  wood.bar(0x2c2a26, V(8.55, 0.55, 1.05), V(9.45, 0.55, 1.05), .05)
  wood.bar(0x2c2a26, V(8.6, 0.55, 1.05), V(8.45, 0.95, 1.05), .04)
  wood.bar(0x2c2a26, V(9.4, 0.55, 1.05), V(9.55, 0.95, 1.05), .04)
  gold.bar(0xc89a4a, V(9.0, 2.32, 1.05), V(9.0, 2.42, 1.05), .07)

  // helm wheel at the stern
  {
    const cx = -7.1, cy = 4.55, cz = 0
    wood.bar(0x3a2416, V(cx, 3.95, cz), V(cx, cy, cz), .06)
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU
      wood.bar(0x6a4522, V(cx + cos(a) * .12, cy + sin(a) * .12, cz), V(cx + cos(a) * .62, cy + sin(a) * .62, cz), .025)
    }
    for (let i = 0; i < 16; i++) {
      const a0 = i / 16 * TAU, a1 = (i + 1) / 16 * TAU
      wood.bar(0x8a5a30, V(cx + cos(a0) * .5, cy + sin(a0) * .5, cz), V(cx + cos(a1) * .5, cy + sin(a1) * .5, cz), .035)
    }
  }

  // deck hatch grating
  {
    const hx = 1.8, hz = 0
    wood.box(0x3a2416, hx, 2.22, hz, 1.6, .14, 1.5)
    wood.box(0x6b4526, hx, 2.32, hz, 1.3, .06, 1.2)
    for (let i = 0; i < 5; i++) wood.box(0x4a3018, hx - .5 + i * .25, 2.36, hz, .05, .03, 1.15)
    for (let i = 0; i < 4; i++) wood.box(0x4a3018, hx, 2.36, hz - .42 + i * .28, 1.15, .03, .05)
  }
  // barrels, crates, rope coils, bell, bucket
  for (const [bx, bz] of [[-3.4, .9], [-3.9, -.2], [-2.9, 1.5]]) {
    wood.bar(0x6a4a28, V(bx, 2.12, bz), V(bx, 2.95, bz), .28)
    wood.bar(0x3a2416, V(bx, 2.3, bz), V(bx, 2.36, bz), .30)
    wood.bar(0x3a2416, V(bx, 2.75, bz), V(bx, 2.81, bz), .30)
  }
  for (const [cxx, czz, cw, ch] of [[3.1, -1.0, .7, .6], [3.6, -.25, .6, .5], [3.2, .65, .65, .45]]) {
    wood.box(0x7a5a35, cxx, 2.32 + ch / 2, czz, cw, ch, cw * .95, .3)
    gold.box(0xb08a48, cxx, 2.32 + ch / 2, czz, cw * .7, ch * .9, cw * .7, .3)
  }
  // rope coil
  for (let i = 0; i < 3; i++) wood.bar(0x8a7250, V(-1.4, 2.16 + i * .05, 1.2), V(-1.0, 2.16 + i * .05, 1.2), .09)
  // bell at the bow
  gold.ball(0xc89a4a, 7.2, 2.5, 0, .16, .2, .16)
  wood.bar(0x3a2416, V(7.2, 2.7, 0), V(7.2, 2.95, 0), .03)

  // stairs up to the stern castle
  for (let i = 0; i < 5; i++) wood.box(0x7a5632, -6.6 - i * .28, 2.25 + i * .28, 0, .34, .09, 1.1)

  wood.mesh(ship, materials.wood)
  gold.mesh(ship, materials.metal)

  // ---- sails ----
  const sail = (mx, yTop, yBot, halfW, bulge, seed) => {
    const cols = 6, rows = 5
    const P = (u, v) => {
      const z = (u - .5) * 2 * halfW
      let y = yTop + (yBot - yTop) * v
      if (v > .01) y += Math.sin(seed + u * 9.0) * .05 * v   // slight ragged hem
      if (u < .06 || u > .94) y -= (v > .5 ? .25 : 0)          // torn corners
      const x = mx + bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.7 * v))
      return V(x, y, z)
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows
      const shade = 0.86 + 0.16 * Math.sin(seed + i * 1.7 + j * 2.3)
      const col = new THREE.Color(0xffffff).multiplyScalar(shade).getHex()
      cloth.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, [u0, 1 - v0, u1, 1 - v0, u1, 1 - v1, u0, 1 - v1])
    }
  }
  sail(-0.2, 14.3, 11.2, 2.2, .55, 6)       // main topgallant
  sail(-0.2, 10.8, 7.6, 3.2, .85, 1)        // main topsail
  sail(-0.2, 7.2, 4.3, 3.6, .95, 2)         // main course
  sail(4.2, 10.8, 8.2, 2.4, .62, 3)         // fore topsail
  sail(4.2, 7.7, 5.0, 2.8, .72, 4)          // fore course
  sail(-6.0, 7.4, 4.6, 1.9, .5, 5)          // mizzen
  // jib (clean triangle from bowsprit to foremast)
  {
    const a = V(13.8, 4.5, 0), b = V(9.6, 2.4, 0), c = V(4.4, 12.2, 0)
    const seg = 4
    const P = (u, v) => {
      const px = a.x * (1 - v) * (1 - u) + b.x * (1 - v) * u + c.x * v
      const py = a.y * (1 - v) * (1 - u) + b.y * (1 - v) * u + c.y * v
      return V(px, py, Math.sin(Math.PI * u) * (1 - v) * .55)
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < seg; j++) {
      const u0 = i / seg, u1 = (i + 1) / seg, v0 = j / seg, v1 = (j + 1) / seg
      cloth.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), 0xf3ecdb, [u0, 1 - v0, u1, 1 - v0, u1, 1 - v1, u0, 1 - v1])
    }
  }
  cloth.mesh(ship, materials.cloth)

  // lanterns & glow
  glow.ball(0xffb347, 9.2, 3.5, -1.55, .15)
  glow.ball(0xffb347, -0.2, 11.2, -1.05, .14)
  glow.mesh(ship, materials.glow, false)

  // skull flag + red pennant
  const flagMat = new THREE.MeshBasicMaterial({ map: skullTexture(), transparent: true, alphaTest: .35, side: THREE.DoubleSide, toneMapped: false })
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), flagMat)
  flag.position.set(-1.75, 16.6, 0)
  ship.add(flag)
  const pennant = new THREE.Mesh(new THREE.PlaneGeometry(3.2, .55), new THREE.MeshStandardMaterial({ color: 0x9a2a22, side: THREE.DoubleSide, roughness: .85 }))
  pennant.position.set(-1.9, 15.15, 0)
  ship.add(pennant)

  return { ship, flag, pennant }
}

function buildTreasure(scene, materials) {
  const wood = new Batch(), metal = new Batch(), glow = new Batch()
  const pierY = 1.25
  const deckY = (x, z) => (z > 85.4 && z < 88.4 && x > 168 && x < 175.4) ? pierY : terrainHeight(x, z)
  const chests = [[172.4, 86.9, 0.3], [174.0, 86.9, -0.25], [176.4, 87.4, 0.6]]
  for (const [x, z, ry] of chests) {
    const y0 = deckY(x, z)
    wood.box(0x5a3a1c, x, y0 + 0.40, z, 1.7, .8, 1.0, ry)
    wood.box(0x4a2f16, x, y0 + 0.05, z, 1.74, .12, 1.04, ry)
    wood.ball(0x6a4522, x, y0 + 0.82, z, .86, .42, .54)
    metal.box(0xd9a441, x, y0 + 0.42, z, 1.74, .12, 1.04, ry)
    metal.ball(0xf2c14e, x, y0 + 1.02, z, .62, .26, .40)
    metal.box(0xf2c14e, x, y0 + .86, z, .2, .22, .16, ry)
    glow.ball(0xfff0b0, x + .2, y0 + 1.2, z, .10)
  }
  wood.mesh(scene, materials.wood)
  metal.mesh(scene, materials.metal)
  glow.mesh(scene, materials.glow, false)

  const coinGeo = new THREE.CylinderGeometry(.14, .14, .035, 10)
  const coinMat = new THREE.MeshStandardMaterial({ color: 0xf2c14e, roughness: .3, metalness: .85, emissive: 0x3a2600, emissiveIntensity: .25 })
  const coins = new THREE.InstancedMesh(coinGeo, coinMat, 72)
  const dummy = new THREE.Object3D()
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let i = 0; i < 72; i++) {
    const a = rnd() * TAU, r = 0.6 + rnd() * 2.6
    const x = 173.2 + cos(a) * r, z = 86.9 + sin(a) * r * 0.55
    dummy.position.set(x, deckY(x, z) + .05, z)
    dummy.rotation.set(0.25 * (rnd() - .5), rnd() * TAU, 0.25 * (rnd() - .5))
    dummy.updateMatrix()
    coins.setMatrixAt(i, dummy.matrix)
  }
  coins.castShadow = false
  scene.add(coins)
}

export function createPirate(scene) {
  const materials = {
    wood: makeWoodMaterial(),
    cloth: makeClothMaterial(),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .75, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  }
  const { ship, flag, pennant } = buildShip(scene, materials)
  buildTreasure(scene, materials)
  const baseShipY = ship.position.y
  return {
    update(time, camera, dusk = 0) {
      ship.position.y = baseShipY + Math.sin(time * .7) * .22
      ship.rotation.z = Math.sin(time * .55) * .018
      ship.rotation.x = Math.sin(time * .66 + .7) * .010
      flag.rotation.y = Math.sin(time * 1.7) * .12
      pennant.rotation.y = Math.sin(time * 3.1) * .22 + Math.sin(time * .9) * .15
      clothUniforms.uTime.value = time
      materials.glow.color.setScalar(.45 + dusk * 1.5)
    },
  }
}
