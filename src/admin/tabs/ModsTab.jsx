import React, { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, buildEndOrderForMod, cleanHandle, getModSlug, safeHex } from '../../lib/constants';
import { extractAndStoreFromX, extractFromKick, uploadImageFile } from '../../lib/mediaExtractor';
import { supabase } from '../../lib/supabase';
import { AdminAvatar, AdminBanner, recordAuditLog } from '../AdminHelpers';

export function ModsTab({ profile, onToast }) {
  const [mods, setMods] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(false);
  const [extractMsg, setExtractMsg] = useState('');

  const loadMods = useCallback(async () => {
    const { data } = await supabase
      .from('mods')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });
    if (data) setMods(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMods();
  }, [loadMods]);

  const openNew = () => {
    setExtractMsg('');
    const maxSort = mods.reduce(
      (mx, m) => Math.max(mx, Number(m?.sort_order) > 0 ? Number(m.sort_order) : 0),
      0
    );
    setDraft({
      id: null,
      name: '',
      streamer_name: '',
      kick: '',
      x_handle: '',
      discord: '',
      color: '#53fc18',
      avatar_source: 'kick',
      img_url: '',
      banner_url: '',
      categories: [],
      is_hidden: false,
      sort_order: Math.max(maxSort, mods.length) + 1,
    });
  };

  const openEdit = (m) => {
    setExtractMsg('');
    setDraft({ ...m, categories: [...(m.categories || [])] });
  };

  const handleSave = async () => {
    if (!draft) return;
    const cleanName = String(draft.name || '').trim().slice(0, 24);
    if (!cleanName) {
      onToast('اكتب اسم المرشح');
      return;
    }
    if (mods.some((m) => m.id !== draft.id && m.name.toLowerCase() === cleanName.toLowerCase())) {
      onToast('الاسم مكرر');
      return;
    }

    setBusy(true);
    try {
      const existingMod = draft.id ? mods.find((m) => m.id === draft.id) || null : null;
      const orderFields = buildEndOrderForMod(mods, draft.categories || [], existingMod);
      const manualSort = Number(draft.sort_order || 0);
      const payload = {
        name: cleanName,
        slug: getModSlug({ ...draft, name: cleanName }),
        streamer_name: String(draft.streamer_name || '').trim().slice(0, 60),
        kick: cleanHandle(draft.kick),
        x_handle: cleanHandle(draft.x_handle),
        discord: cleanHandle(draft.discord),
        color: safeHex(draft.color),
        avatar_source: draft.avatar_source || 'kick',
        img_url: draft.img_url || '',
        banner_url: draft.banner_url || '',
        categories: draft.categories || [],
        is_hidden: Boolean(draft.is_hidden),
        sort_order: manualSort > 0 ? manualSort : orderFields.sort_order,
        category_orders: orderFields.category_orders,
        updated_at: new Date().toISOString(),
      };

      const saveWithFallback = async (op) => {
        const res = await op(payload);
        if (res.error && /category_orders|streamer_name/i.test(res.error.message || '')) {
          const stripped = { ...payload };
          if (/category_orders/i.test(res.error.message || '')) delete stripped.category_orders;
          if (/streamer_name/i.test(res.error.message || '')) delete stripped.streamer_name;
          const retry = await op(stripped);
          if (retry.error && /category_orders|streamer_name/i.test(retry.error.message || '')) {
            const { category_orders: _o1, streamer_name: _o2, ...plain } = payload;
            return op(plain);
          }
          return retry;
        }
        return res;
      };

      if (draft.id) {
        const { error } = await saveWithFallback((p) =>
          supabase.from('mods').update(p).eq('id', draft.id)
        );
        if (error) throw error;
        await recordAuditLog(profile, 'تعديل مرشح', { name: cleanName });
      } else {
        const { error } = await saveWithFallback((p) => supabase.from('mods').insert(p));
        if (error) throw error;
        await recordAuditLog(profile, 'إضافة مرشح جديد', { name: cleanName });
      }

      setDraft(null);
      await loadMods();
      onToast('تم الحفظ ✓');
    } catch (err) {
      onToast(err?.message || 'ما زبطت العملية');
    } finally {
      setBusy(false);
    }
  };

  const toggleHide = async (m) => {
    const { error } = await supabase
      .from('mods')
      .update({ is_hidden: !m.is_hidden, updated_at: new Date().toISOString() })
      .eq('id', m.id);
    if (!error) {
      await recordAuditLog(profile, m.is_hidden ? 'إظهار مرشح' : 'إخفاء مرشح', { name: m.name });
      await loadMods();
      onToast('تم ✓');
    }
  };

  const handleUploadFile = async (file, kind) => {
    if (!file || !draft) return;
    setBusy(true);
    setExtractMsg(`جاري رفع ${kind === 'img' ? 'الصورة' : 'البانر'} إلى Supabase Storage...`);
    try {
      const url = await uploadImageFile(file, kind, 'mods');
      setDraft((d) => ({
        ...d,
        avatar_source: 'custom',
        [kind === 'img' ? 'img_url' : 'banner_url']: url,
      }));
      setExtractMsg('تم الرفع بنجاح ✓');
    } catch (e) {
      onToast(e?.message || 'فشل رفع الصورة');
      setExtractMsg('');
    } finally {
      setBusy(false);
    }
  };

  const pullFromKick = async () => {
    if (!draft) return;
    setBusy(true);
    setExtractMsg('جاري استخراج الصورة والبانر من Kick API...');
    try {
      const res = await extractFromKick(draft.kick || draft.name);
      setDraft((d) => ({
        ...d,
        avatar_source: 'kick',
        img_url: res.img || d.img_url,
        banner_url: res.banner || d.banner_url,
      }));
      setExtractMsg('تم الاستخراج من Kick ✓ (اضغط حفظ لتثبيت التغيير)');
    } catch (e) {
      onToast(e?.message || 'تعذر الاتصال بـ Kick');
      setExtractMsg('');
    } finally {
      setBusy(false);
    }
  };

  const pullFromX = async (mode = 'both') => {
    if (!draft) return;
    setBusy(true);
    setExtractMsg(
      mode === 'avatar'
        ? 'جاري استخراج لوجو تويتر X وحفظه في Supabase Storage...'
        : mode === 'banner'
          ? 'جاري استخراج بانر تويتر X وحفظه في Supabase Storage...'
          : 'جاري استخراج اللوجو والبانر من X وحفظهما في Supabase Storage...'
    );
    try {
      const res = await extractAndStoreFromX({
        handle: draft.x_handle,
        folder: 'mods',
        mode,
        onProgress: (m) => setExtractMsg(m),
      });
      setDraft((d) => ({
        ...d,
        avatar_source: 'x',
        img_url: mode !== 'banner' ? (res.imgUrl || d.img_url) : d.img_url,
        banner_url: mode !== 'avatar' ? (res.bannerUrl || d.banner_url) : d.banner_url,
      }));
      if (mode === 'avatar') {
        setExtractMsg(
          res.avatarMissing
            ? 'تعذر العثور على لوجو X لهذا الحساب'
            : 'تم استخراج وحفظ لوجو X في التخزين ✓ (اضغط حفظ لتثبيت التغيير)'
        );
      } else if (mode === 'banner') {
        setExtractMsg(
          res.bannerMissing
            ? 'لا يوجد بانر لحساب X هذا أو تعذر سحبه'
            : 'تم استخراج وحفظ بانر X في التخزين ✓ (اضغط حفظ لتثبيت التغيير)'
        );
      } else {
        setExtractMsg(
          res.bannerMissing
            ? 'تم استخراج وحفظ لوجو X ✓ (هذا الحساب لا يملك بانر على X أو يمكنك رفعه يدوياً)'
            : 'تم استخراج وحفظ لوجو وبانر X في التخزين ✓ (اضغط حفظ لتثبيت التغيير)'
        );
      }
    } catch (e) {
      onToast(e?.message || 'تعذر الاستخراج من X');
      setExtractMsg('');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <section className="adm-c">جاري تحميل المرشحين...</section>;

  const q = query.trim().toLowerCase();
  const filteredMods = !q
    ? mods
    : mods.filter((m) => {
        const catsText = (m.categories || []).map((c) => CATEGORIES[c]?.[0] || '').join(' ');
        return (
          String(m.name || '').toLowerCase().includes(q) ||
          String(m.streamer_name || '').toLowerCase().includes(q) ||
          String(m.kick || '').toLowerCase().includes(q) ||
          String(m.x_handle || '').toLowerCase().includes(q) ||
          String(m.discord || '').toLowerCase().includes(q) ||
          catsText.toLowerCase().includes(q)
        );
      });

  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 14 }}>
        <button type="button" className="gold" onClick={openNew}>
          ➕ مرشح جديد ({mods.length})
        </button>
        <input
          style={{ flex: '1 1 240px', marginTop: 0 }}
          placeholder="🔎 ابحث باسم المود، يوزر Kick، X، دسكورد، أو الفئة..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="adm-g">
        {filteredMods.map((m) => (
          <article
            key={m.id}
            className="adm-mc"
            style={{ '--m': safeHex(m.color), opacity: m.is_hidden ? 0.45 : 1 }}
          >
            <AdminBanner mod={m} />
            <AdminAvatar mod={m} />
            <h3>{m.name}</h3>
            {m.streamer_name ? (
              <small style={{ display: 'block', padding: '0 8px 4px', color: '#ffc857', fontWeight: 700 }}>
                🎙️ مود عند: {m.streamer_name}
              </small>
            ) : null}
            <div className="adm-tags">
              {(m.categories || []).length ? (
                m.categories.map((c) => <span key={c}>{CATEGORIES[c]?.[0]}</span>)
              ) : (
                <span>بدون ترشيح</span>
              )}
            </div>
            <small dir="ltr" style={{ display: 'block', padding: '0 8px', color: '#b8afd0' }}>
              {[
                m.kick ? `kick: ${m.kick}` : '',
                m.x_handle ? `x: ${m.x_handle}` : '',
                m.discord ? `dc: ${m.discord}` : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </small>
            <div className="adm-row">
              <button type="button" className="gold" onClick={() => openEdit(m)}>
                ✏️ تعديل والفئات
              </button>
              <button type="button" onClick={() => toggleHide(m)}>
                {m.is_hidden ? '👁️ إظهار' : '🙈 إخفاء'}
              </button>
            </div>
          </article>
        ))}
        {!filteredMods.length ? (
          <section className="adm-c">لا يوجد مرشحين مطابقين للبحث «{query}»</section>
        ) : null}
      </div>

      {draft ? (
        <div className="adm-sh">
          <div className="adm-mc" style={{ '--m': safeHex(draft.color) }}>
            <AdminBanner mod={draft} />
            <AdminAvatar mod={draft} />
            <div className="adm-pad">
              <label>
                الاسم
                <input
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </label>
              <label>
                مود عند أي ستريمر؟ (اختياري)
                <input
                  value={draft.streamer_name || ''}
                  maxLength={60}
                  placeholder="مثال: IABS أو اسم الستريمر"
                  onChange={(e) => setDraft({ ...draft, streamer_name: e.target.value })}
                />
              </label>
              <label>
                كيك
                <input
                  dir="ltr"
                  value={draft.kick}
                  onChange={(e) => setDraft({ ...draft, kick: e.target.value })}
                />
              </label>
              <label>
                تويتر X
                <input
                  dir="ltr"
                  value={draft.x_handle}
                  onChange={(e) => setDraft({ ...draft, x_handle: e.target.value })}
                />
              </label>
              <label>
                دسكورد
                <input
                  dir="ltr"
                  value={draft.discord}
                  onChange={(e) => setDraft({ ...draft, discord: e.target.value })}
                />
              </label>

              <div className="adm-row" style={{ marginTop: 12 }}>
                <button type="button" disabled={busy} onClick={pullFromKick}>
                  🟢 استخراج من Kick API
                </button>
                <button type="button" className="gold" disabled={busy} onClick={() => pullFromX('both')}>
                  𝕏 استخراج الكل من X
                </button>
              </div>
              <div className="adm-row" style={{ marginTop: 8 }}>
                <button type="button" disabled={busy} onClick={() => pullFromX('avatar')}>
                  👤 استخراج لوجو تويتر
                </button>
                <button type="button" disabled={busy} onClick={() => pullFromX('banner')}>
                  🖼️ استخراج بانر تويتر
                </button>
              </div>
              {extractMsg ? (
                <p style={{ fontSize: 12, color: '#ffc857', marginTop: 8, textAlign: 'center' }}>
                  {extractMsg}
                </p>
              ) : null}

              <label>
                رفع صورة شخصية مخصصة (تُحفظ في Supabase Storage)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadFile(e.target.files?.[0], 'img')}
                />
              </label>
              <label>
                رفع بانر مخصص (يُحفظ في Supabase Storage)
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadFile(e.target.files?.[0], 'banner')}
                />
              </label>
              <label>
                اللون
                <input
                  type="color"
                  value={safeHex(draft.color)}
                  onChange={(e) => setDraft({ ...draft, color: e.target.value })}
                />
              </label>

              <label>الفئات المرشح لها</label>
              <div className="adm-chips">
                {CATEGORIES.map((c, i) => {
                  const active = (draft.categories || []).includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      className={`ch ${active ? 'on' : ''}`}
                      onClick={() => {
                        const next = active
                          ? draft.categories.filter((x) => x !== i)
                          : [...(draft.categories || []), i];
                        setDraft({ ...draft, categories: next });
                      }}
                    >
                      {c[0]}
                    </button>
                  );
                })}
              </div>

              <div className="adm-row">
                <button type="button" className="gold" disabled={busy} onClick={handleSave}>
                  {busy ? 'جاري الحفظ...' : '💾 حفظ'}
                </button>
                <button type="button" disabled={busy} onClick={() => setDraft(null)}>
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
