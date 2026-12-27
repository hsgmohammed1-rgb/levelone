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
  const [roleLabel, setRoleLabel] = useState('🎧 دعم فني');
  const [isSuper, setIsSuper] = useState(false);
  const [selectedSections, setSelectedSections] = useState(['sup', 'msg']);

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

  const applyPreset = (preset) => {
    setRoleLabel(preset.label);
    if (preset.id === 'super' && profile.is_super_admin) {
      setIsSuper(true);
      setSelectedSections(ADMIN_SECTIONS.map((s) => s.key));
    } else {
      setIsSuper(false);
      setSelectedSections(preset.sections);
    }
  };

  const createStaffAccount = async () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = displayName.trim();
    if (!cleanEmail || password.length < 8 || !cleanName) {
      onToast('أدخل الإيميل، الاسم، وكلمة مرور 8 أحرف على الأقل');
      return;
    }
    if (!isSuper && !selectedSections.length) {
      onToast('اختر قسماً واحداً على الأقل لهذا الحساب');
      return;
    }

    setBusy(true);
    try {
      // 1. Try Edge Function first (creates confirmed user cleanly via Service Role)
      const { data: fnData, error: fnErr } = await supabase.functions.invoke('manage-admin-user', {
        body: {
          action: 'create',
          email: cleanEmail,
          password,
          display_name: cleanName,
          role_label: roleLabel.trim() || 'مشرف',
          is_super_admin: isSuper && profile.is_super_admin,
          allowed_sections: isSuper ? ADMIN_SECTIONS.map((s) => s.key) : selectedSections,
        },
      });

      if (!fnErr && fnData?.ok) {
        await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: selectedSections });
        setEmail('');
        setPassword('');
        setDisplayName('');
        await loadAccounts();
        onToast('تم إنشاء الحساب الإداري بصلاحياته المحددة ✓');
        return;
      }

      // 2. Fallback: non-persisting signUp + admin_users insert (works if Edge Function isn't deployed yet)
      const tempClient = createEphemeralSupabaseClient();
      const { data: suData, error: suErr } = await tempClient.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { display_name: cleanName } },
      });

      if (suErr || !suData?.user?.id) {
        throw new Error(fnData?.error || suErr?.message || 'تعذر إنشاء الحساب');
      }

      const { error: insErr } = await supabase.from('admin_users').insert({
        user_id: suData.user.id,
        email: cleanEmail,
        display_name: cleanName,
        role_label: roleLabel.trim() || 'مشرف',
        is_super_admin: isSuper && profile.is_super_admin,
        allowed_sections: isSuper ? ADMIN_SECTIONS.map((s) => s.key) : selectedSections,
        is_active: true,
      });

      if (insErr) throw insErr;

      await recordAuditLog(profile, 'إنشاء حساب إداري', { email: cleanEmail, sections: selectedSections });
      setEmail('');
      setPassword('');
      setDisplayName('');
      await loadAccounts();
      onToast(
        suData.session
          ? 'تم إنشاء الحساب وتفعيله بنجاح ✓'
          : 'تم إنشاء الحساب ✓ (تأكد من تعطيل Email Confirmation أو تأكيده من Supabase)'
      );
    } catch (err) {
      onToast(err?.message || 'فشل إنشاء الحساب');
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from('admin_users')
        .update({
          display_name: editing.display_name.trim(),
          role_label: editing.role_label.trim() || 'مشرف',
          is_super_admin: Boolean(editing.is_super_admin && profile.is_super_admin),
          allowed_sections: editing.is_super_admin
            ? ADMIN_SECTIONS.map((s) => s.key)
            : editing.allowed_sections,
          is_active: Boolean(editing.is_active),
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', editing.user_id);

      if (error) throw error;
      await recordAuditLog(profile, 'تعديل صلاحيات حساب', {
        email: editing.email,
        sections: editing.allowed_sections,
        active: editing.is_active,
      });
      setEditing(null);
      await loadAccounts();
      onToast('تم تحديث الصلاحيات ✓');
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
    if (!window.confirm(`حذف حساب ${acc.display_name} (${acc.email}) نهائياً؟`)) return;
    setBusy(true);
    try {
      const { error: fnErr } = await supabase.functions.invoke('manage-admin-user', {
        body: { action: 'delete', user_id: acc.user_id },
      });
      if (fnErr) {
        await supabase.from('admin_users').delete().eq('user_id', acc.user_id);
      }
      await recordAuditLog(profile, 'حذف حساب إداري', { email: acc.email });
      await loadAccounts();
      onToast('تم حذف الحساب ✓');
    } catch {
      onToast('تعذر حذف الحساب');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل الحسابات...</section>;

  return (
    <div>
      <section className="adm-c">
        <h2>➕ إنشاء حساب إداري بصلاحيات معزولة</h2>
        <p style={{ fontSize: 13, color: '#b8afd0', marginBottom: 10 }}>
          كل إداري يشوف <b>فقط</b> الأقسام المحددة له، وقاعدة البيانات تمنع وصوله لأي قسم ثاني حتى عبر الـ API.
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
              <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="مثال: دعم ١" />
            </label>
            <label>
              البريد الإلكتروني
              <input type="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="staff@levelone.gg" />
            </label>
          </div>
          <div>
            <label>
              كلمة المرور (8 أحرف+)
              <input type="password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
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

        <label style={{ marginTop: 12 }}>الأقسام المسموح له بالوصول إليها:</label>
        <div className="adm-perm-grid">
          {ADMIN_SECTIONS.map((s) => {
            const on = isSuper || selectedSections.includes(s.key);
            return (
              <label key={s.key} className={`adm-perm-item ${on ? 'on' : ''}`}>
                <input
                  type="checkbox"
                  disabled={isSuper}
                  checked={on}
                  onChange={() => toggleSection(selectedSections, setSelectedSections, s.key)}
                />
                <span>
                  <b>{s.label}</b>
                  <br />
                  <small style={{ color: '#a99fc0', fontWeight: 500 }}>{s.desc}</small>
                </span>
              </label>
            );
          })}
        </div>

        <div className="adm-row" style={{ justifyContent: 'start', marginTop: 14 }}>
          <button type="button" className="gold" disabled={busy} onClick={createStaffAccount}>
            {busy ? 'جاري الإنشاء...' : '➕ إنشاء الحساب وتفعيل الصلاحيات'}
          </button>
        </div>
      </section>

      <div className="adm-g">
        {accounts.map((acc) => (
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
              <button
                type="button"
                className="gold"
                onClick={() => setEditing({ ...acc, allowed_sections: [...(acc.allowed_sections || [])] })}
              >
                ✏️ تعديل الصلاحيات
              </button>
              {acc.user_id !== profile.user_id ? (
                <button type="button" className="red" disabled={busy} onClick={() => deleteAccount(acc)}>
                  🗑️ حذف
                </button>
              ) : null}
            </div>
          </section>
        ))}
      </div>

      {editing ? (
        <div className="adm-sh">
          <div className="adm-mc" style={{ '--m': '#ffc857' }}>
            <div className="adm-pad" style={{ paddingTop: 18 }}>
              <h2>تعديل صلاحيات: {editing.email}</h2>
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
                  return (
                    <label key={s.key} className={`adm-perm-item ${on ? 'on' : ''}`}>
                      <input
                        type="checkbox"
                        disabled={editing.is_super_admin}
                        checked={on}
                        onChange={() =>
                          toggleSection(
                            editing.allowed_sections || [],
                            (next) => setEditing({ ...editing, allowed_sections: next }),
                            s.key
                          )
                        }
                      />
                      <span>{s.label}</span>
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
