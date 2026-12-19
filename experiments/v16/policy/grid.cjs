'use strict'
// A balanced half-fraction. Each factor and each pair of factors are sampled
// evenly across the four engine trials; the interaction is not identifiable.
const configs={}
for(const [i,name] of ['a','b','c','d'].entries()){
  const capacity=i>>1,staff=i&1,demand=capacity^staff
  configs[name]={local:[3,7][capacity],work:[30,35][staff],floor:[15,20][staff],lead:[85,125][staff],refill:[2,4][demand]}
}
module.exports={configs}
