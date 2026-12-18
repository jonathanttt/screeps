'use strict'
// Enumerate affordable bodies rather than assuming the cargo of the first
// truck. Rank by productive life and the estimated number of return trips.
function options(worker){
  const out=[]
  for(let w=worker?1:0;w<=(worker?2:0);w++)
    for(let c=1;c<=5;c++)for(let m=1;2*w+c+m<=6;m++){
      const cost=(2*w+c+m)*50
      out.push({w,c,m,cost,shape:'W'.repeat(w)+'C'.repeat(c)+'M'.repeat(m)})
    }
  return out
}
const workers=options(true),vehicles=options(false)
function best(options,fn){
  return options.map(o=>({shape:o.shape,v:fn(o)}))
    .sort((a,b)=>b.v-a.v||a.shape.localeCompare(b.shape))[0].shape
}
function kit(p){
  const quick=p.design==='quick',lean=p.design==='lean'
  const sources=p.coords.flat()
  const dist=([a,b],[x,y])=>Math.max(Math.abs(x-a),Math.abs(y-b))
  return sources.map((point,i)=>{
    const road=p.routes[i],exit=road.find(t=>t[0]===0&&t[1]===49)
    const d=exit?dist(p.controllers[0],exit.slice(1))+road.filter(t=>t[0]===1).length:
      Math.max(2,dist(point,p.controllers[0])-3)
    const cycle=o=>d*(1+Math.max(1,o.c/o.m))+4+Math.ceil(50*o.c/(i<2?10:5))
    const affordable=vehicles.filter(o=>!lean||o.cost<=(d<40?200:300))
    const truck=best(affordable,o=>{
      const throughput=o.c*50/cycle(o)
      return throughput*(300/o.cost)**(lean&&d<40?0.82:0.22)+(quick?o.m*.03:0)
    })
    // Third worker at home and second worker abroad complement two-WORK
    // miners. They can use a spare body slot for capacity or mobility.
    const complement=best(workers.filter(o=>o.w===1),o=>{
      const travel=p.steps[i]*Math.max(1,o.w/o.m)
      const days=1500-travel-o.shape.length*3
      const fullTravel=Math.max(0,d-16)*Math.max(1,(o.c+o.w)/o.m)
      return days/1500 + Math.min(o.c*50,100)*(lean ? .001 : quick ? .0001 : .005)
        -fullTravel*(quick ? .02 : .0001) -o.cost*(lean ? .005 : .00045)
    })
    return {truck,complement,distance:d}
  })
}
module.exports={kit,options}
