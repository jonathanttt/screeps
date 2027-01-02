'use strict'
const path=require('node:path'),fs=require('node:fs')
const {games,summary}=require('./rivalry-results.json')
const sortie=require('./sortie-results.json'),intel=require('./recon-results.json')
const page=path.join(path.resolve(process.argv[2]),'v22/rivalry')
const late=require('./sortie-late.json'),order=require('./one-order.json')[0]
const {rows,games:cases}=require('./return-screen.json')
const screen={rows,cases:cases.map(x=>({variant:x.variant,index:x.index,
  game:games.findIndex(g=>g.variant===x.variant&&g.index===x.index),
  stages:x.stages.map(b=>[b.credit,b.field,b.army,b.seen.all,b.real.all,b.delivered])}))}
const cash=require('./skim-results.json')
const data={games,screens:summary.screens,sortie,intel,late,order,screen,cash}
const template=fs.readFileSync(path.join(__dirname,'rivalry.html'),'utf8')
fs.mkdirSync(page,{recursive:true})
fs.writeFileSync(path.join(page,'index.html'),template.replace('/*DATA*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
