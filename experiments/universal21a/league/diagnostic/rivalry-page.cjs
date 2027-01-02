'use strict'
const path=require('node:path'),fs=require('node:fs')
const {games,summary}=require('./rivalry-results.json')
const sortie=require('./sortie-results.json'),intel=require('./recon-results.json')
const page=path.join(path.resolve(process.argv[2]),'v22/rivalry')
const data={games,screens:summary.screens,sortie,intel}
const template=fs.readFileSync(path.join(__dirname,'rivalry.html'),'utf8')
fs.mkdirSync(page,{recursive:true})
fs.writeFileSync(path.join(page,'index.html'),template.replace('/*DATA*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
