export const KICK_VERIFY_CHANNEL = 'hsg2';
export const KICK_VERIFY_URL = 'https://kick.com/hsg2';
export const KICK_VERIFY_CHANNEL_ID = '38684766';
export const KICK_VERIFY_CHATROOM_ID = '38396435';

const KICK_PUSHER_WS =
  'wss://ws-us2.pusher.com/app/32cbd69e4b950bf97679?protocol=7&client=js&version=7.6.0&flash=false';

export const ACTIVE_MOD_REQ_STORAGE_KEY = 'l1_active_mod_req_v1';

export function saveActiveModRequestId(reqId) {
  try {
    if (reqId) localStorage.setItem(ACTIVE_MOD_REQ_STORAGE_KEY, reqId);
    else localStorage.removeItem(ACTIVE_MOD_REQ_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getActiveModRequestId() {
  try {
    return localStorage.getItem(ACTIVE_MOD_REQ_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function normalizeKickHandle(val) {
  return String(val || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?kick\.com\/?/i, '')
    .replace(/^@/, '')
    .split(/[\/?#]/)[0]
    .toLowerCase()
    .replace(/-/g, '_');
}

export function kickSenderMatches(msg, expectedHandle) {
  const expected = normalizeKickHandle(expectedHandle);
  if (!expected) return false;
  const senderUser = normalizeKickHandle(msg?.sender?.username || msg?.sender || '');
  const senderSlug = normalizeKickHandle(msg?.sender?.slug || '');
  return senderUser === expected || senderSlug === expected;
}

export async function fetchHsg2ChatMessages() {
  const ts = Date.now();
  const urls = [
    `/kick-api/channels/${KICK_VERIFY_CHANNEL_ID}/messages?_t=${ts}`,
    `https://kick.com/api/v2/channels/${KICK_VERIFY_CHANNEL_ID}/messages?_t=${ts}`,
    `https://kick.com/api/v2/channels/${KICK_VERIFY_CHANNEL}/messages?_t=${ts}`,
  ];

  for (const url of urls) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6000),
      });
      if (!res.ok) continue;
      const json = await res.json();
      const list = json?.data?.messages;
      if (Array.isArray(list)) {
        return list.map((m) => ({
          id: String(m.id || ''),
          content: String(m.content || ''),
          created_at: m.created_at || new Date().toISOString(),
          sender: {
            username: m.sender?.username || '',
            slug: m.sender?.slug || '',
          },
          senderName: m.sender?.username || m.sender?.slug || 'مستخدم',
        }));
      }
    } catch {
      // try next URL
    }
  }
  throw new Error('تعذر الاتصال بشات kick.com/hsg2 حالياً');
}

/**
 * Connects live to Kick Pusher WebSocket for chatrooms.38396435.v2 so incoming
 * chat messages trigger verification in <1s alongside REST polling.
 */
export function subscribeHsg2ChatWebSocket({ onMessage, onStatus }) {
  let ws = null;
  let closed = false;
  let pingTimer = null;

  try {
    ws = new WebSocket(KICK_PUSHER_WS);

    ws.onopen = () => {
      if (closed) return;
      onStatus?.('live');
      ws.send(
        JSON.stringify({
          event: 'pusher:subscribe',
          data: {
            auth: '',
            channel: `chatrooms.${KICK_VERIFY_CHATROOM_ID}.v2`,
          },
        })
      );
      pingTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ event: 'pusher:ping', data: {} }));
        }
      }, 25000);
    };

    ws.onmessage = (ev) => {
      try {
        const frame = JSON.parse(ev.data);
        if (frame?.event === 'App\\Events\\ChatMessageEvent' && frame.data) {
          const payload = typeof frame.data === 'string' ? JSON.parse(frame.data) : frame.data;
          onMessage?.({
            id: String(payload.id || ''),
            content: String(payload.content || ''),
            created_at: payload.created_at || new Date().toISOString(),
            sender: {
              username: payload.sender?.username || '',
              slug: payload.sender?.slug || '',
            },
            senderName: payload.sender?.username || payload.sender?.slug || 'مستخدم',
          });
        }
      } catch {
        // ignore non-chat frames
      }
    };

    ws.onerror = () => {
      if (!closed) onStatus?.('polling');
    };

    ws.onclose = () => {
      if (!closed) onStatus?.('polling');
    };
  } catch {
    onStatus?.('polling');
  }

  return () => {
    closed = true;
    if (pingTimer) clearInterval(pingTimer);
    try {
      ws?.close();
    } catch {
      // ignore
    }
  };
}
