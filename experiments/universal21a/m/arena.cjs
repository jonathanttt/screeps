'use strict'
const {spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
process.chdir(__dirname)
const {maps,ticks}=require('../l/protocol.json')
const slots=Number(process.argv[2]||6)
const port=Number(process.argv[3]||40770)
assert(Number.isInteger(port)&&port>=39000&&port+slots-1<=41000)
assert(Number.isInteger(slots)&&slots>=1&&slots<=20)
const delay=ms=>new Promise(r=>setTimeout(r,ms))
for(const dir of ['scratch','results'])fs.mkdirSync(dir,{recursive:true})
const queue=maps.slice()
async function worker(slot){
 await delay(slot*8500)
 while(queue.length){
   const {seed,rotation}=queue.shift()
   const key=['M',seed,rotation,ticks].join('-'),file='results/'+key+'.json'
   if(fs.existsSync(file)||fs.existsSync(file+'.lock'))continue
   const fd=fs.openSync('scratch/'+key+'.log','a')
   const child=spawn(process.execPath,['--no-node-snapshot','run.cjs',rotation,ticks,port+slot,seed,'M'],{windowsHide:true,stdio:['ignore',fd,fd]})
   fs.closeSync(fd)
   console.log(new Date().toISOString(),'start',key,slot)
   const exit=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve)})
   console.log(new Date().toISOString(),'exit',key,exit)
   if(exit!==0||!fs.existsSync(file))process.exitCode=1
 }
}
Promise.all(Array.from({length:slots},(_,i)=>worker(i)))
