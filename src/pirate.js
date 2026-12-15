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
  constructor() { this.p = []; this.n = []; this.c = []; this.i = [] }
  add(geo, color, x, y, z, sx = 1, sy = 1, sz = 1, q = identity) {
    const pos = geo.attributes.position, nor = geo.attributes.normal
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
  quad(a, b, c, d, color) {
    const off = this.p.length / 3
    vA.copy(b).sub(a); vB.copy(c).sub(a); vA.cross(vB).normalize()
    c0.set(color)
    for (const p of [a, b, c, d]) {
      this.p.push(p.x, p.y, p.z); this.n.push(vA.x, vA.y, vA.z); this.c.push(c0.r, c0.g, c0.b)
    }
    this.i.push(off, off + 1, off + 2, off, off + 2, off + 3)
  }
  mesh(parent, material, cast = true) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.setIndex(this.i)
    g.computeBoundingSphere()
    const m = new THREE.Mesh(g, material)
    m.castShadow = cast; m.receiveShadow = true
    m.userData.reflect = true
    parent.add(m)
    return m
  }
}

function skullTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 80
  const g = c.getContext('2d')
  g.fillStyle = '#0c0c10'; g.fillRect(0, 0, 128, 80)
  g.fillStyle = '#efe6d2'
  g.beginPath(); g.arc(64, 32, 19, 0, TAU); g.fill()
  g.fillRect(49, 42, 30, 13)
  g.fillStyle = '#0c0c10'
  g.beginPath(); g.arc(56, 31, 5.5, 0, TAU); g.arc(72, 31, 5.5, 0, TAU); g.fill()
  g.fillRect(61, 40, 6, 6)
  g.strokeStyle = '#efe6d2'; g.lineWidth = 6; g.lineCap = 'round'
  g.beginPath(); g.moveTo(30, 64); g.lineTo(98, 30); g.moveTo(30, 30); g.lineTo(98, 64); g.stroke()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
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
  const L = 10, N = 16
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
  }
  const r0 = rings[0], rN = rings[N]
  wood.quad(r0[0], r0[4], r0[3], r0[2], 0x4a2b17)
  wood.quad(r0[0], r0[2], r0[1], r0[1], 0x4a2b17)
  wood.quad(rN[0], rN[1], rN[2], rN[4], 0x4a2b17)

  // stern castle & rails
  wood.box(0x4f3120, -8.3, 3.05, 0, 3.4, 1.7, 3.4)
  wood.box(0x6a3f24, -8.3, 3.95, 0, 3.6, 0.18, 3.6)
  for (const zz of [-1.7, 1.7]) wood.box(0x3a2416, -8.3, 4.5, zz, 3.4, .12, .12)
  // bowsprit
  wood.bar(0x4a3018, V(9.4, 2.6, 0), V(14.2, 4.0, 0), .16)
  // masts
  const masts = [[4.2, 11.2, 3.4], [-0.2, 14.6, 3.6], [-6.0, 8.6, 2.0]]
  for (const [mx, mh, ylen] of masts) {
    wood.bar(0x4a3018, V(mx, 1.8, 0), V(mx, mh, 0), .22)
    wood.bar(0x4a3018, V(mx, mh - 1.2, -ylen), V(mx, mh - 1.2, ylen), .09)
    wood.bar(0x4a3018, V(mx, mh * .68, -ylen * .82), V(mx, mh * .68, ylen * .82), .08)
  }
  // main mast crow's nest
  wood.box(0x3a2416, -0.2, 11.4, 0, 1.1, .28, 1.1)
  // rigging
  const rig = 0x1a120c
  wood.bar(rig, V(-0.2, 14.4, 0), V(10.6, 2.5, 0), .028)
  wood.bar(rig, V(-0.2, 14.4, 0), V(-10, 3.6, 0), .028)
  wood.bar(rig, V(4.2, 11.1, 0), V(9.8, 2.4, 0), .025)
  wood.bar(rig, V(4.2, 11.1, 0), V(-0.2, 14.4, 0), .025)
  wood.bar(rig, V(-6.0, 8.5, 0), V(-10, 3.6, 0), .025)
  // side rails
  for (const side of [-1, 1]) {
    for (let i = -7; i <= 7; i += 2) {
      const x = i * 1.1
      const w = ring(x)[4].x
      wood.box(0x3a2416, x, ring(x)[4].y + 0.32, side * w * 0.95, .1, .6, .1)
    }
  }
  wood.mesh(ship, materials.wood)

  const cloth = new Batch()
  const sail = (mx, yTop, yBot, halfW, bulge, baseColor, seed) => {
    const cols = 4, rows = 3
    const P = (u, v) => {
      const z = (u - .5) * 2 * halfW
      const y = yTop + (yBot - yTop) * v
      const x = mx + bulge * Math.sin(Math.PI * u) * Math.sin(Math.PI * (0.15 + 0.7 * v))
      return V(x, y, z)
    }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const u0 = i / cols, u1 = (i + 1) / cols, v0 = j / rows, v1 = (j + 1) / rows
      const shade = 0.9 + 0.1 * Math.sin(seed + i * 1.7 + j * 2.3)
      const col = new THREE.Color(baseColor).multiplyScalar(shade).getHex()
      cloth.quad(P(u0, v0), P(u1, v0), P(u1, v1), P(u0, v1), col)
    }
  }
  sail(-0.2, 12.8, 8.6, 3.3, .8, 0xd9cfb5, 1)
  sail(-0.2, 7.6, 4.4, 3.6, .9, 0xcfc3a8, 2)
  sail(4.2, 9.6, 6.2, 2.5, .6, 0xd9cfb5, 3)
  sail(4.2, 5.6, 3.2, 2.8, .7, 0xcfc3a8, 4)
  sail(-6.0, 6.2, 3.6, 1.8, .5, 0xd2c6ab, 5)
  cloth.mesh(ship, materials.cloth)

  const glow = new Batch()
  glow.ball(0xffb347, -9.6, 4.3, 0.9, .26)
  glow.ball(0xffb347, 9.2, 3.4, -1.6, .24)
  glow.ball(0xffb347, -0.2, 10.9, -1.1, .22)
  glow.box(0xffc768, -9.99, 3.1, 1.1, .08, .55, .45)
  glow.box(0xffc768, -9.99, 3.1, -1.1, .08, .55, .45)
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
    wood.ball(0x6a4522, x, y0 + 0.82, z, .86, .42, .54)
    metal.box(0xd9a441, x, y0 + 0.42, z, 1.74, .12, 1.04, ry)
    metal.ball(0xf2c14e, x, y0 + 1.02, z, .62, .26, .40)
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
    const a = rnd() * TAU, r = 0.6 + rnd() * 3.4
    const x = 173.2 + cos(a) * r, z = 86.9 + sin(a) * r * 0.6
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
  const cA = new THREE.Color(0x3a1c50), cB = new THREE.Color(0x9a4f96), tmp = new THREE.Color()
  for (const arm of arms) {
    const segs = 26, radial = 7
    const pts = arm.curve.getPoints(segs)
    const fr = arm.curve.computeFrenetFrames(segs, false)
    const base = pos.length / 3
    for (let i = 0; i <= segs; i++) {
      const t = i / segs
      const p = pts[i], Nn = fr.normals[i], Bb = fr.binormals[i]
      const r = 0.12 + (arm.r0 - 0.12) * Math.pow(1 - t, 1.3)
      tmp.copy(cA).lerp(cB, Math.min(1, t * 1.15))
      for (let j = 0; j <= radial; j++) {
        const a = j / radial * TAU
        const nx = Nn.x * cos(a) + Bb.x * sin(a)
        const ny = Nn.y * cos(a) + Bb.y * sin(a)
        const nz = Nn.z * cos(a) + Bb.z * sin(a)
        pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r)
        nor.push(nx, ny, nz)
        uv.push(t, j / radial)
        col.push(tmp.r, tmp.g, tmp.b)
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
  const OX = 166.5, OZ = 117
  const body = new Batch()
  body.ball(0x5c2e74, OX, 2.1, OZ, 4.9, 3.1, 4.9)
  body.ball(0x4a2360, OX, 5.7, OZ, 4.0, 5.3, 4.0)
  body.ball(0x3f1d54, OX, 8.6, OZ, 2.2, 2.6, 2.2)
  // eyes
  body.ball(0xe8c84a, OX - 2.1, 5.3, OZ - 3.3, .75)
  body.ball(0xe8c84a, OX + 2.1, 5.3, OZ - 3.3, .75)
  body.ball(0x140a14, OX - 2.1, 5.3, OZ - 3.95, .38)
  body.ball(0x140a14, OX + 2.1, 5.3, OZ - 3.95, .38)
  body.mesh(scene, materials.wood)

  const arms = []
  for (let k = 0; k < 7; k++) {
    const a = k / 7 * TAU + 0.35
    const len = 8.5 + 2.6 * Math.sin(k * 2.3 + 1.2)
    const h = 4.2 + 2.8 * Math.abs(Math.cos(k * 1.7))
    const pts = []
    for (let j = 0; j < 5; j++) {
      const t = j / 4
      const ang = a + 0.55 * t * t
      const rad = 2.4 + (len - 2.4) * t
      const y = 0.2 + h * Math.pow(t, 1.15)
      pts.push(V(OX + cos(ang) * rad, y, OZ + sin(ang) * rad))
    }
    arms.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), r0: 1.05, phase: k * 1.37 })
  }
  // one arm reaching toward the ship
  {
    const pts = [V(OX + 1.5, .2, OZ - 2.4), V(OX + 3.2, 1.6, OZ - 5.2), V(OX + 4.4, 4.6, OZ - 8.2), V(OX + 5.4, 7.8, OZ - 10.6)]
    arms.push({ curve: new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5), r0: 1.15, phase: 9.1 })
  }

  const tg = makeTentacleGeometry(arms)
  const uniforms = { uTime: { value: 0 } }
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .55, side: THREE.DoubleSide })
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
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, metalness: .02, side: THREE.DoubleSide }),
    cloth: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .9, metalness: 0, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .35, metalness: .75, side: THREE.DoubleSide }),
    glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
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
