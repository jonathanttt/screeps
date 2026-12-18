'use strict'
// Lightweight test of the actual script embedded in the supplied gh-pages file.
// HTML validation, navigation and rendering still need separate browser checks.
const vm=require('node:vm'),assert=require('node:assert/strict')
const {sync}=require('./sync.cjs')
if(!process.argv[2])throw Error('node page-smoke.cjs path/to/v15/modes.html')
const html=sync(process.argv[2],true)
const ids=new Map()
function element(id){
  return {id,style:{},dataset:{},validity:{valid:true},
    get valueAsNumber(){return Number(this.value)},
    addEventListener(k,fn){this[k]=fn},setAttribute(k,n){this[k]=String(n)}}
}
for(const [,id] of html.matchAll(/\bid="([^"]+)"/g)){
  assert(!ids.has(id),'Duplicate element '+id)
  ids.set(id,element(id))
}
const get=id=>{assert(ids.has(id),'Missing element '+id);return ids.get(id)}
const buttons=Array.from(html.matchAll(/data-preset="([^"]+)"/g),([,preset])=>({...element(preset),dataset:{preset}}))
const dom={getElementById:get,querySelectorAll:()=>buttons}
const context=vm.createContext({document:dom})
for(const [,source] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))vm.runInContext(source,context,{timeout:2000})
const verify=(id,value)=>assert.equal(get(id).textContent,value,id)
const example=name=>buttons.find(o=>o.id===name).click()
function change(id,value){
  get(id).value=value
  get('inputs').input({target:get(id)})
}
verify('mode','擴張模式')
verify('expectedNet','+9,000')
verify('paybackTicks','2,750')
verify('minimum','20,000')
verify('worstGap','+6,000')
example('short');verify('mode','經濟模式');verify('worstGap','1,000')
example('danger');verify('mode','防禦模式')
example('late');verify('mode','經濟模式')
example('existing');verify('action','繼續投資')
change('stage','start');verify('mode','經濟模式')
change('stage','none');assert(get('returns').hidden&&get('project').hidden)
example('base');assert(!get('returns').hidden&&!get('project').hidden)
change('chance',0);verify('paybackTicks','無法回本')
change('chance',100);verify('paybackTicks','2,400')
change('stage','defense');verify('mode','防禦模式')
change('stage','clear');verify('mode','擴張模式')
change('stock',10);verify('mode','防禦模式')
get('stock').validity.valid=false
change('stock','');assert(get('outcome').hidden)
get('stock').validity.valid=true
change('stock',26000);assert(!get('outcome').hidden)
change('remainingCost',0)
change('netPerTick',0)
for(const k of ['successful','failed','expected'])assert(!/NaN|Infinity/.test(get(k).d))
console.log('Standalone policy, five presets and boundary transitions passed')
