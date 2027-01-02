'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const sign=n=>(n>0?'+':'')+fmt(n)
const phase=group=>({pilot:'試賽',challenge:'挑戰',defend:'驗證',genes1:'演化 1',genes2:'演化 2',genes3:'演化 3',playoff:'演化盲測',cup:'五組複賽',expansion:'擴張換位',invest:'再投資換位',growth:'V22 產能',joint:'Rally 與 V22 防守換位',captain:'護航指揮權',lease:'預約接班與擴產',crown:'護航與擴產複驗',atlas:'偵察與投資',picket:'外礦牽制',wing:'分線護航挑戰 E、C',masters:'跨組複賽',dividend:'分批擴建',relief:'低容量復產',lifeline:'Lifeline 升級供糧',landing:'Landing 邊界折返',succession:'Succession 外礦接班',harbor:'Harbor 分線接班',pace:'Pace 按運力縮車',anchor:'Anchor 礦權與復產',launch:'Launch 提早出發',stride:'Stride 快速礦工',reach:'Reach 聯合開局',press:'Press 主房偵察',relay:'Relay 運力調整',cut:'Cut 中立房攔截',advance:'Advance 攔截與運力',repeat:'Repeat 合併版重測',long:'Long 攔截與運力長局',greed:'Greed 雙礦投資長局',clear:'Clear 入口疏通長局',wedge:'集中突破'})[group]||group
const mode={expand:'擴張',economy:'經營',rebuild:'重建',recover:'復產',emergency:'應變',reserve:'儲備',sprint:'衝刺'}
const action={raid:'襲擾',escort:'護航',wait:'等待',defend:'防守',survey:'偵察'}
const metricNames={score:'總分',rate:'近段淨收入 / tick',delivered:'外礦交貨',upgrades:'升級投入',military:'軍費',losses:'戰損',spawn:'孵化費',storage:'Storage',liquid:'流動能源'}
const palette=['#81f2c9','#8ebefe','#ffc772','#f899d6'],tints=['#006b53','#2058a1','#a65800','#ac2c75']
const colors=Object.create(null),label=i=>tri.players[i].version
const array=[0,1,2,3]
let data,current,games,tri,frame,time,leg=0,watch=0,playing=0,epoch=0
const btn=(text,fn)=>{const b=document.createElement('button');b.textContent=text;b.onclick=fn;return b}
const table=(head,rows)=>'<table><thead><tr>'+head.map(k=>'<th>'+k+'</th>').join('')+
  '</tr></thead><tbody>'+rows.map(({cells,pick})=>'<tr class="'+(pick?'pick':'')+'">'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
const pick=(key,i,text,disabled=false)=>'<button style="--tint:'+tints[i]+'" data-'+key+'="'+i+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
const title=i=>'第 '+(i+1)+' 局'
const mapKey=m=>['wedge','relief','harbor','launch','stride','reach','press','relay','cut','advance','repeat','long','greed','clear'].includes(m.group)?m.group+'-'+m.seed:String(m.seed)
const roundTitle=m=>phase(m.group)+' · '+m.seed
const state=p=>p.done?'完賽':p.tick?'T'+fmt(p.tick):'待收錄'
function report(){
  const done=data.maps.filter(m=>m.result).length,n=data.maps.length
  const finished=data.maps.flatMap(m=>m.progress).filter(p=>p.done).length
  $('progress').innerHTML='<strong>'+done+' / '+n+' 圖已計分</strong><progress aria-label="完賽局數" max="'+Math.max(1,n*4)+'" value="'+finished+'"></progress><span>已排定 '+n*4+' 局，完賽 '+finished+' 局</span>'
  $('seed').replaceChildren(...data.maps.map(m=>new Option(roundTitle(m)+' · '+fmt(m.ticks)+' tick',mapKey(m))))
  $('series').innerHTML=table(['階段','策略','第一 / 已計分圖','平均總分','最差圖分差','末段淨收入 / tick','全批判讀'],
    data.series.flatMap(s=>s.rows.length?s.rows.map(r=>({cells:[phase(s.group),r.version,r.first+' / '+s.count,fmt(r.score),sign(r.worst),fmt(r.rate),
    s.count<s.seeds.length?'未完賽':r.first===s.count?'全圖第一':r.version===s.leader?'均分領先且過半':r.first*2>s.count?'過半，均分未勝':'未過半']})):
    [{cells:[phase(s.group),s.versions.join(' · '),'0 / '+s.seeds.length,'—','—','—','待計分']}]))
}
function results(){
  $('summary').innerHTML=table(['地圖','陣容','第一局','第二局','第三局','第四局','四局均分第一'],
    data.maps.map(m=>({pick:current===m,cells:['<button data-seed="'+mapKey(m)+'">'+roundTitle(m)+'</button>',m.versions.join(' · '),...m.progress.map(state),m.result?m.result.winner||'並列':'待計分']})))
  const r=current.result
  $('finding').textContent=(current.group==='wedge'?'同圖再測。Wedge 在收入不足且鄰房遇敵時集結最多三名戰鬥兵。WedgePlus 也提高該線礦工和首車的孵化順位。對手已變動，請在本組內和 Climb、E 比較。':'')+roundTitle(current)+'　'+(r?
    (r.winner?r.winner+' 的四局平均總分比第二名高 '+fmt(r.rows[0].score-r.rows[1].score)+'。':'四局平均總分並列。')+
    '下表列單局獨勝次數與四局平均值，末段收入取最後 '+fmt(Math.min(current.ticks,5000))+' tick。':
    '目前完成 '+current.progress.filter(p=>p.done).length+' / 4 局。四個起點都跑完才判勝負。')
  $('origins').hidden=!r?.starts
  $('starts').innerHTML=r?.starts?table(['主房',...current.versions,'平均交貨','平均總分'],
    r.starts.map(row=>({cells:[row.room,...row.samples.map((s,k)=>
      '<button data-leg="'+s.rotation+'" data-player="'+k+'">'+fmt(s.harvested)+' → '+fmt(s.delivered)+'</button>'),fmt(row.delivered),fmt(row.score)]}))):''
  $('results').innerHTML=r?table(['策略','獨勝局數','總分','末段淨收入 / tick','外礦交貨','升級','軍費','戰損','自療次數','支援治療','射擊兼治療','其中拉距'],
    r.rows.map(o=>({cells:[o.version,o.wins,...[o.score,o.rate,o.delivered,o.upgrades,o.military,o.losses,o.self,o.support,o.dual,o.withdraw].map(fmt)]}))):''
}
async function read(m){
  const response=await fetch(m.file+'?v='+m.sha.slice(0,12))
  if(!response.ok)throw Error('回放檔案 '+response.status)
  const bytes=await response.arrayBuffer()
  const sha=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(sha!==m.sha)throw Error('回放校驗失敗，請重新整理頁面。')
  const d=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  if(d.length!==4||d.some((game,i)=>(game?.frames.at(-1).tick||0)!==m.progress[i].tick))throw Error('存檔時間不一致。')
  return d
}
function plot(k){
  const key=$('metric').value,el=$('trend'),ctx=el.getContext('2d'),w=el.width,h=el.height
  const lines=games.map(g=>g?.frames.map(f=>f.obs[watch][key])||[])
  const values=lines.flat().filter(Number.isFinite),max=Math.max(1,...values),min=Math.min(0,...values)
  const n=Math.max(...current.progress.map(s=>s.tick))
  const x=t=>22+(w-44)*t/n,y=v=>26+(max-v)/(max-min)*(h-65)
  ctx.clearRect(0,0,w,h)
  ctx.fillStyle='#465b75';ctx.font='20px system-ui';ctx.textAlign='left'
  for(const v of new Set([max,0,min])){
    ctx.beginPath();ctx.moveTo(22,y(v));ctx.lineTo(w-22,y(v));ctx.lineWidth=2;ctx.strokeStyle=v?'#d4dce2':'#859bb0';ctx.stroke()
    ctx.fillText(fmt(v),22,y(v)-5)
  }
  ctx.fillText('T1',22,h-7);ctx.textAlign='right';ctx.fillText('T'+fmt(n),w-22,h-7)
  ctx.beginPath();ctx.moveTo(x(time),10);ctx.lineTo(x(time),h-30);ctx.lineWidth=2;ctx.strokeStyle='#233c5599';ctx.stroke()
  for(const j of [...array.filter(i=>i!==leg),leg]){
    const line=lines[j]
    ctx.strokeStyle=tints[j];ctx.lineWidth=j===leg?5:3;ctx.beginPath()
    line.forEach((v,q)=>{if(Number.isFinite(v))ctx.lineTo(x(games[j].frames[q].tick),y(v))})
    ctx.stroke()
    if(Number.isFinite(line[k])){
      ctx.beginPath();ctx.fillStyle=tints[j];ctx.arc(x(time),y(line[k]),6,0,2*Math.PI);ctx.fill()
    }
  }
}
function room(g,i){return g.rooms[g.players[g.roles[i]].room]}
function compare(k){
  const key=$('metric').value,obs=games.map(g=>g?.frames[k]?.obs[watch])
  $('seats').innerHTML=table(['場次','出生房','目前值','相對本局','進度'],games.map((g,j)=>{
    const v=obs[j]?.[key],here=obs[leg]?.[key]
    return {pick:j===leg,cells:[pick('leg',j,title(j),!g),g?room(g,watch):'—',fmt(v),
      j===leg?'本局':Number.isFinite(v)&&Number.isFinite(here)?sign(v-here):'—',state(current.progress[j])]}
  }))
  const at=obs.map((o,i)=>({v:o?.[key],i})).filter(p=>Number.isFinite(p.v)).sort((a,b)=>b.v-a.v)
  const hi=at[0],lo=at.at(-1)
  $('diff').textContent='T'+fmt(time)+' · '+current.versions[watch]+'　'+(at.length<2?
    '同一時間的資料不足兩局，暫無法比較。':
    '已收錄 '+at.length+' 局，'+metricNames[key]+(hi.v===lo.v?'相同。':
    '最高在 '+room(games[hi.i],watch)+'，最低在 '+room(games[lo.i],watch)+'，相差 '+fmt(hi.v-lo.v)+'。'))+
    (at.length<4?'「—」表示該局尚未記錄到這個時間。':'')
  plot(k)
}
function overlap(){
  const active=frame.obs[watch].active
  const shared=active.flatMap(name=>{
    const others=current.versions.filter((v,i)=>i!==watch&&frame.obs[i].active.includes(name))
    return others.length?[{name,others}]:[]
  })
  const version=current.versions[watch]
  const box=$('overlap')
  box.replaceChildren()
  if(!shared.length){
    box.textContent=version+(active.length?' 正派往 '+active.join('、')+'，目前沒有其他玩家選擇相同的外採房。':' 目前未選擇外採房。')
    return
  }
  box.append(version+' 與對手選了同一間外採房。點房名查看。')
  for(const {name,others} of shared){
    const row=document.createElement('div')
    const link=btn(name,()=>{$('zoom').value=tri.rooms.indexOf(name);seek(time)})
    row.append(link,'　也有 '+others.join('、')+' 的派工目標')
    box.append(row)
  }
  box.append('目標重疊不代表已到場或交火。')
}
function render(k,write=true){
  k=Math.min(Math.max(0,Math.round(k)||0),tri.frames.length-1)
  frame=tri.frames[k]
  time=frame.tick
  frame.switchI={n:{active:frame.obs[watch].active}}
  $('time').value=k
  $('clock').textContent='T'+fmt(time)+' / '+fmt(tri.frames.at(-1).tick)
  $('asof').textContent='T'+fmt(time)
  $('boardTime').textContent=title(leg)+' · T'+fmt(time)+' · '+(current.progress[leg].done?'本局完整':'本局仍在收錄')
  $('live').innerHTML=table(['策略','出生房','RCL','總分','淨收入 / tick'],frame.obs.map((o,i)=>({
    pick:i===watch,cells:[pick('watch',i,current.versions[i]),room(tri,i),o.rcl,fmt(o.score),fmt(o.rate)]
  })))
  const cap=frame.obs[watch].capital
  const intel=frame.obs[watch].atlas
  const picket=frame.obs[watch].picket
  const wing=frame.obs[watch].wing
  $('atlas').hidden=!intel&&!picket&&!wing
  if(wing){
    const {primary,delta,job,last,audit}=wing
    const why={recall:'回防或礦線關閉',clear:'收到回款且威脅消退',timeout:'支援到期',danger:'戰力或壽命不足'}
    const line=Object.entries(delta||{}).map(([k,n])=>k+' '+fmt(n)).join('、')
    const task=job?'支援 '+job.dest+(job.arrival?'，已抵達':'，行軍中'):last?last.dest+' '+why[last.reason]:'未借調'
    $('atlas').textContent='近 600 tick 各外房交回 '+(line||'等待紀錄')+'。主力 '+(primary||'待定')+'。'+task+
      '。累計派出 '+audit.sent+'，抵達 '+audit.arrived+'，抵達後有交回 '+audit.returned+' 次。'
  }else if(picket){
    const {job,last,audit}=picket
    const exit={danger:'戰力不足或兵力損失',defense:'優先回防',empty:'目標消失',timeout:'時間到'}
    const order=job?(job.arrived?'已抵達 ':'前往 ')+job.dest+'，出發 T'+fmt(job.start):
      last?'T'+fmt(last.at)+' 結束 '+last.dest+' 任務，'+exit[last.why]:'尚未抽調護衛'
    $('atlas').textContent=order+'。派遣 '+fmt(audit.sent||0)+' 次，抵達 '+fmt(audit.arrivals||0)+
      ' 次，向經濟單位下達射擊指令 '+fmt(audit.economic||0)+' 次。'
  }
  if(intel){
    const label={solo:'未見相鄰對手主房',shared:'鄰接對手主房',unknown:'尚未查清'}
    const roles={rm:'礦工',rc:'搬運車',rv:'預約兵'}
    const {view,scout,purchase,paid}=intel
    const report=view.map(([room,key,busy])=>room+' '+label[key]+(busy?'，近期有對手活動':''))
    if(scout)report.push('最近偵察改道 T'+fmt(scout.at)+'　'+scout.from+' → '+scout.to)
    if(purchase)report.push('累計改派並付款 '+paid+' 次，最近 T'+fmt(purchase.at)+' 改投 '+purchase.to+
      '（原選 '+purchase.from+'），'+label[purchase.reason]+'，'+(roles[purchase.role]||purchase.role)+' 花費 '+fmt(purchase.cost))
    $('atlas').textContent=report.join('　／　')||'等待偵察回報'
  }
  const investment=frame.obs[watch].dividend
  if(investment){
    const s=investment
    const report='已孵化下單 '+fmt(s.orders)+' 次，超過 700 的有 '+fmt(s.big)+' 次，其中戰鬥單位 '+fmt(s.war)+' 次。'
    const ceiling=s.level?'擴建上限 '+s.level+' 座，預算 '+fmt(s.budget)+'，近期 700 以上軍事訂單 '+fmt(s.recent)+' 筆。':''
    $('atlas').textContent=ceiling+report+($('atlas').hidden?'':' '+$('atlas').textContent)
    $('atlas').hidden=false
  }
  const relief=frame.obs[watch].relief
  const renewal=frame.obs[watch].succession
  if(renewal){
    const s=renewal
    $('atlas').textContent='外礦車累計到期 '+fmt(s.expired)+'，受擊消失 '+fmt(s.hit)+'，轉職或失去標記 '+fmt(s.changed)+'，未明 '+fmt(s.other)+
      '。提前接班下單 '+fmt(s.advanced)+' 輛，帶貨進房 '+fmt(s.advancedReturns)+' 趟。'+$('atlas').textContent
    $('atlas').hidden=false
  }
  const harbor=frame.obs[watch].harbor
  if(harbor){
    const a=harbor,c=a.check
    const why={ordinary:'已有一般車單',mine:'礦工或產量不足',policy:'全局暫停',risk:'威脅過高',reach:'路線不通或成本過高',profit:'尚未回本或停損',home:'主房優先',price:'無淨缺口或預期無利',unsafe:'安全或視野不足',cold:'近期回款不足',open:'一般提前接班',route:'告警時安全線接班'}
    const detail=c?c.room+' 最快 '+fmt(c.ttl)+' tick 到期，'+why[c.stage]+'。':''
    $('atlas').textContent='分線接班 '+fmt(a.started)+' 輛，車費 '+fmt(a.paid)+'，交回 '+fmt(a.tagged)+'。'+detail+$('atlas').textContent
    $('atlas').hidden=false
  }
  const anchor=frame.obs[watch].anchor
  if(anchor){
    const q=anchor.last
    const why={injured:'礦工失去 WORK 後退出排班',pause:'缺乏近期交貨或路線有風險，暫停增派',restore:'有運力和近期交貨，優先補礦工',rescue:'接替礦工開孵',divert:'從暫停線調入空車',claim:'競爭礦點預約兵開孵'}
    const line=q?'T'+fmt(q.at)+' '+q.room+' '+why[q.action]+'。':''
    $('atlas').textContent=line+'零 WORK 仍在職 '+fmt(anchor.blocked)+' 礦線 × tick，讓位 '+fmt(anchor.relieved)+' 次，優先補人 '+fmt(anchor.rescues)+' 次，空車改派 '+fmt(anchor.divert)+' 次，預約兵共 '+fmt(anchor.starts)+' 隻，其中爭礦訂單 '+fmt(anchor.paid)+' 隻。'+$('atlas').textContent
    $('atlas').hidden=false
  }
  const pursuit=frame.obs[watch].pursuit
  if(pursuit){
    const a=pursuit
    $('atlas').textContent='專派襲擾支出 '+fmt(a.spent)+'，引擎命中 '+fmt(a.hits)+' 次，傷害 '+fmt(a.damage)+
      '。運力優先訂單 '+fmt(a.orders)+' 筆，礦車進入目標房 '+fmt(a.entries)+' 次。'+$('atlas').textContent
    if(a.expansion){
      const x=a.expansion
      const policy=x.paid?'提前投資 '+fmt(x.paid)+' 能源（加開 '+x.launch+'、大礦工 '+x.drill+'、增車 '+x.fleet+'、聯合預約 '+x.claim+'）。':''
      $('atlas').textContent=policy+'外礦交回 '+fmt(x.delivered)+'，預約動作 '+fmt(x.reserve)+' 次，全房累計淨收入 '+fmt(x.net)+'。'+$('atlas').textContent
    }
    $('atlas').hidden=false
  }
  const reach=frame.obs[watch].reach
  if(reach){
    const r=reach,q=r.last
    const last=q?' 最近一筆 T'+fmt(q[0])+' '+q[2]+(q[1]==='rc'?' 搬運車':' 礦工')+'。':''
    $('atlas').textContent='提早孵化 '+r.early+' 隻，快速礦工 '+r.fast+' 隻，受襲後新開礦 '+r.shift+' 次。'+last+
      ' 外礦採出 '+fmt(r.harvest)+'，入境 '+fmt(r.inbound)+'，卸貨 '+fmt(r.credit)+'。可追溯的落地耗損 '+fmt(r.decay)+'，遭其他玩家拾取 '+fmt(r.taken)+'。'+$('atlas').textContent
    $('atlas').hidden=false
  }
  const pace=frame.obs[watch].pace
  if(pace){
    const s=pace,q=s.last
    const veto={covered:'缺口不到一個 CARRY',receipts:'尚未回本或缺乏近期交貨',unsafe:'安全或主房條件未齊',budget:'超出預算範圍',price:'預期收益不足'}
    const why=q?.stage==='fit'?'估計缺 '+fmt(q.gap)+'，報價 '+fmt(q.wanted)+' 改 '+fmt(q.actual):veto[q?.stage]
    const line=q?'上次評估 T'+fmt(q.at)+' '+q.room+'，'+why+'。':''
    $('atlas').textContent='縮車開孵 '+fmt(s.count)+' 輛，造價 '+fmt(s.paid)+'，交回 '+fmt(s.returned)+'。'+line+$('atlas').textContent
    $('atlas').hidden=false
  }
  const traffic=frame.obs[watch].landing
  if(traffic){
    $('atlas').textContent='帶貨進房 '+fmt(traffic.entries)+' 趟，下一 tick 折返 '+fmt(traffic.bounces)+
      ' 趟，折返貨量 '+fmt(traffic.back)+'。'+(traffic.moves?'新指令走進內圈 '+fmt(traffic.cleared)+' / '+fmt(traffic.moves)+' 次。':'')+$('atlas').textContent
    $('atlas').hidden=false
  }
  const aid=frame.obs[watch].lifeline
  if(aid){
    $('atlas').textContent='升級供糧　調車 '+fmt(aid.assigned)+' tick，直接交貨 '+fmt(aid.handoffs)+' 次，共 '+fmt(aid.energy)+
      ' 能源。緊急補員 '+fmt(aid.starts)+' 筆。'+$('atlas').textContent
    $('atlas').hidden=false
  }
  if(relief){
    const label=relief.on?'暫緩外派孵化，補主房人手':relief.first?'結束復產保留':'尚未啟動'
    $('atlas').textContent=label+'。累計保留 '+fmt(relief.ticks||0)+' tick，緊急孵化 '+fmt(relief.starts)+' 筆。'+$('atlas').textContent
    $('atlas').hidden=false
  }
  $('capital').hidden=!cap
  if(cap){
    const why={survival:'保留緊急與接班預算',core:'初期建設',rcl:'已達等級上限',liquidity:'暫留流動能源或優先升級',
      'no-demand':'目前無擴建需求',enough:'容量已足夠',payroll:'淨收入不足以攤提建造費',
      escort:'護衛需要更高容量',freight:'外採運力不足',busy:'孵化負載偏高'}
    $('capital').textContent=current.versions[watch]+'　孵化能源 '+fmt(cap.energy)+' / '+fmt(cap.capacity)+
      (cap.reason?'　Extension '+cap.have+' 座，目標 '+cap.goal+' 座　'+why[cap.reason]+'。運力缺口 '+fmt(cap.backlog)+'，Spawn 忙碌 '+fmt(cap.load)+'%。':'')
  }
  $('ledger').innerHTML=table(['策略','調度','升級','外礦交貨','流動能源','孵化費','軍費','戰損','自療','支援治療','射擊兼治療','其中拉距'],frame.obs.map((o,i)=>({
    pick:i===watch,cells:[current.versions[i],[o.phase,mode[o.mode]||o.mode,action[o.task]||o.task].filter(Boolean).join(' · ')||'—',
      ...[o.upgrades,o.delivered,o.liquid,o.spawn,o.military,o.losses,o.self,o.support,o.dual,o.withdraw].map(fmt)]
  })))
  drawMap()
  overlap()
  compare(k)
  if(write&&!playing)history.replaceState(null,'','#'+[mapKey(current),leg,time,$('zoom').value,watch].join('/'))
}
function pause(){cancelAnimationFrame(playing);playing=0;$('play').textContent='播放'}
function seek(t){pause();render(t/50)}
function jumps(){
  const v=current.versions[watch]
  const guide={
    'V22.Scale':'看新增的能源容量是否轉化成更高運力、升級速度或能自療的護衛。',
    'V22.Build':'和原版 V22 比較擴建時機，和 V22.Scale 比較單位配置。',
    'V22':'原始 V22，保留舊的基建上限和孵化條件。',
    Capacity:'預約礦運力按剩餘租期與現役 WORK 計算，對照 Rally 是否增加交貨。',
    Yield:'升級缺糧且可回本的外採訂單差錢時，暫緩加派升級工。觀察外礦收入能否補回升級進度。',
    Reinvest:'同時修正預約房加車與缺糧時的投資順序。對照兩個單項與 Rally。',
    Hybrid:'容量未達 500 時放寬建造取能，達標後遇敵且回款偏低才集結。檢查是否兼顧收入與復產。',
    Rally:'集中調兵是擴張對照。對照外採遇襲後的第一筆同線交貨。',
    Feed:'只放寬前四座 Extension 取能。檢查新容量能否轉化成外礦交貨。',
    Limit:'限制單線增援預算。觀察少花軍費後，交貨是否也減少。',
    Both:'單線限額加集中調兵。與 Rally 比較停損是否過早。',
    Base:'Push2 基準。對照末段收入及不同起點的落差。',
    O:'停損後能否把能源投到別條礦線？對照交貨和淨收入。',
    B:'擴建能源容量、投入大型護衛的成本多久能回收？對照軍費和交貨。',
    C:'護衛失去火力後仍可自救。對照戰損、自療和交貨。',
    E:'跨房路線與空車轉線能否帶來更多淨收入？對照交貨和孵化費。',
    'Counter+':'主動牽制是否換得經濟優勢？對照軍費、交貨和總分。'
  }
  $('hypothesis').textContent=v+'　'+(guide[v]||'觀察各起點對收入和戰損的影響。')
  const hits=current.hits?.[leg]?.[watch]||[]
  $('recovery').hidden=!hits.length
  if(hits.length){
    const list=$('incident')
    list.replaceChildren(...hits.map(([t,room,target,d],i)=>new Option(
      'T'+fmt(t)+' · '+target+' · '+(d==null?'至終局未交貨':fmt(d)+' tick'),i)))
    const update=()=>{
      const [t,room,target,d]=hits[+list.value]
      $('interval').textContent='T'+fmt(t)+' 在 '+room+' 受襲，'+target+
        (d==null?' 至終局無新入帳。':' 於 T'+fmt(t+d)+' 再入帳，間隔 '+fmt(d)+' tick。')+
        '可能含在途車。事件逐 tick 統計，畫面每 50 tick 一幀。'
      $('beforeHit').onclick=()=>{$('zoom').value=tri.rooms.indexOf(room);seek(Math.floor((t-1)/50)*50)}
      $('afterHit').disabled=d==null
      $('afterHit').onclick=()=>{$('zoom').value=-1;seek(Math.ceil((t+d)/50)*50)}
    }
    list.onchange=update
    update()
  }
  const moments=new Map([[1,'開局']])
  const event=(key,name)=>{
    const f=tri.frames.find(f=>f.obs[watch][key]>0)
    if(f)moments.set(f.tick,(moments.get(f.tick)||'')+name)
  }
  event('delivered','首次交貨')
  event('losses','首次戰損')
  event('self','首次自療')
  moments.set(tri.frames.at(-1).tick,'存檔尾端')
  $('jumps').replaceChildren(...[...moments].sort(([a],[b])=>a-b).map(([t,name])=>btn(name+' T'+fmt(t),()=>seek(t))))
}
function focusOn(i){
  pause()
  watch=i
  $('focus').value=watch
  jumps()
  render(+$('time').value)
}
function inspect(j,tick,write=true){
  pause()
  tri=games[j];leg=j
  $('time').max=tri.frames.length-1
  $('legTitle').textContent=title(j)+' · '+(current.progress[j].done?'完整回放':'部分回放')
  for(const b of $('legs').children)b.setAttribute('aria-pressed',+b.dataset.leg===j)
  jumps()
  render((tick||tri.frames.at(-1).tick)/50,write)
}
function pregame(j,write=true){
  const map=current.preview
  const roles=current.progress[j].roles
  leg=j
  current.versions.forEach((v,i)=>colors[v]=palette[i])
  tri={...map,players:map.homes.map((room,i)=>({room,spawn:map.spawns[i],version:current.versions[roles.indexOf(i)]}))}
  frame={creeps:[],structures:[],holders:[],switchI:{n:{}}}
  $('previewTitle').textContent=title(j)+' · 賽前地形'
  for(const b of $('legs').children){
    b.disabled=false
    b.setAttribute('aria-pressed',+b.dataset.leg===j)
  }
  $('allocation').innerHTML=table(['預定場次',...map.homes.map(i=>map.rooms[i])],
    current.progress.map((p,k)=>({pick:k===j,cells:[title(k),...array.map(q=>{
      const i=p.roles.indexOf(q)
      return '<b style="color:'+tints[i]+'">'+current.versions[i]+'</b>'
    })]})))
  $('preview').hidden=false
  drawMap($('previewMap'))
  if(write)history.replaceState(null,'','#'+[mapKey(current),j,0,$('zoom').value,0].join('/'))
}
async function choose(m,j,tick,zoom=-1,i=0,write=true){
  const stamp=++epoch
  pause()
  current=m;games=null
  $('genePanel').hidden=!m.candidates
  if(m.candidates){
    $('genes').innerHTML=table(['候選','搶礦','集火','停損','升級 WORK 上限','供糧 tick','預留 / tick','升級點','造成戰損造價','演化分'],m.versions.map(name=>{
      const c=m.candidates.find(x=>x.name===name)||{},v=m.fitness?.find(x=>x.version===name)
      return {cells:[name,...[c.raid,c.focus,c.cut,c.techWork,c.techFeed,c.techReserve,v?.upgrades,v?.denied].map(fmt),v?fmt(100*v.fitness)+'%':'—']}
    }))
    const parents=m.fitness?.filter(x=>x.version!=='E')
    $('parent').textContent=m.group==='playoff'?m.versions[0]+' 的參數在兩張新圖保持相同。每張圖都要在四席平均發展分超過 E、B、C 才算連勝。演化分僅供比較。':parents?'本代候選前兩名為 '+parents.slice(0,2).map(p=>p.version).join('、')+'。E 為固定對照組。':'等待四個出生點都跑完。原版 E 不參與參數交叉。'
  }
  $('preview').hidden=$('viewer').hidden=true
  $('seed').value=mapKey(m)
  $('message').hidden=false
  $('message').textContent=m.file?'校驗回放中…':'這張地圖已排程，尚無回放存檔。'
  $('legs').replaceChildren(...m.progress.map((p,j)=>{
    const b=btn(title(j)+' · '+state(p),()=>m.preview?pregame(j):inspect(j,time))
    b.dataset.leg=j;b.disabled=true
    return b
  }))
  results()
  if(m.preview){
    $('zoom').replaceChildren(new Option('16 房全圖',-1),...m.preview.rooms.map((r,q)=>new Option(r,q)))
    $('zoom').value=m.preview.rooms[zoom]?zoom:-1
    pregame(array.includes(j)?j:0,write)
    return
  }
  if(!m.file){
    if(write)history.replaceState(null,'','#'+mapKey(m))
    return
  }
  try{
    const d=await read(m)
    if(stamp!==epoch)return
    games=d
    for(const b of $('legs').children)b.disabled=!games[+b.dataset.leg]
    const rooms=d.find(Boolean).rooms
    $('zoom').replaceChildren(new Option('16 房全圖',-1),...rooms.map((r,q)=>new Option(r,q)))
    $('zoom').value=rooms[zoom]?zoom:-1
    watch=array.includes(i)?i:0
    $('focus').replaceChildren(...m.versions.map((v,q)=>new Option(v,q)))
    $('focus').value=watch
    $('legend').innerHTML=m.versions.map((v,q)=>{
      colors[v]=palette[q]
      return '<b style="color:'+palette[q]+'">● '+v+'</b>'
    }).join('')
    $('viewer').hidden=false
    $('message').hidden=!!m.result
    $('message').textContent='尚未計分。每局目標 '+fmt(m.ticks)+' tick，已完成 '+m.progress.filter(p=>p.done).length+' / 4 局。'
    const first=games[j]?j:games.findIndex(Boolean)
    const start=Math.min(...m.progress.map(p=>p.tick).filter(Boolean))
    inspect(first,tick||start,write)
  }catch(e){
    if(stamp===epoch){$('message').hidden=false;$('message').textContent='回放讀取失敗。'+e.message}
  }
}
function route(){
  const [seed,...args]=location.hash.slice(1).split('/')
  const [j,t,r,i]=args.map(Number)
  if(!seed&&current)return
  const m=data.maps.find(m=>mapKey(m)===seed)||data.maps.findLast(m=>m.file)||data.maps[0]
  choose(m,j,t,r,i,false)
}
$('play').onclick=()=>{
  if(playing){pause();render(+$('time').value);return}
  const max=+$('time').max
  if(+$('time').value===max)render(0)
  let start=performance.now(),tick=time
  $('play').textContent='暫停'
  function step(now){
    tick+=(now-start)*Number($('speed').value)/1000
    start=now
    const k=Math.floor(tick/50)
    if(k>=max){pause();render(max);return}
    if(k>+$('time').value)render(k)
    playing=requestAnimationFrame(step)
  }
  playing=requestAnimationFrame(step)
}
$('time').oninput=()=>{pause();render(+$('time').value)}
$('zoom').onchange=()=>seek(time)
for(const el of [$('world'),$('previewMap')])el.onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  $('zoom').value=+$('zoom').value===-1?Math.floor((e.clientX-box.left)*4/box.width)+4*Math.floor((e.clientY-box.top)*4/box.height):-1
  if(current.preview)pregame(leg)
  else $('zoom').onchange()
}
$('metric').replaceChildren(...Object.entries(metricNames).map(([k,v])=>new Option(v,k)))
$('metric').onchange=()=>compare(+$('time').value)
$('trend').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  const t=((e.clientX-box.left)*820/box.width-22)/776*Math.max(...current.progress.map(s=>s.tick))
  if(t>tri.frames.at(-1).tick){
    const available=games.findIndex(g=>g&&g.frames.at(-1).tick>=Math.min(t,Math.max(...current.progress.map(s=>s.tick))))
    if(available>=0){inspect(available,t);return}
  }
  seek(t)
}
$('focus').onchange=()=>focusOn(+$('focus').value)
$('live').onclick=e=>{const b=e.target.closest('[data-watch]');if(b)focusOn(+b.dataset.watch)}
$('seats').onclick=e=>{const b=e.target.closest('[data-leg]');if(b)inspect(+b.dataset.leg,time)}
$('starts').onclick=e=>{
  const b=e.target.closest('[data-leg]')
  if(!b||!games)return
  const j=+b.dataset.leg,i=+b.dataset.player,g=games[j]
  const home=g.players[g.roles[i]].room
  $('zoom').value=home
  watch=i
  $('focus').value=i
  inspect(j,current.ticks)
  $('viewer').scrollIntoView({block:'start'})
}
$('summary').onclick=e=>{
  const b=e.target.closest('[data-seed]')
  if(b){choose(data.maps.find(m=>mapKey(m)===b.dataset.seed));$('picker').scrollIntoView()}
}
$('seed').onchange=()=>choose(data.maps.find(m=>mapKey(m)===$('seed').value))
fetch('manifest.json',{cache:'no-cache'}).then(response=>{
  if(!response.ok)throw Error('賽程 '+response.status)
  return response.json()
}).then(d=>{
  data=d
  report()
  if(!data.maps.length){
    $('picker').hidden=true
    $('finding').textContent='等待第一批正式排程，短測不列入成績。'
    return
  }
  route()
  window.addEventListener('hashchange',route)
}).catch(e=>{$('progress').textContent='無法讀取賽程。'+e.message})
