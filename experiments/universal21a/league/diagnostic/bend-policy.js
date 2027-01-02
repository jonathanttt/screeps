'use strict'
// Near a wall, a legal entrance may turn along the first interior row.
// Check the local connected component without ever revisiting the border.
function depth(land,x,y){
  const queue=[[x,y,0]],seen=new Set([50*y+x])
  for(let k=0;k<queue.length;k++){
    const [a,b,n]=queue[k]
    if(a>=2&&a<=47&&b>=2&&b<=47)return n
    if(n>=4)continue
    for(let u=a-1;u<=a+1;u++)for(let v=b-1;v<=b+1;v++){
      if(u<1||v<1||u>48||v>48||seen.has(50*v+u)||land.get(u,v)&TERRAIN_MASK_WALL)continue
      seen.add(50*v+u)
      queue.push([u,v,n+1])
    }
  }
  return 0
}
module.exports=depth
