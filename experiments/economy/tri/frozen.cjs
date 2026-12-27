'use strict'
// For local immutable match fixtures only. Each runner owns a private cache.
// The driver rewrites encoded keys in modules, so never return the cached map.
const assert=require('node:assert/strict')
function user(query){
  const terms=query?.$and
  if(!Array.isArray(terms)||terms.length!==2||Object.keys(query).length!==1)return null
  const [a,b]=terms
  if(!a||!b||Object.keys(a).length!==1||Object.keys(b).length!==1||b.activeWorld!==true)return null
  return typeof a.user==='string'||typeof a.user==='number'?a.user:null
}
function install(collection,Q,interval=200,notify=()=>{}){
  const find=collection.findOne
  const byId=new Map()
  function copy(doc){return {...doc,modules:{...doc.modules}}}
  collection.findOne=function(query,...rest){
    const id=user(query)
    if(id===null||rest.length)return find.call(this,query,...rest)
    const slot=byId.get(id)
    if(slot&&++slot.calls%interval){
      notify('hit')
      return Q(copy(slot.doc))
    }
    return find.call(this,query).then(doc=>{
      if(!doc||!doc.modules||!Object.values(doc.modules).every(v=>typeof v==='string')){
        assert(!slot,'frozen program disappeared')
        return doc
      }
      assert.equal(String(doc.user),String(id))
      assert.equal(doc.activeWorld,true)
      if(slot)assert.deepEqual(doc,slot.doc,'program changed in a frozen match')
      else byId.set(id,{calls:0,doc:copy(doc)})
      notify('read')
      return copy(doc)
    })
  }
}
function enable(){
  const table=require('@screeps/common').storage.db['users.code']
  const marker=process.env.LEAGUE_CACHE_LOG
  let reads=0,hits=0
  install(table,require('q'),200,event=>{
    if(event==='read'){
      reads++
      if(marker)require('node:fs').writeFileSync(marker,JSON.stringify({reads,hits}))
    }else hits++
  })
}
module.exports={install,enable}
