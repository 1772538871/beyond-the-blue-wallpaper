import * as THREE from './three.module.js'

export const bridgeStart = -1480
export const bridgeEnd = 550
export const pierPitch = 19
export const pierStations = Array.from({length:107},(_,i)=>-1473 + i* pierPitch)
export const trackStart = -1600
export const trackEnd = 1180

const clamp = THREE.MathUtils.clamp
const smooth = (a, b, v) => THREE.MathUtils.smoothstep(v, a, b)
const gauss = v => Math.exp(-v * v)

// Signed, repeatable rock displacement. The same seed is used for the
// contours, shoulders and seams so that erosion continues around corners.
function joint(u,v) {
  let h = Math.imul(u,0x51c3074d)^Math.imul(v,0x6b8441e3)
  h = Math.imul(h^(h>>>15),0xe9846af7)
  return (h^(h>>>15)) / 2147483648
}
export function relief(x,z) {
  const u=Math.floor(x),v=Math.floor(z)
  const a=x-u,b=z-v, s=a*a*(3-2*a),t=b*b*(3-2*b)
  const near=joint(u,v)*(1-s)+joint(u+1,v)*s
  const far=joint(u,v+1)*(1-s)+joint(u+1,v+1)*s
  return near+(far-near)*t
}

// Each block defines a limestone summit, its footprint at the foot of the
// precipice, the angle of its bedding, and the breadth of its broken crown.
const summits=[
  [-1512,572,109,89, .42,245,.11],[-1407,577,88,94,-.21,283,.29],
  [-1355,550,45,76, .33,250,.19],[-1295,488,48,68,-.18,242,.16],
  [-1239,525,68,82, .58,312,.25],[-1185,541,52,62,-.02,284,.25],
  [-1139,607,55,79,-.37,322,.15],[-1098,609,53,76,-.26,365,.31],
  [-1062,591,28,50,-.06,337,.31],[-1024,594,44,55, .24,350,.23],
  [-1010,536,41,56,-.09,254,.16],[-981,669,66,76,.11,311,.18],
  [-901,571,43,84, .12,299,.22],[-859,551,58,66,-.16,329,.26],
  [-822,536,37,58, .14,274,.23],[-774,570,56,71, .12,260,.10],
  [-735,484,45,53, .36,237,.12],[-698,475,44,55, .56,216,.24],
  [-681,605,74,75,-.41,274,.20],[-604,578,59,79, .14,229,.12],
  [-1115,822,105,81,.38,307,.19],[-1260,798,96,84,-.17,295,.18],
  [-1350,772,118,98,-.8,259,.20],[-838,804,124,85,.25,274,.22],
  [-1176,628,106,54,-.06,288,.47],[-947,634,107,51,-.28,279,.33],
  [-1090,518,61,32,.41,242,.38],[-853,489,47,22,-.52,245,.38],
  [-752,635,96,62,.11,233,.38],[-1286,618,129,51,.19,273,.32],
  [-803,514,40,28,.8,232,.32],[-1345,527,85,55,.48,215,.45]
].map(([x,z,w,d,a,h,cut])=>({
  x,z,w:w*1.24,d,h,cut:cut+.135,cos:Math.cos(a),sin:Math.sin(a),
  rake:Math.sin(x*.32), cove:Math.cos(z*.49)
}))

function shelf(period,value) {
  const f=value/period-Math.floor(value/period)
  return (smooth(.44,.68,f)-f)*period
}

function alpineHeight(x,z,lowland) {
  if(x>=-395||z<=145||lowland < .1) return lowland
  const range=smooth(145,400,z)*smooth(10,42,lowland)*(1-smooth(-648,-395,x))*
    smooth(-1850,-1430,x)*(1-smooth(826,1160,z))
  if(!range) return lowland
  const meadow=relief(x*.009,z*.011)*18+relief(x*.027,z*.023)*4+relief(x*.055,z*.043)*1.65
  const px=x+relief(x*.019,z*.016)*13+relief(x*.073,z*.025)*4+relief(x*.195,z*.097)*1.4
  const pz=z+relief(x*.016-170,z*.018)*13+relief(x*.063,z*.029)*9+relief(x*.15,z*.19)*2
  const channel=relief(x*.027+relief(x*.05,z*.036)*.23,z*.021)
  const flutes=Math.abs(relief(x*.073,z*.049))*13+Math.abs(relief(x*.169,z*.095))*7
  let basin=lowland+meadow, rock=0
  for(let i=0;i<summits.length;i++) {
    const t=summits[i]
    const dx=px-t.x, dz=pz-t.z
    if(Math.abs(dx)>378||Math.abs(dz)>358) continue
    const X=dx*t.cos+dz*t.sin, Z=dz*t.cos-dx*t.sin
    // Sloping talus, broken by ribs which fan out towards the floor.
    const dist=Math.sqrt(X*X*1.2+Z*Z)
    const base=163+(t.h-270)*.137+.21*t.w
    basin=Math.max(basin,base-.51*dist)
    if(dist>t.w+t.d+26) continue
    const a=X/t.w, b=Z/t.d
    const radial=Math.max(Math.abs(a),Math.abs(b),Math.abs(a*.84+b*.74),Math.abs(a*.72-b*.83))
    if(radial>1.34) continue
    const d=Math.max(0,radial-t.cut)/(1-t.cut)
    const roof=t.h+7-48*Math.abs(b-.24*a)-54*Math.abs(a)+42*a*t.rake+18*b*t.cove
    const wall=roof-(t.h-base-4)*d**(.83-.17*t.rake)
    rock=Math.max(rock,wall)
  }
  const stone=relief(px*.033,pz*.034)*11+relief(x*.121,z*.057)*5+relief(x*.241,z*.177)*2.0
  // Horizontal shelves cut across the limbs of the spurs. The bed height
  // drifts with the fold instead of contouring the peak in even terraces.
  const layer=x*.136-z*.128+relief(x*.019,z*.03)*6
  const edge=rock-23*Math.abs(channel)+flutes+stone*.82+layer
  const cliff=edge+shelf(34,edge)*.48+shelf(13,edge)*.31-layer
  const apron=basin+stone*.32+6*channel+flutes*.22
  const hill=Math.max(apron,cliff)
  return lowland+(hill-lowland)*range
}

function trackZ(s) {
  // Long offshore sweep returning towards the headland.
  if (s < 0) return -660 * (1 - gauss(s / 955))
  return 48 * (1 - Math.cos(s / 223)) - 27 * Math.sin((s - 550) / 89) * smooth(480,700,s)
}

function trackY(s) {
  return 6.4 + 19 * smooth(550, 1000, s) + 5.0 * smooth(1480, 1600, -s)
}

export function route(s) {
  return new THREE.Vector3(-s, trackY(s), trackZ(s))
}

export function tangent(s) {
  return route(s + 0.1).sub(route(s - 0.1)).normalize()
}

export function right(s) {
  const direction = tangent(s)
  return new THREE.Vector3(direction.z, 0, -direction.x).normalize()
}

export function routeOffset(s, lateral = 0, height = 0) {
  const point = route(s).addScaledVector(right(s), lateral)
  point.y += height
  return point
}


export function shoreLine(x) {
  const s = -x
  const cliff = 64 + 18*Math.cos(s*.018) + 8*Math.sin(s*.036) + 2.5*Math.sin(s*.132)
  const far = s<0
  const d = far ? bridgeStart - s : s - bridgeEnd
  return trackZ(s) - cliff + (cliff+48)*(1-smooth(-20,36,d)) + 255*(1-smooth(-64,-5,d))
    + 900 * (1 - smooth(-295,-55,d))
}

export const islands = [
  [199, 91, 31, 18, 8, -.20, 2.01],
  [-985, -1040, 245, 114, 56, -0.35, 2.2],
  [-1280,-1000, 230, 122, 71, 0.49, 1.2],
  [530, -1490, 305, 130, 39, -0.5, 2.3],
  [860, -1550, 272, 115, 70, 0.19, 3.5],
  [1290,-1350, 273, 174, 35, -0.30, 1.1],
  [1420,520, 470, 171, 37, -0.30, 2.7],
  [-1460,720, 490, 132, 85, 0.5, 1.1],
  [105,1730, 315, 200, 75, -0.35, 3.5],
]

export function islandHeight(x, z, island) {
  const [centerX, centerZ, rx, rz, height, rotation, seed] = island
  const dx = x - centerX
  const dz = z - centerZ
  const u = (dx * Math.cos(rotation) - dz * Math.sin(rotation)) / rx
  const v = (dx * Math.sin(rotation) + dz * Math.cos(rotation)) / rz
  const angle = Math.atan2(v, u)
  const radial = Math.hypot(u, v) * (1 + 0.12 * Math.sin(5 * angle + seed) + 0.09 * Math.cos(3 * angle - seed) + 0.025 * Math.sin(angle * 14))
  const dome = Math.max(0, 1 - radial ** 1.53)
  const spurs = 0.77 + 0.16 * Math.cos(5 * u + 2 * v + seed) + 0.10 * Math.cos(9 * v - 3 * u - seed)
  const detail = (Math.sin(u * 38 + v * 21) * Math.sin(v * 35) + 0.6 * Math.cos(u * 22 - v * 17)) * 0.012
  const mass=height * (dome ** 1.25 * spurs + detail * smooth(0, 0.22, dome)) - (radial - 0.92) * 8 - 2.5
  if(rx<66 || radial>1.06) return Math.max(-27,mass)
  const fold=1-Math.abs(Math.sin(5*u+3*v+seed+relief(x*.012,z*.012)))
  const ridge=fold*fold*height*.36+relief(x*.027,z*.021)*7+relief(x*.094,z*.067)*2
  return mass+ridge*smooth(.0,.31,dome)
}

export function mainlandHeight(x, z) {
  const coast = shoreLine(x)
  const inland = z - coast
  const foothills = 48 * gauss((z - 227) / 122) * (0.7 + 0.28 * Math.sin(x * 0.011))
  const ridges = 79 * gauss((z - 407) / 215) * (0.74 + 0.21 * Math.cos(x * 0.006)) +
    42 * gauss((z - 567) / 182) * (0.71 + 0.27 * Math.sin(x * 0.009))
  const roughness = Math.sin(x * 0.087 + z * 0.055) * 1.9 + Math.sin(x * 0.032 - z * 0.068) * 2.6 +
    Math.sin(x * 0.22 - z * 0.13) * 0.58
  const hill = (foothills + ridges + roughness) * smooth(0, 125, inland) * (1-.91*smooth(590,1260,x))
  let y = clamp(inland * 0.34, -32, 24 - 16*smooth(590,1260,x)) + hill
  if (x>1000) {
    const cape = trackZ(-x) + 157 + 42*Math.sin(x/87) + 13*Math.sin(x/32)
    y = Math.min(y,(cape-z)*.30)
  }
  const s = -x
  const crossing = s < bridgeStart ? bridgeStart - s : s - bridgeEnd
  const distance = Math.abs(z - trackZ(s))
  if (crossing > 0) {
    const embankment = trackY(s) - 0.65 - Math.max(0, distance - 2.6) * 0.12
    y = THREE.MathUtils.lerp(y, embankment, (1 - smooth(17, 74, distance)) * smooth(0, 27, crossing))
    if (distance < 7) y = Math.min(y, trackY(s) - 0.54)
  } else if (distance < 7) {
    y = Math.min(y, trackY(s) - 2)
  }
  // Cut through the old sea cliff behind the station. Keep all earthworks
  // clear of the station, platforms, town and shoreline.
  if (z>118 && z<221 && x< -865 && x> -1180) {
    const face=smooth(118,134,z)*smooth(25,35,distance)*(1-smooth(168,221,z))*
      smooth(-1180,-1052,x)*(1-smooth(-897,-865,x))
    const ribs=12*gauss((x+977+.24*(z-143))/18)+22*gauss((x+944-.48*(z-134))/11)
              +14*gauss((x+891-.25*(z-137))/8)-22*gauss((x+914+.21*(z-145))/18)
    const folds=relief(x*.034,z*.029)*11+relief(x*.086,z*.046)*4.9+relief(x*.24,z*.20)*2.5
    const bluff=Math.max(22.9,y+folds+ribs-3)
    const layer=bluff+x*.18+relief(x*.037,z*.023)*4
    y+=face*(bluff-y+.59*shelf(13,layer)+.24*shelf(21,layer))
  }
  return alpineHeight(x,z,y)
}

// All the ground meshes use the same diagonal (NW side to SE side in UV).
// Sample the actual triangles for plants, animals, construction and the camera:
// the continuous generator and its sampled vertices diverge on steep ridges.
const grids = []
export function registerGround(width, height, positions) {
  const X = new Float32Array(width), Z = new Float32Array(height)
  for (let i=0; i<width; i++) X[i]=positions[i*3]
  for (let i=0; i<height; i++) Z[i]=positions[i*width*3+2]
  grids.push({X,Z,width,positions,x0:X[0],z0:Z[0],x1:X[width-1],z1:Z[height-1]})
}

function interval(axis,v) {
  let lo=0,hi=axis.length-1
  while (hi-lo>1) {
    const mid=(hi+lo)>>>1
    if(axis[mid]<=v) lo=mid
    else hi=mid
  }
  return lo
}

export function terrainHeight(x,z,out=null) {
  if (out) out.slope=out.dx=out.dz=0
  if (grids.length) {
    let top=-32
    for(let i=0;i<grids.length;i++){
      const g=grids[i]
      if (x<g.x0 || x>g.x1 || z<g.z0 || z>g.z1) continue
      const {X,Z,width,positions:p}=g
      const ix=interval(X,x), iz=interval(Z,z)
      const w=X[ix+1]-X[ix], d=Z[iz+1]-Z[iz]
      const u=(x-X[ix])/w, v=(z-Z[iz])/d
      const k=3*(ix+width*iz)+1, j=k+3*width
      const a=p[k], b=p[k+3], c=p[j], e=p[j+3]
      const lower=u+v<=1
      const h=lower ? a+(b-a)*u+(c-a)*v : e+(c-e)*(1-u)+(b-e)*(1-v)
      if(h>top) {
        top=h
        if(out) {
          out.dx=(lower? b-a:e-c)/w
          out.dz=(lower? c-a:e-b)/d
          out.slope=Math.sqrt(out.dx*out.dx+out.dz*out.dz)
        }
      }
    }
    return top
  }
  let y = mainlandHeight(x, z)
  for (const island of islands) {
    if (Math.abs(x - island[0]) > island[2] * 1.7 || Math.abs(z - island[1]) > island[3] * 2.3) continue
    y = Math.max(y, islandHeight(x, z, island))
  }
  return y
}
