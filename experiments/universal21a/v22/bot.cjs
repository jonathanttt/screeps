'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
function apply(base) {
  const m = {...base, v22Director:fs.readFileSync(path.join(__dirname,'director.js'),'utf8').replaceAll('\r\n','\n')}
  function edit(key, old, next) {
    assert.equal(m[key].split(old).length, 2, key+' missing or ambiguous V22 hook '+old)
    m[key] = m[key].replace(old, () => next)
  }
  for (const prefix of ['', 'he_']) {
    const main = prefix ? 'he_main' : 'hf_main'
    const decide = "const d = status.decision = require('"+prefix+"director').run(spawn, plan, crew, defense, war, before)"
    edit(main, decide, decide+"\n    require('v22Director').run(spawn,plan,d,before)")
    const remote = prefix+'u18remote'
    edit(remote,'const offer=choose(bids,credits+', "const offer=choose(require('v22Director').approve(bids,Memory.v22),credits+")
    edit(remote,'if(ready&&!recall&&!info.until&&reach&&room&&info.back>0',
      'if(Memory.v22.invest&&ready&&!recall&&!info.until&&reach&&room&&info.back>0')
    const target = 'Math.max(14,Math.min(22,Math.ceil((policy.metrics?.home||18)+(policy.metrics?.inbound||0)-6)))'
    edit(prefix+'u16scale','const target='+target,"const target=Memory.v22.mode==='bootstrap'?"+target+':Memory.v22.work')
    // Storage requires eight extensions. K limited the room to seven until RCL6.
    edit(prefix+'infra','const capacity = level >= 6 ? 8 : level >= 3 ? 7',
      'const capacity = level >= 6 || (level >= 5 && Memory.v22.vault) ? 8 : level >= 3 ? 7')
    edit(prefix+'infra','const buildVault = stable && level >= 6',
      'const buildVault = stable && Memory.v22.vault')
  }
  // No discretionary raids in a home crisis. Preserve re-tasking of the
  // existing squad and the allowance for a threatened active convoy.
  edit('block','const cap=opening?550:Math.min(2500,1650+Math.floor(income*.08))',
    'const cap=Memory.v22?.army??550\n   if(!cap)return')
  return m
}
// Rebuild the historical baseline exactly, then apply the research variant.
function develop(base,variant='V22.Scale'){
  assert(['V22.Build','V22.Scale'].includes(variant))
  return require('./growth.cjs').apply(apply(base),variant==='V22.Scale')
}
module.exports={apply,develop}
