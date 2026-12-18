const { chromium } = require('playwright')
const fs = require('node:fs'),
  path = require('node:path'),
  http = require('node:http'),
  os = require('node:os'),
  assert = require('node:assert/strict')
async function main() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'sada-test-'))
  const ext = path.join(base, 'extension')
  fs.cpSync('Sada', ext, { recursive: true })
  const manifest = require('../Sada/manifest.json')
  manifest.host_permissions = ['http://127.0.0.1/*']
  fs.writeFileSync(path.join(ext, 'manifest.json'), JSON.stringify(manifest))
  const server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html')
    res.end(
      '<html><title>Test</title><video></video><script>window.__sada2=()=>{throw Error("main world called")}</script></html>',
    )
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  let ctx
  try {
    ctx = await chromium.launchPersistentContext(path.join(base, 'profile'), {
      headless: true,
      channel: 'chromium',
      executablePath: process.env.SADA_BROWSER || undefined,
      args: [
        '--disable-extensions-except=' + ext,
        '--load-extension=' + ext,
        '--autoplay-policy=no-user-gesture-required',
        '--mute-audio',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
      ],
    })
    ctx.setDefaultTimeout(7500)
    const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker'))
    const root =
      new URL(sw.url()).origin === 'null'
        ? sw.url().replace(/worker\.js$/, '')
        : new URL(sw.url()).origin + '/'
    console.log('Worker ready', root)
    const errors = []
    ctx.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)))
    const site = await ctx.newPage()
    await site.goto('http://127.0.0.1:' + server.address().port)
    const tab = await sw.evaluate(async () => (await chrome.tabs.query({ url: 'http://127.0.0.1/*' }))[0].id)
    const page = await ctx.newPage()
    for (const v of ['popup', 'settings', 'panel']) {
      await page.goto(root + v + '.html')
      await page.waitForSelector('main > *')
      if (v !== 'settings') {
        await site.bringToFront()
        await page.evaluate(() => draw())
        await page.waitForSelector('.device')
      }
      console.log(
        v,
        await page
          .locator('main')
          .innerText()
          .then((s) => s.slice(0, 55)),
      )
    }
    const call = (op, c) =>
      page.evaluate(({ op, c, id }) => chrome.runtime.sendMessage({ op, c, id }), { op, c, id: tab })
    const direct = await call('route', { mode: 'Direct' })
    console.log('Direct', direct)
    assert.equal(direct.value?.status, 'Active')
    assert.ok(!(await call('reset')).error)
    const audio = await ctx.newPage()
    await audio.goto(root + 'audio.html')
    const level = await audio.evaluate(async () => {
      const ac = new AudioContext(),
        bus = ac.createMediaStreamDestination(),
        osc = ac.createOscillator()
      osc.connect(bus)
      osc.start()
      await ac.resume()
      navigator.mediaDevices.getUserMedia = async () => bus.stream
      const s = await start(77, 'test')
      await update(
        77,
        s,
        config({ compress: true, mono: true, volume: 125, normalize: true, eq: [1, 2, 3], delay: 20 }),
      )
      await new Promise((r) => setTimeout(r, 750))
      return s.level
    })
    console.log('Audio level', level)
    assert.ok(level > 0)
    for (let i = 0; i < 2; i++) {
      const ready = ctx.waitForEvent('page')
      await audio.evaluate(async () => {
        const s = sessions.get(77)
        record(77, s)
        await new Promise((r) => setTimeout(r, 1100))
        record(77, s)
      })
      const save = await ready
      await save.waitForSelector('#save:visible')
      const [download] = await Promise.all([save.waitForEvent('download'), save.click('#save')])
      const bytes = fs.statSync(await download.path()).size
      console.log('Recording', i + 1, bytes)
      assert.ok(bytes > 1000)
      await save.click('#discard')
      await save.close()
    }
    await audio.evaluate(() => close(77))
    await page.goto(
      'file:///' +
        path
          .resolve('outputs/Sada-UI-' + manifest.version + '.html')
          .replaceAll('\\', '/')
          .replace(/^\//, ''),
    )
    await page.waitForSelector('.device')
    await page.locator('.launch').first().click()
    await page.locator('.picker > button').first().click()
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.pick-menu:visible').count(), 0)
    await page.locator('summary').first().click()
    await page.getByText('حفظ باسم', { exact: true }).click()
    await page.locator('dialog input').fill('Demo')
    await page.keyboard.press('Enter')
    await page.getByText('Demo', { exact: true }).waitFor()
    await page.keyboard.press('Escape')
    await page.locator('.device').first().click()
    await page.getByText('تراجع عن إعادة الصوت للنظام').click()
    await page.locator('.device[data-selected="yes"]').waitFor()
    assert.deepEqual(errors, [])
    console.log('Browser tests passed')
  } finally {
    await ctx?.close()
    server.close()
  }
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
