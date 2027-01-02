# قطرة للمشروبات QATRA | عرض المصنع على Vercel

فرع النشر هو [front-Deploy](https://github.com/zeadhelal579-ux/ERP-system/tree/front-Deploy) وجذره هو مجلد تطبيق Vite نفسه. عند النشر من main اختر مجلد front-deploy. استخدم Node 24. من داخل هذا المجلد شغّل الأوامر التالية مع ترك `VITE_API_BASE_URL` فارغًا لاستخدام بيانات العرض المحلية.

```bash
npm ci --no-audit
npm run build
npm run preview -- --host 127.0.0.1 --port 9322 --strictPort
```

افتح [المصنع](https://erp-system-six-nu.vercel.app/) أو [الخادم المحلي](http://127.0.0.1:9322/). اختر **System Administrator** لمراجعة الخطوط والورديات من Overview. جرّب أمر WO-12594 في Planning، أو ابحث عن RM-1000 في Lot recall. يفتح زر zead تمرين الجودة بدور مدير الجودة.

تبدأ المحاكاة بالمصنع الكبير وتتيح الانتقال إلى [العينة الصغيرة](http://127.0.0.1:9322/?plant=small). تظل الحركات في ذاكرة التبويب أثناء تبديل الدور، وتعود إلى البداية عند إعادة التحميل. لا تستخدم بيانات حقيقية في المحاكاة.

يستخدم فرع النشر جذر تطبيق Vite وأمر `npm run build` ومجلد `dist`. اترك `VITE_API_BASE_URL` فارغًا للمحاكاة. يتطلب الاتصال بالخادم المنشور عنوان HTTPS ينتهي بـ `/api/v1`.

يشمل ناتج البناء أيقونة التطبيق وترخيص الخط الذي توفره حزمة Fontsource. شغّل `npm run lint && npm test && npm run build` قبل النشر.
