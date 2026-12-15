// Pirate cove: an anchored galleon, a treasure pile and a giant octopus,
// all built from procedural geometry and batched into a few draw calls.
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
      diffuseColor.rgb *= 1. - .28*seam;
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

function makeClothMaterial() {
  return new THREE.MeshStandardMaterial({ map: sailTexture(), vertexColors: true, roughness: .92, metalness: 0, side: THREE.DoubleSide })
}

function makeOctopusMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, side: THREE.DoubleSide })
  m.customProgramCacheKey = () => 'pirate-octo'
  m.onBeforeCompile = shader => {
    shader.vertexShader = 'varying vec3 vOctP;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOctP = position;')
    shader.fragmentShader = 'varying vec3 vOctP;\n' + NOISE_GLSL + shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float sp = pnoise(vOctP.xz*1.3 + vOctP.y*.6);
      float sp2 = pnoise(vOctP.xz*3.2 - vOctP.y*1.3);
      float spots = smoothstep(.58,.70, sp2) * .55;
      diffuseColor.rgb *= .82 + .30*sp;
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.55 + vec3(.05,.01,.05), spots);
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

  const wood = new Batch()
  const L = 10, N = 24
  const ring = x => {
    const u = x / L
    const w = u < 0
      ? 2.55 * Math.pow(Math.max(0, 1 - Math.pow(abs(u) * 0.94, 2.2)), 0.55)
      : 2.55 * Math.pow(Math.max(0, 1 - Math.pow(u, 2.4)), 0.55)
    const deck = 2.1 + 0.5 * Math.max(0, -u)
    const mid = 0.45, keel = -0.85 - 0.3 * (1 - u * u)
    return [V(x, deck, -w), V(x, mid, -w * 0.82), V(x, keel, 0), V(x, mid, w * 0.82), V(x, deck, w)]
  }
  const rings = []
  for (let i = 0; i <= N; i++) rings.push(ring(-L + 2 * L * i / N))
  for (let i = 0; i < N; i++) {
    const a = rings[i], b = rings[i + 1]
    const u = (-L + 2 * L * i / N) / L
    const top = u < -0.15 ? 0x5a2f24 : 0x6a3f24
    wood.quad(a[0], b[0], b[1], a[1], top)
    wood.quad(a[1], b[1], b[2], a[2], 0x33200f)
    wood.quad(a[2], b[2], b[3], a[3], 0x33200f)
    wood.quad(a[3], b[3], b[4], a[4], top)
    wood.quad(a[4], b[4], b[0], a[0], 0x8a6a45)
    // wale stripe just under the gunwale (gold trim)
    const t = 0.86, sa = [a[0].clone().lerp(a[1], .12), a[1].clone().lerp(a[0], 0)], sb = [b[0].clone().lerp(b[1], .12), b[1].clone().lerp(b[0], 0)]
    wood.quad(a[0], b[0], b[0].clone().lerp(b[1], .12), a[0].clone().lerp(a[1], .12), 0xb08a48)
    wood.quad(a[4], a[4].clone().lerp(a[3], .12), b[4].clone().lerp(b[3], .12), b[4], 0xb08a48)
  }
  const r0 = rings[0], rN = rings[N]
  wood.quad(r0[0], r0[4], r0[3], r0[2], 0x4a2b17)
  wood.quad(rN[0], rN[1], rN[2], rN[4], 0x4a2b17)

  // stern castle
  wood.box(0x4f3120, -8.2, 3.05, 0, 3.6, 1.7, 3.4)
  wood.box(0x6a3f24, -8.2, 3.95, 0, 3.8, 0.18, 3.6)
  wood.box(0x7a4a2a, -8.2, 4.55, 0, 3.0, 0.14, 2.8)
  for (const zz of [-1.75, 1.75]) {
    for (let i = 0; i < 5; i++) wood.box(0x3a2416, -9.5 + i * 0.65, 4.45, zz, .08, .75, .08)
    wood.box(0x3a2416, -8.2, 4.86, zz, 3.3, .1, .1)
  }
  // stern windows (warm glow)
  // bowsprit
  wood.bar(0x4a3018, V(9.4, 2.7, 0), V(14.6, 4.2, 0), .17)
  wood.bar(0x4a3018, V(11.0, 3.2, 0), V(13.9, 2.0, 0), .06)

  // masts + yards + crow's nests
  const masts = [[4.2, 11.2, 3.4], [-0.2, 14.6, 3.6], [-6.0, 8.6, 2.0]]
  for (const [mx, mh, ylen] of masts) {
    wood.bar(0x4a3018, V(mx, 1.8, 0), V(mx, mh, 0), .23)
    wood.bar(0x4a3018, V(mx, mh - 1.2, -ylen), V(mx, mh - 1.2, ylen), .09)
    wood.bar(0x4a3018, V(mx, mh * .68, -ylen * .82), V(mx, mh * .68, ylen * .82), .08)
    // topsail yard at top
    wood.bar(0x4a3018, V(mx, mh - 3.6, -ylen * .55), V(mx, mh - 3.6, ylen * .55), .07)
  }
  wood.box(0x3a2416, -0.2, 11.4, 0, 1.15, .30, 1.15)
  wood.box(0x3a2416, 4.2, 9.3, 0, .8, .22, .8)

  // shrouds (rope ladders)
  const rig = 0x241a10
  for (const [mx, mh] of [[4.2, 11.2], [-0.2, 14.6], [-6.0, 8.6]]) {
    for (const side of [-1, 1]) {
      const w = ring(mx)[4].x * 0.92
      for (let k = 0; k < 3; k++) {
        wood.bar(rig, V(mx + .1, mh - 1.6, 0), V(mx - 1.2 + k * 0.55, 2.5, side * w), .022)
      }
      for (let k = 1; k < 6; k++) {
        const yy = 2.6 + k * 1.0
        const ww = w * (1 - (yy - 2.5) / (mh - 3))
        if (ww > 0.2) wood.bar(rig, V(mx - 0.4 - 0.1 * k, yy, side * ww * 1.08), V(mx - 1.0, yy, side * ww * 0.72), .016)
      }
    }
  }
  wood.bar(rig, V(-0.2, 14.5, 0), V(10.8, 2.6, 0), .03)
  wood.bar(rig, V(-0.2, 14.5, 0), V(-10, 3.6, 0), .03)
  wood.bar(rig, V(4.2, 11.1, 0), V(9.8, 2.4, 0), .025)
  wood.bar(rig, V(4.2, 11.1, 0), V(-0.2, 14.5, 0), .025)
  wood.bar(rig, V(-6.0, 8.5, 0), V(-10, 3.6, 0), .025)

  // deck rails / posts along both gunwales
  for (const side of [-1, 1]) {
    for (let i = -7; i <= 7; i++) {
      const x = i * 1.05
      const rr = ring(x)[4]
      wood.box(0x3a2416, x, rr.y + 0.34, side * rr.x * 0.94, .09, .68, .09)
    }
    // top rail as small segments
    for (let i = -7; i < 7; i++) {
      const x0 = i * 1.05, x1 = x0 + 1.05
      const y0 = ring(x0)[4].y + .66, y1 = ring(x1)[4].y + .66
      const w0 = ring(x0)[4].x * .94 * side, w1 = ring(x1)[4].x * .94 * side
      wood.bar(0x3a2416, V(x0, y0, w0), V(x1, y1, w1), .035)
    }
  }
  // gun ports + cannons on the side
  for (const side of [-1, 1]) {
    for (const gx of [-4.5, -2.2, 0.1, 2.4, 4.7]) {
      const rr = ring(gx)[4]
      const ww = rr.x * 0.94
      wood.box(0x1c120b, gx, rr.y - .45, side * ww * 0.985, .34, .34, .1)
      wood.bar(0x2a2118, V(gx, rr.y - .45, side * ww * 0.98), V(gx, rr.y - .42, side * (ww + .45)), .085)
    }
  }
  // anchor
  wood.bar(0x2c2a26, V(9.0, 2.3, 1.05), V(9.0, 0.4, 1.05), .05)
  wood.bar(0x2c2a26, V(8.65, 0.7, 1.05), V(9.35, 0.7, 1.05), .05)

  wood.mesh(ship, materials.wood)

  const cloth = new Batch()
  const sail = (mx, yTop, yBot, halfW, bulge, baseColor, seed) => {
    const cols = 5, rows = 4
    const P = (u, v) => {
      const z = (u - .5) * 2 * halfW
      const y = yTop + (yBot - yTop) * v
      const x = mx + bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.7 * v))
      return V(x, y, z)
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows
      const shade = 0.88 + 0.14 * Math.sin(seed + i * 1.7 + j * 2.3)
      const col = new THREE.Color(baseColor).multiplyScalar(shade).getHex()
      cloth.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col, [u0, 1 - v0, u1, 1 - v0, u1, 1 - v1, u0, 1 - v1])
    }
  }
  sail(-0.2, 12.9, 8.6, 3.3, .85, 0xffffff, 1)
  sail(-0.2, 7.6, 4.4, 3.6, .95, 0xf7f0e2, 2)
  sail(4.2, 9.6, 6.2, 2.5, .65, 0xffffff, 3)
  sail(4.2, 5.6, 3.2, 2.8, .75, 0xf7f0e2, 4)
  sail(-6.0, 6.2, 3.6, 1.8, .5, 0xffffff, 5)
  cloth.mesh(ship, materials.cloth)

  const glow = new Batch()
  glow.ball(0xffb347, -9.4, 4.5, 0.95, .17)
  glow.ball(0xffb347, -9.4, 4.5, -0.95, .17)
  glow.ball(0xffb347, 9.2, 3.5, -1.55, .15)
  glow.ball(0xffb347, -0.2, 11.0, -1.05, .14)
  glow.box(0xffc768, -9.95, 3.25, .95, .07, .5, .45)
  glow.box(0xffc768, -9.95, 3.25, -.95, .07, .5, .45)
  glow.box(0xffc768, -9.95, 3.25, .0, .07, .42, .38)
  glow.mesh(ship, materials.glow, false)

  const flagMat = new THREE.MeshBasicMaterial({ map: skullTexture(), transparent: true, alphaTest: .35, side: THREE.DoubleSide, toneMapped: false })
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.5), flagMat)
  flag.position.set(-1.75, 15.4, 0)
  ship.add(flag)

  return { ship, flag }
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

function makeTentacleGeometry(arms) {
  const pos = [], nor = [], uv = [], col = [], phase = [], idx = []
  const cA = new THREE.Color(0x3a1c50), cB = new THREE.Color(0x9a4f96), suck = new THREE.Color(0xc79bc0), tmp = new THREE.Color()
  for (const arm of arms) {
    const segs = 28, radial = 8
    const pts = arm.curve.getPoints(segs)
    const fr = arm.curve.computeFrenetFrames(segs, false)
    const base = pos.length / 3
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const p = pts[i], Nn = fr.normals[i], Bb = fr.binormals[i]
      const r = 0.14 + (arm.r0 - 0.14) * Math.pow(1 - t, 1.4)
      tmp.copy(cA).lerp(cB, Math.min(1, t * 1.15))
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * TAU
        const nx = Nn.x * cos(a) + Bb.x * sin(a)
        const ny = Nn.y * cos(a) + Bb.y * sin(a)
        const nz = Nn.z * cos(a) + Bb.z * sin(a)
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r)
        nor.push(nx, ny, nz)
        uv.push(t, j / radial)
        // a pale band along the underside (sucker side)
        const isSucker = (j === 3 || j === 4) && (i % 2 === 0) && t > 0.08
        if (isSucker) col.push(suck.r, suck.g, suck.b); else col.push(tmp.r, tmp.g, tmp.b)
        phase.push(arm.phase)
      }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
      const a = base + i * (radial + 1) + j, b = a + radial + 1
      idx.push(a, b, a + 1, a + 1, b, b + 1)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
  g.setIndex(idx)
  g.computeBoundingSphere()
  return g
}

function buildOctopus(scene, materials) {
  const OX = 162.5, OZ = 119.5
  const body = new Batch()
  // mantle / head with a bit of a brow
  body.ball(0x5c2e74, OX, 2.0, OZ, 4.7, 3.0, 4.7)
  body.ball(0x4a2360, OX, 5.5, OZ, 3.7, 5.0, 3.7)
  body.ball(0x3f1d54, OX, 8.4, OZ, 2.0, 2.5, 2.0)
  body.ball(0x552a6e, OX, 4.9, OZ - 1.9, 2.6, 1.6, 2.2)   // brow shading toward the camera
  // eyes: dark socket + yellow iris + slit pupil
  for (const s of [-1, 1]) {
    const ex = OX + s * 2.0, ey = 5.4, ez = OZ - 3.4
    body.ball(0x24102c, ex, ey, ez + .15, .92, .92, .5)
    body.ball(0xe8c84a, ex, ey, ez - .2, .68, .68, .35)
    body.ball(0x0c0610, ex, ey, ez - .5, .16, .5, .12)
  }
  body.mesh(scene, materials.octo)

  const arms = []
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * TAU + 0.35
    const len = 8.5 + 2.6 * Math.sin(k * 2.3 + 1.2)
    const h = 4.2 + 2.8 * Math.abs(Math.cos(k * 1.7))
    const pts = []
    for (let j = 0; j < 6; j++) {
      const t = j / 5
      const ang = a + 0.55 * t * t
      const rad = 2.4 + (len - 2.4) * t
      const y = 0.2 + h * Math.pow(t, 1.15) + (j === 5 ? 0.9 : 0)
      pts.push(V(OX + cos(ang) * rad, y, OZ + sin(ang) * rad))
    }
    arms.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), r0: 1.35, phase: k * 1.37 })
  }
  // one arm reaching toward the ship
  {
    const pts = [V(OX + 1.5, .2, OZ - 2.4), V(OX + 3.4, 1.8, OZ - 5.6), V(OX + 5.0, 4.8, OZ - 8.8), V(OX + 6.2, 8.0, OZ - 11.4), V(OX + 6.6, 10.4, OZ - 12.8)]
    arms.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), r0: 1.45, phase: 9.1 })
  }

  const tg = makeTentacleGeometry(arms)
  const uniforms = { uTime: { value: 0 } }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .58, side: THREE.DoubleSide })
  mat.customProgramCacheKey = () => 'pirate-tentacle'
  mat.onBeforeCompile = shader => {
    shader.uniforms.uTime = uniforms.uTime
    shader.vertexShader = 'uniform float uTime;\nattribute float aPhase;\n' + shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float sw = uv.x * uv.x;
      transformed.x += sin(uTime * 1.15 + uv.x * 4.0 + aPhase) * sw * 1.5;
      transformed.z += cos(uTime * 0.85 + uv.x * 3.1 + aPhase * 1.7) * sw * 1.1;
      transformed.y += sin(uTime * 0.7 + aPhase) * sw * 0.4;`
    )
  }
  const mesh = new THREE.Mesh(tg, mat)
  mesh.castShadow = true; mesh.receiveShadow = true
  mesh.userData.reflect = true
  scene.add(mesh)
  return { uniforms }
}

export function createPirate(scene) {
  const materials = {
    wood: makeWoodMaterial(),
    cloth: makeClothMaterial(),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .75, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    octo: makeOctopusMaterial(),
  }
  const { ship, flag } = buildShip(scene, materials)
  buildTreasure(scene, materials)
  const { uniforms } = buildOctopus(scene, materials)
  const baseShipY = ship.position.y
  return {
    octo: uniforms,
    update(time, camera, dusk = 0) {
      ship.position.y = baseShipY + Math.sin(time * .7) * .22
      ship.rotation.z = Math.sin(time * .55) * .018
      ship.rotation.x = Math.sin(time * .66 + .7) * .010
      flag.rotation.y = Math.sin(time * 1.7) * .12
      uniforms.uTime.value = time
      materials.glow.color.setScalar(.45 + dusk * 1.5)
    },
  }
}
