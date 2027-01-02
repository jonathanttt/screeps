'use strict'
const fs=require('node:fs'),path=require('node:path')
const data=require('./conversion-results.json')
const target=path.resolve(process.argv[2],'v22/conversion')
fs.mkdirSync(target,{recursive:true})
const html=fs.readFileSync(path.join(__dirname,'convert.html'),'utf8')
fs.writeFileSync(path.join(target,'index.html'),html.replace('/*RESULTS*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
