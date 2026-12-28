import React, { useCallback, useEffect, useState } from 'react';
import { ADMIN_PRESETS, ADMIN_SECTIONS } from '../../lib/constants';
import { createEphemeralSupabaseClient, supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

export function AccountsTab({ profile, onToast }) {
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  // Create form state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [roleLabel, setRoleLabel] = useState('🛡️ مسؤول المودات والطلبات والمشرفين');
  const [isSuper, setIsSuper] = useState(false);
  const [selectedSections, setSelectedSections] = useState(['mods', 'req', 'ord', 'acc']);
  const [createErr, setCreateErr] = useState('');

  // Edit modal state
  const [editing, setEditing] = useState(null);

  const loadAccounts = useCallback(async () => {
    const { data } = await supabase
      .from('admin_users')
      .select('*')
      .order('is_super_admin', { ascending: false })
      .order('created_at', { ascending: true });
    if (data) setAccounts(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  const toggleSection = (list, setList, key) => {
    if (!profile.is_super_admin && (key === 'acc' || key === 'ctl')) {
      onToast('فقط المدير العام يقدر يمنح صلاحية الحسابات أو التحكم');
      return;
    }
    if (list.includes(key)) setList(list.filter((s) => s !== key));
    else setList([...list, key]);
  };

  const selectAllAllowed = (setList) => {
    const keys = ADMIN_SECTIONS.map((s) => s.key).filter(
      (k) => profile.is_super_admin || (k !== 'acc' && k !== 'ctl')
    );
    setList(keys);
  };

  const applyPreset = (preset) => {
    setRoleLabel(preset.label);
    if (preset.id === 'super' && profile.is_super_admin) {
      setIsSuper(true);
      setSelectedSections(ADMIN_SECTIONS.map((s) => s.key));
    } else {
      setIsSuper(false);
      setSelectedSections(
        preset.sections.filter((k) => profile.is_super_admin || (k !== 'acc' && k !== 'ctl'))
      );
    }
  };

  const createStaffAccount = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    setCreateErr('');

    if (!cleanName || !/^\S+@\S+\.\S+$/.test(cleanEmail) || password.length < 8) {
      const msg = 'أدخل الاسم، وبريداً إلكترونياً صحيحاً وجديداً، وكلمة مرور 8 أحرف على الأقل';
      setCreateErr(msg);
      onToast(msg);
      return;
    }

    if (accounts.some((a) => String(a.email || '').toLowerCase() === cleanEmail)) {
      const msg = `البريد «${cleanEmail}» مسجّل من قبل لحساب آخر — اكتب بريداً جديداً للمشرف (مثل staff@levelone.gg)`;
      setCreateErr(msg);
      onToast(msg);
      return;
    }

    const finalSections = isSuper
      ? ADMIN_SECTIONS.map((s) => s.key)
      : selectedSections.filter((k) => profile.is_super_admin || (k !== 'acc' && k !== 'ctl'));

    if (!isSuper && !finalSections.length) {
      const msg = 'اختر قسماً واحداً على الأقل لهذا الحساب';
      setCreateErr(msg);
      onToast(msg);
      return;
    }

    setBusy(true);
    try {
      // Tier 1: Supabase Edge Function (if deployed)
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('manage-admin-user', {
        body: {
          action: 'create',
          email: cleanEmail,
          password,
          display_name: cleanName,
          role_label: roleLabel.trim() || 'مشرف',
          is_super_admin: isSuper && profile.is_super_admin,
          allowed_sections: finalSections,
        },
      });

      if (!fnErr && fnData?.ok) {
        await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: finalSections });
        setEmail('');
        setPassword('');
        setDisplayName('');
        setCreateErr('');
        await loadAccounts();
        onToast('تم إنشاء الحساب الإداري بصلاحياته المحددة ✓');
        return;
      }

      // Tier 2: Direct Postgres RPC (creates confirmed user with ZERO emails sent — avoids rate limit)
      const { data: rpcData, error: rpcErr } = await supabase.rpc('create_staff_user_by_admin', {
        p_email: cleanEmail,
        p_password: password,
        p_display_name: cleanName,
        p_role_label: roleLabel.trim() || 'مشرف',
        p_is_super_admin: isSuper && profile.is_super_admin,
        p_allowed_sections: finalSections,
      });

      if (!rpcErr && rpcData?.ok) {
        await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: finalSections });
        setEmail('');
        setPassword('');
        setDisplayName('');
        setCreateErr('');
        await loadAccounts();
        onToast('تم إنشاء الحساب وتفعيله للدخول الفوري بنجاح ✓');
        return;
      }

      if (rpcErr && /email_already_exists/i.test(rpcErr.message || '')) {
        throw new Error(`البريد «${cleanEmail}» مسجّل من قبل — اكتب بريداً جديداً للمشرف`);
      }

      // Tier 3: Vercel Serverless Admin API (if SUPABASE_SECRET_KEY is configured in Vercel)
      const { data: sess } = await supabase.auth.getSession();
      const accessToken = sess?.session?.access_token;
      if (accessToken) {
        try {
          const apiRes = await fetch('/api/manage-admin-user', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              action: 'create',
              email: cleanEmail,
              password,
              display_name: cleanName,
              role_label: roleLabel.trim() || 'مشرف',
              is_super_admin: isSuper && profile.is_super_admin,
              allowed_sections: finalSections,
            }),
          });
          const apiJson = await apiRes.json().catch(() => ({}));
          if (apiRes.ok && apiJson?.ok) {
            await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: finalSections });
            setEmail('');
            setPassword('');
            setDisplayName('');
            setCreateErr('');
            await loadAccounts();
            onToast('تم إنشاء الحساب وتفعيله للدخول الفوري بنجاح ✓');
            return;
          }
          if (apiRes.status >= 400 && apiJson?.error) {
            throw new Error(apiJson.error);
          }
        } catch (apiEx) {
          if (/already|registered|exists|duplicate/i.test(apiEx?.message || '')) throw apiEx;
        }
      }

      // Tier 4: Fallback client signUp (only works when Confirm Email is OFF or within SMTP quota)
      const tempClient = createEphemeralSupabaseClient();
      const { data: suData, error: suErr } = await tempClient.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { display_name: cleanName } },
      });

      if (suErr) {
        if (/rate limit/i.test(suErr.message || '')) {
          throw new Error(
            'تجاوز حد إرسال رسائل البريد في Supabase (email rate limit exceeded). للحل الفوري بدون إرسال أي إيميل: شغّل كود SQL الخاص بدالة create_staff_user_by_admin في Supabase أو أوقف خيار Confirm email من Authentication ← Providers ← Email.'
          );
        }
        if (/already registered/i.test(suErr.message || '')) {
          throw new Error(`البريد «${cleanEmail}» مسجّل مسبقاً في نظام الدخول — استخدم بريداً آخر`);
        }
        throw new Error(fnData?.error || suErr.message || 'تعذر إنشاء الحساب');
      }

      if (!suData?.user?.id || (Array.isArray(suData.user.identities) && suData.user.identities.length === 0)) {
        throw new Error(`البريد «${cleanEmail}» مسجّل من قبل — اكتب بريداً جديداً للمشرف`);
      }

      const { error: insErr } = await supabase.from('admin_users').insert({
        user_id: suData.user.id,
        email: cleanEmail,
        display_name: cleanName,
        role_label: roleLabel.trim() || 'مشرف',
        is_super_admin: isSuper && profile.is_super_admin,
        allowed_sections: finalSections,
        is_active: true,
      });

      if (insErr) {
        if (insErr.code === '23505' || /admin_users_email_key|duplicate key/i.test(insErr.message || '')) {
          throw new Error(`البريد «${cleanEmail}» مستخدم لحساب إداري آخر — استخدم بريداً جديداً`);
        }
        throw insErr;
      }

      let confirmed = Boolean(suData.session);
      if (!confirmed) {
        const { data: confRes, error: confErr } = await supabase.rpc('confirm_staff_user_by_admin', {
          p_user_id: suData.user.id,
        });
        if (!confErr && confRes?.confirmed) confirmed = true;
      }

      await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: finalSections });
      setEmail('');
      setPassword('');
      setDisplayName('');
      setCreateErr('');
      await loadAccounts();
      onToast(
        confirmed
          ? 'تم إنشاء الحساب وتفعيله للدخول الفوري بنجاح ✓'
          : 'تم إنشاء الحساب ✓ (فعّل Confirm User من Supabase أو شغّل SQL لتأكيده تلقائياً)'
      );
    } catch (err) {
      const raw = String(err?.message || '');
      const friendly = /duplicate key|admin_users_email_key|already registered|email_already_exists/i.test(raw)
        ? `البريد «${cleanEmail}» مسجّل من قبل — استخدم بريداً جديداً مختلفاً عن ${profile.email}`
        : raw || 'فشل إنشاء الحساب';
      setCreateErr(friendly);
      onToast(friendly);
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    if (!profile.is_super_admin && (editing.is_super_admin || editing.user_id === profile.user_id)) {
      onToast('لا تملك صلاحية تعديل هذا الحساب');
      return;
    }
    const nextSections =
      editing.is_super_admin && profile.is_super_admin
        ? ADMIN_SECTIONS.map((s) => s.key)
        : (editing.allowed_sections || []).filter(
            (k) => profile.is_super_admin || (k !== 'acc' && k !== 'ctl')
          );

    if (!editing.is_super_admin && !nextSections.length) {
      onToast('حدد قسماً واحداً على الأقل للمشرف');
      return;
    }

    setBusy(true);
    try {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('manage-admin-user', {
        body: {
          action: 'update',
          user_id: editing.user_id,
          display_name: editing.display_name.trim(),
          role_label: editing.role_label.trim() || 'مشرف',
          is_super_admin: Boolean(editing.is_super_admin && profile.is_super_admin),
          allowed_sections: nextSections,
          is_active: Boolean(editing.is_active),
          ...(editing.newPassword && editing.newPassword.length >= 8 ? { password: editing.newPassword } : {}),
        },
      });

      if (fnErr || !fnData?.ok) {
        const { error } = await supabase
          .from('admin_users')
          .update({
            display_name: editing.display_name.trim(),
            role_label: editing.role_label.trim() || 'مشرف',
            is_super_admin: Boolean(editing.is_super_admin && profile.is_super_admin),
            allowed_sections: nextSections,
            is_active: Boolean(editing.is_active),
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', editing.user_id);

        if (error) throw error;
      }

      await recordAuditLog(profile, 'تعديل صلاحيات مشرف', {
        email: editing.email,
        sections: nextSections,
        active: editing.is_active,
      });
      setEditing(null);
      await loadAccounts();
      onToast('تم تحديث حساب المشرف وصلاحياته ✓');
    } catch (err) {
      onToast(err?.message || 'تعذر التحديث');
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async (acc) => {
    if (acc.user_id === profile.user_id) {
      onToast('ما تقدر تحذف حسابك الحالي');
      return;
    }
    if (!profile.is_super_admin && acc.is_super_admin) {
      onToast('لا يمكنك حذف حساب مدير عام');
      return;
    }
    if (!window.confirm(`حذف حساب ${acc.display_name} (${acc.email}) نهائياً؟`)) return;
    setBusy(true);
    try {
      const { error: fnErr } = await supabase.functions.invoke('manage-admin-user', {
        body: { action: 'delete', user_id: acc.user_id },
      });
      if (fnErr) {
        const { error: rpcErr } = await supabase.rpc('delete_staff_user_by_admin', {
          p_user_id: acc.user_id,
        });
        if (rpcErr?.code === 'PGRST202') {
          const { error } = await supabase.from('admin_users').delete().eq('user_id', acc.user_id);
          if (error) throw error;
        } else if (rpcErr) {
          throw rpcErr;
        }
      }
      await recordAuditLog(profile, 'حذف حساب إداري', { email: acc.email });
      await loadAccounts();
      onToast('تم حذف الحساب ✓');
    } catch (err) {
      onToast(err?.message || 'تعذر حذف الحساب');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل الحسابات...</section>;

  return (
    <div>
      <section className="adm-c">
        <h2>➕ إنشاء حساب مشرف وتحديد أقسامه بدقة</h2>
        <p style={{ fontSize: 13, color: '#b8afd0', marginBottom: 10 }}>
          حدد فقط الأقسام اللي تبين لهذا الحساب — باقي الأقسام تكون مخفية ومقفولة تماماً من قاعدة البيانات.
        </p>

        <div className="adm-chips">
          {ADMIN_PRESETS.filter((p) => p.id !== 'super' || profile.is_super_admin).map((p) => (
            <button key={p.id} type="button" className="ch" onClick={() => applyPreset(p)}>
              {p.label}
            </button>
          ))}
        </div>

        <div className="adm-g">
          <div>
            <label>
              الاسم الظاهر
              <input
                name="staff_display_name"
                autoComplete="off"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="مثال: REEM"
              />
            </label>
            <label>
              البريد الإلكتروني (يجب أن يكون بريداً جديداً للمشرف)
              <input
                type="email"
                name="new_staff_email"
                autoComplete="off"
                dir="ltr"
                value={email}
                onChange={(e) => {
                  setCreateErr('');
                  setEmail(e.target.value);
                }}
                placeholder="reem@levelone.gg"
              />
            </label>
          </div>
          <div>
            <label>
              كلمة المرور (8 أحرف+)
              <input
                type="password"
                name="new_staff_password"
                autoComplete="new-password"
                dir="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </label>
            <label>
              مسمى الدور
              <input value={roleLabel} onChange={(e) => setRoleLabel(e.target.value)} />
            </label>
          </div>
        </div>

        {profile.is_super_admin ? (
          <label className="adm-perm-item" style={{ marginTop: 10, width: 'fit-content' }}>
            <input
              type="checkbox"
              checked={isSuper}
              onChange={(e) => {
                setIsSuper(e.target.checked);
                if (e.target.checked) setSelectedSections(ADMIN_SECTIONS.map((s) => s.key));
              }}
            />
            <span>👑 صلاحية مدير عام كامل (كل الأقسام)</span>
          </label>
        ) : null}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 12 }}>
          <label style={{ marginTop: 0 }}>
            الأقسام المسموح له بالوصول إليها (
            {isSuper ? ADMIN_SECTIONS.length : selectedSections.length}/{ADMIN_SECTIONS.length}):
          </label>
          {!isSuper ? (
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="ch" onClick={() => selectAllAllowed(setSelectedSections)}>
                ☑️ تحديد المتاح
              </button>
              <button type="button" className="ch" onClick={() => setSelectedSections([])}>
                🧹 مسح الكل
              </button>
            </div>
          ) : null}
        </div>

        <div className="adm-perm-grid">
          {ADMIN_SECTIONS.map((s) => {
            const on = isSuper || selectedSections.includes(s.key);
            const lockedForCaller = !profile.is_super_admin && (s.key === 'acc' || s.key === 'ctl');
            return (
              <label
                key={s.key}
                className={`adm-perm-item ${on ? 'on' : ''}`}
                style={{ opacity: lockedForCaller ? 0.5 : 1 }}
              >
                <input
                  type="checkbox"
                  disabled={isSuper || lockedForCaller}
                  checked={on}
                  onChange={() => toggleSection(selectedSections, setSelectedSections, s.key)}
                />
                <span>
                  <b>
                    {s.label} {lockedForCaller ? '🔒' : ''}
                  </b>
                  <br />
                  <small style={{ color: '#a99fc0', fontWeight: 500 }}>{s.desc}</small>
                </span>
              </label>
            );
          })}
        </div>

        {createErr ? (
          <div className="adm-user-reason" style={{ marginTop: 12 }}>
            ⚠️ {createErr}
          </div>
        ) : null}

        <div className="adm-row" style={{ justifyContent: 'start', marginTop: 14 }}>
          <button type="button" className="gold" disabled={busy} onClick={createStaffAccount}>
            {busy ? 'جاري الإنشاء...' : '➕ إنشاء الحساب وتفعيل الصلاحيات'}
          </button>
        </div>
      </section>

      <div className="adm-g">
        {accounts.map((acc) => {
          const canModify =
            profile.is_super_admin || (!acc.is_super_admin && acc.user_id !== profile.user_id);
          return (
            <section className="adm-c" key={acc.user_id} style={{ opacity: acc.is_active ? 1 : 0.55 }}>
              <h2>{acc.display_name}</h2>
              <span className="adm-live">{acc.is_super_admin ? '👑 مدير عام' : acc.role_label}</span>
              <p dir="ltr" style={{ fontSize: 12, color: '#b8afd0', marginTop: 8 }}>
                {acc.email} {!acc.is_active ? '· (معطّل)' : ''}
              </p>
              <p style={{ fontSize: 12, marginTop: 8, color: '#e3dcff' }}>
                {(acc.is_super_admin ? ADMIN_SECTIONS.map((s) => s.key) : acc.allowed_sections || [])
                  .map((k) => ADMIN_SECTIONS.find((s) => s.key === k)?.label || k)
                  .join(' · ') || 'بدون أقسام'}
              </p>
              <div className="adm-row">
                {canModify ? (
                  <>
                    <button
                      type="button"
                      className="gold"
                      onClick={() =>
                        setEditing({
                          ...acc,
                          allowed_sections: [...(acc.allowed_sections || [])],
                          newPassword: '',
                        })
                      }
                    >
                      ✏️ تعديل المشرف والصلاحيات
                    </button>
                    {acc.user_id !== profile.user_id ? (
                      <button type="button" className="red" disabled={busy} onClick={() => deleteAccount(acc)}>
                        🗑️ حذف
                      </button>
                    ) : null}
                  </>
                ) : (
                  <span style={{ fontSize: 12, color: '#a99fc0', padding: '6px 0' }}>
                    {acc.user_id === profile.user_id ? '👤 حسابك الحالي' : '🔒 حساب مدير عام (محمي)'}
                  </span>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {editing ? (
        <div className="adm-sh">
          <div className="adm-mc" style={{ '--m': '#ffc857' }}>
            <div className="adm-pad" style={{ paddingTop: 18 }}>
              <h2>تعديل المشرف: {editing.email}</h2>
              <label>
                الاسم
                <input
                  value={editing.display_name}
                  onChange={(e) => setEditing({ ...editing, display_name: e.target.value })}
                />
              </label>
              <label>
                مسمى الدور
                <input
                  value={editing.role_label}
                  onChange={(e) => setEditing({ ...editing, role_label: e.target.value })}
                />
              </label>
              <label>
                تعيين كلمة مرور جديدة (اختياري — يتطلب تفعيل Edge Function)
                <input
                  type="password"
                  dir="ltr"
                  placeholder="اتركه فارغاً للإبقاء على الحالية"
                  value={editing.newPassword || ''}
                  onChange={(e) => setEditing({ ...editing, newPassword: e.target.value })}
                />
              </label>
              <label className="adm-perm-item" style={{ marginTop: 10 }}>
                <input
                  type="checkbox"
                  checked={editing.is_active}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                />
                <span>الحساب مفعّل (يقدر يدخل الإدارة)</span>
              </label>

              {profile.is_super_admin ? (
                <label className="adm-perm-item" style={{ marginTop: 8 }}>
                  <input
                    type="checkbox"
                    checked={editing.is_super_admin}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        is_super_admin: e.target.checked,
                        allowed_sections: e.target.checked
                          ? ADMIN_SECTIONS.map((s) => s.key)
                          : editing.allowed_sections,
                      })
                    }
                  />
                  <span>👑 مدير عام كامل</span>
                </label>
              ) : null}

              <label style={{ marginTop: 10 }}>الأقسام المسموحة:</label>
              <div className="adm-perm-grid">
                {ADMIN_SECTIONS.map((s) => {
                  const on = editing.is_super_admin || (editing.allowed_sections || []).includes(s.key);
                  const lockedForCaller = !profile.is_super_admin && (s.key === 'acc' || s.key === 'ctl');
                  return (
                    <label
                      key={s.key}
                      className={`adm-perm-item ${on ? 'on' : ''}`}
                      style={{ opacity: lockedForCaller ? 0.5 : 1 }}
                    >
                      <input
                        type="checkbox"
                        disabled={editing.is_super_admin || lockedForCaller}
                        checked={on}
                        onChange={() =>
                          toggleSection(
                            editing.allowed_sections || [],
                            (next) => setEditing({ ...editing, allowed_sections: next }),
                            s.key
                          )
                        }
                      />
                      <span>
                        {s.label} {lockedForCaller ? '🔒' : ''}
                      </span>
                    </label>
                  );
                })}
              </div>

              <div className="adm-row">
                <button type="button" className="gold" disabled={busy} onClick={saveEdit}>
                  💾 حفظ التعديل
                </button>
                <button type="button" disabled={busy} onClick={() => setEditing(null)}>
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
