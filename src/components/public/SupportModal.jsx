import React, { useState } from 'react';
import { getVoterToken, supabase } from '../../lib/supabase';

export function SupportModal({ onClose }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [message, setMessage] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim() || !message.trim()) {
      setStatus('اكتب اسمك والمشكلة');
      return;
    }
    setBusy(true);
    setStatus('');
    try {
      const { error } = await supabase.from('support_tickets').insert({
        requester_token: getVoterToken(),
        name: name.trim().slice(0, 24),
        contact: contact.trim().slice(0, 40),
        message: message.trim().slice(0, 500),
        status: 'جديد',
        internal_note: '',
      });
      if (error) throw error;
      setStatus('وصلت رسالتك للإدارة بنجاح ✓');
      setName('');
      setContact('');
      setMessage('');
    } catch {
      setBusy(false);
      setStatus('ما انبعتت، جرب كمان مرة');
    }
  };

  return (
    <div className="ov">
      <div className="box en">
        <h2>الدعم الفني</h2>
        <div className="bd">
          <label>
            اسمك
            <input
              maxLength={24}
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={{ border: '2px solid #ffb02e55', borderRadius: 14, padding: 10, marginTop: 4 }}
            />
          </label>
          <label>
            يوزرك للتواصل
            <input
              maxLength={40}
              dir="ltr"
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              style={{ border: '2px solid #ffb02e55', borderRadius: 14, padding: 10, marginTop: 4 }}
            />
          </label>
          <label>
            المشكلة
            <textarea
              maxLength={500}
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        </div>
        <p className="er" role="status">
          {status}
        </p>
        <div className="ft">
          <button type="button" className="go" disabled={busy} onClick={submit}>
            {busy ? 'تم الإرسال' : 'إرسال'}
          </button>
          <button type="button" className="bk" onClick={onClose}>
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
}
