import React, { useMemo, useState } from 'react';

function toLocalDateTimeValue(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function LocalShowTester({
  localEndAtMs,
  realEndAtMs,
  nowMs,
  localShowData,
  loadingShowData,
  showDataError,
  onRefreshShowData,
  onSetLocalEndAt,
  onOpenCountdown,
  onOpenShowNow,
}) {
  const [open, setOpen] = useState(true);
  const [dtInput, setDtInput] = useState(() => toLocalDateTimeValue(Date.now() + 15000));

  const effectiveEnd = localEndAtMs ?? realEndAtMs;
  const leftSec = Math.max(0, Math.floor((effectiveEnd - nowMs) / 1000));

  const applyOffset = (seconds) => {
    const target = Date.now() + seconds * 1000;
    setDtInput(toLocalDateTimeValue(target));
    onSetLocalEndAt(target);
  };

  const applyCustomInput = () => {
    const parsed = Date.parse(dtInput);
    if (!Number.isNaN(parsed)) {
      onSetLocalEndAt(parsed);
    }
  };

  const badgeText = useMemo(() => {
    if (localEndAtMs == null) return 'الوقت الحقيقي';
    return leftSec > 0 ? `باقي ${leftSec} ث` : 'انتهى الوقت 🎉';
  }, [localEndAtMs, leftSec]);

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          position: 'fixed',
          bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
          left: 12,
          zIndex: 10500,
          padding: '8px 14px',
          borderRadius: 999,
          border: '1.5px solid #ffd23f',
          background: 'rgba(20, 10, 4, 0.92)',
          color: '#ffd23f',
          font: '800 13px Cairo, sans-serif',
          cursor: 'pointer',
          boxShadow: '0 8px 24px rgba(0,0,0,0.6)',
        }}
      >
        🧪 اختبار الحفل ({badgeText})
      </button>
    );
  }

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
        left: 12,
        zIndex: 10500,
        width: 'min(350px, calc(100vw - 24px))',
        maxHeight: '82dvh',
        overflowY: 'auto',
        padding: 14,
        borderRadius: 18,
        border: '1.5px solid #ffb02e',
        background: 'rgba(18, 9, 4, 0.95)',
        backdropFilter: 'blur(12px)',
        color: '#fff4e0',
        fontFamily: 'Cairo, sans-serif',
        fontSize: 13,
        boxShadow: '0 16px 44px rgba(0,0,0,0.75)',
        direction: 'rtl',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <strong style={{ color: '#ffd23f', fontSize: 14 }}>🧪 اختبار محلي فقط (Local)</strong>
        <button
          type="button"
          onClick={() => setOpen(false)}
          style={{
            background: 'none',
            border: 'none',
            color: '#ffe9a8',
            cursor: 'pointer',
            fontSize: 16,
            padding: '2px 6px',
          }}
          title="تصغير"
        >
          ✕
        </button>
      </div>

      <div style={{ fontSize: 12, color: '#f3c88b', marginBottom: 6 }}>
        الحالة: <b style={{ color: '#53fc18' }}>{badgeText}</b> (لا يؤثر على الموقع المنشور)
      </div>

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          padding: '6px 10px',
          marginBottom: 8,
          borderRadius: 10,
          background: '#0d0603',
          border: '1px solid #ffb02e44',
          fontSize: 11.5,
        }}
      >
        <span>
          {loadingShowData
            ? '⏳ جاري جلب البيانات الحقيقية...'
            : showDataError
              ? `⚠️ تعذر الجلب: ${showDataError}`
              : localShowData
                ? `✅ حقيقي: ${localShowData.totalAccounts.toLocaleString('en-US')} مصوّت · ${localShowData.totalPicks.toLocaleString('en-US')} صوت`
                : '⏳ بانتظار البيانات...'}
        </span>
        <button
          type="button"
          onClick={onRefreshShowData}
          disabled={loadingShowData}
          style={{
            padding: '3px 8px',
            borderRadius: 8,
            border: '1px solid #ffb02e66',
            background: '#2b1506',
            color: '#ffd23f',
            font: '700 11px Cairo, sans-serif',
            cursor: 'pointer',
          }}
        >
          🔄 تحديث
        </button>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {[
          ['+5 ثواني', 5],
          ['+15 ثانية', 15],
          ['+60 ثانية', 60],
          ['إنهاء الآن', -1],
        ].map(([lbl, sec]) => (
          <button
            key={lbl}
            type="button"
            onClick={() => applyOffset(sec)}
            style={{
              flex: '1 1 auto',
              padding: '5px 8px',
              borderRadius: 10,
              border: '1px solid #ffb02e66',
              background: '#2b1506',
              color: '#ffe9a8',
              font: '700 12px Cairo, sans-serif',
              cursor: 'pointer',
            }}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div style={{ display: 'flex', gap: 6, marginBottom: 10 }}>
        <input
          type="datetime-local"
          step="1"
          value={dtInput}
          onChange={(e) => setDtInput(e.target.value)}
          style={{
            flex: 1,
            minWidth: 0,
            padding: '5px 8px',
            borderRadius: 10,
            border: '1px solid #ffb02e55',
            background: '#0d0603',
            color: '#fff',
            fontSize: 12,
            direction: 'ltr',
          }}
        />
        <button
          type="button"
          onClick={applyCustomInput}
          style={{
            padding: '5px 10px',
            borderRadius: 10,
            border: 'none',
            background: '#ffb02e',
            color: '#220d00',
            font: '800 12px Cairo, sans-serif',
            cursor: 'pointer',
          }}
        >
          تطبيق
        </button>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => {
            onOpenCountdown();
            setOpen(false);
          }}
          style={{
            flex: 1,
            padding: '7px 10px',
            borderRadius: 12,
            border: '1px solid #ffd23f',
            background: '#1e1005',
            color: '#ffd23f',
            font: '800 12px Cairo, sans-serif',
            cursor: 'pointer',
          }}
        >
          ⏱️ افتح العد التنازلي
        </button>
        <button
          type="button"
          onClick={() => {
            onOpenShowNow();
            setOpen(false);
          }}
          disabled={loadingShowData && !localShowData}
          style={{
            flex: 1,
            padding: '7px 10px',
            borderRadius: 12,
            border: 'none',
            background: 'linear-gradient(135deg, #ffd23f, #ff6a13)',
            color: '#1e0a00',
            font: '800 12px Cairo, sans-serif',
            cursor: 'pointer',
            opacity: loadingShowData && !localShowData ? 0.6 : 1,
          }}
        >
          🎬 تشغيل الحفل الآن
        </button>
      </div>

      {localEndAtMs != null ? (
        <button
          type="button"
          onClick={() => onSetLocalEndAt(null)}
          style={{
            marginTop: 6,
            width: '100%',
            padding: '5px',
            borderRadius: 10,
            border: '1px solid #ffffff33',
            background: 'transparent',
            color: '#ccc',
            font: '700 11px Cairo, sans-serif',
            cursor: 'pointer',
          }}
        >
          ↺ إعادة للوقت الحقيقي
        </button>
      ) : null}
    </div>
  );
}
