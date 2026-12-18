const key = location.hash.slice(1)
const request = (op) =>
  chrome.runtime
    .sendMessage({ to: 'audio', op, key })
    .then((r) => r?.value)
    .catch(() => null)
async function init() {
  const { lang } = await chrome.storage.local.get('lang')
  const ar = (lang || chrome.i18n.getUILanguage()).startsWith('ar')
  const t = (a, b) => (ar ? a : b)
  document.documentElement.dir = t('rtl', 'ltr')
  document.documentElement.lang = t('ar', 'en')
  const info = document.querySelector('#info'),
    save = document.querySelector('#save'),
    discard = document.querySelector('#discard')
  const file = await request('export')
  if (!file) {
    info.textContent = t('انتهت صلاحية التسجيل.', 'Recording expired.')
    return
  }
  info.textContent = file.size
    ? Math.round(file.duration / 1000) +
      ' s · ' +
      (file.size / 1048576).toFixed(2) +
      ' MB · ' +
      t(
        'احفظ الملف خلال ٣٠ دقيقة من إيقاف التسجيل وقبل إغلاق المتصفح.',
        'Save within 30 minutes of stopping and before closing the browser.',
      )
    : t('لم يُسجّل صوت.', 'No data recorded.')
  save.href = file.url
  save.download = file.name
  save.textContent = t('حفظ التسجيل', 'Save recording')
  save.hidden = !file.size
  discard.hidden = false
  discard.textContent = t('حذف النسخة المؤقتة', 'Discard temporary copy')
  discard.onclick = async () => {
    await request('discard')
    save.hidden = discard.hidden = true
    info.textContent = t('تم الحذف', 'Discarded')
  }
  const timer = setInterval(async () => {
    if (!(await request('export'))) {
      clearInterval(timer)
      save.hidden = discard.hidden = true
      info.textContent = t('انتهت صلاحية التسجيل.', 'Recording expired.')
    }
  }, 15000)
}
init()
