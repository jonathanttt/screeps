'use strict'
// Keep one frame live for the legacy observers and spool the rest to disk.
// Each snapshot is a single gzip stream usable by browsers and by Node.
const fs=require('node:fs'),zlib=require('node:zlib'),path=require('node:path')
const {pipeline}=require('node:stream/promises')
function recorder(file,scratch,result){
  const base=path.join(scratch,path.basename(file,'.json.gz'))
  const spool=base+'.frames',partial=base+'.partial.json.gz'
  const fd=fs.openSync(spool,'w')
  let n=0
  function frame(value) {
    fs.writeFileSync(fd,(n++?',':'')+JSON.stringify(value))
    result.frames[0]=value
  }
  async function save(complete=false){
    const last=result.frames[0],dest=complete?file:partial
    const info={...result,frames:undefined,complete,recorded:last.tick,
      ledger:last.ledger,flow:last.flow,cost:last.cost,account:last.account,orders:last.switchI.orders}
    async function* body(){
      yield JSON.stringify(info).slice(0,-1)+',"frames":['
      yield* fs.createReadStream(spool)
      yield ']}\n'
    }
    await pipeline(body(),zlib.createGzip({level:complete?6:2}),fs.createWriteStream(dest+'.tmp'))
    fs.renameSync(dest+'.tmp',dest)
    if(complete){
      fs.closeSync(fd)
      fs.unlinkSync(spool)
      fs.rmSync(partial,{force:true})
    }
  }
  return {frame,save}
}
module.exports={recorder}
