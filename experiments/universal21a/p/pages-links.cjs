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
 const higher=rows.filter(r=>r.scoreDelta>0).length
 const sum=k=>rows.reduce((n,r)=>n+r[k],0)
 const title=sample+'V21.P　'+count('passed')+' / '+total+' 場同時領先 V10 至少 20% 並擊敗 Counter+'
 const summary='沿用 V21.O 的 '+total+' 張圖與座次，各跑 20,000 tick。'+higher+' 場我方總值提高，'+count('vsV10')+' 場領先 V10 至少 20%，'+count('beatsThird')+' 場擊敗 Counter+，'+count('passed')+' 場雙達標。'
 const tableRow=(dir,name,result,note,evidence)=>'<tr data-dir="'+dir+'" data-mode="lab"><td><span class="domain">'+dir+'</span><strong>'+sample+name+'</strong><span class="tag">已實測</span></td><td data-label="研究結果">'+result+'</td><td data-label="下一步與限制">'+note+'</td><td aria-label="證據" class="links">'+evidence+'</td></tr>'
 const entries=[
  tableRow('競爭','V21.P 同圖對照',summary,'兩版都各跑一局，對手策略不變，但可能因我方改動而改變行動。對 V10 最低的領先幅度 '+fmt(worst.marginPct)+'% 出現在 '+worst.seed+'。','<a href="../v21p/#compare">同圖比較</a> <a href="../v21p/#results">逐圖成績</a> <a href="../v21p/#'+worst.seed+'/20000/-1">最低表現</a>'),
  tableRow('經濟','V21.P 組合投資','共啟動 '+fmt(sum('pkgStarted'))+' 組，組內孵化 '+fmt(sum('pkgRv'))+' 名預約兵、'+fmt(sum('pkgRm'))+' 名大礦工及 '+fmt(sum('pkgRc'))+' 輛車。'+count('reserveActions')+' 局發生預約。平均外礦回款扣除外勤孵化後為 '+avg('surplus')+'。','外礦差額未扣軍費及築路。組合投資的下單、完工和整體收支分開列出。','<a href="../v21p/#portfolio">投資與執行</a> <a href="../v21p/#accounts">支出與軍費</a> <a href="../v21p/results.csv">CSV</a>')
 ]
 const date=new Date(p.locked||p.drawn||Date.now()).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'})
 const researchNav='<a href="../v21p/">V21.P 組合投資</a>'
 const homeNav='<a href="/screeps/v21p/">V21.P 組合投資</a>'
 const actions='<a class="lab-action" href="v21p/">組合投資回放 →</a><a href="v21p/#compare">同圖比較</a>'
 const block=(name,v)=>'<!-- '+name+' -->'+v+'<!-- /'+name+' -->'
 const slot=(name,anchor,html)=>[new RegExp('(?:<!-- '+name+' -->[\\s\\S]*?<!-- /'+name+' -->)?(?='+anchor+')'),()=>block(name,html)]
 patch(home,[
   slot('p-nav','<!-- o-nav -->',homeNav),
   [/(<small>本輪結算<\/small><h2>)[^<]*(<\/h2>)/,'$1'+title+'$2'],
   slot('p-links','<!-- o-links -->',actions)
 ])
 patch(research,[
   [/<small>\d{4}-\d\d-\d\d　·　公開研究<\/small>/,'<small>'+date+'　·　公開研究</small>'],
   slot('p-nav','<!-- o-nav -->',researchNav),
   slot('p-summary','<!-- o-summary -->','<p><b>'+sample+'V21.P　組合投資</b>　'+summary+' <a href="../v21p/">九房回放</a>　<a href="../v21p/#compare">同圖比較</a></p>'),
   slot('p-results','<!-- o-results -->',entries.join('\n'))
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
