<div align="center">
<img src="Sada/icons/icon128.png" width="94" alt="صدى">
<h1>صدى | Sada</h1>
<p dir="rtl"><b>اختَر أين تسمع كل تبويب.</b> شغّل الموسيقى على مكبّرات الصوت، واحتفظ بصوت الاجتماع في سماعة الرأس.</p>
<p>Choose a different audio output for each browser tab.</p>

[**تحميل صدى 1.0.0 · Download**](https://github.com/ahmedzoraa0/Sada/releases/download/v1.0.0/Sada-1.0.0.zip) · [English](#english) · [الإصدارات · Releases](https://github.com/ahmedzoraa0/Sada/releases)

</div>

<div dir="rtl">

## التثبيت في دقيقة

1. نزّل ملف **Sada-1.0.0.zip** من رابط التحميل أعلاه وفكّ ضغطه في مجلد دائم. إذا كنت تستخدم نسخة تجريبية، عطّلها وحدّث صفحات الصوت المفتوحة.
2. افتح صفحة الإضافات في متصفحك من `chrome://extensions` أو `brave://extensions` أو `edge://extensions`.
3. فعّل **وضع المطوّر** واختر **تحميل إضافة غير مضغوطة** (Load unpacked)، ثم حدّد المجلد الذي يحتوي على `manifest.json`.
4. ثبّت أيقونة صدى في شريط المتصفح وافتحها من التبويب الذي تريد التحكم فيه.

يتطلب صدى متصفحًا يدعم إمكانات Chromium 116 أو أحدث. قد يختلف توافر اختيار المخرج والتقاط صوت التبويب من متصفح لآخر.

## ١. اختَر المخرج لكل تبويب

افتح تبويب الموسيقى واضغط اسم مكبّرات الصوت في قائمة المخارج. انتقل إلى الاجتماع، وافتح صدى مرة أخرى واختر سماعة الرأس. يسري التغيير فورًا. افتح **المكسر** لمتابعة التبويبات المسموعة وتعديل مستوى كل واحد منها.

</div>

![مثال لتوجيه الموسيقى والاجتماع إلى جهازين مختلفين](docs/01-ar.svg)

<div dir="rtl">

## ٢. اضبط الصوت وأنت تستمع

ابدأ بمستوى منخفض، واستخدم شريط الصوت لضبط المستوى حتى 300%. زر الاستعادة بجوار الشريط يعيده إلى 100%. في **استوديو الصوت** اختر إعدادًا مثل «موسيقى» أو «سينما»، ثم اضبط أيًّا من الترددات العشرة. يعيد «تصفير الكل» الترددات إلى الصفر ويترك بقية المؤثرات كما هي.

</div>

![توضيح قيم الترددات العشرة في إعداد الموسيقى](docs/02-ar.svg)

<div dir="rtl">

## ٣. ارجع لصوت النظام

اضغط **افتراضي النظام** في قائمة المخارج الرئيسية لإيقاف المعالجة في التبويب الحالي. يتوقف تطبيق قاعدة الموقع عليه حتى تغيّر التوجيه أو تنتقل لموقع آخر. اضغط **زر الطاقة** أعلى النافذة لإيقاف صدى في كل التبويبات. تظل تفضيلاتك محفوظة، وتحتاج إلى تشغيل صدى مجددًا لاستعماله.

</div>

![الفرق بين استعادة تبويب وإيقاف صدى بالكامل](docs/03-ar.svg)

<div dir="rtl">

## الخصوصية وحلّ المشكلات

- **السماعة لا تظهر؟** جرّب اختيار جهاز من المتصفح. بعض المتصفحات تخفي أسماء الأجهزة حتى تمنح الإضافة إذن الميكروفون اختياريًا من الإعدادات. يغلق صدى تدفق الميكروفون فورًا بعد طلب الإذن.
- **الموقع يستخدم مشغّلًا خاصًا؟** افتح صدى من التبويب نفسه واختر الوضع التلقائي. قد يلتقط صدى صوت التبويب محليًا للتوجيه أو المؤثرات. الوضع المباشر يدعم عناصر الوسائط المتوافقة دون التقاط، وتتعطل فيه المؤثرات. قد لا تعمل صفحات المتصفح والمحتويات المحمية.
- **التسجيل** يبدأ بتأكيد منفصل ويحفظ صوت التبويب الأصلي قبل المؤثرات والكتم بصيغة WebM لمدة تصل إلى 30 دقيقة. لا تستخدمه إلا بإذن. لا يرسل صدى الصوت إلى خادم خارجي.
- **قواعد المواقع** اختيارية وتتطلب صلاحية الموقع عند الحفظ. لا تعتمد على قفل الخصوصية لضمان الصمت عند فصل سماعة أو تبديل موقع. قد يسبق الصوت اكتشاف التغيير.

الصور توضيحية لمسارات الصوت ووظائف التحكم. لتجربة الواجهة دون تغيير صوت جهازك، نزّل ملف [المعاينة التفاعلية](https://github.com/ahmedzoraa0/Sada/releases/download/v1.0.0/Sada-UI-1.0.0.html) وافتحه محليًا.

</div>

---

## English

**Sada** routes audio per tab in compatible Chromium browsers. Keep a meeting in your headphones while music plays through your speakers.

### Install

1. Download [Sada-1.0.0.zip](https://github.com/ahmedzoraa0/Sada/releases/download/v1.0.0/Sada-1.0.0.zip) and extract it into a permanent folder. Disable any preview copy and reload existing audio tabs.
2. Open `chrome://extensions`, `brave://extensions` or `edge://extensions`. Enable **Developer mode**.
3. Click **Load unpacked**, choose the folder containing `manifest.json`, then pin Sada. The extension requires Chromium 116+ capabilities. Browser support for capture and output selection varies.

### 1. Route each tab

Open Sada on your music tab and select your speakers. Switch to the meeting tab and select your headphones. Changes apply immediately. Open **Mixer** to manage audible tabs together.

![Music and meeting audio routed to separate outputs](docs/01-en.svg)

### 2. Tune the sound

Start at a low volume. The volume slider goes up to 300%, and its reset button restores 100%. In **Audio studio**, choose a preset such as Music or Cinema and adjust any of the ten bands. **Reset all** flattens the equalizer while preserving other effects.

![Ten equalizer bands using the Music preset](docs/02-en.svg)

### 3. Restore normal playback

Choose **System default** in the main list to stop processing the current tab and temporarily bypass its site rule. Use **Power** to stop Sada across all tabs. Preferences are kept until you turn Sada back on.

![System default affects one tab. Power affects all tabs.](docs/03-en.svg)

### Privacy and troubleshooting

- **Missing outputs?** Use the browser output picker where available. Some browsers hide device labels until you optionally grant microphone access in Settings. Sada immediately stops that microphone stream.
- **Custom player?** Open Sada on that tab and use Auto. It may capture tab audio locally for routing or effects. Direct mode routes compatible media without tab capture and does not support effects. Protected content and internal pages may not work.
- **Recording** requires confirmation. It saves original tab audio before effects and muting as a local WebM for up to 30 minutes. Record only with permission. Sada sends no audio to an external server.
- Saving a site rule requests access to that site. Device changes may briefly precede privacy lock detection.

The illustrations explain routing and controls. Download the [interactive demo](https://github.com/ahmedzoraa0/Sada/releases/download/v1.0.0/Sada-UI-1.0.0.html) and open it locally to try the interface with simulated devices.

### Development

With Node.js 24, run these commands from the repository root.

```sh
node demo.cjs
node --test tests/*.test.cjs
node build.cjs
```

The build creates a reproducible extension ZIP and a SHA-256 checksum in `dist/`. Unit and integration tests use simulated devices. Real output switching still depends on browser permissions and hardware.
