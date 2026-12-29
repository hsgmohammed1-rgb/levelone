import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CATEGORIES, buildEndOrderForMod, cleanHandle, getModSlug, isValidPicUrl } from '../../lib/constants';
import { extractFromKick } from '../../lib/mediaExtractor';
import { supabase } from '../../lib/supabase';
import { recordAuditLog } from '../AdminHelpers';

const REJECT_REASON_SUGGESTIONS = [
  'غير مسجّل كمود في قناة الستريمر',
  'البيانات أو الحسابات المرفقة غير صحيحة',
  'لم يستوفِ شروط الترشّح للجوائز',
  'الصورة أو البانر غير مناسب أو لحساب آخر',
  'طلب مكرر أو موجود مسبقاً في المرشحين',
  'الفئات المختارة غير مناسبة للترشيح',
];

export function RequestsTab({ profile, onToast }) {
  const [requests, setRequests] = useState([]);
  const [tab, setTab] = useState('pending'); // 'pending' | 'auto_applied' | 'rejected' | 'history'
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState(null);
  const [rejectModal, setRejectModal] = useState(null); // { req, reason, isEdit }

  const loadRequests = useCallback(async () => {
    const { data } = await supabase
      .from('mod_requests')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) setRequests(data);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const counts = useMemo(() => {
    const pending = requests.filter((r) => r.status === 'pending').length;
    const autoApplied = requests.filter((r) => r.status === 'auto_applied').length;
    const rejected = requests.filter((r) => r.status === 'rejected').length;
    const history = requests.filter((r) =>
      ['approved', 'awaiting_verification'].includes(r.status)
    ).length;
    return { pending, autoApplied, rejected, history };
  }, [requests]);

  const visibleRequests = useMemo(() => {
    if (tab === 'pending') return requests.filter((r) => r.status === 'pending');
    if (tab === 'auto_applied') return requests.filter((r) => r.status === 'auto_applied');
    if (tab === 'rejected') return requests.filter((r) => r.status === 'rejected');
    return requests.filter((r) =>
      ['approved', 'awaiting_verification'].includes(r.status)
    );
  }, [requests, tab]);

  const approve = async (r) => {
    setBusyId(r.id);
    try {
      const { data: allMods } = await supabase.from('mods').select('*');
      const existing =
        r.request_type === 'add'
          ? null
          : (allMods || []).find(
              (m) => m.id === r.target_mod_id || m.name === r.target_mod_name
            );

      if (r.request_type !== 'add' && !existing) {
        throw new Error('المود غير موجود');
      }

      const modName = r.request_type === 'add' ? String(r.name || '').trim().slice(0, 24) : existing.name;
      if (!modName) throw new Error('اسم المود فارغ');

      const nextKick = cleanHandle(r.kick) || existing?.kick || '';
      const nextX = cleanHandle(r.x_handle) || existing?.x_handle || '';
      const nextDiscord = cleanHandle(r.discord) || existing?.discord || '';
      const nextCats =
        Array.isArray(r.categories) && r.categories.length
          ? r.categories
          : existing?.categories || [];

      let nextImg = existing?.img_url || '';
      let nextBanner = existing?.banner_url || '';
      let nextSource = existing?.avatar_source || 'kick';

      if (r.avatar_source === 'x') {
        nextSource = 'x';
        if (r.extracted_img_url) nextImg = r.extracted_img_url;
        if (r.extracted_banner_url) nextBanner = r.extracted_banner_url;
      } else if (r.avatar_source === 'kick') {
        nextSource = 'kick';
        if (r.extracted_img_url) nextImg = r.extracted_img_url;
        if (r.extracted_banner_url) nextBanner = r.extracted_banner_url;
        if (nextKick) {
          try {
            const kickMedia = await extractFromKick(nextKick);
            if (kickMedia.img) nextImg = kickMedia.img;
            if (kickMedia.banner) nextBanner = kickMedia.banner;
          } catch {
            // keep pre-fetched or existing media if Kick fails temporarily
          }
        }
      }

      const orderFields = buildEndOrderForMod(allMods || [], nextCats, existing);

      const nextStreamer =
        String(r.streamer_name || '').trim().slice(0, 60) || existing?.streamer_name || '';

      const modPayload = {
        name: modName,
        slug: existing?.slug || getModSlug({ kick: nextKick, name: modName }),
        color: /^#[0-9a-f]{6}$/i.test(r.color || '') ? r.color : (existing?.color || '#53fc18'),
        kick: nextKick,
        x_handle: nextX,
        discord: nextDiscord,
        streamer_name: nextStreamer,
        avatar_source: nextSource,
        img_url: nextImg,
        banner_url: nextBanner,
        categories: nextCats,
        sort_order: orderFields.sort_order,
        category_orders: orderFields.category_orders,
        is_hidden: existing?.is_hidden ?? false,
        updated_at: new Date().toISOString(),
      };

      const saveModWithOrderFallback = async (op) => {
        const res = await op(modPayload);
        if (res.error && /category_orders|streamer_name/i.test(res.error.message || '')) {
          const stripped = { ...modPayload };
          if (/category_orders/i.test(res.error.message || '')) delete stripped.category_orders;
          if (/streamer_name/i.test(res.error.message || '')) delete stripped.streamer_name;
          const retry = await op(stripped);
          if (retry.error && /category_orders|streamer_name/i.test(retry.error.message || '')) {
            const { category_orders: _o1, streamer_name: _o2, ...plain } = modPayload;
            return op(plain);
          }
          return retry;
        }
        return res;
      };

      if (existing) {
        const { error } = await saveModWithOrderFallback((p) =>
          supabase.from('mods').update(p).eq('id', existing.id)
        );
        if (error) throw error;
      } else {
        const { error } = await saveModWithOrderFallback((p) => supabase.from('mods').insert(p));
        if (error) throw error;
      }

      await supabase
        .from('mod_requests')
        .update({ status: 'approved', reviewed_by: profile.user_id, updated_at: new Date().toISOString() })
        .eq('id', r.id);

      await recordAuditLog(profile, 'قبول طلب مود', {
        type: r.request_type,
        mod: modName,
        streamer_name: nextStreamer || undefined,
        kick_sender: r.verified_chat_sender,
      });
      await loadRequests();
      onToast('تم قبول الطلب وإضافة المود ✓');
    } catch (err) {
      onToast(err?.message || 'ما قدرنا نقبل الطلب');
    } finally {
      setBusyId(null);
    }
  };

  const openRejectModal = (r, isEdit = false) => {
    const existing = String(r.reject_reason || '').trim();
    const initialReason =
      isEdit && existing && existing !== 'مرفوض من الإدارة' ? existing : '';
    setRejectModal({ req: r, reason: initialReason, isEdit });
  };

  const confirmReject = async () => {
    if (!rejectModal?.req) return;
    const r = rejectModal.req;
    const cleanReason = String(rejectModal.reason || '').trim().slice(0, 240);
    if (!cleanReason) {
      onToast('اختر سبباً مقترحاً أو اكتب سبب الرفض ليظهر للشخص');
      return;
    }

    setBusyId(r.id);
    try {
      const payload = {
        status: 'rejected',
        reject_reason: cleanReason,
        reviewed_by: profile.user_id,
        rejection_seen_at: null,
        updated_at: new Date().toISOString(),
      };

      let { error } = await supabase.from('mod_requests').update(payload).eq('id', r.id);
      if (error && /rejection_seen_at/i.test(error.message || '')) {
        const { rejection_seen_at: _omit, ...plain } = payload;
        const retry = await supabase.from('mod_requests').update(plain).eq('id', r.id);
        error = retry.error;
      }
      if (error) throw error;

      await recordAuditLog(
        profile,
        rejectModal.isEdit ? 'تعديل سبب رفض طلب' : 'رفض طلب مود',
        { mod: r.target_mod_name || r.name, reason: cleanReason }
      );
      setRejectModal(null);
      await loadRequests();
      onToast(rejectModal.isEdit ? 'تم حفظ سبب الرفض وإرسال الإشعار للشخص ✓' : 'تم رفض الطلب وحفظ السبب ✓');
    } catch (err) {
      onToast(err?.message || 'تعذر حفظ الرفض');
    } finally {
      setBusyId(null);
    }
  };

  const markReviewed = async (r) => {
    setBusyId(r.id);
    await supabase
      .from('mod_requests')
      .update({
        status: 'approved',
        reviewed_by: profile.user_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', r.id);
    await recordAuditLog(profile, 'مراجعة تعديل فوري', { mod: r.target_mod_name || r.name });
    await loadRequests();
    setBusyId(null);
    onToast('تم تسجيل المراجعة ✓');
  };

  const restoreToPending = async (r) => {
    setBusyId(r.id);
    await supabase
      .from('mod_requests')
      .update({
        status: 'pending',
        reject_reason: '',
        reviewed_by: profile.user_id,
        updated_at: new Date().toISOString(),
      })
      .eq('id', r.id);
    await recordAuditLog(profile, 'إعادة طلب مرفوض للمعلقة', { mod: r.target_mod_name || r.name });
    await loadRequests();
    setBusyId(null);
    onToast('تمت إعادة الطلب إلى قائمة الطلبات المعلقة ✓');
  };

  const removeRequestRow = async (r) => {
    if (!window.confirm('حذف هذا السجل؟')) return;
    setBusyId(r.id);
    await supabase.from('mod_requests').delete().eq('id', r.id);
    await loadRequests();
    setBusyId(null);
    onToast('تم حذف السجل');
  };

  if (loading) return <section className="adm-c">جاري تحميل الطلبات...</section>;

  const typeLabel = { add: '➕ انضمام', change: '🔁 تغيير فئات', edit: '✏️ تعديل بيانات' };
  const statusLabel = {
    awaiting_verification: '⏳ بانتظار التوثيق في الكيك',
    pending: '📥 موثّق — بانتظار الموافقة',
    auto_applied: '⚡ طُبّق تلقائياً بعد التوثيق',
    approved: '✅ مكتمل / تمت مراجعته',
    rejected: '⛔ مرفوض',
  };

  return (
    <div>
      <div className="adm-chips">
        <button type="button" className={`ch ${tab === 'pending' ? 'on' : ''}`} onClick={() => setTab('pending')}>
          ⏳ طلبات الإضافة ({counts.pending})
        </button>
        <button
          type="button"
          className={`ch ${tab === 'auto_applied' ? 'on' : ''}`}
          onClick={() => setTab('auto_applied')}
        >
          ⚡ تعديلات فورية للمراجعة ({counts.autoApplied})
        </button>
        <button type="button" className={`ch ${tab === 'rejected' ? 'on' : ''}`} onClick={() => setTab('rejected')}>
          ⛔ المرفوضة ({counts.rejected})
        </button>
        <button type="button" className={`ch ${tab === 'history' ? 'on' : ''}`} onClick={() => setTab('history')}>
          📜 السجل ({counts.history})
        </button>
        <button type="button" className="ch" onClick={loadRequests}>
          🔄 تحديث
        </button>
      </div>

      {!visibleRequests.length ? (
        <section className="adm-c">
          <h2>
            {tab === 'pending'
              ? 'ما في طلبات إضافة معلقة 🎉'
              : tab === 'auto_applied'
                ? 'ما في تعديلات فورية جديدة للمراجعة'
                : tab === 'rejected'
                  ? 'ما في طلبات مرفوضة حالياً'
                  : 'السجل فارغ'}
          </h2>
        </section>
      ) : (
        <div className="adm-g">
          {visibleRequests.map((r) => (
            <section className="adm-c" key={r.id}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                <span className={`adm-badge ${r.status === 'rejected' ? 'blocked' : r.status === 'auto_applied' || r.status === 'approved' ? 'active' : 'suspended'}`}>
                  {statusLabel[r.status] || r.status}
                </span>
                <small style={{ color: '#9c92b8' }}>{new Date(r.created_at).toLocaleString('ar-EG')}</small>
              </div>

              <h2>
                {typeLabel[r.request_type] || r.request_type} — {r.target_mod_name || r.name}
              </h2>

              {r.verify_code ? (
                <p style={{ fontSize: 12, color: '#8dff8d', marginBottom: 6 }}>
                  🔐 التوثيق: المطلوب <b dir="ltr">@{r.verify_kick_username || r.kick}</b>
                  {r.verified_chat_sender ? (
                    <>
                      {' '}
                      · أرسلها <b dir="ltr">@{r.verified_chat_sender}</b>
                    </>
                  ) : null}
                  {' '}· الرمز <code dir="ltr">{r.verify_code}</code>
                </p>
              ) : null}

              {r.reject_reason ? (
                <div className="adm-user-reason">{r.reject_reason}</div>
              ) : null}

              {r.streamer_name ? (
                <p style={{ marginTop: 4, marginBottom: 6, fontSize: 13.5, color: '#ffc857' }}>
                  🎙️ مود عند الستريمر: <b>{r.streamer_name}</b>
                </p>
              ) : null}

              <p dir="ltr" style={{ fontSize: 13, color: '#c6bedb' }}>
                {[r.kick ? `kick: ${r.kick}` : '', r.x_handle ? `x: ${r.x_handle}` : '', r.discord ? `dc: ${r.discord}` : '']
                  .filter(Boolean)
                  .join(' · ')}
              </p>

              {(r.categories || []).length ? (
                <p style={{ marginTop: 6, fontSize: 13 }}>
                  الفئات: <b>{r.categories.map((i) => CATEGORIES[i]?.[0]).filter(Boolean).join(' + ')}</b>
                </p>
              ) : null}

              {r.avatar_source || r.color ? (
                <p style={{ marginTop: 6, fontSize: 12, color: '#ffc857', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  {r.avatar_source ? (
                    <span>المصدر: {r.avatar_source === 'x' ? 'X (مرفوعة بالتخزين)' : 'Kick API'}</span>
                  ) : null}
                  {/^#[0-9a-f]{6}$/i.test(r.color || '') ? (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      · لون التصميم:
                      <i
                        style={{
                          display: 'inline-block',
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          background: r.color,
                          border: '1px solid #fff',
                        }}
                      />
                      <code dir="ltr">{r.color}</code>
                    </span>
                  ) : null}
                </p>
              ) : null}

              {isValidPicUrl(r.extracted_img_url) || isValidPicUrl(r.extracted_banner_url) ? (
                <div style={{ marginTop: 8, borderRadius: 12, overflow: 'hidden', border: '1px solid #ffffff22' }}>
                  {isValidPicUrl(r.extracted_banner_url) ? (
                    <img
                      src={r.extracted_banner_url}
                      alt=""
                      style={{ width: '100%', height: 68, objectFit: 'cover', display: 'block' }}
                    />
                  ) : null}
                  {isValidPicUrl(r.extracted_img_url) ? (
                    <img
                      src={r.extracted_img_url}
                      alt=""
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        margin: 8,
                        border: '2px solid #ffc857',
                      }}
                    />
                  ) : null}
                </div>
              ) : null}

              <div className="adm-row" style={{ justifyContent: 'flex-start' }}>
                {r.status === 'pending' ? (
                  <>
                    <button
                      type="button"
                      className="gold"
                      disabled={busyId === r.id}
                      onClick={() => approve(r)}
                    >
                      ✅ قبول وإظهار بالموقع
                    </button>
                    <button
                      type="button"
                      className="red"
                      disabled={busyId === r.id}
                      onClick={() => openRejectModal(r, false)}
                    >
                      ❌ رفض وذكر السبب
                    </button>
                  </>
                ) : r.status === 'auto_applied' ? (
                  <button
                    type="button"
                    className="gold"
                    disabled={busyId === r.id}
                    onClick={() => markReviewed(r)}
                  >
                    ✓ تمت المراجعة
                  </button>
                ) : r.status === 'rejected' ? (
                  <>
                    <button
                      type="button"
                      className="gold"
                      disabled={busyId === r.id}
                      onClick={() => openRejectModal(r, true)}
                    >
                      {!r.reject_reason || r.reject_reason === 'مرفوض من الإدارة'
                        ? '📝 إضافة سبب الرفض'
                        : '✏️ تعديل السبب'}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === r.id}
                      onClick={() => restoreToPending(r)}
                    >
                      ↩️ إعادة للمراجعة
                    </button>
                    <button
                      type="button"
                      className="red"
                      disabled={busyId === r.id}
                      onClick={() => removeRequestRow(r)}
                    >
                      🗑️ حذف السجل
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="red"
                    disabled={busyId === r.id}
                    onClick={() => removeRequestRow(r)}
                  >
                    🗑️ حذف السجل
                  </button>
                )}
              </div>
            </section>
          ))}
        </div>
      )}

      {rejectModal ? (
        <div className="adm-sh">
          <div className="adm-c" style={{ width: 'min(520px, 100%)', maxHeight: '90vh', overflowY: 'auto' }}>
            <h2>
              {rejectModal.isEdit ? '📝 إضافة / تعديل سبب الرفض' : '⛔ رفض الطلب وتحديد السبب'} —{' '}
              {rejectModal.req.target_mod_name || rejectModal.req.name}
            </h2>
            <p style={{ fontSize: 13, color: '#b8afd0', marginBottom: 10 }}>
              سيظهر هذا السبب مباشرة للشخص عند دخوله للموقع في رسالة «تم رفضك».
            </p>

            <label style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#ffe08a', marginBottom: 6 }}>
              💡 أسباب مقترحة (اضغط للاختيار):
            </label>
            <div className="adm-chips" style={{ marginBottom: 10 }}>
              {REJECT_REASON_SUGGESTIONS.map((sug) => (
                <button
                  key={sug}
                  type="button"
                  className={`ch ${rejectModal.reason.trim() === sug ? 'on' : ''}`}
                  onClick={() => setRejectModal((m) => (m ? { ...m, reason: sug } : m))}
                >
                  {sug}
                </button>
              ))}
            </div>

            <label>
              سبب الرفض (يظهر للمرفوض)
              <textarea
                rows={3}
                maxLength={240}
                value={rejectModal.reason}
                placeholder="اكتب سبب الرفض أو اختر سبباً من الأعلى..."
                onChange={(e) =>
                  setRejectModal((m) => (m ? { ...m, reason: e.target.value } : m))
                }
              />
            </label>

            <div className="adm-row" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="red"
                disabled={busyId === rejectModal.req.id}
                onClick={confirmReject}
              >
                {busyId === rejectModal.req.id
                  ? 'جاري الحفظ...'
                  : rejectModal.isEdit
                    ? '💾 حفظ السبب وإشعار الشخص'
                    : '⛔ تأكيد الرفض وإرسال السبب'}
              </button>
              <button
                type="button"
                disabled={busyId === rejectModal.req.id}
                onClick={() => setRejectModal(null)}
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
