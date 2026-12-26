'use strict'
// A single policy change in a nine-seat, unpatrolled, paired experiment.
// C is truncated at the last saved frame shared with Q. Never use C's end
// scores, total contact durations or milestones after that cutoff.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {validate}=require('./audit.cjs')
const {match,seeds}=require('./match.cjs')
const cutoff=3950
const metrics=['homeHarvest','remoteHarvest','returned','delivered','accountedDelivery','upgrades',
  'switches','redirects','retreats','hitsTaken','v10RemoteHarvest','v10Returned','v10Upgrades']

function codeCheck(seed,i){
  const c=match(seed,i,'C'),q=match(seed,i,'Q')
  const k=c.candidate
  assert.equal(k,q.candidate)
  const test='alternative.score>active.score+toll'
  const code=c.modules[k].u18remote
  assert.equal(code.split(test).length,2)
  const expected={...c.modules[k],u18remote:code.replace(test,'(alternative.pressure>0||active.pressure>0)&&'+test)}
  assert.deepEqual(q.modules,c.modules.map((m,j)=>j===k?expected:m))
  return k
}

function load(variant,seed,i){
  const file=[variant,seed,i,variant==='Q'?cutoff:12000].join('-')+'.json'
  const r=JSON.parse(fs.readFileSync(path.join(__dirname,'results',file),'utf8'))
  validate(r,variant,seed,i)
  assert.equal(r.pressure,false)
  assert(r.frames.every(f=>f.fleetD.length===0))
  return r
}

function measure(r,k){
  const frame=r.frames.find(f=>f.tick===cutoff)
  const a=frame.scores[k],v=frame.scores[r.players.findIndex(p=>p.version==='V10')]
  const t=r.players[k].milestones
  const contacts=r.pairs.filter(p=>p.a===k||p.b===k).map(p=>p.first).filter(n=>n&&n<=cutoff)
  const redirects=(r.events||[]).filter(e=>e.tick<=cutoff&&e.reason==='redirect')
  const time=n=>n&&n<=cutoff?n:null
  return {
    firstContact:contacts.length?Math.min(...contacts):null,firstRemote:time(t.remote),
    firstReturn:time(t.firstReturn),firstSwitch:time(t.switch),firstRedirect:redirects[0]?.tick??null,
    homeHarvest:a.harvest-a.remoteHarvest,remoteHarvest:a.remoteHarvest,returned:a.returned,
    delivered:frame.flow[k].delivered,accountedDelivery:a.delivered,upgrades:a.upgrades,
    switches:a.switches,redirects:redirects.length,retreats:a.retreats,hitsTaken:a.hitsTaken,
    v10RemoteHarvest:v.remoteHarvest,v10Returned:v.returned,v10Upgrades:v.upgrades,programSha256:r.players[k].hash
  }
}

// Compare all three players' sampled counters and the candidate's target.
// Divergence can predate a switch. Never discard these seats or call an
// identical summary proof that positions/unsampled ticks were identical.
function prefix(c,q,firstSwitch){
  let prefixThrough=null,firstPrefixDiff=null,prefixFields='',prefixDiffFrames=0
  for(const [n,f] of q.frames.entries()){
    if(f.tick>cutoff||firstSwitch!=null&&f.tick>=firstSwitch)break
    const g=c.frames[n]
    assert.equal(g.tick,f.tick)
    prefixThrough=f.tick
    const diff=[]
    for(const category of ['scores','flow'])for(const [j,s] of g[category].entries()){
      const b=f[category][j]
      for(const name of Object.keys(s)){
        if(typeof s[name]==='number'&&s[name]!==b[name])
          diff.push([j,category,name,s[name],b[name]].join(':'))
      }
    }
    if(g.choice?.target!==f.choice?.target)diff.push('target:'+g.choice?.target+':'+f.choice?.target)
    if(diff.length){
      prefixDiffFrames++
      if(firstPrefixDiff==null){
        firstPrefixDiff=f.tick
        prefixFields=diff.join('|')
      }
    }
  }
  return {prefixThrough,firstPrefixDiff,prefixDiffFrames,prefixFields}
}

function pair(seed,i){
  const c=load('C',seed,i),q=load('Q',seed,i),k=codeCheck(seed,i)
  for(const key of ['seed','rotation','engine','rooms','terrain','coords','controllers','sites'])
    assert.deepEqual(c[key],q[key])
  const seats=r=>r.players.map(({room,spawn,version,build,hash},j)=>[room,spawn,version,build,j===k?null:hash])
  assert.deepEqual(seats(c),seats(q))
  assert.notEqual(c.players[k].hash,q.players[k].hash)
  const C=measure(c,k),Q=measure(q,k)
  const audit=prefix(c,q,C.firstSwitch)
  if(audit.firstPrefixDiff!==null)
    console.warn('前綴差異',seed,i,'T'+audit.firstPrefixDiff,audit.prefixFields)
  const row={seed,rotation:i,seat:k,room:c.rooms[c.players[k].room],tick:cutoff,...audit}
  for(const [variant,data] of Object.entries({C,Q}))for(const [key,v] of Object.entries(data))
    row[variant+'_'+key]=v
  return row
}

function summarize(rows){
  const out={pairs:rows.length,prefixDifferences:rows.filter(r=>r.firstPrefixDiff!=null).length,C:{},Q:{},delta:{},qHigher:{}}
  for(const k of metrics){
    for(const v of ['C','Q'])out[v][k]=rows.reduce((sum,r)=>sum+r[v+'_'+k],0)
    out.delta[k]=out.Q[k]-out.C[k]
    out.qHigher[k]=rows.filter(r=>r['Q_'+k]>r['C_'+k]).length
  }
  return out
}

function main(outDir){
  const rows=[]
  for(const seed of seeds)for(let i=0;i<3;i++)rows.push(pair(seed,i))
  assert.equal(rows.length,9)
  console.table(rows.map(r=>Object.fromEntries(['seed','rotation','firstPrefixDiff',...['C','Q'].flatMap(v=>
    ['switches','remoteHarvest','returned','delivered','upgrades'].map(k=>v+'_'+k))].map(k=>[k,r[k]]))))
  console.log(JSON.stringify(summarize(rows)))
  if(outDir){
    const header=Object.keys(rows[0])
    const csv=[header,...rows.map(r=>header.map(k=>r[k]))].map(values=>values.join(',')).join('\n')+'\n'
    fs.mkdirSync(outDir,{recursive:true})
    fs.writeFileSync(path.join(outDir,'quiet.csv'),csv)
  }
}
if(require.main===module)main(process.argv[2])
module.exports={pair,codeCheck,measure,prefix,summarize}
