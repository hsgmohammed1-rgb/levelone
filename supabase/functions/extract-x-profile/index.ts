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

    // 1. Try X Guest GraphQL API (returns both profile_image_url_https & profile_banner_url)
    try {
      const BEARER = 'Bearer AAAAAAAAAAAAAAAAAAAAANRILgAAAAAAnNwIzUejRCOuH5E6I8xnZz4puTs%3D1Zv7ttfk8LF81IUq16cHjhLTvJu4FA33AGWWjCpTnA';
      const gtRes = await fetch('https://api.x.com/1.1/guest/activate.json', {
        method: 'POST',
        headers: { Authorization: BEARER, 'User-Agent': 'Mozilla/5.0' },
        signal: AbortSignal.timeout(5000),
      });
      if (gtRes.ok) {
        const { guest_token } = await gtRes.json();
        if (guest_token) {
          const vars = encodeURIComponent(JSON.stringify({ screen_name: clean, withSafetyModeUserFields: true }));
          const feats = encodeURIComponent(JSON.stringify({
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
          }));
          const gRes = await fetch(
            `https://api.x.com/graphql/G3KGOASz96M-Qu0nwmGXNg/UserByScreenName?variables=${vars}&features=${feats}`,
            {
              headers: { Authorization: BEARER, 'x-guest-token': guest_token, 'User-Agent': 'Mozilla/5.0' },
              signal: AbortSignal.timeout(5000),
            }
          );
          if (gRes.ok) {
            const gJson = await gRes.json();
            const legacy = gJson?.data?.user?.result?.legacy || {};
            if (legacy.profile_image_url_https) {
              img = String(legacy.profile_image_url_https).replace('_normal.', '_400x400.');
            }
            if (legacy.profile_banner_url) {
              banner = String(legacy.profile_banner_url) + '/1500x500';
            }
          }
        }
      }
    } catch {
      // fallback below
    }

    // 2. Fallback to FxTwitter API if needed
    if (!img || !banner) {
      try {
        const fxRes = await fetch(`https://api.fxtwitter.com/${encodeURIComponent(clean)}`, {
          headers: { Accept: 'application/json', 'User-Agent': 'Mozilla/5.0' },
          signal: AbortSignal.timeout(5000),
        });
        if (fxRes.ok) {
          const fx = await fxRes.json();
          if (!img && fx?.user?.avatar_url) {
            img = String(fx.user.avatar_url).replace('_normal.', '_400x400.');
          }
          if (!banner && fx?.user?.banner_url) {
            banner = String(fx.user.banner_url);
          }
        }
      } catch {
        // continue to fallbacks
      }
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
