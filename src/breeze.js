import * as T from './three.module.js'
import {relief} from './route.js'

// A 128 m patch of moving air shared across cloth, forest and meadow.
// Periodic warped noise keeps the fronts elongated across the wind.
function field() {
  const n=256,data=new Uint8Array(n*n)
  const smooth=x=>x*x*(3.-2.*x)
  function layer(u,v,a,b,seed){
    let i=Math.floor(u*a),j=Math.floor(v*b)
    const s=smooth(u*a-i),t=smooth(v*b-j)
    i=(i%a+a)%a; j=(j%b+b)%b
    const k=(i+1)%a,l=(j+1)%b
    return ((1-s)*relief(i+seed,j)+s*relief(k+seed,j))*(1-t)+
      ((1-s)*relief(i+seed,l)+s*relief(k+seed,l))*t
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=i/n,v=j/n
    const q=u+.037*layer(u,v,4,5,900)+.008*layer(u,v,10,11,317)
    const f=.54*layer(q,v,8,4,204)+.34*layer(q,v,18,7,440)+.12*layer(q,v,43,23,807)
    data[j*n+i]=255*T.MathUtils.smoothstep(f,-.55,.60)
  }
  const map=new T.DataTexture(data,n,n,T.RedFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.magFilter=map.minFilter=T.LinearFilter
  map.needsUpdate=true
  return map
}
export const breeze={value:field()}
export const strength={value:.82}
