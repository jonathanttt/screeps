'use strict'
// Both variants use the V21.P terrain palette. Geometry is in room tiles.
const backgrounds=new Map()
function floor(t) {
  if(backgrounds.has(t))return backgrounds.get(t)
  const b=document.createElement('canvas')
  b.width=b.height=1000
  const ctx=b.getContext('2d')
  ctx.fillStyle='#182e3c'
  ctx.fillRect(0,0,1000,1000)
  for(let k=0;k<2500;k++){
    const bit=+t[k]
    ctx.fillStyle=bit&1?'#09131c':bit&2?'#394933':'#1d3542'
    ctx.fillRect(k%50*20,Math.floor(k/50)*20,bit&1?20:19,bit&1?20:19)
  }
  backgrounds.set(t,b)
  return b
}

function draw(el,d,room,t,follow) {
  const f=d.frames[t-1],c=el.getContext('2d')
  c.resetTransform()
  c.drawImage(floor(d.terrain[room]),0,0)
  c.setTransform(20,0,0,20,10,10)
  const line=(x,y,a,b,color,size)=>{
    c.strokeStyle=color;c.lineWidth=size
    c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
  }
  const dot=(x,y,r,fill,stroke='#081219',width=.09)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fillStyle=fill;c.fill()
    c.lineWidth=width;c.strokeStyle=stroke;c.stroke()
  }
  const glow=(x,y,color,r)=>{
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,'transparent')
    c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
  }
  for(const [r,x,y,kind,,first,last] of d.structures){
    if(r!==room||first>t||last<t)continue
    if(kind==='road'){c.fillStyle='#acb8bc';c.fillRect(x-.42,y-.42,.84,.84)}
    if(kind==='constructedWall'){c.fillStyle='#54667c';c.fillRect(x-.47,y-.47,.94,.94)}
    if(kind==='controller'){
      glow(x,y,'#caa1ff99',3.5)
      c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillStyle='#ceabff';c.fillRect(-.65,-.65,1.3,1.3);c.restore()
    }
    if(kind==='spawn'){
      glow(x,y,'#6ef6cecc',4)
      dot(x,y,.87,'#132f3d','#82ebc4',.21);dot(x,y,.42,'#f5fff3')
    }
    if(kind==='storage'){
      c.fillStyle='#142938';c.fillRect(x-.68,y-.68,1.36,1.36)
      c.strokeStyle='#91e3bf';c.lineWidth=.16;c.strokeRect(x-.68,y-.68,1.36,1.36)
      c.fillStyle='#ffc755';c.fillRect(x-.32,y-.32,.64,.64)
    }
    if(kind==='extension')dot(x,y,.41,'#112b36','#9db5c8',.15)
    if(['container','constructionSite','rampart'].includes(kind)){
      c.lineWidth=.12;c.strokeStyle='#ddd8b5';c.strokeRect(x-.43,y-.43,.86,.86)
    }
  }
  for(const [r,x,y,val,kind] of f.energy){
    if(r!==room)continue
    if(kind==='source'){
      glow(x,y,'#ffc25899',3.2)
      c.fillStyle=val?'#ffd066':'#826f4e'
      c.fillRect(x-.6,y-.6,1.2,1.2)
    } else dot(x,y,.26,'#ffe7a8')
  }
  for(const [r,x,y,val] of f.towers)if(r===room){
    glow(x,y,'#80aaf477',2)
    c.lineWidth=.14;c.strokeStyle='#dcedff';c.fillStyle=val>=10?'#4295bc':'#c84764'
    c.fillRect(x-.55,y-.55,1.1,1.1);c.strokeRect(x-.55,y-.55,1.1,1.1)
    c.fillStyle='#ffffff';c.fillRect(x-.12,y-.42,.24,.84);c.fillRect(x-.4,y-.4,.8,.25)
  }
  const coord=id=>{
    if(id===null)return
    if(id<0)return d.structures[-1-id]
    return (f.creeps.find(v=>v[0]===id)||d.frames[t-2]?.creeps.find(v=>v[0]===id))?.slice(1,4)
  }
  const flashes={attack:'#ff8267',dismantle:'#ff394b',heal:'#72feb7'}
  for(const [src,kind,target] of f.actions){
    const color=flashes[kind]
    if(!color)continue
    const a=coord(src),b=coord(target)
    if(a?.[0]!==room||b?.[0]!==room)continue
    line(a[1],a[2],b[1],b[2],color,.18)
    glow(b[1],b[2],color,1.6)
  }
  if(follow!=null){
    c.setLineDash([.45,.28])
    let old
    for(let n=Math.max(0,t-15);n<t;n++){
      const u=d.frames[n].creeps.find(v=>v[0]===follow&&v[1]===room)
      if(u&&old)line(old[2],old[3],u[2],u[3],'#ffffffbb',.15)
      old=u
    }
    c.setLineDash([])
  }
  for(const [id,r,x,y,hp,cargo,,,spawning,o] of f.creeps){
    if(r!==room)continue
    const unit=d.units[id],tone=roleColor(unit)
    if(unit.side===1)glow(x,y,'#ff644d99',2.5)
    if(d.orders[o]?.order==='flee')dot(x,y,.84,'transparent','#f88a52',.16)
    if(unit.side===1){
      c.beginPath();c.moveTo(x,y-.79);c.lineTo(x+.75,y+.6);c.lineTo(x-.75,y+.6);c.closePath()
      c.fillStyle=tone;c.fill();c.strokeStyle='#3f111c';c.lineWidth=.12;c.stroke()
    } else dot(x,y,.46,spawning?'#596778':tone)
    if(cargo>0)dot(x,y,.15,'#fff8df',tone,.02)
    if(hp<unit.hitsMax){
      line(x-.54,y-.77,x+.54,y-.77,'#743849',.15)
      line(x-.54,y-.77,x-.54+1.08*hp/unit.hitsMax,y-.77,'#7bffba',.14)
    }
  }
  const selected=f.creeps.find(v=>v[0]===follow&&v[1]===room)
  if(selected){
    const [id,,x,y]=selected
    dot(x,y,1.13,'transparent','#fff',.14)
    c.font='bold 1.55px system-ui'
    const desc=unitName(d.units[id]),w=c.measureText(desc).width
    const sx=Math.max(.4,Math.min(x-w/2,49-w)),sy=y<4?y+3.5:y-2
    c.fillStyle='#071629e8';c.fillRect(sx-.35,sy-1.66,w+.7,2.18)
    c.fillStyle='#ffffff';c.fillText(desc,sx,sy)
  }
}

function nearest(el,event,f,room){
  const box=el.getBoundingClientRect()
  const x=(event.clientX-box.left)*50/box.width-.5,y=(event.clientY-box.top)*50/box.height-.5
  let best,delta=1.4
  for(const creep of f.creeps){
    if(creep[1]!==room)continue
    const dist=Math.hypot(x-creep[2],y-creep[3])
    if(dist<delta){best=creep[0];delta=dist}
  }
  return best
}
