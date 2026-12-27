import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORIES } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

function parseUserAgent(ua) {
  const s = String(ua || '');
  if (!s) return 'غير معروف';
  let browser = 'متصفح';
  if (/Edg\//i.test(s)) browser = 'Edge';
  else if (/OPR\//i.test(s)) browser = 'Opera';
  else if (/Chrome\//i.test(s)) browser = 'Chrome';
  else if (/Firefox\//i.test(s)) browser = 'Firefox';
  else if (/Safari\//i.test(s)) browser = 'Safari';

  let os = 'جهاز';
  if (/iPhone|iPad|iOS/i.test(s)) os = 'iOS';
  else if (/Android/i.test(s)) os = 'Android';
  else if (/Windows/i.test(s)) os = 'Windows';
  else if (/Mac OS/i.test(s)) os = 'macOS';
  else if (/Linux/i.test(s)) os = 'Linux';

  return `${browser} · ${os}`;
}

function ipMatchesAnyCidr(ip, bannedList) {
  if (!ip || !bannedList?.length) return false;
  for (const b of bannedList) {
    const cidr = String(b.cidr || '');
    const base = cidr.split('/')[0];
    if (!base) continue;
    if (ip === base) return true;
    if (cidr.endsWith('/24') && ip.includes('.') && base.includes('.')) {
      const p1 = ip.split('.').slice(0, 3).join('.');
      const p2 = base.split('.').slice(0, 3).join('.');
      if (p1 && p1 === p2) return true;
    }
    if (cidr.endsWith('/64') && ip.includes(':') && base.includes(':')) {
      const p1 = ip.split(':').slice(0, 4).join(':');
      const p2 = base.split(':').slice(0, 4).join(':');
      if (p1 && p1 === p2) return true;
    }
  }
  return false;
}

export function UsersTab({ profile, onToast }) {
  const [accounts, setAccounts] = useState([]);
  const [bannedIps, setBannedIps] = useState([]);
  const [callerIp, setCallerIp] = useState('');
  const [schemaMissing, setSchemaMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [filter, setFilter] = useState('all'); // 'all' | 'active' | 'suspended' | 'blocked' | 'ips'
  const [query, setQuery] = useState('');

  // Modal state for Suspend / Block / Delete / Network Ban
  const [actionModal, setActionModal] = useState(null);
  const [modalReason, setModalReason] = useState('');
  const [modalScope, setModalScope] = useState('network'); // 'single' | 'network'
  const [modalBlockAcc, setModalBlockAcc] = useState(true);
  const [modalDelVotes, setModalDelVotes] = useState(false);

  // Manual IP ban inputs
  const [manualIp, setManualIp] = useState('');
  const [manualScope, setManualScope] = useState('single');
  const [manualReason, setManualReason] = useState('');

  const loadData = useCallback(async () => {
    const { data, error } = await supabase.rpc('get_admin_user_accounts');
    if (error) {
      if (error.code === 'PGRST202') setSchemaMissing(true);
      onToast(error.message || 'تعذر تحميل حسابات المستخدمين');
      setLoading(false);
      return;
    }
    setSchemaMissing(false);
    setAccounts(Array.isArray(data?.accounts) ? data.accounts : []);
    setBannedIps(Array.isArray(data?.banned_ips) ? data.banned_ips : []);
    setCallerIp(data?.caller_ip || '');
    setLoading(false);
  }, [onToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    const total = accounts.length;
    const active = accounts.filter((a) => a.status === 'active').length;
    const suspended = accounts.filter((a) => a.status === 'suspended').length;
    const blocked = accounts.filter((a) => a.status === 'blocked').length;
    return { total, active, suspended, blocked, ips: bannedIps.length };
  }, [accounts, bannedIps]);

  const filteredAccounts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return accounts.filter((a) => {
      if (filter !== 'all' && filter !== 'ips' && a.status !== filter) return false;
      if (!q) return true;
      const ipsStr = [a.last_ip, ...(a.known_ips || [])].join(' ').toLowerCase();
      return (
        String(a.voter_name || '').toLowerCase().includes(q) ||
        String(a.username_norm || '').toLowerCase().includes(q) ||
        ipsStr.includes(q) ||
        String(a.ban_reason || '').toLowerCase().includes(q)
      );
    });
  }, [accounts, filter, query]);

  const openModal = (type, acc) => {
    setActionModal({ type, acc });
    setModalReason(acc.ban_reason || '');
    setModalScope('network');
    setModalBlockAcc(true);
    setModalDelVotes(false);
  };

  const quickActivate = async (acc) => {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_manage_voter_account', {
        p_voter_token: acc.voter_token,
        p_action: 'activate',
        p_reason: '',
        p_delete_votes: false,
      });
      if (error) throw error;
      await recordAuditLog(profile, 'إعادة تفعيل حساب مستخدم', { user: acc.voter_name });
      await loadData();
      onToast(`تم تفعيل حساب ${acc.voter_name} ✓`);
    } catch (e) {
      onToast(e?.message || 'تعذر تفعيل الحساب');
    } finally {
      setBusy(false);
    }
  };

  const quickRevokeSessions = async (acc) => {
    if (busy) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_manage_voter_account', {
        p_voter_token: acc.voter_token,
        p_action: 'revoke_sessions',
        p_reason: '',
        p_delete_votes: false,
      });
      if (error) throw error;
      await recordAuditLog(profile, 'إنهاء جلسات مستخدم بكل الأجهزة', { user: acc.voter_name });
      await loadData();
      onToast(`تم إنهاء كل جلسات ${acc.voter_name} ✓`);
    } catch (e) {
      onToast(e?.message || 'تعذر إنهاء الجلسات');
    } finally {
      setBusy(false);
    }
  };

  const confirmModalAction = async () => {
    if (!actionModal || busy) return;
    const { type, acc } = actionModal;
    setBusy(true);
    try {
      if (type === 'ban_ip') {
        const hasAnyIp = Boolean(acc.last_ip || (acc.known_ips && acc.known_ips.length));
        if (!hasAnyIp) {
          onToast('لا يوجد IP مسجّل لهذا الحساب بعد');
          setBusy(false);
          return;
        }
        const { data, error } = await supabase.rpc('admin_ban_account_network', {
          p_voter_token: acc.voter_token,
          p_scope: modalScope,
          p_reason: modalReason.trim() || 'حظر الإنترنت والحساب من الإدارة',
          p_block_account: modalBlockAcc,
          p_delete_votes: modalDelVotes,
        });
        if (error) throw error;
        await recordAuditLog(profile, 'حظر إنترنت / IP مستخدم', {
          user: acc.voter_name,
          scope: modalScope,
          banned_count: data?.banned_count,
          blocked_account: modalBlockAcc,
          deleted_votes: modalDelVotes,
        });
        onToast(`تم حظر إنترنت ${acc.voter_name} بالكامل (${data?.banned_count || 1} نطاق) ✓`);
      } else {
        const { error } = await supabase.rpc('admin_manage_voter_account', {
          p_voter_token: acc.voter_token,
          p_action: type,
          p_reason: modalReason.trim(),
          p_delete_votes: modalDelVotes,
        });
        if (error) throw error;
        const label =
          type === 'suspend'
            ? 'إيقاف مؤقت لحساب مستخدم'
            : type === 'block'
              ? 'عمل بلوك لحساب مستخدم'
              : 'إزالة حساب مستخدم';
        await recordAuditLog(profile, label, {
          user: acc.voter_name,
          reason: modalReason.trim(),
          deleted_votes: modalDelVotes,
        });
        onToast('تم تنفيذ الإجراء بنجاح ✓');
      }

      setActionModal(null);
      await loadData();
    } catch (e) {
      onToast(e?.message || 'حدث خطأ أثناء التنفيذ');
    } finally {
      setBusy(false);
    }
  };

  const handleManualBanIp = async () => {
    const clean = manualIp.trim();
    if (!clean) {
      onToast('أدخل عنوان IP أو نطاق CIDR');
      return;
    }
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('admin_ban_ip', {
        p_ip_or_cidr: clean,
        p_scope: manualScope,
        p_reason: manualReason.trim() || 'حظر يدوي من الإدارة',
        p_voter_token: '',
        p_voter_name: '',
        p_block_account: false,
        p_delete_votes: false,
      });
      if (error) throw error;
      await recordAuditLog(profile, 'إضافة حظر IP يدوي', { cidr: data?.cidr, reason: manualReason.trim() });
      setManualIp('');
      setManualReason('');
      await loadData();
      onToast(`تم حظر ${data?.cidr} ✓`);
    } catch (e) {
      onToast(e?.message?.includes('invalid_ip') ? 'صيغة الـ IP غير صحيحة' : e?.message || 'تعذر الحظر');
    } finally {
      setBusy(false);
    }
  };

  const handleUnbanIp = async (ban) => {
    if (!window.confirm(`رفع الحظر عن ${ban.ip_display} (${ban.cidr})؟`)) return;
    setBusy(true);
    try {
      const { error } = await supabase.rpc('admin_unban_ip', { p_ban_id: ban.id });
      if (error) throw error;
      await recordAuditLog(profile, 'رفع حظر IP', { cidr: ban.cidr, user: ban.target_voter_name });
      await loadData();
      onToast('تم رفع الحظر ✓');
    } catch (e) {
      onToast(e?.message || 'تعذر رفع الحظر');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل حسابات المستخدمين...</section>;

  return (
    <div>
      {schemaMissing ? (
        <section className="adm-c adm-user-card is-blocked" style={{ marginBottom: 14 }}>
          <h2>⚠️ يلزم تشغيل تحديث قاعدة البيانات في Supabase</h2>
          <p style={{ fontSize: 14, color: '#ffd4dc', lineHeight: 1.8 }}>
            دالة <code>get_admin_user_accounts</code> غير موجودة بعد في Supabase. الصق وشغّل ملف{' '}
            <code>supabase/schema.sql</code> في <b>Supabase SQL Editor</b> ثم اضغط تحديث.
          </p>
        </section>
      ) : null}
      <div className="adm-g st">
        <div className="adm-c">
          <div className="num">{counts.total}</div>
          إجمالي الحسابات
        </div>
        <div className="adm-c">
          <div className="num" style={{ color: '#53e88b' }}>{counts.active}</div>
          نشطين
        </div>
        <div className="adm-c">
          <div className="num" style={{ color: '#ffc857' }}>{counts.suspended}</div>
          موقوفين مؤقتاً
        </div>
        <div className="adm-c">
          <div className="num" style={{ color: '#ff6b81' }}>{counts.blocked}</div>
          محظورين (بلوك)
        </div>
        <div className="adm-c">
          <div className="num" style={{ color: '#ff4d6d' }}>{counts.ips}</div>
          شبكات/IP محظورة
        </div>
      </div>

      <div className="adm-chips">
        <button type="button" className={`ch ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
          الكل ({counts.total})
        </button>
        <button type="button" className={`ch ${filter === 'active' ? 'on' : ''}`} onClick={() => setFilter('active')}>
          🟢 النشطين ({counts.active})
        </button>
        <button type="button" className={`ch ${filter === 'suspended' ? 'on' : ''}`} onClick={() => setFilter('suspended')}>
          ⏸️ الموقوفين ({counts.suspended})
        </button>
        <button type="button" className={`ch ${filter === 'blocked' ? 'on' : ''}`} onClick={() => setFilter('blocked')}>
          ⛔ البلوك ({counts.blocked})
        </button>
        <button type="button" className={`ch ${filter === 'ips' ? 'on' : ''}`} onClick={() => setFilter('ips')}>
          🌐🚫 قائمة حظر الإنترنت ({counts.ips})
        </button>
        <button type="button" className="ch" onClick={loadData}>
          🔄 تحديث
        </button>
      </div>

      {filter === 'ips' ? (
        <div>
          <section className="adm-c">
            <h2>🌐🚫 حظر عنوان IP أو شبكة إنترنت يدوياً</h2>
            <p style={{ fontSize: 13, color: '#b8afd0', marginBottom: 10 }}>
              اتصالك الحالي كأدمن: <b dir="ltr" style={{ color: '#ffc857' }}>{callerIp || 'غير متاح'}</b> (انتبه لا تحظر اتصالك بالخطأ).
            </p>
            <div className="adm-g">
              <label>
                عنوان IP أو CIDR
                <input
                  dir="ltr"
                  placeholder="192.168.1.10 أو 192.168.1.0/24"
                  value={manualIp}
                  onChange={(e) => setManualIp(e.target.value)}
                />
              </label>
              <label>
                نطاق الحظر
                <select value={manualScope} onChange={(e) => setManualScope(e.target.value)}>
                  <option value="network">شبكة الإنترنت كاملة (/24 للـ IPv4 أو /64 للـ IPv6)</option>
                  <option value="single">هذا الـ IP فقط (/32)</option>
                </select>
              </label>
            </div>
            <label>
              السبب (اختياري)
              <input
                placeholder="مثال: تصويت متكرر أو تخريب"
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
              />
            </label>
            <div className="adm-row" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
              <button type="button" className="red" disabled={busy} onClick={handleManualBanIp}>
                🚫 تنفيذ حظر الإنترنت
              </button>
            </div>
          </section>

          <div className="adm-g">
            {bannedIps.map((b) => (
              <div className="adm-c adm-user-card is-blocked" key={b.id}>
                <div className="adm-user-top">
                  <div>
                    <h3 dir="ltr">{b.ip_display || b.cidr}</h3>
                    <small dir="ltr" style={{ color: '#b8afd0' }}>{b.cidr}</small>
                  </div>
                  <span className="adm-badge blocked">محظور إنترنت</span>
                </div>
                {b.target_voter_name ? <p style={{ fontSize: 13 }}>المستخدم: <b>{b.target_voter_name}</b></p> : null}
                {b.reason ? <p style={{ fontSize: 13, color: '#ffb3c1' }}>السبب: {b.reason}</p> : null}
                <p style={{ fontSize: 12, color: '#9c92b8' }}>
                  بواسطة {b.banned_by_name || 'إداري'} · {new Date(b.created_at).toLocaleString('ar-EG')}
                </p>
                <div className="adm-row" style={{ justifyContent: 'flex-start' }}>
                  <button type="button" disabled={busy} onClick={() => handleUnbanIp(b)}>
                    🔓 رفع حظر الـ IP
                  </button>
                </div>
              </div>
            ))}
            {!bannedIps.length ? <section className="adm-c">لا توجد عناوين IP محظورة حالياً.</section> : null}
          </div>
        </div>
      ) : (
        <div>
          <input
            placeholder="🔎 ابحث بالاسم، @username، عنوان الـ IP، أو سبب الحظر..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p>&nbsp;</p>

          <div className="adm-g">
            {filteredAccounts.map((a) => {
              const allIps = Array.from(new Set([a.last_ip, ...(a.known_ips || [])].filter(Boolean)));
              const netBanned = allIps.some((ip) => ipMatchesAnyCidr(ip, bannedIps));
              const cardClass =
                a.status === 'blocked'
                  ? 'is-blocked'
                  : a.status === 'suspended'
                    ? 'is-suspended'
                    : '';

              return (
                <div className={`adm-c adm-user-card ${cardClass}`} key={a.voter_token}>
                  <div className="adm-user-top">
                    <div className="adm-user-id">
                      <span className="adm-user-av">{(a.voter_name || '؟').slice(0, 1).toUpperCase()}</span>
                      <div>
                        <h3>
                          {a.voter_name} {a.is_streamer ? '⭐' : ''}
                        </h3>
                        <small style={{ color: '#b8afd0' }}>
                          {a.username_norm ? `@${a.username_norm}` : 'حساب قديم'} ·{' '}
                          {a.has_password ? '🔒 محمي بكلمة مرور' : '⚠️ بدون كلمة مرور'}
                        </small>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
                      <span className={`adm-badge ${a.status}`}>
                        {a.status === 'active' ? '🟢 نشط' : a.status === 'suspended' ? '⏸️ موقوف' : '⛔ بلوك'}
                      </span>
                      {netBanned ? <span className="adm-badge blocked">🌐 محظور إنترنت</span> : null}
                    </div>
                  </div>

                  <div className="adm-user-meta">
                    <span>🗳️ الأصوات: <b>{a.votes_count || 0}/{CATEGORIES.length}</b></span>
                    <span>🎧 التذاكر: <b>{a.tickets_count || 0}</b></span>
                    <span>📥 الطلبات: <b>{a.requests_count || 0}</b></span>
                  </div>

                  <div className="adm-user-net">
                    <div>
                      <b>آخر IP:</b>{' '}
                      <span dir="ltr" className="adm-ip-pill">
                        {a.last_ip || 'غير مسجل بعد'}
                      </span>
                    </div>
                    {allIps.length > 1 ? (
                      <div style={{ fontSize: 12, color: '#b8afd0', marginTop: 4 }}>
                        كل عناوين IP ({allIps.length}):{' '}
                        <span dir="ltr">{allIps.join(' , ')}</span>
                      </div>
                    ) : null}
                    <div style={{ fontSize: 12, color: '#b8afd0', marginTop: 4 }}>
                      <b>الجهاز:</b> {parseUserAgent(a.user_agent)}
                    </div>
                    <div style={{ fontSize: 12, color: '#9c92b8', marginTop: 4 }}>
                      آخر ظهور: {new Date(a.last_seen_at).toLocaleString('ar-EG')}
                    </div>
                  </div>

                  {a.ban_reason ? (
                    <div className="adm-user-reason">السبب: {a.ban_reason}</div>
                  ) : null}

                  <div className="adm-row" style={{ justifyContent: 'flex-start' }}>
                    {a.status === 'active' ? (
                      <>
                        <button type="button" disabled={busy} onClick={() => openModal('suspend', a)}>
                          ⏸️ إيقاف مؤقت
                        </button>
                        <button type="button" className="red" disabled={busy} onClick={() => openModal('block', a)}>
                          ⛔ بلوك
                        </button>
                      </>
                    ) : (
                      <button type="button" className="gold" disabled={busy} onClick={() => quickActivate(a)}>
                        ✅ تفعيل الحساب
                      </button>
                    )}

                    <button type="button" className="red" disabled={busy} onClick={() => openModal('ban_ip', a)}>
                      🌐🚫 حظر الإنترنت
                    </button>

                    <button type="button" disabled={busy} onClick={() => quickRevokeSessions(a)}>
                      🔑 إنهاء الجلسات
                    </button>

                    <button type="button" className="red" disabled={busy} onClick={() => openModal('delete', a)}>
                      🗑️ إزالة
                    </button>
                  </div>
                </div>
              );
            })}
            {!filteredAccounts.length ? <section className="adm-c">لا توجد حسابات مطابقة للبحث.</section> : null}
          </div>
        </div>
      )}

      {actionModal ? (
        <div className="adm-sh" onClick={() => !busy && setActionModal(null)}>
          <div className="adm-c" style={{ maxWidth: 480, margin: '40px auto' }} onClick={(e) => e.stopPropagation()}>
            <h2>
              {actionModal.type === 'suspend'
                ? `⏸️ إيقاف مؤقت: ${actionModal.acc.voter_name}`
                : actionModal.type === 'block'
                  ? `⛔ بلوك كامل: ${actionModal.acc.voter_name}`
                  : actionModal.type === 'ban_ip'
                    ? `🌐🚫 حظر الإنترنت بالكامل: ${actionModal.acc.voter_name}`
                    : `🗑️ إزالة الحساب: ${actionModal.acc.voter_name}`}
            </h2>

            {actionModal.type === 'ban_ip' ? (
              <div>
                <p style={{ fontSize: 13, color: '#d7cce8', marginBottom: 10 }}>
                  سيتم حظر كل عناوين IP المسجلة لهذا الحساب:
                  <br />
                  <b dir="ltr" style={{ color: '#ffc857' }}>
                    {Array.from(
                      new Set([actionModal.acc.last_ip, ...(actionModal.acc.known_ips || [])].filter(Boolean))
                    ).join(' , ') || 'لا يوجد IP'}
                  </b>
                </p>

                {callerIp &&
                [actionModal.acc.last_ip, ...(actionModal.acc.known_ips || [])].includes(callerIp) ? (
                  <p style={{ fontSize: 13, color: '#ff8d9d', background: '#ff4d6d22', padding: 8, borderRadius: 10, marginBottom: 10 }}>
                    ⚠️ تنبيه: عنوان IP هذا المستخدم يطابق اتصالك الحالي ({callerIp})! لوحة الإدارة ستبقى تشتغل لك، لكن الواجهة العامة ستنحظر على نفس الشبكة.
                  </p>
                ) : null}

                <label>
                  نطاق حظر الإنترنت:
                  <select value={modalScope} onChange={(e) => setModalScope(e.target.value)}>
                    <option value="network">🌐 حظر الشبكة / الراوتر بالكامل (/24 أو /64) — أقوى</option>
                    <option value="single">🎯 حظر عنوان الـ IP المحدد فقط (/32)</option>
                  </select>
                </label>

                <label className="adm-perm-item" style={{ marginTop: 10 }}>
                  <input
                    type="checkbox"
                    checked={modalBlockAcc}
                    onChange={(e) => setModalBlockAcc(e.target.checked)}
                  />
                  <span>⛔ عمل بلوك للحساب أيضاً (يمنعه من أي شبكة أخرى)</span>
                </label>
              </div>
            ) : null}

            {actionModal.type !== 'delete' ? (
              <label>
                السبب (يظهر للمستخدم عند الحظر/الإيقاف):
                <input
                  placeholder="اختياري..."
                  value={modalReason}
                  onChange={(e) => setModalReason(e.target.value)}
                />
              </label>
            ) : (
              <p style={{ fontSize: 14, color: '#ff96a6', lineHeight: 1.7 }}>
                سيتم حذف حساب <b>{actionModal.acc.voter_name}</b> نهائياً وإنهاء جميع جلساته من كل الأجهزة.
              </p>
            )}

            <label className="adm-perm-item" style={{ marginTop: 10 }}>
              <input
                type="checkbox"
                checked={modalDelVotes}
                onChange={(e) => setModalDelVotes(e.target.checked)}
              />
              <span>🗑️ حذف جميع أصوات هذا المستخدم ({actionModal.acc.votes_count || 0})</span>
            </label>

            <div className="adm-row" style={{ marginTop: 16 }}>
              <button
                type="button"
                className="red"
                disabled={busy}
                onClick={confirmModalAction}
              >
                {busy ? 'جاري التنفيذ...' : 'تأكيد التنفيذ'}
              </button>
              <button type="button" disabled={busy} onClick={() => setActionModal(null)}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
