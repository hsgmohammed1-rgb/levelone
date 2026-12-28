import React, { useCallback, useEffect, useState } from 'react';
import { supabase, withTimeout } from '../lib/supabase';
import { AdminDashboard } from './AdminDashboard';
import { AdminLogin } from './AdminLogin';
import '../styles/admin.css';

export function AdminPortal() {
  const [checking, setChecking] = useState(true);
  const [connError, setConnError] = useState('');
  const [profile, setProfile] = useState(null);

  const verifySession = useCallback(async () => {
    setChecking(true);
    setConnError('');
    try {
      const { data } = await withTimeout(supabase.auth.getSession(), 8000);
      if (!data?.session) {
        setProfile(null);
        return;
      }
      const { data: rows, error } = await withTimeout(supabase.rpc('get_my_admin_profile'), 8000);
      const prof = Array.isArray(rows) ? rows[0] : rows;
      if (error || !prof || !prof.is_active) {
        await supabase.auth.signOut().catch(() => {});
        setProfile(null);
      } else {
        setProfile(prof);
      }
    } catch {
      setConnError('تعذر الاتصال بخادم قاعدة البيانات (Supabase) حالياً — تأكد أن المشروع يعمل في لوحة Supabase ثم أعد المحاولة.');
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    document.title = 'إدارة حفل لفل ون';
    verifySession();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
      }
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [verifySession]);

  if (checking) {
    return (
      <div className="adm-root">
        <div className="adm-login-wrap">
          <div className="adm-c" style={{ padding: '24px 36px' }}>
            جاري التحقق من الجلسة...
          </div>
        </div>
      </div>
    );
  }

  if (connError) {
    return (
      <div className="adm-root">
        <div className="adm-login-wrap">
          <div className="adm-c adm-login-card" style={{ textAlign: 'center', maxWidth: 460 }}>
            <h2 style={{ marginBottom: 10 }}>⚠️ الخادم غير متاح حالياً</h2>
            <p style={{ fontSize: 14, lineHeight: 1.8, color: '#f3c88b', marginBottom: 16 }}>
              {connError}
            </p>
            <button type="button" onClick={verifySession}>
              🔄 إعادة المحاولة الآن
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!profile) {
    return <AdminLogin onSuccess={(prof) => setProfile(prof)} />;
  }

  return <AdminDashboard profile={profile} onLogout={() => setProfile(null)} />;
}
