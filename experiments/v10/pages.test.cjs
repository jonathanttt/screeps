'use strict'
// Validate the shared page shell and all eight content-addressed race files.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const root=process.argv[2]||path.join(__dirname,'../../docs')
const read=f=>fs.readFileSync(path.join(root,f),'utf8')
const css=read('lab.css')
for(const [token,value] of Object.entries({bg:'#09111a',surface:'#101d29',west:'#58e6d0',east:'#ff856d',line:'#283a4b',text:'#edf6ff'}))
  assert(css.includes('--'+token+':'+value),'Review theme change: '+token)
for(const page of ['index.html','v9/index.html','v10/index.html']){
 const html=read(page)
 assert(html.includes('href="'+(page.includes('/')?'../':'')+'lab.css"'),page)
 assert(html.includes('class="brand"')&&html.includes('<nav '),page)
 assert(!html.includes('<style>'),page+' uses an inline theme')
}
for(const name of ['home.css','v9/v9.css','v10/replay.css'])
 assert(!/--(west|east|bg|text|line|surface)\s*:/.test(read(name)),name+' overrides the shared theme')
assert(read('index.html').includes('href="v10/"')&&read('index.html').includes('href="v10/#mine"'))
const manifest=JSON.parse(read('v10/replay.js').split('const data=')[1].split(',$=')[0])
assert.equal(Object.keys(manifest).length,8)
for(const r of Object.values(manifest)){
 const b=fs.readFileSync(path.join(root,'v10',r.path))
 assert.equal(b.length,r.size)
 assert.equal(require('node:crypto').createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex'),r.hash)
}
console.log('Screeps Lab theme, links and 8 replay blobs verified')
