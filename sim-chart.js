// Both traces share the current run's absolute tick axis. Never extend an earlier run.
;(() => {
  'use strict'
  const mint = '#77ebc1', lavender = '#bda3ff'
  const number = new Intl.NumberFormat('en-US')
  const format = n => number.format(n)
  const cache = new WeakMap()

  function value(frame, key) {
    if (key === 'population') return frame.units.length
    if (key === 'near' || key === 'far') return frame.sources[key === 'near' ? 0 : 1].harvested
    return frame[key]
  }

  function closest(frames, tick) {
    let lo = 0, hi = frames.length - 1
    while (lo < hi) {
      const mid = (lo + hi) >> 1
      if (frames[mid].tick < tick) lo = mid + 1
      else hi = mid
    }
    return lo && tick - frames[lo - 1].tick < frames[lo].tick - tick ? lo - 1 : lo
  }

  function renderLayer(frames, previous, key, w, h, dpr) {
    const surface = document.createElement('canvas')
    surface.width = Math.round(w * dpr)
    surface.height = Math.round(h * dpr)
    const c = surface.getContext('2d')
    c.scale(dpr, dpr)
    const end = frames[frames.length - 1].tick
    const past = previous ? previous.filter(f => f.tick <= end) : []
    let max = 0
    for (const run of [frames, past]) {
      for (const frame of run) max = Math.max(max, value(frame, key))
    }
    const divisions = 4
    const rough = Math.max(1, max / divisions)
    const unit = 10 ** Math.max(0, Math.floor(Math.log10(rough)) - 1)
    const step = Math.ceil(rough/unit)*unit
    const top = 10, bottom = h - 23
    c.font = w < 420 ? '11px Consolas,monospace' : '12px Consolas,monospace'
    const left = Math.ceil(c.measureText(format(step * divisions)).width) + 11
    const right = w - Math.ceil(c.measureText(format(end)).width / 2) - 3
    const x = tick => left + tick / end * (right - left)
    const y = n => bottom - (bottom - top) * n / (divisions * step)
    c.textBaseline = 'middle'
    c.textAlign = 'right'
    for (let i = 0; i <= divisions; i++) {
      const row = Math.round(y(step * i))
      c.fillStyle = '#91a7bb'
      c.fillText(format(step * i), left - 10, row)
      c.fillStyle = i === 0 ? '#394655' : '#283643'
      c.fillRect(left, row, right - left, 1)
    }
    c.textAlign = 'center'
    c.fillStyle = '#91a7bb'
    const steps = w < 430 ? 2 : 5
    for (let i = 0; i <= steps; i++) {
      const t = Math.round(i * end / steps)
      c.fillText(format(t), x(t), h - 7)
    }

    function curve(run) {
      c.beginPath()
      for (const f of run) c.lineTo(x(f.tick), y(value(f, key)))
    }
    curve(frames)
    c.lineTo(right, bottom)
    c.lineTo(left, bottom)
    const wash = c.createLinearGradient(0, top, 0, bottom)
    wash.addColorStop(0, mint + '42')
    wash.addColorStop(1, mint + '04')
    c.fillStyle = wash
    c.fill()
    c.lineJoin = 'round'
    curve(frames)
    c.strokeStyle = mint
    c.lineWidth = 2.2
    c.stroke()
    if (past.length) {
      curve(past)
      c.strokeStyle = lavender
      c.lineWidth = 1.7
      c.setLineDash([5, 4])
      c.stroke()
    }
    return {surface, frames, previous, key, w, h, dpr, left, right, top, bottom, x, y}
  }

  function annotation(label, color, dashed = false) {
    const el = document.createElement('b')
    el.style.color = color
    const rule = document.createElement('span')
    rule.style.cssText = 'display:inline-block;width:16px;margin:0 6px 3px 0;border-top:2px ' +
      (dashed ? 'dashed' : 'solid') + ' currentColor'
    el.append(rule, label)
    return el
  }

  globalThis.drawSimChart = function (frames, previousFrames, index) {
    if (!frames?.length) return
    const canvas = document.getElementById('chart')
    const legend = document.getElementById('comparison')
    const key = document.getElementById('metric').value
    const frame = frames[index]
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (!w || !h || !frame) return
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    let layer = cache.get(canvas)
    if (!layer || layer.frames !== frames || layer.previous !== previousFrames ||
        layer.key !== key || layer.w !== w || layer.h !== h || layer.dpr !== dpr) {
      layer = renderLayer(frames, previousFrames, key, w, h, dpr)
      cache.set(canvas, layer)
      canvas.width = layer.surface.width
      canvas.height = layer.surface.height
    }
    const c = canvas.getContext('2d')
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(layer.surface, 0, 0)
    c.scale(dpr, dpr)
    const cx = layer.x(frame.tick), n = value(frame, key)
    c.fillStyle = '#cfdae58f'
    c.fillRect(Math.round(cx), layer.top - 3, 1, layer.bottom - layer.top + 7)
    function point(v, color) {
      c.beginPath()
      c.arc(cx, layer.y(v), 3.8, 0, Math.PI*2)
      c.strokeStyle = '#0b1118'
      c.lineWidth = 2
      c.stroke()
      c.fillStyle = color
      c.fill()
    }
    point(n, mint)
    legend.replaceChildren(annotation('本場 ' + format(n), mint))
    if (previousFrames?.length) {
      const earlier = previousFrames[closest(previousFrames, frame.tick)]
      if (earlier.tick === frame.tick) {
        const old = value(earlier, key)
        if (old !== n) point(old, lavender)
        legend.append(annotation('上場 ' + format(old), lavender, true),
          '同 tick 差額 ' + (n > old ? '+' : '') + format(n - old))
      } else {
        legend.append(annotation('上場無同 tick 資料', lavender, true))
      }
    } else {
      legend.append('再跑一次即可比較兩場')
    }
  }

  globalThis.chartIndex = function (event, frames) {
    const canvas = document.getElementById('chart')
    const layer = cache.get(canvas)
    if (!layer || !frames?.length) return 0
    const bounds = canvas.getBoundingClientRect()
    const local = (event.clientX - bounds.left) * layer.w / bounds.width
    const fraction = (local - layer.left) / (layer.right - layer.left)
    return closest(frames, fraction * frames[frames.length - 1].tick)
  }
})()
