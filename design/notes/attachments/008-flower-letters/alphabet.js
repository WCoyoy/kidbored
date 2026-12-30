// The letter paths, the blossom centres and the hit areas all share the
// same coordinates. Wide round strokes leave space for whole flowers.
const shapes = {
  A:[5.8,'M0 6L2.1 .68Q2.9 -1.03 3.7 .68L5.8 6','M.85 3.95H4.95'],
  B:[4.5,'M0 6V0H2.4C5 0 4.9 2.9 2.4 2.9H0','M2.4 2.9C5.2 2.9 5.2 6 2.4 6H0'],
  C:[4.6,'M4.6 .6C-.9 -2.6 -1.8 8.6 4.6 5.4'],
  D:[4.7,'M0 6V0H1.4C5.85 0 5.85 6 1.4 6Z'],
  E:[4,'M4 0H0V6H4','M0 3H3.5'],
  F:[4,'M0 6V0H4','M0 3H3.5'],
  G:[5,'M4.6 .6C-.9 -2.6 -1.9 8.6 4.9 5.45V3.2H3'],
  H:[4.5,'M0 0V6','M4.5 0V6','M0 3H4.5'],
  I:[2.8,'M0 0H2.8','M1.4 0V6','M0 6H2.8'],
  J:[3.9,'M3.9 0V4C3.9 6.7 .3 6.7 0 4.5'],
  K:[4.7,'M0 0V6','M4.4 0L0 3.55','M1.85 2.06L4.7 6'],
  L:[3.8,'M0 0V6','M0 6H3.8'],
  M:[6.6,'M0 6V0','M0 0L3.3 3.7','M3.3 3.7L6.6 0','M6.6 0V6'],
  N:[5.4,'M0 6V0','M5.4 0V6','M0 0L5.4 6'],
  O:[5,'M2.5 0C5.9 0 5.9 6 2.5 6C-.9 6 -.9 0 2.5 0Z'],
  P:[4.4,'M0 6V0H2.45C5.05 0 5.05 3.4 2.45 3.4H0'],
  Q:[5.5,'M2.5 0C5.9 0 5.9 6 2.5 6C-.9 6 -.9 0 2.5 0Z','M3.3 4.35L5.5 6.45'],
  R:[4.4,'M0 6V0H2.45C5.05 0 5.05 3.2 2.45 3.2H0','M2.1 3.2L4.4 6'],
  S:[4.2,'M4 .45C-.75 -1.3 -1.5 2.5 2.1 3S4.7 7.4 0 5.55'],
  T:[4.7,'M0 0H4.7','M2.35 0V6'],
  U:[4.6,'M0 0V3.75C0 6.8 4.6 6.8 4.6 3.75V0'],
  V:[5,'M0 0L2.5 6 5 0'],
  W:[7.5,'M0 0L1.7 6','M1.7 6L3.75 2.6','M3.75 2.6L5.8 6','M5.8 6L7.5 0'],
  X:[4.8,'M0 0L4.8 6','M4.8 0L0 6'],
  Y:[5,'M0 0L2.5 3.35 5 0','M2.5 3.35V6'],
  Z:[4.5,'M0 0H4.5L0 6H4.5']
}

export function stencil(word) {
  let next=0
  return Array.from(word,(key,index)=>{
    const [width,...paths]=shapes[key]
    const points=[]
    for(const d of paths) {
      const path=document.createElementNS('http://www.w3.org/2000/svg','path')
      path.setAttribute('d',d)
      const length=path.getTotalLength()
      const steps=Math.max(1,Math.round(length/1.5))
      for(let j=0;j<=steps;j++) {
        const {x,y}=path.getPointAtLength(length*j/steps)
        if(points.some(p=>Math.hypot(p.x-x,p.y-y)<1.03)) continue
        points.push({x,y,n:next++,key,index})
      }
    }
    // Each stem joins a low flower, including the left edge of an F or P.
    const low=points.filter(p=>p.y>5.3)
    const bases='AHKMNRWX'.includes(key)
      ? [Math.min(...low.map(p=>p.x)),Math.max(...low.map(p=>p.x))]
      : [low.reduce((a,p)=>a+p.x,0)/low.length]
    return {key,width,paths:paths.map(d=>new Path2D(d)),points,bases}
  })
}

