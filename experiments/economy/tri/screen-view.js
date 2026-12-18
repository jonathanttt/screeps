'use strict'
const $=id=>document.getElementById(id)
const color=['#58e6d0','#ff856d','#bfabff'],team=['西北','東南','東北'],unowned='#b0c2d2'
const fmt=n=>n==null?'—':Number(n).toLocaleString('en-US'),T=n=>'T'+fmt(n)
const roomLabels=['西北','北','東北','西','中央','東','西南','南','東南']
let data,baseRun,recRun,idx=30,selectedRoom=4,playing=false,timer=null
let run,frame,pin=null
const controller=j=>run.players.findIndex(p=>p.room===j)>=0?run.players.findIndex(p=>p.room===j):frame.rooms[j].holder
/*V9*/
function stack(nums){
 const total=nums.reduce((a,b)=>a+b,0)||1
 return nums.map((v,i)=>'<i style="width:'+100*v/total+'%;background:'+color[i]+'"></i>').join('')
}
const leftBoards=[],rightBoards=[]
function buildBoards(container,list,sideRun){
 sideRun.rooms.forEach((name,j)=>{
   const owner=sideRun.players.findIndex(p=>p.room===j)
   const b=document.createElement('button')
   b.type='button';b.className='room';b.title=roomLabels[j]+' '+name
   b.innerHTML='<canvas></canvas><strong></strong><em></em><span class="volume"></span><span class="bar"></span>'
   b.onclick=()=>{selectedRoom=j;render()}
   container.append(b)
   list.push({j,box:b,owner,canvas:b.children[0]})
 })
}
function paintSide(sideRun,boards,subEl){
 run=sideRun;frame=sideRun.frames[idx]
 const prev=idx>0?sideRun.frames[idx-1]:null
 subEl.textContent='東北 RCL '+frame.scores[2].rcl+' · '+frame.scores[2].alive+' 人'
 for(const b of boards){
   const j=b.j,h=controller(j),tint=color[h]||unowned
   drawBoard(b)
   const vals=[0,1,2].map(i=>frame.scores[i].byRoom[j]-(prev?.scores[i].byRoom[j]||0))
   const tot=vals.reduce((a,c)=>a+c,0)
   const [,name,tag,vol,bar]=b.box.children
   b.box.style.borderColor=j===selectedRoom?'#ffffff':h>=0?tint:'#35495b'
   name.style.color=tint
   name.textContent=sideRun.rooms[j]+(b.owner>=0?' '+team[h]:h>=0?' '+team[h]+'約':'')
   const shared=frame.contest[j].ticks-(prev?.contest[j].ticks||0)
   tag.hidden=!shared;tag.textContent=shared?'共採':''
   vol.textContent=b.owner>=0?'RCL '+frame.scores[b.owner].rcl:tot?'+'+fmt(tot):''
   vol.hidden=!vol.textContent
   bar.innerHTML=stack(vals)
 }
}
function renderTrend(){
 const key=$('metric').value,c=$('trend')
 const w=Math.max(260,c.clientWidth),h=Math.max(165,c.clientHeight),g=fit(c,w,h)
 const padL=56,padR=12,padT=10,padB=24
 const ticks=recRun.frames.map(f=>f.tick),maxT=ticks.at(-1)
 const series=[
   {vals:recRun.frames.map(f=>f.scores[2][key]),stroke:'#bfabff',dash:[],width:2.4},
   {vals:baseRun.frames.map(f=>f.scores[2][key]),stroke:'#bfabff',dash:[5,4],width:1.8},
   {vals:recRun.frames.map(f=>f.scores[1][key]),stroke:'#ff856d',dash:[],width:1.6},
   {vals:recRun.frames.map(f=>f.scores[0][key]),stroke:'#58e6d0',dash:[],width:1.6}
 ]
 const maxV=Math.ceil(Math.max(1,...series.flatMap(s=>s.vals))*1.06)
 const x=t=>padL+(w-padL-padR)*(t/maxT)
 const y=v=>padT+(h-padT-padB)*(1-v/maxV)
 g.fillStyle='#0a1621';g.fillRect(padL,padT,w-padL-padR,h-padT-padB)
 g.font='11px Consolas,monospace';g.textBaseline='middle'
 for(let k=0;k<=4;k++){
   const val=Math.round(maxV*k/4),py=y(val)
   g.fillStyle='#1f3244';g.fillRect(padL,py,w-padL-padR,1)
   g.fillStyle='#9fb4c8';g.textAlign='right'
   g.fillText(val>=1000?Math.round(val/1000)+'k':String(val),padL-6,py)
 }
 for(const t of [0,3000,6000,9000,12000,15000]){
   const px=x(t)
   g.fillStyle='#1f3244';g.fillRect(px,padT,1,h-padT-padB)
   g.fillStyle='#9fb4c8';g.textAlign=t===15000?'right':'center'
   g.fillText(t?t/1000+'k':'0',px,h-10)
 }
 for(const s of series){
   g.save();g.beginPath();g.setLineDash(s.dash);g.strokeStyle=s.stroke;g.lineWidth=s.width
   s.vals.forEach((v,i)=>i?g.lineTo(x(ticks[i]),y(v)):g.moveTo(x(ticks[i]),y(v)))
   g.stroke();g.restore()
 }
 const curX=x(recRun.frames[idx].tick)
 g.fillStyle='#ffffffaa';g.fillRect(curX,padT,1.5,h-padT-padB)
}
function render(){
 const bf=baseRun.frames[idx],rf=recRun.frames[idx]
 $('seek').value=idx
 $('tick').textContent=T(rf.tick)
 paintSide(baseRun,leftBoards,$('leftSub'))
 paintSide(recRun,rightBoards,$('rightSub'))
 const j=selectedRoom,bRoom=bf.rooms[j],rRoom=rf.rooms[j]
 const shareStr=(f)=>team.map((nm,i)=>nm+' '+fmt(f.scores[i].byRoom[j])).join(' / ')
 $('roomInspect').textContent=`選中房間 ${recRun.rooms[j]}（${roomLabels[j]}）｜原版累計採量：${shareStr(bf)}｜回收版累計採量：${shareStr(rf)}｜預約：${rRoom.holder>=0?team[rRoom.holder]+'（餘 '+fmt(rRoom.reservation)+'t）':'中立'}`
 const bn=bf.scores[2],rn=rf.scores[2]
 const upDiff=rn.upgrades-bn.upgrades,spDiff=rn.spent-bn.spent,retDiff=rn.returned-bn.returned
 $('northCards').innerHTML=[
   ['原版避戰（avoid）',bn,''],
   ['避戰 · 車隊回收（avoid-recycle）',rn,`<span class="delta-pill">${upDiff>=0?'+':''}${fmt(upDiff)}</span>`]
 ].map(([title,s,pill])=>`<article class="score" style="--c:#bfabff">
   <div class="team"><strong>${title}</strong><b>RCL ${s.rcl}</b></div>
   <div class="stats" style="margin-top:6px">
     <span>累計升級</span><b class="em">${fmt(s.upgrades)}${pill}</b>
     <span>遠礦回運</span><b>${fmt(s.returned)}</b>
     <span>生成支出</span><b>${fmt(s.spent)}</b>
     <span>在場 / 外派</span><b>${s.alive} / ${s.outside}</b>
   </div></article>`).join('')
 $('kpis').innerHTML=[
   ['東北首達 RCL 4',T(recRun.players[2].milestones.rcl4),'原版 T12,001–12,500（早 ~2,600t）'],
   ['當下升級差',(upDiff>=0?'+':'')+fmt(upDiff),'回收版 vs 原版東北'],
   ['當下省下造兵費',(spDiff<=0?'':'+')+fmt(spDiff),'消除 local-* 單向改名漏車'],
   ['外推首達 RCL 5',T(data.recycleSummary.players[2].projectedRcl5),'原版實測 T31,398（外推 T33,270）']
 ].map(([k,v,sub])=>`<div class="kpi"><span>${k}</span><strong>${v}</strong><small>${sub}</small></div>`).join('')
 renderTrend()
}
function renderHorizon(){
 const H=+$('hPick').value
 const hObj=data.horizons.find(h=>h.horizon===H)
 $('hSummary').textContent=`H = T${fmt(H)}：組內升級點排序吻合 ${hObj.withinGroupUpgradesMatch}/${hObj.withinGroupPairs}（${hObj.withinGroupUpgradesPct}%），斜率外推吻合 ${hObj.withinGroupProjectedMatch}/${hObj.withinGroupPairs}（${hObj.withinGroupProjectedPct}%），中位數絕對誤差 ${fmt(hObj.medianAbsErrorTicks)} tick，最大誤差 ${fmt(hObj.maxAbsErrorTicks)} tick。`
 $('hTable').innerHTML=hObj.rows.map(r=>{
   const err=r.errorTicks>=0?'+'+fmt(r.errorTicks):fmt(r.errorTicks)
   const tint=r.id.startsWith('3p:')?'color:#bfabff':''
   return `<tr><td style="${tint}">${r.id}</td><td>${fmt(r.upgradesAtH)}</td><td>${r.slopePerTick.toFixed(2)}</td><td>${T(r.projectedRcl5)}</td><td>${T(r.actualRcl5)}</td><td>${err}</td></tr>`
 }).join('')
 const c=$('scatter'),w=Math.max(260,c.clientWidth),h=Math.max(220,c.clientHeight),g=fit(c,w,h)
 const padL=54,padR=16,padT=14,padB=28,minV=25000,maxV=47000
 const x=v=>padL+(w-padL-padR)*((v-minV)/(maxV-minV))
 const y=v=>padT+(h-padT-padB)*(1-(v-minV)/(maxV-minV))
 g.fillStyle='#0a1621';g.fillRect(0,0,w,h)
 g.strokeStyle='#2c4358';g.lineWidth=1;g.setLineDash([4,4])
 g.beginPath();g.moveTo(x(minV),y(minV));g.lineTo(x(maxV),y(maxV));g.stroke();g.setLineDash([])
 g.font='11px Consolas,monospace';g.fillStyle='#9fb4c8'
 for(const v of [26000,31000,36000,41000,46000]){
   g.textAlign='center';g.fillText(v/1000+'k',x(v),h-10)
   g.textAlign='right';g.fillText(v/1000+'k',padL-6,y(v)+4)
 }
 for(const r of hObj.rows){
   const three=r.id.startsWith('3p:')
   circle(g,x(r.actualRcl5),y(r.projectedRcl5),three?5.2:4,three?'#bfabff':'#58e6d0','#09111a',1.2)
 }
}
function stop(){clearInterval(timer);timer=null;playing=false;$('play').textContent=idx===recRun.frames.length-1?'↻ 重播':'▶ 播放'}
function boot(payload){
 data=payload;baseRun=payload.baseline;recRun=payload.recycle
 $('seek').max=recRun.frames.length-1
 buildBoards($('roomsLeft'),leftBoards,baseRun)
 buildBoards($('roomsRight'),rightBoards,recRun)
 const milestones=[
   [0,'開局 T1'],
   [8,'東北首約 T4,041'],
   [9,'東南占中 T4,481'],
   [16,'原版爆兵 89 人 T8,000'],
   [19,'回收版升 RCL 4 T9,651'],
   [25,'原版升 RCL 4 T12,500'],
   [30,'快篩終點 T15,000']
 ]
 for(const [i,label] of milestones){
   const btn=document.createElement('button')
   btn.type='button';btn.textContent=label
   btn.onclick=()=>{stop();idx=i;render()}
   $('events').append(btn)
 }
 const p=payload.plan
 $('planTable').innerHTML=[
   ['TRIAD.md 全矩陣',1,56,'50,000','~40.0 分','~12 小時 40 分'],
   ['第一階段無頭快篩（--screen）',p.stage1Cost.seeds,p.stage1Cost.games,'15,000','實測 10.8 分','~'+p.stage1Cost.parallelMinutes+' 分（快 '+p.speedupVsNaive56+'×）'],
   ['第二階段完賽回放驗證','勝出組','2–4','50,000','~40.0 分','~40–80 分']
 ].map(r=>'<tr>'+r.map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')
 $('planCmd').textContent=p.stage1.slice(0,5).map(g=>g.cmd).join('\n')
 $('foot').textContent=`核對雜湊：回收版 T15,000 trace ${recRun.trace.slice(0,16)}…（Screeps ${recRun.engine} / processor ${recRun.processor}，實測速率 ${recRun.rate} tick/s）。`
 $('status').innerHTML=`實測速率 <b>${recRun.rate} tick/s</b> · 單場 10.8 分`
 $('play').onclick=()=>{
   if(playing){stop();return}
   if(idx>=recRun.frames.length-1)idx=0
   playing=true;$('play').textContent='Ⅱ 暫停'
   timer=setInterval(()=>{idx++;render();if(idx>=recRun.frames.length-1)stop()},1000/+$('speed').value)
 }
 $('previous').onclick=()=>{stop();idx=Math.max(0,idx-1);render()}
 $('next').onclick=()=>{stop();idx=Math.min(recRun.frames.length-1,idx+1);render()}
 $('end').onclick=()=>{stop();idx=recRun.frames.length-1;render()}
 $('seek').oninput=e=>{stop();idx=+e.target.value;render()}
 $('metric').onchange=()=>renderTrend()
 $('hPick').onchange=()=>renderHorizon()
 $('trend').onclick=e=>{
   const rect=$('trend').getBoundingClientRect()
   const ratio=Math.max(0,Math.min(1,(e.clientX-rect.left-56)/Math.max(1,rect.width-68)))
   stop();idx=Math.round(ratio*(recRun.frames.length-1));render()
 }
 window.addEventListener('resize',()=>{render();renderHorizon()})
 render();renderHorizon()
}
;(async()=>{
 const bytes=Uint8Array.from(atob($('record').textContent.trim()),c=>c.charCodeAt(0))
 const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
 boot(JSON.parse(await new Response(stream).text()))
})()
