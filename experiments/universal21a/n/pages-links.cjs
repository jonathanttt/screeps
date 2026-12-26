'use strict'
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1})
function patch(file,changes){
 let text=fs.readFileSync(file,'utf8')
 for(const [pat,sub] of changes){
  assert(pat.test(text),'missing target in '+file+' '+pat)
  text=text.replace(pat,sub)
 }
 fs.writeFileSync(file,text)
}
function publish(dir,rows,p,fixture){
 const out=f=>path.join(dir,f),home=out('index.html'),research=out('research/index.html')
 const sample=fixture?'試排樣本　':''
 const count=k=>rows.filter(r=>r[k]).length,total=rows.length
 const worst=rows.slice().sort((a,b)=>a.marginPct-b.marginPct)[0]
 const avg=k=>fmt(rows.reduce((n,r)=>n+r[k],0)/total)
 const m=require('../m/report/summary.json').groups[0]
 fs.copyFileSync(path.join(__dirname,'../m/report/pairs.csv'),out('v21n/m-pairs.csv'))
 const title=sample+'V21.N　'+count('vsV10')+' / '+total+' 場領先 V10 至少 20%，'+count('passed')+' 場同時擊敗 Counter+'
 const summary='V21.N 自行偵察、分配外礦預算，對上 V10 與會主動反擊的 Counter+。'+total+' 張圖各跑 20,000 tick，'+count('vsV10')+' 場領先 V10 至少 20%，'+count('beatsThird')+' 場擊敗 Counter+，'+count('passed')+' 場雙達標。'
 const tableRow=(dir,name,result,note,evidence)=>'<tr data-dir="'+dir+'" data-mode="lab"><td><span class="domain">'+dir+'</span><strong>'+sample+name+'</strong><span class="tag">已實測</span></td><td data-label="研究結果">'+result+'</td><td data-label="下一步與限制">'+note+'</td><td aria-label="證據" class="links">'+evidence+'</td></tr>'
 const entries=[
  tableRow('競爭','V21.N 自主擴張',summary,'每圖一場，未對調起點。對 V10 最低的領先幅度 '+fmt(worst.marginPct)+'% 出現在 '+worst.seed+'。','<a href="../v21n/#results">逐圖排名</a> <a href="../v21n/#'+worst.seed+'/20000/-1">最低表現</a> <a href="../v21n/results.csv">CSV</a>'),
  tableRow('經濟','V21.N 收入再投資','平均每場外礦回款 '+avg('back')+'，外礦孵化 '+avg('paid')+'，差額 '+avg('surplus')+'。','回款減外礦孵化未計軍費。再投資記錄已收回款能支應的新訂單，主房能源共用。','<a href="../v21n/#distance">遠近礦線</a> <a href="../v21n/#spend">外礦收支</a> <a href="../v21n/#method">計分方式</a>'),
  tableRow('競爭','V21.M 同圖換位','沿用 V21.L 的 20 張圖，對調兩個軍事模組。Counter 在 40 局中有 '+m.Counter.win+' 局贏 Block，平均總值高 '+fmt(m.rel)+'%。','兩種站位皆贏 Block 且領先 V10 至少 20% 的有 '+m.Counter.passBoth+' 張。固定 V10，未另外抽圖。','<a href="../v21n/m-pairs.csv">四時點換位資料</a> <a href="../v21l/">原局</a>')
 ]
 const date=new Date(p.locked||p.drawn||Date.now()).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'})
 const researchNav='<a href="../v21n/">V21.N 自主擴張</a>'
 const homeNav='<a href="/screeps/v21n/">V21.N 自主擴張</a>'
 const actions='<a class="lab-action" href="v21n/">自主擴張回放 →</a><a href="v21n/#results">盲測結果</a>'
 const block=(name,v)=>'<!-- '+name+' -->'+v+'<!-- /'+name+' -->'
 const slot=(name,anchor,html)=>[new RegExp('(?:<!-- '+name+' -->[\\s\\S]*?<!-- /'+name+' -->)?(?='+anchor+')'),()=>block(name,html)]
 patch(home,[
   slot('n-nav','<a href="/screeps/v21l/">',homeNav),
   [/(<small>本輪結算<\/small><h2>)[^<]*(<\/h2>)/,'$1'+title+'$2'],
   slot('n-links','<a class="lab-action" href="v21l/">',actions)
 ])
 patch(research,[
   [/<small>\d{4}-\d\d-\d\d　·　公開研究<\/small>/,'<small>'+date+'　·　公開研究</small>'],
   slot('n-nav','<a href="../v21l/">',researchNav),
   slot('n-summary','<p><b>V21.L　當對手也會反制','<p><b>'+sample+'V21.N　擴張和回款</b>　'+summary+' <a href="../v21n/">九房回放</a>　<a href="../v21n/#results">各圖成績</a></p>'),
   [/<tbody>(?:<!-- n-results -->[\s\S]*?<!-- \/n-results -->)?/,'<tbody>'+block('n-results',entries.join('\n'))]
 ])
 const s=fs.readFileSync(research,'utf8')
 const changes=['all','active','lab','history'].map(filter=>{
  const n=(s.match(new RegExp('<tr data-dir="[^"]+" data-mode="'+(filter==='all'?'[^"]+':filter)+'"','g'))||[]).length
  assert(n>0)
  return [new RegExp('(<button data-filter="'+filter+'"[^>]*>[^<]*<small>)\\d+(</small>)'),(_,a,b)=>a+n+b]
 })
 patch(research,changes)
}
module.exports={publish}
