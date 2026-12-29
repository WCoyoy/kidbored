// Drawing study. Keep each key's place and press count, so a resized garden
// can be redrawn from the same plants. Effects never enter the saved picture.
function createGarden(canvas) {
  const c = canvas.getContext('2d')
  const ink = '#241e44'
  const colors = ['#ff91af','#ffcd58','#78dfc5','#b297ff','#89d7fd','#ff976c','#fff4db']
  const circle = Math.PI * 2
  let w, h, scale, unit, sky, preschool
  const plants = new Map(), trails = []
  let spaces = 0, pending = 0
  const number = n => { const k = Math.sin(n*391.73+53)*19377.24; return k - Math.floor(k) }
  const pick = n => colors[Math.floor(number(n)*colors.length)]
  const local = (x,y,r,a,draw) => {
    c.save()
    c.translate(x,y)
    c.rotate(a)
    c.scale(r,r)
    draw()
    c.restore()
  }
  function paint(fill, width=0, border=ink) {
    if (fill) { c.fillStyle = fill; c.fill() }
    if (width) { c.lineWidth = width; c.strokeStyle = border; c.stroke() }
  }
  function oval(x,y,rx,ry,color,width=0,angle=0) {
    c.beginPath()
    c.ellipse(x,y,rx,ry,angle,0,circle)
    paint(color,width)
  }
  function dot(x,y,r,color) { oval(x,y,r,r,color) }
  function line(x,y,u,v,a,b,width,color) {
    c.beginPath()
    c.moveTo(x,y)
    c.quadraticCurveTo(u,v,a,b)
    paint(null,width,color)
  }
  function sparkle(x,y,r,color,a=0) {
    local(x,y,r,a,()=>{
      c.beginPath()
      c.moveTo(0,-1.25)
      for (let i=0;i<4;i++) {
        c.quadraticCurveTo(.12,-.1,1.25,0)
        c.rotate(Math.PI/2)
      }
      paint(color)
    })
  }
  function face(x,y,size,mood) {
    local(x,y,size,0,()=>{
      for (const s of [-1,1]) {
        if (mood === 2 || (mood === 1 && s===1)) line(s*10-3,-3,s*10,-9,s*10+3,-3,2.9,ink)
        else oval(s*10,-4,2.35,3.3,ink)
        oval(s*15,3,3.8,2.4,'#fc8772')
      }
      line(-4,3,0,10,4,3,2.5,ink)
    })
  }
  function halo(x,y,r,tint) {
    const glow = c.createRadialGradient(x,y,0,x,y,r)
    glow.addColorStop(0,tint+'69')
    glow.addColorStop(1,tint+'00')
    dot(x,y,r,glow)
  }
  function star(x,y,r,tint,tilt,big=false) {
    local(x,y,r/50,tilt,()=>{
      c.beginPath()
      c.moveTo(-10,-37)
      for(let j=0;j<5;j++) {
        c.quadraticCurveTo(0,-61,10,-37)
        c.lineTo(17,-23)
        c.lineTo(32.1,-20.9)
        c.rotate(circle/5)
      }
      c.closePath()
      paint(tint, big?4:6)
      if(big) {
        line(-25,-13,-19,-16,-15,-16,4,'#fff2ab')
        face(0,3,1.16,0)
      }
    })
  }
  // A single silhouette keeps borders clean even where petals overlap.
  function blossom(x,y,r,tint,n,label='',growth=0) {
    const petals = 5 + Math.floor(number(n+2)*4)
    const tilt = (number(n)-.5)*.8
    if(!label && unit && number(n+614)<.31 && r > unit*.5) {
      local(x,y,r/50,tilt,()=>{
        c.beginPath()
        c.moveTo(-47,-26)
        c.quadraticCurveTo(-50,-47,-25,-26)
        c.quadraticCurveTo(-18,-21,-15,-32)
        c.quadraticCurveTo(0,-62,15,-32)
        c.quadraticCurveTo(18,-21,25,-26)
        c.quadraticCurveTo(50,-47,47,-26)
        c.bezierCurveTo(53,70,-53,70,-47,-26)
        paint(tint,3.3)
        line(-36,-16,-38,-7,-34,2,5,'#ffffff99')
        line(-15,32,0,39,15,32,4,'#40294735')
        face(0,4,1.32,Math.floor(number(n+11)*3))
      })
      return
    }
    const core = label?31:23
    local(x,y,r/50,0,()=>{
      c.save()
      c.rotate(tilt)
      const span = Math.PI/petals
      const a = Math.sin(span), b = Math.cos(span)
      const inset = label?38:32
      c.beginPath()
      c.moveTo(-a*inset,-b*inset)
      for (let i=0;i<petals;i++) {
        c.bezierCurveTo(-a*66,-57,a*66,-57,a*inset,-b*inset)
        c.rotate(2*span)
      }
      c.closePath()
      paint(tint,3.3)
      for (let i=0;i<petals;i++) {
        line(-5,-43,-2,-45,2,-45,3,'#ffffff87')
        if(growth>=3) oval(0,-core-4,2.6,5,'#47215740')
        c.rotate(2*span)
      }
      c.restore()
      oval(0,0,core,core,label?'#fff6d9':tint==='#ffcd58'?'#ffebaa':'#ffda69',2.9)
      if (label) {
        c.fillStyle = ink
        c.textAlign = 'center'
        c.font = '900 '+(label==='W'?46:54)+'px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif'
        const m = c.measureText(label)
        c.fillText(label,0,(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2,50)
      } else {
        c.rotate(tilt*.65)
        face(0,1,1,Math.floor(number(n+11)*3))
      }
    })
  }
  function leaf(x,y,len,angle,tint,detail=false) {
    local(x,y,len/65,angle,()=>{
      c.beginPath()
      c.moveTo(0,0)
      c.bezierCurveTo(-28,-15,-11,-61,1,-65)
      c.bezierCurveTo(11,-55,24,-19,0,0)
      paint(tint, detail?3:0)
      if(detail) line(0,-2,2,-17,1,-40,3,'#161e5045')
    })
  }
  function hills(y,tint,bump) {
    c.beginPath()
    c.moveTo(0,h)
    c.lineTo(0,h*y)
    c.bezierCurveTo(.3*w,h*y+bump,.52*w,h*y-bump,w,h*y+.24*bump)
    c.lineTo(w,h)
    paint(tint)
  }
  function skyScene(setup) {
    unit = setup ? 0 : Math.min(w*.042,h*(preschool ? .060 : .074))
    const skyColor = c.createLinearGradient(0,0,0,h)
    skyColor.addColorStop(0,setup?'#211946':'#18143d')
    skyColor.addColorStop(.56,setup?'#433474':'#302763')
    skyColor.addColorStop(1,setup?'#9260a3':'#654587')
    c.fillStyle = skyColor
    c.fillRect(0,0,w,h)
    const count = Math.max(50,w*h/8500)
    for(let i=0;i<count;i++) {
      const x=w*number(i), y=h*number(i+278)
      const r=.6+number(i+106)*1.9
      c.globalAlpha = .22 + number(i+48)*.57
      if (setup && x<w*.5 && y>h*.18 && y<h*.46) c.globalAlpha *= .24
      dot(x,y,r,i%3?'#ffefcc':'#c5ccff')
    }
    c.globalAlpha=1
    const flares=[[.048,.32,9],[.162,.085,6],[.26,.067,9],[.441,.105,6],[.483,.347,10],[.951,.37,9],[.896,.072,7],[.49,.76,7],[.941,.66,5],[.023,.57,5],[.674,.046,5],[.77,.55,7],[.623,.34,5],[.35,.57,4],[.82,.74,6]]
    flares.forEach(([x,y,r],i)=>{
      if(setup && w<=540 && (y<.19 || (x>.035 && x<.965))) return
      const size=r*(setup?1:.68)*scale
      const color=i%3===1?'#b7affc':'#ffe691'
      halo(x*w,y*h,size*3,color)
      sparkle(x*w,y*h,size,color,(i%3-1)*.17)
    })
    hills(setup?.735:.83,'#443779',h*.29)
    hills(setup?.85:.905,'#312961',-h*.27)
    hills(.95,'#201e4c',h*.13)
    for (let i=0;i<w/21;i++) {
      const x = w*number(i+444), len = (28+number(i)*99)*scale
      leaf(x,h+8,len,(number(i+55)-.5)*2,i%2?'#2c3062':'#25305a')
    }
    if(!setup) return
    // A little shooting star hangs over the left page.
    if(w>1160 && h>820) {
      const x=w*.081, y=h*.123
      ;['#f6a6ca','#ffd679','#66d7d9'].forEach((t,i)=>{
        line(x+8,y+i*6-8,x+33,y-33+5*i,x+82-13*i,y-39+5*i,4,t)
      })
      star(x,y,24,'#ffda6b',-.21,true)
    }
    // Leaves in front, with the framing flowers kept clear of the controls.
    const u = Math.min(w/1440,h/900,1.3)
    for(const side of [0,1]) {
      c.save()
      if (side) { c.translate(w,0); c.scale(-1,1) }
      for(let i=0;i<34;i++) {
        const x = number(89+i)*w*.53
        const r = 1 - Math.min(1,x/(w*.22))
        leaf(x,h+16,(38+number(i+10)*75+r*128)*u,(number(i+43)-.5)*1.94,['#255272','#327585','#377191','#246075'][i%4])
      }
      const sprigs = side ? [[70,w<1440||h<790?100:155,48,2],[185,73,31,1],[330,27,19,0]] :
        [[59,214,44,0],[135,87,32,1],[260,35,21,3],[529,50,23,2],[674,88,37,6]]
      for(const [x,y,r,p] of sprigs) {
        if(w<=540 && x>120) continue
        const px=x*u, py=h-y*u
        line(px,py,px-28*u,h-42*u,px+23*u,h+10,11*u,ink)
        line(px,py,px-28*u,h-42*u,px+23*u,h+10,5*u,'#69d4aa')
        leaf(px-8*u,py+r*u*1.83,r*1.5*u,1,'#71dbb3',true)
        leaf(px,py+r*u*2.7,r*1.15*u,-1,'#54b998',true)
        blossom(px,py,r*u,colors[p],p*11+125)
      }
      for(let i=0;i<24;i++) {
        const x=number(175+i)*w*.5
        leaf(x,h+10,(18+number(i)*61)*u,(number(i+33)-.5)*2,['#22616a','#438e8a','#23908c'][i%3])
      }
      c.restore()
    }
  }

  function resize(setup,letterMode=false) {
    cancelAnimationFrame(pending)
    pending = 0
    preschool = letterMode
    w = window.innerWidth
    h = window.innerHeight
    scale = Math.min(1.35,Math.max(.65,Math.min(w/1280,h/800)))
    const pixel = Math.min(devicePixelRatio,2)
    canvas.width = Math.round(w*pixel)
    canvas.height = Math.round(h*pixel)
    c.setTransform(pixel,0,0,pixel,0,0)
    c.lineJoin = c.lineCap = 'round'
    skyScene(setup)
    if(setup) return
    sky = document.createElement('canvas')
    sky.width = canvas.width
    sky.height = canvas.height
    sky.getContext('2d').drawImage(canvas,0,0)
    redraw()
  }

  // The row and column never change. A small, fixed offset comes from the
  // key itself. Leave a whole band for the cue, even above the digit row.
  const rows = ['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM']
  function position(p) {
    if(p.id==='Space') return {x:w*.5,y:h*.908,r:unit*.84}
    if(p.point) return {x:p.point.x*w,y:p.point.y*h,r:unit*.75}
    const row = rows.findIndex(row=>row.includes(p.id) && p.id.length===1)
    if(row<0) return {x:w*(.07+number(p.n)*.86),y:h*(.28+number(p.n+1)*.56),r:unit*.54}
    const col = rows[row].indexOf(p.id)
    const t = col/(rows[row].length-1)
    const left = [.054,.061,.092,.138][row]
    const x = w*(left+t*(.943-left)+(number(p.n+52)-.5)*.012)
    const top = preschool ? .276 : .136
    const step = (.752-top)/3
    const jitter = (number(p.n+15)-.5)*(preschool?.26:.45)
    const y = h*(top+(row+jitter)*step)
    const r = unit*(.70+Math.min(p.count,4)*.051+number(p.n+202)*.11)
    return {x,y,r}
  }
  function plantStem({x,y,r,n,count,tint}) {
    const bend = (number(n+72)-.5)*r*2.45
    const end = Math.min(h + 20,y+13*r)
    const midpoint = (y+end)/2
    const base = count>=2?'#4fae9f':'#498893'
    // Tall stems taper into the night, so lower rows can grow across them.
    const fade = c.createLinearGradient(0,y,0,end)
    fade.addColorStop(0,base)
    fade.addColorStop(.52,base+'c7')
    fade.addColorStop(1,base+'00')
    line(x,y,x+bend,midpoint,x-bend*.3,end,r*.119,fade)
    const sign = n%2?1:-1
    function sprout(d,len,angle,tint) {
      const t = d*r/(end-y)
      leaf(x+bend*t*(2-2.3*t),y+d*r,r*len,angle,tint,true)
    }
    sprout(1.58,.83,1.09*sign,'#59cfad')
    if(count>=2) sprout(1.93,.82,-.96*sign,'#58bfb1')
    for(let i=4;i<=Math.min(count,5);i++) {
      const dx = sign*(i===4?1:-1), dy=i===4?-.88:.92
      const x1=x+r*dx*.86, y1=y+dy*r
      line(x,y+.6*r,x1+.32*r*dx,y,x1,y1,r*.068,'#70cfa4')
      blossom(x1,y1,r*.26,pick(n+i),n+i)
    }
    if(count>=3) halo(x,y,1.65*r,tint)
  }
  function redraw() {
    c.drawImage(sky,0,0,w,h)
    for(const t of trails) {
      if(t.star) sparkle(t.x*w,t.y*h,t.r,t.tint)
      else dot(t.x*w,t.y*h,t.r,t.tint)
    }
    const list = [...plants.values()].map(p=>({...p,...position(p)}))
    list.sort((a,b)=>a.y-b.y)
    list.forEach(plantStem)
    for(const {x,y,r,n,count,tint,label} of list) {
      blossom(x,y,r,tint,n,label,count)
      // Each later press adds a different glint to the same plant.
      for(let i=6;i<=Math.min(count,45);i++) {
        const a=number(n+i*7)*circle, d=r*(1.14+number(n+i*102)*.48)
        sparkle(x+Math.cos(a)*d,y+Math.sin(a)*d,r*(.05+number(i+54)*.09),pick(n+i),a)
      }
    }
    if(spaces) {
      const {x,y,r}=position({id:'Space'})
      // The sky fills out sideways. The middle is painted only once.
      for(let i=1;i<Math.min(spaces,121);i++) {
        const side = i%2?1:-1
        const rank = Math.floor((i-1)/2)
        const px = x+side*w*(.074+rank%9*.046+Math.floor(rank/9)*.003)
        const py = y+h*(.025*Math.sin(rank*.96)-Math.floor(rank/9)*.013)
        if(rank<9) {
          halo(px,py,r*.66,colors[i%6])
          star(px,py,r*(.38+number(i)*.23),colors[i%6],.3*side)
        } else sparkle(px,py,r*.15,pick(i+10))
      }
      halo(x,y,r*1.5,'#ffcb4d')
      star(x,y,r,'#ffcf55',-.1,true)
    }
  }
  function stamp(id,point=null) {
    // A palmful of keys can arrive before the next frame. Paint once for
    // the whole gesture, retaining every input even on a busy canvas.
    if(!pending) pending = requestAnimationFrame(()=>{
      pending = 0
      redraw()
    })
    if (id==='Space') {
      spaces++
      return position({id})
    }
    const n = [...id].reduce((v,k)=>(v*17+k.charCodeAt(0))%1877,0)
    if(!plants.has(id)) plants.set(id,{
      id, n, point, count:0,
      label: preschool && /^[A-Z]$/.test(id)?id:'',
      tint: colors[(n*3+Math.floor(n/5))%colors.length]
    })
    const p=plants.get(id)
    p.count++
    return position(p)
  }
  function trail(x,y) {
    const last=trails.at(-1)
    if(last && Math.hypot(last.x*w-x,last.y*h-y)<Math.max(11,17*scale)) return
    const i=trails.length
    const t={x:x/w,y:y/h,r:scale*(i%5===0?6:2.9),star:i%5===0,tint:pick(i)+'c9'}
    trails.push(t)
    if(t.star) sparkle(x,y,t.r,t.tint)
    else dot(x,y,t.r,t.tint)
  }
  function reset() {
    spaces=0
    plants.clear()
    trails.length=0
  }
  return { resize, reset, stamp, trail }
}
