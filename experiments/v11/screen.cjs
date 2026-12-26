'use strict'
// Read the competition branch's design via stdin. Never execute another
// checkout's code here or pass a design row to a two-player runner.
const assert=require('node:assert/strict')
function screen(d,minutes=40){
 assert.equal(d.status,'design-only')
 assert(Number.isFinite(minutes)&&minutes>0)
 const byId=new Map(d.games.map(g=>[g.id,g]))
 assert.equal(byId.size,56)
 assert.equal(d.games.length,56)
 const ids=new Set(),eligible=[]
 for(const c of d.contrasts){
   const a=byId.get(c.contested),b=byId.get(c.test)
   assert(a&&b&&a.seed===b.seed&&b.seed===d.games[0].seed)
   assert.equal(a.vacant,b.vacant)
   assert.equal(b.seats[c.seat],c.policy)
   assert.equal(a.seats[c.seat],'rush')
   assert.deepEqual([0,2,6,8].filter(i=>a.seats[i]!==b.seats[i]),[c.seat])
   if(c.policy!=='avoid')continue
   ids.add(c.contested);ids.add(c.test)
   if(b.seed===11989&&b.vacant===6&&c.seat===2){
     assert.deepEqual(a.seats,{0:'rush',2:'rush',6:null,8:'rush'})
     eligible.push(c.contested,c.test)
   }
 }
 assert.equal(ids.size,16)
 assert.equal(eligible.length,d.games[0].seed===11989?2:0)
 const cost=n=>({games:n,serialMinutes:n*minutes,idealThreeLanesMinutes:Math.ceil(n/3)*minutes})
 return {status:'design-only',supportedPair:eligible,first:cost(eligible.length),
   deferredAvoid:[...ids].filter(id=>!eligible.includes(id)),allAvoid:cost(ids.size),full:cost(d.games.length)}
}
if(require.main===module){
 const input=require('node:fs').readFileSync(0,'utf8').replace(/^\uFEFF/,'')
 console.log(JSON.stringify(screen(JSON.parse(input),Number(process.argv[2]||40)),null,2))
}
module.exports={screen}
