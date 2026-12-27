import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

export function MessagesTab({ profile, initialRecipient, onToast }) {
  const [recipients, setRecipients] = useState([]);
  const [messages, setMessages] = useState([]);
  const [toToken, setToToken] = useState(initialRecipient?.token || 'all');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (initialRecipient?.token) {
      setToToken(initialRecipient.token);
    }
  }, [initialRecipient]);

  const loadAll = useCallback(async () => {
    const [{ data: recs }, { data: msgs }] = await Promise.all([
      supabase.rpc('get_message_recipients'),
      supabase.from('admin_messages').select('*').order('created_at', { ascending: false }),
    ]);
    if (Array.isArray(recs)) setRecipients(recs);
    if (Array.isArray(msgs)) setMessages(msgs);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const sendMessage = async () => {
    const clean = body.trim().slice(0, 300);
    if (!clean) {
      onToast('اكتب الرسالة');
      return;
    }

    const label =
      toToken === 'all'
        ? 'الجميع'
        : recipients.find((r) => r.voter_token === toToken)?.voter_name ||
          (initialRecipient?.token === toToken ? initialRecipient.name : 'صاحب تذكرة');

    const { error } = await supabase.from('admin_messages').insert({
      recipient_token: toToken,
      recipient_label: label,
      body: clean,
      created_by: profile.user_id,
    });

    if (!error) {
      setBody('');
      // Instant live push signal to connected voters
      try {
        const ch = supabase.channel('l1-live-alerts');
        ch.subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await ch.send({
              type: 'broadcast',
              event: 'new_admin_message',
              payload: { recipient: toToken, ts: Date.now() },
            });
            setTimeout(() => supabase.removeChannel(ch), 300);
          }
        });
      } catch {
        // polling fallback remains active
      }
      await recordAuditLog(profile, 'إرسال رسالة', { to: label });
      await loadAll();
      onToast('تم إرسال الرسالة فوراً ✓');
    } else {
      onToast('تعذر الإرسال');
    }
  };

  const deleteMsg = async (id) => {
    const { error } = await supabase.from('admin_messages').delete().eq('id', id);
    if (!error) {
      await loadAll();
      onToast('تم الحذف');
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل الرسائل...</section>;

  const options = [
    { token: 'all', name: '📢 الجميع' },
    ...recipients.map((r) => ({ token: r.voter_token, name: r.voter_name })),
  ];
  if (
    initialRecipient?.token &&
    initialRecipient.token !== 'all' &&
    !options.some((o) => o.token === initialRecipient.token)
  ) {
    options.push({
      token: initialRecipient.token,
      name: `${initialRecipient.name || 'صاحب التذكرة'} (تذكرة)`,
    });
  }

  return (
    <div>
      <section className="adm-c">
        <h2>✉️ رسالة مباشرة</h2>
        <label>
          إلى
          <select value={toToken} onChange={(e) => setToToken(e.target.value)}>
            {options.map((o) => (
              <option key={o.token} value={o.token}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          الرسالة
          <textarea
            maxLength={300}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
        <div className="adm-chips">
          {['شكراً لمشاركتك 💛', 'التصويت رح يسكر قريب ⏳', 'انحلت مشكلتك ✅'].map((q) => (
            <button key={q} type="button" className="ch" onClick={() => setBody(q)}>
              {q}
            </button>
          ))}
        </div>
        <button type="button" className="gold" onClick={sendMessage}>
          🚀 إرسال
        </button>
      </section>

      {messages.map((m) => (
        <section className="adm-c" key={m.id}>
          <h2>إلى: {m.recipient_label}</h2>
          <p>{m.body}</p>
          <div className="adm-row" style={{ justifyContent: 'start' }}>
            <button type="button" className="red" onClick={() => deleteMsg(m.id)}>
              🗑️ حذف
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
