'use strict'
const test=require('node:test'),assert=require('node:assert/strict')
const {disabled}=require('./watch-collect.cjs')
const {choose,alarm,plan}=require('./watch-policy.js')
const {patch}=require('./watch-plan.cjs')
const {summarize,evaluate}=require('./watch-report.cjs')
test('fast body view matches stored part health including the last partial WORK',()=>{
  const c={name:'one',type:'creep',body:['work','work','carry','move'].map(type=>({type}))}
  const m={creeps:{one:{remote:true,role:'rm',line:'X',target:'near'}}}
  for(let hits=1;hits<=400;hits++){
    const raw={...c,hits,body:c.body.map(({type},k)=>({type,hits:Math.min(100,Math.max(0,hits-100*(3-k)))}))}
    const out=disabled([{...c,hits}],()=>true,m)
    assert.equal(out.length,Number(hits<=200))
    assert.deepEqual(out,disabled([raw],()=>true,m))
  }
})
test('a vacated working slot cannot buy an escort with stale income',()=>{
  const a={name:'A',age:0,threat:1,strength:1,work:0,cars:1,receipts:2000,cargo:0}
  const b={...a,name:'B',work:2,receipts:300}
  assert.equal(choose({},100,[a,b]),'B')
  assert.equal(choose({},100,[a]),undefined)
  assert.equal(choose({},100,[{...a,cargo:100,urgent:true}]),'A')
  for(const v of [{closed:true},{threat:0},{age:101},{threat:9},{receipts:0,cars:0}])
    assert.equal(choose({},100,[{...b,...v}]),undefined)
})
test('a patrol order expires and cannot override recall or unrelated operations',()=>{
  const s={hit:{},alarms:0,release:0}
  alarm(s,{line:'a',target:'R'},120)
  const run=(now,old,recall=false)=>plan(s,now,old,{}, {},[],{},[],recall)
  assert.equal(run(120,'R',true),'R')
  assert.equal(run(121,'R'),null)
  assert.equal(run(121,'Q'),'Q')
  assert.equal(run(421,'R'),'R')
  assert.equal(s.release,1)
})
test('withdrawal raises one alarm, not one per tick of the journey home',()=>{
  const src=patch(require('./anchor.cjs').roster().Anchor.m)
  for(const k of ['u18remote','he_u18remote']){
    const code=src[k].split("require('muster')(units,WORK,Memory.muster,c=>{")[1].split('if(c.room.name')[0]
    const fire=new Function('Memory','ctl','c','now','require',code)
    const m={},control={loss:{}},c={memory:{line:'42',target:'R'}}
    for(let t=1;t<=50;t++)fire(m,control,c,t,k=>require('./'+(k==='anchor'?'anchor':'watch')+'-policy.js'))
    assert.equal(m.watchGuard.alarms,1)
    assert.equal(m.watchGuard.hit.R,1)
  }
})
test('field comparison excludes the chosen seat, keeps ties and requires a positive opponent for a percentage',()=>{
  const {compare}=require('./watch-field.cjs')
  const duel=ns=>compare(ns.map(net=>({net})),{roles:[3,0,2,1],versions:['D','P','H','A']})
  const a=duel([100,120,90,100])
  assert.equal(a.leader,'D / P')
  assert.equal(a.twenty,true)
  assert.equal(duel([100,119,90,100]).twenty,false)
  assert.equal(duel([100,100,90,100]).win,false)
  assert.equal(duel([0,13,0,-1]).percent,null)
  assert.equal(duel([0,13,0,-1]).twenty,false)
})
test('the same net-income leader supplies all metrics, splitting ties evenly',()=>{
  const {gap}=require('./watch-gap.cjs')
  const row=(net,remote)=>({net,remote,local:net,delivered:0,truck:0,army:0,spawn:0,other:0,lost:0,upgrades:0})
  const g=gap([row(10,200),row(12,50),row(11,5000),row(12,70)],0)
  assert.equal(g.net,-2)
  assert.equal(g.remote,140)
})
test('opening inventory excludes spawning units and broken body parts',()=>{
  const {inventory}=require('./watch-start.cjs')
  const miner={name:'a',type:'creep',body:[{type:'work',hits:0},{type:'work',hits:20}]}
  const car={name:'b',type:'creep',store:{energy:40},body:[{type:'carry',hits:0},{type:'carry',hits:1}]}
  const m={creeps:{a:{remote:true,role:'rm'},b:{remote:true,role:'rc'}},v13e:{outposts:{delivered:200}}}
  assert.deepEqual(inventory([miner,car,{...car,spawning:true}],m),
    {credited:200,cargo:40,work:1,capacity:50,miners:1,cars:1,fire:0})
})
function fixture(){
  return ['Anchor','Watch','Harbor'].flatMap(arm=>[1,2].map(repeat=>({
    arm,repeat,index:0,digest:'abc',first:'units',seed:1,seat:0,rotation:1,tick:1000,engine:'4.4.3',fingerprint:'v',
    home:'home',initial:[{room:'R'}],endTime:2001,orders:[],patrol:[],code:arm,
    frames:Array.from({length:21},(_,i)=>{
      const p=i*(arm==='Watch'?2:1)
      return {t:50*i,stats:[{local:p,delivered:p,other:0,army:0,lost:0,remote:p,upgrades:0,spawn:0,net:2*p}],
        byRoom:{R:{mine:p}},covered:i,redirect:i,release:0}
    })
  })))
}
test('matched screen rejects mismatched worlds, duplicates, weak second map or missed commands',()=>{
  const a=summarize(fixture()),b=summarize(fixture())
  b.seed=2
  assert.equal(evaluate([a]).pass,false)
  assert.equal(evaluate([a,b]).pass,true)
  b.stats.Watch.redirect=0
  assert.equal(evaluate([a,b]).pass,false)
  b.stats.Watch.redirect=4
  b.stats.Harbor.delivered=99
  assert.equal(evaluate([a,b]).pass,false)
  for(const bad of [{digest:'z'},{first:'z'},{repeat:2},{code:'z'}]){
    const rows=fixture()
    Object.assign(rows[0],bad)
    assert.throws(()=>summarize(rows))
  }
})
