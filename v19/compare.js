'use strict'
Object.assign(globalThis.retestConfig,{keys:['v18','v19'],labels:['V18','V19'],showProgress5:true})
// Turn the validated comparison data into a compact per-start ledger.
async function differences(){
 const target=document.querySelector('#changesBody')
 try {
  const r=await fetch('manifest.json'+location.search,{cache:'no-cache'})
  if(!r.ok)throw new Error(String(r.status))
  const ledger=await r.json()
  const number=n=>n.toLocaleString('en-US')
  const missing=x=>x.rcl5!=null?0:x.missing
  const text=x=>x.rcl5!=null?'T'+number(x.rcl5):'差 '+number(x.missing)
  const plus=n=>(n>0?'+':'')+number(n)
  const rows=[]
  let passed=0,better=0
  for(const seed of [801095,487308]){
   if(!ledger[seed])continue
   for(const side of [0,1]){
    const [a,b]=['v18','v19'].map(v=>ledger[seed][v].summary[side])
    if(b.rcl5!=null&&b.rcl5<30000)passed++
    if(missing(a)>missing(b))better++
    const gain=missing(a)-missing(b)
    const el=document.createElement('tr')
    const rowName=document.createElement('th')
    const link=document.createElement('a')
    link.href='#'+seed+'/'+side+'/'+(b.rcl5??30000)+'/'+(side?9:1)
    link.textContent=seed+' '+['西北','東南'][side]+' ↗'
    rowName.append(link);el.append(rowName)
    const values=[text(a),text(b),plus(gain),a.rcl4&&b.rcl4?plus(a.rcl4-b.rcl4):'—']
    for(const [j,v] of values.entries()){
     const cell=document.createElement('td')
     if(j===2)cell.className=gain>0?'new':gain<0?'blocked':''
     cell.textContent=v;el.append(cell)
    }
    rows.push(el)
   }
  }
  document.querySelector('#outcome').textContent='已核對 '+rows.length+' / 4 個目標起點。V19 救回 '+passed+' 個，終局欠點縮小的共 '+better+' 個。'
  target.innerHTML='<table><thead><tr><th>起點</th><th>V18</th><th>V19</th><th>少欠升級點</th><th>RCL 4 提早 tick</th></tr></thead><tbody></tbody></table>'
  target.querySelector('tbody').append(...rows)
 }catch(e){target.textContent='目前無法讀取逐點成績。請重新整理。'}
}
differences()
