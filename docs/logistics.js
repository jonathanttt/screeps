// Fixed single-room forecast for V4. The browser and the local shortlist use the same search.
'use strict'
;(function(scope) {
  const distance=(a,b)=>Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]))
  const home=[25,25], loads=[[19,21],[33,18]]
  const seedOrder='m0 c0 m1 c1 m2 m3 c2 c3 m4 m5 u0 u1 u2 u3 u4 u5 u6 u7 u8 u9'.split(' ')
  const jobs=seedOrder.map(k=>({k,side:Number(k[1])%2,role:k[0],slot:Math.floor(Number(k[1])/2)}))
  const queues=[
    seedOrder,
    'm0 c0 m2 m1 c1 c2 m3 m5 m4 c3',
    'm0 c0 m1 m2 c2 m3 c1 m4 m5 c3',
    'm0 c0 m2 c2 m4 m1 c1 m3 c3 m5',
    'm0 c0 m1 c1 m3 m2 m4 m5 c3 c2',
    'm0 c0 m1 m2 c1 m3 c2 m4 c3 m5',
    'm0 c0 m2 m4 c2 m1 c1 m3 m5 c3'
  ].map(a=>Array.isArray(a)?a:a.split(' ').concat(seedOrder.slice(10)))
  function estimate(plan) {
    const units=plan.order.map(k=>jobs.find(j=>j.k===k)).filter(j=>j.role!=='u'||Number(j.k[1])<plan.upgraders)
      .map(j=>({...j,start:0,death:0,arrive:0,load:0,trip:0,stop:0}))
    const lanes=loads.map((point,i)=>({
      miners:units.filter(u=>u.side===i&&u.role==='m'),
      trucks:units.filter(u=>u.side===i&&u.role==='c'),
      workers:units.filter(u=>u.side===i&&u.role==='u'),
      toHome:distance(point,home)-1, length:distance(point,plan.docks[i]),
      ground:0,construction:0,energy:3000,regen:0,delivery:0
    }))
    let tick=0,bank=300,spawn=0,next=0,upgrades=0,harvested=0,build=0,loss=0,spent=0,rcl2=null
    for(tick=1;tick<=5500;tick++){
      if(bank===300 && tick>=spawn && tick<=plan.retireAt){
        while(next<units.length && units[next].death>=tick)next++
        if(next<units.length){
          const u=units[next++]
          const duration=u.role==='c'?18:12
          u.start=spawn=tick+duration
          u.death=spawn+1499
          u.arrive=spawn+(u.role==='c'?lanes[u.side].toHome:u.role==='u'?3*distance(plan.docks[u.side],home):u.side?19:14)
          u.trip=u.load=0
          spent+=300;bank=0
        }
      }
      for(const u of units)if(u.death===tick){loss+=u.load;u.load=0;next=0}
      for(let i=0;i<2;i++){
        const side=lanes[i]
        if(side.regen===tick){side.energy=3000;side.regen=0}
        let loading
        for(const c of side.trucks){
          if(!c.start||c.death<=tick||c.arrive>tick)continue
          if(c.trip===1){
            const n=Math.min(300-bank,c.load)
            c.load-=n;bank+=n
            if(c.load){c.trip=2;c.arrive=tick+distance(home,plan.docks[i])+1}
            else {c.trip=0;c.arrive=tick+side.toHome+1}
          }else if(c.trip===2){
            side.ground+=c.load;c.load=0;c.trip=0;c.arrive=tick+side.length+1
          }else if(!loading || c.load>loading.load)loading=c
        }
        for(const m of side.miners){
          if(!m.start||m.death<=tick||m.arrive>tick)continue
          if(m.trip===1){
            const n=Math.min(m.load,300-bank)
            m.load-=n;bank+=n;m.trip=0;m.arrive=tick+13
            continue
          }
          if(loading&&m.load){
            const n=Math.min(m.load,150-loading.load)
            m.load-=n;loading.load+=n
          }
          if(side.energy&&m.load<=46){
            if(!side.regen)side.regen=tick+300
            const n=Math.min(side.energy,4)
            m.load+=n;side.energy-=n;harvested+=n
          }
          if(m.k==='m0'&&m.load>=48&&tick<300&&!side.trucks.some(c=>c.start&&c.start<=tick)){
            m.trip=1;m.arrive=tick+19
          }
        }
        if(loading && (loading.load>=140||(!side.energy && loading.load))){
          const supply=bank<300&&tick<=plan.retireAt
          loading.trip=supply?1:2
          loading.arrive=tick+1+(supply?side.toHome:side.length)
        }
        const site=i<plan.containers&&tick>=plan.buildAt
        for(const u of side.workers){
          if(!u.start||u.death<=tick||u.arrive>tick)continue
          if(u.load<=10 && side.ground){
            const n=Math.min(50-u.load,side.ground)
            u.load+=n;side.ground-=n
          }
          if(site&&side.construction<5000){
            const n=Math.min(10,u.load,5000-side.construction)
            build+=n;side.construction+=n;u.load-=n
          }else{
            const n=Math.min(2,u.load)
            upgrades+=n;u.load-=n
          }
        }
        if(side.ground&&side.construction<5000){
          const n=Math.ceil(side.ground/1000)
          loss+=n;side.ground-=n
        }
      }
      if(bank<300)bank++
      if(!rcl2&&upgrades>=200)rcl2=tick
      if(upgrades>=45200)break
    }
    return {hit:upgrades>=45200?tick:null,rcl2,upgrades,harvested,build,loss,spent}
  }
  function search({budget=360,seed=42,containers='auto',buildAt=0,order=0,docks=0}={},onProgress=()=>{}){
    if(![60,180,360,720].includes(budget))throw Error('搜尋規模超出範圍')
    let state=seed>>>0
    const int=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(n*state/4294967296)}
    const pick=items=>items[int(items.length)]
    const rows=[],seen=new Set(),elite=[[],[],[]]
    function rank(a,b){return (a.hit??Infinity)-(b.hit??Infinity)||(!a.hit?b.upgrades-a.upgrades:0)||a.loss-b.loss||a.trial-b.trial}
    for(let attempt=0;rows.length<budget&&attempt<budget*40;attempt++){
      const n=containers==='auto'?(order&&docks?attempt%3:rows.length%3):Number(containers)
      const parent=elite[n].length&&int(2)?pick(elite[n]).plan:null
      const q=order?queues[order-1].slice():parent?parent.order.slice():pick(queues).slice()
      if(!order&&int(5)){
        for(let j=int(4);j>=0;j--){
          const a=2+int(17),b=Math.min(19,a+1+int(3))
          ;[q[a],q[b]]=[q[b],q[a]]
        }
      }
      const dock=docks?[[[23,31],[27,31]],[[23,32],[27,32]],[[24,31],[27,31]]][docks-1]:
        parent&&int(2)?parent.docks:[[pick([23,24]),pick([31,32])],[pick([26,27]),pick([31,32])]]
      const plan={order:q,docks:dock,containers:n,buildAt:n?(buildAt||pick([1,500,800,1100,1500,2000])):0,
        retireAt:pick([2300,2600,2900,3200,3600,4600,5500]),upgraders:pick([8,9,10,10,10])}
      const key=JSON.stringify(plan)
      if(seen.has(key))continue
      seen.add(key)
      const row={trial:rows.length+1,plan,...estimate(plan)}
      rows.push(row);elite[n].push(row);elite[n].sort(rank);elite[n].length=Math.min(8,elite[n].length)
      if(rows.length%15===0)onProgress(rows.length)
    }
    return rows.sort(rank)
  }
  const api={estimate,search}
  if(typeof module==='object')module.exports=api
  else if(typeof document==='undefined')scope.onmessage=({data})=>{
    try{scope.postMessage({rows:search(data,count=>scope.postMessage({count}))})}
    catch(e){scope.postMessage({error:e.message})}
  }
  else scope.Logistics=api
})(globalThis)
