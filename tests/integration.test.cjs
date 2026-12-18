const test = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs')
const read = (n) => fs.readFileSync('Sada/' + n + '.js', 'utf8')
const event = { addListener() {} },
  noop = async () => {},
  url = 'https://example.org/watch'
function harness() {
  const state = { activated_1: 'https://example.org' },
    list = [1, 2, 3].map((id) => ({
      id,
      url,
      active: id === 1,
      title: 'Tab ' + id,
      mutedInfo: { muted: id === 3 },
      audible: true,
      groupId: 9,
    }))
  const storage = {
    get: async (k) => (k ? { [k]: state[k] } : state),
    set: async (v) => Object.assign(state, v),
    remove: async (k) => delete state[k],
  }
  const chrome = {
    storage: { local: storage, session: storage, onChanged: event },
    action: { setBadgeText: noop, setBadgeBackgroundColor: noop },
    tabs: {
      get: async (id) => list[id - 1],
      update: async (id, o) => {
        list[id - 1].mutedInfo = { muted: o.muted, extensionId: 'sada' }
      },
      query: async () => list,
      onUpdated: event,
      onRemoved: event,
      onActivated: event,
    },
    alarms: {
      onAlarm: {
        addListener(fn) {
          this.handle = fn
        },
      },
      clear: noop,
      create: noop,
    },
    runtime: {
      id: 'sada',
      getURL: (s) => 'chrome-extension://sada/' + s,
      onMessage: event,
      onInstalled: event,
      onStartup: event,
      getContexts: async () => [],
      sendMessage: async () => ({ value: 'Active' }),
    },
    scripting: {
      executeScript: async (args) => {
        if (args.files) return []
        if (args.func.name === 'matchOutput')
          return [{ documentId: 'x', frameId: 0, result: await args.func(args.args[0], []) }]
        return [{ documentId: 'x', result: { ok: 1, bad: 0 } }]
      },
    },
    tabCapture: {
      getCapturedTabs: async () => [],
      getMediaStreamId: async () => {
        throw Error('Permission denied')
      },
    },
    commands: { onCommand: event, getAll: async () => [] },
  }
  const vmc = vm.createContext({ chrome, URL, importScripts() {}, console })
  const api = vm.runInContext(read('core') + ';' + read('worker') + ';({dispatch,navigate})', vmc)
  return {
    chrome,
    state,
    list,
    power: (off) => api.dispatch({ op: 'power', off }, {}),
    call: (op, id = 1, c) => api.dispatch({ op, id, c }, {}),
    nav: api.navigate,
  }
}
test('direct route persists, reset removes it', async () => {
  const h = harness()
  assert.equal((await h.call('route', 1, { mode: 'Direct' })).status, 'Active')
  await h.call('reset')
  assert.equal(h.state.tab_1, undefined)
})
test('denied capture never shows Active', async () => {
  const h = harness()
  assert.equal((await h.call('route', 1, { volume: 110 })).status, 'Activation')
})
test('missing site permission protects private output', async () => {
  const h = harness()
  const result = await h.call('route', 1, {
    mode: 'Direct',
    private: true,
    outputs: [{ id: 'usb', name: 'usb' }],
  })
  assert.equal(result.status, 'Activation')
  assert.ok(h.list[0].mutedInfo.muted)
  await h.call('reset')
  assert.equal(h.list[0].mutedInfo.muted, false)
})
test('solo restores only previously unmuted tabs', async () => {
  const h = harness()
  await h.call('solo')
  assert.equal(h.list[1].mutedInfo.muted, true)
  await h.call('solo')
  assert.deepEqual(
    h.list.map((t) => t.mutedInfo.muted),
    [false, false, true],
  )
})
test('new origin cancels old route', async () => {
  const h = harness()
  await h.call('route', 1, { mode: 'Direct' })
  h.list[0].url = 'https://other.example.org'
  await h.nav(1)
  assert.ok(!h.state.tab_1)
})
test('group application', async () => {
  const h = harness()
  await h.call('group', 1, { mode: 'Direct' })
  assert.equal(h.state.tab_2.status, 'Active')
})
for (const page of ['popup', 'panel', 'settings'])
  test('render ' + page + ' in Arabic and English', async () => {
    for (const lang of ['ar', 'en']) {
      const h = harness()
      h.state.lang = lang
      class Element {
        constructor() {
          this.style = { removeProperty() {}, setProperty() {} }
          this.dataset = {}
          this.children = []
        }
        append(e) {
          this.children.push(e)
          this.lastChild = e
          this.firstChild = this.children[0]
        }
        add() {}
        replaceChildren() {
          this.children = []
        }
        querySelector() {
          return null
        }
      }
      const nodes = { main: new Element(), aside: new Element(), nav: new Element() }
      const doc = {
        documentElement: new Element(),
        body: { className: page },
        createElement: () => new Element(),
        querySelector: (s) => nodes[s],
      }
      const vmc = vm.createContext({
        chrome: h.chrome,
        document: doc,
        URL,
        matchMedia: () => ({ matches: false }),
        navigator: { mediaDevices: { ...event, addEventListener() {}, enumerateDevices: async () => [] } },
        Option: class {},
        setInterval() {},
      })
      await vm.runInContext(read('core') + ';' + read('ui') + ';draw()', vmc)
      assert.equal(doc.documentElement.lang, lang)
      assert.ok(nodes.main.children.length)
      assert.ok(!nodes.aside.textContent)
    }
  })
test('audio graph with two virtual outputs, loss, privacy, reconnect and cleanup', async () => {
  class Param {
    setTargetAtTime(v) {
      this.value = v
    }
  }
  class Node {
    constructor() {
      for (const k of [
        'gain',
        'threshold',
        'knee',
        'attack',
        'release',
        'ratio',
        'frequency',
        'Q',
        'delayTime',
      ])
        this[k] = new Param()
    }
    connect(n) {
      return n
    }
    disconnect() {}
    get stream() {
      return { getTracks: () => [] }
    }
  }
  const track = {
      stop() {
        this.stopped = true
      },
    },
    stream = { getTracks: () => [track], getAudioTracks: () => [track] }
  class AudioContext {
    resume() {}
    close() {
      this.closed = true
    }
  }
  for (const k of [
    'Gain',
    'Delay',
    'BiquadFilter',
    'DynamicsCompressor',
    'Analyser',
    'MediaStreamDestination',
    'MediaStreamSource',
    'ChannelMerger',
    'ChannelSplitter',
    'WaveShaper',
  ])
    AudioContext.prototype['create' + k] = () => new Node()
  let outputs = ['a', 'b']
  const ctx = {
    AudioContext,
    Audio: class {
      setSinkId(id) {
        this.sinkId = id
      }
      play() {}
      pause() {}
    },
    setInterval() {},
    clearInterval() {},
    clearTimeout,
    chrome: { runtime: { onMessage: event, sendMessage: noop } },
    navigator: {
      mediaDevices: {
        addEventListener(_, fn) {
          this.change = fn
        },
        getUserMedia: async () => stream,
        enumerateDevices: async () => outputs.map((deviceId) => ({ kind: 'audiooutput', deviceId })),
      },
    },
  }
  const a = vm.runInNewContext(
    read('core') + ';' + read('audio') + ';({start,update,close,config,queue,level})',
    ctx,
  )
  const s = await a.start(1, 'test'),
    c = a.config({
      outputs: [
        { id: 'a', delay: 200 },
        { id: 'b', gain: 50 },
      ],
      private: true,
      swap: true,
    })
  assert.equal(await a.update(1, s, c), 'Active')
  assert.equal(s.branches.size, 2)
  assert.equal(s.branches.get('a').delay.delayTime.value, 0.2)
  assert.equal(s.branches.get('b').gain.gain.value, 0.5)
  const md = ctx.navigator.mediaDevices,
    enumerate = md.enumerateDevices
  let go
  md.enumerateDevices = () => new Promise((r) => (go = r))
  md.change()
  await new Promise((r) => setImmediate(r))
  assert.equal(s.vol.gain.value, 0)
  for (const b of s.branches.values()) {
    assert.equal(b.el.muted, true)
    assert.equal(b.gain.gain.value, 0)
  }
  a.level(s)
  assert.equal(s.vol.gain.value, 0)
  md.enumerateDevices = enumerate
  md.change()
  outputs = ['b']
  go([
    { kind: 'audiooutput', deviceId: 'a' },
    { kind: 'audiooutput', deviceId: 'b' },
  ])
  await a.queue(1, async () => {})
  assert.equal(s.vol.gain.value, 0)
  outputs = ['b']
  assert.equal(await a.update(1, s, c), 'Disconnected')
  assert.equal(s.branches.size, 0)
  outputs = ['a', 'b']
  await a.update(1, s, c)
  assert.equal(s.branches.size, 2)
  assert.equal(await a.update(1, s, a.config({ private: true })), 'ChooseDevice')
  outputs = []
  c.private = false
  assert.equal(await a.update(1, s, c), 'Disconnected')
  assert.ok(!track.stopped)
  outputs = ['a', 'b']
  md.change()
  await a.queue(1, async () => {})
  assert.equal(s.branches.size, 2)
  assert.equal(s.blocked, false)
  await a.close(1)
  assert.ok(track.stopped && s.ac.closed)
})

test('power drains routes and solo, preserves user mute and blocks until resumed', async () => {
  const h = harness()
  h.state.rules = { 'https://example.org': { mode: 'Direct' } }
  await h.call('group', 1, { mode: 'Direct' })
  await h.call('solo')
  await h.power(true)
  assert.equal(h.state.paused, true)
  assert.equal(h.state.solo, undefined)
  assert.deepEqual(
    h.list.map((t) => t.mutedInfo.muted),
    [false, false, true],
  )
  await h.nav(1)
  assert.ok(!Object.keys(h.state).some((k) => k.startsWith('tab_')))
  await assert.rejects(h.call('route', 1, {}), /off/)
  await h.power(false)
  await h.call('route', 1, { mode: 'Direct' })
  assert.equal(h.state.tab_1.status, 'Active')
})
test('system reset bypasses a saved rule on reload, without deleting it', async () => {
  const h = harness()
  h.state.rules = { 'https://example.org': { mode: 'Direct' } }
  await h.nav(1)
  assert.ok(h.state.tab_1)
  await h.call('reset')
  await h.nav(1)
  assert.equal(h.state.tab_1, undefined)
  h.list[0].url = 'https://another.example'
  await h.nav(1)
  h.list[0].url = url
  await h.nav(1)
  assert.ok(h.state.tab_1)
})
test('power releases extension-only mute without an active route', async () => {
  const h = harness()
  await h.call('mute', 2)
  await h.power(true)
  assert.deepEqual(
    h.list.map((t) => t.mutedInfo.muted),
    [false, false, true],
  )
})
test('manual automatic output supports a radio page without DOM media or injection', async () => {
  const h = harness(),
    ops = []
  h.chrome.tabCapture.getMediaStreamId = async () => 'token'
  h.chrome.runtime.getContexts = async () => [{}]
  h.chrome.runtime.sendMessage = async (m) => {
    ops.push(m.op)
    return { value: 'Active' }
  }
  let injections = 0
  h.chrome.scripting.executeScript = async () => {
    injections++
    throw Error('forbidden')
  }
  const r = await h.call('route', 1, { outputs: [{ id: 'usb' }] })
  assert.equal(r.engine, 'Advanced')
  assert.equal(r.status, 'Active')
  assert.equal(injections, 0)
  await h.call('reset')
  assert.ok(ops.includes('close'))
  assert.ok(!h.state.tab_1)
})
test('global stop queues behind a pending capture and releases it', async () => {
  const h = harness(),
    ops = []
  let resume, started
  const ready = new Promise((r) => (started = r))
  h.chrome.tabCapture.getMediaStreamId = () =>
    new Promise((r) => {
      resume = r
      started()
    })
  h.chrome.runtime.getContexts = async () => [{}]
  h.chrome.runtime.sendMessage = async (m) => {
    ops.push(m.op)
    return { value: 'Active' }
  }
  const pending = h.call('route', 1, { volume: 150 })
  await ready
  const off = h.power(true)
  resume('token')
  await Promise.all([pending, off])
  assert.ok(ops.indexOf('close') > ops.indexOf('route'))
  assert.ok(ops.includes('stopAll'))
  assert.equal(h.state.tab_1, undefined)
})
test('power closes idle audio document and lets an export finish', async () => {
  for (const idle of [true, false]) {
    const h = harness()
    let closed = false
    h.chrome.runtime.getContexts = async () => [{}]
    h.chrome.runtime.sendMessage = async () => ({ value: idle })
    h.chrome.offscreen = {
      closeDocument: async () => {
        closed = true
      },
    }
    await h.power(true)
    assert.equal(closed, idle)
  }
})

test('cold panel capture asks for activation before calling Chrome', async () => {
  const h = harness()
  let calls = 0
  h.chrome.tabCapture.getMediaStreamId = async () => {
    calls++
  }
  assert.equal((await h.call('route', 2, { volume: 130 })).status, 'Activation')
  assert.equal(calls, 0)
})
test('missing direct cleanup result is reported', async () => {
  const h = harness()
  await h.call('route', 1, { mode: 'Direct' })
  h.chrome.scripting.executeScript = async () => []
  await assert.rejects(h.call('reset'), /incomplete/)
})
test('cleared alarm cannot mute an active output', async () => {
  const h = harness()
  await h.call('route', 1, { mode: 'Direct' })
  h.chrome.alarms.onAlarm.handle({ name: 'sleep1' })
  await new Promise((r) => setImmediate(r))
  assert.equal(h.list[0].mutedInfo.muted, false)
})
test('scheduled alarm mutes on expiry', async () => {
  const h = harness()
  await h.call('route', 1, { mode: 'Direct' })
  h.state.tab_1.until = Date.now() - 1
  h.chrome.alarms.onAlarm.handle({ name: 'sleep1' })
  await new Promise((r) => setImmediate(r))
  assert.ok(h.list[0].mutedInfo.muted)
})
test('meeting rule ducks other advanced streams', async () => {
  const h = harness(),
    messages = []
  h.list[1].url = 'https://meet.example.org/'
  h.state.meetings = { 'https://meet.example.org': 'open' }
  h.chrome.runtime.getContexts = async () => [{}]
  h.chrome.runtime.sendMessage = async (m) => {
    messages.push(m)
    return { value: 'Active' }
  }
  h.chrome.tabCapture.getMediaStreamId = async () => 'token'
  await h.call('route', 1, { volume: 130, duck: 15 })
  assert.equal(messages.find((x) => x.op === 'factor').value, 0.15)
})
test('remembering a site is opt-in', async () => {
  const h = harness()
  await h.call('route', 1, { mode: 'Direct' })
  assert.equal(h.state.remembered, undefined)
  h.state.remembered = { 'https://example.org': { id: 'other' } }
  await h.call('route', 1, { mode: 'Direct' })
  assert.equal(h.state.remembered['https://example.org'].id, 'default')
})
test('recording save tab opens even after global stop', async () => {
  const h = harness()
  let url
  h.chrome.tabs.create = async (t) => (url = t.url)
  await h.power(true)
  const ctx = vm.createContext({ chrome: h.chrome, URL, importScripts() {}, console })
  await vm.runInContext(
    read('core') + ';' + read('worker') + ';dispatch({op:"recordEnd",key:"test",id:1},{})',
    ctx,
  )
  assert.match(url, /save.html#test/)
})

test('private mode rejects system aliases before capture', async () => {
  const h = harness()
  for (const id of ['default', 'communications']) {
    const result = await h.call('route', 1, { outputs: [{ id }], private: true })
    assert.equal(result.status, 'ChooseDevice')
    assert.ok(h.list[0].mutedInfo.muted)
  }
  await h.call('reset')
  assert.equal(h.list[0].mutedInfo.muted, false)
})
test('manual retry after opening the target can start capture', async () => {
  const h = harness()
  h.chrome.tabCapture.getMediaStreamId = async () => 'token'
  h.chrome.runtime.getContexts = async () => [{}]
  h.state.activated_1 = undefined
  assert.equal((await h.call('route', 1, { volume: 150 })).status, 'Activation')
  h.state.activated_1 = 'https://example.org'
  assert.equal((await h.call('route', 1, { volume: 150 })).status, 'Active')
})
test('recording falls back to native audio MIME', () => {
  class MediaRecorder {
    static isTypeSupported(t) {
      return t === 'audio/mp4'
    }
    constructor(stream, opts) {
      this.mimeType = opts.mimeType
    }
  }
  const fn = vm.runInNewContext(read('core') + ';' + read('audio') + ';makeRecorder', {
    MediaRecorder,
    chrome: { runtime: { onMessage: event } },
    navigator: { mediaDevices: { addEventListener() {} } },
  })
  assert.equal(fn({}).mimeType, 'audio/mp4')
})
test('previous and next favorites wrap', async () => {
  const h = harness()
  h.chrome.runtime.getContexts = async () => [{}]
  h.chrome.tabCapture.getMediaStreamId = async () => 'token'
  h.state.favorites = [{ id: 'a' }, { id: 'b' }]
  assert.equal((await h.call('previous')).c.outputs[0].id, 'b')
  assert.equal((await h.call('next')).c.outputs[0].id, 'a')
})
test('only save page can request a temporary recording URL', () => {
  let onMessage
  const runtime = {
    getURL: (s) => 'chrome-extension://test/' + s,
    onMessage: {
      addListener(fn) {
        onMessage = fn
      },
    },
  }
  vm.runInNewContext(read('core') + ';' + read('audio') + ';files.set("test",{url:"blob:example"})', {
    chrome: { runtime },
    navigator: { mediaDevices: { addEventListener() {} } },
  })
  const m = { to: 'audio', op: 'export', key: 'test' }
  let response
  onMessage(m, { url: 'https://example.org' }, (v) => (response = v))
  assert.equal(response, undefined)
  onMessage(m, { url: runtime.getURL('save.html') + '#test' }, (v) => (response = v))
  assert.equal(response.value.url, 'blob:example')
})
