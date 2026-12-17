// Common W2N2 view. The caller provides the canvas's CSS width and height.
;(() => {
  'use strict'
  const colors = Object.freeze({
    miner:'#ffbc5d', energyMiner:'#ffbc5d', carrier:'#73c1ff', upgrader:'#c29aff',
    harvester:'#78d6a4', builder:'#ef905e', near:'#ffcb5e', far:'#58ead2',
    spawn:'#77ebc1', controller:'#be9aff', pile:'#ffe598', container:'#fb8955',
    constructionSite:'#a4abba', extension:'#9adaeb'
  })
  const roles = {m:'miner', c:'carrier', u:'upgrader', h:'harvester', b:'builder'}
  const fmt = new Intl.NumberFormat('en-US')
  const num = n => n == null ? '—' : fmt.format(n)
  const defaults = {near:'近礦', far:'遠礦', spawn:'基地', controller:'控制器'}
  const mines = [[17,21],[35,18]]

  // Accept the recorded V0/V1 frames and the compact V2+ replay format directly.
  // options can be the run itself (terrain, controller, sources), plus optional
  // labels (object or false) and showRcl. Returns counts of active workers by role.
  function draw(canvas, frame, options = {}) {
    const pop = {miner:0, carrier:0, upgrader:0, harvester:0, builder:0}
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || !frame) return pop
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1)
    if (canvas.width !== Math.round(w*ratio)) canvas.width = Math.round(w*ratio)
    if (canvas.height !== Math.round(h*ratio)) canvas.height = Math.round(h*ratio)
    const c = canvas.getContext('2d')
    c.save()
    c.setTransform(ratio,0,0,ratio,0,0)
    c.clearRect(0,0,w,h)

    const {terrain, controller = [25,34]} = options
    const ridge = Number(terrain?.[25*50+30]) & 1
    const stats = options.checkpoints?.[frame.tick]
    const structures = frame.structures || []
    const spawn = structures.find(s => s[2] === 'spawn') || options.spawn || [25,25]
    const sources = frame.sources.map((v,i) => Array.isArray(v) ? v :
      [...(options.sources?.[i] || mines[i]), v])
    const labels = {...defaults, ...options.labels}
    // The older log-only fix can send a worker all the way to (41,25).
    const size = Math.min(w / (options.scenario ? 34 : 30), h/25)
    const X = x => Math.round(w*.485 + (x-25)*size)
    const Y = y => Math.round(h*.5 + (y-25)*size)
    const px = X(spawn[0]), py = Y(spawn[1]), tx = X(controller[0]), ty = Y(controller[1])
    const gradient = c.createRadialGradient(w*.5,h*.53,0,w*.5,h*.53,w*.6)
    gradient.addColorStop(0,'#17343a')
    gradient.addColorStop(1,'#0a1722')
    c.fillStyle = gradient
    c.fillRect(0,0,w,h)

    function disk(x,y,r,color,stroke=0) {
      c.beginPath()
      c.arc(x,y,r,0,Math.PI*2)
      if (stroke) {
        c.lineWidth = stroke
        c.strokeStyle = color
        c.stroke()
      } else {
        c.fillStyle = color
        c.fill()
      }
    }
    function aura(x,y,color) {
      const r = size*3.5, g = c.createRadialGradient(x,y,0,x,y,r)
      g.addColorStop(0,color+'55')
      g.addColorStop(1,color+'00')
      c.fillStyle = g
      c.fillRect(x-r,y-r,r*2,r*2)
    }
    function tag(x,y,key,color,value) {
      if (options.labels === false || !labels[key]) return
      const text = labels[key] + (key === 'controller' ? '' : ' '+num(value))
      const len = c.measureText(text).width+16
      x = Math.max(len/2+3,Math.min(w-len/2-3,x))
      y = Math.max(13,Math.min(h-13,y))
      c.beginPath()
      c.roundRect(x-len/2,y-11,len,22,5)
      c.fillStyle = '#08131eee'
      c.fill()
      c.strokeStyle = color+'5c'
      c.lineWidth = 1
      c.stroke()
      c.fillStyle = color
      c.fillText(text,x,y+1)
    }
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '600 '+(w<420 ? 11 : 13)+'px system-ui,sans-serif'
    for (let x=0; x<50; x++) for (let y=0; y<50; y++) {
      const a = X(x), b = Y(y)
      if (a<0 || a>w || b<0 || b>h) continue
      const tile = terrain && Number(terrain[y*50+x])
      if (tile && !(x===controller[0] && y===controller[1]) &&
          !sources.some(s => x===s[0] && y===s[1])) {
        c.fillStyle = tile & 1 ? '#425464' : '#285343'
        c.fillRect(a-size/2,b-size/2,size,size)
      }
      c.fillStyle = '#6289951a'
      c.fillRect(a-size/2,b-size/2,1,size)
      c.fillRect(a-size/2,b-size/2,size,1)
      if ((x*13+y*17)%47 === 0) {
        c.fillStyle = '#78a9b43d'
        c.fillRect(a,b,2,2)
      }
    }

    aura(px,py,'#72f5db')
    aura(tx,ty,'#c296ff')
    c.lineWidth = 1
    c.strokeStyle = '#bd97fa60'
    c.setLineDash([3,4])
    c.strokeRect(tx-size*3.5,ty-size*3.5,size*7,size*7)
    c.setLineDash([])
    disk(px,py,size*.68,'#071618')
    disk(px,py,size*.55,colors.spawn,2)
    disk(px,py,size*.28,'#ecffff')
    c.save()
    c.translate(tx,ty)
    c.rotate(Math.PI/4)
    c.fillStyle = colors.controller
    c.fillRect(-size*.44,-size*.44,size*.88,size*.88)
    c.restore()

    function structure(x,y,kind) {
      const a = X(x), b = Y(y)
      if (kind === 'energy') disk(a,b,size*.5,colors.pile,2)
      if (kind === 'extension') disk(a,b,size*.34,colors.extension,1.5)
      if (kind === 'container' || kind === 'constructionSite') {
        const r = size*(kind==='container' ? .55 : .38)
        c.strokeStyle = colors[kind]
        c.lineWidth = kind==='container' ? 2 : 1
        c.strokeRect(a-r,b-r,r*2,r*2)
      }
    }
    for (const [x,y,kind] of structures) structure(x,y,kind)
    for (const [x,y] of frame.piles || []) structure(x,y,'energy')
    for (const [x,y] of frame.containers || []) structure(x,y,'container')
    sources.forEach(([x,y,energy],i) => {
      const a = X(x), b = Y(y), key = i ? 'far' : 'near'
      aura(a,b,colors[key])
      c.fillStyle = energy ? colors[key] : '#7c7163'
      c.fillRect(a-size*.44,b-size*.44,size*.88,size*.88)
      c.fillStyle = '#ffffffb0'
      c.fillRect(a-size*.4,b-size*.4,size*.8,2)
      // The ridge opening draws traffic two rows above the far source.
      const lift = ridge && i ? Math.max(3.3*size,2.5*size+12) : Math.max(2.65*size,1.5*size+11)
      tag(a,b-lift,key,colors[key],energy)
    })
    // The V4 haulers pass through columns 26–33. Keep the text outside their
    // route, with a leader under the dots so a travelling creep remains visible.
    const wideTag = !ridge && (options.plan || w<450)
    const offset = wideTag ? 8.8*size+35 : structures.length ? Math.max(5.7*size,3*size+34) : 5*size
    if (wideTag && options.labels !== false) {
      c.fillStyle = '#90f3d845'
      c.fillRect(px+size*.85,py,offset-size*.85,1)
    }
    for (const dot of frame.dots) {
      // Legacy [x,y,role,energy,spawning] or compact [name,x,y,energy].
      if (dot[4]) continue
      const legacy = typeof dot[0] === 'number'
      const a = X(dot[legacy ? 0 : 1]), b = Y(dot[legacy ? 1 : 2])
      const role = legacy ? dot[2] : roles[dot[0][0]]
      const key = role === 'energyMiner' ? 'miner' : role
      if (key in pop) pop[key]++
      disk(a,b,size*.39,'#061420')
      disk(a,b,size*.3,colors[key] || '#ccd7e0')
      if (dot[3]) disk(a,b,size*.14,'#ffffff')
    }
    // The ridge runs through the usual spawn label position. Leave its gap visible.
    tag(px+(ridge ? -offset : offset),py,'spawn','#90f3d8',frame.bank ?? spawn[3] ?? stats?.bank)
    tag(tx+size*6,ty,'controller','#ceb3ff')
    if (options.showRcl) {
      const text = 'RCL '+num(frame.rcl ?? frame.level ?? stats?.rcl)
      c.font = '13px Consolas,monospace'
      const width = c.measureText(text).width+20
      c.beginPath()
      c.roundRect(w-width-11,h-33,width,23,6)
      c.fillStyle = '#111e2eee'
      c.fill()
      c.strokeStyle = '#334559'
      c.stroke()
      c.fillStyle = '#d9e9fa'
      c.fillText(text,w-width/2-11,h-21)
    }
    c.restore()
    return pop
  }
  globalThis.RoomView = Object.freeze({draw,colors})
})()
