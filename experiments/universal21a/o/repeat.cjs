'use strict'
const assert=require('node:assert/strict')
const {tick,changes,meanDelta,meanAbsolute,pairs}=require('./restart.json')
const protocol=require('./protocol.json')
const fmt=n=>n.toLocaleString('en-US',{maximumFractionDigits:1})
function compare(d){
 const row=pairs.find(x=>x.seed===d.seed),index=d.players.findIndex(p=>p.version==='V21.A')
 const state=d.frames.find(f=>f.tick===tick).scores[index]
 assert.deepEqual([state.upgrades,state.returned],[row.secondUpgrade,row.secondReturned])
}
function note(){
 assert.deepEqual(pairs.map(r=>r.seed),protocol.seeds)
 const gaps=pairs.map(r=>r.secondUpgrade-r.firstUpgrade)
 assert.equal(gaps.filter(Boolean).length,changes)
 assert.equal(gaps.reduce((a,b)=>a+b,0)/gaps.length,meanDelta)
 assert.equal(gaps.reduce((a,b)=>a+Math.abs(b),0)/gaps.length,meanAbsolute)
 const header=['地圖 ↗','中斷前升級','重跑升級','升級差','中斷前運回','重跑運回']
 const table=pairs.map((r,i)=>'<tr><td><a href="#'+r.seed+'/'+tick+'/-1">'+r.seed+'</a></td>'+
 [r.firstUpgrade,r.secondUpgrade,gaps[i],r.firstReturned,r.secondReturned].map(x=>'<td>'+fmt(x)+'</td>').join('')+'</tr>').join('')
 return '<details id="repeat"><summary>同一套 V21.O 重跑一次，T9,000 的升級投入平均相差 '+fmt(meanAbsolute)+' 點</summary>'+
 '<p>第一批在 T9,000～9,500 中斷。沿用相同地圖、出生點、座次和程式重跑，十張圖的升級投入都有變化。下表比較兩次都完成的 T9,000，重跑減首跑的平均差為 '+fmt(meanDelta)+'，平均絕對差為 '+fmt(meanAbsolute)+'。這是中途波動，不能當作終局誤差範圍。每張圖只計入第一個完整終局。</p>'+
 '<div class="scroll"><table><thead><tr>'+header.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+table+'</tbody></table></div></details>'
}
module.exports={compare,note}
