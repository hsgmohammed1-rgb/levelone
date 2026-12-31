import React, { useEffect, useMemo, useState } from 'react';
import { WinnersShowModal } from './WinnersShowModal';

export function CountdownModal({ endAtMs, onFinished, onClose }) {
  const [now, setNow] = useState(() => Date.now());
  const startMs = Date.parse('2026-12-01T00:00:00+03:00');
  const finishedRef = React.useRef(false);
  const onFinishedRef = React.useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const left = Math.max(0, endAtMs - now);

  useEffect(() => {
    if (left === 0 && !finishedRef.current) {
      finishedRef.current = true;
      const t = setTimeout(() => onFinishedRef.current?.(), 1200);
      return () => clearTimeout(t);
    }
    if (left > 0) {
      finishedRef.current = false;
    }
  }, [left]);

  const sec = Math.floor(left / 1000);
  const vals = [
    Math.floor(sec / 86400),
    Math.floor(sec / 3600) % 24,
    Math.floor(sec / 60) % 60,
    sec % 60,
  ];
  const maxes = [31, 24, 60, 60];
  const labels = ['يوم', 'ساعة', 'دقيقة', 'ثانية'];
  const pct = Math.min(100, Math.max(0, ((now - startMs) / Math.max(1, endAtMs - startMs)) * 100));

  const sparks = useMemo(
    () =>
      Array.from({ length: 28 }, (_, i) => ({
        key: i,
        left: `${(i * 37) % 100}%`,
        delay: `-${(i * 0.7) % 8}s`,
        dur: `${5 + (i % 5)}s`,
      })),
    []
  );

  return (
    <div className="ov cdw">
      <div className="rays2" />
      {sparks.map((s) => (
        <i
          key={s.key}
          className="sp2"
          style={{ left: s.left, animationDelay: s.delay, animationDuration: s.dur }}
        />
      ))}

      <div className="cd">
        <img src="/logo.webp" alt="Level One" />
        <p className="k">{left === 0 ? 'حان وقت الإعلان 🎉' : 'الإعلان عن الفائزين'}</p>
        <div className="date">
          {new Date(endAtMs)
            .toLocaleDateString('en-GB', {
              timeZone: 'Asia/Riyadh',
              day: 'numeric',
              month: 'numeric',
              year: 'numeric',
            })
            .replaceAll('/', ' / ')}
        </div>
        <p>
          الساعة{' '}
          {new Date(endAtMs).toLocaleTimeString('ar-SA-u-nu-latn', {
            timeZone: 'Asia/Riyadh',
            hour: 'numeric',
            minute: '2-digit',
          })}{' '}
          بتوقيت السعودية
        </p>

        <div className="us" role="timer">
          {labels.map((lbl, i) => (
            <div className="u" key={lbl}>
              <div style={{ '--p': `${(vals[i] / maxes[i]) * 100}%` }}>
                <b>{String(vals[i]).padStart(2, '0')}</b>
              </div>
              <span>{lbl}</span>
            </div>
          ))}
        </div>

        <div className="pr">
          <i style={{ width: `${pct}%` }} />
        </div>
        <p className="now">
          الوقت الآن في السعودية:{' '}
          {new Date(now).toLocaleTimeString('ar-SA-u-nu-latn', { timeZone: 'Asia/Riyadh' })}
        </p>
        <button type="button" className="go" onClick={onClose}>
          🏆 راجع تصويتك
        </button>
      </div>
    </div>
  );
}

export function FinaleModal({ mods, winners, showData = null, onClose }) {
  return <WinnersShowModal mods={mods} winners={winners} showData={showData} onClose={onClose} />;
}
