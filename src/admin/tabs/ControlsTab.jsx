import React, { useCallback, useEffect, useState } from 'react';
import { CATEGORIES, DEFAULT_END_AT, getModSlug, isValidPicUrl, safeHex } from '../../lib/constants';
import { supabase } from '../../lib/supabase';
import { getFlatTrophySvgMarkup } from '../../components/Trophy3D';
import { recordAuditLog } from '../AdminHelpers';

function toRiyadhLocalInput(isoStr) {
  const ms = Date.parse(isoStr || DEFAULT_END_AT) || Date.parse(DEFAULT_END_AT);
  return new Date(ms + 108e5).toISOString().slice(0, 16);
}

export function ControlsTab({ profile, onToast }) {
  const [settings, setSettings] = useState({
    voting_open: true,
    end_at: DEFAULT_END_AT,
    results_published: false,
  });
  const [tmInput, setTmInput] = useState(() => toRiyadhLocalInput(DEFAULT_END_AT));
  const [now, setNow] = useState(() => Date.now());
  const [ogBaseUrl, setOgBaseUrl] = useState(() => window.location.origin + '/');
  const [ogStatus, setOgStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const loadSettings = useCallback(async () => {
    const { data } = await supabase.from('app_settings').select('*').eq('id', 1).maybeSingle();
    if (data) {
      setSettings(data);
      setTmInput(toRiyadhLocalInput(data.end_at));
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const endAtMs = Date.parse(settings.end_at || DEFAULT_END_AT) || Date.parse(DEFAULT_END_AT);
  const leftSec = Math.floor(Math.max(0, endAtMs - now) / 1000);

  const updateSettings = async (patch, logAction) => {
    setBusy(true);
    try {
      const { error } = await supabase
        .from('app_settings')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', 1);
      if (error) throw error;
      await recordAuditLog(profile, logAction, patch);
      await loadSettings();
      onToast('تم الحفظ ✓');
    } catch (e) {
      onToast(e?.message || 'تعذر التحديث');
    } finally {
      setBusy(false);
    }
  };

  const exportCsv = async () => {
    const { data, error } = await supabase.rpc('export_votes_for_ctl');
    if (error || !Array.isArray(data)) {
      onToast('تعذر تصدير البيانات');
      return;
    }
    const escCsv = (x) =>
      '"' + String(x ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"';
    const rows = [
      ['المصوت', 'الفئة', 'الاختيار', 'الوقت'],
      ...data.map((r) => [
        r.voter_name,
        CATEGORIES[r.category_id]?.[0] || r.category_id,
        r.mod_name,
        r.created_at,
      ]),
    ];
    const blob = new Blob(['\ufeff' + rows.map((r) => r.map(escCsv).join(',')).join('\n')], {
      type: 'text/csv;charset=utf-8',
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'level-one-votes.csv';
    a.click();
    onToast('تم تنزيل ملف CSV ✓');
  };

  const wipeVotes = async () => {
    if (!window.confirm('هل أنت متأكد من حذف كل الأصوات نهائياً؟ لا يمكن التراجع!')) return;
    if (!window.confirm('تأكيد نهائي: تصفير جميع الأصوات؟')) return;
    setBusy(true);
    const { error } = await supabase.rpc('wipe_all_votes');
    setBusy(false);
    if (!error) {
      await recordAuditLog(profile, 'تصفير جميع الأصوات', {});
      onToast('تم تصفير جميع الأصوات');
    }
  };

  const generateOgCardsZip = async () => {
    const cleanBase = ogBaseUrl.trim().replace(/[?#].*$/, '').replace(/\/?$/, '/');
    if (!/^https:\/\/[^\/]+\./.test(cleanBase)) {
      setOgStatus('اكتب رابط موقع يبدأ بـ https://');
      return;
    }
    setBusy(true);
    setOgStatus('جاري توليد بطاقات المشاركة OG للمودات...');
    try {
      const { data: mods } = await supabase.from('mods').select('*').eq('is_hidden', false);
      const loadImg = (src) =>
        new Promise((res) => {
          if (!src) return res(null);
          const im = new Image();
          if (!src.startsWith('data:')) im.crossOrigin = 'anonymous';
          im.onload = () => res(im);
          im.onerror = () => res(null);
          im.src = src;
        });

      const emblemImg = await loadImg('/655678998.webp');

      const drawCard = async (m) => {
        const cv = document.createElement('canvas');
        cv.width = 1200;
        cv.height = 630;
        const g = cv.getContext('2d');
        const col = m ? safeHex(m.color) : '#ff6a13';
        g.fillStyle = '#0d0503';
        g.fillRect(0, 0, 1200, 630);
        const rad = g.createRadialGradient(m ? 930 : 600, 260, 0, m ? 930 : 600, 260, 720);
        rad.addColorStop(0, col + '99');
        rad.addColorStop(1, col + '00');
        g.fillStyle = rad;
        g.fillRect(0, 0, 1200, 630);
        g.strokeStyle = '#ffc52e';
        g.lineWidth = 6;
        g.strokeRect(18, 18, 1164, 594);
        g.direction = 'rtl';
        g.textBaseline = 'middle';

        const text = (t, x, y, size, color, max, font = 'Cairo') => {
          g.font = `${font === 'Cairo' ? 800 : 400} ${size}px ${font}`;
          g.fillStyle = color;
          g.fillText(t, x, y, max);
        };

        const drawCta = (x, label) => {
          const l = g.createLinearGradient(0, 504, 0, 580);
          l.addColorStop(0, '#ffe58a');
          l.addColorStop(1, '#ff6a13');
          g.fillStyle = l;
          g.beginPath();
          g.roundRect(x - 210, 504, 420, 76, 38);
          g.fill();
          g.textAlign = 'center';
          text(label, x, 544, 40, '#2a0f00', 380, 'Lalezar');
        };

        if (!m) {
          if (emblemImg) {
            g.save();
            g.beginPath();
            g.arc(600, 148, 86, 0, Math.PI * 2);
            g.clip();
            g.drawImage(emblemImg, 514, 62, 172, 172);
            g.restore();
            g.beginPath();
            g.arc(600, 148, 89, 0, Math.PI * 2);
            g.strokeStyle = '#ffc52e';
            g.lineWidth = 6;
            g.stroke();
          }
          g.textAlign = 'center';
          text('حفل جوائز المودات 2026', 600, 290, 74, '#ffd76a', 1080, 'Lalezar');
          text('Level One · عشر كؤوس، ومين يستاهلها؟ القرار بيدك', 600, 368, 32, '#fff4e0', 1000);
          for (let i = 0; i < 10; i++) {
            const cupMarkup = getFlatTrophySvgMarkup(i, i === 0);
            const cupImg = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cupMarkup));
            if (cupImg) g.drawImage(cupImg, 130 + i * 96, 402, 74, 86);
          }
          drawCta(600, 'صوّت الآن لأفضل مود');
        } else {
          if (emblemImg) {
            g.save();
            g.beginPath();
            g.arc(92, 92, 42, 0, Math.PI * 2);
            g.clip();
            g.drawImage(emblemImg, 50, 50, 84, 84);
            g.restore();
            g.beginPath();
            g.arc(92, 92, 44, 0, Math.PI * 2);
            g.strokeStyle = '#ffc52e';
            g.lineWidth = 4;
            g.stroke();
          }
          const im = await loadImg(isValidPicUrl(m.img_url) ? m.img_url : '');
          g.save();
          g.beginPath();
          g.arc(930, 275, 180, 0, Math.PI * 2);
          g.fillStyle = col;
          g.fill();
          g.clip();
          if (im) {
            const k = Math.max(360 / im.width, 360 / im.height);
            g.drawImage(im, 930 - (im.width * k) / 2, 275 - (im.height * k) / 2, im.width * k, im.height * k);
          } else {
            g.textAlign = 'center';
            text([...m.name][0], 930, 285, 190, '#0d0503', 300, 'Lalezar');
          }
          g.restore();
          g.beginPath();
          g.arc(930, 275, 186, 0, Math.PI * 2);
          g.strokeStyle = col;
          g.lineWidth = 12;
          g.stroke();
          g.textAlign = 'center';
          text('مود Level One', 930, 505, 38, '#ffd76a', 420);
          g.textAlign = 'right';
          text('مرشح في حفل جوائز المودات 2026', 680, 92, 30, '#ffd76a', 520);
          text(m.name, 680, 180, 86, '#fff', 560, 'Lalezar');
          const mine = (m.categories || []).slice(0, 2);
          for (const [n, ci] of mine.entries()) {
            const y = 262 + n * 112;
            const cupMarkup = getFlatTrophySvgMarkup(ci, false);
            const cupImg = await loadImg('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(cupMarkup));
            if (cupImg) g.drawImage(cupImg, 585, y, 86, 100);
            text(CATEGORIES[ci]?.[1] || '', 560, y + 32, 36, '#ffd76a', 460, 'Lalezar');
            text(CATEGORIES[ci]?.[0] || '', 560, y + 76, 26, '#fff4e0', 460);
          }
          drawCta(390, 'صوّت لي الآن');
        }
        return new Promise((ok) => cv.toBlob((b) => ok(b), 'image/jpeg', 0.88));
      };

      const escHtml = (s) =>
        String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      const ver = Date.now().toString(36);
      const mainBlob = await drawCard(null);
      if (mainBlob) zip.file('og.jpg', mainBlob);
      for (const m of mods || []) {
        const slug = getModSlug(m);
        const b = await drawCard(m);
        if (b) zip.file(`og/${slug}.jpg`, b);
        const catsText = (m.categories || []).map((ci) => CATEGORIES[ci]?.[0]).filter(Boolean).join(' و');
        const pageUrl = `${cleanBase}m/${encodeURIComponent(slug)}/`;
        const imgUrl = `${cleanBase}og/${encodeURIComponent(slug)}.jpg?v=${ver}`;
        zip.file(
          `m/${slug}/index.html`,
          `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(m.name)} | حفل جوائز المودات 2026</title><link rel="icon" type="image/webp" href="../../655678998.webp"><meta property="og:type" content="website"><meta property="og:site_name" content="Level One Awards 2026"><meta property="og:title" content="${escHtml('صوّت لـ ' + m.name + ' 🏆')}"><meta property="og:description" content="${escHtml('مرشح لـ ' + (catsText || 'جوائز المودات') + ' — صوّت الآن في Level One')}"><meta property="og:image" content="${escHtml(imgUrl)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:url" content="${escHtml(pageUrl)}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${escHtml('صوّت لـ ' + m.name + ' 🏆')}"><meta name="twitter:description" content="${escHtml('مرشح لـ ' + (catsText || 'جوائز المودات') + ' — صوّت الآن في Level One')}"><meta name="twitter:image" content="${escHtml(imgUrl)}"><script>location.replace('../../#mod/'+encodeURIComponent(${JSON.stringify(slug).replace(/</g, '\\u003c')}))<\/script></head><body style="background:#0d0503;color:#ffe9a8;font-family:Cairo,sans-serif;text-align:center;padding:40px"><a href="../../#mod/${encodeURIComponent(slug)}" style="color:#ffc52e">الانتقال إلى صفحة ${escHtml(m.name)}</a></body></html>`
        );
      }

      const out = await zip.generateAsync({ type: 'blob' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(out);
      a.download = 'level-one-og-cards.zip';
      a.click();
      setOgStatus('تم توليد وتنزيل حزمة صور OG بنجاح ✓');
    } catch (e) {
      setOgStatus(e?.message || 'تعذر توليد الصور');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-g">
      <section className="adm-c">
        <h2>حالة التصويت والنتائج</h2>
        <p>التصويت: {settings.voting_open ? '🟢 مفتوح' : '🔴 مسكّر'}</p>
        <p style={{ marginTop: 6 }}>
          النتائج العامة: {settings.results_published ? '🏆 منشورة للجميع' : '🔒 مخفية حتى انتهاء العداد'}
        </p>
        <div className="adm-row" style={{ justifyContent: 'start' }}>
          <button
            type="button"
            className="gold"
            disabled={busy}
            onClick={() => updateSettings({ voting_open: !settings.voting_open }, 'تبديل حالة التصويت')}
          >
            {settings.voting_open ? 'إغلاق التصويت' : 'فتح التصويت'}
          </button>
          <button
            type="button"
            className={settings.results_published ? 'red' : ''}
            disabled={busy}
            onClick={() =>
              updateSettings(
                { results_published: !settings.results_published },
                'تبديل نشر النتائج العامة'
              )
            }
          >
            {settings.results_published ? 'إخفاء النتائج العامة' : 'نشر النتائج الآن'}
          </button>
        </div>
      </section>

      <section className="adm-c">
        <h2>⏱️ موعد إعلان الفائزين</h2>
        <div className="adm-cdn">
          {leftSec ? (
            [
              ['يوم', leftSec / 86400],
              ['ساعة', (leftSec / 3600) % 24],
              ['دقيقة', (leftSec / 60) % 60],
              ['ثانية', leftSec % 60],
            ].map(([lbl, v]) => (
              <div key={lbl}>
                <b>{String(Math.floor(v)).padStart(2, '0')}</b>
                {lbl}
              </div>
            ))
          ) : (
            <div>
              <b>🎉</b>انتهى الوقت، النتائج مفتوحة
            </div>
          )}
        </div>
        <label>
          التاريخ والوقت (بتوقيت السعودية)
          <input
            type="datetime-local"
            value={tmInput}
            onChange={(e) => setTmInput(e.target.value)}
          />
        </label>
        <div className="adm-row">
          <button
            type="button"
            className="gold"
            disabled={busy}
            onClick={() => {
              const ms = Date.parse(tmInput + ':00+03:00');
              if (!ms) return onToast('اختر تاريخ صحيح');
              const isFuture = ms > Date.now();
              updateSettings(
                { end_at: new Date(ms).toISOString(), results_published: !isFuture },
                'تحديث موعد الإعلان'
              );
            }}
          >
            💾 حفظ الموعد
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const nextMs = Math.max(endAtMs, Date.now()) + 36e5;
              updateSettings(
                { end_at: new Date(nextMs).toISOString(), results_published: nextMs <= Date.now() },
                'تمديد ساعة'
              );
            }}
          >
            + ساعة
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const nextMs = Math.max(endAtMs, Date.now()) + 864e5;
              updateSettings(
                { end_at: new Date(nextMs).toISOString(), results_published: nextMs <= Date.now() },
                'تمديد يوم'
              );
            }}
          >
            + يوم
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              const nextMs = Math.max(endAtMs, Date.now()) - 36e5;
              updateSettings(
                { end_at: new Date(nextMs).toISOString(), results_published: nextMs <= Date.now() },
                'تقليص ساعة'
              );
            }}
          >
            − ساعة
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              updateSettings(
                { end_at: DEFAULT_END_AT, results_published: false, voting_open: true },
                'إعادة ضبط الموعد الافتراضي'
              )
            }
          >
            ↺ 1/1/2027
          </button>
          <button
            type="button"
            className="red"
            disabled={busy}
            onClick={() => {
              if (!window.confirm('إعلان الفائزين الآن وإغلاق التصويت؟')) return;
              updateSettings(
                { end_at: new Date().toISOString(), voting_open: false, results_published: true },
                'إعلان الفائزين فوراً'
              );
            }}
          >
            🚀 أعلن الآن
          </button>
        </div>
      </section>

      <section className="adm-c">
        <h2>البيانات وصور المعاينة OG</h2>
        <div className="adm-row" style={{ justifyContent: 'start' }}>
          <button type="button" onClick={exportCsv}>
            ⬇️ تصدير CSV
          </button>
          <button type="button" className="red" disabled={busy} onClick={wipeVotes}>
            🧨 تصفير الأصوات
          </button>
        </div>
        <label style={{ marginTop: 14 }}>
          رابط الموقع لتوليد صور معاينة X (OG Cards)
          <input dir="ltr" value={ogBaseUrl} onChange={(e) => setOgBaseUrl(e.target.value)} />
        </label>
        <div className="adm-row" style={{ justifyContent: 'start' }}>
          <button type="button" disabled={busy} onClick={generateOgCardsZip}>
            🖼️ تنزيل صور OG للمودات (ZIP)
          </button>
        </div>
        {ogStatus ? <p style={{ fontSize: 12, color: '#ffc857', marginTop: 8 }}>{ogStatus}</p> : null}
      </section>
    </div>
  );
}
