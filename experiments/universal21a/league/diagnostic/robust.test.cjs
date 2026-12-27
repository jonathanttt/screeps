'use strict'
const {test}=require('node:test'),assert=require('node:assert/strict')
const {score,select,judge}=require('./fitness.cjs')
const {report,sensitivity,finalMaps}=require('./robust.cjs')
const {names}=require('./policy.cjs')
const {short,rounds}=require('./draw.json')

test('Growth, terminal net income, second-lowest delivery and attributed losses use separate ledgers',()=>{
  const frames=Array.from({length:151},(_,j)=>{
    const t=j*50
    return {tick:t||1,scores:[{harvest:12*t,remoteHarvest:8*t,upgrades:t,rooms:{}}],
      ledger:[{liquid:20,creepValue:40,spawningValue:60,builtValue:80,attackDeaths:2}],
      flow:[{delivered:1000*[0,3,7,8,10,15][Math.max(0,Math.floor((j-50)/20))]}],
      cost:[{spawn:t,build:t,repair:t,tower:t}],
      account:{sides:[{raidCost:900,escortCost:900}],combat:[[{lostCost:99}],[{lostCost:300}],[{lostCost:100}]]}}
  })
  const r=score({frames,players:[{version:'Base'}]},0)
  assert.equal(r.growth,7500+20+90)
  assert.equal(r.tail,3)
  assert.deepEqual(r.delivery,[5,2,1,4,3])
  assert.equal(r.lowDelivery,2)
  assert.equal(r.survival,-400)
})

function screen(metrics){
  return select(short.flatMap((seed,i)=>names.map((version,k)=>({
    seed,seat:i,rotation:i,version,upgrades:0,dead:0,delivered:0,military:0,
    growth:0,tail:0,lowDelivery:0,survival:0,...metrics(k,i)
  }))),names)
}
test('Alternate weights leave the locked result unchanged and handle constant ranks',()=>{
  const selected=screen(k=>({growth:5-k,tail:k}))
  const copy=structuredClone(selected),r=sensitivity(selected)
  assert.deepEqual(r.top,['Base','Feed'])
  assert.deepEqual(r.withoutGrowth,['Both','Rally'])
  assert.deepEqual(r.withoutTail,['Base','Feed'])
  assert.equal(r.spearman[0]['growth / tail'],-1)
  assert.equal(r.spearman[1]['tail / survival'],null)
  assert.deepEqual(selected,copy)
  const tail=sensitivity(screen(k=>({tail:k,lowDelivery:5-k})))
  assert.deepEqual(tail.top,['Both','Rally'])
  assert.deepEqual(tail.withoutTail,['Base','Feed'])
})
test('Omitting growth also removes it from tiebreaks. Absent summaries stay pending',()=>{
  const selected=screen(k=>({growth:k}))
  assert.deepEqual(report(selected).screen.withoutGrowth,['Base','Both'])
  assert.equal(report().screen,null)
  assert.equal(report(selected).final,null)
})
test('Rank exact 43/80 ties by the locked growth tiebreak',()=>{
  const ranks=[[1,3,4,3],[2,2,3,2],[4,4,2,4],[3,0,0,0],[0,1,1,1]]
  const r=sensitivity(screen(k=>{
    const [growth,tail,lowDelivery,s]=ranks[k]
    return {growth,tail,lowDelivery,survival:s-4}
  }))
  // Base and Feed both earn 43/80. The higher growth must win.
  assert.deepEqual(r.top,['Limit','Feed'])
  assert.deepEqual(r.exactWeightCheck,['Limit','Feed'])
})

const top=['Feed','Limit']
function cup(){
  return judge(rounds.flatMap((seed,i)=>[0,1,2,3].flatMap(rotation=>[...top,'B','C'].map((version,k)=>{
    const seat=(rotation+[2,0,3,1][k]+i)%4
    return {seed,version,rotation,seat,growth:k===0?[0,2,4,10][seat]:k===1?3:1,
      delivered:seat*100+k,tail:seat-2,lowDelivery:0,survival:0,upgrades:0,military:0,dead:0}
  }))).reverse(),top)
}
test('Seat summaries and deletion compare matching homes even with shuffled rows and different rotations',()=>{
  const [a,b]=report(null,cup()).final
  const {score,delivered,tail,lowDelivery}=a.policies.Feed
  assert.deepEqual(score.bySeat,[0,2,4,10])
  assert.equal(score.mean,4)
  assert.equal(score.variance,14)
  assert.equal(score.cv,Math.sqrt(14)/4)
  assert.equal(delivered.variance,12500)
  assert.equal(tail.cv,null)
  assert.equal(lowDelivery.cv,null)
  assert.equal(a.winner,'Feed')
  const cut=a.leaveOneOut[3]
  assert.equal(cut.winner,'Limit')
  assert.deepEqual(cut.omittedRotations,{Feed:1,Limit:3,B:0,C:2})
  assert.deepEqual(b.leaveOneOut[3].omittedRotations,{Feed:0,Limit:2,B:3,C:1})
  assert.equal(cut.means.B.delivered,102)
  assert.equal(cut.means.C.tail,-1)
})
test('Strict score ties and malformed or incomplete assignments',()=>{
  const v=cup()
  for(const r of v.rows)if(r.version==='Limit')r.growth=2
  assert.equal(finalMaps(v,top)[0].leaveOneOut[3].winner,null)
  const a=v.rows.filter(r=>r.version==='Feed'&&r.seed===rounds[0])
  ;[a[0].seat,a[1].seat]=[a[1].seat,a[0].seat]
  assert.throws(()=>finalMaps(v,top))
  assert.throws(()=>finalMaps({rows:cup().rows.slice(1)},top))
})
