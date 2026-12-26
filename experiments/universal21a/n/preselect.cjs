'use strict'
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict')
const file=path.join(__dirname,'draw.json')
assert(!fs.existsSync(file),'draw is locked')
const seen=new Set()
for(const v of ['','b','c','d','e','f','g','h','i','j','k','l','m']){
 const dir=path.resolve(__dirname,'..',v,'results')
 if(fs.existsSync(dir))for(const f of fs.readdirSync(dir))for(const n of f.match(/\d+/g)||[])seen.add(Number(n))
}
const seeds=new Set()
while(seeds.size<10){
 const seed=crypto.randomInt(100000000,999999999)
 if(!seen.has(seed))seeds.add(seed)
}
fs.writeFileSync(file,JSON.stringify({drawn:new Date(),seeds:[...seeds],rotation:'index % 3',ticks:20000,primary:'G(N) >= 1.2 * G(V10) on every seed',dual:'primary per seed and G(N) > G(Counter+)',G:'upgrades + liquid + (creepValue + spawningValue + builtValue)/2',policy:'Lock all program and terrain hashes before scoring. Smoke tests only on old maps. No redraw. Preserve the first complete run on each seed.'},null,2)+'\n',{flag:'wx'})
