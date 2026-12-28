import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORIES, safeHex, sortModsForCategory } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { AdminAvatar, recordAuditLog } from '../AdminHelpers';

export function OrderTab({ profile, onToast }) {
  const [mods, setMods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedView, setSelectedView] = useState(0); // 0..9 = specific award, 'all' = global order
  const [orderedList, setOrderedList] = useState([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dragIdx, setDragIdx] = useState(null);
  const [showHidden, setShowHidden] = useState(true);

  const loadMods = useCallback(async () => {
    let { data, error } = await supabase
      .from('mods')
      .select('id, name, kick, color, img_url, categories, is_hidden, sort_order, category_orders')
      .order('sort_order', { ascending: true })
      .order('id', { ascending: true });

    if (error) {
      const fb = await supabase
        .from('mods')
        .select('id, name, kick, color, img_url, categories, is_hidden, sort_order')
        .order('sort_order', { ascending: true })
        .order('id', { ascending: true });
      data = fb.data;
    }

    if (Array.isArray(data)) {
      setMods(data);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadMods();
  }, [loadMods]);

  const computedForView = useMemo(() => {
    const base = showHidden ? mods : mods.filter((m) => !m.is_hidden);
    if (selectedView === 'all') {
      return [...base].sort((a, b) => {
        const ga = Number(a?.sort_order) > 0 ? Number(a.sort_order) : 99999;
        const gb = Number(b?.sort_order) > 0 ? Number(b.sort_order) : 99999;
        return ga - gb || Number(a?.id ?? 0) - Number(b?.id ?? 0);
      });
    }
    const inCat = base.filter((m) => (m.categories || []).includes(selectedView));
    return sortModsForCategory(inCat, selectedView);
  }, [mods, selectedView, showHidden]);

  useEffect(() => {
    setOrderedList(computedForView);
    setDirty(false);
    setDragIdx(null);
  }, [computedForView]);

  const switchView = (nextView) => {
    if (dirty && !window.confirm('لديك تغييرات ترتيب غير محفوظة في هذه الجائزة، هل تريد المتابعة بدون حفظ؟')) {
      return;
    }
    setSelectedView(nextView);
  };

  const moveItem = (fromIndex, toIndex) => {
    if (toIndex < 0 || toIndex >= orderedList.length || fromIndex === toIndex) return;
    setOrderedList((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setDirty(true);
  };

  const saveOrder = async () => {
    if (busy || !orderedList.length) return;
    setBusy(true);
    try {
      const modIds = orderedList.map((m) => m.id);

      if (selectedView === 'all') {
        const { error } = await supabase.rpc('save_global_mod_order', { p_mod_ids: modIds });
        if (error) {
          if (error.code === 'PGRST202') {
            await Promise.all(
              orderedList.map((m, idx) =>
                supabase
                  .from('mods')
                  .update({ sort_order: idx + 1, updated_at: new Date().toISOString() })
                  .eq('id', m.id)
              )
            );
          } else {
            throw error;
          }
        }
        await recordAuditLog(profile, 'تعديل الترتيب العام للمودات', {
          order: orderedList.map((m) => m.name),
        });
      } else {
        const { error } = await supabase.rpc('save_category_mod_order', {
          p_category_id: selectedView,
          p_mod_ids: modIds,
        });
        if (error) {
          if (error.code === 'PGRST202') {
            const updates = await Promise.all(
              orderedList.map((m, idx) => {
                const nextMap = { ...(m.category_orders || {}), [String(selectedView)]: idx + 1 };
                return supabase
                  .from('mods')
                  .update({ category_orders: nextMap, updated_at: new Date().toISOString() })
                  .eq('id', m.id);
              })
            );
            const firstErr = updates.find((u) => u.error)?.error;
            if (firstErr) {
              throw new Error(
                'يلزم تشغيل تحديث SQL لإضافة عمود category_orders ودالة حفظ الترتيب لكل جائزة.'
              );
            }
          } else {
            throw error;
          }
        }
        await recordAuditLog(profile, 'تعديل ترتيب المودات في جائزة', {
          category: CATEGORIES[selectedView]?.[0] || selectedView,
          order: orderedList.map((m) => m.name),
        });
      }

      await loadMods();
      setDirty(false);
      onToast(
        selectedView === 'all'
          ? 'تم حفظ الترتيب العام للمودات ✓'
          : `تم حفظ ترتيب «${CATEGORIES[selectedView]?.[0]}» بنجاح ✓`
      );
    } catch (e) {
      onToast(e?.message || 'تعذر حفظ الترتيب');
    } finally {
      setBusy(false);
    }
  };

  const resetAlphabetical = () => {
    setOrderedList((prev) =>
      [...prev].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'ar'))
    );
    setDirty(true);
  };

  if (loading) return <section className="adm-c">جاري تحميل أماكن وترتيب المودات...</section>;

  const activeCatTitle =
    selectedView === 'all' ? '🌐 الترتيب العام (كل المودات)' : `🏆 ${CATEGORIES[selectedView]?.[0]}`;

  return (
    <div>
      <section className="adm-c">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>↕️ ترتيب وأماكن المودات في كل جائزة</h2>
            <p style={{ fontSize: 13, color: '#b8afd0' }}>
              اختر الجائزة، ثم رتب المودات بالسحب والإفلات أو بأزرار التحريك أو بكتابة رقم المكان واضغط حفظ.
            </p>
          </div>
          <label className="adm-perm-item" style={{ marginTop: 0 }}>
            <input
              type="checkbox"
              checked={showHidden}
              onChange={(e) => setShowHidden(e.target.checked)}
            />
            <span>إظهار المخفيين</span>
          </label>
        </div>

        <div className="adm-chips" style={{ marginTop: 14, marginBottom: 4 }}>
          {CATEGORIES.map((c, idx) => {
            const count = mods.filter((m) => (showHidden || !m.is_hidden) && (m.categories || []).includes(idx)).length;
            const on = selectedView === idx;
            return (
              <button
                key={idx}
                type="button"
                className={`ch ${on ? 'on' : ''}`}
                style={on ? undefined : { borderColor: `${c[4]}66` }}
                onClick={() => switchView(idx)}
              >
                {c[0]} ({count})
              </button>
            );
          })}
          <button
            type="button"
            className={`ch ${selectedView === 'all' ? 'on' : ''}`}
            onClick={() => switchView('all')}
          >
            🌐 الترتيب العام ({mods.filter((m) => showHidden || !m.is_hidden).length})
          </button>
        </div>
      </section>

      <section className="adm-c">
        <div className="adm-ord-bar">
          <div>
            <h2 style={{ margin: 0 }}>{activeCatTitle}</h2>
            <small style={{ color: dirty ? '#ffc857' : '#a99fc0', fontWeight: 700 }}>
              {dirty ? '● يوجد تعديلات ترتيب لم تُحفظ بعد' : `عدد المرشحين في هذه القائمة: ${orderedList.length}`}
            </small>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" disabled={busy || orderedList.length < 2} onClick={resetAlphabetical}>
              🔤 ترتيب أبجدي
            </button>
            <button
              type="button"
              className={dirty ? 'gold' : ''}
              disabled={busy || !orderedList.length}
              onClick={saveOrder}
            >
              {busy ? 'جاري الحفظ...' : '💾 حفظ الترتيب'}
            </button>
          </div>
        </div>

        {!orderedList.length ? (
          <p style={{ padding: '18px 0', color: '#b8afd0' }}>لا يوجد مرشحين في هذه الجائزة حالياً.</p>
        ) : (
          <div className="adm-ord-list">
            {orderedList.map((m, idx) => (
              <div
                key={m.id}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragIdx !== null && dragIdx !== idx) {
                    moveItem(dragIdx, idx);
                  }
                  setDragIdx(null);
                }}
                onDragEnd={() => setDragIdx(null)}
                className={`adm-ord-row ${dragIdx === idx ? 'dragging' : ''}`}
                style={{ '--m': safeHex(m.color), opacity: m.is_hidden ? 0.55 : 1 }}
              >
                <div className="adm-ord-right">
                  <span className="adm-ord-drag" title="اسحب لتغيير المكان">⠿</span>
                  <span className={`adm-ord-rank ${idx === 0 ? 'top1' : idx === 1 ? 'top2' : idx === 2 ? 'top3' : ''}`}>
                    #{idx + 1}
                  </span>
                  <AdminAvatar mod={m} />
                  <div className="adm-ord-info">
                    <b>
                      {m.name} {m.is_hidden ? <small style={{ color: '#ff8d9d' }}>(مخفي)</small> : null}
                    </b>
                    <small dir="ltr">{m.kick ? `@${m.kick}` : '—'}</small>
                  </div>
                </div>

                <div className="adm-ord-actions">
                  <label className="adm-ord-pos" title="رقم المكان">
                    <span>المكان</span>
                    <select
                      value={idx + 1}
                      onChange={(e) => moveItem(idx, Number(e.target.value) - 1)}
                    >
                      {orderedList.map((_, posIdx) => (
                        <option key={posIdx} value={posIdx + 1}>
                          #{posIdx + 1}
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    title="رفع للأعلى"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, idx - 1)}
                  >
                    ⬆️
                  </button>
                  <button
                    type="button"
                    title="إنزال للأسفل"
                    disabled={idx === orderedList.length - 1}
                    onClick={() => moveItem(idx, idx + 1)}
                  >
                    ⬇️
                  </button>
                  <button
                    type="button"
                    title="نقل للمركز الأول"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, 0)}
                  >
                    🔝
                  </button>
                  <button
                    type="button"
                    title="نقل لآخر القائمة"
                    disabled={idx === orderedList.length - 1}
                    onClick={() => moveItem(idx, orderedList.length - 1)}
                  >
                    🔻
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
