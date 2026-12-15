// The coastal railway's stamp. Canvas coordinates in pixels, centred on x,y.
export function paintSwallow(ctx,x,y,width,color='#24568b'){
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(width/100,width/100)
  ctx.fillStyle=color
  ctx.beginPath()
  // Swept primary feathers, head and fine beak, then the two long streamers.
  ctx.moveTo(-50,-28)
  ctx.bezierCurveTo(-33,-28,-11,-23,9,-9)
  ctx.quadraticCurveTo(16,-5,24,-7)
  ctx.bezierCurveTo(35,-12,41,-11,43,-7)
  ctx.lineTo(50,-5.6)
  ctx.lineTo(42,-4)
  ctx.quadraticCurveTo(36,3,22,6)
  ctx.bezierCurveTo(9,10,-2,25,-8,33)
  ctx.quadraticCurveTo(-8,16,2,4)
  ctx.quadraticCurveTo(-12,1,-44,16)
  ctx.lineTo(-20,0)
  ctx.lineTo(-48,-7)
  ctx.quadraticCurveTo(-26,-7,-10,-4)
  ctx.quadraticCurveTo(-25,-19,-50,-28)
  ctx.fill()
  ctx.restore()
}
