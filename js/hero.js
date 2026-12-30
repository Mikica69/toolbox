// The front of the site: a sentence you can change and a heap of formats you can throw around.
import { h, go } from './ui.js'
import { formats, byId, color, label, targets, suggest } from './formats.js'
import { script } from './pdf.js'

const show = [['pdf', 'docx'], ['heic', 'jpg'], ['mp4', 'gif'], ['docx', 'pdf'], ['png', 'svg'], ['mov', 'mp4'], ['xlsx', 'pdf'], ['wav', 'mp3'], ['pdf', 'png'], ['epub', 'pdf'], ['webp', 'png'], ['rar', 'zip'], ['mp4', 'mp3'], ['csv', 'json'], ['jpg', 'pdf'], ['srt', 'vtt']]
const heap = ['pdf', 'docx', 'jpg', 'png', 'mp4', 'mp3', 'xlsx', 'gif', 'webp', 'heic', 'zip', 'mov', 'wav', 'svg', 'epub', 'csv', 'json', 'rar', 'pptx', 'mkv', 'flac', 'psd', 'avif', 'txt', 'html', '7z', 'webm', 'ico', 'srt', 'ttf', 'md', 'ogg', 'avi', 'tiff', 'odt', 'yaml']

export function hero({ pickFormat, choose, open, paint, count }) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let [from, to] = show[0], at = 0, timer, touched = false, stopHeap = () => { }
  const a = slot('Change what goes in', from), b = slot('Change what comes out', to), pile = h('.pile')
  a.el.onclick = () => { hold(); pickFormat('From…', formats.filter(f => f.r).map(f => f.id), f => { set(f, targets(f).includes(to) ? to : suggest(f)) }) }
  b.el.onclick = () => { hold(); pickFormat(`Turn ${label(from)} into…`, targets(from), t => set(from, t)) }
  const under = h('.under', go('Choose files', () => choose(from, touched ? to : null)), h('p', `Or drop them anywhere. ${count.toLocaleString('en-US')} conversions and ${'a full PDF editor'}, free. Your files never leave your computer.`))
  const el = h('section.hero', h('h1.say', h('span.row', 'Turn ', a.el), h('span.row', 'into ', b.el)), under, pile)
  const hold = () => { touched = true; clearInterval(timer) }
  function set(f, t) { from = f; to = t; a.set(f); b.set(t); paint(color(t)) }
  function slot(title, id) {
    const e = h('button.slot', { type: 'button', title, 'aria-label': title }, h('span', label(id)))
    return { el: e, set(v) {
      const old = e.querySelector('span:not(.gone)')
      if (old.textContent === label(v)) return
      const w = e.offsetWidth, now = h('span', label(v))
      e.querySelectorAll('.gone').forEach(x => x.remove())
      if (calm || !e.isConnected) return old.replaceWith(now)
      old.replaceWith(now); e.style.width = ''; const to2 = e.offsetWidth
      e.style.width = w + 'px'; old.className = 'gone'; e.append(old); e.offsetWidth; e.style.width = to2 + 'px'
      const o = { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'both' }
      now.animate([{ transform: 'translateY(110%)' }, { transform: 'none' }], o); old.animate([{ transform: 'none' }, { transform: 'translateY(-120%)' }], o).onfinish = () => { old.remove(); e.style.width = '' }
    } }
  }
  const pickBlock = id => { hold(); byId[id].r ? set(id, targets(id).includes(to) ? to : suggest(id)) : set(from, id) }
  async function blocks() {
    if (calm) { pile.classList.add('still'); pile.append(...heap.map(id => h('button.block.still', { type: 'button', style: { background: 'var(--ink)', color: color(id) }, onclick: () => pickBlock(id) }, label(id)))); el.append(pile); return }
    await script('vendor/matter.js')
    if (!el.isConnected) return
    const { Engine, Bodies, Body, Composite, Constraint, Sleeping } = window.Matter, eng = Engine.create({ enableSleeping: true, gravity: { y: 1.15 } }), small = innerWidth < 820
    let W = el.clientWidth, H = el.clientHeight, walls = [], items = [], raf, last = 0, grab = null, on = true
    const build = () => { Composite.remove(eng.world, walls); W = el.clientWidth; H = el.clientHeight; const o = { isStatic: true, friction: .8 }; walls = [Bodies.rectangle(W / 2, H + 50, W + 400, 100, o), Bodies.rectangle(-50, H / 2 - 1500, 100, H + 3400, o), Bodies.rectangle(W + 50, H / 2 - 1500, 100, H + 3400, o)]; Composite.add(eng.world, walls) }
    build()
    // Only as many blocks as fit under the text.
    const size = small ? 25 : Math.min(44, Math.max(32, W / 40)), room = H - under.offsetTop - under.offsetHeight, fit = Math.floor(room / (size * 1.75) * W / (size * 3.6) * .8), list = heap.slice(0, Math.max(6, Math.min(small ? 18 : 36, W / 42 + 4, fit)))
    list.forEach((id, i) => {
      const e = h('button.block', { type: 'button', tabindex: -1, 'aria-hidden': 'true', style: { fontSize: size + 'px', background: i % 4 === 1 ? 'var(--cream)' : 'var(--ink)', color: i % 4 === 1 ? 'var(--ink)' : color(id) } }, label(id)); pile.append(e)
      e.style.width = e.offsetWidth + size * .85 + 'px'; e.style.height = size * 1.62 + 'px'
      const w = e.offsetWidth, hh = e.offsetHeight, b = Bodies.rectangle(small ? W * (.15 + Math.random() * .7) : W * (.32 + Math.random() * .64), -60 - i * size * 1.1, w, hh, { restitution: .28, friction: .5, frictionAir: .012, chamfer: { radius: 11 }, angle: (Math.random() - .5) * 1.2, sleepThreshold: 45 })
      e.style.transform = `translate(0,-300px)`
      items.push({ e, b, w, hh }); Composite.add(eng.world, b)
      e.onpointerdown = p => { if (p.button) return; e.setPointerCapture(p.pointerId); const r = el.getBoundingClientRect(), x = p.clientX - r.left, y = p.clientY - r.top; Sleeping.set(b, false); grab = { b, id, x, y, sx: p.clientX, sy: p.clientY, c: Constraint.create({ pointA: { x, y }, bodyB: b, pointB: { x: x - b.position.x, y: y - b.position.y }, stiffness: .14, damping: .12, length: 0 }) }; Composite.add(eng.world, grab.c); wake() }
      e.onpointermove = p => { if (!grab) return; const r = el.getBoundingClientRect(); grab.c.pointA = { x: p.clientX - r.left, y: p.clientY - r.top }; for (const i of items) Sleeping.set(i.b, false) }
      e.onpointerup = e.onpointercancel = p => { if (!grab) return; const g = grab; grab = null; Composite.remove(eng.world, g.c); if (p.type === 'pointerup' && Math.hypot(p.clientX - g.sx, p.clientY - g.sy) < 6) { Body.setVelocity(g.b, { x: (Math.random() - .5) * 8, y: -13 }); Body.setAngularVelocity(g.b, (Math.random() - .5) * .3); pickBlock(g.id) } }
    })
    const step = t => {
      raf = 0
      let n = Math.min(8, Math.max(1, Math.round((t - last) / 16.7))); last = t
      while (n--) Engine.update(eng, 1000 / 60)
      let moving = !!grab
      for (const { e, b, w, hh } of items) { if (b.position.y > H + 300 || b.position.x < -300 || b.position.x > W + 300) { Body.setPosition(b, { x: W / 2, y: -100 }); Body.setVelocity(b, { x: 0, y: 0 }) } if (!b.isSleeping) moving = true; e.style.transform = `translate(${b.position.x - w / 2}px,${b.position.y - hh / 2}px) rotate(${b.angle}rad)` }
      if (moving && on) raf = requestAnimationFrame(step)
    }
    const wake = () => { if (!raf && on) { last = performance.now(); raf = requestAnimationFrame(step) } }
    const seen = new IntersectionObserver(([x]) => { on = x.isIntersecting; wake() }); seen.observe(el)
    const size2 = new ResizeObserver(() => { if (el.clientWidth === W && el.clientHeight === H) return; build(); items.forEach(i => { Sleeping.set(i.b, false); if (i.b.position.x > W - 20) Body.setPosition(i.b, { x: W - 60, y: Math.min(i.b.position.y, H - 60) }); if (i.b.position.y > H - 10) Body.setPosition(i.b, { x: i.b.position.x, y: H - 60 }) }); wake() }); size2.observe(el)
    wake()
    stopHeap = () => { on = false; cancelAnimationFrame(raf); seen.disconnect(); size2.disconnect(); Engine.clear(eng) }
  }
  return { el, to: () => touched ? to : null, start() { blocks(); if (!calm) timer = setInterval(() => { if (document.hidden || scrollY > innerHeight || document.querySelector('dialog')) return; at = (at + 1) % show.length; set(...show[at]) }, 2600) }, stop() { clearInterval(timer); stopHeap() } }
}
