'use strict'
const fs=require('node:fs'),path=require('node:path')
const data=require('./conversion-results.json'),account=require('./convert-account.json')
const gate=require('./gate-results.json')
const longPath=path.join(__dirname,'gate-long.json')
gate.long=fs.existsSync(longPath)?JSON.parse(fs.readFileSync(longPath,'utf8')):[]
const target=path.resolve(process.argv[2],'v22/conversion')
fs.mkdirSync(target,{recursive:true})
const html=fs.readFileSync(path.join(__dirname,'convert.html'),'utf8')
fs.writeFileSync(path.join(target,'index.html'),html.replace('/*GATE*/null',()=>JSON.stringify(gate).replaceAll('<','\\u003c')).replace('/*ACCOUNT*/null',()=>JSON.stringify(account).replaceAll('<','\\u003c')).replace('/*RESULTS*/null',()=>JSON.stringify(data).replaceAll('<','\\u003c')))
