// A design attachment. Open directly for silent sketching, or serve from
// the repo root to hear the existing instruments. No fullscreen or key lock.
const $ = selector => document.querySelector(selector)
const form = $('#choices')
const garden = createGarden($('#garden'))
let playing = false, preschool = false, target, presses, hits, remaining, lastFrame, animation, winding
let kit, engine, band
const reduce = matchMedia('(prefers-reduced-motion: reduce)')
if (location.protocol === 'file:') {
  $('#preview-note').append(' Open the study through the project’s local server for sound.')
} else {
  const modules = ['input/keys','audio/engine','music/music','music/groove','music/silent','music/songs/greensleeves']
  Promise.all(modules.map(path=>import('../../../../src/'+path+'.js')))
    .then(parts=>{ kit=Object.assign({}, ...parts) })
    .catch(()=>$('#preview-note').append(' Sound modules unavailable.'))
}
async function setAudioRunning(running) {
  if(!engine) return
  const current=engine
  try {
    if(running) await current.resume()
    else await current.ctx.suspend()
  } catch(error) {
    // A restart can close the previous session mid-pause.
    if(current.ctx.state!=='closed') throw error
  }
}
function startAudio() {
  if (!kit) return
  engine = new kit.AudioEngine()
  setAudioRunning(true)
  const choice = form.elements.music.value
  if (choice==='song') band = new kit.Music(engine,kit.greensleeves,{mode:preschool?'time':'press'})
  if (choice==='groove') band = new kit.Groove(engine,{arcSource:()=>preschool?(hits%10)/10:(presses%40)/40})
  if (choice==='off') band = new kit.Silent()
  band.reset()
  band.start()
}
function stopAudio() {
  if (!engine) return
  band.stop()
  engine.ctx.close()
  engine=band=null
}
function resize() {
  document.body.style.setProperty('--aspect',innerWidth/innerHeight)
  garden.resize(!$('#setup').hidden,preschool)
}
resize()
window.addEventListener('resize',resize)
$('#tips').onclick=()=>$('#help').showModal()

// Custom time supersedes a preset only when the parent types a value.
const minutes=$('#minutes')
let preset = form.elements.time.value
function validate() {
  const text=minutes.value.trim()
  const amount=Math.round(Number(text))
  const invalid=!!text && (!/^\d+(\.\d+)?$/.test(text) || !Number.isFinite(amount) || amount<1)
  for(const radio of form.elements.time) radio.checked=!text && radio.value===preset
  minutes.classList.toggle('chosen',!!text && !invalid)
  minutes.setAttribute('aria-invalid',String(invalid))
  $('#note').classList.toggle('error',invalid)
  $('#note').textContent=!text?'':invalid?'Enter 1–120 minutes.':amount>120?'Capped at 120 min.':'Ends after '+amount+' min.'
  return invalid ? null : text ? Math.min(120,amount) : Number(preset)
}
minutes.oninput=validate
for(const radio of form.elements.time) radio.onchange=()=>{
  preset=radio.value
  minutes.value=''
  validate()
}
form.onsubmit=e=>{
  e.preventDefault()
  if(validate()===null) return minutes.focus()
  start()
}
const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
function nextLetter() {
  const options = letters.replace(target,'')
  target=options[Math.floor(Math.random()*options.length)]
  $('#letter').textContent=target
  $('#prompt').classList.remove('hit')
  $('#prompt-label').textContent='Find'
}
let celebration
function start() {
  clearTimeout(celebration)
  stopAudio()
  document.activeElement.blur()
  preschool=form.elements.age.value==='preschool'
  presses=hits=0
  remaining=validate()*60 || Infinity
  winding=false
  garden.reset()
  $('#setup').hidden=true
  $('#prompt').hidden=!preschool
  $('#invitation').hidden=preschool
  target=''
  if(preschool) nextLetter()
  startAudio()
  resize()
  play()
}
function play() {
  document.body.className='playing'
  playing=true
  $('#playfield').hidden=false
  $('#overlay').hidden=true
  document.activeElement.blur()
  lastFrame=performance.now()
  animation=requestAnimationFrame(tick)
}
function tick(now) {
  if(!playing) return
  now=Math.max(now,lastFrame)
  remaining-=(now-lastFrame)/1000
  lastFrame=now
  band?.update()
  if(remaining<=4 && !winding) {
    winding=true
    engine?.fadeOut(4)
  }
  if(remaining<=0) return review(true)
  animation=requestAnimationFrame(tick)
}
function review(done=false) {
  playing=false
  cancelAnimationFrame(animation)
  cancelHold()
  // Settle the final press before displaying or downloading this version.
  garden.flush()
  if (engine) {
    band.silence()
    setAudioRunning(false)
    window.speechSynthesis?.cancel()
  }
  document.body.className=done?'review finished':'review'
  $('#playfield').hidden=true
  $('#overlay').hidden=false
  $('#status').textContent=done?'All done!':'Paused'
  const time=Math.ceil(remaining)
  const left=Number.isFinite(time)?Math.floor(time/60)+':'+String(time%60).padStart(2,'0')+' left':'No time limit'
  const gardens = Math.floor(presses/40)
  const totals=preschool?hits+' letter'+(hits===1?'':'s')+' found':presses+' press'+(presses===1?'':'es')+(gardens?' · '+gardens+' garden'+(gardens===1?'':'s')+' grown':'')
  $('#stats').textContent=done?totals:left
  $('#resume').hidden=done
  $('#restart').hidden=done
  $('#save').classList.toggle('main-action',done)
  updateSave()
  $('#warning').textContent=done?'Hold for 2 seconds to leave this picture.':'Both actions clear the picture. Hold for 2 seconds.'
  $('#status').focus({preventScroll:true})
  $('#overlay').scrollTop=0
  window.scrollTo(0,0)
}
$('#resume').onclick=()=>{
  setAudioRunning(true)
  band?.start()
  play()
}
let downloaded = -1
function updateSave() {
  const sent = downloaded===garden.revision
  $('#save').disabled=sent
  $('#save span').textContent=sent?'Download started':'Save picture'
}
$('#save').onclick=()=>{
  if(downloaded===garden.revision) return
  const link=document.createElement('a')
  link.href=$('#garden').toDataURL()
  const stamp=new Date().toISOString().slice(0,19).replace(/[T:]/g,'-')
  link.download='kidbored-'+stamp+'-'+garden.revision+'.png'
  downloaded=garden.revision
  updateSave()
  link.click()
}
function menu() {
  stopAudio()
  garden.reset()
  document.body.className=''
  $('#setup').hidden=false
  $('#overlay').hidden=true
  resize()
  form.querySelector('button').focus({preventScroll:true})
}
let hold
function cancelHold() {
  if (!hold) return
  clearTimeout(hold.timer)
  hold.button.classList.remove('holding')
  hold=null
}
function startHold(button,source) {
  if(hold) return
  button.classList.add('holding')
  const timer=setTimeout(()=>{
    cancelHold()
    if(button.id==='pause') review()
    if(button.id==='restart') start()
    if(button.id==='menu') menu()
  },2000)
  hold={button,timer,source}
}
for (const button of document.querySelectorAll('.hold')) {
  button.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary) return
    e.preventDefault()
    startHold(button,e.pointerId)
  }
  button.onpointermove=e=>{
    if(hold?.source!==e.pointerId) return
    const b=button.getBoundingClientRect()
    if(e.clientX<b.left || e.clientX>b.right || e.clientY<b.top || e.clientY>b.bottom) cancelHold()
  }
  button.onpointerleave=button.onpointerup=button.onpointercancel=e=>{
    if(hold?.source===e.pointerId) cancelHold()
  }
  button.onkeydown=e=>{
    if(e.code!=='Space' && e.code!=='Enter') return
    e.preventDefault()
    if(!e.repeat) startHold(button,e.code)
  }
  button.onblur=cancelHold
}
window.addEventListener('blur',cancelHold)
window.addEventListener('keyup',e=>{ if(hold?.source===(e.code || e.key)) cancelHold() })
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && playing) review()
})

function burst({x,y,r},big=false) {
  const field=$('#playfield')
  const ring=document.createElement('i')
  ring.className='ring'
  ring.style.cssText='left:'+x+'px;top:'+y+'px;width:'+2.1*r+'px;height:'+2.1*r+'px'
  field.append(ring)
  ring.animate({scale:reduce.matches?[1,1]:[.9,1.48],opacity:[.85,0]}, {duration:470,easing:'ease-out'}).onfinish=()=>ring.remove()
  if(reduce.matches || (preschool && !big)) return
  const colors=['#ffeda2','#ff92ad','#abefda','#d0bbff','#8cdfff']
  for(let i=0;i<(big?38:8);i++) {
    const star=document.createElement('i')
    const a=i*2.4+Math.random()*.6
    const dx=Math.cos(a), dy=Math.sin(a), distance=r*(big?5.5:1.55)*(1+Math.random()*.5)
    star.className=i%3?'speck star':'speck'
    const size=Math.max(4,r*(i%3?.38:.16))
    Object.assign(star.style,{left:x-size/2+r*.8*dx+'px',top:y-size/2+r*.8*dy+'px',width:size+'px',height:size+'px',background:colors[i%5]})
    field.append(star)
    star.animate([0,.25,.5,.75,1].map(t=>({
      transform:'translate('+dx*distance*t+'px,'+(dy*distance*t+distance*t*t*.6)+'px) rotate('+t*125+'deg) scale('+(1-t*.7)+')',
      opacity:Math.min(1,2-t*2)
    })),{duration:(big?930:500)+Math.random()*280,easing:'ease-out'}).onfinish=()=>star.remove()
  }
  while(field.childElementCount>190) field.querySelector('.ring,.speck')?.remove()
}
function paint(id,point) {
  $('#invitation').hidden=true
  const pos=garden.stamp(id,point)
  presses++
  const letter=/^[A-Z]$/.test(id)
  const match=preschool && id===target && !$('#prompt').classList.contains('hit')
  const party=preschool?match:presses%40===0
  if(match) {
    hits++
    $('#prompt-label').textContent='Yes!'
    $('#prompt').classList.add('hit')
    celebration=setTimeout(nextLetter,680)
  }
  if(party) engine?.fanfare(6,7)
  if(preschool && letter) engine?.speak(id)
  burst(pos,party)
}
const ignored = ['Alt','AltGraph','Control','Shift','Meta','CapsLock','Fn','Tab','Dead','Unidentified','NumLock']
window.addEventListener('keydown',e=>{
  if(!playing || e.metaKey || e.ctrlKey || e.altKey || ignored.includes(e.key)) return
  if(e.target===$('#pause') && ['Enter','Space'].includes(e.code)) return
  e.preventDefault()
  if(e.repeat) return
  if(e.key==='Escape') return startHold($('#pause'),e.code || e.key)
  if (e.code==='Space' && hold) return
  const key=kit?.resolveKey(e)
  if(kit && !key) return
  if(key) band?.press(key)
  if(e.code==='Space' && form.elements.music.value!=='groove') engine?.thump()
  const id=/^(Key[A-Z]|Digit\d)$/.test(e.code)?e.code.slice(-1):e.code||e.key
  paint(id)
})
$('#garden').onpointerdown=e=>{
  if(!playing) return
  e.preventDefault()
  const x=e.clientX/innerWidth, y=e.clientY/innerHeight
  band?.improvise(Math.round((1-y)*17))
  paint('tap'+presses,{x,y})
}
$('#garden').onpointermove=e=>{
  // Showing the canvas beneath a stationary mouse can also send a move.
  if(playing && (e.movementX || e.movementY || e.pointerType!=='mouse')) garden.trail(e.clientX,e.clientY)
}
document.addEventListener('contextmenu',e=>{ if($('#setup').hidden) e.preventDefault() })
