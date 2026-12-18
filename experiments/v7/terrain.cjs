'use strict'
// Add terrain after bench.cjs lays out its exits, sources and controllers.
// Each 50x50 room has 675 walls (including the boundary) and 225 swamps.
const index = (x,y) => y*50+x
function field(seed) {
  // Smoothly interpolate a reproducible lattice, then layer smaller features.
  function sample(x,y) {
    let n = seed ^ Math.imul(x,0x1f123bb5) ^ Math.imul(y,0x54c315d1)
    n = Math.imul(n ^ n>>>16,0x7feb352d)
    n = Math.imul(n ^ n>>>15,0x846ca68b)
    return ((n ^ n>>>16) >>> 0)/4294967296
  }
  const mix = (a,b,t) => a+(b-a)*t*t*(3-2*t)
  function layer(x,y) {
    const i=Math.floor(x), j=Math.floor(y)
    return mix(mix(sample(i,j),sample(i+1,j),x-i),
               mix(sample(i,j+1),sample(i+1,j+1),x-i),y-j)
  }
  return (x,y) => layer(x/5.6,y/4.8)+0.52*layer(x/2.7+19,y/2.4)+0.19*sample(x+90,y+90)
}
module.exports = function terrain(j,t) {
  const keep = new Set()
  function clear(x1,y1,x2=x1,y2=y1) {
    for (let y=y1;y<=y2;y++) for (let x=x1;x<=x2;x++) keep.add(index(x,y))
  }
  clear(40,40)
  if (!j) {
    // Mining, waiting, extension and replacement squares. Allow approaches
    // around the mines even after the seven extension sites become obstacles.
    clear(16,18,20,24); clear(21,16,21,18)
    clear(32,15,36,21); clear(31,13,31,16)
    clear(20,23,27,28); clear(21,29,29,37)
    clear(36,31)
    for (let i=0;i<=7;i++) {
      clear(26+i,24-i,27+i,25-i)
      clear(19+Math.floor(i/2),21+i,20+Math.floor(i/2),22+i)
    }
    // Traffic can enter the central pass or go around either end of the
    // ridge. Keep both bypasses dry right up to the five border openings.
    clear(25,25,48,26); clear(48,20,48,30)
    for (let i=0;i<=10;i++) {
      clear(32+i,25-i,33+i,25-i)
      clear(32+i,25+i,33+i,25+i)
    }
    for (let i=0;i<=5;i++) {
      clear(43+i,15+i); clear(43+i,35-i)
    }
    // Vary the width, preserving the road axis at y=25 and builder at y=26.
    const spans = [[0,0],[1,0],[1,1],[2,1],[2,1],[3,0],[2,1],[1,1],[0,0]]
    for (const sign of [-1,1]) for (let i=0;i<spans.length;i++) {
      const y=sign<0 ? 16+i : 34-i
      if (y===26) continue
      const [a,b]=spans[sign<0 ? i : (i+1)%spans.length]
      for (let dx=-a;dx<=b;dx++) t.set(43+dx,y,'wall')
    }
    t.set(43,25,'swamp').set(43,26,'swamp')
  } else {
    // Do not strand newly arrived creeps on the edge. Keep the source
    // rings, truck queues and approach to the neutral controller usable.
    clear(1,19,5,23); clear(1,23,6,27); clear(1,27,6,31)
    clear(6,24,13,26)
  }
  const height=field(j ? 5038 : 4134), water=field(8399+j*733)
  const choices=[]
  let walls=675,swamps=225
  for(let y=0;y<50;y++) for(let x=0;x<50;x++) {
    const cell=t.get(x,y)
    if (cell==='wall') walls--
    else if (cell==='swamp') swamps--
    else if (x && y && x<49 && y<49 && !keep.has(index(x,y)))
      choices.push({x,y,h:height(x,y),w:water(x,y)})
  }
  choices.sort((a,b)=>b.h-a.h || a.x-b.x || a.y-b.y)
  for (const p of choices.splice(0,walls)) t.set(p.x,p.y,'wall')
  choices.sort((a,b)=>b.w-a.w || a.x-b.x || a.y-b.y)
  for (const p of choices.slice(0,swamps)) t.set(p.x,p.y,'swamp')
  return t
}
