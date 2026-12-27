import React, { useState } from 'react';
import { supabase } from '../lib/supabase';

export function AdminLogin({ onSuccess }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError('أدخل البريد الإلكتروني وكلمة المرور');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const { data, error: signErr } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signErr || !data?.session) {
        throw new Error('بيانات الدخول غير صحيحة');
      }

      const { data: profileRows, error: profErr } = await supabase.rpc('get_my_admin_profile');
      const profile = Array.isArray(profileRows) ? profileRows[0] : profileRows;

      if (profErr || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        throw new Error('هذا الحساب غير مخوّل للدخول إلى لوحة الإدارة');
      }

      onSuccess(profile);
    } catch (err) {
      setError(err?.message || 'تعذر تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm-root">
      <div className="adm-login-wrap">
        <form className="adm-c adm-login-card" onSubmit={submit}>
          <div style={{ textAlign: 'center', marginBottom: 16 }}>
            <img src="/logo.webp" alt="Level One" style={{ width: 84, marginBottom: 8 }} />
            <h1 style={{ fontSize: 28, color: '#ffc857' }}>بوابة الإدارة السرية</h1>
            <p style={{ fontSize: 13, color: '#b8afd0' }}>الدخول مقتصر على الطاقم الإداري المصرّح له فقط</p>
          </div>

          <label>
            البريد الإلكتروني
            <input
              type="email"
              dir="ltr"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@levelone.gg"
            />
          </label>

          <label>
            كلمة المرور
            <input
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          {error ? (
            <p style={{ color: '#ff8d9d', fontWeight: 800, fontSize: 13, marginTop: 10 }}>{error}</p>
          ) : null}

          <button type="submit" className="gold" disabled={busy} style={{ width: '100%', marginTop: 16 }}>
            {busy ? 'جاري التحقق الأمني...' : '🔐 دخول الإدارة'}
          </button>
        </form>
      </div>
    </div>
  );
}
