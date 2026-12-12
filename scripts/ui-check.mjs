// Headless Chrome UI check for the local map, driven over CDP. Fallback when Playwright MCP is locked.
// Usage: start `npm run dev`, then run `node scripts/ui-check.mjs .playwright-mcp [width] [height]`.
// Set NO_SHARE=1 to remove navigator.share and test the clipboard path.
// Uses the installed Google Chrome and a throwaway profile. Prints a JSON report and writes PNGs to the out dir.
import { spawn } from 'node:child_process'
import { writeFileSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const [, , outDir, width = '390', height = '844'] = process.argv
const BASE = 'http://localhost:5173'
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
const profile = mkdtempSync(join(tmpdir(), 'cdp-prof-'))
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9333', `--user-data-dir=${profile}`,
  `--window-size=${width},${height}`, '--no-first-run', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function target() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch('http://127.0.0.1:9333/json')).json()
      const page = list.find((t) => t.type === 'page')
      if (page) return page.webSocketDebuggerUrl
    } catch { /* Chrome not up yet; retry */ }
    await sleep(200)
  }
  throw new Error('no CDP target')
}

const ws = new WebSocket(await target())
await new Promise((r) => ws.addEventListener('open', r, { once: true }))
let id = 0
const pending = new Map()
const errors = []
ws.addEventListener('message', (ev) => {
  const m = JSON.parse(ev.data)
  if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return }
  if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '))
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text)
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(`[log] ${m.params.entry.text} ${m.params.entry.url ?? ''}`)
})
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const evaluate = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value
const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(join(outDir, name), Buffer.from(r.result.data, 'base64')) }

await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable')
await send('Emulation.setDeviceMetricsOverride', { width: +width, height: +height, deviceScaleFactor: 2, mobile: true })
await send('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'], origin: BASE }).catch(() => {})
const report = {}

await send('Page.navigate', { url: BASE })
await sleep(300); await shot(`e-${width}-300ms.png`)
await sleep(1700); await shot(`e-${width}-2s.png`)
await sleep(2000)
report.pinCount = await evaluate(`document.querySelectorAll('.maplibregl-marker button').length`)
report.pulsing = await evaluate(`[...document.querySelectorAll('.maplibregl-marker *')].filter(e => getComputedStyle(e).animationName.includes('flyer-pulse')).length`)
report.boostedScaled = await evaluate(`[...document.querySelectorAll('.maplibregl-marker button')].filter(b => /scale\\(1\\.2|scale: 1\\.2|1\\.25/.test(b.getAttribute('style') || '')).length`)
report.outerElTransformAnim = await evaluate(`[...document.querySelectorAll('.maplibregl-marker')].filter(e => getComputedStyle(e).animationName !== 'none').length`)
await shot(`e-${width}-4s.png`)

// Click the first pin, check the card.
const firstTitle = await evaluate(`(() => { const b = document.querySelector('.maplibregl-marker button'); b.click(); return b.getAttribute('aria-label') })()`)
await sleep(900)
report.firstTitle = firstTitle
report.cardText = await evaluate(`document.body.innerText.includes(${JSON.stringify(firstTitle)}) && document.body.innerText.includes('min walk') && document.body.innerText.includes('Share')`)
report.urlAfterSelect = await evaluate('location.search')
await shot(`e-${width}-card.png`)
report.hasShare = await evaluate(`typeof navigator.share`)
if (process.env.NO_SHARE) await evaluate(`Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); 'ok'`)
const rect = await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Share'); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })()`)
for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x: rect.x, y: rect.y, button: 'left', clickCount: 1 })
await sleep(1200)
report.toastAfterShare = await evaluate(`document.body.innerText.match(/Link copied|Couldn't share/)?.[0] ?? null`)
await shot(`e-${width}-share.png`)
report.clipboard = await evaluate(`navigator.clipboard.readText().catch(e => 'ERR ' + e.message)`)

// Valid deep link must open the card without an "ended" toast.
const sel = report.urlAfterSelect
await send('Page.navigate', { url: BASE + sel }); await sleep(2500)
report.deepValidCard = await evaluate(`document.body.innerText.includes(${JSON.stringify(firstTitle)}) && document.body.innerText.includes('min walk')`)
report.deepValidFalseToast = await evaluate(`/has ended|just ended/.test(document.body.innerText)`)

await send('Page.navigate', { url: BASE + '/?flyer=bogus' }); await sleep(2500)
report.deepBogusToast = await evaluate(`document.body.innerText.includes('That flyer has ended')`)
report.deepBogusUrlCleared = await evaluate('location.search')
await shot(`e-${width}-bogus.png`)

report.consoleErrors = errors
console.log(JSON.stringify(report, null, 2))
ws.close(); chrome.kill()
