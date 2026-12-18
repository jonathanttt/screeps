'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8').replaceAll('\r\n','\n')
const [target,left='north-stay',right='north-challenge']=process.argv.slice(2)
const view=read('../../../docs/v9/v9.js')
const map=view.slice(view.indexOf('function fit('),view.indexOf('const lens='))
 .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
const controls=[left,right].map((name,i)=>{
  const result=JSON.parse(read('runs/'+name+'/result.json'))
  assert(result.verified&&result.end===53000)
  assert.equal(result.experiment.variant,i?'challenge':'stay')
  const lines=read('runs/'+name+'/frames.ndjson').trimEnd().split('\n')
  const kept=[]
  for(let n=lines.length-1;n>=0;n--){
    const frame=JSON.parse(lines[n])
    if(frame.tick<50000)break
    if(frame.tick%50)continue
    const {tick,scores}=frame
    const r=frame.rooms[1]
    kept.unshift({tick,scores,rooms:[null,r]})
  }
  assert.equal(kept.length,61)
  for(const [k,p] of result.players.entries()){
    assert.equal(kept.at(-1).scores[k].byRoom[1]-kept[0].scores[k].byRoom[1],result.experiment.energy[k])
  }
  const {terrain,controllers,coords,players,experiment}=result
  return {terrain,controllers,coords,players,experiment,frames:kept}
})
assert.deepEqual(controls[0].frames[0],controls[1].frames[0])
assert.deepEqual(controls[0].experiment.base,controls[1].experiment.base)
assert.equal(controls[0].experiment.attacks,0)
assert(controls[1].experiment.attacks>0)
const out=read('north.html').replace('/*MAP*/',()=>map)
 .replace('/*DATA*/',()=>JSON.stringify(controls))
fs.writeFileSync(target,out)
console.log('Verified common initial frame and both forks. Slots:',controls[1].frames.length,Buffer.byteLength(out))
