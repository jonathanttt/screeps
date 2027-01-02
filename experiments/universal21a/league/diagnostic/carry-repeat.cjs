'use strict'
// Same observation point on both runs. Never complete a broken trace by
// stitching its last frame to a different match, or use it to score wins.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {measures,income}=require('../../v22/publish.cjs')
const digests={3:'46d3f93f6b785a9d5f2f8faaf3f1b851e507658ec3de9d5f91132c5bded67b17',
 4:'dbc1c944d75f530dd18efe5e46350f0f8fd70cd0e81797d4da5d093d29ae5724'}
function compare(j,d){
 const source=path.join(__dirname,'scratch/pursuit','seat-error-'+j.index,j.id+'.frames')
 if(!fs.existsSync(source))return null
 const raw=fs.readFileSync(source),digest=require('node:crypto').createHash('sha256').update(raw).digest('hex')
 assert.equal(digest,digests[j.index])
 const frames=JSON.parse('['+raw+']')
 assert.equal(frames.length,400)
 assert.equal(d.complete,true)
 assert.equal(d.recorded,20000)
 assert.deepEqual(d.players.map(o=>o.hash),j.hashes)
 frames.forEach((f,k)=>assert.equal(f.tick,d.frames[k].tick))
 const k=399,seat=j.seat
 assert.equal(frames[k].tick,19950)
 function at(series){
   const f=series[k],q=d.players.map((p,i)=>measures(series,k,i))
   const {score,upgrades,delivered}=q[seat]
   const other=q.map((v,i)=>i===seat?-Infinity:v.score)
   const top=Math.max(...other)
   return {score,upgrades,delivered,net:income(f,seat),rival:d.players[other.indexOf(top)].version,top,gap:score-top}
 }
 const select=(f,i)=>[f.scores[i].harvest,f.scores[i].upgrades,f.flow[i].delivered,f.cost[i].spawn,f.cost[i].build]
 const first=d.players.map((p,i)=>({player:p.version,tick:frames.find((f,n)=>
   select(f,i).some((v,m)=>v!==select(d.frames[n],i)[m]))?.tick??null}))
 return {index:j.index,through:frames[k].tick,digest,first,partial:at(frames),replay:at(d.frames)}
}
module.exports={compare}
