'use strict'
// Spend the long opening shield on field capability. Do not assume how long
// the shield lasts on a given server or which room is being played.
function race(room,hold,j,status){
  return room.controller.level>=3&&room.controller.safeMode>5000&&
    room.energyCapacityAvailable<700&&!hold&&!j?.floor&&!j?.due&&!j?.hold&&!j?.coverBid&&
    !status?.wartime?.pause&&!status?.wartime?.blockRemote&&
    !['rebuild','recover','emergency'].includes(status?.decision?.mode)
}
function active(room,hold){
  return race(room,hold,Memory.v21i?.j,Memory.v13eStatus)
}
function defer(room,hold){
  // A brief staffing reservation should not start a tower in between two
  // extensions. Real alarms still take precedence over the spending plan.
  return race(room,hold,null,Memory.v13eStatus)&&!Memory.v13eStatus?.defense?.threats
}
module.exports={race,active,defer}
