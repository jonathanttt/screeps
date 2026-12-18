'use strict'
// Build one file that works offline as well as in a browser on a static host.
// Reuse the pinned V9 map renderer, controls, typography and charts.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8').replaceAll('\r\n','\n')
function edit(s,a,b){
  assert.equal(s.split(a).length,2,'V9 template drift: '+a)
  return s.replace(a,()=>b)
}
function range(s,a,b,str){
  const i=s.indexOf(a),j=s.indexOf(b,i+1)
  assert(i>=0&&j>i,'V9 template drift: '+a+'/'+b)
  return s.slice(0,i)+str+s.slice(j)
}
function code(){
  let s=read('../../docs/v9/v9.js')
  s=range(s,'const raw=','if (!runs.length)',[
    'const runs=window.ECO.runs, idOf=r=>r.id, recover=""',
    'const rule=r=>({open:"V9 自由",center:"V9 中央",rush:"搶占",avoid:"避戰",split:"分散",dynamic:"動態"})[r.mode]',
    'const byID=new Map(runs.map(r=>[idOf(r),r]))',''
  ].join('\n'))
  s=range(s,'function table(){','function preview(r){',read('dashboard.js')+'\n'+read('growth.js')+'\n'+read('macro.js')+'\n')
  s=range(s,'function fail(id,error){',"$('seed').disabled=false",'')
  s=range(s,'for(const r of runs)$(\'seed\').append',"window.addEventListener('hashchange'",[
    "for(const r of runs)$('seed').append(new Option(r.seed+' · '+rule(r),idOf(r)))",
    "$('seed').onchange=()=>request(byID.get($('seed').value),frame?.tick)",''
  ].join('\n'))
  s=edit(s,"request(byID.get(location.hash.slice(1))||runs.find(r=>r.mode==='open')||runs[0])",
    "request(byID.get(location.hash.slice(1))||(isPreview?runs.find(r=>r.mode==='split'):ranked.find(r=>!['open','center'].includes(r.mode)))||runs[0])")
  s=edit(s,'const targets=()=>[...new Set(run.players.map(p=>p.target))]','const targets=()=>[...new Set(run.players.flatMap((p,i)=>atSide(run,i)))]')
  s=edit(s,"const common=shared()&&targets().includes(j)","const common=shared()&&j===4")
  s=edit(s,"[run.players[0].target,'西北遠礦',0]","[atSide(run,0).at(-1),'西北遠礦',0]")
  s=edit(s,"[run.players[1].target,'東南遠礦',1]","[atSide(run,1).at(-1),'東南遠礦',1]")
  s=edit(s,"const selected=opt.room===p.target","const selected=atSide(run,i).includes(opt.room)")
  s=edit(s,'✓ 為本場目標。','✓ 為策略涵蓋的房間，實際採量見上方。')
  s=range(s,'function contest(){','const statistics=','')
  s=edit(s,'contest();construction()','economyOre();construction()')
  s=edit(s,'const el=cards[i],pct=Math.min(100,100*s.upgrades/585200)',"const el=cards[i],pct=s.rcl>=5?Math.min(100,100*s.progress/1215000):Math.min(100,100*s.upgrades/585200)")
  s=edit(s,"'RCL '+s.rcl+' · '+(pct>=100?100:Math.floor(pct))+'%'","'RCL '+s.rcl+' · 往 '+(s.rcl>=5?6:5)+' '+Math.floor(pct)+'%'")
  s=edit(s,'進度條以升至 RCL 5 所需的 585,200 點為目標，達標後仍可累積點數。','進度條先顯示通往 RCL 5 的累計進度，達標後切換為往 RCL 6 的進度。')
  s=edit(s,"  const entries=[]","  const entries=[]\n  const changes=[...new Set(run.players.map(p=>p.decision?.switchTick).filter(Boolean))]\n  for(const tick of changes)entries.push({key:'switch',tick,name:'轉往鄰房'})")
  s=edit(s,"  quick.append(jump(end(run)===run.limit||completion(run).every(Boolean)?'完賽':'末筆',end(run),'finish'))",
    "  for(const t of [30000,40000,50000])if(end(run)>=t)quick.append(jump('T'+fmt(t),t,'t'+t))\n  if(end(run)!==50000)quick.append(jump(isPreview?'末筆':'完賽',end(run),'finish'))")
  s=edit(s,"for(const row of $('diffRows').children)row.classList.toggle('active',byID.get(row.dataset.id).seed===r.seed)",
    "for(const row of document.querySelectorAll('#diffRows tr,#checkpointRows tr'))row.classList.toggle('active',row.dataset.id===r.id)")
  s=range(s,'  const mode=rule(r)','  mapSetup();choices();eventList();switchView', '')
  s=edit(s,"if(location.protocol!=='file:')history.replaceState(null,'','#'+idOf(r))","try{history.replaceState(null,'','#'+idOf(r))}catch{}")
  s=edit(s,'  focus=run.players[0].target',"  focus=run.mode==='avoid'?atSide(run,0).at(-1):run.players[0].target")
  s=edit(s,'let best=0,score=-1','if(isPreview)return end(r)\n  let best=0,score=-1')
  s=edit(s,"function play(){","function play(){\n  wallPause()")
  s=edit(s,"table();compare()","table();compare()\n$('download').href='data:text/csv;charset=utf-8,'+encodeURIComponent(window.ECO.csv)\nwall().catch(e=>{$('wallNote').textContent='同步回放載入失敗，仍可往下選擇單場。';console.error(e)})")
  return s
}
function render(data){
  let h=read('../../docs/v9/index.html')
  h=range(h,'  <title>','</head>', '<title>資源競速 · Screeps Lab</title>\n<style>'+read('../../docs/v9/v9.css')+'\n'+read('economy.css')+'</style>\n')
  h=edit(h,'各圖戰績 ↓','策略排名 ↓')
  h=edit(h,'https://jonathanttt.github.io/screeps/rival/">RCL 3 競速','https://jonathanttt.github.io/screeps/v9/">V9 原版')
  h=h.replaceAll('experiment/second-colony','experiment/resource-competition')
  h=edit(h,'V9 九房競速 <span>RCL 5','資源競速 <span>RCL 5+')
  h=edit(h,'西北與東南兩家使用相同 AI，從對角出發，不互相攻擊。先升到 RCL 5 者獲勝。','地圖 '+data.seed+' · 兩家採用同一策略，從對角出發。抵達 RCL 5 後繼續觀察到 T50,000。')
  h=edit(h,'<div id="policy" hidden>','<div class="race-heading"><strong id="hero"></strong><a href="#late">後續成長 ↓</a></div><div id="policy" hidden>')
  h=edit(h,'同圖比較 ↓','同側比較 ↓')
  h=edit(h,'<div id="policy" hidden>',read('macro.html')+'<div class="row duel-title"><h2>單場回放</h2><a href="#wall">六場同步 ↑</a></div><div id="policy" hidden>')
  h=edit(h,'<a href="#late">後續成長 ↓</a>','<a href="#late">六場曲線 ↓</a>')
  h=edit(h,'<label class="seed">選擇場次','<label class="seed">單場回放')
  h=edit(h,'<a href="#summary">策略排名 ↓</a>', '<a href="#wall">同步播放 ↓</a><a href="#summary">排名 ↓</a>')
  h=edit(h,'<option value="mine0">目標礦 1</option><option value="mine1">目標礦 2</option>','')
  h=range(h,'  <section id="comparison"','</main>',read('tables.html'))
  h=edit(h,'地圖依實測快照呈現。','地圖每 '+data.step+' tick 及里程碑取樣，轉場按鈕會跳至最接近的畫面。')
  h=edit(h,'</body>',"<script>window.ECO="+JSON.stringify(data).replaceAll('<','\\u003c')+"</script>\n<script>"+code()+"</script>\n</body>")
  return h
}
module.exports={render,code}
