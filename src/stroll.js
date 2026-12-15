import {Vector3,MathUtils} from './three.module.js'
import {walkNodes} from './footpath.js'

// Build an eye path from the actual risers, looking through the bends.
// Integrate turning time so even a short switchback doesn't spin the camera.
export function makeWalk(){
  const pts=walkNodes()
  let last=pts.length-1,best=Infinity
  for(let i=Math.floor(pts.length*.64);i<pts.length;i++){
    const d=(pts[i].x+868.15)**2+(pts[i].z-169.05)**2
    if(d<best){best=d;last=i}
  }
  const at=i=>pts[MathUtils.clamp(i,0,last)]
  const smooth=[]
  for(let i=0;i<=last;i++){
    const v=new Vector3()
    for(let k=-4;k<=4;k++)v.addScaledVector(at(i+k),(5-Math.abs(k))/25)
    v.y+=1.68
    smooth.push(v)
  }
  const time=[0],yaw=[],pitch=[]
  const point=i=>smooth[MathUtils.clamp(i,0,last)]
  let angle=0
  for(let i=0;i<=last;i++){
    const dir=point(i+8).clone().sub(point(i-4))
    const next=Math.atan2(dir.x,dir.z)
    const delta=Math.atan2(Math.sin(next-angle),Math.cos(next-angle))
    angle+=delta
    yaw.push(angle)
    pitch.push(Math.atan2(dir.y,Math.hypot(dir.x,dir.z))*.79-.098)
    if(i)time.push(time[i-1]+point(i).distanceTo(point(i-1))/2.05+.77*Math.abs(delta))
  }
  // The stone landing faces the sea, 90 degrees from the last flight.
  const finish=angle+Math.atan2(Math.sin(Math.PI-angle),Math.cos(Math.PI-angle))
  const terrace=new Vector3(-868.1,74.57,171.69)
  const ease=(x,a,b)=>MathUtils.smoothstep(x,a,b)
  return function frame(clock,eye,look){
    const end=time[last],t=Math.min(end,clock)
    let lo=0,hi=last
    while(hi-lo>1){const i=(lo+hi)>>1;if(t<time[i])hi=i;else lo=i}
    const f=(t-time[lo])/(time[hi]-time[lo])
    eye.copy(smooth[lo]).lerp(smooth[hi],f)
    const pan=ease(clock,end-1,end+3.3)
    eye.lerp(terrace,ease(clock,end-.35,end+4.8))
    const a=MathUtils.lerp(MathUtils.lerp(yaw[lo],yaw[hi],f),finish+.03,pan)
    const h=MathUtils.lerp(MathUtils.lerp(pitch[lo],pitch[hi],f),-.035,pan)
    look.set(eye.x+Math.sin(a)*6,eye.y+Math.tan(h)*6,eye.z+Math.cos(a)*6)
    return 66-7*pan
  }
}