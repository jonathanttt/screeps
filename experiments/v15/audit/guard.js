'use strict'

// Research only. A cap on supplemental CARRY requests, not a room-wide
// strategy switch. Do not use final scores, map seeds or a future outage.
function advise({open, base, regular, expanded, samples, queue, upgraders, pending}) {
  if (!open) return {goal:0, reason:'closed'}
  if (!upgraders) {
    return {goal:Math.min(base,regular), reason:pending?'replacing':'staff'}
  }
  // Compare only the observed part of the current 240-observation cycle.
  const crowded=samples>=120 && queue*240>70*samples
  if (crowded && expanded>base && regular<=base) {
    return {goal:base, reason:'queue'}
  }
  return {goal:expanded, reason:'unchanged'}
}
module.exports={advise}
