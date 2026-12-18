'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),zlib=require('node:zlib')
const read=s=>fs.readFileSync(path.resolve(__dirname,s),'utf8').replaceAll('\r','')
function graphics(){
 const v9=read('../../../../docs/v9/v9.js')
 const map=v9.slice(v9.indexOf('function fit('),v9.indexOf('const lens='))
   .replace('const paint=[new Path2D(),new Path2D()]','const paint=color.map(()=>new Path2D())')
   .replace("flag(ctrl,owner>=0?'控制器'",`for(const [x,y,kind,i,n] of room.structures){
    if(kind==='city'){
      circle(g,c(x),c(y),r*1.5,'#0a1421',color[i],Math.max(1.2,s*.25))
      circle(g,c(x),c(y),r*.8,color[i]);circle(g,c(x),c(y),r*.37,'#172e3b')
      flag([x,y],'分城 Spawn',color[i])
    }
    if(kind==='spawnSite'){
      polygon(g,c(x),c(y),4,r*1.7,'#223042',color[i])
      flag([x,y],'建造 '+n+'%',color[i])
    }
  }
  flag(ctrl,room.city>=0?'RCL '+room.rcl`)
   .replace('if(scout){',`if(name.startsWith('guard-')){
      polygon(g,a,d,3,Math.max(4,r*1.2),'#ffca59','#481617')
      circle(g,a,d,r*.35,t)
    }else if(name.startsWith('envoy-'))polygon(g,a,d,4,Math.max(4,r*1.2),t,'white')
    else if(name.startsWith('settler-'))circle(g,a,d,r*.84,null,t,1.4)
    if(scout){`)
 assert(map.includes('function drawBoard(')&&map.includes('const paint=color.map')&&map.includes('分城 Spawn'))
 return map
}
const active=new Map()
function publish(dir,r,out){
 out=out||process.env.EMPIRE_REPLAY||path.join(dir,'replay.html')
 const source=path.join(dir,'frames.ndjson'),size=fs.statSync(source).size
 const m=active.get(source)||{chunks:[],off:0,t:0,n:0}
 if(size>m.off){
   const fd=fs.openSync(source,'r'),buf=Buffer.alloc(size-m.off)
   try{assert.equal(fs.readSync(fd,buf,0,buf.length,m.off),buf.length)}finally{fs.closeSync(fd)}
   const rows=buf.toString('utf8').split('\n').slice(0,r.frameCount-m.n)
   assert.equal(rows.length+m.n,r.frameCount)
   let last=m.t
   for(const row of rows){
     const f=JSON.parse(row)
     assert(f.tick>last&&f.tick-last<=50&&f.rooms.length===9&&f.scores.length===3)
     for(const [i,s] of f.scores.entries()){
       assert.equal(s.remoteHarvest,s.byRoom.reduce((a,b)=>a+b,0))
       assert.equal(s.cities,f.rooms.filter(x=>x.city===i).length)
       assert.equal(s.alive,f.rooms.reduce((a,x)=>a+x.dots.filter(d=>d[4]===i).length,0))
     }
     last=f.tick
   }
   assert.equal(last,r.end)
   const txt=rows.join('\n')+'\n'
   m.chunks.push(zlib.gzipSync(txt,{level:3}).toString('base64'))
   m.n+=rows.length;m.off+=Buffer.byteLength(txt);m.t=last
   active.set(source,m)
 }
 assert.equal(r.end,m.t)
 const js=read('viewer.js').replace('/*V9*/',()=>graphics())
 new Function(js)
 const html=read('viewer.html').replace('/*THEME*/',()=>read('../viewer.css'))
   .replace('/*SCRIPT*/',()=>js).replace('__B64__',()=>[JSON.stringify(r),...m.chunks].join('\n'))
 const tmp=out+'.'+process.pid+'.tmp'
 fs.writeFileSync(tmp,html);fs.renameSync(tmp,out)
 console.log('Replay',r.end,m.n,'frames',html.length,out)
}
module.exports=publish
if(require.main===module){
 const dir=path.resolve(__dirname,'runs',process.argv[2])
 const r=JSON.parse(fs.readFileSync(path.join(dir,fs.existsSync(path.join(dir,'result.json'))?'result.json':'progress.json'),'utf8'))
 publish(dir,r,process.argv[3])
}
