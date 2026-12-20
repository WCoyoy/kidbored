/**
 * A ~100-line test runner, so the project keeps its "no toolchain" property.
 *
 * Tests run in a real browser against real Canvas / WebAudio / KeyboardEvent,
 * which matters here: most of this codebase is thin glue over browser APIs, and
 * a jsdom-style fake would happily accept calls that a real canvas rejects.
 */

const suites = []
let current = null

export function suite(name, fn) {
  current = { name, tests: [] }
  suites.push(current)
  fn()
  current = null
}

export function test(name, fn) {
  if (!current) throw new Error(`test("${name}") declared outside a suite()`)
  current.tests.push({ name, fn })
}

class AssertionError extends Error {}

function fail(msg, detail) {
  throw new AssertionError(detail ? `${msg} — ${detail}` : msg)
}

const show = (v) => {
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(4)
  if (typeof v === 'string') return JSON.stringify(v)
  try {
    return JSON.stringify(v)
  } catch {
    return String(v)
  }
}

export const assert = {
  ok(v, msg = 'expected truthy') {
    if (!v) fail(msg, `got ${show(v)}`)
  },
  notOk(v, msg = 'expected falsy') {
    if (v) fail(msg, `got ${show(v)}`)
  },
  equal(a, b, msg = 'values differ') {
    if (!Object.is(a, b)) fail(msg, `${show(a)} !== ${show(b)}`)
  },
  deepEqual(a, b, msg = 'structures differ') {
    const [x, y] = [JSON.stringify(a), JSON.stringify(b)]
    if (x !== y) fail(msg, `${x} !== ${y}`)
  },
  close(a, b, eps = 1e-6, msg = 'not close enough') {
    if (!(Math.abs(a - b) <= eps)) fail(msg, `|${show(a)} - ${show(b)}| > ${eps}`)
  },
  lt(a, b, msg = 'expected a < b') {
    if (!(a < b)) fail(msg, `${show(a)} >= ${show(b)}`)
  },
  lte(a, b, msg = 'expected a <= b') {
    if (!(a <= b)) fail(msg, `${show(a)} > ${show(b)}`)
  },
  gte(a, b, msg = 'expected a >= b') {
    if (!(a >= b)) fail(msg, `${show(a)} < ${show(b)}`)
  },
  gt(a, b, msg = 'expected a > b') {
    if (!(a > b)) fail(msg, `${show(a)} <= ${show(b)}`)
  },
  inRange(v, lo, hi, msg = 'out of range') {
    if (!(v >= lo && v <= hi)) fail(msg, `${show(v)} not in [${lo}, ${hi}]`)
  },
  match(str, re, msg = 'pattern did not match') {
    if (!re.test(str)) fail(msg, `${show(str)} !~ ${re}`)
  },
  async rejectsNot(fn, msg = 'expected not to throw') {
    try {
      await fn()
    } catch (e) {
      fail(msg, String(e && e.message ? e.message : e))
    }
  },
}

/** Minimal call-recording stub. */
export function spy(impl) {
  const f = (...args) => {
    f.calls.push(args)
    return impl ? impl(...args) : undefined
  }
  f.calls = []
  f.count = () => f.calls.length
  return f
}

export const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()))
export const delay = (ms) => new Promise((r) => setTimeout(r, ms))

const esc = (s) =>
  String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])

export async function runAll() {
  const out = document.querySelector('#out')
  const machine = []
  let passed = 0
  let failed = 0

  for (const s of suites) {
    const block = document.createElement('section')
    block.className = 'suite'
    block.innerHTML = `<h2>${esc(s.name)}</h2>`

    for (const t of s.tests) {
      const row = document.createElement('div')
      try {
        await t.fn()
        passed++
        row.className = 'pass'
        row.textContent = `PASS  ${t.name}`
      } catch (e) {
        failed++
        const why = e instanceof AssertionError ? e.message : `${e.name}: ${e.message}`
        row.className = 'fail'
        row.textContent = `FAIL  ${t.name} :: ${why}`
        machine.push(`FAIL ${s.name} > ${t.name} :: ${why}`)
        if (!(e instanceof AssertionError) && e.stack) {
          machine.push(`     ${String(e.stack).split('\n')[1] || ''}`.trimEnd())
        }
      }
      block.appendChild(row)
    }
    out.appendChild(block)
  }

  const total = passed + failed
  const summary = `KIDBORED-RESULT total=${total} passed=${passed} failed=${failed}`
  machine.unshift(summary)

  const text = machine.join('\n')
  document.querySelector('#machine').textContent = text

  // Report back to the CLI runner. Harmless 404 when opened in a plain
  // browser, which is why the rejection is swallowed.
  fetch('/__results', { method: 'POST', body: text }).catch(() => {})
  const banner = document.querySelector('#summary')
  banner.textContent = failed === 0 ? `All ${total} tests passed` : `${failed} of ${total} failed`
  banner.className = failed === 0 ? 'ok' : 'bad'
  document.title = summary
}
