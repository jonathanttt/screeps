'use strict'
// Map symbols and terrain palette follow the V21.L observer view.
const tiles=new Map()
function floor(t){
 if(tiles.has(t))return tiles.get(t)
 const el=document.createElement('canvas');el.width=el.height=800
 const c=el.getContext('2d')
 c.fillStyle='#192f3c';c.fillRect(0,0,800,800)
 for(let k=0;k<2500;k++){
   const v=Number(t[k])
   c.fillStyle=v&1?'#09131c':v&2?'#394933':'#1d3542'
   c.fillRect(k%50*16,Math.floor(k/50)*16,v&1?16:15,v&1?16:15)
 }
 if(tiles.size>=20)tiles.delete(tiles.keys().next().value)
 tiles.set(t,el)
 return el
}
const ink=i=>colors[tri.players[i]?.version]||'#d4e0e8'
function drawMap(){
 const el=$('world'),c=el.getContext('2d'),w=el.width,focus=+$('zoom').value
 const all=focus===-1,unit=(all?w/3-5:w)/50
 el.style.cursor=all?'zoom-in':'zoom-out'
 c.resetTransform();c.clearRect(0,0,w,w)
 function dot(x,y,r,col,line='#0a1018',width=.1){
   c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.lineWidth=width;c.strokeStyle=line;c.stroke()
 }
 tri.rooms.forEach((room,i)=>{
   if(!all&&i!==focus)return
   c.setTransform(unit,0,0,unit,all?i%3*w/3+2:0,all?Math.floor(i/3)*w/3+2:0)
   c.drawImage(floor(tri.terrain[i]),0,0,50,50)
   c.translate(.5,.5)
   const owner=tri.players.findIndex(p=>p.room===i)
   const selected=frame.switchI.n?.active?.includes(room)
   if(all&&owner<0&&!selected&&!frame.creeps.some(c=>c[1]===i)){
     c.fillStyle='#070d16a0';c.fillRect(-.5,-.5,50,50)
   }
   if(tri.controllers[i]){
     c.save();c.translate(...tri.controllers[i]);c.rotate(Math.PI/4);c.fillStyle='#d3aeff';c.fillRect(-.57,-.57,1.14,1.14);c.restore()
   }
   for(const [x,y] of tri.coords[i]){
     const gradient=c.createRadialGradient(x,y,.5,x,y,3)
     gradient.addColorStop(0,'#ffb52780');gradient.addColorStop(1,'#ffb52700')
     c.fillStyle=gradient;c.fillRect(x-3,y-3,6,6)
     c.fillStyle='#ffd066';c.fillRect(x-.54,y-.54,1.08,1.08)
   }
   for(const [j,x,y,k,n] of frame.structures){
     if(j!==i)continue
     if(k==='road'){c.fillStyle='#acb8bc';c.fillRect(x-.4,y-.4,.8,.8)}
     else if(k==='constructionSite'){c.strokeStyle=ink(n);c.lineWidth=.1;c.strokeRect(x-.4,y-.4,.8,.8)}
     else dot(x,y,.39,'#182130',ink(n))
   }
   if(owner>=0){
     const [x,y]=tri.players[owner].spawn
     dot(x,y,1,'#0b1624',ink(owner),.25);dot(x,y,.52,ink(owner))
   }
   for(const [n,j,x,y,role,cargo,duty,tag] of frame.creeps){
     if(j!==i)continue
     dot(x,y,all?.68:.43,ink(n))
     if(cargo&&!all)dot(x,y,.18,'#fff8e3',ink(n),.02)
     if(role==='raider'||role==='intercept'&&tag!=='escort'||tag==='raid'){
       c.beginPath();c.arc(x,y,all?1.35:.75,0,Math.PI*2)
       c.strokeStyle='#ff786d';c.lineWidth=all?.52:.22;c.stroke()
     }
     if(role==='escort'||tag==='escort'||role==='recon'||role==='scout'||tag==='truck'){
       const q=all?1.27:.71
       c.strokeStyle=role==='escort'||tag==='escort'?'#6de4ff':['recon','scout'].includes(role)?'#ffd066':'#fff'
       c.lineWidth=all?.43:.21
       if(role==='recon'||role==='scout'){
         c.beginPath();c.moveTo(x-q,y);c.lineTo(x+q,y);c.moveTo(x,y-q);c.lineTo(x,y+q);c.stroke()
       }else c.strokeRect(x-q,y-q,q*2,q*2)
     }
     if(role==='rv'){
       const q=all?1.3:.8
       c.save();c.beginPath();c.moveTo(x,y-q);c.lineTo(x+q,y+q);c.lineTo(x-q,y+q);c.closePath()
       c.lineWidth=all?.4:.15;c.strokeStyle='#f5d4ff';c.stroke();c.restore()
     }
     if(duty){
       c.beginPath();c.arc(x,y,all?1.15:.69,0,Math.PI*2)
       c.strokeStyle=duty==='evacuate'?'#ffc574':'#d9aeff';c.lineWidth=all?.4:.18;c.stroke()
     }
   }
   const paused=frame.switchI.n?.sites?.some(s=>s.name===room&&s.until>time)
   if(paused){
     c.save();c.strokeStyle='#ff92ad';c.setLineDash([1.6,.92]);c.lineWidth=all?.58:.34
     c.strokeRect(.47,.47,48.06,48.06);c.restore()
   }
   if(selected){
     c.strokeStyle='#79e6bf';c.lineWidth=all?.52:.26;c.strokeRect(-.17,-.17,49.34,49.34)
   }
   const pricing=frame.switchI.n.package?.plan?.room===room
   if(pricing){
     c.strokeStyle='#ffca57';c.lineWidth=all?.55:.24;c.strokeRect(1,1,47,47)
   }
   if(frame.holders[i]>=0)dot(...tri.controllers[i],.28,ink(frame.holders[i]),'#fff',.08)
   if(all){
     const tag=owner>=0?room+' · '+(label(owner)):paused?room+' · 停損':selected?room+' · 外採':room
     c.font='bold 2.8px system-ui';c.lineWidth=.6;c.strokeStyle='#08111d';c.strokeText(tag,1,2.75)
     c.fillStyle=paused?'#ff92ad':selected?'#79e6bf':ink(owner);c.fillText(tag,1,2.75)
   }
 })
}
function metric(f,i,field){
 const s=f.scores[i],c=f.cost[i]
 if(field==='liquid')return f.ledger[i].liquid
 if(field==='score')return value(s,f.ledger[i])
 if(field==='spawn')return c.spawn
 if(field==='military')return (f.account.sides[i].raidCost||0)+(f.account.sides[i].escortCost||0)
 if(field==='home')return s.harvest-s.remoteHarvest
 return s[field]
}
function drawTrend(){
 const el=$('trend'),ctx=el.getContext('2d'),field=$('metric').value,w=el.width,h=el.height
 const frames=tri.frames
 const paths=current.roles.map((i,j)=>({color:curves[j],values:frames.map(f=>metric(f,i,field))}))
 if(field==='score')paths.push({color:'#748396',values:current.baseCurve,dash:true})
 if(field==='score')paths.push({color:'#a7327a',values:frames.map(f=>threshold(f)),dash:true})
 const peak=Math.max(1,...paths.flatMap(p=>p.values))
 const x=t=>14+(w-28)*t/current.n,y=v=>h-14-v*(h-48)/peak
 ctx.clearRect(0,0,w,h)
 ctx.lineWidth=2;ctx.strokeStyle='#d5dbe5'
 for(const v of [0,.5,1]){ctx.beginPath();ctx.moveTo(14,y(peak*v));ctx.lineTo(w-14,y(peak*v));ctx.stroke()}
 for(const p of paths){
   ctx.strokeStyle=p.color;ctx.lineWidth=4;ctx.beginPath()
   ctx.setLineDash(p.dash?[13,8]:[])
   frames.forEach((f,n)=>ctx.lineTo(x(f.tick),y(p.values[n])))
   ctx.stroke()
 }
 ctx.setLineDash([])
 ctx.beginPath();ctx.moveTo(x(time),0);ctx.lineTo(x(time),h);ctx.strokeStyle='#38446599';ctx.lineWidth=3;ctx.stroke()
 ctx.font='26px system-ui';ctx.fillStyle='#41516f';ctx.fillText(fmt(peak),16,27)
 $('chartnote').textContent=field==='score'?'灰色虛線為 V21.O 同圖總值，紫色虛線為當刻最低達標值。點走勢跳轉。':'按玩家顏色顯示所選指標。點走勢跳轉。'
}
