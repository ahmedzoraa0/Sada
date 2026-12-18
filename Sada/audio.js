const sessions = new Map(),
  queue = serial()
const report = (id, status) => chrome.runtime.sendMessage({ op: 'report', id, status }).catch(() => {})
const clocks = new WeakMap()
function ramp(p, v, t = 0.025) {
  const now = clocks.get(p)?.currentTime || 0
  p.cancelScheduledValues?.(now)
  p.setTargetAtTime(v, now, t)
}
async function start(id, token) {
  const stream = await deadline(
    navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: token } },
      video: false,
    }),
    5000,
    (late) => late.getTracks().forEach((t) => t.stop()),
  )
  let ac
  try {
    ac = new AudioContext()
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
  const s = { ac, stream, branches: new Map(), factor: 1, level: 0, epoch: 0, blocked: true }
  sessions.set(id, s)
  stream.getAudioTracks()[0].onended = () =>
    queue(id, async () => {
      if (sessions.get(id) === s) {
        await close(id)
        report(id, 'Ended')
      }
    })
  await deadline(ac.resume())
  let last = ac.createMediaStreamSource(stream)
  s.filters = bands.map((hz) => {
    const f = ac.createBiquadFilter()
    f.type = 'peaking'
    f.frequency.value = hz
    f.Q.value = 1.35
    last = last.connect(f)
    return f
  })
  s.comp = last.connect(ac.createDynamicsCompressor())
  s.measure = s.comp.connect(ac.createAnalyser())
  s.auto = s.measure.connect(ac.createGain())
  const bus = s.auto.connect(ac.createGain())
  bus.channelCountMode = 'explicit'
  bus.channelCount = 2
  const split = bus.connect(ac.createChannelSplitter(2)),
    merge = ac.createChannelMerger(2)
  s.matrix = [0, 1, 2, 3].map((i) => {
    const g = ac.createGain()
    split.connect(g, i % 2)
    g.connect(merge, 0, i >> 1)
    return g
  })
  s.vol = merge.connect(ac.createGain())
  s.vol.gain.value = 0
  const limit = s.vol.connect(ac.createDynamicsCompressor())
  Object.assign(limit.threshold, { value: -2 })
  limit.knee.value = 0
  limit.ratio.value = 20
  limit.attack.value = 0.002
  limit.release.value = 0.09
  const clip = limit.connect(ac.createWaveShaper())
  clip.curve = Float32Array.of(-0.98, 0, 0.98)
  s.meter = clip.connect(ac.createAnalyser())
  s.meter.fftSize = 512
  for (const param of [
    s.vol.gain,
    s.auto.gain,
    ...s.matrix.map((n) => n.gain),
    ...s.filters.map((f) => f.gain),
  ])
    clocks.set(param, ac)
  const data = new Float32Array(512),
    spectrum = new Uint8Array(256)
  s.timer = setInterval(() => {
    s.meter.getFloatTimeDomainData(data)
    s.level = Math.max(...data.map(Math.abs))
    s.meter.getByteFrequencyData(spectrum)
    s.bins = Array.from({ length: 16 }, (_, i) => spectrum[Math.round(1.44 ** i) - 1] / 255)
    if (s.c?.normalize) {
      s.measure.getFloatTimeDomainData(data)
      const rms = Math.sqrt(data.reduce((a, v) => a + v * v, 0) / 512)
      if (rms > 0.003) ramp(s.auto.gain, clamp(0.14 / rms, 0.25, 3), 0.5)
    }
  }, 100)
  return s
}
function branchClose(b) {
  b.el.pause()
  b.el.srcObject = null
  b.input.disconnect(b.delay)
  b.delay.disconnect()
  b.gain.disconnect()
  b.dest.stream.getTracks().forEach((t) => t.stop())
}
function silence(s) {
  s.blocked = true
  const now = s.ac.currentTime || 0
  for (const b of s.branches.values()) b.el.muted = true
  for (const p of [s.vol?.gain, ...Array.from(s.branches.values(), (b) => b.gain.gain)]) {
    if (!p) continue
    p.cancelScheduledValues?.(now)
    if (p.setValueAtTime) p.setValueAtTime(0, now)
    else p.value = 0
  }
}
function level(s, time) {
  if (!s.blocked && s.branches.size) ramp(s.vol.gain, (s.c.volume * s.factor) / 100, time)
}
function retry(id, s, status) {
  if (s.retry) clearTimeout(s.retry)
  s.retry = null
  if (['Disconnected', 'Partial'].includes(status) && typeof setTimeout === 'function')
    s.retry = setTimeout(() => recheck(id, s), 10000)
  return status
}
async function update(id, s, c) {
  const epoch = s.epoch
  if (c.private || s.c?.private) silence(s)
  s.c = c
  s.filters.forEach((f, i) => ramp(f.gain, c.eq[i]))
  s.comp.threshold.value = c.compress ? -25 : 0
  s.comp.ratio.value = c.compress ? 5 : 1
  if (!c.normalize) ramp(s.auto.gain, 1)
  const pan = c.balance / 100
  s.matrix.forEach((g, i) =>
    ramp(
      g.gain,
      (c.mono ? 0.5 : Number((i === 1 || i === 2) === c.swap)) *
        (i < 2 ? 1 - Math.max(pan, 0) : 1 + Math.min(pan, 0)),
    ),
  )
  if (c.private && c.outputs.some((o) => ['default', 'communications'].includes(o.id))) {
    for (const b of s.branches.values()) branchClose(b)
    s.branches.clear()
    return retry(id, s, 'ChooseDevice')
  }
  const available = c.outputs.every((o) => o.id === 'default')
    ? []
    : await deadline(navigator.mediaDevices.enumerateDevices())
  if (epoch !== s.epoch) return 'Disconnected'
  const exists = (o) =>
    o.id === 'default' || available.some((d) => d.kind === 'audiooutput' && d.deviceId === o.id)
  const wanted = c.outputs.filter(exists)
  const missing = wanted.length !== c.outputs.length
  if (missing && c.private) wanted.length = 0
  if (!wanted.length && !c.private && c.backup && exists(c.backup))
    wanted.push({ ...defaultOut, ...c.backup })
  for (const [key, b] of s.branches)
    if (!wanted.some((o) => o.id === key) || b.el.sinkId !== (key === 'default' ? '' : key)) {
      branchClose(b)
      s.branches.delete(key)
    }
  for (const o of wanted) {
    let b = s.branches.get(o.id)
    if (!b) {
      const el = new Audio(),
        dest = s.ac.createMediaStreamDestination()
      el.muted = true
      const delay = s.meter.connect(s.ac.createDelay(3.1)),
        gain = delay.connect(s.ac.createGain())
      gain.connect(dest)
      gain.gain.value = 0
      clocks.set(gain.gain, s.ac)
      clocks.set(delay.delayTime, s.ac)
      b = { el, dest, delay, gain, input: s.meter }
      try {
        const sink = o.id === 'default' ? '' : o.id
        if (el.sinkId !== sink) await deadline(el.setSinkId(sink))
        if (el.sinkId !== sink) throw Error('Output verification failed')
        el.srcObject = dest.stream
        await deadline(el.play())
        s.branches.set(o.id, b)
      } catch (e) {
        branchClose(b)
        throw e
      }
    }
    ramp(b.delay.delayTime, (c.delay + o.delay) / 1000)
  }
  if (epoch !== s.epoch || !wanted.length) {
    silence(s)
    return retry(id, s, 'Disconnected')
  }
  for (const o of wanted) {
    if (s.branches.get(o.id).el.sinkId !== (o.id === 'default' ? '' : o.id)) {
      silence(s)
      return retry(id, s, 'Disconnected')
    }
  }
  for (const o of wanted) {
    const b = s.branches.get(o.id)
    ramp(b.gain.gain, o.gain / 100)
    b.el.muted = false
  }
  s.blocked = false
  level(s)
  return retry(id, s, missing ? 'Partial' : 'Active')
}
async function close(id) {
  const s = sessions.get(id)
  if (!s) return
  silence(s)
  if (s.retry) clearTimeout(s.retry)
  sessions.delete(id)
  clearInterval(s.timer)
  if (s.rec?.state === 'recording') s.rec.stop()
  for (const b of s.branches.values()) branchClose(b)
  s.stream.getTracks().forEach((t) => t.stop())
  await Promise.resolve(deadline(s.ac.close())).catch(() => {})
}
const files = new Map()
let exporting = 0
function discard(key) {
  const file = files.get(key)
  if (!file) return
  clearTimeout(file.timer)
  URL.revokeObjectURL(file.url)
  files.delete(key)
  exporting--
  chrome.runtime.sendMessage({ op: 'idle' }).catch(() => {})
}
function makeRecorder(stream) {
  for (const mimeType of ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4']) {
    try {
      if (MediaRecorder.isTypeSupported(mimeType)) return new MediaRecorder(stream, { mimeType })
    } catch {}
  }
  return new MediaRecorder(stream)
}
function record(id, s) {
  if (s.rec?.state === 'recording') {
    s.rec.stop()
    return false
  }
  const r = (s.rec = makeRecorder(s.stream)),
    parts = [],
    started = Date.now()
  s.started = started
  s.bytes = 0
  r.ondataavailable = (e) => {
    if (e.data.size) {
      parts.push(e.data)
      if (s.rec === r) s.bytes += e.data.size
    }
  }
  r.onstop = () => {
    clearTimeout(stop)
    const key = crypto.randomUUID(),
      type = r.mimeType || parts[0]?.type || 'audio/webm'
    const blob = new Blob(parts, { type }),
      ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
    parts.length = 0
    files.set(key, {
      url: URL.createObjectURL(blob),
      name: 'Sada-' + started + '.' + ext,
      size: blob.size,
      duration: Date.now() - started,
      timer: setTimeout(() => discard(key), 1800000),
    })
    if (s.rec === r) s.rec = null
    chrome.runtime.sendMessage({ op: 'recordEnd', key, id, started }).catch(() => {})
  }
  r.start(1000)
  exporting++
  const stop = setTimeout(() => {
    if (r.state === 'recording') r.stop()
  }, 1800000)
  return true
}
function recheck(id, s) {
  return queue(id, async () => {
    if (sessions.get(id) !== s || !s.c) return
    try {
      report(id, await update(id, s, s.c))
    } catch {
      silence(s)
      report(id, retry(id, s, 'Disconnected'))
    }
  })
}
navigator.mediaDevices.addEventListener('devicechange', () => {
  for (const [id, s] of sessions) {
    s.epoch++
    silence(s)
    recheck(id, s)
  }
  chrome.runtime.sendMessage({ op: 'devices' }).catch(() => {})
})
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (m.to !== 'audio') return
  const { id, op } = m
  if (op === 'idle') {
    reply({ value: !exporting && !sessions.size })
    return
  }
  if (op === 'export' || op === 'discard') {
    if (from.url?.split('#')[0] !== chrome.runtime.getURL('save.html')) return
    const file = files.get(m.key)
    if (op === 'discard') discard(m.key)
    reply({ value: file && { url: file.url, name: file.name, size: file.size, duration: file.duration } })
    return
  }
  if (op === 'stopAll') {
    Promise.all([...sessions.keys()].map((k) => queue(k, () => close(k)))).then(
      () => reply({ value: !exporting && !sessions.size }),
      (e) => reply({ error: e.message }),
    )
    return true
  }
  if (op === 'meters') {
    reply(
      Object.fromEntries(
        [...sessions].map(([k, s]) => [
          k,
          {
            started: s.started,
            bytes: s.bytes,
            level: s.level,
            bins: s.bins,
            recording: s.rec?.state === 'recording',
            latency: s.ac.baseLatency,
          },
        ]),
      ),
    )
    return
  }
  queue(id, async () => {
    let s = sessions.get(id)
    if (op === 'close') return close(id)
    if (op === 'route') {
      if (!s && !m.token) throw Error('Open Sada on this tab')
      try {
        s = s || (await start(id, m.token))
        return await update(id, s, m.c)
      } catch (e) {
        if (s?.c) {
          silence(s)
          return retry(id, s, 'Disconnected')
        }
        await close(id)
        throw e
      }
    }
    if (!s) throw Error('Inactive')
    if (op === 'record') return record(id, s)
    if (op === 'factor') {
      s.factor = m.value
      level(s, m.seconds || s.c.ramp / 3000)
    }
  }).then(
    (value) => reply({ value }),
    (e) => reply({ error: e.message }),
  )
  return true
})
