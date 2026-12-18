'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const crypto=require('node:crypto'),path=require('node:path'),fs=require('node:fs')
const plans=require('./plans.json')
const source=require('./modules.cjs')
const doc=name=>fs.readFileSync(path.resolve(__dirname,'../../docs',name),'utf8')
const window={}
require('node:vm').runInNewContext(doc('v7-data.js'),{window},{timeout:10000})
const runs=window.V7DATA.runs
const [keys,...lines]=doc('v7-results.csv').trim().split(/\r?\n/).map(s=>s.split(','))
const rows=Object.fromEntries(lines.map(cells=>{
  assert.equal(cells.length,keys.length)
  const row=Object.fromEntries(keys.map((k,i)=>[k,cells[i]]))
  return [row.id,row]
}))
const get=id=>runs.find(r=>r.id===id)
const score=id=>get(id).milestones.rcl3

test('every published strategy matches its engine modules and CSV',()=>{
  assert.equal(plans.length,53)
  assert.equal(runs.length,plans.length)
  assert.equal(Object.keys(rows).length,runs.length)
  for(const p of plans){
    const r=get(p.id),s=rows[p.id]
    assert.equal(s.sha256,crypto.createHash('sha256').update(JSON.stringify(source(p))).digest('hex'),r.id)
    assert.equal(s.map,p.plan.terrain||'plain')
    assert.equal(s.map,r.map)
    assert.equal(r.stats.errors,0)
    assert.equal(r.stats.spent,r.bodies.reduce((n,[,,cost,num])=>n+cost*num,0))
    assert.equal(+s.rcl3,r.milestones.rcl3)
    assert.equal(r.frames.find(f=>f.rcl===3).tick,+s.rcl3)
    assert.equal(r.frames.at(-1).tick,+s.end)
    for(const [key,t] of Object.entries(r.milestones)){
      assert.equal(+s[key],t)
      assert(r.frames.some(f=>f.tick===t))
    }
    assert.equal(+s.upgrades2000,r.frames.find(f=>f.tick===2000).upgrades)
    for(const suffix of ['2000','AtRCL3','']){
      const value=k=>+s[k+suffix]
      const expenses='loss spent upgrades bank carried buried pile build stored repair'
      assert.equal(value('harvested')+300+value('passive'),expenses.split(' ').reduce((n,k)=>n+value(k),0))
      assert(value('returned')<=value('remoteHarvest'))
    }
    if(p.plan.reserve){
      const m=r.milestones
      assert(m.rcl3<m.claimSpawn&&m.claimSpawn<m.reserved)
      assert.equal(r.stats.extensions,7)
      assert(r.stats.reservation>0&&r.stats.reserveEvents>0)
      assert(r.bodies.some(([,parts,cost])=>parts.includes('CLAIM')&&cost===650))
    }else assert.equal(r.stats.reserveEvents,0)
    assert.equal(r.stats.roads,p.plan.roadLength||0)
  }
})

test('check both 50 × 50 maps, the shared border, and actual positions at every replay sample',()=>{
  for(const r of runs){
    for(const [side,terrain] of r.terrain.entries()){
      assert.equal(terrain.length,2500)
      for(let y=0;y<50;y++)assert.equal(terrain[y*50+(side?0:49)],y>=23&&y<=27?'0':'1')
      if(r.map==='ridge'){
        const matrix=new Array(2500).fill('0')
        const tile={
          get(x,y){return ['plain','wall','swamp'][matrix[y*50+x]]},
          set(x,y,value){matrix[y*50+x]=value==='wall'?'1':'2';return this}
        }
        for(let i=0;i<50;i++){
          tile.set(i,0,'wall').set(i,49,'wall')
          if(!side||i<23||i>27)tile.set(0,i,'wall')
          if(side||i<23||i>27)tile.set(49,i,'wall')
        }
        for(const [x,y] of side?[[4,21],[5,29],[12,25]]:[[17,21],[35,18],[25,34]])tile.set(x,y,'wall')
        require('./terrain.cjs')(side,tile)
        assert.equal(terrain,matrix.join(''))
      }
      const samples=new Map(r.frames.map(f=>[f.tick,[]]))
      for(const track of r.tracks[side]){
        assert(track.length>=3&&track.length%2===1)
        for(let i=1,t=track[0];i<track.length;i+=2,t++){
          const x=track[i],y=track[i+1]
          assert(x>=0&&y>=0&&x<50&&y<50)
          assert.notEqual(terrain[y*50+x],'1')
          if(i>1)assert(Math.max(Math.abs(track[i-2]-x),Math.abs(track[i-1]-y))<=1)
          samples.get(t)?.push(y*50+x)
        }
      }
      for(const f of r.frames){
        const dots=Array.from(f.rooms[side].dots,([,x,y])=>y*50+x)
        assert.deepEqual(samples.get(f.tick).sort(),dots.sort(),r.id+' tick '+f.tick)
      }
    }
  }
})

test('separate leaderboards and evidence of the tested mechanics',()=>{
  const first=map=>runs.filter(r=>r.map===map).sort((a,b)=>score(a.id)-score(b.id))[0]
  assert.equal(first('plain').id,'x3')
  assert.equal(score('f1'),2982)
  assert.equal(score('x3'),2508)
  assert.equal(first('ridge').milestones.rcl3,2557)
  assert.equal(score('t8'),score('t12'))
  assert.equal(score('t1'),2985)
  assert.equal(Math.max(...lines.map(row=>+row[keys.indexOf('upgrades2000')])),35775)
  assert.equal(get('x3').roleStats.apprenticeHarvest,556)
  assert.equal(get('h4').roleStats.hybridUpgraded,5308)
  assert.equal(get('t6').crossing.bypass,0)
  assert.equal(get('t7').crossing.pass,0)
  assert(get('t8').crossing.pass>0&&get('t8').crossing.bypass>0)
  assert.equal(get('t9').stats.build,1500)
  assert.equal(get('t9').milestones.firstRoad,1079)
  assert.equal(get('p6').milestones.reserved,3765)
  assert.equal(get('t5').milestones.reserved,4000)
})
