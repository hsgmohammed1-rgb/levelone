import React, { useEffect, useState } from 'react';
import { CATEGORIES, safeHex } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { AdminAvatar, AdminBars } from '../AdminHelpers';

export function ResultsTab() {
  const [rc, setRc] = useState(0);
  const [rows, setRows] = useState([]);
  const [mods, setMods] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.rpc('get_admin_results'),
      supabase.from('mods').select('id, name, color, img_url').eq('is_hidden', false),
    ]).then(([resRpc, modsRes]) => {
      if (!active) return;
      if (Array.isArray(resRpc.data)) setRows(resRpc.data);
      if (Array.isArray(modsRes.data)) setMods(modsRes.data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <section className="adm-c">جاري فرز الأصوات...</section>;

  const catRows = rows
    .filter((r) => r.category_id === rc)
    .sort((a, b) => Number(b.points) - Number(a.points));

  const podiumOrder = [1, 0, 2].filter((i) => catRows[i]);

  return (
    <div>
      <div className="adm-chips">
        {CATEGORIES.map((c, i) => (
          <button
            key={i}
            type="button"
            className={`ch ${rc === i ? 'on' : ''}`}
            onClick={() => setRc(i)}
          >
            {c[0]}
          </button>
        ))}
      </div>

      <section className="adm-c">
        <h2>{CATEGORIES[rc][0]}</h2>
        <div className="adm-pod">
          {podiumOrder.map((i) => {
            const item = catRows[i];
            const m = mods.find((x) => x.id === item.mod_id || x.name === item.mod_name) || {
              name: item.mod_name,
            };
            return (
              <div key={item.mod_id} style={{ '--m': safeHex(m.color) }}>
                <AdminAvatar mod={m} />
                <br />
                <span>{m.name}</span>
                <b style={{ height: `${[120, 90, 68][i]}px` }}>
                  {['🥇', '🥈', '🥉'][i]}
                  <small>{item.points}</small>
                </b>
              </div>
            );
          })}
        </div>

        <AdminBars items={catRows.map((r) => [r.mod_name, Number(r.points)])} />
      </section>
    </div>
  );
}

export function WinnersTab({ onToast }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    supabase.rpc('get_admin_results').then(({ data }) => {
      if (!active) return;
      if (Array.isArray(data)) setRows(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <section className="adm-c">جاري حساب الفائزين...</section>;

  const winners = CATEGORIES.map((c, i) => {
    const catRows = rows.filter((r) => r.category_id === i);
    const top = Math.max(0, ...catRows.map((r) => Number(r.points)));
    const names = top > 0 ? catRows.filter((r) => Number(r.points) === top).map((r) => r.mod_name).join(' و ') : '—';
    return [c[0], names, top];
  });

  const copyAnnouncement = async () => {
    const txt = '🏆 نتائج حفل المودات\n' + winners.map(([c, n]) => `${c}: ${n}`).join('\n');
    try {
      await navigator.clipboard.writeText(txt);
      onToast('تم نسخ إعلان الفائزين ✓');
    } catch {
      onToast('تعذر النسخ');
    }
  };

  return (
    <div>
      <div className="adm-g">
        {winners.map(([cat, name, pts]) => (
          <div className="adm-c adm-star" key={cat}>
            <small>{cat}</small>
            <h2>🏆 {name}</h2>
            <p>{pts} نقطة</p>
          </div>
        ))}
      </div>
      <button type="button" className="gold" onClick={copyAnnouncement}>
        📋 انسخ إعلان الفائزين
      </button>
    </div>
  );
}
