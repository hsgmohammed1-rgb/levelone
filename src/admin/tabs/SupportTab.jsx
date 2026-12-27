import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

export function SupportTab({ profile, canMessage, onReplyToToken, onToast }) {
  const [tickets, setTickets] = useState([]);
  const [filter, setFilter] = useState('الكل');
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(true);

  const loadTickets = useCallback(async () => {
    const { data } = await supabase
      .from('support_tickets')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) {
      setTickets(data);
      const map = {};
      data.forEach((t) => {
        map[t.id] = t.internal_note || '';
      });
      setNotes(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const setTicketStatus = async (t, status) => {
    const note = notes[t.id] ?? '';
    const { error } = await supabase
      .from('support_tickets')
      .update({
        status,
        internal_note: note,
        assigned_to: profile.user_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', t.id);

    if (!error) {
      await recordAuditLog(profile, 'تحديث تذكرة دعم', { name: t.name, status });
      await loadTickets();
      onToast('تم تحديث التذكرة ✓');
    }
  };

  const deleteTicket = async (t) => {
    if (!window.confirm('حذف التذكرة؟')) return;
    const { error } = await supabase.from('support_tickets').delete().eq('id', t.id);
    if (!error) {
      await recordAuditLog(profile, 'حذف تذكرة دعم', { name: t.name });
      await loadTickets();
      onToast('تم الحذف');
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل تذاكر الدعم...</section>;

  const visible = tickets.filter((t) => filter === 'الكل' || t.status === filter);

  return (
    <div>
      <div className="adm-chips">
        {['الكل', 'جديد', 'قيد الحل', 'محلول'].map((s) => (
          <button
            key={s}
            type="button"
            className={`ch ${filter === s ? 'on' : ''}`}
            onClick={() => setFilter(s)}
          >
            {s}
          </button>
        ))}
      </div>

      {!visible.length ? (
        <section className="adm-c">
          <p>ما في تذاكر ضمن هذا التصنيف</p>
        </section>
      ) : (
        <div className="adm-g">
          {visible.map((t) => (
            <section className="adm-c" key={t.id}>
              <h2>🎫 {t.name}</h2>
              <span className="adm-live">{t.status}</span>
              <p style={{ marginTop: 10 }}>{t.message}</p>
              {t.contact ? (
                <p dir="ltr" style={{ color: '#b8afd0', fontSize: 13, marginTop: 6 }}>
                  {t.contact}
                </p>
              ) : null}
              <textarea
                placeholder="ملاحظة داخلية"
                value={notes[t.id] ?? ''}
                onChange={(e) => setNotes((n) => ({ ...n, [t.id]: e.target.value }))}
                style={{ marginTop: 10 }}
              />
              <div className="adm-row">
                <button type="button" onClick={() => setTicketStatus(t, 'قيد الحل')}>
                  ⏳ قيد الحل
                </button>
                <button type="button" className="gold" onClick={() => setTicketStatus(t, 'محلول')}>
                  ✅ محلول
                </button>
                {canMessage && t.requester_token ? (
                  <button
                    type="button"
                    onClick={() => onReplyToToken(t.requester_token, t.name)}
                  >
                    💬 رد
                  </button>
                ) : null}
                <button type="button" className="red" onClick={() => deleteTicket(t)}>
                  🗑️
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
