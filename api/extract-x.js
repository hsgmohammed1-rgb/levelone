const X_WEB_BEARER =
  'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';

const X_GQL_QIDS = [
  'G3KGOASz96M-Qu0nwmGXNg',
  'qW5u-DAuXpMEG0zA1F7UGQ',
  'NMuans0Tw-5-pZ38_kR53A',
  'sLVLhk0bGj3MVFEKTdax1w',
];

const X_GQL_FEATURES = JSON.stringify({
  hidden_profile_subscriptions_enabled: true,
  rweb_tipjar_consumption_enabled: true,
  responsive_web_graphql_exclude_directive_enabled: true,
  verified_phone_label_enabled: false,
  subscriptions_verification_info_is_identity_verified_enabled: true,
  subscriptions_verification_info_verified_since_enabled: true,
  highlights_tweets_tab_ui_enabled: true,
  responsive_web_twitter_article_notes_tab_enabled: true,
  subscriptions_feature_can_gift_premium: true,
  creator_subscriptions_tweet_preview_api_enabled: true,
  responsive_web_graphql_skip_user_profile_image_extensions_enabled: false,
  responsive_web_graphql_timeline_navigation_enabled: true,
});

function cleanXHandle(raw) {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\/?/i, '')
    .replace(/^@/, '')
    .split(/[/?#]/)[0]
    .trim();
}

function upgradeAvatarUrl(url) {
  if (!url) return '';
  return String(url).replace('_normal.', '_400x400.');
}

async function resolveBannerVariant(rawBanner) {
  if (!rawBanner) return '';
  const clean = String(rawBanner).replace(/\/(1500x500|600x200|web|mobile)$/i, '');
  for (const candidate of [`${clean}/1500x500`, clean]) {
    try {
      const r = await fetch(candidate, {
        method: 'HEAD',
        signal: AbortSignal.timeout(3500),
      });
      if (r.ok) return candidate;
    } catch {
      // try next candidate
    }
  }
  return `${clean}/1500x500`;
}

async function fetchImageAsDataUrl(url) {
  if (!url || !/^https:\/\/pbs\.twimg\.com\//i.test(url)) return '';
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(7000) });
    if (!r.ok) return '';
    const ct = r.headers.get('content-type') || 'image/jpeg';
    if (!ct.startsWith('image/')) return '';
    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length || buf.length > 3 * 1024 * 1024) return '';
    return `data:${ct};base64,${buf.toString('base64')}`;
  } catch {
    return '';
  }
}

async function fetchViaXGraphQL(handle) {
  try {
    const gtRes = await fetch('https://api.x.com/1.1/guest/activate.json', {
      method: 'POST',
      headers: {
        Authorization: X_WEB_BEARER,
        'User-Agent': 'Mozilla/5.0',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!gtRes.ok) return null;
    const gtJson = await gtRes.json();
    const guestToken = gtJson?.guest_token;
    if (!guestToken) return null;

    const vars = encodeURIComponent(
      JSON.stringify({ screen_name: handle, withSafetyModeUserFields: true })
    );
    const feats = encodeURIComponent(X_GQL_FEATURES);

    for (const qid of X_GQL_QIDS) {
      try {
        const gRes = await fetch(
          `https://api.x.com/graphql/${qid}/UserByScreenName?variables=${vars}&features=${feats}`,
          {
            headers: {
              Authorization: X_WEB_BEARER,
              'x-guest-token': guestToken,
              'User-Agent': 'Mozilla/5.0',
            },
            signal: AbortSignal.timeout(5500),
          }
        );
        if (!gRes.ok) continue;
        const j = await gRes.json();
        const result = j?.data?.user?.result;
        if (!result) continue;
        if (result.__typename === 'UserUnavailable') {
          return { unavailable: true, reason: result.reason || 'Unavailable' };
        }
        const legacy = result.legacy || {};
        const avatar = upgradeAvatarUrl(
          legacy.profile_image_url_https || result.avatar?.image_url || ''
        );
        const banner = legacy.profile_banner_url || '';
        if (avatar || banner) {
          return {
            img: avatar,
            banner,
            name: legacy.name || result.core?.name || '',
            source: 'x-graphql',
          };
        }
      } catch {
        // try next queryId
      }
    }
  } catch {
    // ignore and fallback
  }
  return null;
}

async function fetchViaFxTwitter(handle) {
  try {
    const r = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(handle)}`, {
      headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (!r.ok) return null;
    const fx = await r.json();
    const img = upgradeAvatarUrl(fx?.user?.avatar_url || '');
    const banner = String(fx?.user?.banner_url || '');
    if (img || banner) return { img, banner, source: 'fxtwitter' };
  } catch {
    // ignore
  }
  return null;
}

async function fetchViaSyndication(handle) {
  try {
    const r = await fetch(
      `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(handle)}`,
      {
        headers: { 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!r.ok) return null;
    const html = await r.text();
    const bMatch = html.match(/https:\/\/pbs\.twimg\.com\/profile_banners\/[^"'\\<\s]+/);
    const aMatch = html.match(/https:\/\/pbs\.twimg\.com\/profile_images\/[^"'\\<\s]+/);
    const img = upgradeAvatarUrl(aMatch?.[0] || '');
    const banner = bMatch?.[0] || '';
    if (img || banner) return { img, banner, source: 'syndication' };
  } catch {
    // ignore
  }
  return null;
}

async function fetchViaUnavatar(handle) {
  try {
    const r = await fetch(`https://unavatar.io/x/${encodeURIComponent(handle)}?json`, {
      signal: AbortSignal.timeout(4500),
    });
    if (!r.ok) return null;
    const j = await r.json();
    if (j?.url && !String(j.url).includes('fallback')) {
      return { img: upgradeAvatarUrl(j.url), banner: '', source: 'unavatar' };
    }
  } catch {
    // ignore
  }
  return null;
}

export async function extractXProfileData(rawHandle, options = {}) {
  const handle = cleanXHandle(rawHandle);
  if (!handle || !/^[A-Za-z0-9_]{1,15}$/.test(handle)) {
    return { status: 400, payload: { ok: false, error: 'يوزر تويتر X غير صالح' } };
  }

  const wantInline = Boolean(options.inline);
  const mode = ['avatar', 'banner', 'both'].includes(options.mode) ? options.mode : 'both';

  let img = '';
  let banner = '';
  let source = '';

  const gql = await fetchViaXGraphQL(handle);
  if (gql?.unavailable) {
    return { status: 404, payload: { ok: false, error: 'حساب X غير متاح أو موقوف' } };
  }
  if (gql) {
    img = gql.img || '';
    banner = gql.banner || '';
    source = gql.source || '';
  }

  if (!img || !banner) {
    const fx = await fetchViaFxTwitter(handle);
    if (fx) {
      if (!img && fx.img) img = fx.img;
      if (!banner && fx.banner) banner = fx.banner;
      if (!source) source = fx.source;
    }
  }

  if (!img || !banner) {
    const syn = await fetchViaSyndication(handle);
    if (syn) {
      if (!img && syn.img) img = syn.img;
      if (!banner && syn.banner) banner = syn.banner;
      if (!source) source = syn.source;
    }
  }

  if (!img && mode !== 'banner') {
    const ua = await fetchViaUnavatar(handle);
    if (ua?.img) {
      img = ua.img;
      if (!source) source = ua.source;
    }
  }

  const resolvedBanner = banner ? await resolveBannerVariant(banner) : '';

  let imgDataUrl = '';
  let bannerDataUrl = '';
  if (wantInline) {
    const [iData, bData] = await Promise.all([
      mode !== 'banner' && img ? fetchImageAsDataUrl(img) : Promise.resolve(''),
      mode !== 'avatar' && resolvedBanner ? fetchImageAsDataUrl(resolvedBanner) : Promise.resolve(''),
    ]);
    imgDataUrl = iData;
    bannerDataUrl = bData;
  }

  return {
    status: 200,
    payload: {
      ok: Boolean(img || resolvedBanner),
      handle,
      img: mode === 'banner' ? '' : img,
      banner: mode === 'avatar' ? '' : resolvedBanner,
      imgDataUrl,
      bannerDataUrl,
      hasBannerOnProfile: Boolean(resolvedBanner),
      source,
    },
  };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  let body = {};
  if (req.method === 'POST') {
    body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  }

  const handle = body.handle || req.query?.handle || '';
  const mode = body.mode || req.query?.mode || 'both';
  const inline = body.inline === true || req.query?.inline === '1';

  const result = await extractXProfileData(handle, { mode, inline });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(result.status).json(result.payload);
}
