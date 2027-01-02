'use strict'
// Generates a local research candidate only. Do not auto-publish or deploy.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {hash}=require('./base.cjs')
function verify(c,read){
  const prev=require('./c7.cjs').release()
  const matches=[]
  for(const scenario of ['cold','contact']){
    const pair=[prev,c].map(({version,modules},i)=>{
      const d=read(version+'-'+scenario)
      assert.equal(d.version,version)
      assert.equal(d.code,hash(JSON.stringify(modules)))
      assert.equal(d.scenario,scenario)
      assert.equal(d.route,scenario==='cold'?'E53N16':'E52N17')
      assert.equal(d.limit,1800)
      const last=d.frames.at(-1)
      assert.equal(last.tick,d.limit)
      assert.equal(last.spawn,d.orders.reduce((v,o)=>v+o[3],0))
      assert.equal(last.pilot,d.orders.reduce((v,o)=>v+(o[4]?o[3]:0),0))
      assert.equal(last.afterSpawn,last.local+last.north+(scenario==='cold'?last.south:last.west)-last.spawn)
      assert(last.north>0&&last.upgrades>0&&last.local>0)
      if(scenario==='cold')assert(last.pilot>0&&last.south>last.pilot&&d.first.repaid)
      else assert(d.first.second<750&&d.first.stop>=750&&d.first.stop<=752)
      const large=d.orders.filter(o=>o[3]>700)
      if(i){
        assert(d.frames.every(f=>f.extensions>=8&&f.extensions<=12&&f.capacity<=900))
        assert(large.every(o=>o[1]==='u'&&[800,900].includes(o[3])))
        if(last.extensions>10)assert(large.length)
      }
      return {version,engine:d.engine,first:d.first,last,large}
    })
    assert.equal(pair[0].engine,pair[1].engine)
    matches.push({scenario,baseline:pair[0],candidate:pair[1]})
  }
  return matches
}
function pack(){
  const c=require('./c8.cjs').release(),root=path.join(__dirname,'scratch')
  const matches=verify(c,n=>JSON.parse(fs.readFileSync(path.join(root,'outpost',n+'.json'),'utf8')))
  const dir=path.join(root,c.version)
  fs.mkdirSync(dir,{recursive:true})
  const write=(name,text)=>{
    const f=path.join(dir,name)
    if(!fs.existsSync(f))fs.writeFileSync(f,text,{flag:'wx'})
    assert.equal(hash(fs.readFileSync(f)),hash(text))
  }
  const build={version:c.version,home:'E53N17',shard:'shard3',candidateOnly:true,matches,files:{}}
  for(const [k,s] of Object.entries(c.modules)){
    write(k+'.js',s)
    build.files[k]=hash(s)
  }
  write('build.json',JSON.stringify(build,null,2)+'\n')
  console.log(dir,JSON.stringify(matches.map(m=>({scenario:m.scenario,extensions:m.candidate.last.extensions,
    large:m.candidate.large.length,deltaUpgrades:m.candidate.last.upgrades-m.baseline.last.upgrades,
    deltaStock:m.candidate.last.stock-m.baseline.last.stock}))))
}
if(require.main===module)pack()
module.exports={verify}
