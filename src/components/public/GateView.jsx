import React, { useEffect, useMemo, useState } from 'react';
import { CATEGORIES } from '../../lib/constants';
import { Trophy3D } from '../Trophy3D';
import { triggerBurst } from '../FireworksCanvas';

export function GateView({
  initialName,
  redirectHint = false,
  notice = '',
  isOver = false,
  onOpenShow,
  onBrowseArchive,
  onEnter,
}) {
  const [name, setName] = useState(initialName || '');
  const [err, setErr] = useState(notice || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (notice) setErr(notice);
  }, [notice]);

  const laurelHtml = useMemo(() => {
    const R = 92;
    let h =
      '<defs><linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".5" stop-color="#ffc11f"/><stop offset="1" stop-color="#c96a00"/></linearGradient></defs>';
    for (const s of [-1, 1]) {
      const pt = (d, r) => {
        const a = (d * Math.PI) / 180;
        return [100 + s * Math.sin(a) * r, 100 + Math.cos(a) * r];
      };
      h += `<path class="stemline" pathLength="1" d="M${pt(12, R)}A${R} ${R} 0 0 ${s > 0 ? 0 : 1} ${pt(138, R)}"/>`;
      for (let i = 0; i < 9; i++) {
        const d = 22 + i * 14;
        const k = 1 - i * 0.045;
        for (const o of [1, -1]) {
          const [x, y] = pt(d + (o > 0 ? 4 : 0), R + o * 6 * k);
          const rot = -s * (d + 90) + s * o * 28;
          h += `<g transform="translate(${x} ${y}) rotate(${rot})"><path class="leaf" style="animation-delay:${
            0.4 + i * 0.12
          }s" fill="url(#lg)" stroke="#5a2400" stroke-width=".7" d="M${-9 * k} 0Q0 ${-6 * k} ${9 * k} 0Q0 ${6 * k} ${-9 * k} 0Z"/></g>`;
        }
      }
    }
    return h;
  }, []);

  const submit = async () => {
    if (busy) return;
    const clean = name.trim().replace(/\s+/g, ' ').slice(0, 24);
    if (clean.length < 2) {
      setErr('اكتب اسمك (حرفين على الأقل) عشان تدخل وتصوت');
      return;
    }
    setErr('');
    setBusy(true);
    triggerBurst(window.innerWidth / 2, window.innerHeight * 0.7, 200);
    try {
      await onEnter(clean);
    } catch (e) {
      setErr(e?.message || 'تعذر تسجيل الدخول، حاول مرة ثانية');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section id="gate">
      <div className="crest">
        <svg className="laurel" viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: laurelHtml }} />
        <img className="mods" src="/logo.webp" alt="شعار مودات لفل ون" />
      </div>

      <div className="title">
        <h1>{isOver ? 'ذكرى حفل جوائز المودات' : 'حفل جوائز المودات'}</h1>
        <div className="year">2026</div>
      </div>

      <div className="podium" id="hero" aria-hidden="true">
        <div className="pc side" style={{ '--gc': CATEGORIES[2][4] }}>
          <Trophy3D catIdx={2} />
        </div>
        <div className="pc mid" style={{ '--gc': CATEGORIES[9][4] }}>
          <Trophy3D catIdx={9} />
        </div>
        <div className="pc side" style={{ '--gc': CATEGORIES[0][4] }}>
          <Trophy3D catIdx={0} />
        </div>
      </div>

      <p className="tag">
        {isOver ? (
          <>
            ✨ انتهى التصويت وتُوج الأبطال — <b>هذه الصفحة ذكرى خالدة لحفل 2026</b>
          </>
        ) : redirectHint ? (
          'سجّل اسمك أولاً للدخول وعرض صفحة المود والتصويت'
        ) : (
          <>
            عشر كؤوس، ومين يستاهلها؟ <b>القرار بيدك</b>
          </>
        )}
      </p>

      <div className="form">
        {isOver ? (
          <>
            {onOpenShow ? (
              <button
                id="enter"
                type="button"
                onClick={onOpenShow}
                style={{ marginBottom: 8 }}
              >
                🎉 إعادة مشاهدة حفل الفائزين
              </button>
            ) : null}
            {onBrowseArchive ? (
              <button
                type="button"
                className="gate-archive-btn"
                onClick={onBrowseArchive}
              >
                🏆 تصفح ذكرى الأبطال والمرشحين
              </button>
            ) : null}
          </>
        ) : (
          <>
            <input
              id="who"
              maxLength={24}
              placeholder="اكتب اسمك"
              aria-label="اسمك"
              disabled={busy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && submit()}
            />
            <button id="enter" type="button" disabled={busy} onClick={submit}>
              {busy ? 'جاري الدخول...' : 'ادخل الحفل'}
            </button>
            {err ? (
              <div id="err" role="alert">
                {err}
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
