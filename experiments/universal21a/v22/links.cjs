'use strict'
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const site = process.argv[2]
assert(site,'Specify gh-pages root')
const {matches} = JSON.parse(fs.readFileSync(path.join(site,'v22/manifest.json')))
const finished = matches.filter(m=>m.complete).length
const status = finished===30 ? '30 場完賽' : '階段回放 · 已完賽 '+finished+' / 30'
function insert(file, tag, marker, entry){
  const p=path.join(site,file)
  const s=fs.readFileSync(p,'utf8')
  const a='<!-- v22-'+tag+' -->',end='<!-- /v22-'+tag+' -->'
  const segment=a+entry+end
  assert(s.includes(marker),marker)
  if(s.includes(a)) assert(s.indexOf(end)>s.indexOf(a))
  const out=s.includes(a) ? s.slice(0,s.indexOf(a))+segment+s.slice(s.indexOf(end)+end.length)
    : s.replace(marker,segment+marker)
  fs.writeFileSync(p,out)
}
insert('index.html','nav','<!-- p-nav -->','<a href="/screeps/v22/">V22 宏觀經營</a>')
insert('index.html','entry','<section class="lab-panel batch" aria-label="本輪實驗">',
  '<section class="lab-panel batch" aria-label="V22 長局經營"><div><small>'+status+'</small><h2>V22　十張圖，每場 70,000 tick 的長期經營對照</h2></div><div class="actions"><a class="lab-action" href="v22/">六面向回放 →</a><a href="v22/micro/">逐兵操作</a><a href="v22/league/">換位聯賽</a><a href="v22/four/">四人賽</a><a href="v22/#results">同圖比較</a></div></section>\n')
insert('research/index.html','nav','<a href="macro/">宏觀復盤</a>','<a href="../v22/">V22 長局</a>')
insert('research/index.html','summary','<p><b>三方宏觀復盤',
  '<p><b>V22　經營編排器</b>　'+status+'。沿用十張地圖，每局 70,000 tick。比較 O、P 與 V22 對上同組 V10 和 Counter+ 時的收入、產能、領土、科技、軍事與儲備。<a href="../v22/">看決策回放</a>　<a href="../v22/micro/">逐兵攻防</a>　<a href="../v22/league/">換位聯賽</a>　<a href="../v22/four/">16 房四人賽</a>　<a href="../v22/four/#294242402/2/7500/0/1">演化與同起點比較</a>　<a href="../v22/diagnostic/">戰時經濟筆記</a>　<a href="../v22/diagnostic/#growth">V22 產能與大單位</a>　<a href="../v22/four/#320867821/1/15000/0/0">Rally 換位複賽</a>　<a href="../v22/diagnostic/#expansion">供能、集結與再投資</a>　<a href="../v22/#results">同圖長局比較</a>　<a href="https://github.com/jonathanttt/screeps/tree/main/experiments/universal21a/v22">程式與方法</a></p>')
