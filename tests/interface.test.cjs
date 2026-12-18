const { test } = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs')
const read = (f) => fs.readFileSync('Sada/' + f + '.js', 'utf8')
class Element {
  constructor(tag) {
    this.tag = tag
    this.dataset = {}
    this.children = []
    this.style = { setProperty() {}, removeProperty() {} }
  }
  append(e) {
    this.children.push(e)
  }
  replaceChildren() {
    this.children = []
  }
  prepend(s) {
    this.textContent = s + this.textContent
  }
  all() {
    return [this, ...this.children.flatMap((x) => x.all())]
  }
  cls(c) {
    return this.all().filter((x) => x.className === c)
  }
  text(t) {
    return this.all().find((x) => x.textContent === t)
  }
}
async function ui(lang = 'en') {
  const document = {
    body: { className: 'popup' },
    documentElement: new Element(),
    querySelector(k) {
      return this[k]
    },
  }
  for (const k of ['main', 'nav', 'aside']) document[k] = new Element(k)
  const calls = []
  const chrome = {
    runtime: {
      sendMessage: async (m) => {
        calls.push(m)
        return { value: { status: 'Active', c: m.c } }
      },
    },
    storage: {
      session: { get: async () => ({}) },
      local: { get: async () => ({ lang }) },
      onChanged: { addListener() {} },
    },
    tabs: {
      query: async () => [
        { id: 1, title: 'Audio', url: 'https://example.org/', mutedInfo: { muted: false } },
      ],
    },
  }
  document.createElement = (k) => new Element(k)
  const navigator = {
    mediaDevices: {
      addEventListener() {},
      enumerateDevices: async () =>
        ['default', 'headphones', 'speaker', 'screen'].map((deviceId) => ({
          kind: 'audiooutput',
          deviceId,
          label: deviceId,
        })),
    },
  }
  await vm.runInNewContext(read('core') + ';' + read('ui') + ';draw()', {
    document,
    chrome,
    navigator,
    URL,
    setInterval() {},
    setTimeout,
    clearTimeout,
  })
  return { main: document.main, calls, document }
}
for (const lang of ['ar', 'en'])
  test('output first, independent theme, fold and instant switch ' + lang, async () => {
    const { main, calls, document } = await ui(lang)
    assert.equal(document.documentElement.className, 'dark')
    assert.equal(main.cls('devices')[0].hidden, false)
    assert.equal(main.cls('device').length, 4)
    assert.equal(main.cls('slider').length, 1)
    assert.equal(main.cls('actions').length, 0)
    assert.equal(main.text('Apply'), undefined)
    assert.equal(main.text('تطبيق'), undefined)
    const fold = main.cls('fold')[0]
    await fold.onclick()
    assert.equal(main.cls('devices')[0].hidden, true)
    await fold.onclick()
    assert.equal(main.cls('devices')[0].hidden, false)
    await main.cls('device')[1].onclick()
    assert.equal(calls.length, 1)
    assert.equal(calls[0].c.outputs[0].id, 'headphones')
    assert.equal(main.cls('device')[1].dataset.selected, 'yes')
  })
test('studio preset, manual bands and toggles send automatically', async () => {
  const { main, calls } = await ui()
  await main.cls('launch')[0].onclick()
  assert.equal(main.cls('devices').length, 0)
  assert.equal(main.cls('bands')[0].children.length, 10)
  await main.text('Music').onclick()
  assert.equal(calls.at(-1).c.eq[0], 3)
  const range = main.cls('bands')[0].children[1].children[1]
  range.value = 7
  range.oninput()
  await range.onchange()
  assert.equal(calls.at(-1).c.eq[1], 7)
  const mono = main.cls('toggle')[2].children[0]
  mono.checked = true
  await mono.onchange()
  assert.equal(calls.at(-1).c.mono, true)
  await main.text('← Back').onclick()
  assert.equal(main.cls('device').length, 4)
})
test('tools separate, privacy and multi-output commit without Apply', async () => {
  const { main, calls } = await ui()
  await main.cls('launch')[1].onclick()
  assert.ok(main.text('Solo'))
  assert.ok(main.text('Mute'))
  assert.ok(main.text('Switch'))
  await main.cls('launch')[3].onclick()
  const privacy = main.cls('toggle')[0].children[0]
  privacy.checked = true
  await privacy.onchange()
  assert.equal(calls.at(-1).c.private, true)
  await main.text('← Back').onclick()
  await main.cls('launch')[0].onclick()
  await main.text('＋ headphones').onclick()
  assert.equal(calls.at(-1).c.outputs.length, 2)
  await main.text('Remove').onclick()
  assert.equal(calls.at(-1).c.outputs.length, 1)
})
test('slider drag coalesces consecutive inputs', async () => {
  const { main, calls } = await ui()
  const s = main.cls('slider')[0].children[1]
  for (let i = 10; i <= 60; i++) {
    s.value = i
    s.oninput()
  }
  await new Promise((r) => setTimeout(r, 160))
  assert.equal(calls.length, 1)
  assert.equal(calls[0].c.volume, 60)
})

test('volume reset restores 100 and preserves device', async () => {
  const { main, calls } = await ui()
  await main.cls('device')[2].onclick()
  const volume = main.cls('slider')[0].children[1]
  volume.value = 300
  await volume.onchange()
  await main.cls('reset')[0].onclick()
  assert.equal(calls.at(-1).c.volume, 100)
  assert.equal(calls.at(-1).c.outputs[0].id, 'speaker')
})
test('individual and all band reset preserve mono and volume', async () => {
  const { main, calls } = await ui()
  const volume = main.cls('slider')[0].children[1]
  volume.value = 120
  await volume.onchange()
  await main.cls('launch')[0].onclick()
  await main.text('Music').onclick()
  const mono = main.cls('toggle')[2].children[0]
  mono.checked = true
  await mono.onchange()
  await main.cls('reset')[0].onclick()
  assert.equal(calls.at(-1).c.eq[0], 0)
  assert.equal(calls.at(-1).c.eq[1], 3)
  await main.cls('flat')[0].onclick()
  const c = calls.at(-1).c
  assert.ok(c.eq.every((v) => v === 0))
  assert.equal(c.volume, 120)
  assert.ok(c.mono)
})
test('movie and night can be auditioned in place without solo', async () => {
  const { main, calls } = await ui()
  await main.cls('launch')[1].onclick()
  await main.cls('launch')[1].onclick()
  const movie = main.text('Movie')
  await movie.onclick()
  assert.equal(main.text('Movie'), movie)
  assert.equal(movie.ariaPressed, 'true')
  await main.text('Night').onclick()
  assert.equal(main.text('Night').ariaPressed, 'true')
  assert.equal(movie.ariaPressed, 'false')
  await main.cls('restore')[0].onclick()
  assert.equal(calls.at(-1).c.mode, 'Auto')
  assert.ok(calls.every((m) => m.op === 'route'))
})
test('no site microphone requests or mic calls on load', async () => {
  const { main, calls } = await ui()
  assert.equal(calls.length, 0)
  assert.ok(!main.text('Allow site microphone for device names'))
  assert.equal((read('ui').match(/getUserMedia/g) || []).length, 1)
  assert.ok(!read('direct').includes('getUserMedia'))
  assert.ok(!read('worker').includes('getUserMedia'))
})

test('default cancels a queued slider update instead of restarting the route', async () => {
  const { main, calls } = await ui()
  const range = main.cls('slider')[0].children[1]
  range.value = 200
  range.oninput()
  await main.cls('device')[0].onclick()
  await new Promise((r) => setTimeout(r, 150))
  assert.deepEqual(
    calls.map((m) => m.op),
    ['reset'],
  )
})
test('compact English toolbar has Arabic glyph, gear, mixer and power', async () => {
  const { document, calls } = await ui()
  const nav = document.nav
  assert.ok(nav.text('ع'))
  assert.ok(nav.cls('gear')[0])
  assert.ok(nav.cls('mixer')[0])
  await nav.cls('power')[0].onclick()
  assert.equal(calls.at(-1).op, 'power')
  assert.equal(calls.at(-1).off, true)
})
test('standalone demo can navigate and power down without browser APIs', async () => {
  const html = fs.readFileSync(
    'outputs/Sada-UI-' + require('../Sada/manifest.json').version + '.html',
    'utf8',
  )
  const document = {
    body: { className: 'popup' },
    documentElement: new Element(),
    querySelector(k) {
      return this[k]
    },
    createElement: (k) => new Element(k),
  }
  for (const k of ['main', 'nav', 'aside']) document[k] = new Element(k)
  const code = html.split('<script>')[1].split('</script>')[0]
  vm.runInNewContext(code, { document, URL, setInterval() {}, setTimeout, clearTimeout })
  await new Promise((r) => setImmediate(r))
  assert.equal(document.main.cls('device').length, 5)
  await document.nav.cls('gear')[0].onclick()
  assert.equal(document.body.className, 'settings')
  await document.nav.cls('back')[0].onclick()
  await document.nav.cls('power')[0].onclick()
  assert.ok(document.main.text('صدى متوقف'))
  await document.nav.cls('power')[0].onclick()
  assert.equal(document.main.cls('device').length, 5)
})
