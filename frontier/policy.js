'use strict'
;(()=>{
const policy=(()=>{const module={};
'use strict'

// Candidate only. The caller supplies a conservative forward cash estimate and
// passes the previous decision on the same cadence. No world access or intents.
const nonnegativeInt=n=>Number.isSafeInteger(n)&&n>=0
const rate=n=>Number.isFinite(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER
const validModes=['economy','expansion','defense']

function decide(input,previous=null){
  const errors=[]
  const {safe,stock,replacements,defenseFloor,homeNet,horizon,project}=input||{}
  const check=(ok,field)=>{if(!ok)errors.push(field)}
  check(typeof safe==='boolean','safe')
  check(nonnegativeInt(stock),'stock')
  check(nonnegativeInt(replacements),'replacements')
  check(nonnegativeInt(defenseFloor),'defenseFloor')
  check(rate(homeNet),'homeNet')
  check(nonnegativeInt(horizon)&&horizon>0,'horizon')
  if(previous!=null)check(validModes.includes(previous.mode),'previous.mode')
  const result={
    projectId:null,homeGap:null,worstGap:null,expectedNet:null,paybackTicks:null,errors
  }
  function answer(mode,reason,action=project===null?'idle':'freeze'){
    return {...result,mode,action,reason}
  }
  if(errors.length)return answer('defense','invalid_home')

  // Ring-fence both non-recurring commitments immediately. The conservative
  // home flow excludes those two amounts. Never pledge future income up front.
  const free=stock-replacements-defenseFloor
  const homeFlow=homeNet*horizon
  const trough=free+Math.min(0,homeFlow)
  if(!rate(homeFlow)||!rate(trough)){
    errors.push('home.range')
    return answer('defense','invalid_home')
  }
  result.homeGap=Math.ceil(Math.max(0,-trough))
  if(project===null)result.worstGap=result.homeGap
  else {
    const {id,remainingTicks,remainingCost,successChance,netPerTick}=project||{}
    check(typeof id==='string'&&id.trim().length>0,'project.id')
    check(nonnegativeInt(remainingTicks),'project.remainingTicks')
    check(nonnegativeInt(remainingCost),'project.remainingCost')
    check(Number.isFinite(successChance)&&successChance>=0&&successChance<=1,'project.successChance')
    check(rate(netPerTick),'project.netPerTick')
    if(!errors.length){
      result.projectId=id
      const producing=Math.max(0,horizon-remainingTicks)
      const gross=producing*netPerTick
      // Stress all remaining commitments now. Zero future receipts under a
      // failed launch, or greater losses if a running operation is unprofitable.
      const floor=free-remainingCost+Math.min(0,homeFlow+Math.min(0,gross))
      const value=gross*successChance-remainingCost
      const gain=successChance*netPerTick
      const ticks=remainingCost===0?0:gain>0?remainingTicks+Math.ceil(remainingCost/gain):null
      if(!rate(gross)||!rate(floor)||!rate(value)||ticks!==null&&!nonnegativeInt(ticks)){
        errors.push('project.range')
      }else{
        result.worstGap=Math.ceil(Math.max(0,-floor))
        result.expectedNet=value
        result.paybackTicks=ticks
      }
    }
  }

  if(!safe)return answer('defense','unsafe')
  if(result.homeGap>0)return answer('defense','protect_home')
  if(previous?.mode==='defense'&&previous.reason!=='confirm_clear')
    return answer('defense','confirm_clear')
  if(errors.length)return answer('economy','invalid_project')
  if(project===null)return answer('economy','no_project')
  if(result.worstGap>0)return answer('economy','unfunded')
  if(project.remainingTicks>=horizon)return answer('economy','no_output_window')
  if(project.netPerTick<=0||project.successChance<=0)return answer('economy','no_return')
  if(result.expectedNet<=0)return answer('economy','no_profit')

  // Only an uninterrupted investment in the same project can use the lower
  // continuation threshold. Historic spend does not enter either threshold.
  if(previous?.mode==='expansion'&&previous.projectId===project.id)
    return answer('expansion','still_profitable','continue')
  if(result.expectedNet<project.remainingCost*.1)return answer('economy','entry_margin')
  return answer('expansion','profitable','invest')
}

module.exports={decide}

return module.exports})()
const director=(()=>{const module={};
'use strict'
// Off-line candidate. The caller owns observations and previous state.
const {decide}=policy
function direct(x,prev=null){
 const {tick,rcl,threat,essentialOnline,project,tech}=x
 if(!Number.isSafeInteger(tick)||tick<0||(prev&&tick<=prev.tick)||
    !Number.isInteger(rcl)||rcl<1||rcl>8)throw Error('Invalid timeline')
 const peak=Math.max(prev?.peak||0,rcl)
 const recovering=peak>rcl
 const alert=threat==='attack'||threat==='protected'||threat==='imminent'
 const lastAlarm=alert?tick:prev?.lastAlarm??null
 const caution=lastAlarm!==null&&tick-lastAlarm<300
 const safe=threat==='clear'&&!caution
 // A threatened route is excluded from home income by the caller.
 const investment=decide({...x,safe:true,project:rcl>=3?project??null:null},prev?.investment)
 const history={tick,peak,lastAlarm}
 function answer(mode,reason,priority,expand=false){
  return {...history,mode,reason,priority,
   investment:expand?investment:{...investment,mode:'economy',action:'freeze'},
   remote:expand?investment.action:threat==='attack'||threat==='protected'?'recall':'hold'}
 }
 if(threat==='attack')return answer('emergency','attack',['evacuate','defend','restart'])
 if(!essentialOnline)return answer('rebuild','broken',['miner','hauler','restart'])
 if(investment.reason==='invalid_home'||!['clear','watch','imminent','protected'].includes(threat))
   return answer('reserve','unknown',['observe','restart'])
 if(threat==='protected')return answer('reserve','protected',['defend','restart','upgrade'])
 if(investment.homeGap>0)return answer('reserve','cash',['restart','income','reserve'])
 if(recovering)return answer('recover','downgrade',['repair','income','regain'])
 if(caution&&!alert)return answer('reserve','cooldown',['observe','reserve'])
 // A tech race is only a candidate if its benefit arrives before the threat.
 // energy includes remaining upgrade, construction, and first fill costs.
 const race=tech&&rcl<8&&tech.target===rcl+1&&tech.readyTicks>0&&
    Number.isSafeInteger(tech.readyTicks)&&Number.isSafeInteger(tech.eta)&&
    tech.readyTicks<tech.eta&&tech.eta<=x.horizon&&tech.defensive&&
    Number.isSafeInteger(tech.energy)&&tech.energy>0&&
    x.stock-x.replacements-x.defenseFloor+Math.min(0,x.homeNet*x.horizon)>=tech.energy
 if(threat==='imminent'&&race)return answer('sprint','window',['defend','tech','activate'])
 if(!safe)return answer('reserve',threat==='imminent'?'late':'watch',['defend','reserve','income'])
 if(investment.mode==='expansion')return answer('expand','profit',['restart','invest','income'],true)
 return answer('economy','normal',['income','reserve','upgrade'])
}
module.exports={direct}

return module.exports})()
const agendaAPI=(()=>{const module={};
'use strict'
// Durable work orders are independent of construction-site / creep IDs.
const tasks=[
 ['miner',1,'採礦與礦工接班'],
 ['hauler',1,'送回基地、保留補給車'],
 ['upgrade',1,'維持控制器與升級'],
 ['observe',1,'偵察鄰房、刷新風險'],
 ['layout',2,'預留道路、塔位與倉庫空間'],
 ['extension',2,'擴充孵化容量'],
 ['tower',3,'建塔或恢復既有塔、補能'],
 ['invest',3,'開通已評估的外礦'],
 ['reserve',4,'建立倉庫與復產儲備'],
 ['link',5,'比較 Link 與車隊成本'],
 ['terminal',6,'評估跨房調撥'],
 ['spawn',7,'分配多座 Spawn 的換班排程'],
 ['observer',8,'遠距觀測與多城調度']
]
const rules={
 economy:['miner','hauler','upgrade','observe','layout','extension','tower','reserve','link','terminal','spawn','observer'],
 reserve:['miner','hauler','tower','reserve','upgrade','observe'],
 emergency:['tower','miner','hauler','upgrade'],
 recover:['miner','hauler','tower','upgrade','reserve','extension'],
 rebuild:['miner','hauler','tower','upgrade'],
 sprint:['tower','miner','hauler','upgrade'],
 expand:['miner','hauler','tower','invest','reserve','upgrade','observe','extension','link','terminal','spawn','observer']
}
function agenda(x,choice,prior={}){
 const queue=rules[choice.mode],result={}
 for(const [id,min,title] of tasks){
  const old=prior[id]
  if(min>x.rcl&&!old)continue
  const seen=x.orders?.[id]
  const done=seen?.done??old?.done??false
  const priority=queue.indexOf(id)
  const status=min>x.rcl?'locked':done?'done':priority<0?'paused':'ready'
  const job={id,min,title,created:old?.created??x.tick,status,done,
   budget:seen?.budget??old?.budget??null,eta:seen?.eta??old?.eta??null,
   priority:status==='ready'?priority:100,changed:old?.status===status?old.changed:x.tick}
  // A re-unlocked building may have been destroyed during a downgrade.
  if(old?.status==='locked'&&status!=='locked'&&!seen)job.status='inspect'
  if(old?.status==='inspect'&&status!=='locked'&&!seen)job.status='inspect'
  job.changed=job.status===old?.status?old.changed:x.tick
  if(job.status!=='ready')job.priority=100
  result[id]=job
 }
 return result
}
module.exports={agenda,tasks}

return module.exports})()
const get=id=>document.getElementById(id)
const scenarios={
 new:[3,3,'clear',500,0,0],lost:[3,4,'clear',500,0,0],watch:[4,4,'watch',500,1,0],
 tech:[4,4,'imminent',500,1,0],raid:[4,4,'attack',200,1,0],broken:[3,4,'clear',500,0,1],
 mine:[4,4,'clear',500,1,0]
}
const titles={economy:'日常經營',expand:'投資外礦',sprint:'衝刺科技',rebuild:'重建產線',recover:'恢復原等級',emergency:'緊急應變',reserve:'保全儲備'}
const reasons={
 attack:'撤離平民，既有防線優先，保住復產條件。',
 broken:'先恢復最低採收與搬運，再追求升級。',
 watch:'先保留換班、防守和儲備，暫緩新外礦。',
 protected:'保護期內繼續安全生產，補齊防線。',
 normal:'穩定採收與交貨，保留換班能源，餘力用於升級。',
 downgrade:'曾有更高等級。先確認舊設施和收入，再恢復等級。',
 window:'假設新塔能在威脅抵達前啟用，並留下必要資金，可測試衝級。',
 late:'時間、預算或下一級塔位不足，先守住現有防線。',
 profit:'預期收益為正，最差情況仍能付出預留成本，可試營運。',
 cash:'必要支出有缺口，先補足復產能源。'
}
function run(){
 const rcl=+get('level').value,peak=Math.max(rcl,+get('peak').value)
 const threat=get('risk').value,eta=Number(get('eta').value),money=get('funds').checked
 const x={tick:1000,rcl,threat,essentialOnline:!get('lost').checked,
  stock:money?20000:0,homeNet:0,replacements:0,defenseFloor:0,horizon:5000,
  project:{id:'north',remainingTicks:1000,remainingCost:7000,successChance:.8,netPerTick:5},
  tech:{target:rcl+1,readyTicks:460,eta,energy:10000,defensive:[2,4,6,7].includes(rcl)}}
 const previous={tick:900,peak}
 const d=director.direct(x,previous)
 const prior=peak>rcl?agendaAPI.agenda({...x,tick:900,rcl:peak},{mode:'economy'}):{}
 const orders=Object.values(agendaAPI.agenda(x,d,prior)).sort((a,b)=>a.priority-b.priority)
 get('decision').textContent=titles[d.mode]+' · '+reasons[d.reason]
 get('tasks').textContent=orders.filter(j=>j.status==='ready').map(j=>j.title).join(' → ')
 get('suspended').textContent=orders.filter(j=>j.status!=='ready').map(j=>(j.status==='locked'?'降級鎖定':'暫緩')+' '+j.title).join('　')
}
function set(name){
 const [r,p,q,t,m,l]=scenarios[name]
 get('level').value=r;get('peak').value=p;get('risk').value=q;get('eta').value=t
 get('funds').checked=!!m;get('lost').checked=!!l
 run()
}
for(const id of ['level','peak'])get(id).innerHTML=Array.from({length:8},(_,i)=>'<option>'+(i+1)+'</option>').join('')
get('strategy').addEventListener('input',run)
get('strategy').addEventListener('click',e=>{if(e.target.dataset.case)set(e.target.dataset.case)})
set('lost')

})()
