'use strict'
// node pack.cjs            All seeds, both players at RCL 5 or the time limit.
// node pack.cjs --preview  Only the snapshots available in results/preview.
const fs=require('node:fs')
const path=require('node:path')
const assert=require('node:assert/strict')
const {gzipSync,gunzipSync}=require('node:zlib')
const {createHash}=require('node:crypto')
const {ids,parse}=require('./cases.cjs')
const docs=path.resolve(__dirname,'../../docs/v9')
const resultDir=path.resolve(__dirname,'results')
const csvCell=value=>{
  const s=String(value??'')
  return /[,"\r\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s
}

function validate(run,id,preview) {
  const {seed,mode}=parse(id)
  assert.equal(run.mode,mode)
  assert.equal(run.id,id)
  assert.equal(run.seed,seed)
  const {modules}=require('./grid.cjs').prepare(seed,mode)
  const digest=s=>createHash('sha256').update(s).digest('hex')
  assert.deepEqual(run.moduleHashes,modules.map(m=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,digest(v)]))),
    'AI modules or plan changed for '+seed)
  assert.equal(run.players.length,2)
  assert.equal(run.rooms.length,9)
  assert.equal(run.terrain.length,9)
  for (const map of run.terrain) assert.match(map,/^[0123]{2500}$/)
  assert.ok(run.end>0&&run.end<=run.limit,'invalid end tick for '+seed)
  if(!preview) assert.ok(run.end===run.limit||run.players.every(p=>p.milestones.rcl5),
    'unfinished run '+seed+' at tick '+run.end)
  let previous=0
  for(const f of run.frames) {
    assert.ok(f.tick>previous&&f.tick<=run.end)
    previous=f.tick
    assert.equal(f.rooms.length,9)
    assert.equal(f.scores.length,2)
    for(const s of f.scores) {
      assert.equal(s.tick,f.tick)
      assert.equal(s.mine0+s.mine1,s.remoteHarvest)
      assert.ok(s.remoteHarvest<=s.harvested)
    }
  }
  assert.equal(previous,run.end)
  for(const [i,p] of run.players.entries()) {
    assert.deepEqual(p.stats,run.frames.at(-1).scores[i])
    for(const t of Object.values(p.milestones)) assert.ok(Number.isInteger(t)&&t>0&&t<=run.end)
  }
}
// Each script contains a self-contained gzip member. Decode on demand with
// browser APIs, including when viewing a local copy over file://.
function replay(id,bytes) {
  const compressed=gzipSync(bytes,{level:9})
  assert.ok(gunzipSync(compressed).equals(bytes),'gzip mismatch for '+id)
  return ';(()=>{try{return new Response(new Blob([Uint8Array.from(atob("'+
    compressed.toString('base64')+'"),c=>c.charCodeAt(0))]).stream().pipeThrough(new DecompressionStream("gzip")))' +
    '.json().then(window.V9Replay).catch(e=>window.V9ReplayError('+JSON.stringify(id)+',e))}'+
    'catch(e){window.V9ReplayError('+JSON.stringify(id)+',e)}})()\n'
}
function csv(runs) {
  const stats=new Set(),milestones=new Set()
  for(const r of runs)for(const p of r.players) {
    for (const k of Object.keys(p.stats)) stats.add(k)
    for (const k of Object.keys(p.milestones)) milestones.add(k)
  }
  const header=['seed','mode','name','room','target','roomName','targetName','end','limit',...stats,...milestones]
  assert.equal(new Set(header).size,header.length,'duplicate CSV column')
  const lines=[header.join(',')]
  for(const r of runs)for(const p of r.players) {
    const row={seed:r.seed,mode:r.mode,name:p.name,room:p.room,target:p.target,
      roomName:r.rooms[p.room],targetName:r.rooms[p.target],end:r.end,limit:r.limit,...p.stats,...p.milestones}
    lines.push(header.map(k=>csvCell(row[k])).join(','))
  }
  return lines.join('\n')+'\n'
}
function pack(preview=false,write=fs.writeFileSync) {
  const runs=[],files=[]
  const directory=preview?path.join(resultDir,'preview'):resultDir
  assert.equal(new Set(ids).size,ids.length)
  for(const id of ids) {
    const input=path.join(directory,id+'.json')
    if(preview&&!fs.existsSync(input)) continue
    const bytes=fs.readFileSync(input)
    const run=JSON.parse(bytes.toString('utf8'))
    run.id=id
    validate(run,id,preview)
    const {terrain,exits,coords,controllers,frames,...summary}=run
    const body=replay(id,Buffer.from(JSON.stringify(run)))
    summary.payload={bytes:Buffer.byteLength(body),sha256:createHash('sha256').update(body).digest('hex')}
    runs.push(summary)
    files.push([path.join(docs,'replay-'+id+'.js'),body])
  }
  assert.ok(runs.length,'no V9 runs available in '+directory)
  if(!preview)assert.equal(runs.length,ids.length)
  files.push([path.join(docs,'results.csv'),csv(runs)])
  // Replace the index last, after every replay referenced by it is ready.
  files.push([path.join(docs,'data.js'),'window.V9='+JSON.stringify({runs})+'\n'])
  if(write===fs.writeFileSync) fs.mkdirSync(docs,{recursive:true})
  for(const [file,text] of files) write(file,text)
  return runs
}
if(require.main===module) {
  const preview=process.argv.includes('--preview')
  const runs=pack(preview)
  console.log(preview?'Preview':'Final',runs.map(r=>r.id+' @ T'+r.end).join(', '))
}
module.exports={pack,validate,csv,replay}
