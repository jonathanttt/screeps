'use strict'
const cache=new Map()
async function read(r){
 if(cache.has(r.file))return cache.get(r.file)
 const response=await fetch(r.file)
 if(!response.ok)throw Error('無法取得 '+r.file)
 const buf=await response.arrayBuffer()
 if(r.sha){
   const hex=[...new Uint8Array(await crypto.subtle.digest('SHA-256',buf))].map(n=>n.toString(16).padStart(2,'0')).join('')
   if(hex!==r.sha)throw Error('回放檔案校驗失敗')
 }
 const scene=await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 if(scene.seed!==r.seed||scene.frames.at(-1)?.tick!==r.n)throw Error('地圖或比賽時間不符')
 if(cache.size>=2)cache.delete(cache.keys().next().value)
 cache.set(r.file,scene)
 return scene
}
