// A schematic of supply routes; positions are progress along each route, not room coordinates.
(() => {
  'use strict'
  const layers = new WeakMap()
  const gold = '#ffc161', mint = '#59e7d1', violet = '#be9cff'
  const roles = {harvester:'#78d6a4',miner:gold,carrier:'#68baff',builder:'#ef905e',upgrader:violet}
  const round = Math.round
  const clamp = (v,a,b) => Math.min(b,Math.max(a,v))
  function glow(c,x,y,r,color,opacity=1) {
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color); g.addColorStop(1,color+'00')
    c.globalAlpha=opacity; c.fillStyle=g; c.fillRect(x-r,y-r,2*r,2*r); c.globalAlpha=1
  }
  function box(c,x,y,w,h,color) {
    c.fillStyle=color; c.fillRect(round(x),round(y),w,h)
  }
  function path(c,points,color,width=0) {
    c.beginPath(); c.moveTo(...points[0])
    for(let i=1;i<points.length;i++) c.lineTo(...points[i])
    if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke()}
    else{c.closePath();c.fillStyle=color;c.fill()}
  }
  function disk(c,x,y,a,b,color,stroke=0) {
    c.beginPath(); c.ellipse(x,y,a,b,0,0,2*Math.PI)
    if(stroke){c.lineWidth=stroke;c.strokeStyle=color;c.stroke()}
    else{c.fillStyle=color;c.fill()}
  }
  function ground(c,w,h) {
    // Cached, deterministic terrain, drawn at a lower resolution than text and vehicles.
    let seed=71
    const rng=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
    const pick=arr=>arr[Math.floor(rng()*arr.length)]
    const waves=(x,y)=>Math.sin(.07*x+y*.1)+Math.cos(y*.17-x*.05)+Math.cos(.28*x+.19*y)
    box(c,0,0,w,h,'#0e2027')
    for(let y=0;y<h;y+=3)for(let x=0;x<w;x+=3) {
      let n=waves(x,y)+rng()*1.55
      box(c,x,y,3,3,n>2.1?'#132e32':n>1.2?'#13292f':n<-.5?'#0f222b':'#11262e')
      if(rng()>.74)box(c,x,y,2,1,pick(['#102129','#1a363d','#0e1e25']))
    }
    for(let i=0;i<w*h/55;i++) {
      let x=rng()*w,y=rng()*h
      const f=waves(x,y)
      if(f>1.15){
        box(c,x-1,y,3,1,'#0e2027')
        box(c,x,y-2,1,2,pick(['#285350','#215050','#196057']))
        box(c,x+1,y-1,1,2,'#1b4446')
      } else if(f<0)box(c,x,y,1,1,pick(['#1b353e','#274148','#0a181e']))
    }
    for(let y=0;y<h;y+=10) box(c,0,y,w,1,'#4a96970c')
    for(let x=0;x<w;x+=10) box(c,x,0,1,h,'#4a96970c')
    for(let y=0;y<h;y+=20)for(let x=0;x<w;x+=20) box(c,x,y,1,1,'#55787c66')
    // Stepped basalt shelves surround a clear, traversable valley.
    function slab(x,y,s) {
      const d=round(s*.61),m=round(s*.23),z=round(s*.34+rng()*3)
      box(c,x-1,y+2,s+2,d+z+2,'#081318a8')
      box(c,x,y,s,d+z,'#0a171f');box(c,x+1,y+1,s-2,d+z-2,'#14222f')
      box(c,x+1,y,2,d+z-1,'#22313c');box(c,x+s-3,y,2,d+z-2,'#101a24')
      box(c,x+m,y,2,d+z-1,'#0e1922')
      box(c,x+s*.6,y,1,d+z-2,'#253441')
      const face=pick(['#243a43','#213842','#20303e','#21333f'])
      box(c,x+1,y,s-2,d,face);box(c,x,y+1,s,d-2,face)
      box(c,x+1,y,s-3,1,'#3c565b');box(c,x+1,y+1,1,d-2,'#2c454f')
      box(c,x+2,y+d-1,s-4,1,'#192b33')
      if(rng()>.5)box(c,x+3,y+2,round(s*.35),1,'#334954')
      if(rng()>.5) {
        box(c,x+2,y-1,3,2,'#295449')
        box(c,x+3,y,3,1,'#396458')
        box(c,x+4,y+1,1,2,'#224440')
      }
    }
    for(let y=-6;y<h+5;y+=7)for(let x=-6;x<w+4;x+=9) {
      const u=x/w,v=y/h,dx=Math.min(u,1-u),dy=Math.min(v,1-v)
      const noise=waves(x*.6,y)*.016 + rng()*.033
      const edge=Math.min(dy-.015,dx*1.6-.02,(dx+.6*dy)-.142)
      const lower=v>.7 && dx<.37 && (1-v+.23*dx<.181+noise)
      if(edge<noise || lower)slab(x-2+rng()*4,y+rng()*3,8+round(5*rng()))
      else if(edge<noise+.046 && rng()>.57)slab(x,y,4+round(3*rng()))
    }
    const shade=c.createRadialGradient(w*.5,h*.48,0,w*.5,h*.48,w*.6)
    shade.addColorStop(0,'#091c2300');shade.addColorStop(.5,'#07161e08');shade.addColorStop(1,'#030910b0')
    c.fillStyle=shade;c.fillRect(0,0,w,h)
  }
  function crystal(c,far) {
    const [rim,light,mid,dark,deep]=far?['#ccfff9','#81feea','#2bdac7','#0f948d','#0e515c']:['#fff7c8','#ffe47d','#ffb536','#d66116','#743423']
    disk(c,0,6,31,13,'#06121bb0')
    glow(c,0,-4,70,mid,.35)
    disk(c,0,4,25,9,deep)
    for(let i=0;i<14;i++){
      const a=i*1.87
      box(c,Math.cos(a)*23,Math.sin(a)*9+4,5,4,[dark,mid,deep][i%3])
    }
    function shard(x,y,r,h,lean) {
      const apex=[x+lean,y-h],l=[x-r+lean*.66,y-h*.63],p=[x+lean*.6+1,y-h*.49],t=[x+r+lean*.6,y-h*.65]
      path(c,[apex,l,[x-r,y],[x,y+3],[x+r,y-1],t],dark)
      path(c,[apex,l,p,t],light)
      path(c,[l,p,[x,y+3],[x-r,y]],mid)
      path(c,[apex,l,p],rim)
      path(c,[p,t,[x+r,y-1],[x,y+3]],dark)
      path(c,[apex,p,[x,y+2]],light,1.5)
      path(c,[l,p,t],rim,1)
    }
    shard(-11,2,7,21,-10);shard(11,4,7,25,10)
    shard(-1,5,10,38,2);shard(-9,9,5,14,-5);shard(8,10,5,14,6)
    for(const [x,y] of [[-24,-19],[14,-32],[24,0],[-12,-29]]){
      box(c,x,y,2,2,light)
      glow(c,x+1,y+1,5,mid,.58)
    }
  }
  function hub(c) {
    glow(c,0,-3,77,'#63f5cf',.23)
    disk(c,0,7,40,27,'#07121b')
    disk(c,0,3,38,25,'#3d5862')
    disk(c,0,2,34,22,'#142f3d')
    disk(c,0,2,31,21,'#58d6b8',2)
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6
      const x=Math.cos(a)*35,y=Math.sin(a)*22
      box(c,x-4,y,9,7,'#091922')
      box(c,x-4,y-3,9,6,'#416271')
      box(c,x-3,y-3,7,2,'#81a3ae')
      box(c,x-2,y,5,2,'#81ffe0')
    }
    for(let j=0;j<3;j++){
      const r=27-4*j,y=1-j*6
      disk(c,0,y,r,r*.63,'#091825')
      disk(c,0,y-3,r-1,r*.62,j===1?'#5f98a4':'#9abec4')
      disk(c,0,y-4,r-5,r*.48,'#183845')
    }
    for(let i=0;i<4;i++) {
      const x=i%2?14:-14, y=i>1?5:-15
      box(c,x-3,y-7,7,13,'#112934');box(c,x-3,y-8,7,6,'#abccd1')
      box(c,x-2,y-1,5,2,'#57f6c9')
    }
    disk(c,0,-18,14,9,'#173042')
    disk(c,0,-20,12,8,'#53efbf',2)
    glow(c,0,-25,27,'#61ffdf',.58)
    path(c,[[0,-36],[-8,-25],[0,-17],[8,-25]],'#25bf99')
    path(c,[[0,-36],[-8,-25],[0,-22]],'#b6fff4')
    path(c,[[0,-36],[8,-25],[0,-22]],'#6dffd6')
    box(c,-7,10,14,8,'#0b202c');box(c,-5,11,10,2,'#72ffda')
  }
  function control(c) {
    glow(c,0,0,48,'#9161ff',.27)
    disk(c,0,6,20,10,'#0c1322')
    disk(c,0,4,17,9,'#594978',3)
    disk(c,0,4,13,6,violet,2)
    path(c,[[0,-24],[-11,-8],[0,4],[11,-8]],'#7545d4')
    path(c,[[0,-24],[-11,-8],[0,-4]],'#e4d6ff')
    path(c,[[0,-24],[11,-8],[0,-4]],'#af80ff')
    path(c,[[0,-24],[-11,-8],[0,4],[11,-8],[0,-24]],'#dcbdff',1)
  }
  function route(a,b) {
    const dx=b[0]-a[0],dy=b[1]-a[1], d=Math.min(Math.abs(dx)*.55,Math.abs(dy))
    const p=[a,[a[0]+dx*.30,a[1]],[a[0]+dx*.30+Math.sign(dx)*d,b[1]],b]
    if(Math.abs(dx)<1)return [a,b]
    return p
  }
  function place(route,t){
    const lengths=route.slice(1).map(([x,y],i)=>Math.hypot(x-route[i][0],y-route[i][1]))
    let dist=t*lengths.reduce((a,b)=>a+b,0)
    for(let i=0;i<lengths.length;i++){
      const [x,y]=route[i], [u,v]=route[i+1], l=lengths[i]
      if(l && dist<=l)return [x+(u-x)*dist/l,y+(v-y)*dist/l]
      dist-=l
    }
    return route[route.length-1]
  }
  function scenery(w,h,ratio){
    const surface=document.createElement('canvas')
    surface.width=round(w*ratio);surface.height=round(h*ratio)
    const c=surface.getContext('2d')
    const scale=clamp(Math.min(w/610,h/295),.72,1.28)
    const small=w<500
    const center=[round(w*.48),round(h*.49)]
    const points=[[round(w*(small ? .19 : .18)),round(h*.39)],[round(w*(small ? .81 : .82)),round(h*.355)],[center[0],round(h*.80)]]
    const routes=points.map(p=>route(center,p))
    const land=document.createElement('canvas')
    land.width=Math.ceil(w/2);land.height=Math.ceil(h/2)
    ground(land.getContext('2d'),land.width,land.height)
    c.imageSmoothingEnabled=false;c.drawImage(land,0,0,surface.width,surface.height)
    c.scale(ratio,ratio)
    c.lineJoin='round'
    routes.forEach((p,i)=>{
      path(c,p,'#091820',14*scale)
      path(c,p,'#39505a',11*scale)
      path(c,p,'#1d3440',8*scale)
      c.setLineDash([3,6]);path(c,p,[gold,mint,violet][i]+'a0',2*scale);c.setLineDash([])
    })
    function at([x,y],fn){c.save();c.translate(x,y);c.scale(scale,scale);fn(c);c.restore()}
    at(points[0],c=>crystal(c,false));at(points[1],c=>crystal(c,true))
    at(points[2],control);at(center,hub)
    return {surface,center,points,routes,w,h,ratio,scale,small}
  }
  function worker(c,x,y,role,loaded,s){
    const color=roles[role]||mint
    c.save();c.translate(round(x),round(y));c.scale(s,s)
    box(c,-7,-4,14,9,'#041019');box(c,-5,-6,10,13,'#05121b')
    box(c,-5,-4,10,8,color);box(c,-3,-5,6,2,'#efffff')
    box(c,-3,-2,7,4,'#102430');box(c,-2,-1,2,2,'#ddffff')
    box(c,-4,4,3,2,color);box(c,2,4,3,2,color)
    if(role==='miner'){box(c,-6,-3,12,2,color);box(c,-2,-6,4,3,'#fff0b0')}
    if(loaded){box(c,3,-6,6,6,'#1b2830');box(c,4,-5,4,4,'#ffe28d')}
    c.restore()
  }
  function badge(c,x,y,text,color,percent){
    const width=Math.ceil(c.measureText(text).width)+20
    const left=round(x-width/2),top=round(y-12)
    c.beginPath();c.roundRect(left+.5,top+.5,width,24,6)
    c.fillStyle='#09161eea';c.fill()
    c.strokeStyle=color+'61';c.lineWidth=1;c.stroke()
    c.fillStyle=color;c.fillText(text,round(x),round(y)+1)
    if(percent!==undefined){
      box(c,left+7,top+22,width-14,2,'#39505b')
      box(c,left+7,top+22,(width-14)*percent,2,color)
    }
  }
  globalThis.drawColony=function(canvas,frame){
    const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,window.devicePixelRatio||1)
    if(!w||!h||!frame)return
    let layer=layers.get(canvas)
    if(!layer||w!==layer.w||h!==layer.h||ratio!==layer.ratio){
      layer=scenery(w,h,ratio);layers.set(canvas,layer)
      canvas.width=layer.surface.width;canvas.height=layer.surface.height
    }
    const {surface,center,points,routes,scale:s,small}=layer
    const c=canvas.getContext('2d');c.setTransform(1,0,0,1,0,0)
    c.drawImage(surface,0,0);c.scale(ratio,ratio)
    const [cx,cy]=center
    for(let i=0;i<Math.min(frame.extensions,10);i++){
      const x=cx+(i%2?1:-1)*(44+Math.floor(i/6)*14)*s, y=cy+([19,-18,0][Math.floor(i/2)%3])*s
      disk(c,x,y+2,s*7,s*6,'#081922')
      disk(c,x,y,s*6,s*5,'#4c6d76');disk(c,x,y-1,s*4,s*3,'#79ead2')
    }
    const groups=[[],[],[],[]]
    for(const u of frame.units){
      const t=clamp(u.position,0,1)
      if(u.route===3||t===0){groups[3].push(u);continue}
      if(t===1){groups[u.route].push(u);continue}
      const [x,y]=place(routes[u.route],.12+.76*t)
      worker(c,x,y,u.role,u.load>0,s)
    }
    groups.forEach((items,i)=>{
      const [x,y]=i===3?center:points[i]
      items.forEach((u,j)=>{
        const slots=i<2 ? 10 : i===2 ? 6 : 14
        const n=Math.min(slots,items.length-Math.floor(j/slots)*slots)
        const a=(j%slots-(n-1)/2)
        const angle=i===2 ? Math.PI*1.5+a*Math.min(.72,3/n)
              : Math.PI/2+a*Math.min(2.55,5.2/n)
        const radius=[41,41,32,54][i]+Math.floor(j/slots)*17
        worker(c,x+radius*s*Math.cos(angle),y+s*radius*.8*Math.sin(angle),u.role,u.load>0,s)
      })
    })
    c.textAlign='center';c.textBaseline='middle'
    c.font='bold '+(small?11:13)+'px "Segoe UI", "Microsoft JhengHei", sans-serif'
    for(let i=0;i<2;i++){
      const [x,y]=points[i],energy=frame.sources[i].energy
      badge(c,x,Math.max(17,y-59*s),(i?'B 遠礦  ':'A 近礦  ')+energy.toLocaleString('en-US'),i?mint:gold,energy/3000)
    }
    badge(c,cx,cy-64*s,'RCL '+frame.level,'#95f4d7')
    badge(c,cx+69*s,points[2][1],'控制器',violet)
  }
})()
