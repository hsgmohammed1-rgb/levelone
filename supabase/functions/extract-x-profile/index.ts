const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { handle } = await req.json();
    const clean = String(handle || '')
      .trim()
      .replace(/^https?:\/\/(www\.)?(x|twitter)\.com\/?/i, '')
      .replace(/^@/, '')
      .split(/[\/?#]/)[0];

    if (!clean || !/^[A-Za-z0-9_]{1,15}$/.test(clean)) {
      return new Response(JSON.stringify({ error: 'Invalid X username' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    let img = '';
    let banner = '';

    // 1. Try FxTwitter API for reliable X avatar + banner
    try {
      const fxRes = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(clean)}`, {
        headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(5000),
      });
      if (fxRes.ok) {
        const fx = await fxRes.json();
        if (fx?.user?.avatar_url) {
          img = String(fx.user.avatar_url).replace('_normal.', '_400x400.');
        }
        if (fx?.user?.banner_url) {
          banner = String(fx.user.banner_url);
        }
      }
    } catch {
      // continue to fallbacks
    }

    // 2. Fallback to unavatar for avatar URL if still missing
    if (!img) {
      try {
        const uRes = await fetch(`https://unavatar.io/x/${encodeURIComponent(clean)}?json`, {
          signal: AbortSignal.timeout(4500),
        });
        if (uRes.ok) {
          const uJson = await uRes.json();
          if (uJson?.url && !String(uJson.url).includes('fallback')) {
            img = String(uJson.url).replace('_normal.', '_400x400.');
          }
        }
      } catch {
        // ignore timeout
      }
    }

    // 3. Fallback to X syndication profile for avatar + banner if still missing
    if (!img || !banner) {
      try {
        const sRes = await fetch(
          `https://syndication.twitter.com/srv/timeline-profile/screen-name/${encodeURIComponent(clean)}`,
          {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(5000),
          }
        );
        if (sRes.ok) {
          const html = await sRes.text();
          if (!banner) {
            const bMatch = html.match(/https:\/\/pbs\.twimg\.com\/profile_banners\/[^"\\<\s]+/);
            if (bMatch) banner = bMatch[0];
          }
          if (!img) {
            const aMatch = html.match(/https:\/\/pbs\.twimg\.com\/profile_images\/[^"\\<\s]+/);
            if (aMatch) img = aMatch[0].replace('_normal.', '_400x400.');
          }
        }
      } catch {
        // ignore timeout
      }
    }

    return new Response(JSON.stringify({ img, banner }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
