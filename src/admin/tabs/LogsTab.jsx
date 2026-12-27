import React, { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export function LogsTab() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    supabase
      .from('audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
      .then(({ data }) => {
        if (!active) return;
        if (data) setLogs(data);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <section className="adm-c">جاري تحميل السجل...</section>;

  return (
    <section className="adm-c">
      <h2>📜 سجل العمليات الإدارية</h2>
      {!logs.length ? (
        <p>لسا ما في عمليات مسجلة</p>
      ) : (
        logs.map((l) => (
          <p
            key={l.id}
            style={{ padding: '8px 0', borderBottom: '1px dashed #ffffff1a', fontSize: 13 }}
          >
            <b>{new Date(l.created_at).toLocaleString('ar-SA')}</b> · {l.actor_name} ·{' '}
            <span style={{ color: '#ffc857' }}>{l.action}</span>{' '}
            {l.details && Object.keys(l.details).length ? (
              <small dir="ltr" style={{ color: '#b8afd0' }}>
                {JSON.stringify(l.details)}
              </small>
            ) : null}
          </p>
        ))
      )}
    </section>
  );
}
