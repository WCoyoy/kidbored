import { stencil } from './alphabet.js'
import { layout, paints, picture } from './bouquet.js'

const $=selector=>document.querySelector(selector)
const garden=$('#garden')
const context=garden.getContext('2d')
const dialog=$('dialog')
const hint=$('#hint')
const input=$('#word')
const brush=$('#brush')
const flowers=new Map()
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
  previous=null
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
  hint.textContent=full?'Your bouquet is in bloom!':touch.matches?'Swipe over the letters to grow flowers':'Sweep over the letters to grow flowers'
  if(letters.length===1 && !full) hint.textContent=hint.textContent.replace('letters','letter')
  garden.setAttribute('aria-label',word+' — '+flowers.size+' of '+plan.sites.length+' flowers')
  $('#undo').disabled=strokes.length===0
  $('#clear').disabled=flowers.size===0
  $('#save').disabled=flowers.size===0 || downloaded===revision
  if(full) brush.hidden=true
}

function grow(sites,animate=true) {
  const fresh=sites.filter(p=>!flowers.has(p.n))
  if(!fresh.length) return
  if(!stroke) {
    stroke=[]
    strokes.push(stroke)
  }
  const now=performance.now()
  for(const p of fresh) {
    const palette=paints[colour][1]
    const seed=Math.floor(Math.random()*10000)
    // Mix contrasting neighbours, even when the brush stays on one colour.
    const nearby=plan.sites.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<2)
    const choices=palette.filter(color=>nearby.every(q=>flowers.get(q.n)?.color!==color))
    const colours=choices.length?choices:palette
    const color=colours[Math.floor(Math.random()*colours.length)]
    const time=animate && !motion.matches?now:-Infinity
    flowers.set(p.n,{color,seed,time})
    stroke.push(p.n)
    growingUntil=Math.max(growingUntil,time+270)
  }
  revision++
  update()
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(draw)
}

function endStroke() {
  previous=stroke=null
  brush.hidden=true
}

function sweep(e) {
  if(dialog.open || !e.isPrimary || e.buttons>1) return
  if(e.type==='pointermove' && e.pointerType==='mouse' && !e.movementX && !e.movementY) return
  if(e.type==='pointerdown' || !previous || e.timeStamp-previous.timeStamp>320) endStroke()
  const x=e.clientX,y=e.clientY
  const dx=(previous?.clientX??x)-x,dy=(previous?.clientY??y)-y
  // Cover the whole movement between events, even on a quick swipe.
  const sites=plan.sites.filter(p=>{
    const u=innerWidth/2+p.x*plan.unit-x,v=plan.y0+p.y*plan.unit-y
    const t=Math.max(0,Math.min(1,(u*dx+v*dy)/(dx*dx+dy*dy||1)))
    return Math.hypot(u-t*dx,v-t*dy)<brushRadius+.65*plan.unit
  })
  previous=e
  grow(sites)
  brush.hidden=flowers.size===plan.sites.length || e.pointerType==='touch'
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
  if(e.code==='Space' && e.target.closest('button')) return
  const key=e.key.toUpperCase()
  const next=plan.sites.find(p=>!flowers.has(p.n) && (p.key===key || key===' '))
  if(!next) return
  e.preventDefault()
  endStroke()
  grow([next])
  endStroke()
})

$('#undo').onclick=()=>{
  endStroke()
  for(const n of strokes.pop()||[]) flowers.delete(n)
  revision++
  draw()
  update()
}

function change(clear) {
  endStroke()
  $('#title').textContent=clear?'Start over?':'What shall we grow?'
  $('#entry').hidden=clear
  $('#replace').hidden=!flowers.size
  $('#error').textContent=''
  $('#apply').textContent=clear?'Start over':'Grow it'
  input.value=word
  dialog.showModal()
  if(clear) $('#cancel').focus()
  else input.select()
}
$('#edit').onclick=()=>change(false)
$('#clear').onclick=()=>change(true)
$('#cancel').onclick=()=>dialog.close()
for(const example of $('#examples').children) {
  example.onclick=()=>{
    input.value=example.textContent
    $('#error').textContent=''
    input.select()
  }
}
$('form').onsubmit=e=>{
  e.preventDefault()
  const name=input.value.trim()
  if(!/^[a-zA-Z]{1,10}$/.test(name)) {
    $('#error').textContent='Try 1–10 letters from A to Z.'
    input.focus()
    return
  }
  word=name.toUpperCase()
  letters=stencil(word)
  flowers.clear()
  strokes.length=0
  revision++
  dialog.close()
  size()
  update()
  garden.focus()
}

// Only the picture is exported. The name stays in memory for this page.
$('#save').onclick=()=>{
  const paper=document.createElement('canvas')
  const tall=innerHeight>innerWidth
  paper.width=tall?1440:1920
  paper.height=tall?1920:1440
  const print=layout(letters,paper.width,132,paper.height-140,plan.perRow)
  picture(paper.getContext('2d'),paper.width,paper.height,print,flowers,{paper:true})
  const link=document.createElement('a')
  link.href=paper.toDataURL()
  link.download='kidbored-bouquet-'+Date.now()+'.png'
  link.click()
  downloaded=revision
  update()
  hint.textContent='Download started'
}

// Leave a few painted strokes in the opening example to show how it works.
// Every stencil chosen by a parent starts blank.
size()
grow(plan.sites.filter(p=>p.index<2),false)
endStroke()
update()
