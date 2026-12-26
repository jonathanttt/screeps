'use strict'
// Reuse the V12 official-engine harness and stock ledger. Only extend
// the snapshots with the policy actually observed in each bot's Memory.
require('../v12/run.cjs').run(__dirname,'dynamic',(s,patch)=>{
 s=patch(s,"if(result.variant==='ground'&&bin)",`const {phase='watch',site=null,history=[],checks=[]}=mem.station||{}
       Object.assign(snap,{phase,site,history,checks})
       if(phase==='ground'&&bin)`)
 s=patch(s,"if(result.variant==='container')","if(result.variant==='dynamic')")
 return s
})
