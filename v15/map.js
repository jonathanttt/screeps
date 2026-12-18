function background(r) {
  const bg=document.createElement('canvas')
  bg.width=bg.height=900
  const g=bg.getContext('2d')
  // One shared 6 px terrain cell at all zoom levels.
  r.terrain.forEach((terrain,j)=>{
    const X=j%3*300,Y=Math.floor(j/3)*300
    const wall=i=>Boolean(+terrain[i]&1)
    for(let i=0;i<2500;i++){
      const x=X+i%50*6,y=Y+Math.floor(i/50)*6
      g.fillStyle=wall(i)?'#070f17':(+terrain[i]&2)?'#233b32':'#192b37'
      g.fillRect(x,y,6,6)
      if(wall(i)&&!wall(i-50)){g.fillStyle='#020913';g.fillRect(x,y,6,1)}
      if(!wall(i)&&wall(i-50)){g.fillStyle='#233745';g.fillRect(x,y,6,1)}
    }
  })
  return bg
}
function draw(r,f) {
  const c=r.map,g=c.getContext('2d'),{room:z,x:cx,y:cy,kind,idx,side}=selectedView()
  const layer=$('layer').value
  const edge=kind?15:z>=0?50:150,scale=900/edge,tile=n=>(n+.5)*scale
  const start=n=>kind?Math.max(0,Math.min(50-edge,n-7)):0
  const ox=(z<0?0:z%3*50)+start(cx),oy=(z<0?0:Math.floor(z/3)*50)+start(cy)
  g.imageSmoothingEnabled=false
  g.drawImage(r.bg,ox*6,oy*6,edge*6,edge*6,0,0,900,900)
  c.style.cursor=z<0?'zoom-in':'zoom-out'
  if(z>=0){
    c.title='返回九房全圖'
    g.fillStyle='#8fcdea0d'
    for(let a=0;a<900;a+=scale){g.fillRect(a,0,1,900);g.fillRect(0,a,900,1)}
  }
  const densityFrames=layer==='heat'?r.frames.filter(k=>!(k.tick%50)&&k.tick>f.tick-500&&k.tick<=f.tick):[]
  function label(s,x,y,color,size=20) {
    g.font='bold '+size+'px monospace';g.textAlign='center'
    const w=g.measureText(s).width+14
    g.fillStyle='#06121aec';g.fillRect(x-w/2,y-size,w,size+7)
    g.fillStyle=color;g.fillText(s,x,y)
  }
  function circle(x,y,rad,col,empty) {
    g.beginPath();g.arc(tile(x),tile(y),rad,0,Math.PI*2)
    g.fillStyle=empty?'#0d1924':col;g.fill()
    g.strokeStyle=empty?col:'#07151e';g.lineWidth=empty?2.4:1;g.stroke()
  }
  function diamond(x,y,col,size,fill) {
    g.save();g.translate(tile(x),tile(y));g.rotate(Math.PI/4);g.lineWidth=2.5
    g.strokeStyle=g.fillStyle=col;g[fill?'fillRect':'strokeRect'](-size,-size,2*size,2*size);g.restore()
  }
  if(z<0){
    for(const [i,p] of r.players.entries()){
      g.fillStyle=colors[i]+'0a'
      g.fillRect(p.room%3*300,Math.floor(p.room/3)*300,300,300)
    }
  }
  const shortage=f.tick>35000&&f.tick<=45000
  f.rooms.forEach((room,j)=>{
    if(z>=0&&j!==z)return
    g.save()
    g.translate((j%3*50-ox)*scale,(Math.floor(j/3)*50-oy)*scale)
    g.beginPath();g.rect(0,0,scale*50,scale*50);g.clip()
    const alarm=!r.players[2]&&!stress&&shortage&&r.players.some(p=>p.target===j)
    if(alarm){
      g.fillStyle='#ee4e3525';g.fillRect(0,0,50*scale,50*scale)
      g.strokeStyle='#ff6447';g.lineWidth=5;g.strokeRect(1,1,50*scale-2,50*scale-2)
    }
    for(const [x,y,type,i,n] of room.structures) {
      if(type==='road'){g.fillStyle=road;g.fillRect(x*scale,y*scale,scale,scale)}
      else if(type==='city')diamond(x,y,colors[i],Math.max(8,scale*.65),false)
      else if(z>=0&&type==='extension')circle(x,y,scale*.38,n?'#ffc95f':colors[i],!n)
      else if(z>=0&&type.endsWith('Site')){
        g.strokeStyle='#dae4ef';g.lineWidth=1.6;g.setLineDash([3,3])
        g.strokeRect(x*scale+1,y*scale+1,scale-2,scale-2);g.setLineDash([])
      }
    }
    if(stress)for(const [x,y] of (r.stress.rooms.find(t=>t.room===j)?.gates||[])){
      g.strokeStyle='#d6afff';g.lineWidth=2;g.strokeRect(tile(x)-scale*.67,tile(y)-scale*.67,scale*1.34,scale*1.34)
    }
    if(layer!=='heat')for(const [x,y,u,v,i] of room.trails){
      g.strokeStyle=colors[i]+'a4';g.lineWidth=Math.max(2.9,scale*.19);g.lineCap='round'
      g.beginPath();g.moveTo(tile(x),tile(y));g.lineTo(tile(u),tile(v));g.stroke()
    }
    for(const [k,[x,y]] of r.coords[j].entries()){
      g.shadowColor='#efb54a88';g.shadowBlur=scale+3
      diamond(x,y,alarm?'#ff796a':'#ffd46c',Math.max(5.4,scale*.36),!alarm)
      g.shadowBlur=0
      if(z>=0&&!kind)label(fmt(room.sources[k]),Math.max(46,Math.min(854,tile(x))),tile(y)+(y<4?40:-20),'#ffdb79',22)
    }
    for(const [x,y,n] of room.piles||[]) {
      const d=Math.max(3.5,scale*.26)
      g.strokeStyle='#ffe287';g.lineWidth=2.5
      g.strokeRect(tile(x)-d,tile(y)-d,2*d,2*d)
      if(kind)label('地 '+n,tile(x),tile(y)-scale*.4,'#ffe287',17)
    }
    const [a,b]=r.controllers[j]
    g.strokeStyle=colors[room.holder]||'#c0ccda';g.lineWidth=2.7
    const size=Math.max(5.2,scale*.42)
    g.strokeRect(tile(a)-size,tile(b)-size,2*size,2*size)
    if(z>=0){
      g.strokeStyle='#adbbee66';g.lineWidth=2;g.setLineDash([5,6])
      g.strokeRect((a-3)*scale,(b-3)*scale,7*scale,7*scale);g.setLineDash([])
    }
    for(const [i,p] of r.players.entries())if(p.room===j){
      const radius=Math.max(9,scale*.56)
      circle(...p.spawn,radius,colors[i],true)
      circle(...p.spawn,radius*.52,colors[i],false)
    }
    for(const [x,y,type,i,n] of room.structures)if(type==='storage'||type==='storageSite'){
      const w=Math.max(8,.60*scale)
      g.fillStyle='#0b1723';g.strokeStyle='#d6afff';g.lineWidth=3
      g.fillRect(tile(x)-w,tile(y)-w,w*2,w*2)
      if(type==='storageSite')g.setLineDash([4,4])
      g.strokeRect(tile(x)-w,tile(y)-w,w*2,w*2)
      g.setLineDash([])
      if(z>=0)label(type==='storage'?'庫 '+fmt(n):'建 '+fmt(n)+'%',Math.min(830,Math.max(72,tile(x))),tile(y)-w-18,'#e2c6ff',21)
    }
    if(layer==='heat'){
      const density=new Map()
      for(const k of densityFrames)for(const [t,x,y] of k.rooms[j].dots)if(t===1||t===4){
        const key=x+50*y;density.set(key,(density.get(key)||0)+1)
      }
      for(const [key,n] of density)circle(key%50,Math.floor(key/50),Math.max(4,scale*.18)+Math.min(8,n),n>4?'#ff6456':n>1?'#ffc456':'#78aedd',false)
    } else for(const [t,x,y,energy,i] of room.dots){
      const miner=t===2||t===5,car=t===1||t===4
      if(!car&&!miner&&layer==='fleet')continue
      const col=colors[i],rad=Math.max(car?5.3:3.9,scale*.39)
      if(kind&&(car||miner||t===3)){
        g.fillStyle=col;g.fillRect(tile(x)-27,tile(y)-27,54,54)
        g.textAlign='center';g.fillStyle='#071620';g.font='bold 20px system-ui'
        g.fillText(miner?'礦':car?'車':'升',tile(x),tile(y)-4);g.font='bold 22px monospace';g.fillText(energy,tile(x),tile(y)+21)
      } else if(t===7){
        const a=tile(x),b=tile(y),l=rad+2
        g.lineWidth=4;g.strokeStyle=col;g.beginPath();g.moveTo(a-l,b-l);g.lineTo(a+l,b+l);g.moveTo(a-l,b+l);g.lineTo(a+l,b-l);g.stroke()
      } else if(miner){
        const w=Math.max(5,rad)
        g.beginPath();g.moveTo(tile(x),tile(y)-w);g.lineTo(tile(x)+w,tile(y)+w);g.lineTo(tile(x)-w,tile(y)+w)
        g.fillStyle=col;g.fill();g.strokeStyle='#071620';g.lineWidth=1;g.stroke()
      } else circle(x,y,rad,col,car&&!energy)
    }
    if(!kind){
      const home=r.players.findIndex(p=>p.room===j)
      const owner=home>=0?home:room.city>=0?room.city:room.holder
      const suffix=home>=0?' RCL '+f.scores[home].rcl:room.city>=0?' RCL '+room.rcl:colors[owner]?' '+['NW','SE','NE'][owner]+' '+room.reservation:''
      const caption=r.rooms[j]+(alarm?' 停產':suffix)
      const fs=z<0?19:24
      label(caption,Math.round(fs*.30*caption.length)+12,fs+6,colors[owner]||'#b0c2d3',fs)
    }
    g.restore()
  })
  if(z<0){
    g.fillStyle='#405568'
    for(const a of [299,599]){g.fillRect(a,0,2,900);g.fillRect(0,a,900,2)}
  }
  if(kind)label(kind==='mine'?'礦量 '+fmt(f.rooms[z].sources[idx]):kind==='spawn'?sides[side]+' 孵化區':sides[side]+' RCL '+fmt(f.scores[side].rcl),450,40,'#ffdb79',27)

}
