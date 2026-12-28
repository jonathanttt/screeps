'use strict'
const $=id=>document.getElementById(id)
const fmt=n=>Number.isFinite(n)?n.toLocaleString('en-US'):'—'
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const versions={BASE:'原版',MICRO:'逐兵版'}
const query=new URLSearchParams(location.search)
const guard=query.has('guard')
const early=guard&&query.get('trial')==='early'
const sudden=guard&&query.get('trial')==='sudden'
const contact=sudden?null:early?100:260,raid=sudden?531:early?535:540
const reason={full:'達到目標或已無塔',paused:'戰時調度中',empty:'主房沒有載貨的本地車',unassigned:'有載貨車，未指派補塔',attempt:'嘗試調度',move:'已下移動指令',transfer:'已下轉移指令','emergency-transfer':'已下緊急轉移指令'}
const phase={protected:'安全模式',peace:'正常經營',screen:'雙塔壓制',evacuate:'撤離',clearance:'等待解除',recall:'召回',restart:'重啟生產'}
const roles={m:'礦工',rm:'外礦工',rc:'外礦車',rv:'預約兵',u:'升級工',c:'搬運車',d:'補給員',b:'建造工',scout:'偵察兵',screen:'攔截兵',breach:'攻堅兵',support:'治療兵'}
const palette={m:'#ffbd61',rm:'#ffbd61',u:'#c59aff',c:'#82c4ff',rc:'#58e4d3',rv:'#ffa7d0',scout:'#dcecf0',d:'#b5df8e',b:'#b5df8e'}
const labels={tower:'防禦塔',spawn:'Spawn',storage:'倉庫',controller:'控制器',extension:'Extension',source:'能源礦',road:'道路',rampart:'城牆',constructedWall:'牆',constructionSite:'工地'}
const roleColor=u=>u.side===1?'#ff715f':palette[u.role]||'#c5cddb'
const unitName=u=>(roles[u.role]||'單位')+' #'+(u.id+1)
const roomName=j=>j===0?'主房':'北線'
const orderName={work:'執行原任務',flee:'閃避',fight:'反擊',hold:'原地等待'}
const why={
  'yield-exit':'空車出境三個 tick 內又回到主房，先讓出通道，再嘗試這條礦線。',
  'gate-watch':'另一側出口在敵人火力範圍內。等偵察確認安全、找到其他礦線，或失去視野滿 45 tick 再評估。',
  'home-gate':'仍有機會脫離追擊，撤往通向主房的出口。',
  fire:'已在敵方射程內，預估本輪可能受傷。',
  cargo:'身上有貨，提早保留撤離空間。',
  closing:'敵人正在接近，觸發提前避讓。',
  intercept:'預估接敵時間已落入風險範圍。',
  clear:'沒有威脅觸發這隻單位的閃避條件。',
  'tower-cover':'預估塔火能在敵人接近前擊倒目標。',
  'in-range':'對手在射程內，符合反擊條件。',
  fatigue:'疲勞尚未恢復，這回合走不動。',
  immobile:'沒有可用的 MOVE 部件。'
}
const actionNames={unload:'帶貨回補',retreat:'停止派往危險出口',escape:'嘗試繞開威脅',stay:'停在原地',cross:'嘗試跨房',tired:'等待疲勞恢復',screen:'雙塔壓制，保留作業',evacuate:'服從主房撤離流程',fight:'嘗試還擊'}
const events={attack:'攻擊',dismantle:'拆除',heal:'治療',harvest:'採集',upgrade:'升級',transfer:'移交',build:'建造',repair:'維修',reserve:'預約',exit:'離房',destroy:'消失',move:'位置改變'}
const bodyNames={work:'工作',carry:'搬運',move:'移動',heal:'治療',claim:'領地',ranged_attack:'遠攻',attack:'近戰',tough:'護甲'}
const opponent={screen:'測試腳本追近北線平民，進入射程後遠攻。',breach:'測試腳本優先接近塔，能攻擊時開火。',support:'測試腳本跟隨攻堅兵，協助療傷或自療。'}
const baseline={evacuate:'主房拉響警報，暫停一般經濟，按威脅距離撤離或補塔。',clearance:'威脅剛離開，仍在等待安全確認。',recall:'主房正在召回撤離單位。',protected:'安全模式生效，主房可以繼續發展。',restart:'產線重建中，優先補足基本人力。',peace:'主房採用日常經濟排程。'}
const modes={MICRO:[['MICRO',0],['MICRO',1]],BASE:[['BASE',0],['BASE',1]],HOME:[['BASE',0],['MICRO',0]],NORTH:[['BASE',1],['MICRO',1]]}
const matches={}
let mode='MICRO',side='MICRO',chosen=null,tick=1,playing=0,limit=900
const view=key=>matches[key].frames[tick-1]
const get=(frame,id)=>frame?.creeps.find(c=>c[0]===id)
const selected=()=>get(view(side),chosen)
const inRoom=(u,j)=>u?.[1]===j
const tactical=(d,c)=>c && d.orders[c[9]]
const heading=f=>(phase[f.phase]||'未記錄')+(f.safe>0?' '+fmt(f.safe)+'t':'')
const versionInView=()=>modes[mode].some(([v])=>v===side)
const visible=(key,c)=>modes[mode].some(([v,r])=>v===key&&inRoom(c,r))
const button=(text,onclick)=>{
  const b=document.createElement('button')
  b.textContent=text
  b.onclick=onclick
  return b
}

function unitOrder(d,f,c){
  const u=d.units[c[0]],o=tactical(d,c)
  if(c[8])return '孵化中'
  if(u.side===1)return '對手腳本'
  if(o?.reason==='gate-watch')return '暫停出境'
  if(o?.reason==='yield-exit')return '空車讓路'
  if(o?.action==='evacuate')return '戰時管制'
  if(o)return orderName[o.order]||'未記錄'
  return '房間 · '+(phase[f.phase]||'未記錄')
}
function describe(d,f,c){
  const u=d.units[c[0]],o=tactical(d,c)
  if(c[8])return '<b>孵化中</b><p>完成孵化後才能執行動作。</p>'
  if(u.side===1)return '<b>對手規則</b><p>'+safe(opponent[u.role]||'沒有逐兵指令。')+'</p>'
  if(!o)return '<b>主房規則 · '+safe(phase[f.phase]||'未記錄')+'</b><p>'+safe(baseline[f.phase]||'此幀沒有個別決策紀錄。')+
    '</p><small>沒有這隻單位的獨立理由。</small>'
  const details=[]
  if(o.range!=null)details.push('判斷時相距 '+fmt(o.range)+' 格，敵方射程 '+fmt(o.reach)+' 格')
  if(o.impact!=null)details.push(o.impact===0?'已在射程內':'原地不動預估 '+fmt(o.impact)+' tick 後接敵')
  if(o.kill!=null)details.push('塔火估計 '+fmt(o.kill)+' tick 擊倒目標')
  if(o.action)details.push(actionNames[o.action]||o.action)
  if(o.result!=null&&o.result!==0)details.push('指令回傳 '+o.result)
  return '<b>個別判斷 · '+safe(unitOrder(d,f,c))+'</b><p>'+safe(why[o.reason]||o.reason||'未提供原因')+'</p>'+
    (details.length?'<small>'+safe(details.join('。'))+'。</small>':'')
}
function references(d,id){
  if(id==null)return ''
  if(id<0)return labels[d.structures[-1-id]?.[3]]||'設施'
  return d.units[id]?unitName(d.units[id]):'對象'
}
function eventLog(d,f,id){
  const lines=[]
  for(const [source,kind,target,n] of f.actions){
    if(source!==id && target!==id)continue
    const from=source===id?'':references(d,source)+' → '
    const to=target!=null&&target!==id?' → '+references(d,target):''
    const amount=n>0&&kind!=='move'?' '+fmt(n):''
    lines.push(from+(events[kind]||kind)+amount+to)
  }
  return lines.length?lines.join(' · '):'無已記錄事件'
}
function profile(){
  const d=matches[side],f=view(side),u=d.units[chosen],c=selected()
  $('side').textContent=versions[side]
  $('unit').value=chosen
  $('history').replaceChildren()
  if(!u){
    $('profile').textContent='點選任一單位開始追蹤。'
    $('decision').hidden=true
    $('execution').replaceChildren()
    return
  }
  $('decision').hidden=false
  const pieces={}
  for(const k of u.body)pieces[k]=(pieces[k]||0)+1
  const body=Object.entries(pieces).map(([k,n])=>(bodyNames[k]||k)+' × '+n).join('　')
  const head='<b>'+unitName(u)+'</b>　'+(u.side===1?'對手':'我方')
  if(c){
    const values=[['生命',fmt(c[4])+' / '+fmt(u.hitsMax)],['能源',fmt(c[5])+' / '+fmt(u.capacity)],['疲勞',fmt(c[6])],['剩餘壽命',c[8]?'孵化中':fmt(c[7])]]
    $('profile').innerHTML=head+' · '+roomName(c[1])+' ('+c[2]+', '+c[3]+')<div class="values">'+
      values.map(([k,v])=>'<div><small>'+k+'</small><b>'+v+'</b></div>').join('')+'</div><small>'+safe(body)+'</small>'
    $('decision').innerHTML=describe(d,f,c)
    if(!visible(side,c))$('history').append(button('切回雙房查看',()=>switchMode(side)))
  }else{
    $('profile').innerHTML=head+'<p class="muted">'+safe(body)+'</p>'
    $('decision').textContent=tick<u.first?'尚未出現在兩房中。':'這一幀未見此單位。可能已離場或消失。'
  }
  $('execution').innerHTML='<h3>當刻事件</h3><p>'+safe(eventLog(d,f,u.id))+'</p>'
  const track=d.timeline[u.id]
  const before=track.findLast(e=>e.tick<tick),after=track.find(e=>e.tick>tick)
  if(before)$('history').append(button('‹ T'+before.tick+' '+before.title,()=>seek(before.tick)))
  if(after)$('history').append(button('T'+after.tick+' '+after.title+' ›',()=>seek(after.tick)))
}
function timeline(d){
  const events=d.units.map(()=>[]),previous=new Map()
  for(const f of d.frames){
    const present=new Set()
    for(const c of f.creeps){
      const id=c[0],txt=unitOrder(d,f,c),last=previous.get(id)
      const status=f.actions.some(a=>a[2]===id&&a[1]==='attack')?'遭攻擊':txt
      if(!last||last.txt!==status||last.room!==c[1]){
        events[id].push({tick:f.tick,title:!last?'出現':last.room!==c[1]?'進'+roomName(c[1]):status})
      }
      previous.set(id,{txt:status,room:c[1]})
      present.add(id)
    }
    for(const id of previous.keys())if(!present.has(id)){
      events[id].push({tick:f.tick,title:'離開畫面'})
      previous.delete(id)
    }
  }
  return events
}
function shortlist(){
  const d=matches[side]
  $('unit').replaceChildren(...d.units.filter(u=>get(view(side),u.id)||chosen===u.id).map(u=>
    new Option(unitName(u)+' · '+(u.side===1?'對手':'我方'),u.id)))
}
function roster(){
  const v=$('rosterSide').value,d=matches[v],f=view(v),filter=$('filter').value
  $('rows').innerHTML=f.creeps.filter(c=>filter==='all'||filter==='enemy'&&d.units[c[0]].side===1||filter===String(c[1])).map(c=>{
    const u=d.units[c[0]]
    return '<tr class="'+(side===v&&chosen===u.id?'focus':'')+'"><td><button data-id="'+u.id+'">'+unitName(u)+'</button></td><td>'+
      roomName(c[1])+'</td><td>'+fmt(c[4])+'</td><td>'+fmt(c[5])+'</td><td>'+safe(unitOrder(d,f,c))+'</td><td>'+safe(eventLog(d,f,u.id))+'</td></tr>'
  }).join('')||'<tr><td colspan="6">這一幀沒有符合篩選條件的單位。</td></tr>'
}

const blocks={bank:'孵化能源未滿 300',budget:'孵化有需求，現金未滿 650',ceiling:'孵化優先，塔已有基本存量',
  empty:'沒有載貨車',loading:'有貨但車還沒進入交貨狀態',protected:'可交貨車正保留給升級',assigned:'已選定補塔車'}
function probe(f){
  const d=f.refill?.dispatch
  if(!d)return ''
  const why=d.sticky?'讓原車完成補塔':d.grant&&!d.standard?'放寬補塔門檻':''
  return '<p>派車判斷 · '+safe(blocks[d.block])+(why?' · '+why:'')+
    '</p><small>判斷時能源 '+fmt(d.bank)+' · 孵化需求 '+fmt(d.need)+' · 載貨 '+fmt(d.loaded)+
    ' · 準備交貨 '+fmt(d.out)+' · 可派 '+fmt(d.free)+'</small>'
}
function budget(){
  $('point').textContent='T'+tick
  $('budget').innerHTML=Object.entries(versions).map(([key,title])=>{
    const f=view(key),towers=matches[key].frames[0].towers.map(([r,x,y],i)=>{
      const tower=f.towers.find(t=>t[0]===r&&t[1]===x&&t[2]===y)
      return '<div class="'+(!tower||tower[3]<10?'low':'')+'">塔 '+(i+1)+'　'+(tower?fmt(tower[3])+' / 1,000':'已損毀')+
        '<progress max="1000" value="'+(tower?.[3]||0)+'" aria-label="'+title+'塔 '+(i+1)+' 能源"></progress></div>'
    })
    const values=[['倉庫',f.stock],['升級投入',f.upgrades],['外車交貨',f.delivered],['戰損隻數',f.attackDeaths]]
    const detail=f.refill?'<p class="muted">'+safe(reason[f.refill.reason])+' · 累計補塔 '+fmt(f.towerFill)+' · 當下目標每塔 '+fmt(f.goal)+'</p>':''
      return '<div><div class="row"><h3>'+safe(title)+' · '+heading(f)+'</h3><small>已射擊 '+fmt(f.shots)+' 次</small></div>'+detail+probe(f)+'<div class="machine">'+
      towers.join('')+'</div><div class="stats">'+values.map(([k,n])=>'<span>'+k+'<b>'+fmt(n)+'</b></span>').join('')+'</div></div>'
  }).join('')
}

function render(){
  $('time').value=tick
  $('clock').textContent='T'+tick+' / '+limit
  $('stage').textContent=tick<(contact??raid)?'開局':tick<raid?'北線封鎖':tick<raid+170?'主房受壓':'觀察復產'
  $('prev').disabled=tick===1
  $('next').disabled=tick===limit
  for(const b of $('modes').children)b.setAttribute('aria-pressed',b.dataset.mode===mode)
  for(const [i,[v,r]] of modes[mode].entries()){
    const d=matches[v],f=view(v)
    $('title'+i).textContent=versions[v]+' · '+roomName(r)
    $('state'+i).textContent=r===0?heading(f):'可見 '+f.creeps.filter(c=>c[1]===r).length+' 隻'
    draw($('map'+i),d,r,tick,side===v?chosen:null)
  }
  shortlist()
  profile()
  budget()
  roster()
}
function save(){
  window.history.replaceState(null,'','#'+[mode,tick,side,chosen??''].join('/'))
}
function stop(){
  cancelAnimationFrame(playing);playing=0
  $('play').textContent='播放'
}
function seek(n){
  stop()
  tick=Math.max(1,Math.min(limit,Math.round(n)))
  render();save()
}
function focusUnit(key,id,scroll=false){
  if(!matches[key].units[id])return
  side=key;chosen=id
  if(!visible(side,selected()))mode=side
  $('rosterSide').value=side
  seek(tick)
  if(scroll||window.innerWidth<720)$('inspect').scrollIntoView({block:'center'})
}
function defaultUnit(v){
  const d=matches[v],cs=view(v).creeps.filter(c=>visible(v,c))
  return (cs.find(c=>tactical(d,c)?.order==='flee')||cs.find(c=>!c[8]&&d.units[c[0]].side===0)||cs[0])?.[0]??null
}
function switchMode(m){
  mode=m
  if(!versionInView()){
    side=m
    chosen=null
  }
  if(!visible(side,selected()))chosen=defaultUnit(side)
  $('rosterSide').value=side
  seek(tick)
}
function play(){
  if(playing){stop();save();return}
  if(tick===limit)seek(1)
  let start=performance.now(),fraction=tick
  $('play').textContent='暫停'
  function step(now){
    fraction+=(now-start)*Number($('speed').value)/1000
    start=now
    if(fraction>=limit){seek(limit);return}
    if(Math.floor(fraction)>tick){tick=Math.floor(fraction);render()}
    playing=requestAnimationFrame(step)
  }
  playing=requestAnimationFrame(step)
}
function route(){
  const [m,t,key,id]=location.hash.slice(1).split('/')
  if(!Object.hasOwn(modes,m)||!Number.isInteger(+t)||+t<1||+t>limit)return false
  mode=m;tick=+t;side=Object.hasOwn(matches,key)&&versionInViewCandidate(key)?key:modes[m][0][0]
  chosen=id&&matches[side].units[+id]?+id:defaultUnit(side)
  $('rosterSide').value=side
  stop();render()
  return true
}
function versionInViewCandidate(key){return modes[mode].some(([v])=>v===key)}
function init(){
  for(const d of Object.values(matches))d.timeline=timeline(d)
  const d=matches.MICRO
  limit=d.limit
  $('time').max=limit
  $('legend').innerHTML=['m','c','rc','u','rv','scout','d'].map(k=>'<span><b style="color:'+palette[k]+'">●</b> '+
    (({m:'礦工 / 外礦工',d:'補給 / 建造'})[k]||roles[k])+'</span>').join('')+'<span><b style="color:#ff715f">▲</b> 對手</span><span>● 白心載貨</span>'
  const evade=d.frames.find(f=>f.creeps.some(c=>tactical(d,c)?.order==='flee'))
  const marks=[[1,'開局'],[contact,'北線遇敵'],[raid,'首波攻堅'],[raid+40,'第二波'],[raid+80,'第三波'],[raid+120,'第四波'],[raid+170,'復產觀察'],[limit,'終局']]
  if(sudden)marks.splice(1,1,[278,'保護剩 250 tick'],[528,'保護結束'])
  if(evade)marks.push([evade.tick,'首次閃避'])
  marks.sort((a,b)=>a[0]-b[0])
  for(const [n,text] of marks)$('jumps').append(button('T'+n+' '+text,()=>{
    if(text==='首次閃避'){
      mode=side='MICRO'
      chosen=evade.creeps.find(c=>tactical(d,c)?.order==='flee')[0]
      $('rosterSide').value=side
    }
    seek(n)
  }))
  $('setup').textContent='本機官方引擎 '+d.engine+'，兩局都是 RCL 6，開局兩座塔各 250 能源、倉庫 2,883。原版為 V18.C6，逐兵版提高每塔補能目標至 800，並按單位判斷接敵風險。T260 北線出現攔截兵，T540 起每隔 40 tick 加入攻堅兵和治療兵，共四波。'
  if(guard){
    $('setup').textContent='本機官方引擎 '+d.engine+'。兩局都是 RCL 6，雙塔各有 250 能源，倉庫 2,883。'+
      (sudden?'北線沒有預警，':'T'+contact+' 北線遭封鎖，')+'T'+raid+' 起每隔 40 tick 一波，共四波。'
    $('methodNote').textContent='Original 是原版 V22。Scale 可擴建並組大車，Restore 優先恢復首車，Ready 再提前補塔，Screen 再加入逐兵避戰。Cover 和 Alert 沿用原版經濟與逐兵避戰，分別常態或見敵才提高備彈。塔條與累計補能顯示實際結果，指令可能未成功。'
    for(const b of $('modes').children)if(versions[b.dataset.mode])b.textContent=versions[b.dataset.mode]+' 雙房'
    for(const o of $('rosterSide').options)o.textContent=versions[o.value]
  }
  $('play').onclick=play
  $('prev').onclick=()=>seek(tick-1)
  $('next').onclick=()=>seek(tick+1)
  $('time').oninput=e=>seek(+e.target.value)
  $('unit').onchange=e=>focusUnit(side,+e.target.value)
  for(const el of $('modes').children)el.onclick=()=>switchMode(el.dataset.mode)
  for(const i of [0,1]){
    const el=$('map'+i)
    el.onclick=e=>{
      const [v,r]=modes[mode][i],id=nearest(el,e,view(v),r)
      if(id!=null)focusUnit(v,id)
    }
    el.onpointermove=e=>{
      const [v,r]=modes[mode][i],id=nearest(el,e,view(v),r)
      el.title=id==null?'':unitName(matches[v].units[id])
      el.style.cursor=id==null?'crosshair':'pointer'
    }
  }
  $('rows').onclick=e=>{
    const b=e.target.closest('button')
    if(b)focusUnit($('rosterSide').value,+b.dataset.id,true)
  }
  $('rosterSide').onchange=$('filter').onchange=roster
  window.addEventListener('keydown',e=>{
    if(['INPUT','SELECT','BUTTON','A'].includes(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return
    if(e.key==='ArrowLeft')seek(tick-1)
    else if(e.key==='ArrowRight')seek(tick+1)
    else return
    e.preventDefault()
  })
  window.addEventListener('hashchange',route)
  $('status').hidden=true
  $('review').hidden=false
  if(!route()){
    tick=evade?.tick||raid
    chosen=defaultUnit(side)
    render()
    if(['#roster','#method'].includes(location.hash))$(location.hash.slice(1)).scrollIntoView()
  }
}
async function start(){
  const response=await fetch('manifest.json',{cache:'no-cache'})
  if(!response.ok)throw Error('回放索引 '+response.status)
  const index=await response.json()
  let records=index.matches
  if(guard){
    const catalog=sudden?index.sudden:early?index.early:index.guard
    const names=catalog.map(r=>r.variant)
    versions.BASE=names.includes(query.get('vs'))?query.get('vs'):sudden?'Yield4':early?'Alert':'Restore'
    versions.MICRO=names.includes(query.get('guard'))?query.get('guard'):sudden?'Shield':early?'Gate':'Screen'
    records=[versions.BASE,versions.MICRO].map(v=>catalog.find(r=>r.variant===v))
    $('guard').hidden=false
    for(const [id,v] of [['left','BASE'],['right','MICRO']]){
      const select=$(id)
      for(const name of names)select.add(new Option(name,name))
      select.value=versions[v]
      select.onchange=()=>{
        const params=new URLSearchParams({guard:$('right').value,vs:$('left').value})
        if(early)params.set('trial','early')
        if(sudden)params.set('trial','sudden')
        location.href='?'+params+'#'+mode+'/'+tick+'/'+side+'/'
      }
    }
  }
  await Promise.all(records.map(async (r,i)=>{
    const res=await fetch(r.file+'?v='+r.sha.slice(0,12))
    if(!res.ok)throw Error(r.file+' '+res.status)
    const buf=await res.arrayBuffer()
    const hex=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(v=>v.toString(16).padStart(2,'0')).join('')
    if(hex!==r.sha)throw Error('回放校驗失敗，請重新整理頁面。')
    const d=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
    if(d.variant!==r.variant||d.frames.length!==900)throw Error('策略或時間不符')
    matches[guard?(i?'MICRO':'BASE'):r.variant]=d
  }))
  init()
}
start().catch(e=>{$('status').hidden=false;$('status').textContent='回放暫時無法載入。'+e.message})
