'use strict'
function patrolView(study,requested){
  const {all,maps,pass,samples}=study
  const palette={Harbor:'#2350a6',Anchor:'#bb4f16',Watch:'#007451'}
  const arms=Object.keys(palette)
  if(data.volley){
    const v=data.volley
    palette.Volley='#8c3994'
    $('volleyCard').hidden=false
    $('volleyNote').textContent='Volley 在 '+v.all.wins+' / '+v.all.n+' 個起點的淨收入超過其餘三組。'+
      (v.pass?'通過短測，還要換圖跑完整局。':'沒有通過跨圖淨收入、交貨、戰損與勝場的聯合門檻。')
    table('volleyTotals',['樣本','版本','淨收入','外礦交回','軍費','戰損','升級','原房對手採出'],[v.all,...v.maps].flatMap(m=>
      ['Anchor','Volley'].map(arm=>{
        const a=m.stats[arm]
        return [m.seed||'全部',arm,...[a.net,a.delivered,a.army,a.lost,a.upgrades,a.rivals].map(fmt)]
      })))
  }
  const pick=$('patrolPick'),seek=$('patrolSeek'),metric=$('patrolMetric')
  if(data.fieldWatch){
    $('watchField').hidden=$('fieldDrill').hidden=false
    table('fieldTotals',['策略','淨收入第一','領先至少 20%','穩定領先起點','平均分差','最差分差'],
      data.fieldWatch.summary.map(a=>[a.arm,a.wins+' / '+a.n,a.twenty+' / '+a.n,a.sweep+' / '+all.n,fmt(a.gap),fmt(a.floor)]))
  }
  if(data.gapWatch){
    const gap=data.gapWatch
    table('fieldGap',['版本或起點','淨收入差','主房採出','外礦採出','外礦交回','造外礦車','軍費','總孵化費','建修塔耗','升級'],
      gap.arms.concat(gap.starts).map(a=>[a.arm||a.seed+' · '+a.home,
        ...[a.net,a.local,a.remote,a.delivered,a.truck,a.army,a.spawn,a.other,a.upgrades].map(fmt)]))
  }
  $('patrolLink').hidden=$('patrol').hidden=false
  $('patrolNote').textContent='八個起點中有 '+all.n+' 個在 T5,000 前出現受損礦工。Watch 在 '+all.active+
    ' 個起點改變集結指令，'+all.wins+' 個起點的淨收入同時高於 Anchor 和 Harbor。'+(pass?'通過短測，仍需新圖全局驗證。':'未通過短測，保留原策略。')+
    ' 前三組同版重跑的淨收入平均絕對差為 '+fmt(all.noise.net)+'。'
  table('patrolTotals',['樣本','版本','淨收入','外礦交回','軍費','戰損','升級','受傷房採出','其餘外房採出','受傷房對手採出'],
    [all,...maps].flatMap(g=>arms.map(arm=>{
      const a=g.stats[arm]
      return [g.seed||'全部',arm,...[a.net,a.delivered,a.army,a.lost,a.upgrades,a.original,a.elsewhere,a.rivals].map(fmt)]
    })))
  pick.replaceChildren(...samples.map(s=>new Option(s.seed+' · '+s.home+' · T'+fmt(s.tick),s.index)))
  if(samples.some(s=>String(s.index)===requested))pick.value=requested
  function draw(){
    const s=samples.find(s=>String(s.index)===pick.value)
    if(location.hash.startsWith('#patrol'))history.replaceState(null,'','#patrol/'+s.index)
    const k=+seek.value,t=k*50
    $('patrolTime').textContent='+'+fmt(t)+' tick　T'+fmt(t+s.tick)
    $('patrolContext').textContent='T'+fmt(s.tick)+'，'+s.home+' 派往 '+s.areas.join('、')+' 的礦工已失去全部 WORK。'+(s.paths.length+(data.volley?.samples.find(a=>a.index===s.index)?.paths.length||0))+' 局共用存檔 '+s.digest.slice(0,10)+'。'
    if(data.patrolStart){
      $('openingInventory').hidden=false
      table('patrolStart',['控制方','累計交回','外礦 WORK','車數','總運力','車上能源','攔截兵遠攻零件','最強對手次數'],
        data.patrolStart.find(a=>a.index===s.index).rows.map(a=>[a.role,...[a.credited,a.work,a.cars,a.capacity,a.cargo,a.fire,a.count].map(fmt)]))
    }
    if(data.fieldWatch)table('fieldRuns',['重跑','我方淨收入','最強對手','對手淨收入','差距','領先至少 20%'],
      data.fieldWatch.runs.filter(a=>a.index===s.index).map(a=>[
        a.arm+' '+a.repeat,fmt(a.own),a.leader,fmt(a.top),a.percent==null?'—':pct(a.percent),a.twenty?'是':'否']))
    const key=metric.value
    const extra=data.volley?.samples.find(x=>x.index===s.index)?.paths||[]
    if(extra.length)table('volleyDetails',['控兵組','淨收入','外礦交回','戰損','升級','開火','範圍攻擊','換目標','保持射程','降低曝險移動指令'],extra.map(p=>{
      const f=p.frames[k]
      return ['Volley '+p.repeat,...[f.net,f.delivered,f.lost,f.upgrades,f.fired,f.mass,f.switches,f.held,f.evaded].map(fmt)]
    }))
    const chart=s.paths.concat(extra.map(p=>({...p,arm:'Volley'})))
    const series=Object.keys(palette).map(name=>{
      const ab=chart.filter(p=>p.arm===name).map(p=>p.frames.map(f=>f[key]))
      return {color:palette[name],name,ab,line:ab[0].map((x,k)=>(x+ab[1][k])/2)}
    })
    $('patrolLegend').innerHTML=series.map(a=>'<span style="color:'+a.color+'">'+a.name+'　'+fmt(a.line[k])+'</span>').join('')
    const values=series.flatMap(a=>a.ab.flat())
    const hi=Math.max(1,...values),lo=Math.min(0,...values)
    const small=window.innerWidth<620,width=small?340:760,h=small?210:250
    const x=i=>59+(width-86)*i/20,y=n=>12+(hi-n)*(h-46)/(hi-lo)
    const points=(a,reverse=false)=>{
      const pairs=a.map((v,i)=>x(i)+','+y(v))
      return (reverse?pairs.reverse():pairs).join(' ')
    }
    const summary=series.map(a=>a.name+' '+fmt(a.line[k])).join('，')
    const svg=['<svg viewBox="0 0 '+width+' '+h+'" role="img" aria-label="'+metric.selectedOptions[0].text+'，'+summary+'">']
    for(const n of new Set([hi,0,lo])){
      svg.push('<path d="M59 '+y(n)+'H'+(width-27)+'" stroke="#bdc9c2"/>',
        '<text x="54" y="'+(y(n)+4)+'" text-anchor="end" font-size="12" fill="#42575c">'+fmt(n)+'</text>')
    }
    for(const i of [0,5,10,15,20])svg.push('<text x="'+x(i)+'" y="'+(h-7)+'" text-anchor="middle" font-size="12" fill="#42575c">+'+i*50+'</text>')
    for(const a of series){
      const [b,c]=a.ab
      const edge=fn=>b.map((v,i)=>fn(v,c[i]))
      svg.push('<polygon points="'+points(edge(Math.min))+' '+points(edge(Math.max),true)+'" fill="'+a.color+'" opacity=".11"/>',
        '<polyline points="'+points(a.line)+'" stroke="'+a.color+'" stroke-width="2.4" fill="none"/>')
    }
    svg.push('<path d="M'+x(k)+' 7V'+(h-28)+'" stroke="#37474a" stroke-dasharray="3,3"/>')
    for(const a of series)svg.push('<circle cx="'+x(k)+'" cy="'+y(a.line[k])+'" r="4" stroke="white" fill="'+a.color+'"/>')
    $('patrolPlot').innerHTML=svg.join('')+'</svg>'
    const side=$('patrolSide').value
    const avg=(name,k2)=>s.paths.filter(p=>p.arm===name).reduce((n,p)=>n+p.frames[k][k2],0)/2
    const d=k2=>avg(side,k2)-avg('Anchor',k2)
    const labels=['本地採出','外礦交回','軍費節省','其他孵化節省','建造維修塔耗節省']
    const parts=[d('local'),d('delivered'),-d('army'),d('army')-d('spawn'),-d('other')]
    const range=Math.max(1,...parts.map(Math.abs))
    const sign=n=>n>0?'+'+fmt(n):fmt(n||0)
    $('patrolChange').textContent='T'+fmt(s.tick+t)+'　'+side+' 淨收入差 '+sign(d('net'))+'，升級差 '+sign(d('upgrades'))+'，戰損差 '+sign(d('lost'))+'。'
    $('patrolCash').innerHTML=parts.map((v,i)=>{
      const w=Math.abs(v)*50/range
      return '<div><span>'+labels[i]+'</span><i><span style="margin-left:'+(v<0?50-w:50)+'%;width:'+w+
        '%;background:'+(v<0?'#ba5846':'#12806a')+'"></span></i><b>'+sign(v)+'</b></div>'
    }).join('')
    const label=p=>p.arm+' '+p.repeat
    table('patrolRuns',['重跑','集結目標','選定守區','改派','解除集結','淨收入','外礦交回','原房採出','他房採出','原房對手採出','戰損','升級'],
      s.paths.map(p=>{
        const f=p.frames[k]
        return [label(p),p.patrol.filter(a=>a.t<=t).at(-1)?.dest||'—',...[f.covered,f.redirect,f.release,f.net,f.delivered,f.original,f.elsewhere,f.rivals,f.lost,f.upgrades].map(fmt)]
      }))
    table('patrolOrders',['重跑','原房軍費','他房軍費','各房造價'],s.paths.map(p=>{
      const f=p.frames[k],cost={}
      for(const a of p.orders)if(a.t<=t)cost[a.room]=(cost[a.room]||0)+a.cost
      return [label(p),fmt(f.armedHere),fmt(f.armedAway),Object.entries(cost).map(([n,v])=>n+' '+fmt(v)).join(' ／ ')||'—']
    }))
  }
  pick.onchange=$('patrolSide').onchange=metric.onchange=seek.oninput=draw
  draw()
}
