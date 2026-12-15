// Harbour art. One painted display atlas for all six shops and their upstairs
// rooms. The serving windows, leads, awnings and railings are real geometry.
import * as T from './three.module.js'

function paint(w,h){
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c.getContext('2d')
}
function map(ctx){
  const t=new T.CanvasTexture(ctx.canvas)
  t.colorSpace=T.SRGBColorSpace; t.anisotropy=4
  return t
}
function rect(ctx,c,x,y,w,h){ctx.fillStyle=c;ctx.fillRect(x,y,w,h)}
function oval(ctx,c,x,y,w,h){
  ctx.fillStyle=c;ctx.beginPath();ctx.ellipse(x,y,w,h,0,0,Math.PI*2);ctx.fill()
}
function wash(ctx,x,y,u,v,...colors){
  const g=ctx.createLinearGradient(x,y,u,v)
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
  return g
}
function rng(a){
  let seed=a
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
}
function sign(ctx,txt,x,y,size,w,col,style='bold'){
  ctx.font=style+' '+size+'px Georgia, "Yu Mincho", "Microsoft Yahei", serif'
  ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(txt,x,y,w)
}

function display(ctx,id,r){
  const upstairs=id>5
  const g=wash(ctx,0,0,0,225,'#222832','#41636b','#ac8f6c','#303d43')
  rect(ctx,g,0,0,256,192)
  if(upstairs){
    rect(ctx,wash(ctx,0,0,0,192,'#98c2cc','#6597ab','#275669','#4c5a61'),0,0,256,192)
    for(const s of [1,-1]){
      ctx.save(); if(s<0){ctx.translate(256,0);ctx.scale(-1,1)}
      const wide=36+r()*52
      for(let i=0;i<16;i++){
        const d=i/16
        ctx.fillStyle=i%2?'#fff1cb9c':'#aba8a797'
        ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(wide*(1-d),0)
        ctx.quadraticCurveTo(wide*.12,125,wide*(.76-d*.81),196)
        ctx.lineTo(0,196);ctx.fill()
      }
      ctx.restore()
    }
  }else{
    // Small pendant lamps, shelves and a different trade at every doorway.
    rect(ctx,'#344453',16,0,224,115)
    for(let j=0;j<3;j++){
      const base=63+j*31
      rect(ctx,'#ab7c58',21,base,214,5)
      rect(ctx,'#251d22',21,base+4,214,3)
      const palette=['#884b38','#b67152','#ebcd86','#658b80','#99b4b5','#f7eacd','#ede5ca','#a25439']
      for(let i=0;i<17;i++){
        const x=22+i*12.5, c=palette[Math.floor(r()*palette.length)]
        let h=r()*15+5
        if(id===1||id===3){
          h+=4; rect(ctx,c,x,base-h,10,h)
          rect(ctx,'#bf9d67',x,base-h+3,9,2)
        }else if(id===0||id===2||id===4){
          rect(ctx,c,x,base-h*.68,8,h*.68)
          rect(ctx,c,x+2,base-h,4,h)
          rect(ctx,'#d7c9a1',x,base-h*.5,8,h*.25)
        }else oval(ctx,c,x+4,base-6,7,6)
      }
    }
    for(const k of [47,190]){
      const y=26+r()*23
      rect(ctx,'#282d32',k,0,2,y)
      const light=ctx.createRadialGradient(k,y,0,k,y,53)
      light.addColorStop(0,'#ffd497d0');light.addColorStop(1,'#e6812900')
      rect(ctx,light,k-55,y-54,110,109)
      oval(ctx,'#ffeda7',k,y+4,8,8)
      oval(ctx,'#fed298',k,y,14,7)
      rect(ctx,'#ffe4ac',k-16,y,32,3)
    }
    rect(ctx,'#633a29',0,151,256,41);rect(ctx,'#cc9458',0,149,256,5)
    for(const x of [35,102,184]){
      rect(ctx,'#877166',x,139,34,10);rect(ctx,'#e9c585',x-4,137,42,4)
      for(let j=0;j<10;j++)oval(ctx,['#ffe0a6','#af7753','#d49351','#ffd191'][j%4],x+r()*34,133-r()*7,8,4)
    }
    // Reflected masts, distant land and spangled water in the lower glass.
    rect(ctx,wash(ctx,0,0,0,192,'#43546a20','#8dd0e35a','#518cabad','#23415a7f'),0,0,256,192)
    for(let i=0;i<120;i++)rect(ctx,'#ffe7c345',r()*252,88+r()*51,r()*22+1,.6+r()*1.3)
    for(let i=0;i<3;i++)rect(ctx,'#f3f9e52e',r()*256,20+r()*34,1,61)
    sign(ctx,['MARINA','BOOKS','Caffè','青 波','ALBERGO','Gelato'][id],128,75,23,116,'#fff4d2cf','italic')
  }
  for(let j=0;j<2;j++){
    ctx.fillStyle=j?'#dcefe324':'#d2e4e213';ctx.beginPath()
    let x=j*73+87+r()*51
    ctx.moveTo(x,0);ctx.lineTo(x+27,0);ctx.lineTo(x-69,192);ctx.lineTo(x-97,192);ctx.fill()
  }
  rect(ctx,wash(ctx,0,0,0,192,'#0b1c318c','#0b1c3100','#0b1c3112','#0b1c3131'),0,0,256,192)
  rect(ctx,wash(ctx,0,0,256,0,'#18191e64','#18191e00','#18191e00','#18191e64'),0,0,256,192)
}
const menu=['MARINA','LIBRI','CAFFÈ MARE','青 波 商 店','ALBERGO','GELATO']
const details=['Bay cruises','Livres  •  Art','Espresso','海辺の雑貨','Rooms','Limone']
function signTile(ctx,i){
  const base=['#15395a','#285953','#a13a2f','#276d70','#243c54','#a04133'][i]
  rect(ctx,base,0,0,256,192)
  ctx.strokeStyle='#eeb86f';ctx.lineWidth=2;ctx.strokeRect(8,8,240,176)
  ctx.strokeStyle='#f4d3a0';ctx.lineWidth=1;ctx.strokeRect(11,11,234,170)
  sign(ctx,menu[i],128,41,27,202,'#fff0d4')
  sign(ctx,details[i],128,76,22,186,'#ffdfa4','italic')
  ctx.beginPath();ctx.arc(128,103,10,Math.PI,Math.PI*2);ctx.fillStyle='#ffbe5f';ctx.fill()
  for(let k=0;k<3;k++){
    ctx.beginPath()
    for(let x=73;x<=183;x++)ctx.lineTo(x,108+k*6+Math.sin(x*.18)*2)
    ctx.stroke()
  }
  sign(ctx,['10:00  ·  16:00','9:00 — 18:00','OPEN  8:00','営業中','CHECK IN','Fragola  ·  Cacao'][i],128,151,19,197,'#ffeed1')
}
function aprons(ctx,id){
  // Cream-outlined name boards include foot room for the awning poles.
  rect(ctx,['#163858','#2e6259','#a13b32','#136663','#243959','#a5382c'][id],0,0,512,96)
  ctx.strokeStyle='#edbd76';ctx.lineWidth=2;ctx.strokeRect(6,6,500,84)
  sign(ctx,menu[id],256,50,52,408,'#fff3d9')
  for(const x of [28,484]){
    ctx.beginPath();ctx.moveTo(x,32);ctx.lineTo(x+5,46);ctx.lineTo(x,60);ctx.lineTo(x-5,46);ctx.closePath();ctx.fillStyle='#ffce80';ctx.fill()
  }
}
export function shopAtlas(){
  const ctx=paint(1536,768),r=rng(18363)
  function tile(x,y,w,h,op){
    ctx.save();ctx.translate(x,y);ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();op();ctx.restore()
  }
  for(let i=0;i<6;i++){
    tile(256*i,0,256,192,()=>display(ctx,i,r))
    tile(256*i,192,256,192,()=>display(ctx,i+6,r))
    tile(256*i,384,256,192,()=>signTile(ctx,i))
    tile(512*(i%3),576+(i>2?96:0),512,96,()=>aprons(ctx,i))
  }
  const uv=[],p=[],norm=[],idx=[]
  return {
    // Local viewer stands seaward, looking up the gentle slope (+Z).
    pane(x,y,z,w,h,id,row=0,angle=0){
      const big=row===3, u=(big?512*(id%3):id*256),v=(big?576+(id>2?96:0):row*192)
      const base=p.length/3,c=Math.cos(angle),s=Math.sin(angle)
      for(const t of [0,1]) for(const d of [0,1]){
        p.push(x+w*(.5-d)*c,y+h*(.5-t),z-w*(.5-d)*s)
        norm.push(-s,0,-c)
        uv.push((u+2+d*(big?508:252))/1536,1-(v+2+t*(big?92:188))/768)
      }
      idx.push(base,base+2,base+1,base+1,base+2,base+3)
    },
    mesh(parent){
      const g=new T.BufferGeometry()
      g.setAttribute('position',new T.Float32BufferAttribute(p,3))
      g.setAttribute('normal',new T.Float32BufferAttribute(norm,3))
      g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      g.setIndex(idx)
      const m=new T.Mesh(g,new T.MeshLambertMaterial({map:map(ctx)}))
      m.material.emissiveMap=m.material.map
      m.material.emissive.setRGB(.17,.16,.14)
      m.name='Harbour windows, room lights and signboards'
      parent.add(m)
      return dusk=>m.material.emissive.setRGB(.18+.93*dusk,.165+.45*dusk,.135+.10*dusk)
    }
  }
}

// Local stone paving with irregular lengths, sand-filled joints, drainage
// channels and baked occlusion. One non-repeating sheet on the entire walk.
export function pavers(parent,houses,deck){
  const c=paint(3072,704),r=rng(1686),scale=3072/61
  const u=x=>(x+957)*scale, v=z=>(z-25)*704/14
  rect(c,'#a3917a',0,0,3072,704)
  for(let j=0;j<21;j++){
    let x=-r()*47;const y=j*34
    while(x<3072){
      const w=33+~~(r()*35),level=~~(202+21*r())
      rect(c,'rgb('+level+','+(level-12)+','+(level-32)+')',x+.72,y+.72,w-1.44,32.56)
      rect(c,'#ffeed56c',x+1.4,y+1.4,w-3,.9);rect(c,'#a58f7730',x+1,y+32,w-2,1.15)
      x+=w
    }
  }
  for(let i=0;i<19400;i++)oval(c,i%2?'#70573e0d':'#fff6d912',r()*3072,r()*704,r()*4+.6,r()*2+.4)
  for(const y of [69,269]){
    rect(c,'#af9076',0,y,3072,15)
    for(let k=0;k<205;k++){
      rect(c,k%3?'#c8ae91':'#b49c89',k*15+.5,y+1,14,13)
      if(k%2===1)rect(c,'#ede4cf',k*15,y+6,15,2)
    }
  }
  function shadow(x,z,w,h,op){
    c.save();c.translate(u(x),v(z));c.scale(w*scale,h*scale)
    const g=c.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'rgba(43,40,37,'+op+')');g.addColorStop(1,'#34291e00')
    rect(c,g,-1,-1,2,2);c.restore()
  }
  for(const [x,z,w] of houses){
    const y=v(z)
    rect(c,wash(c,0,y-143,0,y,'#30282d00','#47363048','#2f1b1675'),u(x-w*.5),y-143,w*scale,143)
    shadow(x,z-.13,w*.75,2.3,.38)
  }
  for(const [x,z] of [[-955,27],[-947.87,28.56],[-926.95,31.26],[-916.72,30.77],[-907.92,29.95],[-897.51,31.78]])shadow(x,z,1.22,1,.77)
  for(const x of [-950,-940,-932,-923,-915,-902,-897.61])shadow(x,25.705,1.42,.72,.64)
  for(const x of [-940,-935.83,-931.49,-921.71,-905.21,-900.71])shadow(x,28.81,1.8,1.07,.51)
  for(const [x,z] of [[-918.68,30.21],[-944.65,30.27],[-904.22,31.86]])shadow(x,z,1.65,1.04,.52)
  const m=new T.Mesh(new T.PlaneGeometry(61,14),new T.MeshLambertMaterial({map:map(c)}))
  m.rotation.x=-Math.PI*.5
  m.position.set(-926.5,deck,32);m.receiveShadow=true
  m.name='Limestone walk · afternoon shade';parent.add(m)
}

export function harbourPlaster(){
  // Smoothly varying, matt paint and keyed masonry. This material is applied
  // only to static merged port geometry, in metres (no floating UV seams).
  const r=rng(33172),c=paint(256,256)
  rect(c,'#bdbdbd',0,0,256,256)
  for(const [w,count] of [[32,184],[8,850],[2,17000]]){
    for(let i=0;i<count;i++){
      const x=r()*256,y=r()*256,rad=w*(.5+r()*.5)
      const paint=i%2?'#ffffff27':'#4a4a4a1f'
      oval(c,paint,x,y,rad,.67*rad)
      if(x>256-rad)oval(c,paint,x-256,y,rad,.67*rad)
      if(x<rad)oval(c,paint,x+256,y,rad,.67*rad)
      if(y>256-rad)oval(c,paint,x,y-256,rad,.67*rad)
      if(y<rad)oval(c,paint,x,y+256,rad,.67*rad)
    }
  }
  const tex=new T.CanvasTexture(c.canvas)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.harbourStone={value:tex}
    shader.vertexShader='varying vec3 vQuay;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvQuay=position;')
    shader.fragmentShader='varying vec3 vQuay; uniform sampler2D harbourStone;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec2 quayUV=vQuay.xy + vQuay.z*vec2(.64,-.8);
      float fleck=texture2D(harbourStone,quayUV*.51).r-.75;
      float bloom=texture2D(harbourStone,quayUV*.137).r-.75;
      diffuseColor.rgb*=1.035+.62*fleck+.49*bloom;
      // Water stain and a warm band of spray along the breakwater.
      if(vQuay.y<2.3){
        float wet=1.-smoothstep(.03,1.28,vQuay.y+fleck*.92+bloom*.98);
        diffuseColor.rgb*=mix(vec3(1.),vec3(.29,.49,.53),wet);
          if(vQuay.z<19.01 && vQuay.z> -19.10 && vQuay.x> -952. && vQuay.x< -902.){
            // End grain and silvered wood follow each floating jetty.
            vec2 board=vQuay.xz+vec2(.13,.18)*vQuay.y;
            float line=texture2D(harbourStone,board*vec2(.28,3.6)+.072*fleck).r-.74;
            float tide=vQuay.y+.44*line+.8*bloom+.54*fleck;
            float salt=1.-smoothstep(.0,.063,abs(tide-.455));
            float weed=1.-smoothstep(.32,.48,tide);
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.023,.075,.046)*(.83+line*2.),weed*.84);
            diffuseColor.rgb*=1.+line*1.25;
            diffuseColor.rgb+=vec3(.14,.125,.085)*salt*(.41+line);
          }
      }
      if(vQuay.z>29. && vQuay.z<42. && vQuay.y>2.33){
        diffuseColor.rgb *= mix(vec3(.69,.76,.78),vec3(1.),smoothstep(2.31,3.31,vQuay.y+fleck*.47));
      }
    `)
  }
  return mat
}

export function textiles(g,parent,breeze){
  const weights=[],clock={value:0},gust={value:.84}
  const cloth=(points,c,w,lum)=>{g.face(points,c,lum);weights.push(...w)}
  return {
    pennant(a,b,c){
      const x=(a[0]+b[0])*.5,y=(a[1]+b[1])*.5,z=a[2]
      const p=[x+.139,y-.431,z+.079],m=[x+.041,y-.114,z+.036]
      cloth([a,b,m],c,[0,0,.19],[.88,.99,1.05])
      cloth([a,m,p],c,[0,.19,.9],[.88,1.05,.76])
      cloth([m,b,p],c,[.19,0,.9],[1.05,.99,.76])
    },
    streamer(x,y,z,s,tail){
      // A tapered, open wind cone with flexible edges, silver rim, and thin stays.
      const pt=(k,a)=>{
        const d=k/8,r=s*(.261-.135*d),theta=a*Math.PI/5
        return [x+d*tail,y+s*(Math.cos(theta)*r/s-.38*d*d),z+Math.sin(theta)*r+.4*d]
      }
      for(let k=0;k<8;k++)for(let i=0;i<10;i++){
        const l=k*.105,h=(k+1)*.105
        cloth([pt(k,i),pt(k+1,i),pt(k+1,i+1),pt(k,i+1)],k%3===1?0xffefcf:0xc95743,[l,h,h,l])
      }
    },
    mesh(){
      const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
      const m=g.mesh(parent,mat,'Canvas · wind cone and marina pennants',false,false)
      m.geometry.setAttribute('flex',new T.Float32BufferAttribute(weights,1))
      mat.customProgramCacheKey=()=>breeze?'sea-breeze':'free-breeze'
      mat.onBeforeCompile=shader=>{
        if(breeze)shader.uniforms.onshore=breeze
        shader.uniforms.marinaClock=clock;shader.uniforms.marinaGust=gust
        shader.vertexShader='attribute float flex;uniform float marinaClock,marinaGust;uniform sampler2D onshore;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
          #include <begin_vertex>
          vec2 coast=(position.xz-vec2(6.,2.4)*marinaClock)/128.;
          float field=${breeze?'texture2D(onshore,coast).r':'.5+.41*sin(coast.x*32.+coast.y*12.)'};
          float f=flex*marinaGust*(.42+field);
          float phi=position.x*3.2+position.z*.8-marinaClock*6.8;
          transformed.x+=f*(.16+.098*cos(phi*.63));
          transformed.y+=f*(.054+.132*sin(phi));
          transformed.z+=f*(.09+.142*cos(phi));
        `)
      }
      return (time,wind)=>{clock.value=time;gust.value=wind}
    }
  }
}
