'use strict'
globalThis.retestConfig={
  keys:['v17','v18'],labels:['V17','V18'],
  showLogistics({races,side,seed,views,sides,fmt,labels,body,row,openRace}){
    const data=races.map(r=>diagnose18(r,side))
    const source=races[0].players[side].target
    const picks=views.map((v,i)=>({...v,i})).filter(v=>v.room===source&&v.kind==='mine')
    const el=id=>document.getElementById(id)
    el('flowTitle').textContent=seed+' '+sides[side]+' · 外礦回運與孵化供能'
    const line=(title,fn)=>row(title,data.map(d=>fmt(fn(d))))
    el('laneButtons').replaceChildren(...picks.map((v,i)=>{
      const b=document.createElement('button')
      b.textContent='外礦 '+(i+1)+' ('+v.x+', '+v.y+') ↗'
      b.onclick=()=>openRace(seed,side,+el('slider').value,null,v.i)
      return b
    }))
    const flows=body(['外礦 · 每 tick',...labels],[
      line('採量',d=>d.remote),line('運回主房',d=>d.haul),
      ...picks.flatMap((_,i)=>[
        line('礦 '+(i+1)+' 平均積貨',d=>d.lanes[i].piles),
        line('礦 '+(i+1)+' 附近空車',d=>d.lanes[i].cars)])
    ])
    const spawn=body(['孵化期間',...labels],[
      line('有支出的區間數',d=>d.spawnIntervals),line('升級停頓區間數',d=>d.stalls),
      line('升級區空手率 %',d=>d.emptyPct),line('升級點 / tick',d=>d.upgrade)
    ])
    el('diagnose').innerHTML='<div>'+flows+'</div><div>'+spawn+'</div>'
  }
}
