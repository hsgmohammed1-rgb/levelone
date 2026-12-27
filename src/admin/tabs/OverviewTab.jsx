import React, { useEffect, useState } from 'react';
import { ADMIN_SECTIONS, CATEGORIES, safeHex } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { AdminAvatar, AdminBars } from '../AdminHelpers';

export function OverviewTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    supabase.rpc('get_admin_overview').then(({ data: res, error: err }) => {
      if (!active) return;
      if (err) setError(err.message);
      else setData(res);
    });
    return () => {
      active = false;
    };
  }, []);

  if (error) return <section className="adm-c">تعذر تحميل الرئيسية: {error}</section>;
  if (!data) return <section className="adm-c">جاري التحميل...</section>;

  const voters = Number(data.voters || 0);
  const picks = Number(data.picks || 0);
  const completionPct = voters ? Math.round((picks / voters / CATEGORIES.length) * 100) : 0;
  const topMod = data.top_mod;

  const iconOf = (key) => {
    const s = ADMIN_SECTIONS.find((x) => x.key === key);
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d={s?.icon || ''} />
      </svg>
    );
  };

  const stats = [
    ['vot', 'المشاركين', voters, '#ffc857'],
    ['mods', 'المرشحين', Number(data.mods || 0), '#b48cff'],
    ['res', 'الأصوات', picks, '#53e88b'],
    ['req', 'الطلبات', Number(data.requests || 0), '#4ab8ff'],
    ['sup', 'دعم مفتوح', Number(data.open_tickets || 0), '#ff7a95'],
  ];

  const topCatBars = (data.top_categories || []).map((c) => [
    CATEGORIES[c.category_id]?.[0] || `فئة ${c.category_id}`,
    Number(c.count || 0),
  ]);

  return (
    <div>
      <div className="adm-hero" style={{ '--m': safeHex(topMod?.color || '#ffc857') }}>
        <AdminAvatar mod={topMod || { name: '—' }} />
        <div>
          <small>متصدر الحفل</small>
          <h2>👑 {topMod?.name || '—'}</h2>
          <p>{Number(topMod?.total_points || 0)} نقطة</p>
        </div>
      </div>

      {Array.isArray(data.recent_voters) && data.recent_voters.length ? (
        <div className="adm-tick">
          <span>
            {data.recent_voters
              .map((v) => `${v.is_streamer ? '⭐ ' : '🗳️ '}${v.voter_name} صوّت`)
              .join('   •   ')}
          </span>
        </div>
      ) : null}

      <div className="adm-g st">
        {stats.map(([k, label, num, color]) => (
          <div className="adm-c" key={k}>
            <div className="adm-ic" style={{ '--k': color }}>
              {iconOf(k)}
            </div>
            <div className="num">{num}</div>
            {label}
          </div>
        ))}
      </div>

      <div className="adm-g">
        <section className="adm-c">
          <h2>إكمال التصويت</h2>
          <div className="adm-ring" style={{ '--p': `${completionPct}%` }}>
            {completionPct}%
          </div>
        </section>
        <section className="adm-c">
          <h2>أكثر الفئات تصويتاً</h2>
          <AdminBars items={topCatBars} />
        </section>
      </div>
    </div>
  );
}
