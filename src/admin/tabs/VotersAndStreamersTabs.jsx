import React, { useCallback, useEffect, useState } from 'react';
import { CATEGORIES } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

export function VotersTab({ profile, onToast }) {
  const [voters, setVoters] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadVoters = useCallback(async () => {
    const { data } = await supabase.rpc('get_admin_voters');
    if (Array.isArray(data)) setVoters(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadVoters();
  }, [loadVoters]);

  const deleteVoter = async (v) => {
    if (!window.confirm(`حذف كل أصوات ${v.voter_name}؟`)) return;
    const { error } = await supabase.rpc('delete_voter_votes', { p_voter_token: v.voter_token });
    if (!error) {
      await recordAuditLog(profile, 'حذف أصوات مصوت', { voter: v.voter_name });
      await loadVoters();
      onToast('تم حذف الأصوات');
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل المصوتين...</section>;

  const filtered = voters.filter((v) =>
    String(v.voter_name || '').toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div>
      <input
        placeholder="🔎 ابحث باسم المصوت"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p>&nbsp;</p>
      <div className="adm-g">
        {filtered.map((v) => {
          const picks = v.picks || {};
          return (
            <details className="adm-c" key={v.voter_token}>
              <summary>
                {v.voter_name} · {Object.keys(picks).length}/{CATEGORIES.length}
              </summary>
              {Object.entries(picks).map(([ci, modName]) => (
                <p key={ci}>
                  {CATEGORIES[ci]?.[0] || `فئة ${ci}`}: <b>{modName}</b>
                </p>
              ))}
              <div className="adm-row">
                <button type="button" className="red" onClick={() => deleteVoter(v)}>
                  🗑️ حذف الصوت
                </button>
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

export function StreamersTab({ profile, onToast }) {
  const [streamers, setStreamers] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);

  const loadStreamers = useCallback(async () => {
    const { data } = await supabase.rpc('get_admin_streamers');
    if (Array.isArray(data)) setStreamers(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadStreamers();
  }, [loadStreamers]);

  const toggleStreamer = async (v) => {
    if (v.is_streamer) {
      await supabase.from('streamer_weights').delete().eq('voter_token', v.voter_token);
      await recordAuditLog(profile, 'إلغاء اعتماد ستريمر', { voter: v.voter_name });
    } else {
      await supabase.from('streamer_weights').upsert({
        voter_token: v.voter_token,
        voter_name: v.voter_name,
        weight: 5,
        granted_by: profile.user_id,
      });
      await recordAuditLog(profile, 'اعتماد ستريمر (5 نقاط)', { voter: v.voter_name });
    }
    await loadStreamers();
    onToast('تم التحديث ✓');
  };

  if (loading) return <section className="adm-c">جاري تحميل الستريمرز...</section>;

  const activeCount = streamers.filter((s) => s.is_streamer).length;
  const filtered = streamers.filter((v) =>
    String(v.voter_name || '').toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <div>
      <section className="adm-c">
        <h2>⭐ تصويت الستريمر = 5 نقاط</h2>
        <p>
          المفعّلين: {activeCount} · نقاطهم لكل فئة: {activeCount * 5}
        </p>
      </section>

      <input
        placeholder="🔎 ابحث عن الستريمر"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <p>&nbsp;</p>

      <div className="adm-g">
        {filtered.map((v) => (
          <div className={`adm-c ${v.is_streamer ? 'adm-star' : ''}`} key={v.voter_token}>
            <h3>{v.voter_name}</h3>
            <p>{v.is_streamer ? '⭐ 5 نقاط' : 'نقطة واحدة'}</p>
            <div className="adm-row">
              <button
                type="button"
                className={v.is_streamer ? 'red' : 'gold'}
                onClick={() => toggleStreamer(v)}
              >
                {v.is_streamer ? 'إلغاء' : '⭐ اعتمده ستريمر'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
