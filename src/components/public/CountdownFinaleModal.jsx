import React, { useEffect, useMemo, useState } from 'react';
import { CATEGORIES, safeHex } from '../../lib/constants';
import { FlatTrophy } from '../Trophy3D';
import { triggerBurst } from '../FireworksCanvas';
import { ModAvatar, ModBanner } from './Avatar';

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

export function FinaleModal({ mods, winners, onClose }) {
  const [idx, setIdx] = useState(0); // 0..9 = category, 10 = all hall
  const [auto, setAuto] = useState(false);
  const [rolling, setRolling] = useState(true);
  const [rollTick, setRollTick] = useState(0);
  const [flash, setFlash] = useState(false);

  const isHall = idx >= CATEGORIES.length;

  const currentPool = useMemo(
    () => mods.filter((m) => !m.is_hidden && (m.categories || []).includes(idx)),
    [mods, idx]
  );

  const currentWinnersData = useMemo(() => {
    const rows = winners.filter((w) => w.category_id === idx);
    const top = rows.length ? Number(rows[0].total_points || 0) : 0;
    const rawVotes = rows.length ? Number(rows[0].raw_votes || 0) : 0;
    const winMods = rows
      .map((r) => mods.find((m) => m.id === r.mod_id || m.name === r.mod_name))
      .filter(Boolean);
    return { top, rawVotes, winMods };
  }, [winners, mods, idx]);

  useEffect(() => {
    if (isHall) {
      triggerBurst(window.innerWidth / 2, window.innerHeight / 3, 220, ['#ffd23f', '#ff6a13', '#fff']);
      return;
    }

    setRolling(true);
    setRollTick(0);
    setFlash(false);

    const timers = [];
    const startTimer = setTimeout(() => {
      let k = 0;
      const stepSpin = () => {
        k += 1;
        setRollTick(k);
        if (k < 18) {
          timers.push(setTimeout(stepSpin, 70 + k * k * 0.8));
        } else {
          timers.push(
            setTimeout(() => {
              setRolling(false);
              if (currentWinnersData.top > 0) {
                setFlash(true);
                timers.push(setTimeout(() => setFlash(false), 700));
                const cols = [currentWinnersData.winMods[0]?.color || '#ffd23f', '#ffd23f', '#fff'];
                [0.5, 0.15, 0.85].forEach((x, n) => {
                  timers.push(
                    setTimeout(
                      () => triggerBurst(window.innerWidth * x, window.innerHeight * (n ? 0.6 : 0.4), 110, cols),
                      n * 350
                    )
                  );
                });
              }
            }, 500)
          );
        }
      };
      stepSpin();
    }, 900);
    timers.push(startTimer);

    return () => timers.forEach(clearTimeout);
  }, [idx, isHall, currentWinnersData]);

  useEffect(() => {
    if (!auto || rolling || isHall) return;
    const t = setTimeout(() => setIdx((i) => i + 1), 4000);
    return () => clearTimeout(t);
  }, [auto, rolling, isHall]);

  const renderWinnerCard = (m, d = 0) => (
    <div key={m.id} className="wc" style={{ '--m': safeHex(m.color), animationDelay: `${d}s` }}>
      <ModBanner mod={m} />
      <ModAvatar mod={m} />
      <h3>{m.name}</h3>
    </div>
  );

  return (
    <div className="ov cdw">
      <div className="rays2" />
      {flash ? <div className="fl" /> : null}
      <div className="fz">
        {isHall ? (
          <>
            <h2 className="ct">🏆 أبطال الحفل 🏆</h2>
            <div className="hall">
              {CATEGORIES.map((c, x) => {
                const rows = winners.filter((w) => w.category_id === x);
                const wMods = rows
                  .map((r) => mods.find((m) => m.id === r.mod_id || m.name === r.mod_name))
                  .filter(Boolean);
                return (
                  <div className="h" key={x} style={{ animationDelay: `${x * 0.12}s` }}>
                    <FlatTrophy catIdx={x} withLogo={x === 0} />
                    <small>{c[0]}</small>
                    {wMods.length ? (
                      wMods.map((m, mi) => {
                        const row = rows[mi] || rows[0];
                        return (
                          <React.Fragment key={m.id}>
                            <ModAvatar mod={m} />
                            <b>{m.name}</b>
                            {row?.total_points ? (
                              <small style={{ color: '#ffd76a', fontWeight: 800 }}>
                                {row.total_points} نقطة{row.raw_votes ? ` · ${row.raw_votes} صوت` : ''}
                              </small>
                            ) : null}
                          </React.Fragment>
                        );
                      })
                    ) : (
                      <b>—</b>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="fb">
              <button type="button" className="go" onClick={() => setIdx(0)}>
                أعد العرض
              </button>
              <button type="button" onClick={onClose}>
                إغلاق
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="step">
              {idx + 1} / {CATEGORIES.length}
            </p>
            <h2 className="ct">{CATEGORIES[idx][0]}</h2>
            <div className="tr">
              <FlatTrophy catIdx={idx} withLogo={idx === 0} />
            </div>
            <div className="stage">
              <p className="k">
                {rolling
                  ? 'والفائز هو…'
                  : currentWinnersData.top > 0
                    ? `👑 ${currentWinnersData.top} نقطة${
                        currentWinnersData.rawVotes > 0 ? ` · ${currentWinnersData.rawVotes} صوت` : ''
                      }`
                    : 'ما في أصوات لهالفئة'}
              </p>
              <div className={`roll ${rolling ? '' : 'done'}`}>
                {rolling
                  ? currentPool.length
                    ? renderWinnerCard(currentPool[rollTick % currentPool.length])
                    : null
                  : currentWinnersData.winMods.map((m, i) => renderWinnerCard(m, i * 0.2))}
              </div>
            </div>
            <div className="fb">
              {idx > 0 ? (
                <button type="button" onClick={() => setIdx((i) => i - 1)}>
                  السابق
                </button>
              ) : null}
              <button type="button" className="go" onClick={() => setIdx((i) => i + 1)}>
                {idx < CATEGORIES.length - 1 ? 'الجائزة التالية ←' : '🏆 كل الفائزين'}
              </button>
              <button type="button" onClick={() => setAuto((a) => !a)}>
                {auto ? '⏸ إيقاف' : '▶ تلقائي'}
              </button>
              <button type="button" onClick={onClose}>
                إغلاق
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
