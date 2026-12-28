const CATEGORIES = [
  ['أفضل مود', 'الكامل المتكامل'],
  ['أكثر مود متواجد', 'ما يعرف شي اسمه أوفلاين'],
  ['أكثر مود محبوب', 'حبيب الكل'],
  ['أكثر مود يضحك', 'ضحكة الشات'],
  ['أكثر مود يتفاعل بالشات', 'أصابعه ما توقف'],
  ['أكثر مود يشتغل ورا الكواليس', 'الجندي المجهول'],
  ['أكثر مود مبدع', 'أفكاره من كوكب ثاني'],
  ['أفضل مود ينظم فعاليات بالشات', 'مهندس الفعاليات'],
  ['أكثر مود تعاوناً', 'أول واحد يفزع'],
  ['مود السنة', 'التاج الأكبر'],
];

const THRONE_LEADERS = [
  {
    name: 'IIIBADR',
    slug: 'iiibadr',
    aliases: ['iiibadr', '1libadr', 'badr', 'throne_badr'],
    banner_url: '/thrones/badr-x-banner.jpg',
    img_url: '/thrones/badr-x-avatar.jpg',
    categories: [5],
    isThroneLeader: true,
  },
  {
    name: 'Abdallah Alotaibi',
    slug: 'iabo3tab',
    aliases: ['iabo3tab', 'abdallah', 'abdallah_alotaibi', 'abdallah alotaibi', 'throne_abdallah'],
    banner_url: '/thrones/abdallah-banner.jpg',
    img_url: '/thrones/abdallah-avatar.jpg',
    categories: [5],
    isThroneLeader: true,
  },
];

let cachedIndexHtml = '';
let cachedIndexOrigin = '';

function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

function normalizeSlug(m) {
  if (m.slug) return String(m.slug).trim().toLowerCase();
  const k = String(m.kick || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?kick\.com\/?/i, '')
    .replace(/^@/, '')
    .split(/[\/?#]/)[0]
    .trim();
  if (/^[\w.-]+$/.test(k)) return k.toLowerCase();
  return String(m.name || '').trim().replace(/\s+/g, '_').toLowerCase();
}

async function getSpaIndexHtml(origin) {
  if (cachedIndexHtml && cachedIndexOrigin === origin) {
    return cachedIndexHtml;
  }
  try {
    const r = await fetch(`${origin}/index.html`, { signal: AbortSignal.timeout(3000) });
    if (r.ok) {
      const txt = await r.text();
      if (txt.includes('id="root"')) {
        cachedIndexHtml = txt;
        cachedIndexOrigin = origin;
        return txt;
      }
    }
  } catch {
    // fallback below
  }
  return '';
}

export default async function handler(req, res) {
  const host = req.headers['x-forwarded-host'] || req.headers.host || 'levelonemod.vercel.app';
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const origin = `${proto}://${host}`;

  const rawSlug = Array.isArray(req.query?.slug) ? req.query.slug[0] : req.query?.slug || '';
  const slug = decodeURIComponent(String(rawSlug || '').replace(/\/+$/, '')).trim();
  const slugLower = slug.toLowerCase();

  const supabaseUrl = process.env.VITE_SUPABASE_URL || 'https://mkuklzzmkezvkjlzjoku.supabase.co';
  const publishableKey =
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_Qe2PAxXers2kv4cBoLEQmw_9Js8SOCM';

  let mod = THRONE_LEADERS.find(
    (t) =>
      t.slug === slugLower ||
      t.aliases.includes(slugLower) ||
      t.name.toLowerCase() === slugLower ||
      t.name.replace(/\s+/g, '_').toLowerCase() === slugLower
  ) || null;

  if (!mod) {
    try {
      const r = await fetch(
        `${supabaseUrl}/rest/v1/mods?select=id,name,slug,kick,color,img_url,banner_url,categories&is_hidden=eq.false`,
        {
          headers: {
            apikey: publishableKey,
            Authorization: `Bearer ${publishableKey}`,
          },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (r.ok) {
        const list = await r.json();
        if (Array.isArray(list) && slugLower) {
          mod = list.find(
            (x) =>
              normalizeSlug(x) === slugLower ||
              String(x.name || '').trim().replace(/\s+/g, '_').toLowerCase() === slugLower ||
              String(x.name || '').trim().toLowerCase() === slugLower
          );
        }
      }
    } catch {
      // fallback to generic Level One metadata
    }
  }

  const finalSlug = mod ? normalizeSlug(mod) : slug || '';
  const modName = mod?.name || slug || 'حفل جوائز المودات 2026';
  const catsText = mod
    ? (mod.categories || []).map((ci) => CATEGORIES[ci]?.[0]).filter(Boolean).join(' و')
    : 'جوائز المودات';

  // Prefer pre-rendered 1200x630 JPEG card at /og/<slug>.jpg; otherwise mod avatar/banner or /og.jpg
  let ogImage = `${origin}/og.jpg`;
  let ogImageType = 'image/jpeg';
  if (mod) {
    let hasStaticCard = false;
    try {
      const head = await fetch(`${origin}/og/${encodeURIComponent(finalSlug)}.jpg`, {
        method: 'HEAD',
        signal: AbortSignal.timeout(1500),
      });
      hasStaticCard = head.ok;
    } catch {
      hasStaticCard = false;
    }

    if (mod.isThroneLeader) {
      ogImage = `${origin}${mod.banner_url || mod.img_url}`;
      ogImageType = 'image/jpeg';
    } else if (hasStaticCard) {
      ogImage = `${origin}/og/${encodeURIComponent(finalSlug)}.jpg`;
      ogImageType = 'image/jpeg';
    } else if (/^https:\/\//i.test(mod.img_url || '')) {
      ogImage = mod.img_url;
      ogImageType = /\.webp(\?|$)/i.test(ogImage) ? 'image/webp' : /\.png(\?|$)/i.test(ogImage) ? 'image/png' : 'image/jpeg';
    } else if (/^https:\/\//i.test(mod.banner_url || '')) {
      ogImage = mod.banner_url;
      ogImageType = /\.webp(\?|$)/i.test(ogImage) ? 'image/webp' : /\.png(\?|$)/i.test(ogImage) ? 'image/png' : 'image/jpeg';
    }
  }

  const title = mod
    ? mod.isThroneLeader
      ? `👑 ${modName} · قائد ما وراء الكواليس`
      : `صوّت لـ ${modName} 🏆`
    : 'حفل جوائز مودات لفل ون 2026 | صوّت الآن';
  const desc = mod
    ? mod.isThroneLeader
      ? 'صفحة خاصة لقائد ما وراء الكواليس في Level One Awards 2026'
      : `مرشح لـ ${catsText || 'جوائز المودات'} — صوّت الآن في Level One`
    : 'عشر كؤوس، ومين يستاهلها؟ القرار بيدك — صوّت الآن لأفضل مود في Level One.';
  const canonicalUrl = mod ? `${origin}/m/${encodeURIComponent(finalSlug)}` : `${origin}/`;

  const ogMetaBlock = `
    <title>${escHtml(mod ? `${modName} | حفل جوائز المودات 2026` : title)}</title>
    <meta name="description" content="${escHtml(desc)}" />
    <link rel="icon" type="image/webp" href="${escHtml(origin + '/655678998.webp')}" />
    <link rel="shortcut icon" type="image/webp" href="${escHtml(origin + '/655678998.webp')}" />
    <link rel="apple-touch-icon" href="${escHtml(origin + '/655678998.webp')}" />
    <meta property="og:type" content="website" />
    <meta property="og:site_name" content="Level One Awards 2026" />
    <meta property="og:title" content="${escHtml(title)}" />
    <meta property="og:description" content="${escHtml(desc)}" />
    <meta property="og:image" content="${escHtml(ogImage)}" />
    <meta property="og:image:secure_url" content="${escHtml(ogImage)}" />
    <meta property="og:image:type" content="${escHtml(ogImageType)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${escHtml(modName)}" />
    <meta property="og:url" content="${escHtml(canonicalUrl)}" />
    <link rel="image_src" href="${escHtml(ogImage)}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escHtml(title)}" />
    <meta name="twitter:description" content="${escHtml(desc)}" />
    <meta name="twitter:image" content="${escHtml(ogImage)}" />
    <meta name="twitter:image:alt" content="${escHtml(modName)}" />`.trim();

  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');

  // Serve the real React SPA HTML directly at /m/<slug> with mod OG tags injected (keeps clean URL & prevents redirect flash!)
  const spaHtml = await getSpaIndexHtml(origin);
  if (spaHtml) {
    const cleaned = spaHtml
      .replace(/<title>[\s\S]*?<\/title>/i, '')
      .replace(/<meta[^>]+name=["']description["'][^>]*>/gi, '')
      .replace(/<meta[^>]+(?:property|name)=["'](?:og:|twitter:)[^"']+["'][^>]*>/gi, '')
      .replace(/<link[^>]+rel=["'](?:icon|shortcut icon|apple-touch-icon|image_src)["'][^>]*>/gi, '')
      .replace(/<head([^>]*)>/i, `<head$1>\n    ${ogMetaBlock}`);
    res.status(200).send(cleaned);
    return;
  }

  // Fallback HTML if SPA shell fetch fails
  const redirectTarget = finalSlug ? `/#mod/${encodeURIComponent(finalSlug)}` : '/';
  res.status(200).send(`<!doctype html>
<html lang="ar" dir="rtl">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width,initial-scale=1" />
    ${ogMetaBlock}
    <script>location.replace(${JSON.stringify(redirectTarget).replace(/</g, '\\u003c')});</script>
  </head>
  <body style="background:#0d0503;color:#ffe9a8;font-family:Cairo,sans-serif;text-align:center;padding:40px">
    <p style="margin-bottom:14px">${escHtml(title)}</p>
    <a href="${escHtml(redirectTarget)}" style="color:#ffc52e">الانتقال إلى صفحة ${escHtml(modName)}</a>
  </body>
</html>`);
}
