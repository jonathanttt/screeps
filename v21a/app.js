'use strict'
const $=id=>document.getElementById(id)
const num=n=>n==null?'—':Number(n).toLocaleString('en-US',{maximumFractionDigits:2})
const opts=(k,s)=>'<option value="'+k+'">'+s+'</option>'
const table=(keys,rows)=>'<table><thead><tr>'+keys.map(k=>'<th>'+k+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(q=>'<td>'+q+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const stats=q=>'<div class="stats">'+q.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div>'
const scene={
 still:['北礦 · 原地停留','近戰者從 T121 起停在北礦，距車隊仍有一段距離。對照立即撤線和先觀察。',121],
 leaving:['北礦 · 轉身離開','同一名近戰者向西離開。留意相對位置和車隊實際卸貨。',125],
 chasing:['北礦 · 追擊車隊','同一名近戰者主動追最近的車，進入攻擊距離就出手。',125],
 border:['北線出現武裝單位','第 121 tick 在北礦加入一隻有攻擊能力、沒有主動出手的外來單位，存活約 180 tick。觀察何時停線和重開。',121],
 visitor:['主房有過客','同一時間在主房放入只有 MOVE 的過客。觀察是否誤判需要戰時撤離。',121],
 downgrade:['RCL 4 降回 3','控制器只剩一個 tick，短暫禁止升級。官方引擎執行降級後，AI 記得過去最高等級。',2],
 north:['正常 RCL 3','以同一批單位和 121,500 進度起跑，沒有降級歷史。可對照上一場。',2],
 invasion:['半座塔遭入侵','依舊入侵快照重建北口攻擊，塔蓋到一半，安全模式不可用。',1],
 protected:['半座塔可啟用保護','同一波攻擊，提供安全模式次數，追蹤保護期內的生產與施工。',20],
 towers:['雙塔已就緒','兩座塔各 250 能源，沒有可用的安全模式。看防守和恢復派工的時間差。',5],
 restart:['全滅後復產','人口歸零、Extension 清空，Spawn 留 300 能源。先孵化誰？',1],
 sprint:['保護期足夠衝級','RCL 4 還差 50 點，1 座塔，倉庫 18,000，初始保護約 2,500 tick。追到第二塔進場。',1],
 short:['保護只剩 60 tick','同一批入侵者和資產，只有初始保護時間縮短。升級後仍依引擎規則處理安全模式。',1],
 savings:['倉庫低存量','雙塔安全，倉庫只有 250 能源。這也是分段規劃的起點。',1000],
 solvent:['倉庫有餘額','與低存量組相同，但倉庫改為 8,000 能源。',1000],
 opening:['從 RCL 1 開局','雙礦房由空白主房和一座 Spawn 開始。',500],
 single:['換房單礦開局','相同程式另綁定 E52N15，改用單礦地形。',500]}
const labels={economy:'日常經營',expand:'擴張外採',reserve:'保全儲備',sprint:'衝刺科技',emergency:'緊急應變',rebuild:'重建產線',recover:'降級復原'}
const phases={peace:'平時',protected:'安全模式',evacuate:'撤離',restart:'復產',clearance:'確認安全',recall:'召回'}
const colors={economy:'#79e6bf',expand:'#7ebefa',reserve:'#f0c46a',sprint:'#c7a3ff',emergency:'#ff857b',rebuild:'#ffad77',recover:'#6ae0e8'}
const actions={open:'允許派外',hold:'暫停外採增員',recall:'召回外勤',income:'維持收入',invest:'評估外採',upgrade:'持續升級',reserve:'補儲備',evacuate:'平民撤離',defend:'塔防',restart:'保留復產',miner:'補礦工',hauler:'補運力',regain:'恢復等級',repair:'修復',tech:'升級解鎖',activate:'建塔補能'}
const taskNames={supply:'採運',controller:'控制器',scout:'偵察',extension:'擴容',remote:'外礦',tower:'塔防',storage:'倉儲'}
const taskState={...actions,active:'運作',restart:'復產',sprint:'衝級',paused:'暫停',waiting:'等待',building:'待建或施工',locked:'降級鎖定',ready:'就緒',saving:'存款',refill:'補能'}
const why=(d,f)=>{
 const m=d.metrics
 const reasons={
  attack:'主房有 '+m.threats+' 隻武裝威脅且未受保護。戰時模組先接管撤離，停止一般孵化與擴張。',
  clearance:'攻擊者剛離開，先等確認期結束，再讓平民回來。',
  broken:'原有採運鏈缺礦工或搬運車，縮減升級招募，先把基本產線接回來。',
  restart:'戰時模組正在補齊最低生產人力。現有單位和孵化池決定誰先上工。',
  downgrade:'過去到過 RCL '+d.peak+'，現在低於紀錄。先恢復原等級，暫停外採增員。',
  window:'下一級能增加塔位，尚差 '+num(m.gap)+' 點。估計升級、施工及補能需 '+num(m.ready)+' tick，保護還有 '+num(m.eta)+' tick，預算也足夠。',
  protected:'本房有威脅，仍受安全模式保護。衝刺條件未全部成立，先保住防線和收入。',
  cooldown:'主房警報剛解除，保留 300 tick 緩衝，避免反覆派車又撤回。',
  route:'目前外採路線上看到 '+m.route+' 隻武裝單位。暫停追加人車，外採模組另行排除危險路線。',
  loss:'同一外礦連續兩個 500 tick 時窗未賺回新增開支，暫緩追加人力。',
  cash:'收入預估轉負，扣掉接班和防守需要後餘額偏低。先恢復庫存。',
  watch:'鄰房有武裝單位或尚在觀察期。主房沒有遭攻擊，保留偵察和其他安全路線。',
  trial:'主房採運已到位，有近期可達礦線。先試運並確認實際卸貨，之後才考慮預約。',
  profit:'外礦已有交貨紀錄，路線仍可用。繼續評估派工和預約的回報，交貨本身不保證淨利。',
  survey:'還沒有可用的外採目標。優先啟動主礦、補給與偵察。',
  normal:'目前沒有更高優先的風險或可立即投資的礦線。照常分配主房能源。'
 }
 return (reasons[d.reason]||d.reason)+(m.visitors?' 偵測到 '+m.visitors+' 名非戰鬥過客。':'')
}
let data,current,tri,tab,token=0,time=1,end=1,playId=0
const loaded=new Map()
async function read(meta){
 if(loaded.has(meta.file))return loaded.get(meta.file)
 const resp=await fetch(meta.file)
 if(!resp.ok)throw Error('HTTP '+resp.status)
 const buf=await resp.arrayBuffer()
 const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!==meta.sha)throw Error('回放校驗失敗')
 const json=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(loaded.size>4)loaded.clear()
 loaded.set(meta.file,json)
 return json
}
const palette=['#ffc574','#78e8bf','#87baff']
const tiles=new Map()
function floor(m){
 if(tiles.has(m.terrain))return tiles.get(m.terrain)
 const el=document.createElement('canvas');el.width=el.height=800
 const c=el.getContext('2d')
 c.fillStyle='#192f3c';c.fillRect(0,0,800,800)
 for(let k=0;k<2500;k++){
  const t=Number(m.terrain[k])
  c.fillStyle=t&1?'#09131c':t&2?'#394933':'#1d3542'
  c.fillRect(k%50*16,Math.floor(k/50)*16,t&1?16:15,t&1?16:15)
 }
 c.fillStyle='#09131c'
 for(const [x,y] of m.walls||[])c.fillRect(x*16,y*16,16,16)
 if(tiles.size>40)tiles.clear()
 tiles.set(m.terrain,el)
 return el
}
function render(el,maps,focus,units,buildings,world=false){
 const c=el.getContext('2d'),width=el.width
 c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,width,width)
 const dot=(x,y,r,col,line='#0a1018',w=.1)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=col;c.fill();c.lineWidth=w;c.strokeStyle=line;c.stroke()}
 const all=focus<0,unit=all?(width/3-4)/50:width/50
 maps.forEach((m,i)=>{
  if(!all&&focus!==i)return
  c.setTransform(unit,0,0,unit,all?(i%3)*width/3+2:0,all?Math.floor(i/3)*width/3+2:0)
  c.drawImage(floor(m),0,0,50,50)
  c.translate(.5,.5)
  if(m.controller){
   c.save();c.translate(...m.controller);c.rotate(Math.PI/4);c.fillStyle='#d3aeff';c.fillRect(-.6,-.6,1.2,1.2);c.restore()
  }
  c.fillStyle='#ffd066'
  for(const [x,y] of m.sources)c.fillRect(x-.54,y-.54,1.08,1.08)
  for(const [j,x,y,k,n,total] of buildings){
   if(j!==i)continue
   const paint=world?palette[n]||'#becdd6':'#76e6c1'
   if(k==='road'){c.fillStyle='#acb8bc';c.fillRect(x-.4,y-.4,.8,.8)}
   else if(total){c.strokeStyle='#ffc67c';c.lineWidth=.12;c.strokeRect(x-.52,y-.52,1.04,1.04);c.fillStyle='#f9bf64';c.fillRect(x-.5,y+.6,n/total,.12)}
   else if(k==='tower'){c.fillStyle='#ebf4ff';c.beginPath();c.moveTo(x,y-.8);c.lineTo(x+.7,y+.6);c.lineTo(x-.7,y+.6);c.fill();dot(x,y+.16,.24,n?'#ffbc44':'#373842')}
   else if(k==='storage'){c.fillStyle='#ffe2ae';c.fillRect(x-.65,y-.65,1.3,1.3);c.fillStyle='#4b3923';c.fillRect(x-.35,y-.35,.7,.7)}
   else if(k==='spawn'){dot(x,y,1,'#0b1624',paint,.25);dot(x,y,.52,paint)}
   else dot(x,y,.39,n&&!world?'#ffe07f':'#182130',paint)
  }
  for(const [owner,j,x,y,k,cargo] of units){
   if(j!==i)continue
   const color=world?palette[owner]:owner===0?'#75ebbf':'#ff766e'
   dot(x,y,all?.62:owner&&!world?.56:.43,color)
   if(cargo&&!all)dot(x,y,.18,'#fff8e3',color,.02)
  }
  if(all){c.font='bold 2.1px system-ui';c.fillStyle='#d5e4f1';c.fillText(m.name,1,2.3)}
 })
}
function nearest(frames){
 let lo=0,hi=frames.length
 while(hi-lo>1){const m=(hi+lo)>>1;if((frames[m].t??frames[m].tick)<=time)lo=m;else hi=m}
 return frames[lo]
}
function drawRace(){
 const a=nearest(current.a),c=nearest(current.c),side=$('view').value
 const f=side==='a'?a:c,d=f.decision,idx=+$('room').value
 render($('map'),current.maps,idx,f.units.map(u=>[Number(['enemy','visitor'].includes(u[3])),...u]),f.structures.map(q=>[0,...q]))
 const q=f.s,test=data.cases[$('scene').value].test
 let info='<div class="top"><b>'+(test?(side==='a'?'攔截判斷':'V21.A'):d?'V21.A':'V18.C')+'　T'+num(f.t)+'</b><span>RCL '+q.rcl+'　'+current.maps[idx].name+'</span></div>'
 if(d){
  const m=d.metrics
  info+='<h2 style="color:'+colors[d.mode]+'">'+labels[d.mode]+'</h2><p>'+why(d,f)+'</p>'
  if(f.intercept&&f.intercept.state!=='clear'){
    const ip=f.intercept
    info+='<p class="yellow">'+({watch:'持續觀察',away:'距離拉開',near:'距離過近，撤線',route:'前路會被攔截，撤線',closing:'正在接近，撤線',hard:'高風險，撤線'}[ip.state]||ip.state)+'</p>'
    if(ip.range!=null){
      const delta=ip.closing==null?'剛出現':ip.closing>0?'縮短 '+ip.closing+' 格':ip.closing<0?'拉開 '+(-ip.closing)+' 格':'距離持平'
      info+='<p>敵人離'+(ip.role==='rm'?'礦工':'運輸車')+' '+num(ip.range)+' 格，'+delta+'。依目前疲勞估算，敵方還需等 '+num(ip.enemyDelay)+' tick 才能移動，我方需等 '+num(ip.fatigue)+' tick。</p>'
    }
  }
  info+=stats([['本房威脅',m.threats],['鄰房武裝',m.nearby],['歷史最高','RCL '+d.peak],['可用能源',num(m.stock)],['預估淨入／t',num(m.net)],['即將接班成本',num(m.replace)]])
  info+='<h3>本 tick 的優先順序</h3><div>'+d.priority.map(k=>actions[k]).join(' → ')+'</div><p class="note">'+actions[d.remote]+'　·　升級招募上限 '+d.workCap+' WORK　·　儲備目標 '+num(d.buffer)+'</p>'
  info+='<div class="todo">'+Object.entries(f.orders).map(([k,v])=>'<span>'+taskNames[k]+' · '+taskState[v]+'</span>').join('')+'</div>'
 }else info+='<h2>'+phases[f.war]+'</h2><p>V18.C 沿用原有戰時模組，沒有 V21.A 的模式和預算紀錄。下列數字來自引擎結算。</p>'+stats([['人口',q.alive],['在外',q.away],['孵化池',q.pool],['塔能',q.loaded],['入庫',q.deposit],['提領',q.withdraw]])
 info+='<p class="note">場上 '+q.alive+' 隻，外房 '+q.away+' 隻。'+q.towers+' 座塔共 '+num(q.loaded)+' 能源。'+(f.target?'外採目標 '+f.target+'。':'')+'</p>'
 $('why').innerHTML=info
 $('compare').innerHTML=table(['策略','升級點','主礦採收','外採卸貨','孵化花費','庫存','建造','塔補能','陣亡'],[c,a].map(({s},i)=>[test?(i?'攔截判斷':'V21.A'):i?'V21.A':'V18.C',...[s.upgrades,s.harvest,s.remoteTransfer,s.spent,s.vault,s.build,s.refill,s.lost].map(num)]))
}
function drawTri(){
 const f=nearest(tri.frames),maps=tri.rooms.map((name,i)=>({name,terrain:tri.terrain[i],sources:tri.coords[i],controller:tri.controllers[i]}))
 const objects=f.structures.concat(tri.players.map(({spawn,room},i)=>[room,...spawn,'spawn',i]))
 render($('world'),maps,+$('zoom').value,f.creeps,objects,true)
 $('ranking').innerHTML='<div class="top">T'+num(f.tick)+'　<small>局內累積</small></div>'+tri.players.map((p,i)=>{
   const s=f.scores[i]
   return '<div class="side"><div class="top"><b style="color:'+palette[i]+'">'+p.version+'</b><small>'+tri.rooms[p.room]+'　RCL '+s.rcl+'</small></div>'+stats([['升級',num(s.upgrades)],['人口',s.alive],['主採',num(s.harvest-s.remoteHarvest)],['外採',num(s.remoteHarvest)],['回運',num(s.returned)],['攻擊事件',s.attacks]])+(p.version==='V21.A'?'<small>模式　'+(labels[s.mode]||'—')+'</small>':'')+'</div>'
 }).join('')
}
const button=(t,label)=>'<button data-jump="'+t+'">'+label+'</button>'
function raceTable(){
 const ids=Object.keys(scene).filter(k=>data.cases[k]&&!data.cases[k].test)
 const both=(q,k)=>num(q.c[k])+' → '+num(q.a[k])
 $('summary').innerHTML=table(['情境','時長','升級點數','外採卸貨','陣亡','終局儲備'],ids.map(k=>{
  const q=data.cases[k]
  return ['<button data-id="'+k+'">'+scene[k][0]+' ↗</button>',num(q.n),...['upgrades','remoteTransfer','lost','vault'].map(key=>both(q,key))]
 }))
 const r=data.cases
 $('take').textContent='各格為 V18.C → V21.A。'+ids.filter(k=>r[k].a.upgrades>r[k].c.upgrades).length+' 場升級點增加，'+ids.filter(k=>r[k].a.upgrades<r[k].c.upgrades).length+' 場下降。時長、起始資產和測試目的不同，不合併計算勝率。'
 const tests=['still','leaving','chasing'].filter(k=>r[k])
 $('patrol').innerHTML=table(['近戰對手','外採卸貨','外採量','受傷量','損失單位'],tests.map(k=>['<button data-id="'+k+'">'+scene[k][0]+'</button>',...['remoteTransfer','awayHarvest','damage','lost'].map(key=>both(r[k],key))]))
}
function triTable(){
 const round=data.rounds[+$('round').value]
 const group=data.rounds.filter(r=>r.group===round.group)
 $('bump').innerHTML=table(['本局雙方','首次同房','同房 tick','三格內','同房外採','同礦採收'],round.pairs.map(x=>[round.players[x.a].version+' × '+round.players[x.b].version,...[x.first,x.roomTicks,x.nearTicks,x.mineTicks,x.sameTicks].map(num)]))
 const name=round.group==='tri'?'角落地圖':'中央壓力圖'
 const rows=['V18.C','V21.A','V10'].map(v=>{
  const p=group.map(r=>r.players.find(x=>x.version===v).stats)
  const sum=k=>p.reduce((s,x)=>s+x[k],0)
  return [v,...p.map(x=>x.upgrades),sum('upgrades'),sum('harvest')-sum('remoteHarvest'),sum('remoteHarvest'),sum('returned'),sum('attacks')]
 })
 $('triverdict').textContent=name+'，三局合計 V21.A 相對 V18.C 的升級量變化 '+((rows[1][4]/rows[0][4]-1)*100).toFixed(1)+'%。V10 會先規劃鄰房可達路線，兩個通用版要自己偵察，還要等 RCL 2 及容量達 450。'
 $('three').innerHTML=table(['策略','第 1 局','第 2 局','第 3 局','總升級','總主採','總外採','總回運','攻擊'],rows.map(([v,...ns])=>[v,...ns.map(num)]))
}
function score(){
 const key=$('objective').value
 const seq=data.schedules
 const name=k=>k==='A'?'V21.A 自動':[...k].map(q=>q==='S'?'儲':'投').join(' → ')
 const value=s=>key==='balance'?s.upgrades+s.vault+s.pool:s[key]
 const list=seq.filter(r=>r.code!=='A').sort((a,b)=>value(b.slices[2])-value(a.slices[2])||a.code.localeCompare(b.code))
 const actual=seq.find(r=>r.code==='A')
 let path=''
 for(let i=0;i<3;i++){
   const test=q=>value(list.find(r=>r.code.startsWith(path+q)).slices[i])
   path+=test('G')>=test('S')?'G':'S'
 }
 const g=list.find(r=>r.code===path),b=list[0]
 $('winner').innerHTML='<div class="top">逐段選擇　'+name(g.code)+'<b>'+num(value(g.slices[2]))+'</b></div><div class="top mint">整段最佳　'+name(b.code)+'<b>'+num(value(b.slices[2]))+'</b></div><p>整段規劃相差 '+num(value(b.slices[2])-value(g.slices[2]))+' 分。同一批回放改變評分方式，最好的順序也可能改變。</p>'
 $('grid').innerHTML=table(['順序','T1,000','T2,000','T3,000','終局升級','倉庫','孵化池'],[...list,actual].map(q=>['<span class="'+(q===b?'mint':q===g?'yellow':'')+'">'+name(q.code)+'</span>',...q.slices.map(s=>num(value(s))),...[q.slices[2].upgrades,q.slices[2].vault,q.slices[2].pool].map(num)]))
}
function pause(){
 if(playId)cancelAnimationFrame(playId)
 playId=0
 if($('play'))$('play').textContent='播放'
}
function hash(){
 return '#'+(tab==='search'?'search':tab==='tri'?['tri',$('round').value,Math.floor(time),$('zoom').value].join('/'):['race',$('scene').value,Math.floor(time),$('room').value,$('view').value].join('/'))
}
function draw(){
 if(tab==='search')return
 $('clock').textContent='T'+num(Math.floor(time))+' / '+num(end)
 $('slider').value=time
 if(tab==='race')drawRace();else drawTri()
}
function seek(t){pause();time=Math.max(1,Math.min(+t||1,end));draw();history.replaceState(null,'',hash())}
function player(t,changes){
 $('rplay').innerHTML=$('tplay').innerHTML=''
 const el=$(tab==='race'?'rplay':'tplay')
 el.innerHTML=(changes?'<div class="track">'+changes.map((o,i)=>'<button data-jump="'+o.t+'" title="'+labels[o.mode]+' T'+o.t+'" aria-label="'+labels[o.mode]+' T'+o.t+'" style="flex:'+((changes[i+1]?.t||end+1)-o.t)+';background:'+colors[o.mode]+'"></button>').join('')+'</div>':'')+'<div class="player"><button id="play" class="primary">播放</button><output id="clock"></output><input id="slider" aria-label="時間軸" type="range" min="1" max="'+end+'"><select id="speed" aria-label="速度"><option value="10">10 t/s</option><option value="50">50 t/s</option><option selected value="150">150 t/s</option><option value="500">500 t/s</option></select></div>'
 $('slider').oninput=()=>seek($('slider').value)
 $('play').onclick=()=>{
   if(playId){seek(time);return}
   if(time>=end)time=1
   $('play').textContent='暫停'
   let last=performance.now()
   function step(now){
    if(now-last>35){time=Math.min(end,time+Number($('speed').value)*Math.min(250,now-last)/1000);last=now;draw()}
    if(time>=end)seek(end);else playId=requestAnimationFrame(step)
   }
   playId=requestAnimationFrame(step)
 }
 seek(t)
}
function fail(e){$('error').textContent='回放載入失敗。請重新整理或使用新版瀏覽器。'+e.message}
async function open(page,key,t,focus,view){
 pause()
 const n=++token
 tab=['search','tri'].includes(page)?page:'race'
 for(const b of document.querySelectorAll('[data-tab]')){
   b.setAttribute('aria-selected',String(b.dataset.tab===tab))
   $(b.dataset.tab).hidden=b.dataset.tab!==tab
 }
 $('error').textContent=''
 if(tab==='search'){score();history.replaceState(null,'',hash());return}
 document.body.setAttribute('aria-busy','true')
 try{
 if(tab==='race'){
   const id=Object.hasOwn(data.cases,key)?key:'downgrade',meta=data.cases[id]
   $('scene').value=id
   const game=await read(meta)
   if(n!==token)return
   current=game;end=meta.n
   $('view').innerHTML=meta.test?opts('a','攔截判斷')+opts('c','V21.A 原版'):opts('a','V21.A')+opts('c','V18.C')
   $('view').value=view==='c'?'c':'a'
   $('context').textContent=scene[id][1]
   $('finding').textContent=({
    downgrade:'同樣從 RCL 3 的 121,500 點開始追趕，V21.A 記得降級，T697 恢復 RCL 4，V18.C 在 T812 恢復。到 T2,400，V21.A 總升級點卻少了 7,878。',
    north:'這一局沒有降級紀錄。V21.A 直接試運外礦，T798 到 RCL 4，之後升級落後。比較「RCL 4 降回 3」可看歷史如何影響決策。',
    sprint:'兩版都在 T7 升級。V21.A 第二塔 T1,766 完工，T1,780 的快照已有能源，趕在保護到期前。起初估計 1,123 tick，明顯低估。V18.C 在 T2,460 完工。這是整套策略對照，無法只歸功於衝刺。',
    short:'兩版仍在 T7 升級。初始保護不足時，V21.A 優先留存，仍允許現有部隊工作。升級取得的額外保護次數也會影響結果。',
    protected:'兩版零陣亡。V21.A 的升級點數較少，主因仍須拆測。安全模式期間停派新外勤可能太保守。',
    restart:'V21.A 首採 T18，首次恢復升級 T745。這時候目標是先恢復最低收入。',
    invasion:'兩版都損失五隻，V21.A 沒有再降低這一波的損失。',
    savings:'別只看入庫量。倉庫從 250 增到 1,702，實際入庫 7,752，但同時也提領了 6,300。',
    border:'本組用原版保守判斷。北線 T121 看見武裝者後停止追加人車，接著重新評估其他安全路線。',
    visitor:'只有 MOVE 的過客沒有觸發主房戰時撤離。'
   })[id]||''
   $('room').innerHTML=current.maps.map((m,i)=>opts(i,m.name+(i===0?' 主房':''))).join('')
   $('room').value=current.maps[focus]?focus:meta.test||id==='border'?1:0
   const changes=current.timeline.filter((o,i,a)=>!i||o.mode!==a[i-1].mode)
   $('marks').innerHTML=button(1,'開局')+changes.filter((o,i)=>i>0&&o.mode!==changes[i-1].mode).slice(0,12).map(o=>button(o.t,'T'+o.t+' '+labels[o.mode])).join('')+(meta.test?button(121,'T121 出現')+button(130,id==='chasing'?'T130 距車 5 格，續運':'T130 觀察'):'')+(id==='sprint'?button(1780,'看第二塔補能'):'')+(id==='chasing'?button(135,'T135 距礦工 5 格，撤線'):'')+button(end,'終局')
   player(Number(t)||scene[id][2],changes)
 }else{
   const pos=data.rounds[key]?Number(key):0
   $('round').value=pos
   const m=data.rounds[pos],g=await read(m)
   if(n!==token)return
   tri=g;end=m.n
   $('zoom').innerHTML=opts(-1,'九宮格')+tri.rooms.map((name,i)=>opts(i,name)).join('')
   $('zoom').value=tri.rooms[focus]?focus:-1
   triTable();player(+t||Math.min(1000,end))
 }
 }catch(e){if(n===token)fail(e)}
 finally{if(n===token)document.body.setAttribute('aria-busy','false')}
}
function start(d){
 data=d
 $('scene').innerHTML=Object.keys(scene).filter(k=>data.cases[k]).map(k=>opts(k,scene[k][0])).join('')
 $('round').innerHTML=d.rounds.map((r,i)=>opts(i,(r.group==='tri'?'角落場':'中央場')+' · 第 '+(r.i+1)+' 局')).join('')
 $('round').onchange=()=>open('tri',$('round').value,time)
 $('scene').onchange=()=>open('race',$('scene').value)
 $('room').onchange=$('view').onchange=$('zoom').onchange=()=>seek(time)
 $('world').onclick=e=>{
   $('zoom').value=$('zoom').value==='-1'?Math.floor(3*e.offsetX/e.target.clientWidth)+3*Math.floor(3*e.offsetY/e.target.clientHeight):-1
   seek(time)
 }
 $('objective').onchange=score
 document.body.addEventListener('click',async e=>{
   const b=e.target,k=b.dataset
   if(b.hash?.startsWith('#race/')){
     e.preventDefault()
     open(...b.hash.slice(1).split('/'))
     $('tabs').scrollIntoView()
   }
   if(k.tab)open(k.tab)
   if(k.jump)seek(k.jump)
   if(k.id){open('race',k.id);$('tabs').scrollIntoView()}
   if(b.classList.contains('share')){
    seek(time)
    try{await navigator.clipboard.writeText(location.href);b.textContent='已複製'}catch{b.textContent='請複製網址'}
    setTimeout(()=>b.textContent='複製連結',2000)
   }
 })
 raceTable()
 open(...location.hash.slice(1).split('/'))
}
fetch('manifest.json').then(r=>r.json()).then(start).catch(fail)
