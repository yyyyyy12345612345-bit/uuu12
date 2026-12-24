# Yaqeen AutoPublish — Cloudflare Worker

سيرفر Cloudflare Worker مخصص للنشر اليومي التلقائي على يوتيوب عبر Zernio API:
- يشتغل تلقائياً كل **15 دقيقة** (`*/15 * * * *`) على Cloudflare Cron Triggers.
- ينشر يومياً **فيديوهين في وقتين مختلفين** بتوقيت القاهرة (`Africa/Cairo`):
  1. **فيديو طولي `9:16` (YouTube Shorts)** — افتراضياً الساعة **12:00 ظهراً**.
  2. **فيديو عرضي `16:9` (YouTube Long)** — افتراضياً الساعة **8:00 مساءً**.
- يدور تلقائياً بين **46 قارئاً غير مشهور وموثّق بدون حقوق ملكية** + فلتر صوتي مضاد لحقوق الطبع والنشر.
- يتابع حالة الرندر على سيرفر Hugging Face وينشر الفيديو فور جاهزيته عبر Zernio API.
- يزامن المشاهدات والإعجابات والتعليقات وأفضل وقت نشر (`GET /v1/analytics` و `GET /v1/analytics/best-time`) ويحسب الفائز في تجارب أوقات النشر (A/B Time-Slot Experiments).

## خطوات النشر على Cloudflare (دقيقة واحدة)

```powershell
cd workers/yaqeen-autopublish
npx wrangler login
npx wrangler secret put CRON_SECRET
npx wrangler deploy
```

> مهم: ضع نفس قيمة `CRON_SECRET` في إعدادات Next.js (Vercel / Cloudflare) بالإضافة إلى `ZERNIO_API_KEY`، ثم الصق رابط الـ Worker (`https://yaqeen-autopublish.<account>.workers.dev`) داخل صفحة الأدمن `/admin/autopublish`.
