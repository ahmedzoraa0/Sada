<div align="center">
<img src="Sada/icons/icon128.png" width="94" alt="صدى">
<h1>صدى | Sada</h1>
<p dir="rtl"><b>اختَر أين تسمع كل تبويب.</b> شغّل الموسيقى على مكبّرات الصوت، واحتفظ بصوت الاجتماع في سماعة الرأس.</p>
<p>Choose a different audio output for each browser tab.</p>

[**آخر إصدار منشور · Latest public release**](https://github.com/ahmedzoraa0/Sada/releases/latest) · [English](#english) · [الإصدارات · Releases](https://github.com/ahmedzoraa0/Sada/releases)

</div>

<div dir="rtl">

## التثبيت في دقيقة

1. نزّل ملف الإضافة المرفق بآخر إصدار منشور وفكّ ضغطه في مجلد دائم. إذا كنت تستخدم نسخة تجريبية، عطّلها وحدّث صفحات الصوت المفتوحة.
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

## ٤. خصص صدى

- **المكسر** يعرض حالة كل تبويب. إذا طُلب التفعيل، انتقل للتبويب وافتح صدى من شريط المتصفح ثم أعد المحاولة. التوجيه المباشر يتعامل مع عناصر الوسائط المتاحة في الصفحة. للمواقع التي تولّد الصوت برمجيًا، جرّب «تلقائي» أو «متقدم».
- **استوديو الصوت ← إعداداتي للترددات** يحفظ عشرة مستويات باسم تختاره. صدّر ملف JSON لمشاركة الترددات وحدها دون أسماء المواقع أو الأجهزة.
- **أدوات التبويب ← قواعد الموقع والخصوصية** تتيح تذكّر المخرج على هذا الجهاز أو خفض التبويبات المتقدمة الأخرى عند فتح موقع الاجتماع أو صدور صوت منه. اضبط مستوى الخفض في التبويب المطلوب على صفر لكتمه. التبويبات ذات الأولوية مستثناة.
- **افتراضي النظام** يتيح التراجع لمدة ٨ ثوانٍ عن إعدادات الصوت. لن يُعاد تشغيل التسجيل أو المؤقت. قفل الخصوصية يتطلب اختيار جهاز بعينه ويستخدم الوضع المتقدم. عند فقده تُعاد محاولة الاتصال كل ١٠ ثوانٍ وأيضًا عند تغيّر قائمة الأجهزة.
- اختر المفضلة من الإعدادات واربط اختصاري التالي والسابق من صفحة اختصارات الإضافات.

## الخصوصية وحلّ المشكلات

- **السماعة لا تظهر؟** جرّب اختيار جهاز من المتصفح. بعض المتصفحات تخفي أسماء الأجهزة حتى تمنح الإضافة إذن الميكروفون اختياريًا من الإعدادات. يغلق صدى تدفق الميكروفون فورًا بعد طلب الإذن.
- **الموقع يستخدم مشغّلًا خاصًا؟** افتح صدى من التبويب نفسه واختر الوضع التلقائي. قد يلتقط صدى صوت التبويب محليًا للتوجيه أو المؤثرات. الوضع المباشر يدعم عناصر الوسائط المتوافقة دون التقاط، وتتعطل فيه المؤثرات. قد لا تعمل صفحات المتصفح والمحتويات المحمية.
- **التسجيل** يبدأ بتأكيد منفصل ويحفظ صوت التبويب الأصلي قبل المؤثرات والكتم لمدة تصل إلى 30 دقيقة. عند الإيقاف، اضغط «حفظ التسجيل» في الصفحة الجديدة قبل مرور 30 دقيقة أو إغلاق المتصفح. لا تستخدمه إلا بإذن. لا يرسل صدى الصوت إلى خادم خارجي.
- **قواعد المواقع** اختيارية وتتطلب صلاحية الموقع عند الحفظ. لا تعتمد على قفل الخصوصية لضمان الصمت عند فصل سماعة أو تبديل موقع. قد يسبق الصوت اكتشاف التغيير.

الصور توضيحية لمسارات الصوت ووظائف التحكم. لتجربة الواجهة دون تغيير صوت جهازك، نزّل ملف [المعاينة التفاعلية](https://github.com/ahmedzoraa0/Sada/releases/latest) وافتحه محليًا.

</div>

---

## English

**Sada** routes audio per tab in compatible Chromium browsers. Keep a meeting in your headphones while music plays through your speakers.

### Install

1. Download the [latest published ZIP](https://github.com/ahmedzoraa0/Sada/releases/latest) and extract it into a permanent folder. Disable any preview copy and reload existing audio tabs.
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

### 4. Personalize Sada

- Open Sada from the requested tab to enable capture and retry. Direct works with accessible media elements. Choose Auto or Advanced for Web Audio or detached players.
- Use Audio studio → My EQ presets to save or share only the ten bands. Tab tools → Site rules can remember the last output locally and lower other Advanced tabs when a meeting site opens or plays sound. Set the affected tab’s ducked level to zero for mute. Priority tabs are exempt.
- Undo a system reset within eight seconds to restore audio settings. Recording and timers stay stopped. Privacy lock requires a physical device and Advanced capture. Lost outputs are checked on device changes and every ten seconds.
- Assign Next and Previous favorite from the browser's extension shortcut page.

### Privacy and troubleshooting

- **Missing outputs?** Use the browser output picker where available. Some browsers hide device labels until you optionally grant microphone access in Settings. Sada immediately stops that microphone stream.
- **Custom player?** Open Sada on that tab and use Auto. It may capture tab audio locally for routing or effects. Direct mode routes compatible media without tab capture and does not support effects. Protected content and internal pages may not work.
- **Recording** requires confirmation. It saves original tab audio before effects and muting for up to 30 minutes. Select Save recording on the new page within 30 minutes of stopping, before closing the browser. The format depends on browser support. Record only with permission. Sada sends no audio to an external server.
- Saving a site rule requests access to that site. Device changes may briefly precede privacy lock detection.

The illustrations explain routing and controls. Download the [interactive demo](https://github.com/ahmedzoraa0/Sada/releases/latest) and open it locally to try the interface with simulated devices.

### الأذونات | Permissions

| الإذن | الغرض | Purpose |
| --- | --- | --- |
| activeTab | تشغيل التوجيه بعد استدعاء الإضافة | User activation on the selected tab |
| tabs | عرض التبويبات والمواقع وحالة الصوت | Mixer, site matching and mute state |
| scripting | توجيه عناصر الوسائط في بيئة معزولة | Direct routing in an isolated world |
| tabCapture | معالجة صوت التبويب والتسجيل بطلبك | Tab audio for processing or requested recording |
| offscreen | استمرار المعالجة بعد إغلاق النافذة | Audio graph and temporary exports |
| storage | تفضيلات محلية وحالة الجلسات | Local settings and session state |
| sidePanel | عرض المكسر | Mixer panel |
| alarms | تنفيذ مؤقت النوم | Sleep timer |
| optional HTTP(S) hosts | إذن الموقع المحدد عند حفظ قاعدة | Site-specific access for remembered routing |

[الخصوصية · Privacy](PRIVACY.md) · [الأمان · Security](SECURITY.md) · [التغييرات · Changes](CHANGELOG.md)

### Development

With Node.js 24, run these commands from the repository root.

```sh
npm ci
npm run lint
npm run check
npm test
npx playwright install chromium
npm run browser
npm run build
```

The build creates a reproducible extension ZIP and a SHA-256 checksum in `dist/`. Unit and integration tests use simulated devices. Real output switching still depends on browser permissions and hardware.
