'use strict'
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm')
const {fixture,graph,analyze,layouts,row,costPerPlainRoad}=require('./network.js')
const {render}=require('./page.cjs')
test('a shared pick-up and delivery tile costs zero moves, two further tiles cost two',()=>{
  const g=graph({storage:[0,0],roads:[[1,0],[2,0],[3,0]],extensions:[[1,1],[4,0]]})
  assert.deepEqual(g.search().costs,[0,2])
  assert.deepEqual(g.search(1).costs,[0,null])
  assert.equal(g.search(0).served,0)
  assert.equal(g.search(0).steps,null)
})
test('all 24 fixtures have equal budgets, valid sites and reachable goals',()=>{
  for(const n of [20,30,40,50])for(const kind of layouts){
    const f=fixture(kind,n),cells=[f.storage,...f.extensions,...f.roads]
    assert.equal(f.roads.length,28)
    assert.equal(f.extensions.length,n)
    assert.equal(costPerPlainRoad*f.roads.length,8400)
    assert.equal(new Set(cells.map(String)).size,cells.length)
    const a=analyze(f),b=analyze(f,true)
    for(const x of [a,b]){
      assert.equal(x.open.served,n)
      assert.equal(x.open.reachableRoads,28)
      assert.equal(x.failures.length,28)
      assert.equal(x.worst.served,Math.min(...x.failures.map(r=>r.served)))
    }
    assert.equal(b.worst.served,n)
    for(const [i,r] of a.failures.entries()){
      for(const [k,d] of r.costs.entries())if(d!==null){
        const detour=b.failures[i].costs[k]
        assert(detour!==null&&detour<=d)
        assert(d>=a.open.costs[k])
      }
    }
  }
})
test('the diagonal example has fewer triple neighbors than the spine, but more alternatives',()=>{
  const rows=layouts.map(k=>row(k,50,false))
  assert.deepEqual(rows.map(x=>x.critical),[3,24,9])
  assert.deepEqual(rows.map(x=>x.worstServed),[47,26,46])
  assert.deepEqual(rows.map(x=>x.steps),[1.62,4.3,1.9])
  assert.deepEqual(rows.map(x=>x.adjacent3),[28,38,28])
})
test('the standalone page has no remote data source and all controls update the maps',()=>{
  const html=render()
  assert(!/fetch\(|XMLHttpRequest|\/api\/|[WE]\d+[NS]\d+|<script src=/i.test(html))
  const elements={count:{value:'50'},cards:{},result:{}}
  const buttons=[]
  for(const [key,values] of [['mode',['road','plain']],['case',['normal','blocked']]]){
    const group=values.map(v=>({dataset:{[key]:v},setAttribute(){}}))
    for(const b of group)b.parentElement={querySelectorAll:()=>group}
    buttons.push(...group)
  }
  const document={getElementById:k=>elements[k],querySelectorAll:()=>buttons}
  const ctx=vm.createContext({document})
  for(const [,src] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(src,ctx)
  const cards=()=>elements.cards.innerHTML
  assert.equal(cards().match(/<svg /g).length,3)
  assert.equal(cards().match(/50 \/ 50 可達/g).length,3)
  buttons[3].onclick()
  assert(cards().includes('26 / 50 可達'))
  buttons[1].onclick()
  assert.equal(cards().match(/50 \/ 50 可達/g).length,3)
  elements.count.value='20'
  elements.count.onchange()
  assert.equal(cards().match(/20 \/ 20 可達/g).length,3)
  buttons[0].onclick()
  buttons[2].onclick()
  assert.equal(cards().match(/20 \/ 20 可達/g).length,3)
})
