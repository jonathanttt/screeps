'use strict'
// Compare the value already converted into upgrades and the energy left at
// the same tick. No separate deduction of spawn/build costs a second time.
function triResult(){
  const [a,b]=stats()
  const headline=[['全領土升級點','up30'],['終局持有能量','stock30'],['終局房間數','cities']]
  $('summary').innerHTML=headline.map(([h,k])=>'<article><h3>'+sides[side]+' · '+h+'</h3><b>'+pair(a[k],b[k])+'</b><small>'+(side===1||a[k]===b[k]?'':'東南')+comparison(k,a[k],b[k])+'</small></article>').join('')
  const diff=n=>(n>0?'+':'')+fmt(n)
  const deltas=Array.from({length:60},(_,i)=>{
    const t=(i+1)*500
    const [l,r]=races.map(match=>match.samplesByTick.get(t).scores[1])
    return {t,home:(r.upgrades-r.cityUpgrades)-(l.upgrades-l.cityUpgrades),
      city:r.cityUpgrades-l.cityUpgrades,store:stock(r)-stock(l),
      value:r.upgrades-l.upgrades+stock(r)-stock(l),owned:r.cities>1}
  })
  const bottom=deltas.reduce((p,d)=>d.value<p.value?d:p)
  const last=deltas.at(-1)
  const zero=bottom.value<0?deltas.find((d,i)=>d.owned&&d.t>bottom.t&&d.value>=0&&i+3<deltas.length&&deltas.slice(i).every(q=>q.value>=0)):null
  const [,y]=stats(seed,1)
  $('conclusion').textContent='T30,000 與不拓城相比，東南主房升級點 '+diff(last.home)+'，分城升級點 '+diff(last.city)+'，持有能量 '+diff(last.store)+'。合計差額 '+diff(last.value)+'。'+
    (bottom.value>=0?'沒有取樣到負差額。':'最低在 T'+fmt(bottom.t)+'，落後 '+fmt(-bottom.value)+'。'+(zero?'從 T'+fmt(zero.t)+' 起至終局，所有樣本都已追平或領先。':'截至終局仍未確認持續追平。'))+
    (y.claim?'':' 拓城組未成功取得分城。')
  $('scores').innerHTML='<table><thead><tr><th>東南對照</th><th>主房升級差</th><th>分城升級差</th><th>持有量差</th><th>合計差額</th></tr></thead><tbody>'+
  deltas.filter(d=>d.t%5000===0||d===zero||d===bottom).map(d=>'<tr><th><button data-compare="'+d.t+'">T'+fmt(d.t)+'</button></th>'+
    [d.home,d.city,d.store,d.value].map(n=>'<td class="'+(n>0?'west':n<0?'east':'')+'">'+diff(n)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
  const rows=[
    ['拓城里程碑',[['首達 RCL 5','rcl5'],['首次佔領','claim'],['分城 Spawn 完工','online'],['分城首次當地孵化','localBirth'],['終局房間數','cities'],['分城孵化數','cityBirths'],['分城採量','cityHarvest'],['分城升級點','cityUp'],['分城建造支出','cityBuild'],['分城孵化支出','citySpent']]],
    ['全領土成績',[['總採量','harvested'],['跨回主房','returned'],['主房升級點','mainUp'],['全領土升級點','up30'],['孵化支出','spent'],['持有能量','stock30'],['其中倉庫','warehouse'],['其中分城建築','cityBank'],['對敵傷害','damage'],['受傷總量','wounds']]]
  ]
  $('detailTitle').textContent=sides[side]+' · '+['征服型','V15','避戰型'][side]+' 的兩場結果'
  $('detail').innerHTML=rows.map(([h,items])=>'<article class="lab-panel"><h3>'+h+'</h3><table><thead><tr><th>指標</th><th>東南單城局</th><th>東南拓城局</th></tr></thead><tbody>'+
    items.map(([label,k])=>'<tr><th>'+label+'</th><td>'+fmt(a[k])+'</td><td>'+fmt(b[k])+'</td></tr>').join('')+'</tbody></table></article>').join('')
}
function triEvents(){
  const select=$('event')
  select.replaceChildren(new Option('更多事件',''))
  const marks={rcl3:'升到 RCL 3',rcl4:'升到 RCL 4',rcl5:'升到 RCL 5',reserved:'首次預約',second:'佔領分城',online:'分城 Spawn',localBirth:'當地孵化',firstStrike:'首次攻擊'}
  races.forEach((r,j)=>{
    const m=r.players[side].milestones
    for(const [k,v] of Object.entries(marks).filter(([k])=>m[k]).sort(([l],[r])=>m[l]-m[r]))select.add(new Option(labels[j]+' '+v+' · T'+fmt(m[k]),m[k]))
  })
}
function triRender(){
  for(const b of document.querySelectorAll('.jumpbar [data-t]'))b.classList.toggle('active',+b.dataset.t===cursor)
  races.forEach((r,j)=>{
    const f=r.frames.findLast(f=>f.tick<=cursor)||r.frames[0]
    const tag=[f.tick,side,$('view').value,$('layer').value].join('/')
    if(tag===r.tag)return
    r.tag=tag
    draw(r,f)
    const s=f.scores[side]
    r.el.querySelector('h2').textContent='東南'+labels[j]+' · '+sides[side]+' RCL '+s.rcl
    r.el.querySelector('h2').className=j?'new':'old'
    r.el.querySelector('.spread span').textContent='T '+fmt(f.tick)
    const rows=[['持有能量',stock(s)],['全領土升級',s.upgrades],['分城採量',s.cityHarvest],['分城升級',s.cityUpgrades],['分城孵化',s.cityBirths],['受傷量',s.wounds]]
    const names=f.rooms.flatMap((room,i)=>room.city===side&&i!==r.players[side].room?[r.rooms[i]+' RCL '+room.rcl]:[])
    r.el.querySelector('.live').innerHTML='<div>'+rows.map(([k,n])=>'<p>'+k+'<b>'+fmt(n)+'</b></p>').join('')+'</div><small>'+
      (names.length?'分城 '+names.join('、'):s.goal!=null?'拓城目標 '+r.rooms[s.goal]:'尚無分城')+(s.alert?' · 外礦警報':'')+'</small>'
  })
}
document.getElementById('scores').onclick=e=>{
  if(e.target.dataset.compare){selectSide(1);jump(+e.target.dataset.compare);document.querySelector('.chooser').scrollIntoView()}
}
