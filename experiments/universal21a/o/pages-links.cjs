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
 const title=sample+'V21.O　'+count('passed')+' / '+total+' 場同時領先 V10 至少 20% 並擊敗 Counter+'
 const summary='沿用 V21.N 的 '+total+' 張圖與座次，各跑 20,000 tick。'+higher+' 場我方總值提高，'+count('vsV10')+' 場領先 V10 至少 20%，'+count('beatsThird')+' 場擊敗 Counter+，'+count('passed')+' 場雙達標。'
 const tableRow=(dir,name,result,note,evidence)=>'<tr data-dir="'+dir+'" data-mode="lab"><td><span class="domain">'+dir+'</span><strong>'+sample+name+'</strong><span class="tag">已實測</span></td><td data-label="研究結果">'+result+'</td><td data-label="下一步與限制">'+note+'</td><td aria-label="證據" class="links">'+evidence+'</td></tr>'
 const entries=[
  tableRow('競爭','V21.O 同圖對照',summary,'兩版都各跑一局，對手策略不變，但可能因我方改動而改變行動。對 V10 最低的領先幅度 '+fmt(worst.marginPct)+'% 出現在 '+worst.seed+'。','<a href="../v21o/#compare">同圖比較</a> <a href="../v21o/#results">逐圖成績</a> <a href="../v21o/#'+worst.seed+'/20000/-1">最低表現</a>'),
  tableRow('經濟','V21.O 停損與轉投','共停損 '+fmt(sum('stops'))+' 次，轉投 '+fmt(sum('redirects'))+' 筆。平均每場外礦回款 '+avg('back')+'，外礦孵化 '+avg('paid')+'，差額 '+avg('surplus')+'。','外礦差額未扣軍費。轉投統計停損後首筆符合條件的其他礦線訂單，無法推算單次停損省下的能源。','<a href="../v21o/#capital">停損紀錄</a> <a href="../v21o/#accounts">支出與軍費</a> <a href="../v21o/results.csv">CSV</a>')
 ]
 const date=new Date(p.locked||p.drawn||Date.now()).toLocaleDateString('sv-SE',{timeZone:'Asia/Taipei'})
 const researchNav='<a href="../v21o/">V21.O 停損與轉投</a>'
 const homeNav='<a href="/screeps/v21o/">V21.O 停損與轉投</a>'
 const actions='<a class="lab-action" href="v21o/">停損與轉投回放 →</a><a href="v21o/#compare">同圖比較</a>'
 const block=(name,v)=>'<!-- '+name+' -->'+v+'<!-- /'+name+' -->'
 const slot=(name,anchor,html)=>[new RegExp('(?:<!-- '+name+' -->[\\s\\S]*?<!-- /'+name+' -->)?(?='+anchor+')'),()=>block(name,html)]
 patch(home,[
   slot('o-nav','<!-- n-nav -->',homeNav),
   [/(<small>本輪結算<\/small><h2>)[^<]*(<\/h2>)/,'$1'+title+'$2'],
   slot('o-links','<!-- n-links -->',actions)
 ])
 patch(research,[
   [/<small>\d{4}-\d\d-\d\d　·　公開研究<\/small>/,'<small>'+date+'　·　公開研究</small>'],
   slot('o-nav','<!-- n-nav -->',researchNav),
   slot('o-summary','<!-- n-summary -->','<p><b>'+sample+'V21.O　停損與資金轉投</b>　'+summary+' <a href="../v21o/">九房回放</a>　<a href="../v21o/#compare">同圖比較</a></p>'),
   slot('o-results','<!-- n-results -->',entries.join('\n'))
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
