import { blossom, leaf, halo, sparkle, dot, firefly, steady } from '../../../../src/garden/draw.js'
import { drawSky, sizeFor } from '../../../../src/garden/sky.js'
import { growth } from '../../../../src/garden/glow.js'

const ink='#241c43'
const mint=['#73e0af','#4cbeab','#a0e495','#52d3a8']
export const paints=[
  ['Mixed',['#ff91b5','#ffcf55','#83dafb','#fda479','#c0a2ff','#fff1d1','#7fe2bf']],
  ['Pink',['#ff7498','#ffb3c2','#ff889e','#ff9379']],
  ['Yellow',['#ffcc44','#ffe982','#ffae4d','#fff1c3']],
  ['Mint',['#68d4b0','#92eace','#6ad9d0','#b0e592']],
  ['Purple',['#ae94ff','#89ceff','#dea7ff','#b6b8ff']]
]
const pick=(list,n)=>list[Math.floor(steady(n)*list.length)]

export function layout(letters,w,top,bottom,columns) {
  const height=bottom-top
  const count=letters.length
  const rows=count<=3?1:Math.min(count,Math.max(1,Math.round(Math.sqrt(count*height/(1.85*w)))))
  const perRow=columns || Math.ceil(count/rows)
  const gap=3.36
  const lines=[]
  let widest=0
  for(let i=0;i<count;i+=perRow) {
    const group=letters.slice(i,i+perRow)
    const width=group.reduce((sum,l)=>sum+l.width+gap,-gap)
    widest=Math.max(width,widest)
    lines.push({group,width})
  }
  const base=6+(lines.length-1)*9.45
  const length=count===1?4.1:Math.max(5.4,widest*.18,Math.min(10,(height/w)*4.8))
  const units=base+length+4.2
  const unit=Math.min(w*.87/Math.max(10,widest+2.5),height/units)
  const y0=top+(height-units*unit)*.5+1.3*unit
  const sites=[],guides=[],stems=[]
  for(const [line,{group,width}] of lines.entries()) {
    let dx=-width/2
    const dy=9.45*line
    for(const letter of group) {
      const points=letter.points.map(p=>({...p,x:dx+p.x,y:dy+p.y}))
      sites.push(...points)
      guides.push({x:dx,y:dy,paths:letter.paths,points})
      if(line===lines.length-1) stems.push(...letter.bases.map(x=>dx+x))
      dx+=letter.width+gap
    }
  }
  return {unit,y0,sites,guides,base,stems,knot:base+length,perRow}
}

function path(c,d,fill,stroke=ink,width=.08) {
  const shape=new Path2D(d)
  if(fill) { c.fillStyle=fill; c.fill(shape) }
  if(stroke) { c.strokeStyle=stroke; c.lineWidth=width; c.stroke(shape) }
}

function bow(c,y,complete) {
  c.save()
  c.translate(0,y)
  c.rotate(-.09)
  halo(c,0,0,4,'#f96ba2')
  for(const s of [-1,1]) {
    c.save()
    c.scale(s,1)
    if(s===1) c.rotate(-.12)
    path(c,'M.14 .18Q.56 1.53 1.88 1.88L1.28 2.16L1.36 2.78Q.15 2.26 -.22 .35Z','#ff7a97')
    path(c,'M.14 .32Q.51 1.52 1.1 1.79Q.89 1.39 1.11 1.16Z','#d54477',null)
    path(c,'M.2 -.21C1.21 -1.04 2.5 -1.6 2.65 -.96Q3.07 .32 2.51 .9C1.95 1.31 .82 .67 .2 .38Z','#ff8fa8',ink,.105)
    path(c,'M.2 .3C1.19 .36 2.46 -.45 2.64 .64Q2.33 1.57 .2 .3Z','#cf4273',ink,.075)
    path(c,'M.71 -.32Q1.03 -.55 1.42 -.6M2.18 -.95Q2.44 -.99 2.47 -.58',null,'#ffdad5',.115)
    path(c,'M.36 .04Q1.27 -.24 1.6 -.23',null,'#df4a79',.088)
    c.restore()
  }
  path(c,'M-.46 -.36Q-.11 -.73 .42 -.45Q.59 -.14 .46 .41Q0 .67 -.45 .45Q-.63 .1 -.46 -.36Z','#ff7392',ink,.11)
  path(c,'M-.29 -.19Q-.21 -.36 .08 -.3',null,'#ffd7c9',.115)
  if(complete) {
    halo(c,0,0,1.6,'#ffdf6a')
    path(c,'M0 -.58L.2 -.21 .62 -.13 .32 .16 .38 .57 0 .38 -.38 .57 -.32 .16 -.62 -.13 -.2 -.21Z','#ffda5e',ink,.075)
    sparkle(c,-.09,-.04,.12,'#fffeec')
  }
  c.restore()
}

function stems(c,{stems,base,knot},complete) {
  c.save()
  c.translate(0,base)
  const h=knot-base
  // The ribbon gathers the stems from the bottom of each letter.
  const anchors=stems.length===1?[stems[0]-.46,stems[0],stems[0]+.46]:stems
  for(const [i,x] of anchors.entries()) {
    const bend=x*.93+(i%2?.38:-.38)
    const end=(1-2*i/(anchors.length-1))*.59
    const length=h+1.75+.65*steady(91+i)
    const d='M'+x+' 0 Q'+bend+' '+(h*.79)+' '+(-end*.42)+' '+h+' L'+end+' '+length
    path(c,d,null,ink,.31)
    path(c,d,null,mint[i%4],.18)
    for(const t of anchors.length>4 && Math.abs(x)<8?[.3]:[.3,.56]) {
      const px=x*(1-t)**2+2*(1-t)*t*bend-end*.42*t*t
      const py=2*(1-t)*t*h*.79+t*t*h
      const s=(x<0?-1:1)*(t<.4?1:-1)
      leaf(c,px,py,1.36+steady(i+22+t)*.66,s*(1.15+.3*steady(i+t)),mint[(i+(t<.4?1:2))%4],true)
    }
  }
  for(const s of [-1,1]) {
    c.save()
    c.scale(s,1)
    for(let i=0;i<3;i++) {
      const dir=.56+i*.48
      leaf(c,.05,h-.15,2.65-i*.28,dir,mint[i],true)
    }
    const x=3.55+steady(s)*.62
    const d='M0 '+h+' Q1.6 '+(h-1.74)+' '+x+' '+(h-2.03)
    path(c,d,null,ink,.18)
    path(c,d,null,'#9ee2ad',.09)
    for(let i=0;i<3;i++) {
      const dx=x-i*.62
      const dy=h-2.01+i*.13
      const ty=dy+(i%2?.47:-.48)
      path(c,'M'+dx+' '+dy+' l.17 '+(ty-dy),null,'#95dfbe',.08)
      littleDaisy(c,dx+.17,ty,i%2?.28:.41,i%2?'#ffb1c2':'#fff0d4')
    }
    c.restore()
  }
  bow(c,h,complete)
  c.restore()
}

function outline(c,{paths,x,y}) {
  c.save()
  c.translate(x,y)
  for(const [width,color] of [[2.25,'#271e4f'],[2.12,'#c2b4fb'],[1.94,'#594b92']]) {
    c.lineWidth=width
    c.strokeStyle=color
    for(const p of paths) c.stroke(p)
  }
  c.setLineDash([.14,.34])
  c.lineWidth=.087
  c.strokeStyle='#d7cbff'
  for(const p of paths) c.stroke(p)
  c.restore()
}

function foliage(c,{x,y,n,r,key}) {
  dot(c,x,y,r*.9,'#266a63')
  for(let i=0;i<5;i++) {
    const a=n*2.4+i*1.26
    const len=('ABPR'.includes(key)?1.02:1.14)+.23*steady(n+i+8)
    leaf(c,x,y,r*len,a,pick(mint,i*31+n*7),true)
  }
}

function littleDaisy(c,x,y,size,color) {
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*.4
    dot(c,x+size*.61*Math.cos(a),y+size*.61*Math.sin(a),size*.51,ink)
  }
  for(let i=0;i<5;i++) {
    const a=i*Math.PI*.4
    dot(c,x+size*.61*Math.cos(a),y+size*.61*Math.sin(a),size*.42,color)
  }
  dot(c,x,y,size*.4,ink)
  dot(c,x,y,size*.29,'#ffc54c')
}

// Keep the live picture and the print at their own size. The heat map only
// needs updating on a visit, not during every frame of a pulse.
export function lightBouquet(plan,flowers,glow,w,h) {
  if(!glow.total) {
    plan.light=null
    return
  }
  const lit=[]
  for(const {n,x,y} of plan.sites) {
    const flower=flowers.get(n)
    if(flower?.count>1) lit.push({
      x:w/2+x*plan.unit,y:plan.y0+y*plan.unit,count:flower.count,best:flower.best
    })
  }
  glow.render(lit,w,h,plan.unit*.95)
  plan.light=glow.canvas
}

export function picture(c,w,h,plan,flowers,{paper=false,now=Infinity}={}) {
  c.lineCap=c.lineJoin='round'
  const {unit,y0,sites,guides}=plan
  const scale=sizeFor(w,h)
  drawSky(c,w,h,scale,{sky:['#18143d','#392c70','#8257a2'],hills:[.8,.87],stars:.94})
  halo(c,w*.5,y0+plan.base*.58*unit,Math.min(w*.64,h*.61),'#a876ff')
  if(plan.light) c.drawImage(plan.light,0,0,w,h)
  for(const [x,y,i] of [[.1,.62,1],[.9,.59,6],[.205,.76,12],[.783,.745,23]]) {
    if(w>700 || i>10) firefly(c,x*w,y*h,scale*(i<10?10:7),i)
  }
  c.save()
  c.translate(w/2,y0)
  c.scale(unit,unit)
  stems(c,plan,flowers.size===sites.length)
  const open=guides.filter(g=>g.points.some(p=>!flowers.has(p.n)))
  if(!paper) for(const guide of open) outline(c,guide)
  const grown=[]
  for(const site of sites) {
    const saved=flowers.get(site.n)
    if(!saved) continue
    const {color,seed,time,count,accent}=saved
    const t=Math.min(1,Math.max(0,(now-time)/270))
    const bounce=1+2.3*(t-1)**3+1.3*(t-1)**2
    const pulse=count===1 ? .18+.82*bounce : 1+.16*Math.sin(t*Math.PI)
    const r=(.82+.13*steady(seed+23))*(1+.105*growth(count))*pulse
    const p={...site,color,seed,r,t,count,accent}
    grown.push(p)
    halo(c,p.x,p.y,1.8*r,color)
  }
  // Connect neighbouring flowers so even two narrow tulips read as a stroke.
  for(const p of grown) {
    for(const q of grown) {
      if(p.index!==q.index || p.n>=q.n || Math.hypot(p.x-q.x,p.y-q.y)>1.97) continue
      c.beginPath()
      c.moveTo(p.x,p.y)
      c.lineTo(q.x,q.y)
      c.lineWidth=.43*Math.min(p.r,q.r)
      c.strokeStyle='#58c8a2'
      c.stroke()
    }
  }
  for(const p of grown) foliage(c,p)
  for(const {x,y,color,seed,r} of grown) {
    blossom(c,{x,y,r,color,n:seed,count:3,small:steady(seed+11)<.55})
  }
  for(const {x,y,r,seed,t,n,count,accent} of grown) {
    const angle=seed*2.4
    const dx=x+r*.98*Math.cos(angle),dy=y+r*.98*Math.sin(angle)
    if(steady(seed+47)>.24 && !sites.some(p=>p.n!==n && Math.hypot(p.x-dx,p.y-dy)<.88)) {
      littleDaisy(c,dx,dy,r*.33,steady(seed+96)>.35?'#fff8d6':'#fbbdeb')
    }
    // Leave glints at the rim. Keep faces and letter openings clear.
    if(count>1) {
      const amount=1+Math.log2(count-1)
      for(let i=0;i<Math.min(7,amount);i++) {
        const a=angle+2.4*(i+1)
        const px=x+Math.cos(a)*1.24,py=y+Math.sin(a)*1.24
        if(sites.some(q=>q.n!==n && Math.hypot(px-q.x,py-q.y)<.8)) continue
        sparkle(c,px,py,(i%2 ? .095 : .16)*Math.min(1,amount-i),i%2?'#fff6d6':accent,a)
      }
    }
    if(t<1) {
      for(let i=0;i<5;i++) {
        const a=i*1.26+seed
        const d=1+t
        sparkle(c,x+Math.cos(a)*d,y+Math.sin(a)*d,.19*(1-t),accent || '#ffe882')
      }
    }
  }
  c.restore()
}
