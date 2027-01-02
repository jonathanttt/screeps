'use strict'
// One narrowly defined application-level message is a failed game action,
// not a JS exception. Never ignore a runtime error or a second unknown line.
const failure=/\b(error|exception|crashed|stack trace)\b/i
const refused=/^ERROR\s+(\d+)\s+\[harvest:[0-9a-f]+>mine\]: cannot build container at \[([WE]\d+[NS]\d+), (\d+), (\d+)\]! Result: (-\d+)$/
function clean(line){
 return String(line).replace(/&#x([a-f\d]{2});/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
  .replace(/<\/?(?:font|a)(?: [^<>]*)?>/g,'').trim()
}
function monitor(msg,log){
 if(msg.error)return true
 const lines=msg.messages?.log||[]
 if(!Array.isArray(lines))return failure.test(JSON.stringify(lines))
 for(const line of lines){
   const plain=clean(line)
   if(!failure.test(plain))continue
   const m=refused.exec(plain)
   if(!m)return true
   const [,tick,room,x,y,code]=m
   const key=[room,x,y,code].join('/')
   const entry=log[key]||={room,x:+x,y:+y,code:+code,first:+tick,count:0}
   entry.last=+tick;entry.count++
 }
 return false
}
module.exports={monitor,clean}
