'use strict'
const $=id=>document.getElementById(id)
const replayKey=(study,seed)=>study==='harbor'?'harbor-'+seed:seed
const colors={B:'#8ebefe',C:'#ffc772',E:'#f899d6'}
const labels={Base:'Push2 基準',Feed:'放寬建築取能',Limit:'限制新增護航',Rally:'集中調兵',Both:'限護航＋集中調兵'}
const fmt=v=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:2}):'—'
const pct=v=>Number.isFinite(v)?fmt(v)+'%':'—'
const label=i=>tri.players[i].version, cache=new Map()
let data,tri,frame,time,selection,playing=0,stamp=0
const row=n=>data.out.find(r=>r.name===n)
function table(id,head,rows){
  $(id).innerHTML='<table><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+
    rows.map(r=>'<tr class="'+(r[0]===selection?'active':r[0]==='Base'?'control':'')+'">'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
async function load(name){
  if(cache.has(name))return cache.get(name)
  const sha=row(name).sha
  const response=await fetch(name+'.bin?v='+sha.slice(0,12))
  if(!response.ok)throw Error(name+' 讀取失敗')
  const bytes=await response.arrayBuffer()
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
  if(hash!==sha)throw Error('回放校驗失敗，請重新整理。')
  const v=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
  cache.set(name,v)
  return v
}
function draw(){
  const k=+$('seek').value
  for(const [name,el,out] of [['Base','one','a'],[selection,'two','b']]){
    tri=cache.get(name)
    if(!tri)return
    colors[name]='#81f2c9'
    frame=tri.frames[k];time=frame.tick
    const v=frame.obs[0],extensions=frame.structures.filter(s=>s[3]==='extension'&&s[4]===tri.roles[0]).length
    frame.switchI={n:{active:v.active}}
    drawMap($(el))
    $(out).textContent='RCL '+v.rcl+'　Extension '+extensions+'　升級 '+fmt(v.upgrades)+'　外礦交貨 '+fmt(v.delivered)+'　軍費 '+fmt(v.military)+'　戰死 '+fmt(v.losses)
  }
  $('clock').textContent='T'+fmt(time)
  if(!playing)history.replaceState(null,'','#'+[selection,time,$('zoom').value].join('/'))
}
function stop(){clearInterval(playing);playing=0;$('play').textContent='播放'}
function seek(t){stop();$('seek').value=Math.ceil(t/50);draw()}
function metrics(){
  const key=$('window').value,hero=row(selection),now=hero[key],base=row('Base')[key]
  table('table',['策略','第 4 座','首個 HEAL','RCL 3','工人帶能','外礦交回','護航費','戰死','空手 WORK','升級總點數'],
    data.out.map(r=>{const v=r[key];return [r.name,fmt(r.ext4),fmt(r.firstHeal),fmt(r.rcl3),pct(v.builders.carryingPct),fmt(v.delivered),fmt(v.escortCost),fmt(key==='late'?r.lateDeaths:r.deaths),pct(v.emptyPct),fmt(r.all.upgrades)]}))
  const diff=(v,u='')=>v===0?'相同':(v>0?'多 ':'少 ')+fmt(Math.abs(v))+u
  $('delta').textContent=selection+' 與 Base 比較，這段交貨'+diff(now.delivered-base.delivered)+'，升級投入'+diff(now.upgrades-base.upgrades)+'，升級工空手率'+diff(now.emptyPct-base.emptyPct,' 個百分點')+'。'
  table('proof',['策略','T1,000 升級','T1,000 交貨','全房未滿擋取能','護航訂單','現役射擊','未恢復 / 受襲','復產中位 tick','300 tick 內恢復'],
    data.out.map(r=>{const v=r[key];return [r.name,fmt(r.t1000.upgrades),fmt(r.t1000.delivered),fmt(v.minGateBlocked),v.escorts,v.rescueShots,v.unrecovered+' / '+v.episodes,fmt(v.medianDelay),v.restored300+' / '+v.measured300]}))
  orders()
}
function orders(){
  const m=row($('watch').value),v=m[$('window').value]
  const rules={cap:'一般額度',exposed:'接敵加額',premium:'襲擾加額'}
  table('orders',['時間','目標','造價','預算','近 600 支出','單線上限','加入後超線','緊急例外'],
    m.orders.filter(o=>o.tick>v.from&&o.tick<=v.to).map(o=>['<button data-t="'+o.tick+'" data-room="'+o.dest+'">T'+fmt(o.tick)+'</button>',o.dest,fmt(o.cost),rules[o.budgetRule],fmt(o.paid),fmt(o.allowance),o.overLine?'是':'—',o.brakeOverride?'是':'—']))
}
async function choose(n){
  stop()
  const id=++stamp
  const [g]=await Promise.all([load('Base'),load(n)])
  if(id!==stamp)return
  selection=n
  $('variant').value=$('watch').value=n
  $('title').textContent=n+' · '+labels[n]
  $('message').textContent='同一起點也會出現重跑差異。這裡比較的是一次現場結果，正式晉級另看三張新圖。'
  $('jump').replaceChildren()
  for(const [t,s] of [[1000,'開局'],[row(n).ext4,'第四座'],[row(n).firstHeal,'首個 HEAL'],[5000,'中期'],[8000,'轉折'],[10000,'終局']]){
    if(!t)continue
    const b=document.createElement('button')
    b.textContent=s+' T'+fmt(t);b.onclick=()=>seek(t);$('jump').append(b)
  }
  metrics();draw()
}
function error(e){$('message').textContent=e.message}
function prices(){
  const form=$('roadForm')
  const update=()=>{
    if(!form.checkValidity()){
      $('costTotal').textContent='請在各欄輸入範圍內的整數。'
      $('costs').replaceChildren()
      return
    }
    const {plain,swamp,trips,body,ticks,home,away,ramp,hp}=Object.fromEntries(
      [...new FormData(form)].map(([k,v])=>[k,Number(v)]))
    const life=ticks/1000
    const roads=plain+5*swamp
    const rows=[
      ['道路',roads*300,roads*life,roads*life*trips*body/1000],
      ['主房容器',home*5000,home*life*100,0],
      ['外礦容器',away*5000,away*life*500,0],
      ['Rampart',ramp*(1+Math.ceil((hp-1)/100)),ramp*life*30,0]
    ]
    const sum=rows.reduce((n,[,a,b,c])=>n+a+b+c,0)
    $('costTotal').textContent='總成本約 '+fmt(sum)+' 能源，每 tick 至少要多收 '+(sum/ticks).toFixed(4)+'。'
    table('costs',['項目','建造與初次補強','自然耗損','通行磨耗','合計'],rows.map(([label,a,b,c])=>[label,...[a,b,c,a+b+c].map(fmt)]))
  }
  form.onsubmit=e=>e.preventDefault()
  form.oninput=update
  $('initialRoad').onclick=()=>{form.reset();update()}
  update()
}
async function main(){
  prices()
  data=await (await fetch('data.json',{cache:'no-cache'})).json()
  const [which,t,room]=location.hash.slice(1).split('/')
  if(data.long)longView(data.long,which==='long'?t:null)
  if(data.outpost)outpostView(data.outpost,which==='outpost'?t:null)
  if(data.pursuit)pursuitView(data.pursuit,which==='pursuit'?t:null)
  if(data.reach)reachView(data.reach,which==='reach'?t:null)
  if(data.patrol)patrolView(data.patrol,which==='patrol'?t:null)
  if(data.muster)musterView(data.muster,data.post,which==='muster'?t:null)
  if(data.control)controlView(data.control,which==='control'?t:null)
  if(data.fork)forkView(data.fork,which==='fork'?t:null)
  const scrollTarget=['long','outpost','pursuit','reach','patrol','muster','control','fork','expansion','invest','ranking','upkeep','growth','cpu','guard','gate','dispatch','joint','blind','coverage','captain','seats','rematch','relief'].includes(which)?which:['atlas','picket','wing','masters','dividend','lifeline','landing','succession','harbor','pace','anchor'].includes(which)?'rematch':null
  $('seek').value=which!=='anchor'&&Number.isFinite(+t)?Math.ceil(+t/50):160
  const g=await load('Base')
  $('zoom').replaceChildren(new Option('16 房全圖',-1),...g.rooms.map((n,k)=>new Option(n,k)))
  $('zoom').value=g.rooms[room]?room:-1
  for(const r of data.out){
    if(r.name!=='Base')$('variant').add(new Option(r.name+' · '+labels[r.name],r.name))
    $('watch').add(new Option(r.name,r.name))
  }
  await choose(which!=='Base'&&row(which)?which:'Feed')
  $('seek').oninput=()=>{stop();draw()}
  $('zoom').onchange=draw
  $('window').onchange=metrics
  $('watch').onchange=orders
  $('variant').onchange=e=>choose(e.target.value).catch(error)
  $('play').onclick=()=>{
    if(playing){stop();draw();return}
    if(+$('seek').value===200)seek(0)
    $('play').textContent='暫停'
    playing=setInterval(()=>{$('seek').stepUp();if(+$('seek').value===200)stop();draw()},120)
  }
  for(const id of ['one','two'])$(id).onclick=e=>{
    const r=e.target.getBoundingClientRect()
    $('zoom').value=+$('zoom').value<0?Math.floor(4*(e.clientY-r.top)/r.height)*4+Math.floor(4*(e.clientX-r.left)/r.width):-1
    draw()
  }
  $('orders').onclick=async e=>{
    const b=e.target.closest('button')
    if(!b)return
    if($('watch').value!=='Base'&&$('watch').value!==selection)await choose($('watch').value)
    $('zoom').value=g.rooms.indexOf(b.dataset.room);seek(+b.dataset.t)
    $('one').scrollIntoView({block:'center'})
  }
  if(data.repeats)table('repeat',['重跑 T10,000','發展分','外採','交貨','升級','軍費','戰死'],data.repeats.rows.map(r=>[r.label,...[r.score,r.harvest,r.delivered,r.upgrade,r.military,r.losses].map(fmt)]))
  if(data.expansion){
    const {maps,passed,seeds}=data.expansion
    $('expansion').hidden=false
    for(const seed of seeds){
      const link=document.createElement('a')
      link.href='../four/#'+seed+'/0/20000/-1/0'
      link.textContent='地圖 '+seed+' ↗'
      $('hybridLinks').append(link)
    }
    $('hybridVerdict').textContent=maps?(passed?'兩圖都通過。':'尚未通過。')+
      maps.map(m=>m.seed+' '+(m.passed?'通過':Object.keys(m.gates).filter(k=>!m.gates[k]).map(k=>({
        income:'平均收入',floor:'最弱收入',weakest:'最弱發展分',recovery:'復產時間或樣本不足'
      })[k]).join('、')+' 未通過')).join('。'):'等待八場結束。可先查看兩張地圖的起點和已發布的回放。'
    if(maps)table('hybridScores',['地圖','策略','平均收入 / tick','最低收入 / tick','最低發展分','平均 RCL 3 時間','復產中位 tick','30 內恢復 / 遇襲','超過 300'],maps.flatMap(m=>m.table.map(r=>{
      const a=r.recovery
      return [m.seed,r.version,fmt(r.tail),fmt(r.floor),fmt(r.weakest),fmt(r.rcl3),a.bounded?'超出觀測窗':fmt(a.median),a.within30+' / '+a.n,a.late]
    })))
  }
  if(data.guard){
    const {clocks,rows,gates,table:totals}=data.guard
    $('guard').hidden=$('guardJump').hidden=false
    const passed=gates.filter(({arm,...metrics})=>Object.values(metrics).every(Boolean)).map(g=>g.arm)
    $('guardVerdict').textContent=(passed.length?passed.join('、')+' 通過本輪門檻。':'還沒有候選同時通過全部門檻。')+
      '條件為四局守住雙塔，平均受傷與死亡不超過原版，平均與最低升級投入不下降，和平局交貨與升級也不下降，戰時平均 CPU 不超過 20。'
    table('guardScores',['版本','雙塔完好','受傷','死亡','外車交貨','平均升級','最低升級','庫存','CPU','和平升級','和平交貨'],totals.map(t=>[
      t.arm,t.held+' / 4',...[t.damage,t.deaths,t.delivered,t.upgrades,t.weakest,t.stock,t.cpu,t.peaceUpgrades,t.peaceDelivered].map(fmt)]))
    const pick=$('guardTrial')
    for(const [key,c] of Object.entries(clocks))if(key!=='peace')pick.add(new Option('北線 T'+c.screen+' · 攻堅 T'+c.raid,key))
    pick.onchange=()=>table('guardCases',['版本','戰前塔能','戰前補入','缺能','暫停派工','無載貨車','有貨未派車','已指派移動','無塔可射','首座失塔','全局補入'],rows.filter(r=>r.trial===pick.value).map(r=>[
      r.arm,r.before.join(' / '),...[r.beforeFill,r.deficit,r.paused,r.empty,r.unassigned,r.enRoute,r.noTower].map(fmt),r.loss?'T'+r.loss:'保住',fmt(r.fill)]))
    pick.onchange()
  }
  if(data.dispatch){
    $('dispatch').hidden=false
    const {war,peace,rows,schedule}=data.dispatch
    const picker=$('dispatchTrial'),groups={war,peace}
    picker.add(new Option('七場攻堅合計','war'))
    picker.add(new Option('和平場','peace'))
    for(const [k,c] of Object.entries(schedule))if(k!=='peace'){
      picker.add(new Option('北線 T'+c.screen+' · 攻堅 T'+c.raid,k))
      groups[k]=rows.filter(r=>r.trial===k).map(r=>({...r,n:1,held:Number(r.loss===null&&r.towers===2),prefill:r.beforeFill,dry:r.noTower}))
    }
    picker.onchange=()=>{
      const group=groups[picker.value]
      table('dispatchScores',['版本','保雙塔','戰前補入合計','雙塔斷糧 tick','戰死合計','平均升級','平均交貨','平均庫存','CPU'],
        group.map(r=>[r.arm,r.held+' / '+r.n,...[r.prefill,r.dry,r.deaths,r.upgrades,r.delivered,r.stock,r.cpu].map(fmt)]))
      table('dispatchBlocks',['版本','缺能','未滿 300','孵化優先且未滿 650','塔有基本存量','沒載貨','仍在裝貨','保留升級','選定車','未進入派車','有車未派','途中未續派'],
        group.map(({arm,checks:c})=>[arm,...[c.ticks,c.bank,c.budget,c.ceiling,c.empty,c.loading,c.protected,c.assigned,c.skipped,c.blockedWithTruck,c.interrupted].map(fmt)]))
    }
    picker.onchange()
    const same=rows.filter(r=>r.arm==='Trace'&&r.firstDifference===0).length
    $('dispatchNote').textContent='加上記錄後，'+same+' / 8 場與 Rally4 每一幀的能源、攻防及升級數字一致。雙塔斷糧只計首波攻堅起 160 tick 內沒有任何可射擊塔的時間，含失塔。和平場的戰時欄位不作評比。'
  }
  if(data.blind){
    $('blind').hidden=false
    const {rows,war,safe}=data.blind,groups={war,safe}
    const names={war:'主房受襲三場',sudden:'無預警 T531 突襲',silent:'無預警 T668 突襲',brief:'北線 T517 · T552 突襲',feint:'北線 T161 佯攻',calm:'全程和平',safe:'主房未受襲兩場'}
    const picker=$('blindTrial')
    for(const [k,title] of Object.entries(names)){
      picker.add(new Option(title,k))
      if(!groups[k])groups[k]=rows.filter(r=>r.trial===k).map(r=>({...r,n:1,held:Number(r.loss===null&&r.towers===2)}))
    }
    picker.onchange=()=>table('blindScores',['版本','保雙塔','戰前塔能','戰死','戰損造價','受傷','升級','交貨','庫存','CPU'],
      groups[picker.value].map(r=>[r.arm,r.held+' / '+r.n,r.before?r.before.join(' / '):'—',...[r.deaths,r.deathCost,r.damage,r.upgrades,r.delivered,r.stock,r.cpu].map(fmt)]))
    picker.onchange()
  }
  if(data.split){
    $('split').hidden=false
    const {groups,repeat}=data.split
    const picker=$('splitTrial')
    for(const [key,label] of Object.entries({war:'十場攻堅',short:'短或無預警',long:'長預警',feint:'佯攻',calm:'和平'}))picker.add(new Option(label,key))
    picker.onchange=()=>table('splitScores',['版本','保雙塔','戰死合計','受傷','平均升級','最低升級','平均交貨','平均庫存','CPU'],
      groups[picker.value].map(r=>[r.arm,r.held+' / '+r.n,...[r.deaths,r.damage,r.upgrades,r.weakest,r.delivered,r.stock,r.cpu].map(fmt)]))
    picker.onchange()
    $('splitNote').textContent='重複的和平局中，有 '+Object.values(repeat).filter(v=>v===0).length+' / 3 組逐幀經濟及攻防數字相同。這十場變更敵情，仍沿用同一座基地。'
  }
  if(data.relief){
    const {rows,rescued}=data.relief
    $('relief').hidden=$('reliefLink').hidden=false
    if(data.relief.bench){
      $('bench').hidden=false
      const lines=[]
      for(const load of ['normal','pressure'])for(const name of ['Corsair','Relief','Supply','Reserve']){
        const g=data.relief.bench.filter(r=>r.load===load&&r.version===name)
        lines.push([load==='normal'?'正常排程':'持續軍單',name,
          ...['first','upgrades','repairs','bids','assigned'].map(k=>g.map(r=>fmt(r[k])).join(' ／ '))])
      }
      table('benchRows',['情境','策略','首次升級 tick','累積升級點','緊急補員','壓測軍單','額外保糧 tick'],lines)
    }
    const focus=rows.find(r=>r.seed===721767551&&r.rotation===3)
    const pair=(r,k)=>fmt(r.base[k])+' → '+fmt(r[k])
    const wins=k=>rows.filter(r=>r[k]>r.base[k]).length
    const early=rows.filter(r=>r.divergence!=null&&(r.trigger==null||r.divergence<r.trigger)).length
    $('reliefStory').textContent='W2N2 的後段升級點 '+pair(focus,'post8')+'。'+
      (rescued?'這席達到復產條件。':'這席未通過全部復產條件。')+
      '八席中發展分提高 '+wins('growth')+' 席，末段淨收入提高 '+wins('tail')+' 席。'+
      (early?'其中有 '+early+' 席在保護生效前或完全未觸發時已經分歧。':'')
    const link=(r,patched)=>{
      const time=r===focus?7800:Math.max(1,(r.trigger??8000)-150)
      const hash=[(patched?'relief-':'')+r.seed,r.rotation,time,-1,1].join('/')
      return '<a href="../four/#'+hash+'">'+(patched?'復產版':'原版')+'</a>'
    }
    table('reliefRows',['地圖 · 出生點','回放','最長停升','後段升級點','發展分','淨收入'],rows.map(r=>[
      r.seed+' · '+r.home,link(r,false)+' ／ '+link(r,true),...['longest','post8','growth','tail'].map(k=>pair(r,k))]))
    table('reliefBudget',['地圖 · 出生點','首次分歧','首次保護','保護 tick','補員數','後段軍費','後段孵化費'],rows.map(r=>[
      r.seed+' · '+r.home,fmt(r.divergence),fmt(r.trigger),fmt(r.held),fmt(r.starts),pair(r,'army8'),pair(r,'spend8')]))
  }
  if(data.trials?.length){
    $('rematch').hidden=false
    const study=$('matchStudy'),map=$('matchMap'),spot=$('matchRoom'),period=$('matchPeriod')
    const focus=$('matchFocus'),base=$('matchBase')
    focus.onchange=base.onchange=()=>{
      const rows=group().steps.filter(r=>r.seed===+map.value&&r.seat===+spot.value)
      const step=v=>rows.find(r=>r.version===v).steps[+period.value]
      const a=step(focus.value),b=step(base.value),sign=n=>(n>0?'+':'')+fmt(n)
      const cost=s=>s.home+s.del-s.net
      const top=s=>s.sites[0]?.own||0
      const show=r=>r?r.room+' · '+fmt(r.own)+'（'+fmt(r.others)+'）':'—'
      $('matchMix').textContent=focus.value===base.value?'':focus.value+' 相對 '+base.value+
        '，各自採出最多的一間差 '+sign(top(a)-top(b))+'，其餘外房合計差 '+sign((a.remote-top(a))-(b.remote-top(b)))+'。'
      table('matchMines',['策略','第一間','第二間','其餘各房','第一間占比'],group().maps[0].table.map(({version})=>{
        const s=step(version)
        return [version,show(s.sites[0]),show(s.sites[1]),s.sites.slice(2).map(show).join('<br>')||'—',s.remote?pct(100*top(s)/s.remote):'—']
      }))
      $('matchGap').textContent=focus.value===base.value?'選兩種不同的策略來看收支差距。':
        focus.value+' 相對 '+base.value+'，這 5,000 tick 淨收入差 '+sign(a.net-b.net)+'（每 tick '+sign((a.net-b.net)/5000)+'）。主房採出差 '+sign(a.home-b.home)+'，外礦交回差 '+sign(a.del-b.del)+'，總支出差 '+sign(cost(a)-cost(b))+'。'
      const hits=group().incidents
      $('matchHits').hidden=!hits
      if(hits){
        const [high,low]=hits.summary
        const frac=g=>g.events?fmt(g.dry)+' / '+fmt(g.events)+'（'+pct(100*g.dry/g.events)+'）':'無樣本'
        $('hitHeadline').textContent='副線受擊後 600 tick 仍無回款，總交回量高時有 '+frac(high)+'，其餘有 '+frac(low)+'。'
        table('hitTable',['策略','高交回時中斷 / 受擊','中斷時未見護衛','其餘中斷 / 受擊','中斷時未見護衛'],
          hits.byVersion.map(({version,groups:[h,l]})=>[version,frac(h),h.absent,frac(l),l.absent]))
        const events=hits.rows.filter(r=>r.high&&r.seed===+map.value&&r.version===focus.value)
        table('hitEvents',['策略','輪換','受擊外房','受擊 tick','先前總交回 / tick','護衛','下次回款耗時','回放'],events.map(r=>[
          r.version,r.rotation+1,r.target,fmt(r.tick),fmt(r.delivered/600),r.present?'同房':'未見',
          r.delay==null?'終局仍未收到':fmt(r.delay),'<a href="../four/#'+[replayKey(group().key,r.seed),r.rotation,r.tick-100,r.index,r.watch].join('/')+'">受擊前 ↗</a>']))
        if(!events.length)$('hitEvents').textContent='本圖此策略在高交回時沒有符合條件的中斷。'
      }
    }
    const titles={crown:'Crown 護航與擴產',atlas:'Atlas 偵察與投資',picket:'Picket 外礦牽制',wing:'Wing 分線護航挑戰 E、C',masters:'跨組複賽',dividend:'分批擴建',lifeline:'Lifeline 升級供糧',landing:'Landing 邊界折返',succession:'Succession 外礦接班',harbor:'Harbor 分線接班',pace:'Pace 按運力縮車',anchor:'Anchor 礦權與復產'}
    for(const r of data.trials)study.add(new Option(titles[r.key],r.key))
    const group=()=>data.trials.find(t=>t.key===study.value)
    if(data.league){
      const {summary,defense,selection}=data.league
      $('leagueHistory').hidden=false
      $('leagueOutcome').textContent='挑戰賽由 '+summary.selectionWinner+' 領先。四張衛冕圖由 '+summary.version+
        ' 拿下 '+summary.wins+' 張，平均發展分領先第二名 '+pct(100*summary.lead)+'。'
      table('leagueStages',['階段','策略','獲勝圖數','發展均分','淨收入 / tick','外礦交回'],
        [selection,defense].flatMap((rs,k)=>rs.map(r=>[k?'衛冕 4 圖':'挑戰 8 圖',r.version,r.wins,fmt(r.score),fmt(r.tail),fmt(r.delivered)])))
    }
    study.onchange=()=>{
      const g=group(),c=g.key==='crown',p=g.key==='picket',w=g.key==='wing',div=g.key==='dividend',life=g.key==='lifeline',landing=g.key==='landing',harbor=g.key==='harbor',renew=harbor||g.key==='succession',pace=g.key==='pace',anchor=g.key==='anchor',final=anchor||div||life||landing||renew||pace||g.key==='masters'
      $('matchWhy').textContent=anchor?'Anchor 繼承 Harbor。失去全部 WORK 的礦工讓位，依同條礦線近期交貨、風險與空車容量決定是否優先補人。另在對手實際採礦時為新預約出價。每圖須發展和末段收入都第一、最差起點與平均戰損不輸其餘三家，還須確實有受損讓位與新預約開孵。':pace?'兩張新圖。Pace 沿用 Harbor，只在買不起原車、運力不足且近期有回款時縮小車身。要在兩圖的發展與末段淨收入都第一，最低席發展、最低席收入及戰損不輸任何對手，且每圖至少兩席實際縮車、新車交回合計超過車費。':harbor?'沿用 Succession 的兩張圖和三個對手。其他路線出現警報時，仍允許可見、安全且有近期回款的礦線競標接班車。兩圖都要發展及末段收入第一，最低席發展與收入、戰損不輸 Eight 和 Lifeline，且新車交回超過車費。':renew?'Succession 沿用 Lifeline。當舊車可能在新車到礦前退役，先扣掉這批運力，再決定是否提早買車。每圖須發展與末段淨收入皆第一，最低席發展、最低席收入與戰損不輸 Eight 和 Lifeline，且有提前接班車帶貨進房。':landing?'Lifeline 與 Landing 同場。另兩家取上一輪除 Lifeline 以外發展均分最高的兩家。每圖須發展和末段收入第一，最低席發展、最低席收入及戰損守住第一列。Landing 還須守住 Lifeline 的相同三項指標，實際走進主房並降低折返貨量占比。':life?'Lifeline 沿用 Dividend 的擴建和作戰策略，加入緊急補員和缺糧優先派車。每圖須發展和末段淨收入都第一，最低席發展、最低席收入和戰損須守住 C。Lifeline 還要守住 Dividend 的相同三項指標並實際交貨。領先幅度以當圖其餘三家最高發展分為基準。':div?'第一列為衛冕賽基準 C，第二列為跨組複賽發展均分最高的挑戰者。Eight 停在 8 座 Extension，Dividend 用外礦交回扣掉外採人員與戰鬥兵造價後的四分之一作為擴建預算。兩圖都須發展和收入第一，最低席與戰損守住 C。新方案還須守住原版且實際觸發。大單為逐 tick 確認孵化、造價超過 700 的訂單。':final?'跨組複賽沿用衛冕賽第一名、Civil 與 Wing 發展均分較高者、Picket、Corsair 的原程式。每圖都要在平均發展與末段淨收入勝過另外三家，最低席發展、最低席收入和戰損不能輸給表中首列的衛冕賽冠軍。領先幅度以當圖其餘三家最高發展分為基準。':w?'E 和 C 是八圖聯賽發展分前兩名。Wing 沿用 Civil 經濟，暫調一名護衛支援有交貨紀錄但近期斷糧的外房。Civil 與 Wing 都須贏過其餘三家平均發展和末段收入，最低席與戰損不輸 Civil。Wing 還須有抵達後回款，回款不保證由護衛促成。支援數為四局合計，主力以外採出按每局末段排除採出最多的一房後取平均。':p?'Picket 對照 Civil，Corsair 對照 Crown。確認對手在外房作業後，最多借調一名護衛。須抵達並向經濟單位開火，平均發展和末段淨收入要贏另外三家，兩項最低席和戰損不輸各自對照。開火是成功發出的指令，敵損含全軍戰果。出動、抵達、經濟目標開火為四席合計。':c?'Civil 保留攔截兵的戰術命令。Horizon 依現場預約兵壽命評估增車與大礦工。Crown 兩者合併。候選須在兩圖的平均發展與淨收入都贏過另外三家，兩項最低席與戰損不輸 RallyFix，並有實際觸發。':'Survey 讓偵察兵查清外房周圍的主房。Market 把較少競爭或已有回款的礦線排前面。Atlas 兩者合併。各項改動須有觸發，平均發展及末段淨收入都要超過 Horizon，兩項最低席和戰損不能退步。僅我相鄰的採出由賽後統計。'
      const verdict=g.repeat.length?g.repeat.join('、')+' 在兩張圖都通過。':'沒有候選在兩張圖都通過。'
      $('matchDecision').textContent=verdict+(c||p||w||final?(g.byTwenty.length?g.byTwenty.join('、')+' 也達到兩圖領先 20% 的目標。':'兩圖都領先最強對手 20% 的目標仍未達成。'):'')
      table('matchOverall',['策略','單局第一','發展均分','淨收入 / tick','外礦交回','戰損造價'],
        g.overall.map(r=>[r.version,r.wins,...[r.score,r.tail,r.delivery,r.lost].map(fmt)]))
      map.replaceChildren(...g.maps.map(m=>new Option(m.seed,m.seed)))
      for(const picker of [focus,base])picker.replaceChildren(...g.maps[0].table.map(r=>new Option(r.version,r.version)))
      focus.selectedIndex=3
      base.selectedIndex=(life||landing||renew||pace||anchor)?2:div?1:w?2:p?1:0
      map.onchange()
    }
    map.onchange=()=>{
      const g=group(),m=g.maps.find(a=>a.seed===+map.value),c=g.key==='crown',p=g.key==='picket',w=g.key==='wing',div=g.key==='dividend',life=g.key==='lifeline',landing=g.key==='landing',harbor=g.key==='harbor',renew=harbor||g.key==='succession',pace=g.key==='pace',anchor=g.key==='anchor',final=anchor||div||life||landing||renew||pace||g.key==='masters'
      $('matchSeed').textContent=m.seed
      const extra=div?['終局擴充座數','建造','孵化','大單','戰鬥大單','領先幅度']:final?['同場第一','軍費','升級','領先幅度']:w?['同場第一','主力以外採出','派出','抵達','抵達後回款']:p?['出動','抵達','經濟目標開火','敵損造價']:c?['指令衝突','大礦工','加車']:['偵察改道','投資改派成交','僅我相鄰採出']
      table('matchSummary',['策略','平均發展','最低席發展','淨收入 / tick','最低席收入','外礦交回','戰損造價',...extra,'本圖'],m.table.map((r,i)=>[
        r.version,...[r.growth,r.weakest,r.tail,r.floor,r.delivery,r.lost,...(div?[r.ext,r.build,r.spawn,r.big,r.war]:final?[r.wins,r.military,r.upgrades]:w?[r.wins,r.rest,r.sent,r.arrived,r.returned]:p?[r.sent,r.arrivals,r.economic,r.enemyLoss]:c?[r.commands,r.dig,r.truck]:[r.redirect,r.paid,r.secured])].map(fmt),
        ...(final?[pct(100*r.lead)]:[]),!final&&i<(p||w?2:1)?'對照':m.passes.includes(r.version)?'通過':'未通過']))
      const where=g.steps.filter(r=>r.seed===m.seed&&r.rotation===0)
      $('anchorReview').hidden=!anchor
      if(anchor){
        const records=g.anchor.filter(s=>s.seed===m.seed).sort((a,b)=>a.seat-b.seat)
        table('anchorSlots',['起點','Harbor 零 WORK','Anchor 零 WORK','讓位','暫停','優先補人開孵','轉派空車','預約總數','其中爭礦'],records.map(({room,a,b})=>
          [room,...[b.blocked,a.blocked,a.relieved,a.pause,a.rescues,a.divert,a.starts,a.paid].map(fmt)]))
        table('anchorBalance',['起點','交回差','升級差','發展差','末段收入差 / tick','戰損差','同時刻回放'],records.map(r=>{
          const t=Math.max(1,(r.events[0]?.t||101)-100)
          const link=(name,index,rotation)=>'<a href="../four/#'+[r.seed,rotation,t,-1,index].join('/')+'">'+name+'</a>'
          return [r.room,...[r.delivered,r.upgrades,r.growth,r.tail,r.loss].map(fmt),link('Harbor',2,r.reference)+' ／ '+link('Anchor',3,r.rotation)]
        }))
        const selector=$('anchorSeat')
        selector.replaceChildren(...records.map(s=>new Option(s.room,String(s.seat))))
        selector.onchange=()=>{
          const r=records.find(s=>s.seat===+selector.value)
          const probe=data.openingAnchor
          $('anchorProbe').hidden=!(probe&&probe.seed===r.seed&&probe.home===r.room)
          if(!$('anchorProbe').hidden){
            $('anchorBefore').textContent='截至 T850，8 局的全場單位軌跡共有 '+probe.paths+' 種。檢查項目包括位置、血量、攜帶能源與孵化狀態。下表為各局累計值，戰損按被對手擊殺的單位造價統計。'
            table('anchorOpening',['策略','重跑','T900 外礦交回','首次讓位','首次暫停','礦工開孵','外礦採出','外礦交回','軍費','戰損','升級','發展分'],
              probe.runs.map(a=>[a.arm,a.repeat,...[a.early.delivered,a.firstRelief,a.firstPause,a.miners,a.end.mined,a.end.delivered,a.end.military,a.end.lost,a.end.upgrades,a.end.score].map(fmt)]))
            table('anchorFront',['策略','重跑','攔截兵造價','首張補人 tick','兩房採出','首張可改排列 tick'],
              probe.runs.map(a=>[a.arm,a.repeat,...['spend','next','mined'].map(k=>a.byRoom.map(b=>fmt(b[k])).join(' ／ ')),fmt(a.eligible)]))
          }
          const labels={injured:'WORK 全毀讓位',pause:'暫停增派',restore:'優先補人報價',rescue:'優先補人開孵',claim:'爭礦預約兵開孵',divert:'改派空車'}
          const flow=(e,k)=>e.before?.[k]==null||e.after?.[k]==null?'—':fmt(e.before[k])+' → '+fmt(e.after[k])
          table('anchorMines',['外礦房',...m.table.map(x=>x.version),'我方預約 ／ 對手預約 ／ 敵兵'],r.sites.map(({room,index,cells})=>{
            const a=cells[3]
            return [room,...cells.map(c=>'<a href="../four/#'+[r.seed,c.rotation,10000,index,c.watch].join('/')+'">'+fmt(c.early)+' → '+fmt(c.late)+'</a>'),[a.reserve,a.rival,a.armed].map(fmt).join(' ／ ')]
          }))
          $('anchorCount').textContent=r.room+' 共記錄 '+r.events.length+' 組決策，按取樣時間排列。'
          table('anchorTimeline',['取樣 tick','決策','次數','房間','我方採出','對手採出','我方預約取樣','全隊交回','回放'],r.events.map(e=>
            ['T'+fmt(e.t),labels[e.action],e.n,e.room||'—',flow(e,'own'),flow(e,'theirs'),flow(e,'held'),flow(e,'income'),
            '<a href="../four/#'+[r.seed,r.rotation,Math.max(1,e.t-100),e.k,3].join('/')+'">往前 100 tick ↗</a>']))
        }
        selector.onchange()
      }
      $('paceReview').hidden=!pace
      if(pace){
        const t=m.table[3].pace
        const trial=where.map(r=>({...g.sizes.find(a=>a.seed===m.seed&&a.seat===r.seat),room:r.room}))
        $('paceNote').textContent=trial.filter(r=>r.orders.count).length+' 席實際縮車，合計 '+fmt(t.count)+' 輛，其中 '+fmt(t.reserved)+' 輛按持續預約產量估算。'+
          '相對同起點 Harbor，發展分較高有 '+trial.filter(r=>r.growth>0).length+' 席，外礦交回扣車費增加有 '+trial.filter(r=>r.back>r.truck).length+' 席。'
        table('paceRoles',['訂單來源','實際開孵','車費','卸貨量','扣車費後'],Object.entries({advance:'提前接班',replace:'到期換車',scale:'一般加車'}).map(([k,name])=>
          [name,...[t[k],t[k+'Paid'],t[k+'Back'],t[k+'Back']-t[k+'Paid']].map(fmt)]))
        table('pacePlaces',['起點','縮車','交回差','車費差','扣車費後差','發展差','末段收入差 / tick','戰損差','同時間回放'],trial.map(r=>{
          const link=(v,j,k)=>'<a href="../four/#'+[r.seed,j,Math.max(1,(r.orders.first||101)-100),-1,k].join('/')+'">'+v+'</a>'
          return [r.room,...[r.orders.count,r.back,r.truck,r.back-r.truck,r.growth,r.net,r.lost].map(fmt),
            link('Harbor',r.reference,2)+' ／ '+link('Pace',r.rotation,3)]
        }))
        const old=data.paceHistory
        $('fallbackHistory').hidden=!old
        if(old){
          const a=old.all
          $('fallbackCount').textContent=old.maps+' 張舊圖、'+old.runs+' 場、'+old.seats+' 席中，'+old.eligible+' 席達到觀察標準，'+a.n+' 席主力外房採出減半。其中 '+a.offset+' 席靠其他房補回採出，'+a.paid+' 席交回沒有下降。可比的 '+a.known+' 席裡，有 '+a.match+' 席的原次席房仍是其他房中產量最高的。'
          table('fallbackRows',['地圖','起點','選手','原主力','前後採出','其他房增減','交回增減','次席房','中場回放'],old.cases.slice().sort((a,b)=>a.delivery-b.delivery).map(r=>{
            const href='../four/#'+[replayKey(r.study,r.seed),r.rotation,10000,r.index,r.watch].join('/')
            return [r.seed,r.home,r.version,r.room,fmt(r.before)+' → '+fmt(r.after),fmt(r.gain),fmt(r.delivery),
              (r.runnerUp||'—')+' → '+(r.strongest||'—'),'<a href="'+href+'">看主力 ↗</a>']
          }))
        }
        const player=$('frontPlayer'),home=$('frontHome')
        player.replaceChildren(...m.table.map(t=>new Option(t.version,t.version)))
        player.value='Pace'
        home.onchange=()=>{
          const r=g.mining.find(x=>x.seed===m.seed&&x.version===player.value&&x.home===home.value)
          const pair=(a,b)=>fmt(a)+' → '+fmt(b)
          $('frontNote').textContent='輪換 '+(r.rotation+1)+'，外礦採出 '+pair(...r.harvest)+'，交回 '+pair(...r.income)+'。'
          table('frontMines',['外房','我方採出','對手','對手採出','我方礦工','敵方攔截兵','雙方同房','敵方預約'],r.rooms.map(({room,index,start:a,late:b,byRival:[top]})=>{
            const link='../four/#'+[r.seed,r.rotation,10000,index,r.watch].join('/')
            return ['<a href="'+link+'">'+room+' ↗</a>',pair(a.own,b.own),top.after||top.before?top.version:'—',pair(top.before,top.after),
              ...['miners','armed','both','rival'].map(k=>pair(a[k],b[k]))]
          }))
        }
        player.onchange=()=>{
          const legs=g.mining.filter(x=>x.seed===m.seed&&x.version===player.value)
          legs.sort((a,b)=>a.harvest[1]-a.harvest[0]-(b.harvest[1]-b.harvest[0]))
          const prev=home.value
          home.replaceChildren(...legs.map(r=>new Option(r.home,r.home)))
          if(legs.some(r=>r.home===prev))home.value=prev
          home.onchange()
        }
        home.replaceChildren()
        player.onchange()
        table('paceWhy',['起點','預算不符','主房或風險','回款不足','運力已足','收益不足','符合','開孵','原報價合計','實付合計'],trial.map(({room,orders:a})=>
          [room,...[a.budget,a.unsafe,a.receipts,a.covered,a.price,a.fit,a.count,a.wanted,a.paid].map(fmt)]))
      }
      $('harborReview').hidden=!harbor
      if(harbor){
        const records=where.map(r=>({...g.alerts.find(a=>a.seed===m.seed&&a.seat===r.seat),room:r.room}))
        const net=records.reduce((acc,r)=>acc+r.vsOld.delivery-r.vsOld.trucks,0)/4
        const a=m.table[3].alert
        $('harborNote').textContent='這張圖輪四席，警報期間新增 '+fmt(a.started)+' 輛車，交回 '+fmt(a.tagged)+'，造價 '+fmt(a.paid)+'。與上一輪同圖同座比較，全部外礦交回扣車費後每局差 '+fmt(net)+'。'
        table('harborTable',['起點','新增車','新車造價','新車交回','總交回差','總車費差','收入差 / tick','發展差','同期回放'],records.map(({room,alert:a,vsOld:d,rotation:j})=>{
          const link=(key,v)=>'<a href="../four/#'+[replayKey(key,m.seed),j,Math.max(1,(a.first||101)-100),-1,3].join('/')+'">'+v+'</a>'
          return [room,...[a.started,a.paid,a.tagged,d.delivery,d.trucks,d.tail,d.growth].map(fmt),link('succession','前輪')+' ／ '+link('harbor','本輪')]
        }))
        table('harborGates',['起點','常規補車','路況或風險','採礦不足','回本或缺口','主房優先','暫停','路線未確認','近期交回少','正常開放','警報報價','選中','嘗試','缺錢'],records.map(({room,alert:a})=>
          [room,...[a.ordinary,a.reach+a.risk,a.mine,a.profit+a.price,a.home,a.policy,a.unsafe,a.cold,a.open,a.bid,a.selected,a.attempt,a.short].map(fmt)]))
        const hist=g.audits.filter(r=>r.seed===m.seed)
        $('harborNoise').textContent='四席中有 '+hist.filter(r=>r.before).length+' 席在新規則首次報價前就出現差異。分差不能全部歸因於接班。'
        table('harborHistory',['起點','減車時段','前輪報價','本輪報價','本輪提前開孵','首次差異','首次警報報價','首次警報開孵'],hist.map(r=>
          [r.room,fmt(r.from)+'–'+fmt(r.to),...[r.original,r.offered,r.advance,r.firstDiff,r.firstBid,r.firstSpawn].map(fmt)]))
        const picker=$('harborSeat')
        picker.replaceChildren(...records.map(r=>new Option(r.room,r.seat)))
        picker.onchange=()=>{
          const lanes=records.find(r=>r.seat===+picker.value).lanes.filter(l=>l.room)
          table('harborLanes',['礦房','礦點末碼','全線交回','安全未確認','近期交回少','警報報價','選中','缺錢','新車','新車費','新車交回'],lanes.map(a=>
            [a.room,a.line.slice(-5),...[a.credit||0,a.unsafe,a.cold,a.bid,a.selected,a.short,a.started,a.paid,a.tagged].map(fmt)]))
        }
        picker.onchange()
      }
      $('renewReview').hidden=!renew
      $('renewFleet').hidden=!renew
      if(renew){
        table('renewPairs',['起點','接班下單','交回差','車費差','扣車費後差額','收入差 / tick','發展差','同時間回放'],where.map(row=>{
          const a=g.handovers.find(x=>x.seed===m.seed&&x.seat===row.seat)
          const link=(v,j,k)=>'<a href="../four/#'+[replayKey(g.key,a.seed),j,Math.max(1,(a.first||101)-100),-1,k].join('/')+'">'+v+'</a>'
          return [row.room,...[a.bought,a.del,a.cost,a.del-a.cost,a.net,a.score].map(fmt),
            link('原版',a.reference,2)+' ／ '+link('接班',a.rotation,3)]
        }))
        table('renewTotals',['策略','提出報價','選中','嘗試','成交車數','接班車費','帶貨進房','全部外礦車費 / 局'],m.table.map(t=>{
          const s=t.renew
          return [t.version,...[s.offered,s.chosen,s.tried,s.advanced,s.paid,s.advancedReturns,s.truckSpend].map(fmt)]
        }))
      }
      $('fleetReview').hidden=!g.fleet
      if(g.fleet){
        const picker=$('fleetPlayer')
        picker.replaceChildren(...m.table.map(r=>new Option(r.version,r.version)))
        picker.selectedIndex=3
        picker.onchange=()=>{
          const selections=g.fleet.filter(r=>r.seed===m.seed&&r.version===picker.value).sort((a,b)=>b.loss-a.loss)
          if(renew){
            const detail=(id,head,keys)=>table(id,['起點',...head],selections.map(r=>{
              const s=r.steps[1].renew
              return [r.room,...keys.map(k=>fmt(s[k]))]
            }))
            detail('renewExit',['投入現役','壽命到期','受擊消失','轉職或失去標記','原因未明','接班下單'],['entered','expired','hit','changed','other','advanced'])
            table('renewBids',['起點','排程到期','報價','選中','嘗試','接班下單','孵化支出','軍費','外礦車費'],selections.map(r=>{
              const b=r.steps[1],s=b.renew
              return [r.room,...[s.due,s.offered,s.chosen,s.tried,s.advanced,b.spawn,b.military,b.paid].map(fmt)]
            }))
            detail('renewQueue',['車單狀態','外採受限','主房條件未齊','孵化中','其餘'],['cleared','hold','home','busy','free'])
          }
          table('fleetRows',['起點','減車時段','現役車','新車','車費','全軍受擊消失','前段交回','當段交回','後段交回','回放'],selections.map(r=>{
            const [a,b,c]=r.steps
            const url='../four/#'+[replayKey(g.key,r.seed),r.rotation,b.from-100,-1,r.watch].join('/')
            return [r.room,fmt(b.from)+'–'+fmt(b.to),b.start+' → '+b.end,
              ...[b.born,b.paid,b.removals,a.del,b.del,c.del].map(fmt),'<a href="'+url+'">看減車 ↗</a>']
          }))
        }
        picker.onchange()
      }
      $('supplyReview').hidden=!g.supply
      $('landingReview').hidden=!landing
      if(landing){
        const p=m.table[2],q=m.table[3],ratio=t=>pct(100*t.back/t.cargo)
        $('landingNote').textContent='折返貨量占進房貨量的比例，Lifeline 為 '+ratio(p.traffic)+'，Landing 為 '+ratio(q.traffic)+
          '。每局平均外礦交回差 '+fmt(q.delivery-p.delivery)+'，末段每 tick 淨收入差 '+fmt(q.tail-p.tail)+'。'
        table('landingTotals',['策略','帶貨進房','立即折返','進房貨量','折返貨量','折返占比','外礦車費','外礦交回'],m.table.map(r=>{
          const t=r.traffic
          return [r.version,...[t.entries,t.bounces,t.cargo,t.back].map(fmt),ratio(t),fmt(t.truckSpend),fmt(r.delivery)]
        }))
        table('landingPairs',['起點','原版折返占比','新版折返占比','原版回放','新版回放','新指令','走進內圈'],where.map(row=>{
          const find=version=>g.crossings.find(x=>x.seed===m.seed&&x.room===row.room&&x.version===version)
          const a=find('Lifeline'),b=find('Landing')
          const link=(r,i,t)=>'<a href="../four/#'+[m.seed,r.rotation,Math.max(1,(t||8100)-100),-1,i].join('/')+'">'+
            (t?'T'+fmt(t)+' 前':'中期')+' ↗</a>'
          return [row.room,ratio(a),ratio(b),link(a,2,a.firstBack),link(b,3,b.first),fmt(b.moves),fmt(b.cleared)]
        }))
        table('landingBudget',['起點','交回差','車費差','扣車費後差額','末段收入差 / tick','發展差'],where.map(row=>{
          const find=version=>g.crossings.find(x=>x.seed===m.seed&&x.room===row.room&&x.version===version)
          const a=find('Lifeline'),b=find('Landing')
          const receipts=b.delivered-a.delivered,fee=b.truckSpend-a.truckSpend
          return [row.room,...[receipts,fee,receipts-fee,b.tail-a.tail,b.growth-a.growth].map(fmt)]
        }))
      }
      if(g.supply){
        const s=m.supply,rows=g.supply.filter(r=>r.seed===m.seed)
        const mean=k=>rows.reduce((sum,r)=>sum+r.opening[k].score,0)/rows.length
        $('openingFinding').textContent='Lifeline 相對 Dividend 的四席平均發展分差，從開局的 '+fmt(mean('before'))+
          ' 變成終局的 '+fmt(mean('end'))+'。其後平均變動 '+fmt(mean('after'))+'。'
        table('openingRows',['起點','對照 tick','當時分差','其後新增分差','終局分差','其後外礦交回差','同一時間的回放'],rows.map(({opening:o})=>{
          const link=(name,leg,role)=>'<a href="../four/#'+[o.seed,leg,o.tick,-1,role].join('/')+'">'+name+'</a>'
          return [o.home,fmt(o.tick),...[o.before.score,o.after.score,o.end.score,o.after.delivered].map(fmt),
            link('Lifeline',o.rotation,3)+' ／ '+link('Dividend',o.other,2)]
        }))
        $('supplyFinding').textContent='四局合計調車 '+fmt(s.assigned)+' tick，其中低於 650 容量時占 '+fmt(s.low)+
          ' tick。直接交貨 '+fmt(s.handoffs)+' 次，共 '+fmt(s.energy)+' 能源。四席中 '+rows.filter(r=>r.delta>0).length+' 席發展分比 Dividend 高。'
        table('supplyRows',['起點','緊急補員','調車 tick','直接交貨次數','交付能源','空手率','升級差','發展差','末段收入差 / tick','回放'],rows.map(r=>{
          const time=Math.max(1,(r.firstPaid||r.first||8000)-100)
          const link='../four/#'+r.seed+'/'+r.rotation+'/'+time+'/-1/3'
          return [r.room,...[r.starts,r.assigned,r.handoffs,r.energy].map(fmt),pct(100*r.dryTicks/r.workTicks),
            ...[r.upgrades,r.delta,r.net].map(fmt),'<a href="'+link+'">'+(r.firstPaid?'首次交貨前':r.first?'首次調車前':'看中期')+' ↗</a>']
        }))
      }
      $('wingReview').hidden=!g.review
      if(g.review)table('wingRows',['起點','主力回款夠','有三兵以上','副線同房','相鄰同房','相鄰缺兵','支援','抵達','隨後回款'],
        g.review.filter(r=>r.seed===m.seed).map(r=>[r.home,r.strong,r.armed,r.contact,r.near,r.alone,r.sent,r.arrived,r.returned]))
      spot.replaceChildren(...where.map(r=>new Option(r.room,r.seat)))
      spot.onchange()
    }
    spot.onchange=period.onchange=()=>{
      const g=group(),m=g.maps.find(a=>a.seed===+map.value),k=+period.value
      const rows=g.steps.filter(r=>r.seed===m.seed&&r.seat===+spot.value)
      focus.onchange()
      const detail=Number.isFinite(rows[0].steps[k].build)
      $('matchLedger').hidden=!detail
      if(detail)table('ledgerRows',['策略','主房採出','外礦交回','軍費','其他孵化','建造','維修與塔耗','淨收入','擴充座數'],
        m.table.map(({version})=>{
          const targets=g.steps.filter(r=>r.seed===m.seed&&r.version===version)
          const avg=key=>targets.reduce((sum,r)=>sum+r.steps[k][key],0)/targets.length
          return [version,...[avg('home'),avg('del'),avg('military'),avg('spawn')-avg('military'),
            avg('build'),avg('repair')+avg('tower'),avg('net'),avg('ext')].map(fmt)]
        }))
      table('matchPeriodRows',['策略','外出礦工','產出房','採出','交回','軍費','淨收入 / tick','升級','CPU','回放'],m.table.map(({version},i)=>{
        const r=rows.find(x=>x.version===version),s=r.steps[k]
        const link='../four/#'+replayKey(g.key,r.seed)+'/'+r.rotation+'/'+(5000*k||1)+'/-1/'+i
        return [version,...[s.miners,s.producing,s.remote,s.del,s.military,s.net/5000,s.upgrades,s.cpu].map(fmt),'<a href="'+link+'">看此段 ↗</a>']
      }))
    }
    study.value=data.trials.some(g=>g.key===which)?which:data.trials[0].key
    study.onchange()
    if(which==='anchor'&&study.value==='anchor'&&group().maps.some(m=>m.seed===+t)){
      map.value=t
      map.onchange()
      const picker=$('anchorSeat')
      const target=[...picker.options].find(o=>o.text===room)
      if(target){picker.value=target.value;picker.onchange()}
    }
    $('matchExample').onclick=()=>{
      study.value='crown'
      study.onchange()
      map.value='556291065'
      map.onchange()
      spot.value=String(group().steps.find(r=>r.seed===+map.value&&r.room==='W3N3').seat)
      period.value='3'
      spot.onchange()
    }
  }
  if(data.seats?.length){
    $('seats').hidden=false
    const map=$('seatMap'),spot=$('seatRoom')
    const names={joint:'防守換位',captain:'護航指揮權',growth:'產能',reinvest:'再投資',expansion:'擴張',lease:'預約接班',challenge:'聯賽挑戰',defend:'聯賽衛冕',crown:'護航與擴產複驗',atlas:'偵察與投資',picket:'外礦牽制',wing:'分線護航',masters:'跨組複賽',dividend:'分批擴建',lifeline:'Lifeline 升級供糧',landing:'Landing 邊界折返',succession:'Succession 外礦接班',harbor:'Harbor 分線接班',pace:'Pace 按運力縮車',anchor:'Anchor 礦權與復產',explore:'提出假說的十圖'}
    table('frontResults',['對照','地圖數','有候選','含第一名','選中機率','隨機機率','分數差'],data.fronts.map(r=>
      [names[r.group],r.maps,r.eligible,r.hit,pct(100*r.chance),pct(100*r.random),pct(100*r.lift)]))
    const rows=data.seats
    const mean=k=>pct(100*rows.reduce((s,x)=>s+x.shares[k],0)/rows.length)
    $('seatSummary').textContent=new Set(rows.map(r=>r.seed)).size+' 張圖、'+rows.length*4+' 局，每輪每圖等權，含重測。發展分變異中，出生點平均占 '+mean('seat')+'，版本平均占 '+mean('version')+'。以下可分圖檢查。'
    for(const [i,r]of rows.entries())map.add(new Option(names[r.study]+' · '+r.seed,i))
    map.onchange=()=>{
      const {seats,shares}=rows[+map.value]
      $('seatShares').textContent=['出生點','版本','場次','其餘'].map((t,i)=>t+' '+pct(100*shares[['seat','version','rotation','residual'][i]])).join('　')
      table('seatTable',['起點','選址候選','鄰房數','僅我相鄰','同場第一','發展分','主房採出','外礦採出','交回','最大外礦來源'],seats.map(r=>{
        const p=rows[+map.value].fronts[r.seat]
        return [r.room,p.selected?'✓':'—',p.neighbors,p.solo.join('、')||'—',r.wins+' / 4',...[r.growth,r.home,r.away,r.delivered].map(fmt),r.sources[0]?.room||'—']
      }))
      spot.replaceChildren(...seats.map(r=>new Option(r.room,r.seat)))
      spot.value=seats.reduce((a,b)=>a.growth>b.growth?a:b).seat
      spot.onchange()
    }
    spot.onchange=()=>{
      const {seed,seats}=rows[+map.value],r=seats[+spot.value]
      table('seatOre',['外房','本家採出','三家對手合計採出','占本家外採'],r.sources.map(q=>[q.room,fmt(q.own),fmt(q.rivals),pct(100*q.own/r.away)]))
      $('seatReplays').replaceChildren(...r.legs.map(x=>{
        const a=document.createElement('a')
        a.href='../four/#'+replayKey(rows[+map.value].study,seed)+'/'+x.rotation+'/20000/-1/'+x.watch
        a.textContent=x.version+' · '+fmt(x.growth)+' ↗'
        return a
      }))
    }
    map.onchange()
  }
  if(data.coverage?.length){
    $('coverage').hidden=false
    const group=$('coverageStudy'),version=$('coverageFocus'),scope=$('coverageFilter')
    const names={joint:'原始換位',captain:'護航指揮權',lease:'接班與擴產',crown:'護航與擴產複驗',atlas:'偵察與投資',picket:'外礦牽制',wing:'分線護航',masters:'跨組複賽',dividend:'分批擴建',lifeline:'Lifeline 升級供糧',landing:'Landing 邊界折返',succession:'Succession 外礦接班',harbor:'Harbor 分線接班',pace:'Pace 按運力縮車',anchor:'Anchor 礦權與復產'}
    for(const d of data.coverage)group.add(new Option(names[d.key],d.key))
    group.value=data.coverage.at(-1).key
    const study=()=>data.coverage.find(x=>x.key===group.value)
    version.onchange=scope.onchange=()=>{
      const s=study(),focus=s.totals.findIndex(x=>x.version===version.value)
      const rows=s.rows.filter(x=>x.version===version.value).flatMap(r=>r.events.filter(e=>
        scope.value==='all'||(scope.value==='late'?e.delay==null:e.delay===50)).map(e=>{
        const jump='../four/#'+replayKey(s.key,r.seed)+'/'+r.rotation+'/'+(e.tick-100)+'/'+e.index+'/'+focus
        return [r.seed,r.rotation+1,e.room,fmt(e.tick),e.delay==null?'超過 600':fmt(e.delay),
          fmt(e.before),fmt(e.after),'<a href="'+jump+'">中斷前 100 tick ↗</a>']
      }))
      table('coverageList',['地圖','輪換','外房','中斷 tick','恢復耗時','前 200 採出','後 600 採出','回放'],rows)
      if(!rows.length)$('coverageList').textContent='這個條件下沒有紀錄。'
    }
    group.onchange=()=>{
      const {totals}=study()
      table('coverageTotals',['版本','預約房次','單兵在場','中斷','600 內恢復','恢復中位 tick','對手取得','後續低產'],
        totals.map(r=>[r.version,...[r.held,r.single,r.breaks,r.returned,r.median,r.reclaim,r.dry].map(fmt)]))
      version.replaceChildren(...totals.map(r=>new Option(r.version,r.version)))
      version.value=totals.some(r=>r.version==='RallyFix')?'RallyFix':totals[0].version
      version.onchange()
    }
    group.onchange()
    if(data.lease){
      const {maps,repeat}=data.lease
      $('leaseDetail').hidden=false
      $('leaseVerdict').textContent=repeat.length?repeat.join('、')+' 在兩張圖都通過。':'沒有新策略在兩張圖都通過。'
      table('leaseTable',['地圖','版本','平均發展','最低發展','末段淨收入','最低淨收入','交回','接班付款次數','大礦工付款次數','增車付款次數','回放'],
        maps.flatMap(m=>m.table.map((r,i)=>[m.seed,r.version,...[r.growth,r.weakest,r.tail,r.floor,r.delivery,r.renew,r.dig,r.truck].map(fmt),
          '<a href="../four/#'+m.seed+'/0/20000/-1/'+i+'">輪換 1 ↗</a>'])))
    }
  }
  if(data.joint){
    $('joint').hidden=false
    const {seeds,maps,results}=data.joint
    for(const seed of seeds){
      const a=document.createElement('a')
      a.href='../four/#'+seed+'/0/20000/-1/0'
      a.textContent='地圖 '+seed+' ↗'
      $('jointLinks').append(a)
    }
    $('jointNote').textContent=maps?'RallyFix 兩圖均分第一。加上整套防守後，Rally4 平均戰損造價少 16.0%，但交貨少 16.3%、發展少 8.0%。同一套改動接在 V22 上，平均發展多 1.0%。':'已鎖定兩張圖與八組起點，全部對局完成後再比較。'
    if(results){
      const versions=maps[0].table.map(r=>r.version)
      const lineup=(a,k)=>results.filter(r=>r.seed===a.seed&&r[k]===a[k])
      table('jointMeans',['版本','同場第一','同起點第一','平均發展','最弱發展','末段收入','交貨','升級','戰損造價'],versions.map(v=>{
        const rs=results.filter(r=>r.version===v)
        const wins=k=>rs.filter(r=>lineup(r,k).every(o=>o===r||o.growth<r.growth)).length+' / '+rs.length
        const avg=k=>rs.reduce((n,r)=>n+r[k],0)/rs.length
        return [v,wins('rotation'),wins('seat'),...[avg('growth'),Math.min(...rs.map(r=>r.growth)),avg('tail'),avg('delivered'),avg('upgrades'),avg('lost')].map(fmt)]
      }))
      const picker=$('jointTrial'),groups=[]
      $('jointPicker').hidden=false
      for(const seed of seeds)for(const key of ['rotation','seat'])for(let i=0;i<4;i++){
        const label=key==='rotation'?'輪換':'起點'
        picker.add(new Option(seed+' · '+label+' '+(i+1),groups.length))
        groups.push(lineup({seed,[key]:i},key))
      }
      picker.onchange=()=>table('jointSeats',['版本','輪換','起點','發展','末段收入','交貨','升級','戰損造價','回放'],groups[+picker.value].slice().sort((a,b)=>b.growth-a.growth).map(r=>
        [r.version,r.rotation+1,r.seat+1,...[r.growth,r.tail,r.delivered,r.upgrades,r.lost].map(fmt),
          '<a href="../four/#'+r.seed+'/'+r.rotation+'/20000/-1/'+versions.indexOf(r.version)+'">看終局 ↗</a>']))
      picker.onchange()
      if(data.quarters){
        $('quarterView').hidden=false
        const scope=$('quarterScope'),end=$('quarterEnd')
        const slices=[data.quarters]
        scope.add(new Option('兩圖八局平均',0))
        for(const seed of seeds)for(let seat=0;seat<4;seat++){
          const sample=data.quarters.filter(r=>r.seed===seed&&r.seat===seat)
          scope.add(new Option(seed+' · '+sample[0].room,slices.length))
          slices.push(sample)
        }
        scope.onchange=end.onchange=()=>{
          const slot=+end.value
          table('quarterTable',['版本','產出房','外出礦工','遇敵房','外礦採出','交回','主房採出','淨收入 / tick','升級','CPU','超額','回放'],versions.map((v,i)=>{
            const rs=slices[+scope.value].filter(r=>r.version===v),r=rs[0]
            const avg=k=>rs.reduce((n,x)=>n+x.steps[slot][k],0)/rs.length
            const jump='../four/#'+r.seed+'/'+r.rotation+'/'+(slot*5000||1)+'/-1/'+i
            return [v,...['producing','miners','coexist','remote','del','home'].map(k=>fmt(avg(k))),
              fmt(avg('net')/5000),fmt(avg('upgrades')),fmt(avg('cpu')),pct(avg('over')),
              rs.length===1?'<a href="'+jump+'">看起點 ↗</a>':'—']
          }))
        }
        scope.onchange()
      }
    }
    if(data.captain){
      $('captain').hidden=false
      table('captainScores',['地圖','版本','平均發展','最低發展','末段收入','交貨','戰損','保留攻擊','保留機動','掩護判定'],data.captain.maps.flatMap(m=>m.table.map(r=>[
        m.seed,r.version,...[r.growth,r.weakest,r.tail,r.delivery,r.lost,r.fight,r.flee+r.hold,r.cover].map(fmt)])))
    }
    if(maps)table('jointScores',['地圖','版本','平均發展','最低發展','末段收入 / tick','交貨','升級','戰損造價'],
      maps.flatMap(m=>m.table.map(r=>[m.seed,r.version,...[r.growth,r.weakest,r.tail,r.delivery,r.upgrades,r.lost].map(fmt)])))
  }
  if(data.gate){
    $('gate').hidden=false
    const {war,seen,fresh,peace,schedule,rows}=data.gate
    const picker=$('gateTrial'),results={war,seen,fresh,peace}
    for(const [key,name] of Object.entries({war:'全部七場戰時',seen:'原有四場',fresh:'新增三場',peace:'和平對照'}))
      picker.add(new Option(name,key))
    for(const [trial,c] of Object.entries(schedule))if(trial!=='peace'){
      picker.add(new Option('北線 T'+c.screen+' · 攻堅 T'+c.raid,trial))
      results[trial]=rows.filter(r=>r.trial===trial).map(r=>({...r,n:1,held:+(r.loss===null&&r.towers===2),weakest:r.upgrades}))
    }
    picker.onchange=()=>table('gateScores',['版本','雙塔完好','折返','出口警戒','空車讓路','戰死','戰損造價','受傷','外車交貨','升級','最低升級','庫存','CPU'],
      results[picker.value].map(r=>[r.arm,r.held+' / '+r.n,...[r.reversals,r.heldTicks,r.yieldTicks||0,r.deaths,r.deathCost,r.damage,r.delivered,r.upgrades,r.weakest,r.stock,r.cpu].map(fmt)]))
    picker.onchange()
  }
  if(data.profile){
    const {rows,orders,engine}=data.profile
    $('cpu').hidden=false
    const signed=x=>(x>0?'+':'')+fmt(x)
    const scale=orders[0],restore=orders[2]
    $('freightNote').textContent='Restore 相對 Scale，T900 交回 '+signed(restore.delivered-scale.delivered)+'，車費 '+signed(restore.paid-scale.paid)+'，升級點 '+signed(restore.upgrades-scale.upgrades)+'，倉庫 '+signed(restore.storage-scale.storage)+'。這是單一情境，還不能推算長期淨收入。'
    table('freightTable',['版本','各車開工 / 造價','T259 交回','T900 交回','車費','總孵化費','升級點','倉庫餘額'],orders.map(r=>[
      r.version,r.starts.map(([t,p])=>'T'+t+' / '+p).join(' · ')||'無',...[r.early,r.delivered,r.paid,r.spawn,r.upgrades,r.storage].map(fmt)]))
    table('cpuTable',['版本','前段平均','北線差額','加十隻差額','首 tick','P95','超過 20','每 tick 餘額','保住塔數'],rows.map(r=>[
      r.version,fmt(r.mean),signed(r.line.cpu),signed(r.crew.cpu),r.first,r.cpu.p95,r.over+' / '+r.cpu.n,signed(r.refill),r.towers+' / 2']))
    const lost=rows.filter(r=>r.towers===0)
    $('towerNote').textContent=lost.length?lost.map(r=>r.version+' 在 T625 的兩座塔只剩 '+r.defense625.towers.join(' / ')+'，累計補塔 '+fmt(r.defense625.towerFill)+'。當下孵化能源 '+fmt(r.defense625.bank)+'，倉庫 '+fmt(r.defense625.stock)+'。首座塔於 T'+r.firstLoss+' 被摧毀。').join(' '):'所有版本均至少保住一座塔。'
    $('cpuMethod').textContent='本機官方引擎 '+engine+'，每種情境各一局。P95、超過 20 次數與餘額採用封鎖局 T31–900。餘額按 20 減平均用量估算。塔數為 T900 存量。戰損會改變工作量，CPU 降低也可能源自單位或設施損失。實際 WORLD 用量仍須另測。'
  }
  if(data.growth){
    const {maps,seeds,passed}=data.growth
    $('growth').hidden=false
    for(const seed of seeds){
      const a=document.createElement('a')
      a.href='../four/#'+seed+'/0/15000/-1/0'
      a.textContent='地圖 '+seed+' ↗'
      $('growthLinks').append(a)
    }
    $('growthVerdict').textContent=maps?(passed?'兩圖均通過。':'尚未同時通過兩圖。')+
      maps.map(m=>m.seed+' 相較較強對照 '+(m.advantage>0?'+':'')+pct(m.advantage*100)).join('。'):
      '已鎖定兩張圖。回放可切換玩家，查看容量、擴建原因與當時的運力缺口。'
    if(maps){
      $('growthSummary').hidden=false
      table('growthMean',['策略','平均發展','扣除擴建加分','末段收入 / tick','平均交貨','平均升級','平均建造費','大車','大升級工','大護航兵','大襲擊兵'],
        maps[0].table.map(({version})=>{
          const pairs=maps.map(m=>m.table.find(r=>r.version===version))
          const avg=k=>pairs.reduce((s,r)=>s+r[k],0)/pairs.length
          const large=k=>pairs.reduce((s,r)=>s+(r.high.roles[k]?.large||0),0)
          return [version,...['growth','adjusted','tail','delivered','upgrades','build'].map(k=>fmt(avg(k))),
            ...['rc','u','escort','raid'].map(large)]
        }))
      table('growthScores',['地圖','版本','平均發展分','扣除建築加分','最弱發展分','末段收入 / tick','平均 Extension','建造費','交貨'],maps.flatMap(m=>m.table.map(r=>[
        m.seed,r.version,...[r.growth,r.adjusted,r.weakest,r.tail,r.extensions,r.build,r.delivered].map(fmt)])))
      table('spawnScores',['地圖','版本','大單 / 訂單','最貴單位','容量超過 700 的 tick','孵化忙碌','能源不足','其餘空檔'],maps.flatMap(m=>m.table.map(r=>{
        const h=r.high
        return [m.seed,r.version,h.large+' / '+h.orders,fmt(h.max),fmt(h.ticks),...[h.busy,h.short,h.other].map(n=>pct(n*100/h.ticks))]
      })))
    }
  }
  if(data.investmentSeeds){
    $('invest').hidden=false
    for(const seed of data.investmentSeeds){
      const link=document.createElement('a')
      link.href='../four/#'+seed+'/0/20000/-1/0'
      link.textContent='地圖 '+seed+' ↗'
      $('capitalLinks').append(link)
    }
    const v=data.investment
    $('investmentReadout').hidden=!v
    $('capitalVerdict').textContent=!v?'已排程，等八場結束才計分。':v.repeat.length?
      '兩張圖均通過的策略有 '+v.repeat.join('、')+'。':'目前沒有候選在兩張圖都通過。'
    if(v)table('capitalScores',['地圖','策略','平均發展分','最低發展分','淨收入 / tick','最低收入 / tick','交貨','放行','緩派','通過'],v.maps.flatMap(m=>m.table.map(r=>[
      m.seed,r.version,...[r.growth,r.low,r.tail,r.floor,r.delivery,r.passes,r.waits].map(fmt),r.version==='Rally'?'基準':r.pass?'是':'否'
    ])))
  }
  if(data.screen){
    $('ranking').hidden=false
    table('rank',['策略','選拔分','最差一圖','發展分','末段淨收入 / tick','交貨低點 / tick'],data.screen.map(r=>[r.version,pct(100*r.fitness),pct(100*r.worst),fmt(r.growth),fmt(r.tail),fmt(r.lowDelivery)]))
    $('sense').textContent='晉級 '+data.check.top.join('、')+'。移除發展分會選 '+data.check.withoutGrowth.join('、')+'，移除末段淨收入會選 '+data.check.withoutTail.join('、')+'。'
    if(data.verdict)table('champ',['複賽地圖','策略','均分','起點標準差','交貨','末段淨收入 / tick','移除一席仍領先'],data.verdict.flatMap((m,k)=>m.table.map(r=>[m.seed,r.version,fmt(r.growth),fmt(data.variation[k].policies[r.version].score.sd),fmt(r.delivered),fmt(r.tail),data.variation[k].leaveOneOut.filter(x=>x.winner===r.version).length+' / 4'])))
  }
  if(scrollTarget){
    if(which==='anchor'){
      const picker=$('anchorSeat')
      history.replaceState(null,'','#anchor/'+$('matchMap').value+'/'+picker.selectedOptions[0].text)
    }else history.replaceState(null,'','#'+scrollTarget+(['long','outpost','pursuit','reach','patrol','fork','control','muster'].includes(scrollTarget)?'/'+$(scrollTarget+'Pick').value:''))
    $(which==='anchor'&&room&&!$('anchorProbe').hidden?'anchorProbe':scrollTarget).scrollIntoView()
  }
}
main().catch(error)
