const bands = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
const presets = {
  Flat: bands.map(() => 0),
  Music: [3, 3, 2, 0, -1, 0, 1, 2, 3, 2],
  Cinema: [5, 4, 2, 0, -2, 1, 2, 3, 1, 1],
  Gaming: [2, 1, 0, -2, 0, 2, 4, 3, 2, 0],
  Podcast: [-8, -5, -2, 0, 1, 3, 3, 1, 0, -2],
  Lectures: [-10, -7, -4, -1, 0, 2, 4, 2, 0, -3],
  Night: [-6, -5, -4, -2, 0, 1, 1, 0, -2, -4],
  Bass: [6, 6, 5, 3, 1, 0, 0, 0, 0, 0],
  Headphones: [2, 1, 0, -1, 0, 1, 1, 0, -1, 1],
  Speech: [-9, -6, -3, -1, 1, 3, 5, 2, -1, -3],
}
const clamp = (x, min, max, d = 0) => (Number.isFinite(+x) ? Math.max(min, Math.min(max, +x)) : d)
const defaultOut = { id: 'default', name: 'System', gain: 100, delay: 0 }
function config(x = {}) {
  const outputs = []
  for (const o of x.outputs || []) {
    if (!o || typeof o.id !== 'string' || !o.id || outputs.some((a) => a.id === o.id)) continue
    outputs.push({
      id: o.id,
      name: String(o.name || '').slice(0, 250),
      gain: clamp(o.gain, 0, 100, 100),
      delay: clamp(o.delay, 0, 1500),
    })
  }
  return {
    outputs: outputs.length ? outputs : [{ ...defaultOut }],
    mode: ['Direct', 'Advanced'].includes(x.mode) ? x.mode : 'Auto',
    volume: clamp(x.volume, 0, 300, 100),
    balance: clamp(x.balance, -100, 100),
    delay: clamp(x.delay, 0, 1500),
    eq: bands.map((_, i) => clamp(x.eq?.[i], -12, 12)),
    mono: !!x.mono,
    swap: !!x.swap,
    compress: !!x.compress,
    normalize: !!x.normalize,
    private: !!x.private,
    background: clamp(x.background, 0, 100, 100),
    priority: !!x.priority,
    duck: clamp(x.duck, 0, 100, 30),
    ramp: clamp(x.ramp, 20, 3000, 250),
    backup: x.backup?.id ? { id: String(x.backup.id), name: String(x.backup.name) } : null,
  }
}
function needsDSP(c) {
  return (
    c.outputs.length > 1 ||
    c.outputs[0].gain !== 100 ||
    c.outputs[0].delay ||
    c.volume !== 100 ||
    c.eq.some(Boolean) ||
    c.mono ||
    c.swap ||
    c.balance ||
    c.delay ||
    c.compress ||
    c.normalize ||
    c.background !== 100
  )
}
function serial() {
  const jobs = new Map()
  return (key, fn) => {
    const p = (jobs.get(key) || Promise.resolve()).catch(() => {}).then(fn)
    jobs.set(key, p)
    const clean = () => {
      if (jobs.get(key) === p) jobs.delete(key)
    }
    p.then(clean, clean)
    return p
  }
}
function origin(url) {
  try {
    const u = new URL(url)
    if (['https:', 'http:'].includes(u.protocol)) return u.origin
  } catch {}
  return ''
}
function attenuation(c, active, ducked) {
  return (active ? 1 : c.background / 100) * (ducked && !c.priority ? c.duck / 100 : 1)
}
async function matchOutput(d, devices) {
  try {
    if (!devices) devices = d.id === 'default' ? [] : await navigator.mediaDevices.enumerateDevices()
    return { sink: resolveDevice() }
  } catch (e) {
    return {
      error: e.message,
      media: typeof document !== 'undefined' && !!document.querySelector('audio,video'),
    }
  }
  function resolveDevice() {
    if (d.id === 'default') return ''
    if (d.id === 'communications' && devices.some((a) => a.deviceId === d.id)) return d.id
    const label = (s) =>
      s
        .trim()
        .toLowerCase()
        .replace(/^(default|communications)\s*-\s*/, '')
    const choices = devices.filter(
      (a) => a.kind === 'audiooutput' && a.label && !['default', 'communications'].includes(a.deviceId),
    )
    if (!choices.length) throw Error('Permission')
    const found = choices.filter((a) => label(a.label) === label(d.name))
    if (found.length !== 1) throw Error(found.length ? 'Ambiguous' : 'Disconnected')
    return found[0].deviceId
  }
}

function deadline(task, ms = 3200, late) {
  if (typeof setTimeout !== 'function') return task
  let timer,
    expired = false
  const work = Promise.resolve(task).then((v) => {
    if (expired) late?.(v)
    return v
  })
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      expired = true
      reject(Error('Audio timeout'))
    }, ms)
  })
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer))
}
