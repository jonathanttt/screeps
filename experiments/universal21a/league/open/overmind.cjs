'use strict'
// The release is data for the isolated game driver. Never require the
// downloaded bundle in Node and never commit or publish the bundle itself.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto')
const directory=path.join(__dirname,'scratch','overmind-0.5.2.1')
const filename=path.join(directory,'main.js')
const source={name:'Overmind',revision:'v0.5.2.1',asset:11004461,bytes:1067777,
  url:'https://github.com/bencbartlett/Overmind/releases/download/v0.5.2.1/main.js',
  sha256:'e78ad3c8e58a955163fc81adf6be1d584c881081a6b0a78156d519f202b5a4b8'}
const initialMemory={rooms:{},flags:{}}
function decode(bytes){
  assert.equal(bytes.length,source.bytes)
  assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),source.sha256)
  const text=bytes.toString('utf8')
  assert.deepEqual(Buffer.from(text,'utf8'),bytes)
  return {modules:{main:text},source}
}
function load(){return decode(fs.readFileSync(filename))}
// Initial spawn is four tiles east of the anchor. The author's 13x13
// bunker permits clipping four-tile triangles at its corners.
function fits(terrain,x,y){
  if(x<11||x>46||y<7||y>42||terrain[50*y+x]!=='0')return false
  for(let dy=-6;dy<=6;dy++)for(let dx=-6;dx<=6;dx++)
    if(Math.abs(dx)+Math.abs(dy)<=8&&terrain[50*(y+dy)+x-4+dx]==='1')return false
  return true
}
function place(w,j){
  const terrain=w.terrain[j],options=[]
  for(let y=7;y<=42;y++)for(let x=11;x<=46;x++){
    if(!fits(terrain,x,y))continue
    const d=([u,v])=>Math.max(Math.abs(x-u),Math.abs(y-v))
    const costs=w.coords[j].map(d)
    options.push({spawn:[x,y],score:costs.reduce((a,b)=>a+b,0)+Math.max(...costs)+d(w.controllers[j])})
  }
  assert(options.length,'no suitable bunker site')
  return {positions:options.length,spawn:options.sort((a,b)=>a.score-b.score)[0].spawn}
}
module.exports={directory,filename,source,initialMemory,load,decode,fits,place}
