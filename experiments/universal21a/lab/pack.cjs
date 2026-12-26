'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const cases=require('./cases.cjs'),base=path.resolve(__dirname,'..')
const preview=process.argv.includes('--preview')
const dir=preview?path.join(base,'scratch','preview'):path.resolve(process.argv[2])
const load=f=>JSON.parse(fs.readFileSync(path.resolve(base,f)))
const builds={A:require('../build.cjs').compile('E53N17').manifest.version,C:require('../../universalc/build.cjs').compile('E53N17').manifest.version}
const read=(v,id)=>{
 const n=cases[id].n,r=load('results/'+v+'-'+id+'-'+n+'.json')
 assert.equal(r.variant,v);assert.equal(r.id,id);assert.equal(r.limit,n);assert.equal(r.engine,'4.4.3')
 assert.equal(r.build,builds[v]||builds.A+'-'+v)
 assert.equal(r.frames.at(-1).t,n)
 assert.deepEqual(r.frames.at(-1).s,r.summary)
 assert.equal(Object.values(r.modes).reduce((x,y)=>x+y),n)
 assert.equal(r.summary.vault,(cases[id].stock||0)+r.summary.deposit-r.summary.withdraw)
 return r
}
const out={builds,cases:{},rounds:[],schedules:[]}
const modes=new Set(),csv=[],changes=[]
fs.mkdirSync(dir,{recursive:true})
for(const f of fs.readdirSync(path.join(base,'web')))fs.copyFileSync(path.join(base,'web',f),path.join(dir,f))
function gzip(name,d){
 const b=z.gzipSync(JSON.stringify(d),{level:9})
 const sha=crypto.createHash('sha256').update(b).digest('hex')
 const file=name+'-'+sha.slice(0,10)+'.bin'
 fs.writeFileSync(path.join(dir,file),b)
 return {file,sha}
}
function markers(r){
 const f=fn=>r.frames.find(fn)?.t||null
 return {rcl4:f(x=>x.t>1&&x.s.rcl===4),rcl5:f(x=>x.s.rcl===5),tower:f(x=>x.s.towers===2),fill:f(x=>x.s.towers===2&&x.s.loaded>250),clear:f(x=>x.t>120&&x.units.every(u=>u[0]!==1||u[3]==='visitor'))}
}
for(const id in cases){
 const test=!!cases[id].patrol
 if(preview&&test&&!fs.existsSync(path.join(base,'results','P-'+id+'-1200.json')))continue
 const a=read(test?'P':'A',id),c=read(test?'A':'C',id)
 assert.equal(a.initial,c.initial)
 assert.deepEqual(a.maps,c.maps)
 for(const frame of a.frames)assert(frame.decision?.reason&&frame.decision?.mode&&frame.decision?.metrics)
 for(const q of a.timeline){modes.add(q.mode);changes.push({id,...q})}
 for(const r of [a,c])csv.push({id,build:r.build,ticks:r.limit,...r.summary})
 out.cases[id]={test,n:a.limit,a:a.summary,c:c.summary,firstA:markers(a),firstC:markers(c),modes:a.modes,...gzip(id,{maps:a.maps,a:a.frames,c:c.frames,timeline:a.timeline})}
}
assert.equal(modes.size,7)
assert.equal(out.cases.downgrade.modes.recover>0,true)
assert(!out.cases.north.modes.recover)
assert(out.cases.sprint.modes.sprint&&!out.cases.short.modes.sprint)
assert(out.cases.invasion.modes.emergency&&out.cases.restart.modes.rebuild)
assert(out.cases.border.modes.reserve&&!out.cases.visitor.modes.emergency)
const savings=read('A','savings')
for(const code of ['GGG','GGS','GSG','GSS','SGG','SGS','SSG','SSS','A']){
 if(preview&&code!=='A'&&!fs.existsSync(path.join(base,'results',code+'-savings-3000.json')))continue
 const r=read(code,'savings')
 assert.equal(r.initial,savings.initial)
 const slices=[1000,2000,3000].map(t=>r.frames.find(f=>f.t===t).s)
 for(const q of out.schedules)for(let i=1;i<=3;i++)if(code.slice(0,i)===q.code.slice(0,i))
   assert.deepEqual(slices[i-1],q.slices[i-1],'matched prefixes diverged')
 out.schedules.push({code,slices})
}
if(!preview)assert.equal(out.schedules.length,9)
for(const group of ['tri','center']){
 const seats={}
 for(let i=0;i<3;i++){
  let filename='tri/results/'+group+'-'+i+'.json'
  if(preview&&!fs.existsSync(path.join(base,filename)))filename='tri/results/test-500-0.json'
  const r=load(filename)
  assert.equal(r.players.length,3);assert.equal(r.frames.at(-1).tick,r.limit)
  if(!preview){assert.equal(r.limit,6000);assert.equal(r.rotation,i)}
  for(const p of r.players)(seats[p.version]??=new Set()).add(p.room)
  out.rounds.push({group,i,n:r.limit,players:r.players.map(({version,room,stats,spawn})=>({version,room,stats,spawn})),pairs:r.pairs,...gzip(group+i,r)})
 }
 if(!preview)assert.deepEqual(Object.values(seats).map(x=>x.size),[3,3,3])
}
function save(k,rows){
 const headers=Array.from(new Set(rows.flatMap(o=>Object.keys(o))))
 fs.writeFileSync(path.join(dir,k+'.csv'),[headers.join(','),...rows.map(o=>headers.map(h=>o[h]??'').join(','))].join('\n')+'\n')
}
save('results',csv);save('changes',changes);save('stages',out.schedules.flatMap(q=>q.slices.map((s,i)=>({code:q.code,t:(i+1)*1000,...s}))))
fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(out)+'\n')
console.log(builds,Object.keys(out.cases).length,Array.from(modes),out.schedules.length,out.rounds.length)
