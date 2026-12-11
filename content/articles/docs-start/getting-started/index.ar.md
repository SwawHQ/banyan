---
title: 01 تشغيل الموقع محليًا
date: 2026-12-10
lastmod: 2026-12-10
url: p/getting-started/
description: عاين موقع ShyComet على جهازك، ثم ابنِ الموقع للنشر.
---

## افتح مجلد الموقع

إذا فككت ضغط الحزمة، فافتح الطرفية في المجلد الذي يحتوي على `hugo.toml`. استخدم PowerShell على Windows.

إذا كنت تحتاج إلى الحزمة، فنزّل `shycomet-starter-vX.Y.Z.zip` من قسم **Assets** في [صفحة أحدث إصدار](https://github.com/SwawHQ/shycomet/releases/latest). فك ضغط الملف كاملًا في مجلد جديد، بما في ذلك المجلد المخفي `.agents/`.

## عاين الصفحة الرئيسية

اتصل بالإنترنت عند التشغيل لأول مرة. ينزّل برنامج التشغيل الأدوات الناقصة عند الحاجة، مثل Hugo وNode.js وGit وGitHub CLI.

| النظام | الأمر |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd server` |
| macOS / Linux | `sh ./shyc server` |

افتح العنوان الذي يظهر في الطرفية (العنوان الافتراضي `http://localhost:5678/`) لعرض الصفحة الرئيسية. لكل لغة ملف خاص بصفحتها الرئيسية. جرّب تعديل عبارة الترحيب العربية في `content/home/index.ar.md`، ثم احفظ الملف وافتح الصفحة الرئيسية العربية لترى التغيير.

للاطلاع على مواقع المؤلف، زُر [Swaw](https://swaw.com/) أو [ShyComet](https://shycomet.com/).

اضغط **Ctrl+C** لإيقاف المعاينة.

## ابنِ الموقع

| النظام | الأمر |
| --- | --- |
| Windows PowerShell | `.\shyc.cmd build` |
| macOS / Linux | `sh ./shyc build` |

بعد البناء، تجد الموقع في مجلد `public/` داخل المجلد الرئيسي للمشروع. للاطلاع على خطوات النشر، راجع [نشر الموقع (بالصينية)](https://shycomet.com/zh/p/deploying/).

## الخطوة التالية

لإعداد موقع جديد، اقرأ [02 إعداد موقعك (بالصينية)](https://shycomet.com/zh/p/site-configuration/)، ثم اتبع [03 كتابة مقالك الأول (بالصينية)](https://shycomet.com/zh/p/first-article/). لترقية موقع قائم، اتبع [دليل الترقية (بالصينية)](https://shycomet.com/zh/p/upgrading/).

لتعديل شفرة القالب، استنسخ [مستودع ShyComet](https://github.com/SwawHQ/shycomet) واتبع [دليل التطوير المحلي (بالصينية)](https://shycomet.com/zh/p/local-development/).

يدعم الأمر `shyc` أنظمة Windows x64 وLinux x64 وmacOS على معماريتي x64 وARM64. على Linux، تحتاج إلى `sh` وأدوات النظام الأساسية و`curl` و`tar` و`sha256sum`.
