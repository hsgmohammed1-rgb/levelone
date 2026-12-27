import React, { Suspense, lazy, useEffect, useState } from 'react';
import { ADMIN_PATH } from './lib/constants';
import { isSupabaseConfigured } from './lib/supabase';
import { PublicPortal } from './components/public/PublicPortal';

const AdminPortal = lazy(() =>
  import('./admin/AdminPortal').then((m) => ({ default: m.AdminPortal }))
);

function isAdminLocation() {
  const path = window.location.pathname.replace(/\/+$/, '');
  const hash = window.location.hash;
  return (
    path === ADMIN_PATH ||
    hash === `#${ADMIN_PATH}` ||
    hash.startsWith(`#${ADMIN_PATH}/`)
  );
}

export function App() {
  const [adminMode, setAdminMode] = useState(() => isAdminLocation());

  useEffect(() => {
    const sync = () => setAdminMode(isAdminLocation());
    window.addEventListener('popstate', sync);
    window.addEventListener('hashchange', sync);
    return () => {
      window.removeEventListener('popstate', sync);
      window.removeEventListener('hashchange', sync);
    };
  }, []);

  if (!isSupabaseConfigured) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, background: '#0c0503', color: '#ffe9a8', fontFamily: 'Cairo, sans-serif', textAlign: 'center' }}>
        <div style={{ maxWidth: 460, padding: 24, borderRadius: 20, border: '1px solid #ffb02e55', background: '#1c0c05' }}>
          <h2 style={{ marginBottom: 10 }}>يلزم ضبط متغيرات البيئة (Supabase)</h2>
          <p style={{ fontSize: 14, lineHeight: 1.8, color: '#f3c88b' }}>
            أضف <code>VITE_SUPABASE_URL</code> و<code>VITE_SUPABASE_PUBLISHABLE_KEY</code> في إعدادات Vercel ثم أعد النشر.
          </p>
        </div>
      </div>
    );
  }

  if (adminMode) {
    return (
      <Suspense
        fallback={
          <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b0812', color: '#ffc857', fontFamily: 'Cairo, sans-serif' }}>
            جاري تحميل بوابة الإدارة...
          </div>
        }
      >
        <AdminPortal />
      </Suspense>
    );
  }

  return <PublicPortal />;
}

export default App;
