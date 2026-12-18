const $ = (s) => document.querySelector(s)
let page = document.body.className
const {
  tabs,
  storage: { local, session },
} = chrome
let prefs,
  ar,
  devices = [],
  active,
  meters = {},
  stamp = 0
const tr = (a, b) => (ar ? a : b)
function node(parent, tag, text, cls) {
  const e = document.createElement(tag)
  if (text != null) e.textContent = text
  if (cls) e.className = cls
  parent.append(e)
  return e
}
const row = (p) => node(p, 'div', '', 'row')
function section(p, title, fold = false) {
  const e = node(p, fold ? 'details' : 'section')
  node(e, fold ? 'summary' : 'h2', title)
  return e
}
function ask(message, initial) {
  return new Promise((resolve) => {
    const modal = node(document.body, 'dialog')
    const content = node(modal, 'section')
    node(content, 'h3', message)
    const field = initial === undefined ? null : node(content, 'input')
    if (field) {
      field.value = initial
      field.maxLength = 90
      field.ariaLabel = message
    }
    const actions = row(content)
    function done(value) {
      modal.close()
      modal.remove()
      resolve(value)
    }
    button(actions, tr('إلغاء', 'Cancel'), () => done(null))
    button(actions, tr('تأكيد', 'Confirm'), () => done(field ? field.value.trim() : true), 'ok')
    if (field)
      field.onkeydown = (e) => {
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault()
          done(field.value.trim())
        }
      }
    modal.oncancel = (e) => {
      e.preventDefault()
      done(null)
    }
    modal.showModal()
    field?.focus()
  })
}
function notice(text) {
  $('aside').textContent = text || ''
}
async function run(fn) {
  try {
    await fn()
  } catch (e) {
    notice(explain(e.message))
  }
}
function button(p, text, fn, cls) {
  const b = node(p, 'button', text, cls)
  b.onclick = () =>
    run(async () => {
      b.disabled = cls !== 'device'
      try {
        await fn()
      } finally {
        b.disabled = false
      }
    })
  return b
}
let pickerId = 0,
  opened
function closePicker(focus = false) {
  if (!opened) return
  const { menu, trigger } = opened
  opened = null
  menu.hidden = true
  trigger.ariaExpanded = 'false'
  if (focus) trigger.focus?.()
}
for (const name of ['pointerdown', 'focusin'])
  document.addEventListener?.(name, (e) => {
    if (opened && !opened.box.contains(e.target)) closePicker()
  })
function pick(p, items, value, change, title) {
  const box = node(p, 'div', '', 'picker')
  const trigger = button(box, '', () => {
    const reveal = menu.hidden
    closePicker()
    if (reveal) {
      opened = { box, trigger, menu }
      menu.hidden = false
      trigger.ariaExpanded = 'true'
    }
  })
  trigger.ariaLabel = title || items.find((a) => a[0] === value)?.[1] || items[0][1]
  trigger.ariaExpanded = 'false'
  const menu = node(box, 'div', '', 'pick-menu')
  menu.hidden = true
  menu.id = 'options-' + ++pickerId
  menu.role = 'group'
  menu.ariaLabel = trigger.ariaLabel
  trigger.setAttribute?.('aria-controls', menu.id)
  box.onkeydown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    if (menu.hidden) trigger.click()
    const i = buttons.indexOf(e.target)
    buttons[
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? buttons.length - 1
          : i < 0
            ? 0
            : (i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
    ].focus()
  }
  const buttons = items.map(([id, name]) =>
    button(menu, name, async () => {
      select(id)
      closePicker(true)
      await change(id)
    }),
  )
  function select(id) {
    trigger.textContent = (items.find((a) => a[0] === id) || items[0])[1] + '  ▾'
    trigger.ariaLabel = trigger.textContent
    buttons.forEach((b, i) => (b.ariaPressed = String(items[i][0] === id)))
  }
  select(value)
  return select
}
function slider(p, name, obj, key, max, min = 0, suffix = '%', fn, muted = false) {
  const l = node(p, 'div', '', 'slider')
  node(l, 'bdi', name)
  const s = node(l, 'input'),
    o = node(l, 'output')
  s.type = 'range'
  s.min = min
  s.max = max
  s.value = obj[key]
  s.ariaLabel = name
  function paint() {
    obj[key] = +s.value
    o.value = s.value + suffix
    s.style.setProperty('--progress', ((+s.value - min) * 100) / (max - min) + '%')
    s.ariaValueText = o.value
    if (key === 'volume') {
      s.className = 'wave'
      wave(s, +s.value, muted)
    }
  }
  paint()
  s.oninput = () => {
    paint()
    fn?.(true)
  }
  s.onchange = () => {
    paint()
    return fn?.(false)
  }
  const base =
    { glow: 60, depth: 55, speed: 100, volume: 100, gain: 100, background: 100, ramp: 250, duck: 30 }[key] ??
    0
  const reset = button(
    l,
    '↺',
    () => {
      if (motion())
        reset.animate?.([{ transform: 'rotate(0)' }, { transform: 'rotate(-360deg)' }], { duration: 320 })
      s.value = base
      return s.onchange()
    },
    'reset',
  )
  reset.title = reset.ariaLabel = tr('استعادة ', 'Reset ') + name + ' · ' + base + suffix
  s.ondblclick = reset.onclick
  return s
}
function check(p, name, obj, key, fn) {
  const l = node(p, 'label', '', 'toggle'),
    i = node(l, 'input')
  i.type = 'checkbox'
  i.checked = obj[key]
  i.onchange = () => {
    obj[key] = i.checked
    return fn?.()
  }
  node(l, 'span', name)
  return i
}

async function send(op, id, extra = {}) {
  const res = await chrome.runtime.sendMessage({ op, id, ...extra })
  if (res?.error) throw Error(res.error)
  return res?.value
}
const label = (d) =>
  prefs.names?.[d.id] ||
  (d.name || d.id) + (devices.filter((o) => o.name === d.name).length > 1 ? ' · ' + d.id.slice(-5) : '')
const options = () =>
  devices.map((d) => [d.id, (prefs.favorites?.some((f) => f.id === d.id) ? '★ ' : '') + label(d)])
const device = (id) => ({ ...defaultOut, ...devices.find((d) => d.id === id) })
async function persist(data) {
  await local.set(data)
  await draw()
}
async function permission() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false })
    stream.getTracks().forEach((track) => track.stop())
    await draw()
  } catch {
    notice(
      tr(
        'يمكنك الاستمرار بالمخارج المتاحة دون الميكروفون.',
        'You can keep using available outputs without microphone access.',
      ),
    )
  }
}
function deviceAccess(p, choose) {
  const picker = navigator.mediaDevices.selectAudioOutput
  if (typeof picker === 'function') {
    button(
      p,
      tr('اختيار سماعة من المتصفح', 'Choose another output'),
      async () => {
        try {
          const out = await picker.call(navigator.mediaDevices)
          if (out?.deviceId && choose)
            await choose({ id: out.deviceId, name: out.label || tr('مخرج مختار', 'Selected output') })
          await draw()
        } catch (e) {
          if (!['NotAllowedError', 'AbortError'].includes(e.name)) throw e
        }
      },
      'access-btn',
    )
  }
  if (page !== 'settings') {
    if (!picker)
      button(
        p,
        tr('سماعات مش ظاهرة؟', 'Missing outputs?'),
        () => chrome.runtime.openOptionsPage(),
        'access-btn',
      )
    return
  }
  node(
    p,
    'p',
    tr(
      'لو المتصفح أخفى بعض السماعات، تقدر تسمح لصدى باستخدام الميكروفون لإظهار الأسماء. صدى يوقفه فوراً دون تسجيل. الإذن اختياري وقد يظل محفوظاً للإضافة.',
      'Only if devices are hidden, allow microphone access for Sada to reveal names. The stream stops immediately, without recording. The optional permission may persist.',
    ),
  )
  button(p, tr('السماح لصدَى بالميكروفون لإظهار الأجهزة', 'Allow microphone to reveal devices'), permission)
}
async function test(o) {
  if (chrome.demo) return notice(tr('معاينة بدون صوت', 'Silent demo'))
  const a = new AudioContext()
  try {
    await a.setSinkId(o.id === 'default' ? '' : o.id)
    await a.resume()
    const osc = a.createOscillator(),
      g = a.createGain()
    osc.connect(g).connect(a.destination)
    g.gain.value = 0.045
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.55)
    osc.start()
    await new Promise((r) => setTimeout(r, 580))
  } finally {
    await a.close()
  }
}
function validEQ(eq) {
  return Array.isArray(eq) && eq.length === 10 && eq.every((n) => Number.isFinite(n) && Math.abs(n) <= 12)
}
function effects(e, c, change, id) {
  const eq = node(e, 'div', '', 'equalizer')
  const titles = [
    'مسطح',
    'موسيقى',
    'سينما',
    'ألعاب',
    'بودكاست',
    'محاضرات',
    'ليلي',
    'جهير',
    'سماعات',
    'وضوح الكلام',
  ]
  const preset = Object.keys(presets).find((k) => presets[k].every((v, i) => c.eq[i] === v)) || 'Custom'
  const select = pick(
    eq,
    [['Custom', tr('مخصص', 'Custom')], ...Object.keys(presets).map((v, i) => [v, tr(titles[i], v)])],
    preset,
    (v) => {
      if (presets[v]) {
        c.eq = [...presets[v]]
        c.compress = ['Night', 'Speech', 'Lectures'].includes(v)
        compression.checked = c.compress
        sliders()
        return change()
      }
    },
  )
  const top = node(eq, 'div', '', 'eq-head')
  node(top, 'span', tr('الترددات', 'Equalizer'))
  button(
    top,
    tr('↺ تصفير الكل', '↺ Reset all'),
    () => {
      c.eq = [...presets.Flat]
      select('Flat')
      sliders()
      return change()
    },
    'flat',
  )
  const bars = node(eq, 'div', '', 'bands')
  function sliders() {
    bars.replaceChildren()
    bands.forEach((f, i) =>
      slider(bars, (f >= 1000 ? f / 1000 + 'k' : f) + ' Hz', c.eq, i, 12, -12, ' dB', (drag) => {
        select(c.eq.every((v) => v === 0) ? 'Flat' : 'Custom')
        return change(drag)
      }),
    )
  }
  sliders()
  const custom = section(e, tr('إعداداتي للترددات', 'My EQ presets'), true)
  const library = node(custom, 'div')
  async function saveEQ(entries) {
    await local.set({ equalizers: entries })
    prefs.equalizers = entries
    listEQ()
  }
  function use(eq) {
    if (!validEQ(eq)) throw Error('Invalid file')
    c.eq = eq.slice()
    select('Custom')
    sliders()
    return change()
  }
  function listEQ() {
    library.replaceChildren()
    for (const [name, eq] of Object.entries(prefs.equalizers || {})) {
      const line = row(library)
      button(line, name, () => use(eq))
      button(line, tr('حذف', 'Delete'), () => {
        const entries = { ...prefs.equalizers }
        delete entries[name]
        return saveEQ(entries)
      })
    }
  }
  listEQ()
  const actions = row(custom)
  button(actions, tr('حفظ باسم', 'Save as'), async () => {
    const name = await ask(tr('اسم إعداد الترددات', 'EQ preset name'), '')
    if (name) await saveEQ({ ...prefs.equalizers, [name]: c.eq.slice() })
  })
  button(actions, tr('تصدير', 'Export'), () => {
    const a = document.createElement('a')
    a.download = 'Sada-EQ.json'
    a.href = URL.createObjectURL(new Blob([JSON.stringify({ eq: c.eq })], { type: 'application/json' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  })
  const file = node(custom, 'input')
  file.type = 'file'
  file.accept = '.json'
  file.hidden = true
  button(actions, tr('استيراد', 'Import'), () => file.click())
  file.onchange = () =>
    run(async () => {
      const [f] = file.files
      file.value = ''
      if (!f || f.size > 16384) throw Error('Invalid file')
      await use(JSON.parse(await f.text()).eq)
    })
  const meter = node(e, 'canvas')
  meter.ariaLabel = tr('طيف الصوت', 'Spectrum')
  meter.width = 320
  meter.height = 30
  meter.dataset.id = id
  const flags = node(e, 'div', '', 'flags')
  const compression = check(flags, tr('ضغط المدى الديناميكي', 'Compressor'), c, 'compress', change)
  check(flags, tr('تسوية تلقائية', 'Auto level'), c, 'normalize', change)
  check(flags, tr('صوت أحادي', 'Mono'), c, 'mono', change)
  check(flags, tr('تبديل القنوات', 'Swap channels'), c, 'swap', change)
  slider(e, tr('التوازن', 'Balance'), c, 'balance', 100, -100, '%', change)
  slider(e, tr('التأخير', 'Delay'), c, 'delay', 1500, 0, ' ms', change)
}

const stateText = {
  Active: 'نشط',
  Disconnected: 'غير متصل',
  Partial: 'توجيه جزئي',
  Waiting: 'انتظار الصوت',
  Permission: 'التوجيه المباشر غير متاح',
  Failed: 'فشل الاتصال',
  Ambiguous: 'أسماء متطابقة',
  Ended: 'انتهى الالتقاط',
}
function explain(msg = '') {
  if (msg === 'Activation' || /invoked|activeTab|needs-activation|Open Sada/i.test(msg))
    return tr('افتح صدى من التبويب ثم أعد المحاولة', 'Open Sada on this tab and retry')
  if (msg === 'ChooseDevice')
    return tr('اختر جهازًا محددًا لقفل الخصوصية', 'Choose a physical output for privacy')
  if (msg === 'Disconnected') return tr('انقطع المخرج · إعادة اتصال', 'Disconnected · Reconnecting')
  if (stateText[msg]) return tr(stateText[msg], msg)
  if (/reset incomplete/i.test(msg)) return tr('حدّث التبويب وأعد الإيقاف', 'Reload the tab and retry reset')
  if (/permission|denied|notallowed|access/i.test(msg))
    return tr('تحقق من إذن الموقع أو الجهاز', 'Check site or device access')
  if (/timeout/i.test(msg)) return tr('انتهت مهلة الاتصال', 'Connection timed out')
  if (/file|JSON|token/i.test(msg)) return tr('ملف غير صالح', 'Invalid file')
  if (/recording first/i.test(msg)) return tr('أوقف التسجيل أولًا', 'Stop recording first')
  if (/Advanced/.test(msg)) return tr('اختر الوضع التلقائي أو المتقدم', 'Select Auto or Advanced')
  if (/restricted/i.test(msg)) return tr('صفحة محمية', 'Restricted page')
  if (/off/i.test(msg)) return tr('صدى متوقف', 'Sada is off')
  if (/route first/i.test(msg)) return tr('اختر مخرج الصوت أولًا', 'Select an output first')
  if (/tab changed/i.test(msg)) return tr('تغيّر التبويب', 'Tab changed')
  return tr('تعذر تنفيذ الطلب. أعد فتح صدى.', 'Could not complete this action. Reopen Sada.')
}
function clock(ms) {
  const n = Math.max(0, Math.floor(ms / 1000))
  return Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0')
}
const cards = new Map()
let lastViews = new Map()
let locked = false
function symbol(parent, key) {
  const icons = {
    power: 'M12 2v10M6 5a9 9 0 1 0 12 0',
    gear: 'M10 2h4l.8 3 2 .9 2.8-1 2 3.5-2.2 2.2v2.8l2.2 2.2-2 3.5-2.8-1-2 .9-.8 3h-4l-.8-3-2-.9-2.8 1-2-3.5 2.2-2.2v-2.8L2.4 8.4l2-3.5 2.8 1 2-.9zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0',
    mixer: 'M5 3v8m0 6v4M2 14h6m4-11v3m0 6v9M9 9h6m4-6v10m0 6v2m-3-5h6',
    sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
    moon: 'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z',
    reset: 'M3 5v6h6M3 11a9 9 0 1 1 2 7',
    back: 'M20 12H4m6-6-6 6 6 6',

    phones:
      'M3 15v-3a9 9 0 0 1 18 0v3 M3 14a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2z M21 14a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
    speaker: 'M6 3h12v18H6z M12 7h.1 M15 14a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
    display: 'M3 4h18v13H3z M12 17v3 M8 20h8',
    system: 'M3 9h4l5-4v14l-5-4H3z M16 9a5 5 0 0 1 0 6 M19 6a9 9 0 0 1 0 12',
    studio: 'M5 4v7m0 4v5M3 11h4v4H3z M12 4v3m0 4v9M10 7h4v4h-4z M19 4v9m0 4v3M17 13h4v4h-4z',
    tools: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z',
  }
  const img = node(parent, 'img', '', 'glyph')
  img.alt = ''
  img.src =
    'data:image/svg+xml,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="none" stroke="#42f7cd" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="' +
        icons[key] +
        '"/></svg>',
    )
}
function card(t, r, solo, invoked) {
  const id = t.id,
    site = origin(t.url),
    c = config(r?.c)
  const p = node($('main'), 'section', '', 'tab-card')
  p.dataset.tab = id
  const meta = node(p, 'div', '', 'meta')
  const title = node(meta, 'h3', t.title || site)
  title.dir = 'auto'
  title.title = t.title
  const state = node(meta, 'p', '', 'state')
  state.role = 'status'
  const auth = button(
    p,
    tr('جرّب توجيه صوت التبويب دون ميكروفون', 'Try tab audio without microphone'),
    async () => {
      c.mode = 'Advanced'
      await commit()
    },
  )
  const retry = button(
    p,
    page === 'popup'
      ? tr('إعادة المحاولة', 'Retry')
      : tr('انتقل للتبويب وافتح صدى', 'Go to tab and open Sada'),
    async () => {
      if (page === 'popup') return commit()
      await tabs.update(id, { active: true })
      if (t.windowId != null) await chrome.windows.update(t.windowId, { focused: true })
    },
  )
  const view = node(p, 'div', '', 'view')
  let revision = 0,
    busy = false,
    timer,
    screen = 'home',
    collapsed = false
  let choices = [],
    stopButton
  const names = {
    home: tr('مخارج الصوت', 'Audio outputs'),
    studio: tr('استوديو الصوت', 'Audio studio'),
    tools: tr('أدوات التبويب', 'Tab tools'),
    routing: tr('المخارج والمزامنة', 'Outputs & sync'),
    rules: tr('قواعد الموقع والخصوصية', 'Site rules & privacy'),
    profiles: tr('أوضاع التركيز', 'Focus profiles'),
    timer: tr('المؤقت والتسجيل', 'Timer & recording'),
  }
  const outputName = (o) => label(devices.find((d) => d.id === o.id) || o)
  function mark() {
    for (const [d, b] of choices) {
      const selected = c.outputs.some((o) => o.id === d.id)
      b.ariaPressed = String(selected)
      b.dataset.selected = selected
        ? busy
          ? 'pending'
          : r && r.status !== 'Active'
            ? 'waiting'
            : 'yes'
        : 'no'
    }
  }
  function update(a) {
    r = a
    const m = meters[id],
      now = Date.now()
    const text = a
      ? [
          a.rec
            ? '● ' +
              clock(now - (m?.started || a.recordStart || now)) +
              ' · ' +
              ((m?.bytes || 0) / 1048576).toFixed(1) +
              ' MB'
            : '',
          !a.rec || a.status !== 'Active' ? explain(a.status) : '',
          a.until ? '◷ ' + clock(a.until - now + 999) : '',
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    const cold = page === 'panel' && !a && (!invoked || !t.active)
    state.textContent = cold ? tr('للمؤثرات، افتح صدى هنا', 'Open Sada here for effects') : text
    state.title = a?.detail ? explain(a.detail) : text
    retry.hidden = !cold && a?.status !== 'Activation'
    state.dataset.warn = String(!!a && a.status !== 'Active')
    auth.hidden = a?.status !== 'Permission' || a?.engine === 'Advanced'
    if (stopButton) stopButton.hidden = !a?.rec
    mark()
  }
  async function commit() {
    clearTimeout(timer)
    timer = null
    const seq = ++revision
    busy = true
    notice('')
    state.textContent = tr('جاري التوصيل…', 'Connecting…')
    mark()
    try {
      const next = await send('route', id, { c: config(c) })
      if (seq === revision) {
        busy = false
        update(next)
        if (next?.status === 'Failed') notice(explain(next.detail))
      }
      return next
    } catch (e) {
      if (seq === revision) {
        busy = false
        Object.assign(c, config(r?.c))
        update(r)
        show(screen)
      }
      throw e
    }
  }
  function change(drag = false) {
    clearTimeout(timer)
    if (drag) {
      timer = setTimeout(() => run(commit), 110)
      return
    }
    return run(commit)
  }
  function flush() {
    if (timer) return change()
  }
  function cancel() {
    revision++
    clearTimeout(timer)
    timer = null
    busy = false
  }
  async function act(op) {
    if (op === 'reset') cancel()
    else await flush()
    const previous = op === 'reset' && r?.c ? config(r.c) : null
    await send(op, id)
    await draw()
    if (previous) {
      const undo = button($('aside'), tr('تراجع عن إعادة الصوت للنظام', 'Undo system reset'), async () => {
        if (origin((await tabs.get(id)).url) !== site) throw Error('Tab changed')
        await send('route', id, { c: previous })
        await draw()
      })
      setTimeout(() => undo.remove?.(), 8000).unref?.()
    }
  }
  function go(parent, key) {
    const b = button(parent, '', () => show(key), 'launch')
    if (['studio', 'tools'].includes(key)) symbol(b, key)
    node(b, 'span', names[key])
    node(b, 'span', ar ? '‹' : '›', 'chevron')
  }
  function home() {
    const fold = button(
      view,
      '',
      () => {
        collapsed = !collapsed
        list.hidden = collapsed
        fold.ariaExpanded = String(!collapsed)
        arrow.textContent = collapsed ? '⌄' : '⌃'
        heading.textContent = collapsed ? c.outputs.map(outputName).join(' + ') : names.home
      },
      'fold',
    )
    const heading = node(fold, 'span', names.home)
    node(fold, 'span', String(devices.length), 'count')
    const arrow = node(fold, 'span', '⌃', 'arrow')
    const list = node(view, 'div', '', 'devices')
    list.hidden = false
    collapsed = false
    fold.ariaExpanded = 'true'
    list.id = 'devices-' + id
    fold.setAttribute?.('aria-controls', list.id)
    for (const d of devices) {
      const b = button(
        list,
        '',
        async () => {
          if (d.id === 'default') return act('reset')
          const first = c.outputs[0]
          const existing = c.outputs.find((o) => o.id === d.id)
          if (existing) c.outputs = [existing, ...c.outputs.filter((o) => o.id !== d.id)]
          else c.outputs[0] = { ...device(d.id), gain: first.gain, delay: first.delay }
          await commit()
        },
        'device',
      )
      const type =
        d.id === 'default'
          ? 'system'
          : /head|buds|airpod|bluetooth|earphone|communications/i.test(d.name)
            ? 'phones'
            : /hdmi|display|monitor|nvidia/i.test(d.name)
              ? 'display'
              : 'speaker'
      symbol(b, type)
      const copy = node(b, 'span', '', 'device-name')
      const line = node(copy, 'bdi', label(d))
      line.title = label(d)
      if (prefs.favorites?.some((f) => f.id === d.id)) line.prepend('★ ')
      if (d.id === 'default' && d.description) line.title += ' · ' + d.description
      const marker = node(b, 'span', '', 'radio')
      const bars = node(marker, 'span', '', 'meter')
      for (let j = 0; j < 4; j++) node(bars, 'i')
      b.dataset.play = String(t.audible && !t.mutedInfo.muted)
      choices.push([d, b])
    }
    if (locked) {
      const access = node(list, 'div', '', 'access')
      deviceAccess(access, async (output) => {
        if (output.id === 'default') return act('reset')
        c.outputs = [{ ...defaultOut, ...output }]
        await commit()
      })
    }
    if (c.outputs.length > 1)
      node(
        view,
        'small',
        tr('عدة مخارج نشطة. عدّلها من الأدوات.', 'Multiple outputs selected. Edit in Tools.'),
      )
    slider(view, tr('الصوت', 'Volume'), c, 'volume', 300, 0, '%', change, t.mutedInfo.muted)
    const links = node(view, 'div', '', 'links')
    go(links, 'studio')
    go(links, 'tools')
    if (t.mutedInfo.muted)
      button(view, tr('التبويب مكتوم • إلغاء الكتم', 'Tab muted · Unmute'), () => act('mute'))
    stopButton = button(
      view,
      tr('● إيقاف التسجيل وحفظه', '● Stop & save recording'),
      () => r?.rec && act('record'),
      'live',
    )
    stopButton.hidden = !r?.rec
    mark()
  }
  function routing() {
    node(view, 'h3', tr('طريقة التوجيه', 'Routing mode'))
    pick(
      view,
      [
        ['Auto', tr('تلقائي', 'Auto')],
        ['Direct', tr('مباشر', 'Direct')],
        ['Advanced', tr('متقدم', 'Advanced')],
      ],
      c.mode,
      (v) => {
        c.mode = v
        return change()
      },
    )
    node(
      view,
      'small',
      tr(
        'التلقائي قد يلتقط صوت التبويب محلياً للتوجيه والمؤثرات. المباشر يوجّه عناصر الصوت والفيديو المتاحة دون مؤثرات. للمشغلات الخاصة أو لقفل الخصوصية استخدم المتقدم.',
        'Auto can capture tab audio locally for routing and effects. Direct routes accessible media elements without effects. Use Advanced for Web Audio or privacy lock.',
      ),
    )
    c.outputs.forEach((d, i) => {
      const box = section(view, outputName(d))
      slider(box, tr('المستوى', 'Gain'), d, 'gain', 100, 0, '%', change)
      slider(box, tr('المزامنة', 'Sync'), d, 'delay', 1500, 0, ' ms', change)
      const line = row(box)
      button(line, tr('اختبار', 'Test'), () => test(d))
      if (c.outputs.length > 1)
        button(line, tr('إزالة', 'Remove'), async () => {
          c.outputs.splice(i, 1)
          show('routing')
          await change()
        })
    })
    const other = devices.filter((d) => !c.outputs.some((o) => o.id === d.id))
    if (other.length) {
      node(view, 'h3', tr('تشغيل على مخرج إضافي', 'Play on another output too'))
      for (const d of other)
        button(view, '＋ ' + label(d), async () => {
          c.outputs.push(device(d.id))
          show('routing')
          await change()
        })
    }
  }
  function tools() {
    const actions = node(view, 'div', '', 'actions')
    button(actions, tr('تبديل', 'Switch'), () => act('switch'))
    button(actions, t.mutedInfo.muted ? tr('تشغيل', 'Unmute') : tr('كتم', 'Mute'), () => act('mute'))
    button(actions, solo?.id === id ? tr('إنهاء العزل', 'End solo') : tr('عزل', 'Solo'), () => act('solo'))
    for (const key of ['routing', 'profiles', 'timer', 'rules']) go(view, key)
    button(view, tr('إلغاء التوجيه', 'Reset route'), () => act('reset'), 'danger')
  }
  function show(key) {
    flush()
    if (motion())
      view.animate?.(
        [
          { opacity: 0, transform: 'translateY(5px)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 19000 / (prefs.speed || 100) },
      )
    view.dataset.screen = key
    screen = key
    choices = []
    view.replaceChildren()
    view.scrollTop = 0
    if (page === 'popup') $('main').scrollTop = 0
    if (key === 'home') {
      home()
      return
    }
    const bar = node(view, 'div', '', 'bar')
    const back = ['studio', 'tools'].includes(key) ? 'home' : 'tools'
    button(bar, tr('→ رجوع', '← Back'), () => show(back))
    node(bar, 'h2', names[key])
    if (key === 'studio') effects(view, c, change, id)
    if (key === 'tools') tools()
    if (key === 'routing') routing()
    if (key === 'rules') rulesView()
    if (key === 'profiles') profilesView()
    if (key === 'timer') timerView()
  }
  cards.set(id, {
    cancel,
    tick() {
      if (!busy && (r?.until || r?.rec)) update(r)
    },
    recording: () => r?.rec,
    advanced: () => r?.engine === 'Advanced' && r.status === 'Active',
    current: () => screen,
    refresh(a) {
      if (busy || timer) return
      if (JSON.stringify(config(a?.c)) !== JSON.stringify(config(r?.c))) {
        Object.assign(c, config(a?.c))
        r = a
        show(screen)
      }
      update(a)
    },
    flush,
    back() {
      if (screen === 'home') return false
      show(['studio', 'tools'].includes(screen) ? 'home' : 'tools')
      return true
    },
  })
  show(lastViews.get(id) || 'home')
  update(r)

  function rulesView() {
    const rules = view
    check(
      rules,
      tr('اكتم عند فقد المخرج (أفضل جهد)', 'Mute on output loss (best effort)'),
      c,
      'private',
      change,
    )
    node(
      rules,
      'p',
      tr(
        'القفل يستخدم الالتقاط المتقدم ويحتاج جهازًا محددًا.',
        'Privacy lock uses Advanced capture and requires a physical output.',
      ),
    )
    node(rules, 'p', tr('بديل عند الفصل إذا كان قفل الخصوصية متوقفاً', 'Fallback when privacy lock is off'))
    pick(rules, [['', tr('بدون بديل', 'No fallback')], ...options()], c.backup?.id || '', (v) => {
      c.backup = v ? device(v) : null
      return change()
    })
    slider(rules, tr('مستوى الخلفية', 'Background'), c, 'background', 100, 0, '%', change)
    check(rules, tr('أولوية عند التشغيل', 'Priority while audible'), c, 'priority', change)
    slider(rules, tr('عند تشغيل تبويب ذي أولوية', 'Ducked level'), c, 'duck', 100, 0, '%', change)
    slider(rules, tr('مدة الانتقال', 'Transition'), c, 'ramp', 3000, 20, ' ms', change)
    node(
      rules,
      'p',
      tr('الخفض التدريجي للصوت يعمل على التبويبات المتقدمة.', 'Ducking applies to Advanced streams.'),
    )
    button(rules, tr('حفظ إعدادات الموقع', 'Save site rule') + ' · ' + site, async () => {
      const u = new URL(site),
        pattern = u.protocol + '//' + u.hostname + '/*'
      if (!(await chrome.permissions.request({ origins: [pattern] }))) throw Error('Permission denied')
      await local.set({ rules: { ...prefs.rules, [site]: c } })
      await send('sync')
      await commit()
      notice(tr('تم حفظ القاعدة', 'Rule saved'))
    })
    const memory = { enabled: !!prefs.remembered?.[site] }
    check(
      rules,
      tr('تذكّر آخر مخرج لهذا الموقع', 'Remember this site’s last output'),
      memory,
      'enabled',
      () =>
        run(async () => {
          const next = { ...prefs.remembered },
            u = new URL(site),
            pattern = u.protocol + '//' + u.hostname + '/*'
          if (memory.enabled) {
            if (!(await chrome.permissions.request({ origins: [pattern] }))) {
              show('rules')
              throw Error('Permission denied')
            }
            next[site] = c.outputs[0]
          } else {
            delete next[site]
            if (
              ![...Object.keys(next), ...Object.keys(prefs.rules || {})].some(
                (k) => new URL(k).host === u.host,
              )
            )
              await chrome.permissions.remove({ origins: [pattern] })
          }
          prefs.remembered = next
          await local.set({ remembered: next })
        }),
    )
    node(
      rules,
      'p',
      tr('اخفض صوت التبويبات المتقدمة الأخرى أثناء الاجتماع', 'Reduce other Advanced tabs during meetings'),
    )
    pick(
      rules,
      [
        ['', tr('متوقف', 'Off')],
        ['open', tr('عند فتح الموقع', 'When site is open')],
        ['audible', tr('عند صدور صوت من الموقع', 'When site plays audio')],
      ],
      prefs.meetings?.[site] || '',
      async (mode) => {
        const meetings = { ...prefs.meetings }
        if (mode) meetings[site] = mode
        else delete meetings[site]
        prefs.meetings = meetings
        await local.set({ meetings })
        await send('sync')
      },
    )
    if (t.groupId >= 0)
      button(rules, tr('استخدام للمجموعة', 'Route group'), async () => {
        const result = await send('group', id, { c })
        notice(result.map((x) => x.title + ' · ' + explain(x.status)).join('\n'))
      })
  }
  function profilesView() {
    const before = config(c)
    const profiles = node(view, 'div', '', 'profiles')
    const buttons = []
    let trial = 0
    async function audition(b, target) {
      const seq = ++trial
      Object.assign(c, config(target))
      for (const item of buttons) item.ariaPressed = 'false'
      b.dataset.loading = 'true'
      try {
        const result = await commit()
        if (seq === trial && ['Active', 'Partial', 'Waiting'].includes(result?.status)) b.ariaPressed = 'true'
      } finally {
        b.dataset.loading = 'false'
      }
    }
    function option(name, target) {
      const b = button(profiles, name, () => audition(b, target), 'profile')
      buttons.push(b)
      b.ariaPressed = String(JSON.stringify(config(target)) === JSON.stringify(c))
    }
    const modes = [
      ['Work', 'عمل', 'Speech', 65, true],
      ['Study', 'دراسة', 'Lectures', 80, true],
      ['Gaming', 'ألعاب', 'Gaming', 45, false],
      ['Movie', 'فيلم', 'Cinema', 100, true],
      ['Night', 'ليلي', 'Night', 50, false],
      ['Streaming', 'بث', 'Podcast', 100, true],
    ]
    function listProfiles() {
      for (const [k, name, eq, background, priority] of modes) {
        option(tr(name, k), {
          ...before,
          mode: 'Advanced',
          eq: presets[eq],
          background,
          priority,
          compress: ['Night', 'Work', 'Study'].includes(k),
        })
      }
      for (const [name, pr] of Object.entries(prefs.profiles || {})) option(name, pr)
    }
    listProfiles()
    const restore = button(
      view,
      tr('↺ قبل التجربة', '↺ Before preview'),
      () => audition(restore, before),
      'restore',
    )
    buttons.push(restore)
    button(view, tr('حفظ وضع مخصص', 'Save custom'), async () => {
      const name = await ask(tr('اسم الوضع', 'Profile name'), '')
      if (!name) return
      prefs.profiles = { ...prefs.profiles, [name]: config(c) }
      await local.set({ profiles: prefs.profiles })
      profiles.replaceChildren()
      buttons.length = 0
      listProfiles()
      buttons.push(restore)
    })
  }
  function timerView() {
    const more = view
    node(more, 'p', tr('كتم بعد دقائق، بتلاشي في الوضع المتقدم', 'Mute after minutes, fading in Advanced'))
    const minutes = node(more, 'input')
    minutes.type = 'number'
    minutes.min = 1
    minutes.max = 720
    minutes.value = 30
    button(more, tr('ابدأ', 'Start'), async () => {
      if (!r) await commit()
      await send('timer', id, { minutes: +minutes.value })
      await draw()
    })
    button(more, tr('إلغاء', 'Cancel'), () => send('timer', id, { minutes: 0 }).then(draw))
    const rec = r?.rec
    button(
      more,
      rec ? tr('● إيقاف وحفظ', '● Stop & save') : tr('تسجيل صوت التبويب', 'Record tab audio'),
      async () => {
        if (
          !r?.rec &&
          !(await ask(
            tr(
              'تسجيل صوت التبويب الأصلي محلياً حتى 30 دقيقة. تأكد من حقك في التسجيل.',
              'Record original tab audio locally for up to 30 minutes. Confirm you have permission.',
            ),
          ))
        )
          return
        await send('record', id, { c })
        await draw()
      },
      rec ? 'live' : 'danger',
    )
  }
}
function settings(main, states) {
  const general = section(main, tr('المظهر', 'Appearance'))
  pick(
    general,
    [
      ['ar', 'العربية'],
      ['en', 'English'],
    ],
    ar ? 'ar' : 'en',
    (lang) => persist({ lang }),
  )
  pick(
    general,
    [
      ['dark', tr('داكن', 'Dark')],
      ['light', tr('فاتح', 'Light')],
      ['contrast', tr('تباين عالٍ', 'High contrast')],
    ],
    prefs.theme || 'dark',
    (theme) => persist({ theme }),
  )
  const style = {
    glow: prefs.glow ?? 60,
    depth: prefs.depth ?? 55,
    speed: prefs.speed ?? 100,
    motion: prefs.motion !== false,
  }
  const tune = (drag) => {
    Object.assign(prefs, style)
    appearance()
    if (!drag) return local.set(style)
  }
  check(general, tr('الحركة والتفاعل', 'Motion & feedback'), style, 'motion', tune)
  slider(general, tr('الإضاءة', 'Glow'), style, 'glow', 100, 0, '%', tune)
  slider(general, tr('الظل', 'Shadow'), style, 'depth', 100, 0, '%', tune)
  slider(general, tr('السرعة', 'Speed'), style, 'speed', 160, 50, '%', tune)
  const color = node(general, 'input')
  color.type = 'color'
  color.value = prefs.color || '#35ecce'
  color.ariaLabel = 'Accent'
  color.onchange = () => persist({ color: color.value })
  button(general, tr('استعادة اللون', 'Reset accent'), () => persist({ color: null }))
  const ds = section(main, tr('أجهزة الصوت', 'Devices'))
  if (locked) deviceAccess(ds)
  let dragged
  for (const d of devices) {
    const line = row(ds)
    line.draggable = true
    line.ondragstart = () => (dragged = d.id)
    line.ondragover = (e) => e.preventDefault()
    line.ondrop = (e) => {
      e.preventDefault()
      const order = devices.map((x) => x.id)
      if (!order.includes(dragged)) return
      order.splice(order.indexOf(dragged), 1)
      order.splice(order.indexOf(d.id), 0, dragged)
      persist({ order })
    }
    node(line, 'span', label(d))
    const fav = prefs.favorites || [],
      on = fav.some((o) => o.id === d.id)
    button(line, on ? '★' : '☆', () =>
      persist({ favorites: on ? fav.filter((o) => o.id !== d.id) : [...fav, d] }),
    ).ariaLabel = 'Favorite'
    button(line, tr('تسمية', 'Rename'), async () => {
      const v = await ask(d.name, label(d))
      if (v !== null) return persist({ names: { ...prefs.names, [d.id]: v } })
    })
    button(line, tr('اختبار', 'Test'), () => test(d))
  }
  const sites = section(main, tr('قواعد المواقع والأوضاع', 'Sites & profiles'))
  node(
    sites,
    'p',
    tr(
      'احفظ القواعد من التبويب. استعادة المؤثرات قد تحتاج فتح صدى من جديد.',
      'Save rules from a tab. Capture may require opening Sada again.',
    ),
  )
  for (const k of ['rules', 'profiles'])
    for (const name of Object.keys(prefs[k] || {})) {
      const line = row(sites)
      node(line, 'span', name)
      button(line, tr('حذف', 'Delete'), async () => {
        const entries = { ...prefs[k] }
        delete entries[name]
        await local.set({ [k]: entries })
        if (k === 'rules') {
          const u = new URL(name)
          if (
            ![...Object.keys(entries), ...Object.keys(prefs.remembered || {})].some(
              (s) => new URL(s).hostname === u.hostname,
            )
          )
            await chrome.permissions.remove({ origins: [u.protocol + '//' + u.hostname + '/*'] })
          await send('sync')
        }
        await draw()
      })
    }
  const backup = section(main, tr('نسخة احتياطية', 'Backup'))
  node(
    backup,
    'p',
    tr(
      'الملف يحتوي أسماء الأجهزة والمواقع. الاستيراد لا يمنح أذونات جديدة.',
      'Includes device names and sites. Import grants no new permissions.',
    ),
  )
  button(backup, tr('تصدير', 'Export'), () => {
    const a = document.createElement('a')
    a.download = 'Sada.json'
    a.href = URL.createObjectURL(new Blob([JSON.stringify(prefs, null, 2)], { type: 'application/json' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  })
  const f = node(backup, 'input')
  f.type = 'file'
  f.accept = '.json'
  f.onchange = () =>
    run(async () => {
      if (!f.files[0] || f.files[0].size > 1000000) throw Error('Invalid file')
      const b = JSON.parse(await f.files[0].text()),
        data = {}
      for (const k of ['profiles', 'rules'])
        data[k] = Object.fromEntries(
          Object.entries(b[k] || {})
            .filter(([n]) => k !== 'rules' || (origin(n) === n && n))
            .map(([n, c]) => [n, config(c)]),
        )
      data.equalizers = Object.fromEntries(
        Object.entries(b.equalizers || {}).filter(([k, eq]) => k && k.length <= 90 && validEQ(eq)),
      )
      data.meetings = Object.fromEntries(
        Object.entries(b.meetings || {}).filter(
          ([k, v]) => k && origin(k) === k && ['open', 'audible'].includes(v),
        ),
      )
      data.remembered = Object.fromEntries(
        Object.entries(b.remembered || {})
          .filter(([k, v]) => k && origin(k) === k && typeof v?.id === 'string')
          .map(([k, v]) => [k, config({ outputs: [v] }).outputs[0]]),
      )
      data.motion = b.motion !== false
      data.speed = clamp(b.speed, 50, 160, 100)
      data.glow = clamp(b.glow, 0, 100, 60)
      data.depth = clamp(b.depth, 0, 100, 55)
      data.order = Array.isArray(b.order) ? b.order.filter((x) => typeof x === 'string') : []
      data.favorites = Array.isArray(b.favorites)
        ? b.favorites.filter((d) => typeof d?.id === 'string' && typeof d.name === 'string')
        : []
      data.names = Object.fromEntries(Object.entries(b.names || {}).filter(([, v]) => typeof v === 'string'))
      data.lang = b.lang === 'en' ? 'en' : 'ar'
      data.theme = ['dark', 'light', 'contrast'].includes(b.theme) ? b.theme : 'auto'
      data.color = /^#[0-9a-f]{6}$/i.test(b.color) ? b.color : null
      if (await ask(tr('استبدال الإعدادات والقواعد بالملف؟', 'Replace settings and rules?'))) {
        await persist(data)
        await send('sync')
      }
    })
  const diag = section(main, tr('التشخيص والاختصارات', 'Diagnostics & shortcuts'))
  chrome.commands
    .getAll()
    .then((cs) => cs.forEach((c) => node(diag, 'p', c.description + ' · ' + c.shortcut)))
  button(diag, tr('إدارة الاختصارات', 'Edit shortcuts'), () =>
    tabs.create({ url: 'chrome://extensions/shortcuts' }),
  )
  node(
    diag,
    'p',
    'صدى | Sada ' + (chrome.runtime.getManifest?.().version || '') + ' · ' + navigator.userAgent,
  )
  for (const [k, r] of Object.entries(states))
    if (k.startsWith('tab_'))
      node(
        diag,
        'p',
        [k, r.engine, explain(r.status), r.detail && explain(r.detail)].filter(Boolean).join(' · '),
      )
  node(
    diag,
    'p',
    tr(
      'التوجيه والمعالجة محليان. الالتقاط يقرأ صوت التبويب بالكامل. يتوقف التسجيل عند الضغط على إيقاف أو بعد 30 دقيقة.',
      'Local processing only. Capture reads all tab audio. Recording ends on stop or after 30 minutes.',
    ),
  )
}
function wave(input, value, mute) {
  const color = ['#42f7cd', '#00def4', '#0995ff', '#768aff', '#ffa555'][
    value <= 100 ? 0 : value <= 150 ? 1 : value <= 200 ? 2 : value <= 250 ? 3 : 4
  ]
  const ink =
    prefs.theme === 'contrast' ? 'yellow' : prefs.theme === 'light' && value <= 150 ? '#007969' : color
  const path = Array.from({ length: 51 }, (_, i) => {
    const x = i * 3,
      h = mute || !value ? 1 : 1 + (value / 35) * (0.55 + 0.45 * Math.sin(i * 0.65))
    return (
      '<path d="M' +
      x +
      ' ' +
      (13 - h) +
      'v' +
      2 * h +
      '" stroke="' +
      (x <= value / 2 ? ink : '#8295a9') +
      '" opacity="' +
      (x <= value / 2 ? 1 : 0.46) +
      '"/>'
    )
  }).join('')
  const data =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 150 26" preserveAspectRatio="none">' +
    path +
    '<path d="M51 0v5m0 16v5" stroke="' +
    ink +
    '" stroke-width="2"/></svg>'
  input.style.setProperty('--wave', 'url("data:image/svg+xml,' + encodeURIComponent(data) + '")')
  input.style.setProperty('--tone', ink)
}
document.addEventListener?.('pointermove', (e) => {
  const b = e.target.closest('button')
  if (!b || !motion()) return
  const rect = b.getBoundingClientRect()
  b.style.setProperty('--x', e.clientX - rect.left + 'px')
  b.style.setProperty('--y', e.clientY - rect.top + 'px')
})
document.addEventListener?.('pointerdown', (e) => {
  const b = e.target.closest('button')
  if (!b || !motion()) return
  const dot = node(b, 'i')
  dot.style.cssText =
    'position:absolute;width:12px;height:12px;border-radius:50%;background:currentColor;pointer-events:none;left:' +
    (e.clientX - b.getBoundingClientRect().left - 6) +
    'px;top:' +
    (e.clientY - b.getBoundingClientRect().top - 6) +
    'px'
  dot
    .animate(
      [
        { transform: 'scale(0)', opacity: 0.28 },
        { transform: 'scale(10)', opacity: 0 },
      ],
      { duration: 31000 / (prefs.speed || 100) },
    )
    .finished.then(
      () => dot.remove(),
      () => dot.remove(),
    )
})

const motion = () =>
  prefs?.motion !== false &&
  typeof matchMedia === 'function' &&
  !matchMedia('(prefers-reduced-motion:reduce)').matches
function appearance() {
  const h = document.documentElement
  h.dataset.motion = String(motion())
  h.style.setProperty('--speed', (prefs.speed || 100) / 100)
  h.style.setProperty('--glow', (prefs.glow ?? 60) / 500)
  h.style.setProperty('--depth', (prefs.depth ?? 55) / (h.className === 'light' ? 700 : 380))
}
function iconButton(nav, key, title, fn) {
  const b = button(nav, '', fn, key)
  b.title = b.ariaLabel = title
  symbol(b, key)
  return b
}
function toolbar(nav, html) {
  iconButton(
    nav,
    html.className === 'light' ? 'moon' : 'sun',
    tr('تبديل المظهر', 'Toggle theme'),
    async () => {
      const theme = html.className === 'light' ? 'dark' : 'light'
      const repaint = () => persist({ theme })
      if (!document.startViewTransition || !motion()) return repaint()
      const x = nav.firstElementChild.getBoundingClientRect().x + 15
      const t = document.startViewTransition(repaint)
      await t.ready
      html.animate(
        { clipPath: ['circle(0 at ' + x + 'px 25px)', 'circle(150vmax at ' + x + 'px 25px)'] },
        { duration: 42000 / (prefs.speed || 100), pseudoElement: '::view-transition-new(root)' },
      )
    },
  )
  const lang = button(nav, ar ? 'EN' : 'ع', () => persist({ lang: ar ? 'en' : 'ar' }), 'lang')
  lang.title = lang.ariaLabel = ar ? 'English' : 'العربية'
  if (page !== 'settings')
    iconButton(nav, 'gear', tr('الإعدادات', 'Settings'), () => chrome.runtime.openOptionsPage())
  if (page === 'popup')
    iconButton(nav, 'mixer', tr('المكسر', 'Mixer'), () =>
      chrome.sidePanel.open({ windowId: active.windowId }),
    )
  else iconButton(nav, 'reset', tr('تحديث', 'Refresh'), draw)
  const power = iconButton(
    nav,
    'power',
    prefs.paused ? tr('تشغيل صدى', 'Enable Sada') : tr('إيقاف صدى لكل التبويبات', 'Stop Sada on all tabs'),
    async () => {
      for (const card of cards.values()) card.cancel()
      await send('power', null, { off: !prefs.paused })
      await draw()
    },
  )
  power.ariaPressed = String(!prefs.paused)
}

async function draw() {
  const tick = ++stamp
  prefs = await local.get(null)
  ar = (prefs.lang || chrome.i18n?.getUILanguage?.() || 'ar').startsWith('ar')
  const html = document.documentElement
  html.lang = ar ? 'ar' : 'en'
  html.dir = ar ? 'rtl' : 'ltr'
  html.className = ['light', 'contrast'].includes(prefs.theme) ? prefs.theme : 'dark'
  html.style.removeProperty('--accent')
  if (prefs.color && html.className !== 'contrast') html.style.setProperty('--accent', prefs.color)
  const raw =
    prefs.paused && page !== 'settings'
      ? []
      : (await deadline(navigator.mediaDevices.enumerateDevices()).catch(() => [])).filter(
          (d) => d.kind === 'audiooutput',
        )
  locked = !raw.some((d) => d.deviceId && d.deviceId !== 'default' && d.label) || raw.some((d) => !d.label)
  const description = raw.find((d) => d.deviceId === 'default')?.label?.replace(/^default\s*-\s*/i, '')
  devices = [
    { ...defaultOut, description, name: tr('افتراضي النظام', 'System default') },
    ...raw
      .filter((d) => d.deviceId && d.deviceId !== 'default')
      .map((d, i) => ({
        ...defaultOut,
        id: d.deviceId,
        name: d.label || tr('مخرج صوت ', 'Audio output ') + (i + 1),
      })),
  ]
  const rank = (d) => {
    const i = prefs.order?.indexOf(d.id) ?? -1
    return i >= 0 ? i : prefs.favorites?.some((f) => f.id === d.id) ? 999 : 1000
  }
  devices.sort((a, b) => rank(a) - rank(b))
  const states = await session.get(null),
    ts = page === 'panel' && !prefs.paused ? await tabs.query({}) : []
  ;[active] = await tabs.query({ active: true, currentWindow: true })
  if (page === 'popup' && active && origin(active.url) && chrome.runtime.id && !prefs.paused)
    await send('activated', active.id)
  if (tick !== stamp) return
  closePicker()
  lastViews = new Map([...cards].map(([id, card]) => [id, card.current()]))
  cards.clear()
  notice('')
  const main = $('main'),
    nav = $('nav')
  main.replaceChildren()
  nav.replaceChildren()
  appearance()
  toolbar(nav, html)
  if (chrome.demo && page !== 'popup') iconButton(nav, 'back', tr('رجوع', 'Back'), () => chrome.demo('popup'))
  if (prefs.paused && page !== 'settings') {
    const empty = node(main, 'section', '', 'standby')
    node(empty, 'h2', tr('صدى متوقف', 'Sada is off'))
    node(
      empty,
      'p',
      tr(
        'الصوت تحت تحكم النظام. اضغط زر الطاقة لتشغيل صدى.',
        'System audio is in control. Press power to enable Sada.',
      ),
    )
    return
  }
  if (page === 'settings') return settings(main, states)
  if (page === 'panel') {
    node(main, 'h2', tr('مازج صوت التبويبات', 'Tab mixer'))
    const line = row(main)
    button(line, tr('إلغاء كل التوجيهات', 'Reset all'), async () => {
      if (await ask(tr('إيقاف كل التوجيهات والتسجيلات؟', 'Stop all routes and recordings?'))) {
        await send('resetAll')
        await draw()
      }
    })
    if (states.solo)
      button(line, tr('إنهاء العزل', 'End solo'), async () => {
        await send('solo', states.solo.id)
        await draw()
      })
  }
  const visible =
    page === 'popup'
      ? [active]
      : ts.filter((t) => t.audible || t.active || t.mutedInfo.muted || states['tab_' + t.id])
  for (const t of visible)
    if (t && origin(t.url))
      card(t, states['tab_' + t.id], states.solo, states['activated_' + t.id] === origin(t.url))
  if (!cards.size) node(main, 'p', tr('افتح تبويب ويب عادي للتحكم في الصوت.', 'Open a regular web tab.'))
}
setInterval(() => {
  for (const card of cards.values()) card.tick()
}, 1000)
setInterval(async () => {
  const graphs = document.querySelectorAll('canvas')
  if (prefs?.paused || document.hidden) return
  const logo = $('.logo')
  const live = motion() && [...cards.values()].some((card) => card.advanced())
  if (!live) logo?.style.setProperty('--level', 0)
  if (!graphs.length && !live && ![...cards.values()].some((c) => c.recording())) return
  try {
    meters = (await chrome.runtime.sendMessage({ to: 'audio', op: 'meters' })) || {}
  } catch {
    meters = {}
  }
  if (live) logo?.style.setProperty('--level', Math.max(0, ...Object.values(meters).map((m) => m.level || 0)))
  for (const g of graphs) {
    const ctx = g.getContext('2d'),
      m = meters[g.dataset.id]
    ctx.clearRect(0, 0, 320, 30)
    ctx.fillStyle = getComputedStyle(g).getPropertyValue('--accent')
    if (!m) {
      ctx.font = '12px Segoe UI'
      ctx.textAlign = 'center'
      ctx.fillStyle = getComputedStyle(g).getPropertyValue('--dim')
      ctx.fillText(tr('المؤشر متاح في الوضع المتقدم', 'Meter available in Advanced'), 160, 19)
      continue
    }
    g.title = 'AudioContext · ' + Math.round(1000 * m.latency) + ' ms'
    m.bins?.forEach((v, i) => ctx.fillRect(i * 20 + 3, 25, 14, -22 * v))
    ctx.fillRect(0, 27, 320 * m.level, 3)
  }
}, 180)
navigator.mediaDevices.addEventListener('devicechange', () =>
  run(async () => {
    if (prefs?.paused) return
    await Promise.all([...cards.values()].map((a) => a.flush()))
    await send('devices')
    await draw()
  }),
)
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local') {
    if (changes.paused) {
      for (const card of cards.values()) card.cancel()
      run(draw)
    } else if (prefs) {
      for (const k of ['depth', 'glow', 'speed', 'motion', 'remembered', 'meetings', 'equalizers', 'rules'])
        if (changes[k]) prefs[k] = changes[k].newValue
      appearance()
    }
    return
  }
  if (area !== 'session') return
  for (const [key, { newValue: r }] of Object.entries(changes)) {
    if (!key.startsWith('tab_')) continue
    const id = Number(key.slice(4))
    cards.get(id)?.refresh(r)
  }
})
document.addEventListener?.('keydown', (e) => {
  if (e.key === 'Escape' && opened) {
    e.preventDefault()
    closePicker(true)
    return
  }
  if (e.key === 'Escape' && !document.querySelector('dialog[open]')) {
    for (const card of cards.values())
      if (card.back()) {
        e.preventDefault()
        break
      }
  }
})
globalThis.addEventListener?.('pagehide', () => {
  for (const card of cards.values()) card.flush()
})
run(draw)

chrome.tabs.onUpdated?.addListener((id, change, tab) => {
  if (!cards.has(id) || (!change.mutedInfo && change.audible === undefined)) return
  const box = document.querySelector('.tab-card[data-tab="' + id + '"]')
  if (!box) return
  const muted = !!tab.mutedInfo?.muted
  for (const item of box.querySelectorAll('.device')) item.dataset.play = String(tab.audible && !muted)
  const vol = box.querySelector('.wave')
  if (vol) wave(vol, +vol.value, muted)
})
