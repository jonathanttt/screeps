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
