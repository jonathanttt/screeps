'use strict'
;(()=>{
const {example,evaluate,labels,reasons}=globalThis.territory17
const el=id=>document.getElementById(id)
const num=n=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:1}):'—'
const defs=[
 ['horizon','觀察期限（tick）',500,15000,100],
 ['carry','每線 CARRY 零件',0,42,1],
 ['cycle','完整來回（tick）',30,300,5],
 ['budget','可動用能源',0,20000,100],
 ['rivalRate','對手分走的能源 / tick',0,10,.5],
 ['chance','取得礦權機率（%）',0,100,5],
 ['travel','到控制器（tick）',10,200,5],
 ['arrival','對手抵達時間（tick）',0,5000,50],
 ['startup','外採啟動費',0,6000,100],
 ['costRate','維持外採 / tick',0,12,.5],
 ['otherRate','放棄其他收益 / tick',0,10,.5],
 ['spawnPrice','每 tick 孵化時間價值',0,20,1],
 ['cityDelay','分城工期（tick）',500,8000,100],
 ['slotPrice','空房名額價值',0,40000,500],
 ['cityRate','分城收入 / tick',1,20,1],
 ['cityCost','分城支出 / tick',0,18,.5]
]
for(const [i,[id,label,min,max,step]] of defs.entries()){
  const node=document.createElement('label')
  node.htmlFor=id
  node.innerHTML=label+'<output id="out-'+id+'" for="'+id+'"></output><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'">'
  el(i<6?'fields':'advanced').append(node)
}
function preset(id){
  const a=example()
  const v={...a,...a.lanes[0],chance:80}
  if(id==='limited')Object.assign(v,{carry:14,cycle:170,rivalRate:0,costRate:2})
  if(id==='claim')Object.assign(v,{gcl:2})
  el('ownership').value=id==='busy'?'other':'free'
  el('room').value=v.gcl-1
  el('sources').value=2
  for(const [key] of defs)el(key).value=v[key]
  render(id)
}
function read(){
  const mode=el('ownership').value,v=example()
  for(const [k] of defs){
    const value=Number(el(k).value)
    v[k]=value
    el('out-'+k).textContent=num(value)
  }
  v.safe=mode!=='unsafe'
  v.gcl=+el('room').value+1
  v.owner=mode==='taken'?'other':null
  v.reservation=mode==='other'?{who:'other',ticks:100}:mode==='self'?{who:'self',ticks:100,extension:100}:null
  v.lanes=Array.from({length:+el('sources').value},()=>({work:5,carry:v.carry,cycle:v.cycle}))
  v.winChance=v.chance/100
  return v
}
function plot(v,result){
  const small=innerWidth<520,w=small?380:620,H=small?222:230,x0=56,x1=w-18,y0=15,y1=H-34
  const maxT=Math.max(5000,v.horizon)
  const times=Array.from({length:maxT/100},(_,i)=>100*(i+1))
  const samples=times.map(horizon=>evaluate({...v,horizon}))
  const colors=['#66dfce','#f4bd61','#ad9af8']
  const paths=result.alternatives.slice(1).map(({action},index)=>{
    const values=samples.map(r=>r.alternatives[index+1]?.net)
    return {action,color:colors[index],values}
  }).filter((_,i)=>!['no_gcl','budget','spawn_small','too_far','no_capacity','covered'].includes(result.alternatives[i+1].reason))
  const vals=paths.flatMap(p=>p.values)
  const lo=Math.min(0,...vals),hi=Math.max(100,...vals)
  const x=t=>x0+(x1-x0)*t/maxT,y=n=>y1-(y1-y0)*(n-lo)/(hi-lo)
  const cut=v.horizon
  const line=(a,b,c,d,color,dash='')=>'<line x1="'+a+'" y1="'+b+'" x2="'+c+'" y2="'+d+'" stroke="'+color+'" stroke-dasharray="'+dash+'"/>'
  const text=(a,b,s,anchor='middle')=>'<text x="'+a+'" y="'+b+'" fill="#a9c1d3" font-size="13" text-anchor="'+anchor+'">'+s+'</text>'
  let svg=''
  for(const a of [...new Set([lo,0,hi])]){
    svg+=line(x0,y(a),x1,y(a),a===0?'#7790a6':'#283a4b')
    if(!a||Math.abs(y(a)-y(0))>14)svg+=text(x0-6,y(a)+4,Math.abs(a)>999?num(a/1000)+'k':num(a),'end')
  }
  for(let i=0;i<=4;i++)svg+=text(x(maxT*i/4),y1+22,num(maxT*i/4),i===4?'end':'middle')
  svg+=line(x(cut),y0,x(cut),y1,'#c5d4e0','4 4')
  for(const p of paths){
    const pts=p.values.map((n,i)=>x(times[i])+','+y(n)).join(' ')
    svg+='<polyline stroke-width="2.6" stroke-linejoin="round" fill="none" stroke="'+p.color+'" points="'+pts+'"/>'
    svg+='<circle cx="'+x(cut)+'" cy="'+y(p.values[cut/100-1])+'" fill="'+p.color+'" r="3.7" stroke="#0b1621"/>'
  }
  el('timeline').setAttribute('viewBox','0 0 '+w+' '+H)
  el('timeline').innerHTML=svg
  el('legend').innerHTML=paths.map(p=>'<span style="color:'+p.color+'">'+labels[p.action]+'</span>').join('')
  const idx=result.alternatives.findIndex(a=>a.action===result.action)
  const first=idx>0?samples.findIndex(r=>r.alternatives[idx]?.eligible&&r.alternatives[idx].net>0):-1
  el('breakeven').textContent=(first>=0?'每 100 tick 取樣，所選方案在第 '+num(times[first])+' tick 首次出現正淨值。':'目前沒有可執行且能回本的投資。')+' 曲線只展示有足夠預算和名額的選項。'
}
function render(id){
  for(const btn of el('scenes').children)btn.setAttribute('aria-pressed',String(btn.dataset.id===id))
  const v=read(),r=evaluate(v)
  el('action').textContent=labels[r.action]
  el('reason').textContent=reasons[r.reason]+(r.retryIn?'，'+num(r.retryIn)+' tick 後再查':'')+'。'
  el('period').textContent=num(v.horizon)+' tick 淨值'
  el('net').textContent=(r.net>0?'+':'')+num(r.net)
  const stop=r.alternatives.length===0
  el('chart').hidden=el('sheet').hidden=el('rates').hidden=stop
  if(stop)return
  el('rates').innerHTML=[['中立',r.neutralRate],['有競爭',r.sharedRate],['預約後',r.reservedRate]].map(([k,n])=>'<span>'+k+' <b>'+num(n)+'</b> / tick</span>').join('')
  const blocked=[]
  el('rows').innerHTML=r.alternatives.map(a=>{
    if(!a.eligible)blocked.push(labels[a.action]+'因「'+reasons[a.reason]+'」而未採用')
    return '<tr data-on="'+(r.action===a.action)+'" data-off="'+!a.eligible+'"><th>'+labels[a.action]+(a.eligible?'':'＊')+'</th>'+['revenue','cost','opportunity','net'].map(k=>'<td>'+num(a[k])+'</td>').join('')+'</tr>'
  }).join('')
  el('blocked').textContent=blocked.length?'＊'+blocked.join('。')+'。灰色數字為假設值。':'可執行的方案按期望淨值比較。'
  plot(v,r)
}
el('params').oninput=()=>render(null)
el('params').onsubmit=e=>e.preventDefault()
el('scenes').onclick=e=>{if(e.target.dataset.id)preset(e.target.dataset.id)}
el('reset').onclick=()=>preset('race')
window.addEventListener('resize',()=>render(el('scenes').querySelector('[aria-pressed=true]')?.dataset.id))
preset('race')
})()
