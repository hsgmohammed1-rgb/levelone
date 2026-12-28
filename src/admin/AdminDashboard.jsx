import React, { useMemo, useState } from 'react';
import { ADMIN_SECTIONS } from '../lib/constants';
import { supabase } from '../lib/supabase';
import { AccountsTab } from './tabs/AccountsTab';
import { ControlsTab } from './tabs/ControlsTab';
import { LogsTab } from './tabs/LogsTab';
import { MessagesTab } from './tabs/MessagesTab';
import { ModsTab } from './tabs/ModsTab';
import { OrderTab } from './tabs/OrderTab';
import { OverviewTab } from './tabs/OverviewTab';
import { RequestsTab } from './tabs/RequestsTab';
import { ResultsTab, WinnersTab } from './tabs/ResultsAndWinnersTabs';
import { SupportTab } from './tabs/SupportTab';
import { UsersTab } from './tabs/UsersTab';
import { StreamersTab, VotersTab } from './tabs/VotersAndStreamersTabs';

export function AdminDashboard({ profile, onLogout }) {
  const allowedKeys = useMemo(() => {
    if (profile.is_super_admin) return ADMIN_SECTIONS.map((s) => s.key);
    const set = new Set(profile.allowed_sections || []);
    return ADMIN_SECTIONS.map((s) => s.key).filter((k) => set.has(k));
  }, [profile]);

  const visibleSections = useMemo(
    () => ADMIN_SECTIONS.filter((s) => allowedKeys.includes(s.key)),
    [allowedKeys]
  );

  const [tab, setTab] = useState(() => allowedKeys[0] || '');
  const [toast, setToast] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);

  const activeTab = allowedKeys.includes(tab) ? tab : allowedKeys[0] || '';
  const activeMeta = ADMIN_SECTIONS.find((s) => s.key === activeTab);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 3200);
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    onLogout();
  };

  if (!allowedKeys.length) {
    return (
      <div className="adm-root">
        <div className="adm-login-wrap">
          <div className="adm-c adm-login-card">
            <h2>لا توجد أقسام مفعّلة لهذا الحساب</h2>
            <p style={{ margin: '10px 0', color: '#b8afd0' }}>تواصل مع المدير العام لتفعيل صلاحياتك.</p>
            <button type="button" className="red" onClick={handleLogout}>
              تسجيل الخروج
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="adm-root">
      <div className="adm-app">
        <nav className="adm-nav" aria-label="أقسام الإدارة">
          {visibleSections.map((s) => (
            <button
              key={s.key}
              type="button"
              className={activeTab === s.key ? 'on' : ''}
              onClick={() => setTab(s.key)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={s.icon} />
              </svg>
              <span>{s.label}</span>
            </button>
          ))}
        </nav>

        <main className="adm-main">
          <header className="adm-header">
            <h1>{activeMeta?.label || 'الإدارة'}</h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="adm-live">
                {profile.display_name} · {profile.is_super_admin ? '👑 مدير عام' : profile.role_label}
              </span>
              <button type="button" className="red" onClick={handleLogout} style={{ padding: '5px 12px', fontSize: 12 }}>
                خروج
              </button>
            </div>
          </header>

          {activeTab === 'home' && allowedKeys.includes('home') ? <OverviewTab /> : null}
          {activeTab === 'res' && allowedKeys.includes('res') ? <ResultsTab /> : null}
          {activeTab === 'mods' && allowedKeys.includes('mods') ? (
            <ModsTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'ord' && allowedKeys.includes('ord') ? (
            <OrderTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'req' && allowedKeys.includes('req') ? (
            <RequestsTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'sup' && allowedKeys.includes('sup') ? (
            <SupportTab
              profile={profile}
              canMessage={allowedKeys.includes('msg')}
              onReplyToToken={(token, name) => {
                setReplyTarget({ token, name });
                setTab('msg');
              }}
              onToast={showToast}
            />
          ) : null}
          {activeTab === 'vot' && allowedKeys.includes('vot') ? (
            <VotersTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'str' && allowedKeys.includes('str') ? (
            <StreamersTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'win' && allowedKeys.includes('win') ? (
            <WinnersTab onToast={showToast} />
          ) : null}
          {activeTab === 'msg' && allowedKeys.includes('msg') ? (
            <MessagesTab profile={profile} initialRecipient={replyTarget} onToast={showToast} />
          ) : null}
          {activeTab === 'usr' && allowedKeys.includes('usr') ? (
            <UsersTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'acc' && allowedKeys.includes('acc') ? (
            <AccountsTab profile={profile} onToast={showToast} />
          ) : null}
          {activeTab === 'log' && allowedKeys.includes('log') ? <LogsTab /> : null}
          {activeTab === 'ctl' && allowedKeys.includes('ctl') ? (
            <ControlsTab profile={profile} onToast={showToast} />
          ) : null}
        </main>
      </div>

      {toast ? (
        <div className="adm-toast" role="status">
          {toast}
        </div>
      ) : null}
    </div>
  );
}
