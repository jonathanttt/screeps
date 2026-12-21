'use strict'
// Compact, anonymous snapshots for the side-by-side Pages viewer.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict')
const rooms = ['E53N17','E53N18','E53N16','E52N17','E54N17']
const symbols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
function kind(c) {
  if(c.user==='2') return c.body.some(p=>p.type==='heal') ? 7 : 6
  const role=c.name.split('-')[1]
  return role==='rm'||role[0]==='m'?0:role==='rc'||role[0]==='c'?1:
    role[0]==='u'?2:role==='b'||role==='d'?3:role==='rv'?4:5
}
module.exports = label => {
  const frames = []
  return {
    capture(t,s,all,m) {
      if(t>450 && t%5) return
      let units=''
      const buildings=[]
      for(const o of all) {
        const i=rooms.indexOf(o.room)
        if(i<0) continue
        if(o.type==='creep'&&!o.spawning&&o.hits>0)
          units+=symbols[i*8+kind(o)]+symbols[o.x]+symbols[o.y]
        if(!i && (o.type==='tower'||o.structureType==='tower'))
          buildings.push([o.x,o.y,o.type==='tower'?1:0,o.type==='tower'?o.store.energy||0:o.progress||0])
      }
      frames.push([t,m.finalPool,m.losses,m.progress,units,buildings,s.wartime?.phase||'normal',m.safe!=null?1:0,m.harvest])
    },
    finish(r) {
      const original=require('./results/'+label+'.json')
      assert.equal(r.build,original.build)
      const different=Object.keys(r.summary).filter(k=>JSON.stringify(r.summary[k])!==JSON.stringify(original.summary[k]))
      const folder=path.join(__dirname,'traces')
      fs.mkdirSync(folder,{recursive:true})
      fs.writeFileSync(path.join(folder,label+'.json'),JSON.stringify({rooms,frames,result:r,different}))
      console.log(label,frames.length,'differences',different,'deaths',r.summary.losses,'secure',r.summary.secure)
    },
  }
}
