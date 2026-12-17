// Standalone replays include the same renderer and theme as the live V3 page.
const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict')
const read=name=>fs.readFileSync(path.join(__dirname,name),'utf8')
function render(page,raw){
  const mining=page==='mining'
  const template=read(mining?'mining-template.html':'template.html')
  const header=read('../docs/v3.html').match(/<header>[\s\S]*?<\/header>/)[0]
  return template
    .replace('/*THEME*/',()=>read('../docs/v3.css')+'\n'+read('replay.css'))
    .replace('<!--HEADER-->',()=>header)
    .replace('<!--PLAYBACK-->',()=>read('replay-template.html').replace('SEEK_ID',mining?'pos':'slider'))
    .replace('/*VIEW*/',()=>read('../docs/room-view.js')+'\n'+read('replay.js'))
    .replace(mining?'/*DATA*/':'/*RESULTS*/',()=>raw)
}
module.exports=(page,data)=>render(page,JSON.stringify(data).replaceAll('<','\\u003c'))

// Refresh only the presentation of published snapshots. Never substitute the
// latest local experiment, which may have different settings or a shorter run.
if(require.main===module){
  const extract=html=>html.match(/^const runs=(.+), \$=id=>document\.getElementById\(id\)/m)[1]
  for(const page of ['report','mining']){
    const file='../docs/'+page+'.html'
    const raw=extract(read(file))
    JSON.parse(raw)
    const html=render(page,raw)
    assert.equal(extract(html),raw)
    fs.writeFileSync(path.join(__dirname,file),html)
  }
}
