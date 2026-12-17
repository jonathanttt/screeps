// The browser model records distances, not room positions. Project its routes
// onto W2N2 for display only. Nothing here affects simulated movement or costs.
;(() => {
  'use strict'
  const destinations = [[17,21],[35,18],[25,34],[25,25]]
  const approaches = [[18,21],[34,18],[25,31],[25,25]]
  const offsets = []
  for (let x=-6; x<=6; x++) for (let y=-6; y<=6; y++) offsets.push([x,y])
  offsets.sort(([a,b],[x,y]) => a*a+b*b-x*x-y*y)
  const tile = (x,y) => 50*y+x
  const extensionSites = offsets.map(([x,y]) => [25+x,21+y])
    .filter(([x,y]) => x>=21 && x<=29 && y>=15 && y<=22)
  const slots = approaches.slice(0,3).map(([x,y],i) => {
    const [tx,ty] = destinations[i]
    return offsets.map(([dx,dy]) => [x+dx,y+dy]).filter(([a,b]) => {
      const range = Math.max(Math.abs(a-tx),Math.abs(b-ty))
      return range>0 && range<=(i===2 ? 3 : 1)
    })
  })

  globalThis.drawColony = function(canvas, frame) {
    if (!frame) return
    const occupied = new Set(destinations.map(([x,y]) => tile(x,y)))
    const dots = [], piles = []
    // Anchor extensions to stable cells so that passing workers never move them.
    const structures = extensionSites.slice(0,frame.extensions).map(([x,y]) => {
      occupied.add(tile(x,y))
      return [x,y,'extension']
    })
    // Spread workers on the same step over nearby cells. Leave space for tags.
    function available(x,y) {
      if (x<12 || x>38 || y<14 || y>36 || occupied.has(tile(x,y))) return false
      if (x>=28 && x<=37 && (Math.abs(y-25)<2 || Math.abs(y-34)<2)) return false
      return !(Math.abs(x-17)<5 && y<=19 && y>=17 || Math.abs(x-35)<5 && y<=16 && y>=14)
    }
    function reserve(x,y) {
      for (const [dx,dy] of offsets) {
        const a = x+dx, b = y+dy
        if (!available(a,b)) continue
        occupied.add(tile(a,b))
        return [a,b]
      }
      return [x,y]
    }
    // Each ring denotes the aggregate on one route or at the base.
    frame.sources.forEach((s,i) => {
      if (s.pile) piles.push([...approaches[i],s.pile])
    })
    if (frame.buffer) piles.push([25,26,frame.buffer])
    const moving = [], waiting = [], working = []
    for (const u of frame.units) {
      if (u.route===3 || !u.position) waiting.push(u)
      else if (u.position<1) moving.push(u)
      else working.push(u)
    }
    // Give assigned miners priority on the eight adjacent tiles.
    working.sort((a,b) => Number(b.role==='miner')-Number(a.role==='miner'))
    for (const u of working) {
      const spot = slots[u.route].find(([x,y]) => available(x,y)) || reserve(...approaches[u.route])
      occupied.add(tile(...spot))
      dots.push([...spot,u.role,u.load])
    }
    for (const u of moving) {
      const [x,y] = approaches[u.route]
      const a = 25+Math.round((x-25)*u.position)
      const b = 25+Math.round((y-25)*u.position)
      dots.push([...reserve(a,b),u.role,u.load])
    }
    for (const u of waiting) dots.push([...reserve(25,25),u.role,u.load])
    RoomView.draw(canvas,{
      rcl:frame.level, bank:frame.bank, sources:frame.sources.map(s => s.energy),
      dots, structures, piles
    },{showRcl:true})
  }
})()
