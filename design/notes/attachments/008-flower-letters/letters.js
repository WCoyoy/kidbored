import { stencil } from './alphabet.js'
import { layout, paints, picture, lightBouquet } from './bouquet.js'
import { Glow } from '../../../../src/garden/glow.js'

const $=selector=>document.querySelector(selector)
const garden=$('#garden')
const context=garden.getContext('2d')
const dialog=$('dialog')
const hint=$('#hint')
const input=$('#word')
const brush=$('#brush')
const flowers=new Map()
const glow=new Glow()
const covered=new Set()
const strokes=[]
const motion=matchMedia('(prefers-reduced-motion: reduce)')
const touch=matchMedia('(pointer: coarse)')
let word='LUNA', letters=stencil(word), plan, colour=0
let previous, stroke, frame, brushRadius, growingUntil=0, revision=0, downloaded=-1

function choose(index) {
  colour=index
  stroke=null
  for(const [i,button] of [...$('#paints').children].entries()) {
    button.setAttribute('aria-pressed',String(i===index))
  }
}

for(const [i,[name,colors]] of paints.entries()) {
  const button=document.createElement('button')
  button.title=name
  button.setAttribute('aria-label',name)
  const icon=document.createElement('canvas')
  icon.width=icon.height=128
  const c=icon.getContext('2d')
  c.translate(64,64)
  c.lineWidth=4.3
  c.strokeStyle='#291f47'
  for(let n=0;n<6;n++) {
    c.beginPath()
    c.ellipse(0,-31,20,25,0,0,2*Math.PI)
    c.fillStyle=colors[i?0:n]
    c.fill()
    c.stroke()
    c.rotate(Math.PI/3)
  }
  c.beginPath()
  c.arc(0,0,21,0,Math.PI*2)
  c.fillStyle=i===2?'#fff7db':'#ffdd60'
  c.fill()
  c.stroke()
  button.append(icon)
  button.onclick=()=>choose(i)
  $('#paints').append(button)
}
choose(0)

function size() {
  const w=innerWidth,h=innerHeight,ratio=Math.min(devicePixelRatio,2)
  garden.width=w*ratio
  garden.height=h*ratio
  context.setTransform(ratio,0,0,ratio,0,0)
  const start=$('header').getBoundingClientRect().bottom
  const end=$('#tools').getBoundingClientRect().top
  const space=Math.max(100,end-start)
  plan=layout(letters,w,start+space*.13,end-space*.045)
  hint.style.top=(start+plan.y0-1.22*plan.unit)/2+'px'
  brushRadius=Math.max(19,plan.unit*1.24)
  brush.style.width=brush.style.height=brushRadius*2+'px'
  endStroke()
  lightBouquet(plan,flowers,glow,w,h)
  draw()
}

function draw() {
  cancelAnimationFrame(frame)
  const now=performance.now()
  picture(context,innerWidth,innerHeight,plan,flowers,{now})
  if(now<growingUntil) frame=requestAnimationFrame(draw)
}

function update() {
  const full=flowers.size===plan.sites.length
  const noun=letters.length===1?'letter':'letters'
  hint.textContent=full?'Brush again to make it glow'
    :(touch.matches?'Swipe':'Sweep')+' over the '+noun+' to grow flowers'
  garden.setAttribute('aria-label',word+' — '+flowers.size+' of '+plan.sites.length+' flowers')
  $('#undo').disabled=strokes.length===0
  $('#clear').disabled=flowers.size===0
  $('#save span').textContent=downloaded===revision?'Download started':'Save picture'
  $('#save').disabled=flowers.size===0 || downloaded===revision
  lightBouquet(plan,flowers,glow,innerWidth,innerHeight)
}

function grow(sites,animate=true) {
  if(!sites.length) return
  if(!stroke) {
    stroke={before:new Map(),total:glow.total,peak:glow.peak}
    strokes.push(stroke)
    if(strokes.length>50) strokes.shift()
  }
  const now=performance.now()
  const time=animate && !motion.matches?now:-Infinity
  for(const p of sites) {
    const old=flowers.get(p.n)
    const palette=paints[colour][1]
    if(!stroke.before.has(p.n)) stroke.before.set(p.n,old)
    if(old) {
      // The brush colours new sparkles without changing a painted petal.
      const accent=colour?palette[1]:'#fff3b2'
      const flower={...old,count:old.count+1,time,accent}
      glow.add(flower)
      flowers.set(p.n,flower)
      continue
    }
    const seed=Math.floor(Math.random()*10000)
    // Mix contrasting neighbours, even when the brush stays on one colour.
    const nearby=plan.sites.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<2)
    const choices=palette.filter(color=>nearby.every(q=>flowers.get(q.n)?.color!==color))
    const colours=choices.length?choices:palette
    const color=colours[Math.floor(Math.random()*colours.length)]
    flowers.set(p.n,{color,seed,time,count:1,best:0})
  }
  growingUntil=Math.max(growingUntil,time+270)
  revision++
  update()
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(draw)
}

function endStroke() {
  previous=stroke=null
  covered.clear()
  brush.hidden=true
}

function sweep(e) {
  if(dialog.open || !e.isPrimary || e.buttons>1) return
  if(e.type==='pointermove' && e.pointerType==='mouse' && !e.movementX && !e.movementY) return
  if(e.type==='pointerdown') endStroke()
  if(previous && e.timeStamp-previous.timeStamp>320) previous=stroke=null
  const x=e.clientX,y=e.clientY
  const dx=(previous?.clientX??x)-x,dy=(previous?.clientY??y)-y
  // Cover the whole movement between events, even on a quick swipe.
  const sites=plan.sites.filter(p=>{
    const u=innerWidth/2+p.x*plan.unit-x,v=plan.y0+p.y*plan.unit-y
    const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)))
    // Count crossings, not pointer events. A small margin keeps a shaky
    // hand on the edge of a petal from giving it hundreds of visits.
    const wasInside=covered.has(p.n)
    const radius=brushRadius+.65*plan.unit
    if(Math.hypot(u,v)<radius+(wasInside ? .22*plan.unit : 0)) covered.add(p.n)
    else covered.delete(p.n)
    return !wasInside && Math.hypot(u-t*dx,v-t*dy)<radius
  })
  previous=e
  grow(sites)
  brush.hidden=e.pointerType==='touch'
    || y<plan.y0-1.8*plan.unit || y>plan.y0+(plan.base+1.8)*plan.unit
  brush.style.left=x+'px'
  brush.style.top=y+'px'
}

garden.onpointerdown=sweep
garden.onpointermove=sweep
garden.onpointerleave=garden.onpointerup=garden.onpointercancel=endStroke
window.addEventListener('blur',endStroke)
window.addEventListener('resize',size)
window.addEventListener('keydown',e=>{
  if(dialog.open || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return
  if(e.key==='Escape') { e.preventDefault(); pause(); return }
  if(e.code==='Space' && e.target instanceof Element && e.target.closest('button')) return
  const key=e.key.toUpperCase()
  const visits=p=>flowers.get(p.n)?.count || 0
  const next=plan.sites.filter(p=>p.key===key || key===' ').sort((a,b)=>visits(a)-visits(b))[0]
  if(!next) return
  e.preventDefault()
  endStroke()
  grow([next])
  endStroke()
})

function undo() {
  endStroke()
  const last=strokes.pop()
  if(!last) return
  for(const [n,old] of last.before) {
    if(old) flowers.set(n,old)
    else flowers.delete(n)
  }
  glow.total=last.total
  glow.peak=last.peak
  revision++
  update()
  draw()
}
// Parent controls live together. Opening the word editor is reversible.
// Only committing a change that removes flowers takes a hold.
const form=$('form')
let hold
function cancelHold() {
  if(!hold) return
  clearTimeout(hold.timer)
  hold.button.classList.remove('holding')
  hold=null
}
function protect(button,action) {
  const start=(e,id)=>{
    e.preventDefault()
    if(hold || button.disabled) return
    button.focus({preventScroll:true})
    button.classList.add('holding')
    hold={button,id,timer:setTimeout(()=>{
      cancelHold()
      if(dialog.open && !document.hidden) action()
    },2000)}
  }
  button.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary || !flowers.size) return
    start(e,e.pointerId)
  }
  button.onpointermove=e=>{
    if(hold?.id!==e.pointerId) return
    const r=button.getBoundingClientRect()
    if(e.clientX<r.x || e.clientY<r.y || e.clientX>r.right || e.clientY>r.bottom) cancelHold()
  }
  button.onpointerup=button.onpointerleave=button.onpointercancel=e=>{
    if(hold?.id===e.pointerId) cancelHold()
  }
  button.onkeydown=e=>{
    if(!flowers.size || !['Enter','Space'].includes(e.code)) return
    e.preventDefault()
    if(!e.repeat) start(e,e.code)
  }
  button.onkeyup=e=>{ if(hold?.id===e.code) cancelHold() }
  button.onblur=cancelHold
}
window.addEventListener('blur',cancelHold)
document.addEventListener('visibilitychange',cancelHold)
dialog.onclose=cancelHold
function pause() {
  endStroke()
  cancelHold()
  $('#title').textContent='Paused'
  $('#parent').hidden=false
  $('#changes').hidden=!flowers.size
  form.hidden=true
  if(!dialog.open) dialog.showModal()
  $('#resume').focus()
}
$('#pause').onclick=pause
$('#resume').onclick=()=>dialog.close()
$('#cancel').onclick=pause
$('#edit').onclick=()=>{
  $('#parent').hidden=true
  form.hidden=false
  $('#title').textContent='What shall we grow?'
  $('#replace').hidden=!flowers.size
  $('#error').textContent=''
  $('#apply').textContent=flowers.size?'Hold to grow':'Grow it'
  input.value=word
  valid()
  input.select()
}
for(const example of $('#examples').children) {
  example.onclick=()=>{
    input.value=example.textContent
    valid()
    input.select()
  }
}
function start(name) {
  word=name.toUpperCase()
  letters=stencil(word)
  flowers.clear()
  glow.reset()
  strokes.length=0
  revision++
  dialog.close()
  size()
  update()
  garden.focus()
}
function valid() {
  const ok=/^[a-zA-Z]{1,10}$/.test(input.value.trim())
  $('#apply').disabled=!ok
  $('#error').textContent=ok?'':'Try 1–10 letters from A to Z.'
  return ok
}
input.oninput=valid
form.onsubmit=e=>{
  e.preventDefault()
  if(!valid()) return
  if(flowers.size) $('#apply').focus()
  else start(input.value.trim())
}
$('#apply').onclick=()=>{ if(!flowers.size && valid()) start(input.value.trim()) }
protect($('#apply'),()=>{ if(valid()) start(input.value.trim()) })
protect($('#undo'),()=>{ undo(); dialog.close() })
protect($('#clear'),()=>start(word))

// Only the picture is exported. The name stays in memory for this page.
$('#save').onclick=()=>{
  const paper=document.createElement('canvas')
  const tall=innerHeight>innerWidth
  paper.width=tall?1440:1920
  paper.height=tall?1920:1440
  const print=layout(letters,paper.width,132,paper.height-140,plan.perRow)
  const printGlow=new Glow()
  printGlow.total=glow.total
  printGlow.peak=glow.peak
  lightBouquet(print,flowers,printGlow,paper.width,paper.height)
  picture(paper.getContext('2d'),paper.width,paper.height,print,flowers,{paper:true})
  const link=document.createElement('a')
  link.href=paper.toDataURL()
  link.download='kidbored-bouquet-'+Date.now()+'.png'
  link.click()
  downloaded=revision
  update()
}

// Leave a few painted strokes in the opening example to show how it works.
// Every stencil chosen by a parent starts blank.
const initialDemo=new URLSearchParams(location.search).get('demo')==='initial'
if(initialDemo) { word='A'; letters=stencil(word) }
size()
if(!initialDemo) grow(plan.sites.filter(p=>p.index<2),false)
endStroke()
update()
