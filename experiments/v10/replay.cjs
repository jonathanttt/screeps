'use strict'
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict')
const out=process.argv[2]||'replay.html'
const data={}
function add(key,dir,id,label) {
  const file=path.join(__dirname,'runs',dir,'results',id+'.json')
  const r=JSON.parse(fs.readFileSync(file,'utf8'))
  assert.equal(r.end,r.frames.at(-1).tick)
  if(!dir.startsWith('duel-'))assert(r.players.every(p=>p.milestones.rcl5))
  const hubs=['hub','both'].includes(dir)?require('./plan.cjs').prepare(r.seed,'open',dir).players.map(p=>
    p.routes.slice(2,4).map(route=>require('./hub').station(route,p.terrain[0])).filter(Boolean)):[[],[]]
  for(const f of r.frames){
    for(const s of f.scores){
      if(s.decision)s.switched=s.decision.switchTick
      delete s.decision
    }
    for(const room of f.rooms){
      room.dots=room.dots.map(([n,x,y,e,i])=>[n.startsWith('rc')?1:n.startsWith('rm')?2:/^[uw]/.test(n)?3:n.startsWith('c0-')?4:n.startsWith('m0-')?5:0,x,y,e,i])
      delete room.piles
    }
  }
  const {terrain,controllers,rooms,coords,frames,players,end}=r
  data[key]={label,end,body:z.gzipSync(JSON.stringify({terrain,controllers,rooms,coords,frames,players,end,hubs}),{level:2}).toString('base64')}
}
for(const [i,v] of ['rush-dynamic','dynamic-rush'].entries()){
  const name='11989-'+v
  add('d'+i,'duel-'+name+'-2500',name,i?'西北 動態　／　東南 搶占':'西北 搶占　／　東南 動態')
}
if(!process.argv.includes('--duel-only')){
  for(const seed of [41019,59366])for(const v of seed===41019?['base','both','flow','hub']:['base','both'])
    add(seed+v,v,seed+'-open',({base:'V9 原版',both:'V10 站點＋流場',hub:'僅站點',flow:'僅流場'})[v])
}
const html=fs.readFileSync(path.join(__dirname,'replay.html'),'utf8').replace('/*DATA*/null',()=>JSON.stringify(data))
fs.writeFileSync(out,html)
console.log(out,Object.keys(data),html.length)
