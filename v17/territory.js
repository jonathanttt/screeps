'use strict'
// One controller room, one finite decision horizon. No Game, Memory or intents.
;(function(){
  // Constants from the version of the official processor used in this lab.
  const RULES=Object.freeze({neutral:1500,controlled:3000,regen:300,harvest:2,carry:50,
    envoyCost:650,envoySpawn:6,envoyLife:600,spawnCost:15000,firstUpgrade:200,
    pioneerCost:300,pioneerSpawn:15})
  const pioneers=10 // V15 settler policy, not an engine rule
  const labels=Object.freeze({
    skip:'放棄這筆投資',scout:'重新偵察',hold:'維持既有城市',
    mine:'只外採',reserve:'預約外採',contest:'和平搶先預約',claim:'佔領並建立分城'
  })
  const reasons=Object.freeze({
    invalid:'輸入不完整或超出範圍',unsafe:'主房或沿途不安全，先暫停外派',
    no_controller:'沒有一般控制器，需另行評估',stale:'觀測過期，先重新偵察',
    owned:'已是我方城市，不重複佔領',foreign_owner:'他方持有，退出評估',
    foreign_reservation:'他方預約仍有效，等到期後再偵察',expired:'舊預約已到期，需重查現況',
    no_capacity:'無可用的採收或運輸能力',no_gcl:'沒有多餘的 GCL 房間名額',
    spawn_small:'主房能源容量不足以孵化 CLAIM + MOVE',too_far:'抵達時 CLAIM 單位已到壽',
    no_window:'期限內無法投產',covered:'我方現有預約已覆蓋下一次抵達時間',
    budget:'可動用能源無法支付啟動成本',no_gain:'取得預約未增加預期回運',
    loss:'期望淨值不為正',viable:'有正回報，可列入比較',
    no_project:'沒有能負擔且有正回報的方案',best_mine:'維持外採的淨值最高',
    best_reserve:'增加產量後的可回運收益足以支付預約成本',
    best_contest:'預期有競爭流量，搶先預約的淨值最高',
    best_claim:'扣除拓荒和房間名額成本後，分城淨值最高'
  })

  // Synthetic scenario, independent of any player or public room.
  function example(){
    return {
      horizon:5000,safe:true,age:0,owner:null,reservation:null,gcl:1,ownedRooms:1,
      energyCapacity:700,budget:6000,travel:50,
      lanes:[{work:5,carry:24,cycle:120},{work:5,carry:24,cycle:120}],
      arrival:200,rivalRate:4,winChance:.8,startup:1200,costRate:4,otherRate:1,
      spawnPrice:2,cityDelay:1800,cityRate:12,cityCost:3,slotPrice:2000
    }
  }

  const round=n=>Number(n.toFixed(6))
  const amount=n=>Number.isFinite(n)&&n>=0&&n<=1e9
  const ticks=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e6
  function validate(v){
    const errors=[]
    if(!v||typeof v!=='object')return ['input']
    for(const k of ['horizon','age','gcl','ownedRooms','travel','arrival','cityDelay']){
      if(!ticks(v[k]))errors.push(k)
    }
    if(v.horizon===0||v.gcl===0||v.ownedRooms===0)errors.push('positive_counts')
    for(const k of ['energyCapacity','budget','startup','costRate','otherRate','spawnPrice',
                   'cityRate','cityCost','slotPrice','rivalRate','winChance']){
      if(!amount(v[k]))errors.push(k)
    }
    if(v.winChance>1)errors.push('winChance')
    if(v.controller!==undefined&&typeof v.controller!=='boolean')errors.push('controller')
    if(typeof v.safe!=='boolean')errors.push('safe')
    if(![null,'self','other'].includes(v.owner))errors.push('owner')
    const r=v.reservation
    if(r!==null && (!r||v.owner!==null||!['self','other'].includes(r.who)||
        !ticks(r.ticks)||(r.extension!==undefined&&(r.who!=='self'||!ticks(r.extension)))))errors.push('reservation')
    if(!Array.isArray(v.lanes)||![1,2].includes(v.lanes.length)||
      !Array.from(v.lanes).every(l=>l&&ticks(l.work)&&ticks(l.carry)&&ticks(l.cycle)&&l.cycle>0))errors.push('lanes')
    return errors
  }
  function evaluate(v){
    const errors=validate(v)
    const alternatives=[]
    const stop=(action,reason,retryIn=null)=>({action,reason,errors,alternatives,retryIn,
      neutralRate:null,reservedRate:null,net:null})
    if(errors.length)return stop('skip','invalid')
    if(v.controller===false)return stop('skip','no_controller')
    if(!v.safe)return stop('skip','unsafe')
    if(v.age>=150)return stop('scout','stale')
    if(v.owner)return v.owner==='self'?stop('hold','owned'):stop('skip','foreign_owner')
    const r=v.reservation
    const expiry=r?r.ticks+(r.extension||0)-v.age:0
    if(r&&expiry<=0)return stop('scout','expired')
    if(r?.who==='other')return stop('skip','foreign_reservation',expiry)

    const h=v.horizon,R=RULES
    const eta=R.envoySpawn+v.travel,active=Math.max(0,R.envoyLife-v.travel)
    const start=Math.max(expiry,eta),end=Math.min(h,start+active)
    // A continuous renewal can keep the current capacity. A fresh lease
    // conservatively waits one whole regeneration interval for the bonus.
    const boost=start+(expiry>=eta?0:R.regen)
    const competitive=v.rivalRate>0&&v.arrival<end
    const lanes=v.lanes.map(l=>{
      const cap=Math.min(l.work*R.harvest,l.carry*R.carry/l.cycle)
      const neutral=Math.min(cap,R.neutral/R.regen)
      const reserved=Math.min(cap,R.controlled/R.regen)
      const shared=Math.min(cap,Math.max(0,R.neutral/R.regen-v.rivalRate/v.lanes.length))
      const inbound=Math.ceil(l.cycle/2)
      // Ignore cargo already in transit, common to every alternative. New
      // routes must also complete the outbound leg before the first pickup.
      const a=v.startup?l.cycle-inbound:0,b=Math.max(a,h-inbound)
      const base=(left,right)=>{
        if(right<=left)return 0
        const mine=Math.max(0,Math.min(right,expiry)-left)
        const rival=Math.max(0,right-Math.max(left,expiry,v.arrival))
        return mine*reserved+rival*shared+(right-left-mine-rival)*neutral
      }
      const lo=Math.max(a,start),hi=Math.min(b,end)
      const extra=Math.max(0,hi-Math.max(lo,boost))
      const secured=extra*reserved+(Math.max(0,hi-lo)-extra)*neutral
      return {neutral,reserved,shared,window:b-a,base:base(a,b),gain:Math.max(0,secured-base(lo,hi))}
    })
    const sum=k=>lanes.reduce((n,l)=>n+l[k],0)
    const neutralRate=sum('neutral'),reservedRate=sum('reserved')
    const revenue=sum('base'),leaseGain=v.winChance*sum('gain')
    const rateCost=h*v.costRate,other=h*v.otherRate
    function add(action,revenue,upfront,operating,opportunity,block){
      const cost=upfront+operating
      const net=round(revenue-cost-opportunity)
      const reason=block||(upfront>v.budget?'budget':net<=0?'loss':'viable')
      alternatives.push({action,eligible:reason==='viable',reason,net,revenue:round(revenue),
        cost:round(cost),opportunity:round(opportunity),upfront})
    }
    alternatives.push({action:'skip',eligible:true,reason:'no_project',net:0,revenue:0,cost:0,opportunity:0,upfront:0})
    const route=neutralRate<=0?'no_capacity':sum('window')<=0?'no_window':null
    const envoy=v.energyCapacity<R.envoyCost?'spawn_small':active===0?'too_far':eta>=h?'no_window':null
    add('mine',revenue,v.startup,rateCost,other,route)
    add(competitive?'contest':'reserve',revenue+leaseGain,v.startup+R.envoyCost,
      rateCost,other+R.envoySpawn*v.spawnPrice,
      route||envoy||(expiry>eta?'covered':leaseGain<=0?'no_gain':null))

    // Pioneers fund construction locally. All production before self-sufficiency
    // is excluded, so the Spawn's energy must not be charged a second time.
    const localCap=R.controlled/R.regen*lanes.length
    const buildFloor=Math.ceil((R.spawnCost+R.firstUpgrade)/localCap)
    const cityReady=eta+Math.max(v.cityDelay,v.travel+R.pioneerSpawn+buildFloor,
      v.travel+pioneers*R.pioneerSpawn)
    const productive=v.winChance*Math.max(0,h-cityReady)
    add('claim',productive*Math.min(localCap,v.cityRate),R.envoyCost+pioneers*R.pioneerCost,
      productive*v.cityCost,v.slotPrice+(R.envoySpawn+pioneers*R.pioneerSpawn)*v.spawnPrice,
      v.gcl<=v.ownedRooms?'no_gcl':envoy||(cityReady>=h?'no_window':null))

    // Tie order keeps an existing, less capital-intensive option.
    const best=alternatives.reduce((a,b)=>b.eligible&&b.net>a.net?b:a)
    return {action:best.action,reason:best.action==='skip'?'no_project':'best_'+best.action,
      net:best.net,errors,alternatives,neutralRate,reservedRate,sharedRate:sum('shared'),
      eta,leaseGain:round(leaseGain),renewIn:Math.max(0,expiry-eta),cityReady}
  }
  const api={evaluate,example,reasons,labels,RULES}
  if(typeof module!=='undefined'&&module.exports)module.exports=api
  else globalThis.territory17=api
})()
