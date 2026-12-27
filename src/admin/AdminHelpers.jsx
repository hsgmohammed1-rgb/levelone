import React from 'react';
import { isValidPicUrl, safeHex } from '../lib/constants';
import { supabase } from '../lib/supabase';

export function AdminAvatar({ mod }) {
  if (isValidPicUrl(mod?.img_url)) {
    return <img className="adm-av" src={mod.img_url} alt={mod.name || ''} />;
  }
  const ch = [...String(mod?.name || '؟')][0] || '؟';
  return <span className="adm-av">{ch}</span>;
}

export function AdminBanner({ mod }) {
  return (
    <div className="adm-bn" style={{ '--m': safeHex(mod?.color) }}>
      {isValidPicUrl(mod?.banner_url) ? <img src={mod.banner_url} alt="" /> : null}
    </div>
  );
}

export function AdminBars({ items }) {
  const top = Math.max(1, ...items.map((x) => Number(x[1]) || 0));
  if (!items.length) return <p style={{ color: '#a99fc0', fontSize: 13 }}>ما في بيانات حالياً</p>;
  return items.map(([label, count], idx) => (
    <div className="adm-bar" key={label}>
      <span>
        {idx === 0 && count > 0 ? '👑 ' : ''}
        {label}
      </span>
      <span>
        <i style={{ '--w': `${(Number(count) / top) * 100}%` }} />
      </span>
      <b>{count}</b>
    </div>
  ));
}

export async function recordAuditLog(profile, action, details = {}) {
  try {
    await supabase.from('audit_logs').insert({
      actor_id: profile.user_id,
      actor_name: `${profile.display_name} (${profile.role_label})`,
      action,
      details,
    });
  } catch {
    // non-fatal
  }
}
