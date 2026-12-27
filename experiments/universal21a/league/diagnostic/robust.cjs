'use strict'
// node league/diagnostic/robust.cjs — read completed summaries only.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const {select,judge}=require('./fitness.cjs')
const {names}=require('./policy.cjs')
const {weights,short,rounds}=require('./draw.json')
const seats=[0,1,2,3],keys=Object.keys(weights)
const fields={score:'growth',delivered:'delivered',tail:'tail',lowDelivery:'lowDelivery'}
const by=(list,fn)=>Object.fromEntries(list.map(k=>[k,fn(k)]))
const sum=a=>a.reduce((s,x)=>s+x,0)
const mean=a=>sum(a)/a.length

// Twice the number beaten, counting ties as half. Equal group sizes mean
// that integer sums preserve exact ties through the worst-map tiebreak.
function ranks(group){
  return group.map(r=>({version:r.version,growth:r.growth,
    rank:by(keys,k=>sum(group.map(v=>Math.sign(r[k]-v[k])+1))-1)}))
}
function alternate(groups,omit){
  const active=keys.filter(k=>k!==omit)
  const w=by(active,k=>Math.round(weights[k]*100))
  for(const k of active)assert.equal(w[k]/100,weights[k])
  const scale=2*(names.length-1)*sum(Object.values(w))
  const table=names.map(version=>{
    const rows=groups.map(g=>g.find(r=>r.version===version))
    const totals=rows.map(r=>sum(active.map(k=>w[k]*r.rank[k])))
    return {version,fitness:mean(totals)/scale,worst:Math.min(...totals)/scale,
      growth:omit==='growth'?0:mean(rows.map(r=>r.growth))}
  }).sort((a,b)=>b.fitness-a.fitness||b.worst-a.worst||b.growth-a.growth||a.version.localeCompare(b.version))
  return table.slice(0,2).map(r=>r.version)
}
function correlations(group){
  // Spearman with average ranks for ties. A constant column has no correlation.
  const x=by(keys,k=>group.map(r=>r.rank[k]-(group.length-1)))
  const dot=(a,b)=>sum(x[a].map((v,i)=>v*x[b][i]))
  return Object.fromEntries(keys.flatMap((a,i)=>keys.slice(i+1).map(b=>{
    const den=Math.sqrt(dot(a,a)*dot(b,b))
    return [a+' / '+b,den?dot(a,b)/den:null]
  })))
}
function sensitivity({pts,top}){
  assert.deepEqual(select(pts,names).top,top)
  const groups=short.map(seed=>ranks(pts.filter(r=>r.seed===seed)))
  return {top,exactWeightCheck:alternate(groups),
    withoutGrowth:alternate(groups,'growth'),withoutTail:alternate(groups,'tail'),
    spearman:short.map((seed,i)=>({seed,...correlations(groups[i])}))}
}

function variation(bySeat){
  const avg=mean(bySeat),variance=mean(bySeat.map(v=>(v-avg)**2)),sd=Math.sqrt(variance)
  return {bySeat,mean:avg,variance,sd,cv:avg>0?sd/avg:null,min:Math.min(...bySeat),max:Math.max(...bySeat)}
}
function finalMaps({rows},top){
  assert.equal(rows.length,rounds.length*16)
  const versions=[...top,'B','C']
  assert.equal(new Set(versions).size,4)
  const {maps}=judge(rows,top)
  return maps.map(({seed,winner})=>{
    const data=rows.filter(r=>r.seed===seed)
    for(const rotation of seats)
      assert.deepEqual(data.filter(r=>r.rotation===rotation).map(r=>r.seat).sort(),seats)
    // Each strategy encounters the omitted home in a different match.
    const ordered=by(versions,v=>data.filter(r=>r.version===v).sort((a,b)=>a.seat-b.seat))
    const policies=by(versions,v=>by(Object.keys(fields),key=>{
      const values=ordered[v].map(r=>r[fields[key]])
      assert(values.every(Number.isFinite))
      return variation(values)
    }))
    const leaveOneOut=seats.map(seat=>{
      const omittedRotations=by(versions,v=>ordered[v][seat].rotation)
      const means=by(versions,v=>by(Object.keys(fields),k=>mean(policies[v][k].bySeat.filter((_,i)=>i!==seat))))
      const leaders=versions.filter(v=>versions.every(u=>u===v||means[v].score>means[u].score))
      return {seat,omittedRotations,means,winner:leaders[0]??null}
    })
    return {seed,winner,policies,leaveOneOut}
  })
}
function report(selected,verdict){
  const screen=selected?sensitivity(selected):null
  const top=screen?.top??verdict?.evidence.map(r=>r.name)
  return {
    notes:[
      '發展分含升級、流動能源及折半資產，未另加升級。淨收入以主房採出加外礦交回，扣孵化、建造、維修與塔耗能，未扣升級，軍費已含於孵化。',
      '末段淨收入與五窗第二低交貨率共用末 5000 tick 交貨。戰損也可能影響資產及補兵支出。survival 按遭對手攻擊後消失的單位造價計負分，可能含同時到期者。',
      '各圖五套策略的秩相關僅供描述，常數欄為 null。top 保留正式選拔，exactWeightCheck 以原權重整數化檢查浮點誤差是否影響同分排序。',
      '敏感度只重算短局，剩餘權重按比例調整。移除發展分時也移除其破同分作用。正式選拔及決賽不變。',
      'score 是發展分。bySeat 按同圖實際席位 0 至 3 排列，變異數除以四，cv 為標準差除以平均，平均非正時為 null。淨收入可為負，接近零時勿依賴 cv。',
      '逐席剔除比較各策略剩餘三席均值，winner 只看發展分，並列為 null。席位與對手配置共同改變，無法單獨歸因。正式連勝須兩圖四席平均發展分各自嚴格第一。',
    ],
    screen,final:verdict?finalMaps(verdict,top):null
  }
}
function read(name){
  const file=path.join(__dirname,name)
  return fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):null
}
if(require.main===module)console.log(JSON.stringify(report(read('selected.json'),read('verdict.json')),null,2))
module.exports={report,sensitivity,finalMaps}
