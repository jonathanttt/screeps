// Shared-tick playback. No interpolated creeps, trails or deliveries.
// Read maps from the same payload used by the single-match inspector.
let wallPause=()=>{}
const loaded=new Map()
async function readRecord(record){
  if(!loaded.has(record.id)){
    loaded.set(record.id,(async()=>{
      const binary=atob(window.ECO.gzip[record.id])
      const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0))
      const obj=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
      if(obj.id!==record.id||!obj.frames?.length)throw Error('Data mismatch')
      return obj
    })())
  }
  try{return await loaded.get(record.id)}
  catch(err){loaded.delete(record.id);throw err}
}
async function wall(){
  const holder=$('wallGrid'),range=$('wallTime'),toggle=$('wallPlay'),common=window.ECO.horizon
  let t=0,anim=0,start=0,stamp=0,pos=0,layer=null,cellWidth=0,lastPaint=-1
  const data=[]
  for(const r of runs){
    const record=await readRecord(r)
    const index=new Map(record.frames.map(f=>[f.tick,f]))
    data.push({record,index})
  }
  const times=data[0].record.frames.map(f=>f.tick).filter(t=>t<=common&&data.every(a=>a.index.has(t)))
  if(!times.length)throw Error('No simultaneous samples')
  range.max=times.length-1
  const reference=data[0].record
  function baseMap(size){
    const cv=document.createElement('canvas'),g=fit(cv,size,size),step=size/3,s=step/50
    for(let j=0;j<9;j++){
      const ox=step*(j%3),oy=step*Math.floor(j/3)
      const terrain=reference.terrain[j]
      g.fillStyle='#091826';g.fillRect(ox,oy,step,step)
      for(let q=0;q<2500;q++){
        const kind=terrain[q]
        if(kind==='0')continue
        g.fillStyle=kind==='2'?'#213d38':'#2a3e50'
        g.fillRect(ox+q%50*s,oy+Math.floor(q/50)*s,s+.32,s+.32)
      }
      g.strokeStyle='#53677a';g.lineWidth=.85;g.strokeRect(ox+.5,oy+.5,step-1,step-1)
      g.strokeStyle='#baa5ef';g.lineWidth=1
      for(const [x,y] of reference.coords[j]){
        const a=ox+(x+.5)*s,b=oy+(y+.5)*s
        g.beginPath();g.moveTo(a,b-2.2);g.lineTo(a+2.2,b);g.lineTo(a,b+2.2);g.lineTo(a-2.2,b);g.closePath();g.stroke()
      }
    }
    return cv
  }
  function drawMap(cv,f){
    const w=cv.clientWidth
    if(!w)return
    if(w!==cellWidth||!layer){layer=baseMap(w);cellWidth=w}
    const g=fit(cv,w,w),step=w/3,s=step/50
    g.drawImage(layer,0,0,w,w)
    for(let j=0;j<9;j++){
      const room=f.rooms[j],owner=j===0?0:j===8?1:room.holder
      const ox=step*(j%3),oy=step*Math.floor(j/3)
      if($('wallLayer').value==='area'){
        const yields=f.scores.map((a,side)=>reference.players[side].room===j?a.harvested-a.remoteHarvest:(a.byRoom[reference.rooms[j]]||0))
        const total=yields[0]+yields[1]
        if(!total)continue
        g.fillStyle='#0a1522bd';g.fillRect(ox+1,oy+1,step-2,step-2)
        const size=Math.max(9,Math.min(13,step*.19))
        for(let side=0;side<2;side++)if(yields[side]){
          const w=(step-4)*yields[side]/total
          g.fillStyle=color[side]
          g.fillRect(side?ox+step-2-w:ox+2,oy+step-7,w,5)
          g.font='bold '+size+'px Consolas,monospace'
          g.textAlign='center';g.textBaseline='middle'
          const label=yields[side]<1000?String(yields[side]):(yields[side]/1000).toFixed(1)+'k'
          const dy=yields[1-side]?(side?1:-1)*size*.75:0
          g.fillText(label,ox+step/2,oy+step/2+dy,step-4)
        }
        continue
      }
      if(owner>=0){
        g.fillStyle=color[owner]+'12';g.fillRect(ox+1,oy+1,step-2,step-2)
        g.lineWidth=1.5;g.strokeStyle=color[owner];g.strokeRect(ox+1.3,oy+1.3,step-2.6,step-2.6)
      }
      for(const side of [0,1]){
        g.beginPath()
        for(const [x,y,u,v,i] of room.trails)if(i===side){
          g.moveTo(ox+(x+.5)*s,oy+(y+.5)*s)
          g.lineTo(ox+(u+.5)*s,oy+(v+.5)*s)
        }
        g.strokeStyle=color[side]+'ad';g.lineWidth=1.3;g.stroke()
      }
      for(const [,x,y,e,i] of room.dots){
        circle(g,ox+(x+.5)*s,oy+(y+.5)*s,e>0?1.95:1.55,color[i],'#041420',.45)
        if(e>0)circle(g,ox+(x+.5)*s,oy+(y+.5)*s,.8,'white')
      }
    }
  }
  const tiles=data.map(({record,index})=>{
    const box=by('div',null,'macro-tile')
    const head=button('',()=>{stop();request(record,t,true)})
    head.className='macro-top'
    const name=by('strong',rule(record)),info=by('span'),link=by('em','單場 ↗')
    head.append(name,info,link)
    const plate=by('div',null,'macro-plate')
    const cv=by('canvas')
    cv.setAttribute('aria-label',rule(record)+'實測九房地圖')
    const action=button('',()=>{stop();request(record,t,true)})
    action.className='macro-map';action.setAttribute('aria-label','在同一時間放大'+rule(record));action.append(cv)
    const numbers=by('div',null,'macro-numbers')
    const entries=team.map((name,i)=>{
      const el=by('div',null,'macro-side '+sides[i]),rcl=by('strong'),line=by('div',null,'macro-line')
      const bar=by('i'),value=by('b'),returned=by('span'),units=by('small')
      line.append(bar)
      el.append(rcl,line,value,returned,units);numbers.append(el)
      return {el,rcl,bar,value,returned,units}
    })
    plate.append(action,numbers)
    box.append(head,plate);holder.append(box)
    return {cv,info,entries,record,index}
  })
  function closest(v){
    let lo=0,hi=times.length-1
    while(lo<hi){const m=(lo+hi)>>1;if(times[m]<v)lo=m+1;else hi=m}
    return lo>0&&v-times[lo-1]<times[lo]-v?lo-1:lo
  }
  function paint(i,force=false){
    if(i===lastPaint&&!force)return
    lastPaint=pos=i;t=times[i]
    range.value=i
    range.setAttribute('aria-valuetext','T'+fmt(t))
    $('wallClock').textContent='T'+fmt(t)+' / '+fmt(common)
    const prev=t>1000?times[closest(t-1000)]:0
    for(const tile of tiles){
      const f=tile.index.get(t),base=prev?tile.index.get(prev):null
      drawMap(tile.cv,f)
      const central=f.rooms[4].holder
      const count=[0,0]
      for(const [j,r] of f.rooms.entries())for(const d of r.dots)if(j!==tile.record.players[d[4]].room)count[d[4]]++
      const switched=f.scores.some(s=>s.decision?.switchTick)
      const status=central>=0?team[central]+'預約中央':switched?'已轉往鄰房':tile.record.mode==='open'?'各採鄰房':'中央未預約'
      tile.info.textContent=status
      tile.info.className=central>=0?sides[central]:''
      for(const [n,row] of tile.entries.entries()){
        const s=f.scores[n],amount=s.returned-(base?.scores[n].returned||0)
        const stalled=t>=2000&&s.returned>0&&amount===0
        row.el.classList.toggle('empty',stalled)
        row.rcl.textContent=team[n]+'  RCL '+s.rcl
        row.bar.style.width=Math.min(100,100*s.upgrades/585200)+'%'
        row.value.textContent=fmt(s.upgrades)+' 點'
        row.returned.textContent=stalled?'回運 0 · 中斷':'回運 '+fmt(amount)
        row.units.textContent=$('wallLayer').value==='area'?'遠礦 '+Object.values(s.byRoom).filter(n=>n>0).length+' 房':'外派 '+count[n]+' 隻'
      }
    }
    const from=Math.max(1,prev+1)
    $('wallNote').textContent=$('wallLayer').value==='area'?'數字為各房累計採量，k 代表千能源。下方色條為兩隊在該房的累計採量占比。曾開採後撤出的房間仍會顯示。':'回運統計 T'+fmt(from)+'–'+fmt(t)+'。黃色表示曾經回運、這段期間卻為零。房間外框顯示控制權，外派包含偵察與運輸。進度條以 RCL 5 為終點。'
    for(const b of $('wallSteps').children)b.setAttribute('aria-pressed',+b.dataset.tick===t)
  }
  function stop(){
    cancelAnimationFrame(anim);anim=0
    toggle.textContent=pos===times.length-1?'同步重播':'同步播放'
  }
  wallPause=stop
  function advance(now){
    start+=Math.min(now-stamp,300)*Number($('wallSpeed').value)/1000
    stamp=now
    paint(closest(start))
    if(start>=common)stop()
    else anim=requestAnimationFrame(advance)
  }
  function jumpTo(tick){stop();paint(closest(tick));stop()}
  toggle.onclick=()=>{
    if(anim){stop();return}
    pause()
    if(pos===times.length-1)paint(0)
    start=t;stamp=performance.now()
    toggle.textContent='同步暫停'
    anim=requestAnimationFrame(advance)
  }
  range.oninput=()=>jumpTo(times[+range.value])
  $('wallLayer').onchange=()=>paint(pos,true)
  for(const [name,tick] of [['開局',1],['轉場',2000],['爭奪中央',5500],['T10k',10000],['T20k',20000],['T30k',30000],['T40k',40000],['T50k',50000]]){
    if(tick>common)continue
    const b=button(name,()=>jumpTo(tick));b.dataset.tick=times[closest(tick)]
    $('wallSteps').append(b)
  }
  window.addEventListener('resize',()=>paint(pos,true))
  range.disabled=toggle.disabled=false
  jumpTo(Math.min(10000,common))
}
