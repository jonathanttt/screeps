'use strict'
// Save the first game boundary where an active remote miner has lost all
// its WORK. The program has not yet taken its first withdrawal decision.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {base,hash}=require('./fork-collect.cjs')
const jobs=require('./anchor-lock.json')
const tag=i=>'watchHit'+i,dir=i=>path.join(base,tag(i))
function disabled(objects,mine,mem){
  const rows=[]
  for(const c of objects){
    if(c.type!=='creep'||c.spawning||!mine(c)||c.body.some((p,k)=>p.type==='work'&&
      (p.hits??(c.hits-100*(c.body.length-1-k)))>0))continue
    const m=mem.creeps?.[c.name]
    if(m?.role!=='rm'||!m.remote||!m.line)continue
    rows.push({name:c.name,room:m.target,line:m.line,hits:c.hits})
  }
  return rows
}
function collect(i,port){
  const {seed,rotation}=jobs[i],{r,job}=require('./anchor.cjs').build(seed,rotation)
  assert.deepEqual(job,jobs[i])
  const seat=job.roles[3],limit=5000
  fs.mkdirSync(dir(i),{recursive:true})
  const dest=path.join(dir(i),'0.json')
  assert(!fs.existsSync(dest))
  process.argv.splice(2,process.argv.length-2,rotation,limit,port,seed,'Watch')
  require('../../v22/engine.cjs').startMatch({dir:dir(i),codeCache:true,match:()=>r,
    async afterTick({tick,mem,all,owner,env,work,keys}){
      const initial=disabled(all,c=>owner(c)===seat,mem[seat])
      if(!initial.length&&tick<limit)return
      const info={index:i,tag:tag(i),slot:0,seed,rotation,seat,keys,tick,initial,
        home:r.world.rooms[r.players[seat].room],engine:require('@screeps/engine/package.json').version,
        hashes:r.players.map(p=>p.hash)}
      if(initial.length){
        assert.equal(mem[seat].muster?.relieved||0,0)
        const field='boundary-0.json'
        assert.equal(await env.hget('TRIAD_BOUNDARY_v1',field),field)
        fs.copyFileSync(path.join(work,field),dest,fs.constants.COPYFILE_EXCL)
        // The fast view omits individual part hits. Only accept the boundary
        // after checking all parts again against the persisted engine state.
        const raw=fs.readFileSync(dest)
        const objects=JSON.parse(raw).collections.find(c=>c.name==='rooms.objects').data
        assert.deepEqual(disabled(objects,c=>c.user===keys[seat].split(':')[1],mem[seat]),initial)
        info.digest=hash(raw)
      }
      fs.writeFileSync(path.join(dir(i),'0.meta.json'),JSON.stringify(info),{flag:'wx'})
      console.log('capture',i,tick,initial.length,info.home)
      return true
    }})
}
function tasks(){
  return [6,4,7,5,1,2,0,3].map(i=>({key:tag(i),script:'watch-collect.cjs',args:[i],
    done:path.join(dir(i),'0.meta.json')}))
}
if(require.main===module){
  if(process.argv.length===4)collect(+process.argv[2],+process.argv[3])
  else require('./fork-queue.cjs').queue(tasks(),4).catch(e=>{console.error(e);process.exitCode=1})
}
module.exports={dir,disabled,jobs,tasks}
