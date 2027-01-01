'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {createHash}=require('node:crypto')
const hash=x=>createHash('sha256').update(x).digest('hex')
const base=path.join(__dirname,'scratch','fork')
const jobs=[[908723415,3],[782066579,0],[908723415,0],[782066579,2],
  [782066579,1],[908723415,2],[908723415,1],[782066579,3]]
const time=17000
// Record a rejected renewal with at least 300 energy available and a gap of
// at most 250. Keep the preceding tick or the most recent 25-tick boundary.
function instrument(m){
  const out={...m}
  for(const k of ['u18remote','he_u18remote']){
    const marker='memory.advance=true;s.advanceAttempt=charge'
    assert.equal(m[k].split(marker).length,2)
    out[k]=m[k].replace(marker,marker+`
   s.forkBid={cost:charge,gain,bank:sp.room.energyAvailable,line,room,hold:!!j.hold,due:j.due}
`)
  }
  return out
}
function eligible(b){
  return !!b&&b.gain>0&&b.cost>b.bank&&b.bank>=300&&b.cost-b.bank<=250&&!b.hold&&!['m','c'].includes(b.due)
}
function collect(index,port,smoke=false){
  const [seed,rotation]=jobs[index]
  const {r,job}=require('./harbor.cjs').build(seed,rotation)
  const seat=job.roles[3],tag=smoke?'probe':'source'+index
  const dir=path.join(base,tag)
  const {mkdirSync,writeFileSync}=fs
  mkdirSync(dir,{recursive:true})
  assert(!fs.existsSync(path.join(dir,'start.json')))
  writeFileSync(path.join(dir,'start.json'),JSON.stringify({index,port,seed,rotation,seat,job}),{flag:'wx'})
  r.modules[seat]=instrument(r.modules[seat])
  process.argv.splice(2,process.argv.length-2,rotation,time,port,seed,'Collect')
  const cases=[]
  let last,after=smoke?1:4999
  function done(){
    writeFileSync(path.join(dir,'done.json'),JSON.stringify(cases),{flag:'wx'})
    console.log('finished',tag,cases.length)
    return true
  }
  require('../../v22/engine.cjs').startMatch({dir,codeCache:true,match:()=>r,async afterTick({tick,mem,env,work,keys}){
    const s=mem[seat].v13eStatus?.remote
    if(tick>=after){
      const b=s?.tick===tick&&s.forkBid
      if(last&&(smoke?tick===12:eligible(b))){
        const slot=cases.length,file=path.join(dir,slot+'.json')
        fs.copyFileSync(last.file,file,fs.constants.COPYFILE_EXCL)
        const meta={tag,slot,seed,rotation,seat,keys,tick:last.tick,attempt:tick,
          bid:b||null,digest:hash(fs.readFileSync(file)),code:hash(JSON.stringify(r.modules)),engine:require('@screeps/engine/package.json').version}
        assert(tick-last.tick>0&&tick-last.tick<=25)
        writeFileSync(path.join(dir,slot+'.meta.json'),JSON.stringify(meta),{flag:'wx'})
        cases.push(meta)
        console.log('snapshot',tag,slot,last.tick,tick,JSON.stringify(meta.bid))
        if(smoke||cases.length===3)return done()
        last=null
        after=tick+1500
      }else if(!last||tick%25===0||s?.advanceOffer){
        const field='boundary-0.json'
        assert.equal(await env.hget('TRIAD_BOUNDARY_v1',field),field)
        last={file:path.join(work,field),tick}
      }
    }
    if(tick===time)return done()
  }})
}
if(require.main===module)collect(+process.argv[2],+process.argv[3],process.argv[4]==='probe')
module.exports={base,jobs,hash,eligible,instrument}
