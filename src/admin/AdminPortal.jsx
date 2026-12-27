import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { AdminDashboard } from './AdminDashboard';
import { AdminLogin } from './AdminLogin';
import '../styles/admin.css';

export function AdminPortal() {
  const [checking, setChecking] = useState(true);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    document.title = 'إدارة حفل لفل ون';
    let mounted = true;

    const verifySession = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data?.session) {
          if (mounted) {
            setProfile(null);
            setChecking(false);
          }
          return;
        }
        const { data: rows, error } = await supabase.rpc('get_my_admin_profile');
        const prof = Array.isArray(rows) ? rows[0] : rows;
        if (error || !prof || !prof.is_active) {
          await supabase.auth.signOut();
          if (mounted) setProfile(null);
        } else if (mounted) {
          setProfile(prof);
        }
      } finally {
        if (mounted) setChecking(false);
      }
    };

    verifySession();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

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

  if (!profile) {
    return <AdminLogin onSuccess={(prof) => setProfile(prof)} />;
  }

  return <AdminDashboard profile={profile} onLogout={() => setProfile(null)} />;
}
