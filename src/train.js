import * as THREE from './three.module.js';
import {paintSwallow} from './swallow.js';

const LENGTH = 19.2;
const OFFSET = 10.05;
const BOX = new THREE.BoxGeometry(1, 1, 1);
const PLANE = new THREE.PlaneGeometry(1, 1);
const ROUND = new THREE.CylinderGeometry(1, 1, 1, 24);
const vec = (x, y, z) => new THREE.Vector3(x, y, z);

function upholsteryGeometry(width, height, depth, radius, back = false) {
  // A round-over only needs one segment at either side. Retain mid-points
  // across the upholstery so the convex backs still catch the window light.
  const geometry = new THREE.BoxGeometry(width, height, depth, 6, 4, 4);
  const {position, normal, uv} = geometry.attributes;
  const edge = vec(width / 2 - radius, height / 2 - radius, depth / 2 - radius);
  const minimum = edge.clone().negate();
  const point = new THREE.Vector3();
  const core = new THREE.Vector3();
  const direction = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    core.copy(point).clamp(minimum, edge);
    direction.copy(point).sub(core).normalize();
    const face = Math.abs(normal.getX(i)) > .5 ? 'end' : Math.abs(normal.getY(i)) > .5 ? 'top' : 'side';
    const u = face === 'end' ? point.z : point.x;
    const v = face === 'top' ? point.z : point.y;
    uv.setXY(i, u / .145, v / .145);
    point.copy(core).addScaledVector(direction, radius);
    const puff = Math.max(0, 1 - (point.x / (width / 2)) ** 2);
    if (back) point.z += direction.z * .027 * puff * (1 - (point.y / (height / 2)) ** 2);
    else point.y += Math.max(0, direction.y) * .025 * puff * (1 - (point.z / (depth / 2)) ** 2);
    position.setXYZ(i, point.x, point.y, point.z);
    normal.setXYZ(i, direction.x, direction.y, direction.z);
  }
  return geometry;
}

const CUSHION = upholsteryGeometry(.583, .137, .563, .051);
const BACKREST = upholsteryGeometry(.455, .837, .126, .053, true);
const CLOTH = upholsteryGeometry(.345, .169, .142, .028, true);
const ARMREST = upholsteryGeometry(.089, .051, .427, .021);
const BAG = upholsteryGeometry(.62, .27, .25, .09, true);

function add(parent, geometry, material, x, y, z) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function box(parent, material, x, y, z, dx, dy, dz) {
  const mesh = add(parent, BOX, material, x, y, z);
  mesh.scale.set(dx, dy, dz);
  return mesh;
}

function round(parent, material, x, y, z, radius, depth, axis) {
  const mesh = add(parent, ROUND, material, x, y, z);
  mesh.scale.set(radius, depth, radius);
  if (axis === 'z') mesh.rotation.x = Math.PI / 2;
  if (axis === 'x') mesh.rotation.z = Math.PI / 2;
  return mesh;
}

function beam(parent, m, start, end, size) {
  const direction = end.clone().sub(start);
  const center = start.clone().lerp(end, .5);
  const mesh = box(parent, m, center.x, center.y, center.z, size, direction.length(), size);
  mesh.quaternion.setFromUnitVectors(vec(0, 1, 0), direction.normalize());
  return mesh;
}

function texture(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function sign(parent, map, x, y, z, width, height, yaw) {
  const material = new THREE.MeshBasicMaterial({map, transparent: true, alphaTest: .36, toneMapped: false});
  const mesh = add(parent, PLANE, material, x, y, z);
  mesh.rotation.y = yaw;
  mesh.scale.set(width, height, 1);
  return mesh;
}

function repeat(map) {
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.anisotropy = 8;
  return map;
}

function moquette(base, light, shadow) {
  const map = texture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    let seed = 811;
    for (let y = 0; y < h; y += 5) {
      for (let x = 0; x < w; x += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        ctx.globalAlpha = .12 + (seed & 31) / 105;
        ctx.fillStyle = seed & 32 ? light : shadow;
        ctx.fillRect(x + (y % 2), y + ((seed >> 8) & 1), 2, 3);
      }
    }
    ctx.strokeStyle = light;
    ctx.globalAlpha = .26;
    ctx.lineWidth = 3.6;
    for (let row = -1; row <= 5; row++) {
      for (let col = -1; col <= 2; col++) {
        const x = col * 128 + (row % 2 ? 64 : 0);
        const y = row * 64 + 42;
        for (const radius of [15, 27, 39]) {
          ctx.beginPath();
          ctx.arc(x, y, radius, Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;
  });
  return repeat(map);
}

function plankTexture() {
  const map = texture(512, 256, (ctx, w, h) => {
    let seed = 827;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const colors = ['#6c4d38', '#73523b', '#76583e', '#664a38'];
    for (let i = 0; i < colors.length; i++) {
      ctx.fillStyle = colors[i];
      ctx.fillRect(0, i * 64, w, 64);
      ctx.fillStyle = '#4c382e';
      ctx.fillRect(0, i * 64, w, 2);
      const joint = 78 + 113 * i;
      ctx.fillRect(joint, i * 64 + 2, 2, 62);
      ctx.fillStyle = '#a57855';
      ctx.globalAlpha = .35;
      ctx.fillRect(0, i * 64 + 3, w, 1);
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < 330; i++) {
      const x = random() * w;
      const y = random() * h;
      ctx.strokeStyle = i % 2 ? '#38261c32' : '#c0906744';
      ctx.beginPath();
      ctx.moveTo(x - 70, y);
      ctx.bezierCurveTo(x - 35, y + 3, x + 27, y - 4, x + 100, y);
      ctx.stroke();
    }
  });
  map.repeat.set(8, 4);
  return repeat(map);
}

// A moving window projection, in carriage space. The full route has only one
// coarse outdoor shadow map; fine slats and frames would alias in that map.
const wind = {value: 0};
const twilight = {value: 0};
const breeze = {value: .82};
const slip = {value: 0};
const nearestMast = {value: 9999};
// Same route distances as the telegraph line above the coastal cutting.
const masts = [584,615,647,677,708,739,772,805,839,872,897,918,943,967,996,1026,1055,1082,1111,1141,1170];
function windowBounce(material, grain = 0) {
  material.userData.interior = true;
  material.customProgramCacheKey = () => 'car-light-v3-' + grain;
  material.onBeforeCompile = shader => {
    shader.uniforms.seaTime = wind;
    shader.uniforms.twilight = twilight;
    shader.uniforms.night = skyLight.uniforms.night;
    shader.uniforms.nearestMast = nearestMast;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 cabinPoint, cabinNormal, cabinView; uniform float nearestMast; varying float mast;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ncabinPoint = position;\ncabinNormal = normal;\ncabinView = (cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)-position;\nmast = nearestMast + modelMatrix[3].x + position.x*modelMatrix[0].x - .32*(position.z+1.) + .095*(position.y-2.);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float seaTime, twilight, night; varying vec3 cabinPoint, cabinNormal, cabinView; varying float mast;')
      .replace('#include <opaque_fragment>', `
        vec3 p = cabinPoint;
        vec3 n = normalize(cabinNormal);
        vec3 v = normalize(cabinView);
        vec3 sunRay = vec3(-.38 + .075*sin(seaTime*.35), mix(.91,.40,twilight), -1.);
        float distanceToWindow = p.z+1.48;
        vec2 ray = p.xy + sunRay.xy * distanceToWindow;
        float u = abs(mod(ray.x + 1.061,2.122) - 1.061);
        float edge = max(.009, .036*distanceToWindow);
        float penumbra = 1.-smoothstep(.716-edge,.716+edge,u);
        float beam = penumbra * (1.-smoothstep(.54-edge,.54+edge,abs(ray.y-2.846)));
        beam *= smoothstep(.016,.016+edge,abs(ray.y-3.205));
        beam *= 1.-smoothstep(7.23,7.33,abs(ray.x));
        beam *= 1.-.35*smoothstep(.5,.78,u+.095*sin(8.*p.y-2.*seaTime+p.x));
        beam *= .45+.55*smoothstep(.035,.34,abs(mast));
        float sun = max(0.,dot(n,normalize(sunRay))) * beam;
        float occlusion = (.51+.49*smoothstep(1.23,1.75,p.y))*(1.-.37*smoothstep(3.28,3.59,p.y));
        occlusion *= 1.-.8*smoothstep(.32,.63,abs(p.z))*(1.-smoothstep(1.27,1.63,p.y));
        occlusion *= 1.-.32*smoothstep(1.18,1.36,abs(p.z));
        occlusion *= 1.-.29*exp(-16.*abs(p.y-2.15))*smoothstep(1.12,1.35,abs(p.z));
        // Contact and cast shadows for the objects on the window ledge.
        if (p.x > -2.68 && p.x < -1.565 && p.z < -.89 && p.y > 2.16 && p.y < 2.166) {
          vec2 vase = p.xz - vec2(-2.141,-1.185);
          vec2 book = p.xz - vec2(-1.816,-1.079);
          float contact = 1.-smoothstep(.043,.082,length(vase));
          vec2 ticket = p.xz - vec2(-2.389,-1.105);
          ticket = mat2(.972,-.235,.235,.972)*ticket;
          float paper = 1.-smoothstep(.95,1.19,max(abs(ticket.x-.002)/.087,abs(ticket.y-.003)/.040));
          contact += .72*paper;
          sun *= 1.-.66*paper;
          contact += 1.-smoothstep(.95,1.31,max(abs(book.x-.14*book.y)/.146,abs(book.y+.14*book.x)/.094));
          float k = clamp(vase.y,0.,.17);
          float castVase = 1.-smoothstep(.028,.052,length(vase+vec2(sunRay.x*k,-k)));
          float castBook = 1.-smoothstep(.95,1.16,max(abs(book.x-.11*book.y-.022)/.142,abs(book.y+.11*book.x-.048)/.133));
          float stem = 1.-smoothstep(.0,.014,abs(vase.x+sunRay.x*vase.y));
          float leaf = smoothstep(.56,.79,.67*sin(vase.x*176.)+.54*cos(vase.y*201.))* (1.-smoothstep(.06,.142,length(vase-vec2(.111,.31))));
          sun *= 1.-.97*max(max(castBook,castVase),max(leaf,.72*stem*step(.0,vase.y)));
          occlusion *= 1.-.85*contact;
        }
        float lamp = exp(-4.*abs(mod(p.x+1.06,2.12)-1.06)-3.1*abs(p.z)-2.9*abs(3.42-p.y));
        vec3 ambient = vec3(.31,.34,.39) + vec3(.29,.42,.58)*max(0.,-n.z) + vec3(.19,.125,.06)*max(0.,n.z);
        ambient += vec3(.36,.34,.31)*max(0.,n.y);
        ambient *= occlusion * (1.-.50*smoothstep(6.78,9.54,abs(p.x)));
        ambient *= .84+.16*cos(.89*p.x+1.1);
        ambient *= mix(vec3(1.),vec3(.68,.51,.61),twilight);
        ambient += vec3(3.1,1.31,.36)*lamp;
        // Night: the cabin lamps fill the interior with warm light.
        ambient += vec3(.85,.42,.16)*night*occlusion*(.72+.28*lamp*4.);
        vec3 sunColor = mix(vec3(3.84,2.82,1.89),vec3(4.98,1.61,.57),twilight);
        vec3 reflected = reflect(-v,n);
        float sheen = pow(1.-max(0.,dot(v,n)),3.6)*.63;
        float glint = pow(max(0.,dot(normalize(sunRay),reflected)),24.);
        float reflection = max(.0,-reflected.z) * (.3+max(.0,reflected.y));
        float grain = ${grain.toFixed(2)};
        float veins = p.x*1.64 + p.y*393. + p.z*191.;
        veins += 2.5*sin(veins*.082+p.x*3.) + .32*sin(veins*.849);
        float micro = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
        vec3 albedo = diffuseColor.rgb*(1.+grain*(.078*sin(veins)+.065*sin(veins*2.81))+.105*micro);
        // Varnish worn pale along the wooden inner lip of the window.
        if(grain>.9 && abs(p.y-2.193)<.027 && abs(abs(p.z)-1.24)<.037){
          float rub = .43-.36*smoothstep(.002,.019,abs(abs(p.z)-1.24));
          albedo = mix(albedo,vec3(.69,.42,.20),rub*(.80+.2*sin(veins*.054)));
        }
        if(grain>.9 && n.y>.95 && p.y>2.16 && p.y<2.22) albedo*=vec3(.63,.57,.60);
        outgoingLight = albedo*(ambient+sunColor*sun*(1.-.88*night)) + totalEmissiveRadiance*(.37+.55*night);
        outgoingLight += vec3(.58,.82,1.) * reflection * (.023+sheen) * occlusion;
        outgoingLight += vec3(1.,.82,.56)*pow(max(.0,n.y),3.)*exp(-18.*abs(abs(p.z)-1.275))*sun*.32;
        outgoingLight += sunColor*(.13+sheen)*glint*beam;
        #include <opaque_fragment>
      `);
  };
  return material;
}

let skyLight;
function glazing() {
  return new THREE.ShaderMaterial({
    uniforms: {twilight,...skyLight.uniforms},
    side: THREE.DoubleSide, transparent: true, depthWrite: false, forceSinglePass: true,
    vertexShader: `
      varying vec3 eye, outward, coord;
      varying float farGlass;
      void main(){
        vec4 p = modelMatrix * vec4(position,1.);
        eye = cameraPosition - p.xyz;
        farGlass = smoothstep(21.,29.8,length(cameraPosition-modelMatrix[3].xyz));
        outward = mat3(modelMatrix)*normal;
        coord = position;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 eye, outward, coord;
      varying float farGlass;
      uniform float twilight;
      ${skyLight.shader}
      void main(){
        vec3 n = normalize(outward);
        vec3 v = normalize(eye);
        float facing = dot(n,v);
        vec3 r = reflect(-v,n);
        float f = pow(1.-abs(facing),4.);
        vec3 reflectedSky=sampleSky(normalize(vec3(r.x,abs(r.y)*.61+.024,r.z)),1.21);
        vec3 tint=mix(vec3(.032,.103,.15),vec3(.092,.229,.346),smoothstep(-.28,.17,r.y));
        tint+=reflectedSky*mix(.093,.292,smoothstep(-.17,.14,r.y));
        float bevel = smoothstep(.26,.60,abs(coord.y-2.85));
        tint *= 1.0-.235*bevel;
        tint += vec3(.45,.65,.85)*f;
        tint = mix(tint,tint*vec3(.73,.54,.72)+vec3(.24,.071,.018)*exp(-12.*abs(r.y)),twilight);
        // Night carriage lighting: warm glowing panes behind the glass.
        float paneGlow=.80+.20*sin(coord.x*1.7+2.1);
        tint=mix(tint,vec3(1.20,.58,.21)*paneGlow+tint*.16,night*.88);
        float opacity = facing > 0. ? .84+.12*f : .008+.033*f;
        // As the seat mesh falls below window-detail scale, ease it into
        // a distant fabric silhouette in the existing pane draw.
        if (farGlass>.0 && facing>.0 && abs(coord.x)<7.3){
          float edge = mod(coord.x+1.061,2.122)-1.061;
          float hem = smoothstep(.36,.77,edge+.15*(2.93-coord.y))*smoothstep(2.48,2.64,coord.y);
          tint += farGlass*hem*mix(vec3(.125,.102,.083),vec3(.078,.042,.012),twilight);
          opacity = mix(opacity,1.,farGlass);
        }
        gl_FragColor = vec4(tint,opacity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
}

function enamelPaint(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.seaTime=wind;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 panelPosition;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\npanelPosition = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 panelPosition; uniform float seaTime;')
      .replace('#include <opaque_fragment>', `
        float h = panelPosition.y;
        float x = panelPosition.x;
        float edge = 1. - .45*exp(-14.*abs(h - 3.695)) - .16*exp(-20.*abs(h-2.165));
        float bounce = smoothstep(1.16,1.97,h);
        float c = x*.75 + sin(h*5.+seaTime*.54)*.29;
        float water = pow(max(.0,sin(c*3.3+sin(h*11.+seaTime))+sin(c*4.06-h*19.+seaTime*1.42)-1.09),2.);
        outgoingLight *= edge * mix(vec3(.68,.77,.86),vec3(1.055),bounce);
        outgoingLight += vec3(.093,.186,.19)*water*(1.-bounce);
        outgoingLight += vec3(.03,.084,.12)*exp(-12.*abs(h-1.996));
        outgoingLight += vec3(.12,.092,.05)*exp(-pow(abs(h-3.36)*1.9,2.))*(.5+.5*sin(.48*x+seaTime*.48));
        outgoingLight *= 1.+.019*cos(x*8.94+.55);
        #include <opaque_fragment>
      `);
  };
  return material;
}

function artwork() {
  const livery = texture(896, 160, (ctx) => {
    ctx.strokeStyle = '#e9c58a';
    ctx.fillStyle = '#f1ddb9';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(117, 80, 48, 0, 7);
    ctx.stroke();
    for (const y of [77, 91, 105]) {
      ctx.beginPath();
      ctx.moveTo(85, y);
      ctx.bezierCurveTo(100, y - 20, 123, y + 13, 150, y - 6);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(124, 58, 8, 0, 7);
    ctx.fill();
    ctx.font = 'bold 61px "Yu Mincho", serif';
    ctx.fillText('海 岸 鉄 道', 197, 74);
    ctx.font = 'bold 25px Georgia, serif';
    ctx.letterSpacing = '7px';
    ctx.fillText('COASTAL RAILWAY', 202, 118);
  });
  const destination = texture(640, 180, (ctx, w, h) => {
    ctx.fillStyle = '#233234';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b6a171';
    ctx.lineWidth = 5;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe4a9';
    ctx.font = 'bold 78px "Yu Mincho", serif';
    ctx.fillText('海 岸 ゆ き', w / 2, 108);
    ctx.font = '24px Georgia, serif';
    ctx.letterSpacing = '8px';
    ctx.fillText('SEASIDE LOCAL', w / 2, 145);
  });
  const poster = texture(270, 360, (ctx, w, h) => {
    ctx.fillStyle = '#ead4a7';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#d59462';
    ctx.beginPath();
    ctx.arc(189, 114, 35, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#719791';
    ctx.beginPath();
    ctx.moveTo(0, 191);
    ctx.bezierCurveTo(45, 95, 135, 199, 190, 196);
    ctx.lineTo(w, 160);
    ctx.lineTo(w, 266);
    ctx.lineTo(0, 266);
    ctx.fill();
    ctx.fillStyle = '#316164';
    ctx.fillRect(0, 236, w, 35);
    ctx.fillStyle = '#334644';
    ctx.font = 'bold 34px "Yu Mincho", serif';
    ctx.textAlign = 'center';
    ctx.fillText('海辺の旅', w / 2, 59);
    ctx.font = '17px Georgia, serif';
    ctx.fillText('A DAY BY THE SEA', w / 2, 307);
    ctx.font = '12px Georgia, serif';
    ctx.fillText('COASTAL RAILWAY', w / 2, 331);
  });
  const number = index => texture(240, 95, (ctx, w, h) => {
    ctx.strokeStyle = '#e0bb7b';
    ctx.fillStyle = '#f7dc9b';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.textAlign = 'center';
    ctx.font = 'bold 53px Georgia, serif';
    ctx.fillText(String(101 + index), w / 2, 66);
  });
  const timber = texture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#b18054';
    ctx.fillRect(0, 0, w, h);
    let seed = 43;
    const random = () => {
      seed = (1664525 * seed + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 207; i++) {
      const x = random() * w;
      const y = random() * h;
      ctx.strokeStyle = i % 3 ? '#77432231' : '#f9cd9952';
      ctx.lineWidth = .5 + random() * 1.7;
      ctx.beginPath();
      ctx.moveTo(x - 90, y);
      ctx.bezierCurveTo(x - 45, y - 6, x + 25, y + 4, x + 130, y);
      ctx.stroke();
    }
  });
  const ticket = texture(512, 232, (ctx, w, h) => {
    // Blue swallow hand stamp, clipped corners and a punched short edge.
    ctx.beginPath();
    ctx.moveTo(18,0); ctx.lineTo(w-18,0); ctx.lineTo(w,18);
    ctx.lineTo(w,h-18); ctx.lineTo(w-18,h); ctx.lineTo(18,h);
    ctx.lineTo(0,h-18); ctx.lineTo(0,18); ctx.closePath();
    ctx.moveTo(0,99); ctx.arc(0,116,17,-Math.PI/2,Math.PI/2);
    ctx.clip('evenodd');
    const stock = ctx.createLinearGradient(0, 10, w, h);
    stock.addColorStop(0, '#ffedc8');
    stock.addColorStop(.83, '#ffe1ac');
    stock.addColorStop(1, '#fff1da');
    ctx.fillStyle = stock;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#b37d47';
    ctx.lineWidth = 4;
    ctx.strokeRect(16,16,w-32,h-32);
    ctx.lineWidth = 1.6;
    ctx.strokeRect(23,23,w-46,h-46);
    ctx.strokeStyle = '#477692';
    ctx.setLineDash([6,7]);
    ctx.beginPath(); ctx.moveTo(315,0); ctx.lineTo(315,h); ctx.stroke();
    ctx.fillStyle = '#1e4760';
    ctx.font = 'bold 49px serif';
    ctx.fillText('\u6d77 \u5cb8 \u9244 \u9053', 49, 91);
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText('SEASIDE LOCAL', 51, 132);
    ctx.font = '22px Georgia, serif';
    ctx.fillStyle = '#a14732';
    ctx.fillText('N\u00ba   0318   /   07', 53, 178);
    paintSwallow(ctx,405,111,145,'#135685');
  });
  return {livery, destination, poster, number, timber, ticket};
}

function palette(graphics) {
  const paint = (color, roughness = .64, metalness = 0) => new THREE.MeshStandardMaterial({color, roughness, metalness});
  const lamp = (color, emissiveIntensity) => new THREE.MeshStandardMaterial({color, emissive: color, emissiveIntensity, roughness: .31});
  const bounce = (color, emissive, emissiveIntensity) => new THREE.MeshStandardMaterial({
    color, emissive, emissiveIntensity, roughness: .88
  });
  const cloth = (base, light, shadow, tint, emission) => {
    const material = bounce(tint, emission, .22);
    material.map = moquette(base, light, shadow);
    material.roughness = .99;
    return windowBounce(material);
  };
  const armWood = windowBounce(new THREE.MeshStandardMaterial({
    color: '#cfb394', map: repeat(graphics.timber.clone()), roughness: .64, emissive: '#ab754b', emissiveIntensity: .21
  }));
  const floor = bounce('#d1b79a', '#977045', .12);
  floor.map = plankTexture();
  const ceiling = windowBounce(bounce('#c9b69a', '#add0de', .035));
  const glass = glazing();
  return {
    navy: enamelPaint(paint('#62bdd4', .27, .1)), ivory: enamelPaint(paint('#fff3da', .35, .02)),
    cream: windowBounce(paint('#efdfc6')), under: paint('#303e4a', .83, .16),
    wheel: paint('#3e4857', .65, .45), rim: paint('#7d8792', .48, .67),
    rubber: paint('#2e4356', .81), gold: paint('#e2ba7e', .32, .48),
    chrome: paint('#dbe4ec', .22, .62), grey: paint('#556070', .61, .14),
    roof: paint('#888c94', .73, .13), walnut: windowBounce(bounce('#633720', '#a16d43', .07), 1),
    timber: windowBounce(new THREE.MeshStandardMaterial({map: graphics.timber, roughness: .72, emissive: '#9c6e4c', emissiveIntensity: .04}), 1),
    insideCream: windowBounce(bounce('#ead7b9', '#c8a676', .12)), ceiling, armWood,
    floor: windowBounce(floor, .6), brass: windowBounce(paint('#c79c61', .31, .46)),
    teak: windowBounce(paint('#a96940'), 1.), enamel: windowBounce(paint('#38414a')),
    teal: cloth('#175b73', '#8cc8ca', '#122e45', '#eaf3ff', '#24455a'),
    tealSeam: windowBounce(bounce('#376c79', '#385d57', .12)),
    bag: cloth('#9d835d', '#d7bf8b', '#695034', '#efdabe', '#856d4c'),
    leather: bounce('#775438', '#674830', .18),
    glass, windshield: glass,
    headlight: lamp('#ffefb2', 4.2), tail: lamp('#dc5936', .38), cabin: lamp('#ffba69', 2.6)
  };
}

function roof(car, m) {
  const profile = new THREE.Shape();
  profile.moveTo(-1.47, 3.65);
  profile.quadraticCurveTo(-1.48, 3.91, -1.20, 4.025);
  profile.bezierCurveTo(-.56, 4.29, .56, 4.29, 1.20, 4.025);
  profile.quadraticCurveTo(1.48, 3.91, 1.47, 3.65);
  profile.lineTo(-1.47, 3.65);
  const geometry = new THREE.ExtrudeGeometry(profile, {
    depth: LENGTH - .18, bevelEnabled: true, bevelThickness: .085, bevelSize: .043, bevelSegments: 3, curveSegments: 8
  });
  add(car, geometry, m.roof, -LENGTH / 2 + .09, 0, 0).rotation.y = Math.PI / 2;
  for (const side of [-1, 1]) {
    box(car, m.grey, 0, 3.726, side * 1.512, LENGTH - .18, .085, .067);
    box(car, m.chrome, 0, 3.678, side * 1.523, LENGTH - .24, .024, .039);
    box(car, m.grey, 0, 4.02, side * 1.20, LENGTH - .48, .029, .026);
  }
  for (const x of [-5.85, -.12, 5.62]) {
    box(car, m.grey, x, 4.192, 0, 1.40, .16, .92);
    box(car, m.roof, x, 4.278, 0, 1.23, .052, .82);
    for (let i = -5; i <= 5; i++) box(car, m.grey, x + i * .095, 4.308, 0, .032, .011, .64);
  }
  for (const x of [-8.58, 8.58]) {
    round(car, m.grey, x, 4.20, 0, .16, .20, 'y');
    round(car, m.chrome, x, 4.31, 0, .175, .033, 'y');
    round(car, m.under, x, 4.336, 0, .126, .029, 'y');
  }
}

function bogies(car, m) {
  box(car, m.under, 0, .968, 0, LENGTH - .03, .25, 2.84);
  box(car, m.grey, 0, 1.074, 0, LENGTH, .07, 2.87);
  for (const x of [-6.12, 6.12]) {
    box(car, m.under, x, .68, 0, 2.41, .36, 2.10);
    for (const axle of [x - .93, x + .93]) {
      round(car, m.under, axle, .62, 0, .107, 2.08, 'z');
      for (const side of [-1, 1]) {
        round(car, m.wheel, axle, .62, side * .76, .48, .218, 'z');
        round(car, m.rim, axle, .62, side * .88, .454, .042, 'z');
        round(car, m.wheel, axle, .62, side * .913, .348, .039, 'z');
        round(car, m.under, axle, .62, side * 1.017, .172, .147, 'z');
        round(car, m.rim, axle, .62, side * 1.103, .090, .041, 'z');
        box(car, m.under, axle, .735, side * 1.047, .36, .35, .14);
      }
    }
    for (const side of [-1, 1]) {
      box(car, m.wheel, x, .71, side * 1.067, 2.49, .151, .15);
      for (const dx of [-.36, .36]) {
        round(car, m.rim, x + dx, .83, side * 1.08, .115, .20, 'y');
        for (const y of [.775, .84, .91]) round(car, m.under, x + dx, y, side * 1.08, .142, .025, 'y');
      }
    }
  }
  for (const [x, width] of [[-3.3, 1.55], [-.74, 2.15], [2.11, 1.82], [3.77, .79]]) {
    box(car, m.under, x, .675, 0, width, .43, 1.97);
    for (const side of [-1, 1]) {
      box(car, m.wheel, x, .67, side * 1.004, width * .94, .29, .037);
      for (let notch = -.36; notch < .4; notch += .13) {
        box(car, m.under, x + notch * width, .67, side * 1.028, .031, .21, .021);
      }
    }
  }
  for (const end of [-1, 1]) {
    box(car, m.under, end * 9.51, .728, 0, .22, .24, 1.53);
    box(car, m.under, end * 9.79, .69, 0, .61, .20, .32);
    box(car, m.wheel, end * 10.03, .69, 0, .19, .23, .43);
  }
}

const WINDOWS = [-6.36, -4.25, -2.14, 0, 2.14, 4.25, 6.36].map(x => ({x, width: 1.79}));
const DOORS = [-8.2, 8.2].map(x => ({x, width: 1.23, door: true}));
const OPENINGS = [...WINDOWS, ...DOORS].sort((a, b) => a.x - b.x);

function pane(car, m, x, width, side, bottom, top, mullion) {
  const y = (bottom + top) / 2;
  const height = top - bottom;
  for (const edge of [-1, 1]) {
    box(car, m.rubber, x + edge * width / 2, y, side * 1.503, .106, height, .054);
    box(car, m.chrome, x + edge * width / 2, y, side * 1.534, .023, height, .026);
    box(car, m.rubber, x, y + edge * height / 2, side * 1.503, width + .071, .105, .054);
    box(car, m.chrome, x, y + edge * height / 2, side * 1.534, width + .063, .025, .025);
  }
  box(car, m.walnut, x, bottom - .023, side * 1.398, width + .11, .056, .092);
  const glass = add(car, PLANE, m.glass, x, y, side * 1.503);
  glass.rotation.y = side > 0 ? 0 : Math.PI;
  glass.scale.set(width, height, 1);
  glass.renderOrder = 2;
  if (mullion) {
    box(car, m.chrome, x, top - .28, side * 1.514, width, .035, .047);
    box(car, m.enamel, x, top - .30, side * 1.478, width, .016, .025);
    box(car, m.brass, x, top - .267, side * 1.468, width, .008, .018);
    box(car, m.brass, x, top - .314, side * 1.467, .116, .032, .022);
    box(car, m.brass, x, bottom+.036, side*1.454, width, .018, .027);
    box(car, m.insideCream, x, bottom+.041, side*1.437, width, .005, .016);
    box(car, m.teak, x, bottom+.008, side*1.447, width, .031, .051);
    for(const hand of [-1,1]) {
      box(car, m.brass, x+hand*(width*.5-.04), y, side*1.451, .017, height, .019);
      box(car, m.insideCream, x+hand*(width*.5-.05), y, side*1.447, .004, height, .019);
      for(const cy of [top-.27,bottom+.065]){
        round(car,m.brass,x+hand*(width*.5-.069),cy,side*1.425,.017,.027,'z');
      }
    }
  }
}

function sides(car, m, graphics, number) {
  for (const side of [-1, 1]) {
    const z = side * 1.437;
    const inner = side * 1.367;
    box(car, m.navy, 0, 1.56, z, 19.01, .968, .13);
    box(car, m.ivory, 0, 2.134, z, 19.01, .18, .13);
    box(car, m.ivory, 0, 3.609, z, 19.01, .239, .13);
    box(car, m.timber, 0, 1.599, inner, 19.01, .77, .035);
    box(car, m.cream, 0, 3.609, inner, 19.01, .239, .035);
    box(car, m.rubber, 0, 1.143, side * 1.499, 19.02, .120, .037);
    box(car, m.gold, 0, 1.272, side * 1.506, 19.02, .036, .037);
    let prev = -9.505;
    for (const {x, width, door} of OPENINGS) {
      const left = x - width / 2;
      const right = x + width / 2;
      box(car, m.ivory, (prev + left) / 2, 2.771, z, left - prev, 1.439, .13);
      box(car, m.cream, (prev + left) / 2, 2.771, inner, left - prev, 1.439, .035);
      if (door) {
        box(car, m.navy, x, 2.0, z, width, .20, .131);
        box(car, m.ivory, x, 3.423, z, width, .14, .131);
        box(car, m.rubber, x, 2.235, side * 1.5, .038, 2.157, .052);
        box(car, m.chrome, x, 1.199, side * 1.511, width + .058, .057, .09);
        box(car, m.grey, x, 3.499, side * 1.509, width + .139, .029, .014);
        for (const hand of [-1, 1]) {
          const outer = x+hand*(width*.5+.061);
          box(car,m.grey,outer,2.339,side*1.508,.021,2.297,.012);
          box(car,m.chrome,outer-hand*.016,2.339,side*1.509,.014,2.297,.016);
          box(car,m.chrome,outer+hand*.119,1.776,side*1.535,.02,.467,.023);
          for(const y of [1.543,2.009]) box(car,m.chrome,outer+hand*.119,y,side*1.522,.023,.018,.046);
          box(car, m.chrome, x + hand * .101, 1.927, side * 1.547, .037, .235, .078);
          pane(car, m, x + hand * width / 4, width / 2 - .045, side, 2.103, 3.348, false);
        }
      } else {
        box(car, m.timber, x, 2.107, inner, width, .235, .035);
        pane(car, m, x, width, side, 2.223, 3.484, true);
      }
      prev = right;
    }
    box(car, m.ivory, (prev + 9.505) / 2, 2.771, z, 9.505 - prev, 1.439, .13);
    box(car, m.cream, (prev + 9.505) / 2, 2.771, inner, 9.505 - prev, 1.439, .035);
    box(car, m.gold, 0, 2.041, side * 1.505, 19.01, .029, .025);
    for (const x of [-6.91, -3.23, 3.23, 6.91]) {
      box(car, m.navy, x, 1.728, side * 1.501, .026, .71, .034);
    }
    const yaw = side === 1 ? 0 : Math.PI;
    sign(car, graphics.livery, 0, 1.713, side * 1.512, 4.65, .83, yaw);
    for (const x of [-5.76, 5.76]) sign(car, number, x, 1.704, side * 1.513, .69, .273, yaw);
  }
}

// Form a radius at the cab corners so that the enamel catches the light.
// The centre wicket and the twin windscreens have separate rounded seals.
function drivingEnd(car,m,graphics,number,facing) {
  const yaw = facing*Math.PI/2;
  const shell = (mat,y0,y1,lip=0) => {
    const s = new THREE.Shape();
    const z = 1.502 + lip, x = 9.70+lip;
    s.moveTo(9.442,-z);
    s.lineTo(9.5,-z);
    s.quadraticCurveTo(x,-z,x,-1.289);
    s.lineTo(x,1.289);
    s.quadraticCurveTo(x,z,9.5,z);
    s.lineTo(9.442,z);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s,{depth:y1-y0,bevelEnabled:false,curveSegments:10});
    g.rotateX(-Math.PI/2);
    if(facing<0) g.rotateY(Math.PI);
    add(car,g,mat,0,y0,0);
  };
  shell(m.under,1.005,1.144,.015);
  shell(m.navy,1.144,2.046);
  shell(m.ivory,2.046,3.692);
  shell(m.gold,2.031,2.06,.006);
  shell(m.gold,1.256,1.292,.006);
  shell(m.chrome,3.671,3.711,.008);
  const panel = (material,x,y,z,w,h,r,d=.013) => {
    const a=w*.5,b=h*.5;
    const shape=new THREE.Shape();
    shape.moveTo(-a+r,-b);
    shape.lineTo(a-r,-b); shape.quadraticCurveTo(a,-b,a,-b+r);
    shape.lineTo(a,b-r); shape.quadraticCurveTo(a,b,a-r,b);
    shape.lineTo(-a+r,b); shape.quadraticCurveTo(-a,b,-a,b-r);
    shape.lineTo(-a,-b+r); shape.quadraticCurveTo(-a,-b,-a+r,-b);
    const g=new THREE.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false,curveSegments:5});
    add(car,g,material,facing*x,y,z).rotation.y=yaw;
  };
  panel(m.rubber,9.701,2.317,0,.769,2.414,.067);
  panel(m.chrome,9.718,2.317,0,.735,2.381,.059);
  panel(m.ivory,9.735,2.778,0,.67,1.443,.047);
  panel(m.navy,9.735,1.614,0,.67,.91,.039);
  box(car,m.gold,facing*9.753,2.046,0,.026,.029,.68);
  for(const s of [-1,0,1]) {
    const z=s*.861, w=s ? .881 : .609;
    const y=s ? 2.816 : 2.762;
    const h=s ? 1.126 : 1.168;
    panel(m.chrome,9.753,y,z,w,h,.115);
    panel(m.rubber,9.77,y,z,w-.043,h-.036,.105);
    // A blue-black recess behind the glass keeps the cab shaded at noon.
    panel(m.under,9.786,y,z,w-.105,h-.096,.085);
    panel(m.windshield,9.804,y,z,w-.123,h-.109,.077,.004);
    if(s===0) continue;
    const x=facing*9.831;
    beam(car,m.wheel,vec(x,y-.471,z-.177),vec(x,y-.176,z+.061),.019);
    beam(car,m.wheel,vec(x,y-.396,z+.096),vec(x,y+.144,z+.016),.022);
    round(car,m.chrome,x,y-.466,z-.18,.043,.026,'x');
    const lampZ=s*1.023;
    round(car,m.under,facing*9.717,1.675,lampZ,.171,.082,'x');
    round(car,m.chrome,facing*9.768,1.675,lampZ,.141,.044,'x');
    round(car,m.gold,facing*9.793,1.675,lampZ,.124,.023,'x');
    round(car,m.headlight,facing*9.81,1.675,lampZ,.099,.024,'x');
    round(car,m.under,facing*9.732,1.373,lampZ,.067,.033,'x');
    round(car,m.tail,facing*9.751,1.373,lampZ,.047,.022,'x');
    const loop=new THREE.CatmullRomCurve3([
      vec(facing*9.7,1.883,s*.51),vec(facing*9.797,1.858,s*.51),
      vec(facing*9.797,1.532,s*.51),vec(facing*9.7,1.509,s*.51)
    ]);
    add(car,new THREE.TubeGeometry(loop,12,.017,6),m.chrome,0,0,0);
    for(const y of [1.508,1.883]) round(car,m.chrome,facing*9.716,y,s*.51,.038,.032,'x');
    // Brake hoses and a pair of ribbed footboards beneath the buffer beam.
    const hose = new THREE.CatmullRomCurve3([
      vec(facing*9.597,.978,s*.53),vec(facing*9.808,.89,s*.507),
      vec(facing*9.831,.453,s*.46),vec(facing*9.725,.372,s*.69),
      vec(facing*9.64,.756,s*.798)
    ]);
    add(car,new THREE.TubeGeometry(hose,19,.038,6),m.wheel,0,0,0);
    round(car,m.rim,facing*9.786,.911,s*.511,.059,.063,'x');
    box(car,m.under,facing*9.58,.884,s*1.019,.22,.272,.565);
    box(car,m.rim,facing*9.647,.754,s*1.022,.111,.034,.546);
    for(let j=0;j<5;j++) box(car,m.wheel,facing*9.697,.795+j*.044,s*1.015,.022,.017,.474);
    for(let j=0;j<4;j++) round(car,m.rim,facing*9.745,1.081,s*(.414+j*.269),.023,.049,'x');
    box(car,m.grey,facing*9.492,3.792,s*.942,.181,.106,.424);
    round(car,m.grey,facing*9.508,3.792,s*.77,.076,.234,'x');
  }
  box(car,m.wheel,facing*9.752,1.139,0,.293,.074,.726);
  box(car,m.chrome,facing*9.857,1.166,0,.084,.02,.681);
  box(car,m.rim,facing*10.124,.705,0,.116,.165,.161);
  box(car,m.under,facing*10.171,.728,0,.061,.077,.093);
  panel(m.rubber,9.756,3.597,0,.962,.307,.067);
  sign(car,graphics.destination,facing*9.78,3.597,0,.894,.255,yaw);
  sign(car,number,facing*9.762,1.67,0,.408,.16,yaw);
}
function front(car, m, graphics, number, facing, outer) {
  if(outer) return drivingEnd(car,m,graphics,number,facing);
  const x = facing * 9.526;
  const outside = facing * 9.631;
  box(car, m.navy, x, 1.634, 0, .172, 1.108, 2.84);
  box(car, m.ivory, x, 3.548, 0, .172, .344, 2.84);
  box(car, m.ivory, x, 2.213, 0, .172, .164, 2.84);
  box(car, m.gold, outside, 2.147, 0, .037, .045, 2.842);
  box(car, m.gold, outside, 1.272, 0, .037, .038, 2.842);
  box(car, m.under, outside, 1.117, 0, .083, .131, 2.84);
  for (const side of [-1, 1]) {
    const nose = box(car, m.ivory, facing * 9.485, 2.817, side * 1.362, .259, 1.135, .239);
    nose.rotation.y = facing * side * .33;
    const lower = box(car, m.navy, facing * 9.485, 1.619, side * 1.363, .259, 1.074, .236);
    lower.rotation.y = facing * side * .33;
  }
  box(car, m.rubber, outside, 2.51, 0, .24, 2.65, 1.68);
  box(car, m.under, facing * 9.785, 2.47, 0, .09, 2.45, 1.46);
  for (const z of [-.83, .83]) {
    for (let i = 0; i < 3; i++) box(car, m.grey, outside + facing * i * .055, 2.52, z, .030, 2.55, .043);
  }
  for (const z of [-1.1, 1.1]) box(car, m.cream, x, 2.773, z, .19, 1.065, .56);
}

function luggage(car, m) {
  const x = -3.8;
  const y = 3.49;
  const z = .983;
  for (const rail of [.868, .941]) {
    round(car, m.gold, x, 3.405, rail, .016, .94, 'x');
    for (const offset of [-.435, .435]) {
      beam(car, m.walnut, vec(x + offset, 3.406, rail), vec(x + offset, 3.405, 1.13), .025);
    }
  }
  const bag = add(car, BAG, m.bag, x, y, z);
  bag.scale.y = .68;
  bag.rotation.y = -.09;
  for (const offset of [-.17, .14]) {
    box(car, m.leather, x + offset, y - .006, z - .127, .034, .145, .012).rotation.z = -.08;
    box(car, m.leather, x + offset, y + .082, z - .008, .032, .013, .177);
  }
  box(car, m.gold, x + .14, y + .028, z - .136, .037, .032, .012);
  const handle = new THREE.CatmullRomCurve3([
    vec(x - .13, y + .079, z), vec(x - .095, y + .112, z - .043),
    vec(x + .059, y + .112, z - .04), vec(x + .11, y + .079, z)
  ]);
  add(car, new THREE.TubeGeometry(handle, 12, .012, 6), m.leather, 0, 0, 0);
}

// The curtains are pleated cloth surfaces, with fixed rods, a free hem and
// longitudinal waves. The curtain facing the lens is denser than distant bays.
function curtains(car, index) {
  const cloth = new THREE.ShaderMaterial({
    uniforms: {clock: wind, twilight, breeze},
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float clock, breeze;
      varying vec2 vFabric;
      varying vec3 vCar;
      varying float vPleat;
      void main(){
        float x = position.x;
        float side = position.z;
        float hand = position.y;
        float u = uv.x;
        float t = uv.y;
        float phase = clock*1.49+x*.77+side*1.61;
        float breath = .58*sin(phase)+.25*sin(phase*1.7+2.)+.17*sin(phase*.69+1.);
        float wind = .52+.22*breath+.054*sin(phase*2.75-t*3.3+u*1.4);
        wind *= hand < .0 ? .66 : .91;
        wind *= side < .0 ? 1. : .49;
        wind *= .56+.69*breeze/(.54+.75*breeze);
        float lift = t*t*(1.45-.45*t);
        float bias = sin(u*3.14)*.44+u*.56;
        float angle = 34.55*u+1.59*lift*sin(phase*1.3-t*5.2+u*3.3);
        float pleat = sin(angle)*.75+.25*sin(2.*angle-.43);
        float spread = hand < .0 ? .134+(.061+wind*.212)*lift : .291+(.222 + wind*.234)*t;
        float jitter = sin(phase-t*3.77+u*1.45);
        float wave = .15*wind*lift*jitter;
        vec3 p;
        p.x = x+hand*(.907-u*spread) - .005*wind*lift + wave*.54;
        p.z = side*(1.258 - .036*pleat - t*.017 - wind*(.267+.265*bias)*lift - wave);
        p.y = 3.412 - (hand > .0 ? .902 : 1.093)*t + lift*(.011*sin(17.*u+phase)+.009*pleat+wind*wind*(.20+.44*bias)+.04*jitter);
        vCar = p;
        vFabric = uv;
        vPleat = pleat;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.);
      }`,
    fragmentShader: /* glsl */ `
      uniform float twilight;
      varying vec2 vFabric;
      varying vec3 vCar;
      varying float vPleat;
      void main(){
        vec3 n = normalize(cross(dFdx(vCar), dFdy(vCar)));
        vec2 q = vFabric;
        float z = abs(dot(n,normalize(vec3(-.37,.69,-1.))));
        float trans = .45+.65*z+.29*vPleat;
        float shade = smoothstep(.0,.23,q.y)*smoothstep(-.16,.44,q.x);
        trans *= .67+.24*smoothstep(.26,.63,q.y);
        float stripe = smoothstep(.927,.94,q.y) + smoothstep(.935,.94,abs(q.x-.5)*2.);
        float stitch = (1.-smoothstep(.0,.003,abs(q.y-.912)))+(1.-smoothstep(.0,.004,abs(q.y-.959)));
        float lace = .25;
        if (q.y>.91 || abs(q.x-.5)>.464){
          lace += .22*cos(q.x*170.+q.y*38.)+.24*cos(q.x*170.-q.y*38.);
          vec2 eyelet = vec2(fract(q.x*10.)-.5,(q.y-.974)*19.);
          lace += .82*(1.-smoothstep(.19,.28,length(eyelet)));
        }
        float grain = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5;
        vec3 color = mix(vec3(.22,.27,.38),vec3(1.43,1.25,1.1),shade);
        color *= trans * (1. + grain*.059 - stripe*(.062+lace*.19)-.18*stitch);
        color *= mix(vec3(1.),mix(vec3(.65,.56,.67),vec3(1.13,.687,.391),shade),twilight);
        gl_FragColor = vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  const geometry = new THREE.BufferGeometry();
  const coords = [], uv = [], triangles = [];
  for (const {x} of WINDOWS) {
    for (const side of [-1,1]) for (const hand of [-1,1]) {
      const detailed = side === -1 && (index ? x < 1 : Math.abs(x+2.14)<.5);
      const w = detailed ? 54 : 24, h = detailed ? 22 : 8;
      const start = coords.length/3;
      for (let j=0; j<=h; j++) for (let i=0; i<=w; i++) {
        coords.push(x,hand,side);
        uv.push(i/w,j/h);
        if (i<w && j<h) {
          const p = start+j*(w+1)+i;
          triangles.push(p,p+1,p+w+1,p+w+1,p+1,p+w+2);
        }
      }
    }
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(coords,3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geometry.setIndex(triangles);
  geometry.boundingSphere = new THREE.Sphere(vec(0,2.8,0),8);
  add(car, geometry, cloth, 0,0,0).name = "Linen in the sea breeze";
}

function bench(car, m, x, side) {
  const center = .881 * side;
  box(car,m.enamel,x,1.478,center,.474,.392,.732);
  box(car,m.walnut,x,1.62,center,.585,.106,.93);
  for (const dz of [-.228,.228]) {
    const z = center+dz;
    const seat = add(car,CUSHION,m.teal,x,1.704,z);
    seat.rotation.y = -Math.PI/2;
    seat.scale.x = .775;
    const back = add(car,BACKREST,m.teal,x+.231,2.096,z);
    back.rotation.set(0,-Math.PI/2,-.10,'ZXY');
    const cloth = add(car,CLOTH,m.insideCream,x+.269,2.452,z);
    cloth.rotation.set(0,-Math.PI/2,-.10,'ZXY');
    for (const dir of [-1,1]) {
      const atZ = z + dir*.183;
      box(car,m.tealSeam,x+.181,2.066,atZ,.013,.581,.007).rotation.z = -.1;
      box(car,m.brass,x+.188,2.414,z + dir*.126,.012,.009,.008);
    }
  }
  for (const z of [center+side*.428,center-side*.445]) {
    box(car,m.brass,x,1.762,z,.038,.31,.037);
    box(car,m.walnut,x+.049,1.906,z,.424,.04,.042);
    add(car,ARMREST,m.armWood,x+.044,1.94,z).rotation.y = Math.PI/2;
    box(car,m.walnut,x+.252,2.02,z,.058,.578,.042).rotation.z=-.09;
  }
}

function readingTable(car,m,graphics) {
  const x = -2.12, h = 2.149, z = -1.127;
  box(car,m.walnut,x,h-.041,z,1.05,.074,.451);
  box(car,m.timber,x,h,z,1.08,.031,.452);
  box(car,m.brass,x,h-.022,z+.228,1.05,.009,.011);
  for (const dx of [-.447,.447]) {
    beam(car,m.brass,vec(x+dx,1.843,-1.337),vec(x+dx,2.081,-.975),.022);
  }
  for (const [cx,cz,cy,size,angle,col] of [[-1.816,-1.079,2.168,1,.14,m.enamel],[-1.823,-1.10,2.217,.86,-.105,m.teak]]) {
    for (const dh of [.003,.046]) box(car,col,cx,cy+dh,cz,.283*size,.006,.189*size).rotation.y = angle;
    box(car,m.insideCream,cx,cy+.025,cz,.275*size,.039,.185*size).rotation.y = angle;
    for(const h of [.013,.022,.027,.036]) box(car,m.brass,cx,cy+h,cz,.276*size,.00058,.186*size).rotation.y=angle;
    box(car,col,cx+Math.sin(angle)*.092*size,cy+.025,cz+Math.cos(angle)*.092*size,.282*size,.044,.009).rotation.y = angle;
    for(const offset of [-.12,-.114,.114,.12]){
      box(car,m.brass,cx+(Math.cos(angle)*offset+Math.sin(angle)*.092)*size,cy+.025,cz+(Math.cos(angle)*.092-Math.sin(angle)*offset)*size,.002,.045,.011).rotation.y=angle;
    }
  }
  const cover = sign(car,graphics.poster,-1.82,2.267,-1.1,.095,.128,0);
  cover.rotation.set(-Math.PI/2,0,1.676);
  const ticket = sign(car,graphics.ticket,-2.389,2.167,-1.105,.174,.079,0);
  ticket.rotation.set(-Math.PI/2,0,-.237);
  ticket.geometry = new THREE.PlaneGeometry(1,1,8,2);
  ticket.material.onBeforeCompile = shader=>{
    shader.uniforms.slip = slip;
    shader.uniforms.twilight = twilight;
    shader.vertexShader = 'uniform float slip;\n' + shader.vertexShader.replace('#include <begin_vertex>',[
      '#include <begin_vertex>',
      'float bend=max(0.,2.75*(uv.x-.66)+.24*(.5-uv.y));',
      'transformed.z=bend*bend*(.008+.005*slip);',
      'transformed.x-=.016*bend*bend;'
    ].join('\n'));
    shader.fragmentShader = 'uniform float twilight;\n' + shader.fragmentShader.replace('#include <opaque_fragment>',[
      'outgoingLight*=mix(vec3(1.17,1.07,.94),vec3(.80,.43,.32),twilight);',
      '#include <opaque_fragment>'
    ].join('\n'));
  };
  // Tiny enamel vase with sea asters, all part of the 3D scene.
  const ax=-2.141,az=-1.185;
  const vase = new THREE.LatheGeometry([[0,0],[.042,.001],[.047,.006],[.049,.068],[.026,.106],[.019,.121],[.018,.16],[.021,.166],[.021,.172],[.014,.172],[.012,.14]]
    .map(([r,y])=>new THREE.Vector2(r,y)),24);
  const glaze = new THREE.MeshStandardMaterial({color:'#63c7c4',roughness:.15,metalness:.15});
  glaze.userData.vase = true;
  glaze.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      float rim=pow(clamp(1.-dot(normal,normalize(vViewPosition)),0.,1.),1.55);
      vec3 bounce=reflect(-normalize(vViewPosition),normal);
      float line=pow(max(.0,1.-abs(bounce.x+.72)),25.);
      outgoingLight*=vec3(.64,.82,.97)*(.61+.47*normal.y);
      outgoingLight+=vec3(.09,.57,.69)*rim+vec3(1.32,1.42,1.53)*line;
      #include <opaque_fragment>
    `);
  };
  add(car,vase,glaze,ax,2.166,az);
  round(car,m.brass,ax,2.326,az,.021,.006,'y');
  for(const h of [.017,.022,.063]) round(car,m.brass,ax,2.166+h,az,.049,.0019,'y');
  const petal = new THREE.SphereGeometry(1,6,3);
  // Bend stems and heads together. All points beyond the neck of the
  // vase move in the existing shader. No extra animated scene nodes.
  const green = windowBounce(new THREE.MeshStandardMaterial({color:'#768037'}));
  for (const material of [green, m.insideCream, m.cabin]) {
    const previous = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    material.customProgramCacheKey = () => 'aster-' + key;
    material.onBeforeCompile = shader=>{
      previous.call(material,shader);
      shader.uniforms.slip = slip;
      shader.vertexShader = 'uniform float slip;\n' + shader.vertexShader.replace('#include <begin_vertex>',[
        '#include <begin_vertex>',
        'if(abs(position.x+2.141)<.158 && abs(position.z+1.185)<.119 && position.y<2.6){',
        '  float sag=max(.0,position.y-2.33);',
        '  transformed.xz+=vec2(.37,.27)*sag*sag*slip;',
        '}'
      ].join('\n'));
    };
  }
  for (let i=0; i<13; i++) {
    const angle=2.4*i;
    const r=.017+i*.008;
    const end=vec(ax+Math.cos(angle)*r,2.489-.05*i/13+.039*Math.sin(3.2*i),az+Math.sin(angle)*r*.65);
    const from=vec(ax+.007*Math.cos(angle),2.312,az+.007*Math.sin(angle));
    const mid=from.clone().lerp(end,.5);
    mid.y+=.018;
    beam(car,green,from,mid,.002);
    beam(car,green,mid,end,.0015);
    const leaf=add(car,petal,green,mid.x,mid.y,mid.z);
    leaf.scale.set(.003,.022,.006);
    leaf.rotation.set(.43*Math.sin(i),angle,.76);
    const bloom = new THREE.Group();
    const normal=vec(.84*Math.cos(angle),.66,.5+.91*Math.sin(angle)).normalize();
    bloom.quaternion.setFromUnitVectors(vec(0,0,1),normal);
    for (let j=0; j<8; j++) {
      const a = j * Math.PI/4;
      const p = vec(.009*Math.cos(a),.009*Math.sin(a),0).applyQuaternion(bloom.quaternion).add(end);
      const flower = add(car,petal,m.insideCream,p.x,p.y,p.z);
      flower.scale.set(.009,.0038,.0016);
      flower.quaternion.copy(bloom.quaternion);
      flower.rotateZ(a);
    }
    const heart = add(car,petal,m.cabin,end.x,end.y,end.z);
    heart.scale.setScalar(.004);
  }
}

function cabin(car, m, graphics, index) {
  box(car,m.floor,0,1.188,0,18.95,.161,2.85);
  for (const z of [-.405,.405]) box(car,m.brass,0,1.272,z,18,.006,.019);
  box(car,m.ceiling,0,3.61,0,18.92,.06,2.88);
  box(car,m.walnut,0,3.579,0,18.48,.021,.486);
  box(car,m.teak,0,3.566,0,18.48,.013,.436);
  const globe = new THREE.SphereGeometry(1,16,8);
  for (const {x} of WINDOWS) {
    box(car,m.insideCream,x+1.059,3.556,0,.052,.048,2.86);
    round(car,m.enamel,x,3.53,0,.085,.046,'y');
    round(car,m.brass,x,3.481,0,.032,.069,'y');
    round(car,m.brass,x,3.454,0,.158,.023,'y');
    round(car,m.enamel,x,3.434,0,.139,.019,'y');
    add(car,globe,m.cabin,x,3.434,0).scale.set(.124,.1,.124);
    round(car,m.brass,x,3.34,0,.041,.016,'y');
  }
  for (const side of [-1,1]) {
    box(car,m.timber,0,2.107,side*1.356,14.46,.175,.037);
    box(car,m.walnut,0,3.504,side*1.288,14.79,.112,.167);
    box(car,m.teak,0,3.471,side*1.203,14.79,.074,.036);
    round(car,m.brass,0,3.415,side*1.258,.013,14.8,'x');
    round(car,m.brass,0,3.38,side*.786,.022,14.58,'x');
    for (let k=0;k<6;k++) round(car,m.brass,0,3.416,side*(.815+k*.068),.0074,14.58,'x');
    for (const {x,width} of WINDOWS) {
      bench(car,m,x+.757,side);
      box(car,m.timber,x,2.193,side*1.316,width+.14,.047,.158);
      box(car,m.brass,x,2.21,side*1.235,width+.14,.014,.014);
      box(car,m.walnut,x,2.155,side*1.324,width+.16,.029,.108);
      for (const hand of [-1,1]) {
        const ax = x+hand*width*.5;
        box(car,m.teak,ax,2.841,side*1.347,.085,1.295,.121);
        box(car,m.brass,ax-hand*.046,2.846,side*1.372,.014,1.243,.038);
        box(car,m.enamel,ax-hand*.059,2.846,side*1.402,.017,1.237,.043);
        box(car,m.walnut,ax+hand*.066,2.836,side*1.327,.035,1.253,.079);
        for (let k=0;k<3;k++) {
          round(car,m.brass,ax,2.359+k*.468,side*1.285,.009,.009,'z');
        }
      }
      for (let k=0;k<9;k++) box(car,m.brass,x+(.5-k/8)*1.978,3.415,side*1.014,.006,.014,.434);
      const hook=x+1.04;
      beam(car,m.brass,vec(hook,3.368,side*.781),vec(hook,3.535,side*.83),.029);
      beam(car,m.brass,vec(hook,3.369,side*.781),vec(hook,3.441,side*1.224),.022);
      if(index===1 || side===1 || Math.abs(x+2.14)>1.) {
        const z = side*.765;
        box(car,m.leather,hook,3.261,z,.031,.233,.018);
        const pts=[vec(hook-.061,3.033,z),vec(hook+.061,3.033,z),vec(hook,3.15,z)];
        for(let i=0;i<3;i++) beam(car,m.cream,pts[i],pts[(i+1)%3],.018);
      }
    }
  }
  for (const x of [-7.474,7.474]) {
    for (const z of [-.699,.699]) {
      round(car,m.brass,x,2.419,z,.021,2.32,'y');
      round(car,m.chrome,x,1.297,z,.061,.04,'y');
      round(car,m.brass,x,3.535,z,.061,.05,'y');
    }
  }
  // Partition between the saloon and the driver's vestibule.
  for(const side of [-1,1]){
    const x=side*8.975;
    box(car,m.walnut,x,2.428,0,.084,2.339,2.74);
    box(car,m.teak,x-side*.049,2.403,0,.034,2.235,.91);
    for(const z of [-.958,0,.958]){
      box(car,m.brass,x-side*.065,2.719,z,.029,1.015,.628);
      box(car,m.enamel,x-side*.085,2.719,z,.026,.961,.574);
      box(car,m.timber,x-side*.074,1.777,z,.017,.677,.627);
    }
    sign(car,graphics.poster,x-side*.104,2.715,-.958,.48,.64,-side*Math.PI/2);
    sign(car,graphics.destination,x-side*.1,3.344,0,.586,.165,-side*Math.PI/2);
    box(car,m.brass,x-side*.113,2.115,.36,.055,.027,.15);
  }
  if(index===0) readingTable(car,m,graphics);
  else luggage(car,m);
}

function mergeOpaque(car) {
  const materials = new Map();
  for (const mesh of car.children) {
    if (!mesh.isMesh || (mesh.material.transparent && !mesh.material.isShaderMaterial)) continue;
    if (!materials.has(mesh.material)) materials.set(mesh.material, []);
    materials.get(mesh.material).push(mesh);
  }
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3();
  for (const [material, meshes] of materials) {
    const coordinates = [];
    const normals = [];
    const uvCoordinates = [];
    const indices = [];
    for (const mesh of meshes) {
      mesh.updateMatrix();
      normalMatrix.getNormalMatrix(mesh.matrix);
      const {position, normal, uv} = mesh.geometry.attributes;
      const {index} = mesh.geometry;
      const offset = coordinates.length/3;
      const count = index ? index.count : position.count;
      for (let i = 0; i < count; i++) indices.push(offset+(index ? index.getX(i) : i));
      for (let vertex = 0; vertex < position.count; vertex++) {
        point.fromBufferAttribute(position, vertex).applyMatrix4(mesh.matrix);
        direction.fromBufferAttribute(normal, vertex).applyNormalMatrix(normalMatrix);
        coordinates.push(point.x, point.y, point.z);
        normals.push(direction.x, direction.y, direction.z);
        uvCoordinates.push(uv.getX(vertex), uv.getY(vertex));
      }
    }
    car.remove(...meshes);
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(coordinates, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvCoordinates, 2));
    const mesh = add(car, geometry, material, 0, 0, 0);
    mesh.castShadow = !material.transparent && !material.userData.interior;
    mesh.receiveShadow = mesh.castShadow;
    if (material.transparent) mesh.renderOrder = 2;
  }
}

function connector(group, m, cars) {
  const accordion = new THREE.Group();
  accordion.name = 'Articulated gangway';
  group.add(accordion);
  box(accordion, m.rubber, 0, 0, 0, 1, 2.577, 1.83);
  box(accordion, m.under, 0, -1.83, 0, 1, .185, .387);
  for (let i = -4; i <= 4; i++) {
    const x = i * .103;
    for (const side of [-1, 1]) {
      box(accordion, m.grey, x, 0, side * .917, .027, 2.53, .036);
    }
    box(accordion, m.grey, x, 1.29, 0, .027, .034, 1.842);
  }
  // The folds are rigid relative to the expanding gangway, so keep just
  // one draw per finish rather than separate front, side and top strips.
  mergeOpaque(accordion);
  for (const part of accordion.children) part.castShadow = part.receiveShadow = false;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const axis = vec(1, 0, 0);
  return () => {
    a.set(9.50, 2.49, 0).applyQuaternion(cars[0].quaternion).add(cars[0].position);
    b.set(-9.50, 2.49, 0).applyQuaternion(cars[1].quaternion).add(cars[1].position);
    accordion.position.copy(a).lerp(b, .5);
    direction.copy(b).sub(a);
    accordion.scale.x = direction.length() + .045;
    accordion.quaternion.setFromUnitVectors(axis, direction.normalize());
  };
}

export function createTrain(lighting) {
  skyLight=lighting;
  const group = new THREE.Group();
  group.name = 'Coastal Railway';
  const graphics = artwork();
  const m = palette(graphics);
  const interiors = [];
  const cars = [0, 1].map(index => {
    const car = new THREE.Group();
    car.name = 'Coastal Railway ' + (101 + index);
    car.position.x = index ? OFFSET : -OFFSET;
    group.add(car);

    const number = graphics.number(index);
    roof(car, m);
    bogies(car, m);
    sides(car, m, graphics, number);
    front(car, m, graphics, number, -1, index === 0);
    front(car, m, graphics, number, 1, index === 1);
    cabin(car, m, graphics, index);
    mergeOpaque(car);
    curtains(car,index);
    const inside = [];
    for(const mesh of car.children) {
      const mat = mesh.material;
      const trim = mat.userData.interior || mat === m.leather || mat === m.cabin ||
          mesh.name === 'Linen in the sea breeze' || mat.map === graphics.poster ||
          mat.map === graphics.ticket || mat.userData.vase ||
          (mat.map === graphics.destination && Math.abs(mesh.position.x)<9.45);
      if(!trim) continue;
      mesh.userData.interiorOnly = true;
      mesh.castShadow = false;
      inside.push(mesh);
    }
    interiors.push({car, inside, shown: true});
    return car;
  });

  const interiorViews = [
    {carIndex: 0, position: vec(-2.673, 2.665, -.356), target: vec(-.402, 1.985, -5.20)},
    {carIndex: 0, position: vec(.87, 2.17, .83), target: vec(-.42, 2.51, -1.48)},
    {carIndex: 1, position: vec(-5.05, 2.644, -.398), target: vec(-.400, 2.566, -4.166)}
  ];
  const updateConnector = connector(group, m, cars);
  updateConnector();
  function update(time, dusk=0, strength=.82, camera) {
    const phase = time*1.49 - 2.14*.77 - 1.61;
    slip.value = (.77*Math.sin(phase-.32) + .23*Math.sin(phase*1.7+1.45))*Math.min(strength,1.3);
    if(camera) {
      const at = -camera.position.x;
      let best = 9999, distance = 14;
      if (at>570 && at<1184) for(const pole of masts){
        const d = Math.abs(at-pole);
        if(d<distance){ distance=d; best=pole; }
      }
      nearestMast.value = best;
      for(const interior of interiors) {
        const visible = interior.car.position.distanceToSquared(camera.position)<30*30;
        if(visible===interior.shown) continue;
        interior.shown = visible;
        for(const mesh of interior.inside) mesh.visible = visible;
      }
    }
    wind.value = time;
    twilight.value = dusk;
    breeze.value = strength;
  }
  return {group, cars, interiorViews, doorwayX: -OFFSET + 8.2, update, updateConnector};
}
