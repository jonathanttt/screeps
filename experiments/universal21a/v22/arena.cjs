'use strict'
const fs=require('node:fs'),assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {maps}=require('../p/protocol.json')
const {match,hash}=require('./match.cjs')
const slots=Number(process.argv[2]||6)
const port=Number(process.argv[3]||40710)
const variants=(process.argv[4]||'O,P,V22').split(',')
const ticks=70000
assert(Number.isInteger(slots)&&slots>=1&&slots<=20)
assert(Number.isInteger(port)&&port>=39000&&port+slots-1<=41000)
assert(variants.length===new Set(variants).size)
process.chdir(__dirname)
for(const dir of ['scratch','results'])fs.mkdirSync(dir,{recursive:true})
const queue=[]
for(const {seed,rotation} of maps)for(const v of variants){
  const key=[v,seed,rotation,ticks].join('-')
  const file='results/'+key+'.json.gz'
  if(fs.existsSync(file)||fs.existsSync(file+'.lock'))continue
  const r=match(seed,rotation,v,ticks)
  queue.push({v,seed,rotation,key,file,digest:hash(r.modules[r.candidate])})
}
const delay=ms=>new Promise(r=>setTimeout(r,ms))
async function worker(slot){
  await delay(slot*2500)
  while(queue.length){
    const {v,seed,rotation,key,file,digest}=queue.shift()
    if(fs.existsSync(file)||fs.existsSync(file+'.lock'))continue
    const fd=fs.openSync('scratch/'+key+'.log','w')
    const child=spawn(process.execPath,['--no-node-snapshot','engine.cjs',rotation,ticks,port+slot,seed,v,digest],
      {windowsHide:true,stdio:['ignore',fd,fd]})
    fs.closeSync(fd)
    console.log(new Date().toISOString(),'start',key,slot,child.pid)
    const exit=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve)})
    console.log(new Date().toISOString(),'exit',key,exit)
    if(exit!==0||!fs.existsSync(file))process.exitCode=1
  }
}
Promise.all(Array.from({length:Math.min(queue.length,slots)},(_,i)=>worker(i)))
