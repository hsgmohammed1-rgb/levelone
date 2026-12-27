import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const KICK_OWNER_CHANNEL = 'hsg2';
const KICK_OWNER_CHANNEL_ID = '38684766';

function normalizeKick(val: string) {
  return String(val || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?kick\.com\/?/i, '')
    .replace(/^@/, '')
    .split(/[\/?#]/)[0]
    .toLowerCase()
    .replace(/-/g, '_');
}

async function fetchOwnerChatMessages() {
  const urls = [
    `https://kick.com/api/v2/channels/${KICK_OWNER_CHANNEL_ID}/messages`,
    `https://kick.com/api/v2/channels/${KICK_OWNER_CHANNEL}/messages`,
  ];
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      if (Array.isArray(json?.data?.messages)) {
        return json.data.messages;
      }
    } catch {
      // try next URL
    }
  }
  return [];
}

async function fetchKickMedia(handle: string) {
  const clean = String(handle || '').trim().replace(/^@/, '').toLowerCase();
  if (!clean) return { img: '', banner: '' };
  try {
    const res = await fetch(`https://kick.com/api/v2/channels/${encodeURIComponent(clean)}`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return { img: '', banner: '' };
    const d = await res.json();
    return {
      img: d?.user?.profile_pic || '',
      banner: d?.banner_image?.url || '',
    };
  } catch {
    return { img: '', banner: '' };
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const db = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { request_id, requester_token, kick_img = '', kick_banner = '' } = await req.json();
    if (!request_id || !requester_token) {
      return new Response(JSON.stringify({ error: 'Missing request_id or requester_token' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const { data: reqRow, error: reqErr } = await db
      .from('mod_requests')
      .select('*')
      .eq('id', request_id)
      .eq('requester_token', requester_token)
      .single();

    if (reqErr || !reqRow) {
      return new Response(JSON.stringify({ error: 'Request not found' }), {
        status: 404,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (reqRow.status !== 'awaiting_verification') {
      return new Response(
        JSON.stringify({
          ok: reqRow.status === 'auto_applied' || reqRow.status === 'pending',
          status: reqRow.status,
          applied: reqRow.status === 'auto_applied',
          rejected: reqRow.status === 'rejected',
          reject_reason: reqRow.reject_reason,
          mod_name: reqRow.target_mod_name || reqRow.name,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const messages = await fetchOwnerChatMessages();
    const minTs = Date.parse(reqRow.created_at) - 90_000;
    const targetCode = String(reqRow.verify_code || '').toUpperCase();
    const expectedNorm = normalizeKick(reqRow.verify_kick_username);

    let matchedMsg = null;
    let wrongMsg = null;

    for (const m of messages) {
      const msgTs = Date.parse(m.created_at);
      if (Number.isFinite(msgTs) && msgTs < minTs) continue;
      const content = String(m.content || '').toUpperCase();
      if (!targetCode || !content.includes(targetCode)) continue;

      const senderUser = m.sender?.username || '';
      const senderSlug = m.sender?.slug || '';
      if (normalizeKick(senderUser) === expectedNorm || normalizeKick(senderSlug) === expectedNorm) {
        matchedMsg = m;
        break;
      } else {
        wrongMsg = m;
      }
    }

    if (!matchedMsg && !wrongMsg) {
      return new Response(
        JSON.stringify({
          ok: false,
          waiting: true,
          recent_messages: messages.slice(0, 6).map((m: any) => ({
            id: m.id,
            sender: m.sender?.username || m.sender?.slug || '؟',
            content: m.content,
            created_at: m.created_at,
          })),
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const chosenMsg = matchedMsg || wrongMsg;
    const chosenSender = chosenMsg.sender?.username || chosenMsg.sender?.slug || '';
    let finalKickImg = kick_img;
    let finalKickBanner = kick_banner;

    if (matchedMsg && reqRow.avatar_source === 'kick' && (!finalKickImg || !finalKickBanner)) {
      const handle = reqRow.kick || reqRow.verify_kick_username;
      const fetched = await fetchKickMedia(handle);
      if (!finalKickImg) finalKickImg = fetched.img;
      if (!finalKickBanner) finalKickBanner = fetched.banner;
    }

    const { data: rpcRes, error: rpcErr } = await db.rpc('verify_and_finalize_mod_request', {
      p_request_id: reqRow.id,
      p_requester_token: requester_token,
      p_chat_sender: chosenSender,
      p_chat_message_id: String(chosenMsg.id || ''),
      p_chat_content: String(chosenMsg.content || ''),
      p_chat_created_at: chosenMsg.created_at || new Date().toISOString(),
      p_kick_img: finalKickImg || '',
      p_kick_banner: finalKickBanner || '',
    });

    if (rpcErr) {
      return new Response(JSON.stringify({ error: rpcErr.message }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify(rpcRes), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
