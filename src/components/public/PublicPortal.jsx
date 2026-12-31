import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, DEFAULT_END_AT, getModSlug, sortModsForCategory } from '../../lib/constants';
import { findThroneLeaderBySlug } from '../../lib/thronesData';
import { getActiveModRequestId } from '../../lib/kickMonitor';
import {
  clearStoredVoterAuth,
  getStoredVoterAuth,
  getVoterToken,
  isSupabaseConfigured,
  restoreStoredVoterAuth,
  saveStoredVoterAuth,
  supabase,
  withTimeout,
} from '../../lib/supabase';
import { AppIcon } from '../AppIcon';
import { CurtainWipe } from '../CurtainWipe';
import { FireworksCanvas, triggerBurst } from '../FireworksCanvas';
import { CategoryStageTrophy, CategoryWatermark, FlatTrophy, TrophyDefs } from '../Trophy3D';
import { ActionButtons } from './ActionButtons';
import { ModAvatar } from './Avatar';
import { CountdownModal, FinaleModal } from './CountdownFinaleModal';
import { GateView } from './GateView';
import { LocalShowTester } from './LocalShowTester';
import { ModCard } from './ModCard';
import { ModProfileModal } from './ModProfileModal';
import { ModRequestModal } from './ModRequestModal';
import { SupportModal } from './SupportModal';
import { TwoThrones } from './TwoThrones';
import { PopupModal, ThanksShareModal } from './VoteModals';
import '../../styles/public.css';

function mapAuthErrorMessage(err) {
  const raw = String(err?.message || '');
  if (raw.includes('ip_banned')) {
    const reason = raw.split('ip_banned:')[1] || '';
    return reason ? `تم حظر شبكة الإنترنت الخاصة بك: ${reason}` : 'تم حظر هذا الاتصال من الإدارة.';
  }
  if (raw.includes('account_blocked')) {
    const reason = raw.split('account_blocked:')[1] || '';
    return reason ? `هذا الحساب محظور: ${reason}` : 'تم عمل بلوك لهذا الحساب من الإدارة.';
  }
  if (raw.includes('account_suspended')) {
    const reason = raw.split('account_suspended:')[1] || '';
    return reason ? `هذا الحساب موقوف مؤقتاً: ${reason}` : 'تم إيقاف هذا الحساب مؤقتاً من الإدارة.';
  }
  if (raw.includes('username_taken')) {
    return 'اسم الحساب هذا مسجّل من قبل! اختر تبويب «عندي حساب (تسجيل دخول)» وأدخل كلمة المرور.';
  }
  if (raw.includes('legacy_needs_password')) {
    return 'هذا الحساب مسجّل قبل التحديث بدون كلمة مرور — افتحه من جهازك الأصلي واختر «🔒 ثبّت كلمة مرور» أولاً.';
  }
  if (raw.includes('invalid_credentials')) {
    return 'اسم الحساب أو كلمة المرور غير صحيحة.';
  }
  if (raw.includes('weak_password')) {
    return 'كلمة المرور لازم تكون 6 أحرف على الأقل.';
  }
  if (raw.includes('invalid_name')) {
    return 'اكتب اسم حساب صحيح (حرفين على الأقل).';
  }
  return raw || 'تعذر تسجيل الدخول، حاول مرة ثانية';
}

export function PublicPortal() {
  const initialStored = getStoredVoterAuth();
  const [voterToken, setVoterToken] = useState(() => initialStored.voterToken);
  const [sessionSecret, setSessionSecret] = useState(() => initialStored.sessionSecret);
  const [voterName, setVoterName] = useState(() => initialStored.voterName.trim());
  const [entered, setEntered] = useState(
    () => initialStored.voterName.trim().length >= 2 && initialStored.voterToken.length >= 24
  );
  const [resolvingGate, setResolvingGate] = useState(
    () =>
      isSupabaseConfigured &&
      !(initialStored.voterName.trim().length >= 2 && initialStored.voterToken.length >= 24)
  );
  const [wipeTick, setWipeTick] = useState(0);

  // Full-screen lock when account/IP is blocked or suspended
  const [accessBlock, setAccessBlock] = useState(null); // { type: 'ip_banned'|'account_blocked'|'account_suspended', reason }
  const [gateNotice, setGateNotice] = useState('');

  const hasValidIdentity = Boolean(
    !accessBlock && entered && voterName.trim().length >= 2 && voterToken.length >= 24
  );

  const [mods, setMods] = useState([]);
  const [modsLoaded, setModsLoaded] = useState(() => !isSupabaseConfigured);
  const [loadingMods, setLoadingMods] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(() => !isSupabaseConfigured);
  const [settings, setSettings] = useState({
    voting_open: true,
    end_at: DEFAULT_END_AT,
    results_published: false,
  });

  // Own picks ONLY (loaded via get_my_picks(voterToken, sessionSecret) — synced across all devices!)
  const [picks, setPicks] = useState({});
  const [catIdx, setCatIdx] = useState(0);
  const [statusMsg, setStatusMsg] = useState('');

  // Hash route #mod/slug
  const [profileSlug, setProfileSlug] = useState('');

  // Modals
  const [popup, setPopup] = useState(null);
  const [thanksData, setThanksData] = useState(null);
  const [showRequest, setShowRequest] = useState(() => Boolean(getActiveModRequestId()));
  const [showSupport, setShowSupport] = useState(false);
  const [showReveal, setShowReveal] = useState(false);
  const [publicWinners, setPublicWinners] = useState([]);
  const [publicShowData, setPublicShowData] = useState(null);
  const [publicShowReady, setPublicShowReady] = useState(() => !isSupabaseConfigured);
  const [unreadNotifs, setUnreadNotifs] = useState([]);
  const [rejectedNotice, setRejectedNotice] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [localEndAtMs, setLocalEndAtMs] = useState(null);
  const [localShowData, setLocalShowData] = useState(null);
  const [loadingShowData, setLoadingShowData] = useState(false);
  const [showDataError, setShowDataError] = useState('');
  const [forceLocalShow, setForceLocalShow] = useState(false);
  const [archiveBrowse, setArchiveBrowse] = useState(false);
  const userDismissedShowRef = useRef(false);
  const isLocalDev =
    import.meta.env.DEV &&
    typeof window !== 'undefined' &&
    (/^(localhost|127\.0\.0\.1|\[::1\]|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/i.test(
      window.location.hostname
    ) ||
      window.location.hostname.endsWith('.local'));
  const prevIsOverRef = useRef(null);
  const knownMsgIdsRef = useRef(new Set());
  const skipNextAutoLoadRef = useRef(false);
  const loadInFlightRef = useRef(false);
  const lastLoadAtRef = useRef(0);
  const shownRejectSigRef = useRef('');
  const [dbOffline, setDbOffline] = useState(false);

  const presentRejectedNoticeOnce = useCallback((rejData) => {
    if (!rejData?.id) return;
    const sig = `${rejData.id}:${rejData.reject_reason || ''}`;
    if (shownRejectSigRef.current === sig) return;
    try {
      const seenRaw = JSON.parse(localStorage.getItem('l1_seen_rejects_v1') || '{}');
      if (seenRaw[rejData.id] === sig) return;
      seenRaw[rejData.id] = sig;
      localStorage.setItem('l1_seen_rejects_v1', JSON.stringify(seenRaw));
    } catch {
      // ignore storage quota errors
    }
    shownRejectSigRef.current = sig;
    setRejectedNotice(rejData);
  }, []);

  const realEndAtMs = Date.parse(settings.end_at || DEFAULT_END_AT) || Date.parse(DEFAULT_END_AT);
  const endAtMs = isLocalDev && localEndAtMs != null ? localEndAtMs : realEndAtMs;
  const isVotingClosed = !settings.voting_open || nowMs >= endAtMs;
  const isOver =
    isLocalDev && localEndAtMs != null
      ? nowMs >= localEndAtMs
      : Boolean(settings.results_published) || nowMs >= endAtMs;

  const forceLogoutToGate = useCallback((notice = '') => {
    clearStoredVoterAuth();
    setVoterToken('');
    setSessionSecret('');
    setVoterName('');
    setPicks({});
    setEntered(false);
    if (notice) setGateNotice(notice);
  }, []);

  // Restore persistent locked account from IndexedDB even if user cleared localStorage
  useEffect(() => {
    if (entered && voterToken.length >= 24) {
      setResolvingGate(false);
      return;
    }
    restoreStoredVoterAuth().then((restored) => {
      if (restored?.voterToken?.length >= 24 && restored?.voterName?.trim().length >= 2) {
        setVoterToken(restored.voterToken);
        setSessionSecret(restored.sessionSecret || '');
        setVoterName(restored.voterName.trim());
        setEntered(true);
        setResolvingGate(false);
      }
    });
  }, [entered, voterToken]);

  const verifyGateAndSession = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setResolvingGate(false);
      return { ok: true };
    }
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

    if (!entered || voterToken.length < 24) {
      try {
        const { data: gateData, error: gateErr } = await withTimeout(
          supabase.rpc('check_access_gate'),
          6000
        );
        if (gateErr) {
          setDbOffline(true);
          return { ok: false, offline: true };
        }
        setDbOffline(false);
        if (gateData && gateData.allowed === false) {
          setAccessBlock({ type: gateData.error || 'ip_banned', reason: gateData.reason || '' });
          return { ok: false };
        }
        if (gateData?.allowed) {
          setAccessBlock(null);
          // Auto-restore existing account on this network/IP across any browser without asking for name again!
          if (gateData.has_existing_account && gateData.voter_token && gateData.voter_name) {
            const syncedToken = gateData.voter_token;
            const syncedSecret = gateData.session_secret || '';
            const syncedName = gateData.voter_name;
            setVoterToken(syncedToken);
            setSessionSecret(syncedSecret);
            setVoterName(syncedName);
            saveStoredVoterAuth({
              voterToken: syncedToken,
              sessionSecret: syncedSecret,
              voterName: syncedName,
              username: gateData.username || syncedName.toLowerCase(),
            });
            setEntered(true);
            return { ok: true, token: syncedToken, secret: syncedSecret };
          }
        }
        return { ok: false };
      } catch {
        setDbOffline(true);
        setGateNotice((prev) => prev || 'تعذر الاتصال بخادم قاعدة البيانات حالياً — جاري إعادة المحاولة تلقائياً.');
        return { ok: false, offline: true };
      } finally {
        setResolvingGate(false);
      }
    }

    try {
      const { data: ver, error: verErr } = await withTimeout(
        supabase.rpc('verify_voter_session', {
          p_voter_token: voterToken,
          p_session_secret: sessionSecret || '',
          p_user_agent: ua,
        }),
        6000
      );

      if (verErr) {
        // Fallback only if new SQL hasn't been deployed yet (PGRST202)
        if (verErr.code === 'PGRST202') return { ok: true, token: voterToken, secret: sessionSecret };
        setDbOffline(true);
        return { ok: false, offline: true };
      }

      setDbOffline(false);

      if (!ver || ver.ok === false) {
        const errCode = ver?.error || 'session_invalid';
        if (errCode === 'ip_banned' || errCode === 'account_blocked' || errCode === 'account_suspended') {
          setAccessBlock({ type: errCode, reason: ver?.reason || '' });
        } else {
          setAccessBlock(null);
          forceLogoutToGate('انتهت جلستك أو تمت إزالة الحساب من الإدارة.');
        }
        return { ok: false };
      }

      setAccessBlock(null);
      const syncedSecret = ver.session_secret || sessionSecret;
      const syncedName = ver.voter_name || voterName;

      if (syncedSecret !== sessionSecret || syncedName !== voterName) {
        setSessionSecret(syncedSecret);
        setVoterName(syncedName);
        saveStoredVoterAuth({
          voterToken,
          sessionSecret: syncedSecret,
          voterName: syncedName,
          username: ver.username || syncedName.toLowerCase(),
        });
      }

      return { ok: true, token: voterToken, secret: syncedSecret };
    } catch {
      setDbOffline(true);
      return { ok: false, offline: true };
    }
  }, [entered, voterToken, sessionSecret, voterName, forceLogoutToGate]);

  const getSeenMsgSet = useCallback(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('l1_seen_msg_ids_v1') || '[]');
      return new Set(Array.isArray(raw) ? raw : []);
    } catch {
      return new Set();
    }
  }, []);

  const dismissNotification = useCallback(
    (msgId) => {
      const seen = getSeenMsgSet();
      seen.add(msgId);
      try {
        localStorage.setItem('l1_seen_msg_ids_v1', JSON.stringify(Array.from(seen).slice(-100)));
      } catch {
        // ignore storage quota
      }
      setUnreadNotifs((prev) => prev.filter((m) => m.id !== msgId));
    },
    [getSeenMsgSet]
  );

  const dismissAllNotifications = useCallback(() => {
    const seen = getSeenMsgSet();
    for (const m of unreadNotifs) seen.add(m.id);
    try {
      localStorage.setItem('l1_seen_msg_ids_v1', JSON.stringify(Array.from(seen).slice(-100)));
    } catch {
      // ignore storage quota
    }
    setUnreadNotifs([]);
  }, [getSeenMsgSet, unreadNotifs]);

  const playNotifChime = useCallback(() => {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [587.33, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.09);
        gain.gain.setValueAtTime(0.001, now + idx * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.11, now + idx * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.09 + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.09);
        osc.stop(now + idx * 0.09 + 0.3);
      });
    } catch {
      // ignore audio autoplay blocks
    }
  }, []);

  const syncMessagesList = useCallback(
    (myMsgs) => {
      if (!Array.isArray(myMsgs)) return;
      const sorted = [...myMsgs].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));

      const seen = getSeenMsgSet();
      const unseen = sorted.filter((m) => !seen.has(m.id));
      const newlyArrived = unseen.some((m) => !knownMsgIdsRef.current.has(m.id));
      for (const m of sorted) knownMsgIdsRef.current.add(m.id);

      setUnreadNotifs((prev) => {
        const next = unseen.slice(0, 3);
        return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
      });
      if (newlyArrived && unseen.length) {
        playNotifChime();
      }
    },
    [getSeenMsgSet, playNotifChime]
  );

  const fetchMessagesOnly = useCallback(
    async (secretOverride) => {
      if (!isSupabaseConfigured || !hasValidIdentity) return;
      const activeSecret = secretOverride !== undefined ? secretOverride : sessionSecret || '';
      let { data: myMsgs, error: msgErr } = await supabase.rpc('get_my_messages', {
        p_voter_token: voterToken,
        p_session_secret: activeSecret,
      });
      if (msgErr?.code === 'PGRST202') {
        const fb = await supabase.rpc('get_my_messages', { p_voter_token: voterToken });
        myMsgs = fb.data;
      }
      if (Array.isArray(myMsgs)) syncMessagesList(myMsgs);
    },
    [hasValidIdentity, voterToken, sessionSecret, syncMessagesList]
  );

  const loadPublicData = useCallback(async (force = false) => {
    if (!isSupabaseConfigured) {
      setLoadingMods(false);
      return;
    }
    if (loadInFlightRef.current) return;
    if (!force && Date.now() - lastLoadAtRef.current < 4000) return;

    loadInFlightRef.current = true;
    lastLoadAtRef.current = Date.now();

    try {
      const sessionCheck = await verifyGateAndSession();
      if (sessionCheck.offline) {
        return;
      }

      // Preload mods & settings when gate is allowed (even before entering), so CurtainWipe opens directly onto rendered cards!
      const fetchVisibleMods = async () => {
        const res = await supabase
          .from('mods')
          .select('id, name, slug, color, kick, x_handle, discord, avatar_source, img_url, banner_url, categories, is_hidden, sort_order, category_orders')
          .eq('is_hidden', false)
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });
        if (res.error) {
          return supabase
            .from('mods')
            .select('id, name, slug, color, kick, x_handle, discord, avatar_source, img_url, banner_url, categories, is_hidden, sort_order')
            .eq('is_hidden', false)
            .order('sort_order', { ascending: true })
            .order('id', { ascending: true });
        }
        return res;
      };

      const [{ data: modsData }, { data: settingsData }] = await withTimeout(
        Promise.all([
          fetchVisibleMods(),
          supabase.from('app_settings').select('voting_open, end_at, results_published, event_title').eq('id', 1).maybeSingle(),
        ]),
        7000
      );

      setDbOffline(false);

      if (modsData) {
        setMods((prev) => (JSON.stringify(prev) === JSON.stringify(modsData) ? prev : modsData));
      }
      setModsLoaded(true);
      if (settingsData) {
        setSettings((prev) => (JSON.stringify(prev) === JSON.stringify(settingsData) ? prev : settingsData));
      }
      setSettingsLoaded(true);

      if (!sessionCheck.ok) {
        return;
      }

      const activeToken = sessionCheck.token || voterToken;
      const activeSecret = sessionCheck.secret || sessionSecret || '';

      const fetchPicks = async () => {
        const res = await supabase.rpc('get_my_picks', {
          p_voter_token: activeToken,
          p_session_secret: activeSecret,
        });
        if (res.error?.code === 'PGRST202') {
          return supabase.rpc('get_my_picks', { p_voter_token: activeToken });
        }
        return res;
      };

      const fetchMsgs = async () => {
        const res = await supabase.rpc('get_my_messages', {
          p_voter_token: activeToken,
          p_session_secret: activeSecret,
        });
        if (res.error?.code === 'PGRST202') {
          return supabase.rpc('get_my_messages', { p_voter_token: activeToken });
        }
        return res;
      };

      const fetchRejectedNotice = async () => {
        const res = await supabase.rpc('get_my_rejected_mod_notification', {
          p_voter_token: activeToken,
          p_session_secret: activeSecret,
        });
        if (res.error?.code === 'PGRST202') return { data: null };
        return res;
      };

      const [{ data: myPicks }, { data: myMsgs }, { data: rejData }] = await withTimeout(
        Promise.all([fetchPicks(), fetchMsgs(), fetchRejectedNotice()]),
        7000
      );

      if (Array.isArray(myPicks)) {
        const mapped = {};
        for (const row of myPicks) {
          mapped[row.category_id] = row.mod_name;
        }
        setPicks((prev) => (JSON.stringify(prev) === JSON.stringify(mapped) ? prev : mapped));
      }

      if (Array.isArray(myMsgs)) {
        syncMessagesList(myMsgs);
      }

      if (rejData && rejData.id) {
        presentRejectedNoticeOnce(rejData);
      }
    } catch {
      setDbOffline(true);
      setSettingsLoaded(true);
    } finally {
      loadInFlightRef.current = false;
      setLoadingMods(false);
    }
  }, [voterToken, sessionSecret, verifyGateAndSession, syncMessagesList, presentRejectedNoticeOnce]);

  // Pre-gate & logged-in safe 20s sync (only visible tabs, non-overlapping) + Realtime alerts
  useEffect(() => {
    if (skipNextAutoLoadRef.current) {
      skipNextAutoLoadRef.current = false;
    } else {
      loadPublicData(true);
    }
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) {
        loadPublicData(false);
      }
    }, 20000);
    const onFocus = () => {
      if (typeof document === 'undefined' || !document.hidden) {
        loadPublicData(false);
      }
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);

    const settingsChannel = isSupabaseConfigured
      ? supabase
          .channel('public-app-settings')
          .on(
            'postgres_changes',
            { event: 'UPDATE', schema: 'public', table: 'app_settings', filter: 'id=eq.1' },
            (payload) => {
              if (payload?.new) {
                setSettings((prev) =>
                  JSON.stringify(prev) === JSON.stringify(payload.new) ? prev : payload.new
                );
                setSettingsLoaded(true);
              }
            }
          )
          .subscribe()
      : null;

    let alertChannel = null;
    if (isSupabaseConfigured && hasValidIdentity) {
      alertChannel = supabase
        .channel('l1-live-alerts')
        .on('broadcast', { event: 'new_admin_message' }, ({ payload }) => {
          if (!payload?.recipient || payload.recipient === 'all' || payload.recipient === voterToken) {
            fetchMessagesOnly();
          }
        })
        .subscribe();
    }

    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
      if (settingsChannel) supabase.removeChannel(settingsChannel);
      if (alertChannel) supabase.removeChannel(alertChannel);
    };
  }, [loadPublicData, fetchMessagesOnly, hasValidIdentity, voterToken]);

  const isShowingFinale = Boolean(showReveal && (isOver || forceLocalShow));

  // Live 1-second clock watcher so exact scheduled time triggers reveal immediately across all views
  useEffect(() => {
    if (isShowingFinale) return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isShowingFinale]);

  const handleCloseShow = useCallback(() => {
    userDismissedShowRef.current = true;
    setShowReveal(false);
    setForceLocalShow(false);
  }, []);

  const loadLocalShowData = useCallback(
    async (fresh = false) => {
      if (!isLocalDev) return null;
      setLoadingShowData(true);
      setShowDataError('');
      try {
        const res = await fetch(`/api/local-show-data${fresh ? '?fresh=1' : ''}`);
        const json = await res.json();
        if (!res.ok || !json?.ok || !json?.dataset) {
          throw new Error(json?.error || `HTTP ${res.status}`);
        }
        setLocalShowData(json.dataset);
        return json.dataset;
      } catch (e) {
        setShowDataError(String(e?.message || e));
        return null;
      } finally {
        setLoadingShowData(false);
      }
    },
    [isLocalDev]
  );

  useEffect(() => {
    if (isLocalDev) {
      loadLocalShowData(false);
    }
  }, [isLocalDev, loadLocalShowData]);

  const fetchRealShowResults = useCallback(async () => {
    const [showRes, winRes] = await Promise.all([
      supabase.rpc('get_public_show_data').then((r) => r, () => ({ data: null })),
      supabase.rpc('get_public_winners').then((r) => r, () => ({ data: null })),
    ]);
    const hasShow = Boolean(showRes?.data && Array.isArray(showRes.data.rankingsByCat));
    const hasWin = Array.isArray(winRes?.data) && winRes.data.length > 0;
    if (hasShow) {
      setPublicShowData(showRes.data);
    }
    if (Array.isArray(winRes?.data)) {
      setPublicWinners(winRes.data);
    }
    return { hasShow, hasWin };
  }, []);

  // Fetch winners & auto-open FinaleModal across ALL visitors (new or returning, without needing refresh)
  // the instant settings load with isOver=true, timer reaches 0, or admin publishes results
  useEffect(() => {
    if (!settingsLoaded) return;

    const wasOver = prevIsOverRef.current;
    prevIsOverRef.current = isOver;

    if (!isOver) {
      userDismissedShowRef.current = false;
      if (wasOver === true) {
        setPublicWinners([]);
        setPublicShowData(null);
        setPublicShowReady(!isSupabaseConfigured);
      }
      return;
    }

    if (isLocalDev && localEndAtMs != null) {
      loadLocalShowData(false);
      if (!userDismissedShowRef.current) {
        setForceLocalShow(true);
        setShowReveal(true);
      }
      return;
    }

    if (!isSupabaseConfigured) return;

    let cancelled = false;
    let retryTimer = null;

    if (!userDismissedShowRef.current) {
      setShowReveal(true);
    }

    const loadWithSkewRetry = async (attempt = 0) => {
      const res = await fetchRealShowResults();
      if (cancelled) return;
      if (res.hasShow || attempt >= 5) {
        setPublicShowReady(true);
      } else {
        retryTimer = setTimeout(() => loadWithSkewRetry(attempt + 1), 1500);
      }
    };

    loadWithSkewRetry(0);

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, [settingsLoaded, isOver, isLocalDev, localEndAtMs, loadLocalShowData, fetchRealShowResults]);

  // Update category accent CSS var
  useEffect(() => {
    document.documentElement.style.setProperty('--c', CATEGORIES[catIdx]?.[4] || '#ff6a13');
  }, [catIdx]);

  useEffect(() => {
    document.title = isOver
      ? 'ذكرى حفل جوائز مودات لفل ون 2026 🏆'
      : 'حفل جوائز مودات لفل ون 2026';
  }, [isOver]);

  // Listen to #mod/<slug> hash routing OR /m/<slug> path routing
  useEffect(() => {
    const syncHash = () => {
      const m =
        window.location.hash.match(/^#mod\/(.+)$/) ||
        window.location.pathname.match(/^\/m\/([^/]+)\/?$/);
      if (m) {
        try {
          setProfileSlug(decodeURIComponent(m[1]));
        } catch {
          setProfileSlug('');
        }
      } else {
        setProfileSlug('');
      }
    };
    syncHash();
    window.addEventListener('hashchange', syncHash);
    window.addEventListener('popstate', syncHash);
    return () => {
      window.removeEventListener('hashchange', syncHash);
      window.removeEventListener('popstate', syncHash);
    };
  }, []);

  const handleEnter = async (name) => {
    const clean = String(name || '').trim().slice(0, 24);
    if (clean.length < 2) {
      throw new Error('اكتب اسمك (حرفين على الأقل) للدخول');
    }

    const tok = voterToken && voterToken.length >= 24 ? voterToken : getVoterToken();
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

    // Start the 8-bar curtain wipe IMMEDIATELY on click (matches original HTML),
    // and execute the server registration + picks preload in parallel within that 600ms window.
    setWipeTick((t) => t + 1);
    const curtainWait = new Promise((resolve) => setTimeout(resolve, 600));

    let finalToken = tok;
    let finalSecret = sessionSecret || '';
    let finalName = clean;

    try {
      if (isSupabaseConfigured) {
        const rpcTask = async () => {
          let { data, error } = await supabase.rpc('register_voter_by_name', {
            p_voter_token: tok,
            p_voter_name: clean,
            p_user_agent: ua,
          });

          if (error?.code === 'PGRST202') {
            const fb = await supabase.rpc('register_voter', {
              p_voter_token: tok,
              p_voter_name: clean,
            });
            error = fb.error;
            data = fb.data;
          }

          if (error) throw error;
          return data;
        };

        const [data] = await Promise.all([rpcTask(), curtainWait]);

        if (data?.voter_token) finalToken = data.voter_token;
        if (data?.session_secret) finalSecret = data.session_secret;
        if (data?.voter_name) finalName = data.voter_name;

        // Pre-fetch picks, messages & once-only rejection notice right before curtain lifts
        await Promise.all([
          supabase
            .rpc('get_my_picks', { p_voter_token: finalToken, p_session_secret: finalSecret })
            .then(({ data: pData }) => {
              if (Array.isArray(pData)) {
                const mapped = {};
                for (const row of pData) mapped[row.category_id] = row.mod_name;
                setPicks(mapped);
              }
            })
            .catch(() => {}),
          supabase
            .rpc('get_my_messages', { p_voter_token: finalToken, p_session_secret: finalSecret })
            .then(({ data: mData }) => {
              if (Array.isArray(mData)) syncMessagesList(mData);
            })
            .catch(() => {}),
          supabase
            .rpc('get_my_rejected_mod_notification', {
              p_voter_token: finalToken,
              p_session_secret: finalSecret,
            })
            .then(({ data: rData }) => {
              if (rData && rData.id) presentRejectedNoticeOnce(rData);
            })
            .catch(() => {}),
        ]);
      } else {
        await curtainWait;
      }
    } catch (error) {
      setWipeTick(0);
      const msg = error?.message || '';
      if (msg.includes('ip_banned')) {
        setAccessBlock({ type: 'ip_banned', reason: msg.split('ip_banned:')[1] || '' });
        return;
      }
      if (msg.includes('account_blocked')) {
        setAccessBlock({ type: 'account_blocked', reason: msg.split('account_blocked:')[1] || '' });
        return;
      }
      if (msg.includes('account_suspended')) {
        setAccessBlock({ type: 'account_suspended', reason: msg.split('account_suspended:')[1] || '' });
        return;
      }
      throw new Error(mapAuthErrorMessage(error));
    }

    skipNextAutoLoadRef.current = true;
    setGateNotice('');
    setAccessBlock(null);
    setVoterToken(finalToken);
    setSessionSecret(finalSecret);
    setVoterName(finalName);

    saveStoredVoterAuth({
      voterToken: finalToken,
      sessionSecret: finalSecret,
      voterName: finalName,
      username: finalName.toLowerCase(),
    });

    setEntered(true);
    setLoadingMods(false);
    window.scrollTo(0, 0);
  };

  const goCategory = (next) => {
    const normalized = (next + CATEGORIES.length) % CATEGORIES.length;
    setCatIdx(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => {
      const el = document.querySelector('#cat .t3');
      if (el) {
        const r = el.getBoundingClientRect();
        triggerBurst(r.x + r.width / 2, r.y + r.height * 0.85, 40, [
          CATEGORIES[normalized][4],
          CATEGORIES[normalized][5],
          '#fff',
        ]);
      }
    }, 450);
  };

  const handleVote = (cIdx, mod, rect) => {
    if (!hasValidIdentity) {
      setPopup({
        icon: 'lock',
        title: 'سجّل دخولك أولاً',
        text: 'ممنوع التصويت إلا بعد تسجيل الدخول بحسابك.',
      });
      return;
    }
    const catName = CATEGORIES[cIdx]?.[0] || '';
    const existing = picks[cIdx];

    if (existing) {
      if (existing === mod.name) {
        setThanksData({ mod, catIdx: cIdx });
        return;
      }
      setPopup({
        icon: 'lock',
        title: `انت من قبل صوتت لـ ${existing}`,
        text: `ما تقدر تصوت مرة ثانية في «${catName}». لك صوت واحد لكل فئة.`,
      });
      return;
    }

    if (!settings.voting_open || Date.now() >= endAtMs) {
      setPopup({
        icon: 'lock',
        title: 'التصويت مسكّر',
        text: 'ما عاد فيه استقبال أصوات حالياً.',
      });
      return;
    }

    const activeVoterName = voterName.trim() || 'زائر';

    setPopup({
      icon: 'ok',
      title: 'متأكد من صوتك؟',
      text: `بتصوت لـ «${mod.name}» في «${catName}»، وما تقدر تغيره بعدين.`,
      confirmText: 'أكيد، صوّت له',
      onConfirm: async () => {
        setPopup(null);
        try {
          let { error } = await supabase.rpc('cast_vote', {
            p_voter_token: voterToken,
            p_voter_name: activeVoterName,
            p_category_id: cIdx,
            p_mod_id: mod.id,
            p_session_secret: sessionSecret || '',
          });

          // Backwards-compatible fallback if old 4-arg cast_vote is still live before SQL update
          if (error?.code === 'PGRST202') {
            const fb = await supabase.rpc('cast_vote', {
              p_voter_token: voterToken,
              p_voter_name: activeVoterName,
              p_category_id: cIdx,
              p_mod_id: mod.id,
            });
            error = fb.error;
            if (error?.message?.includes('voter_not_registered')) {
              await supabase.rpc('register_voter', {
                p_voter_token: voterToken,
                p_voter_name: activeVoterName,
              });
              const retry = await supabase.rpc('cast_vote', {
                p_voter_token: voterToken,
                p_voter_name: activeVoterName,
                p_category_id: cIdx,
                p_mod_id: mod.id,
              });
              error = retry.error;
            }
          }

          if (error) {
            if (error.message?.includes('ip_banned')) {
              setAccessBlock({ type: 'ip_banned', reason: '' });
              return;
            }
            if (error.message?.includes('account_blocked')) {
              setAccessBlock({ type: 'account_blocked', reason: '' });
              return;
            }
            if (error.message?.includes('account_suspended')) {
              setAccessBlock({ type: 'account_suspended', reason: '' });
              return;
            }
            if (error.message?.includes('session_invalid')) {
              forceLogoutToGate('انتهت جلستك، أعد إدخال اسمك للمتابعة.');
              return;
            }
            if (error.message?.includes('already_voted')) {
              await loadPublicData();
              setPopup({
                icon: 'lock',
                title: 'صوتك مسجل من قبل',
                text: `ما تقدر تصوت مرة ثانية في «${catName}».`,
              });
              return;
            }
            if (error.message?.includes('voting_closed')) {
              setPopup({
                icon: 'lock',
                title: 'التصويت مسكّر',
                text: 'انتهى وقت التصويت أو تم إغلاقه.',
              });
              return;
            }
            throw error;
          }

          setPicks((prev) => ({ ...prev, [cIdx]: mod.name }));
          if (rect) {
            triggerBurst(rect.x + rect.width / 2, rect.y, 60, [mod.color || '#ffd23f', '#fff']);
          }
          setThanksData({ mod, catIdx: cIdx });
        } catch (err) {
          setStatusMsg('تعذر تسجيل الصوت حالياً، حاول مرة ثانية.');
          setPopup({
            icon: 'lock',
            title: 'تعذر تسجيل الصوت',
            text: err?.message || 'حاول مرة ثانية أو تأكد من تشغيل تحديث قاعدة البيانات (SQL).',
          });
        }
      },
    });
  };

  const dismissRejectedNotice = useCallback(
    async (reapply = false) => {
      const cur = rejectedNotice;
      setRejectedNotice(null);
      if (cur?.id) {
        try {
          const seenRaw = JSON.parse(localStorage.getItem('l1_seen_rejects_v1') || '{}');
          seenRaw[cur.id] = `${cur.id}:${cur.reject_reason || ''}`;
          localStorage.setItem('l1_seen_rejects_v1', JSON.stringify(seenRaw));
        } catch {
          // ignore
        }
        await supabase
          .rpc('dismiss_my_rejected_mod_notification', {
            p_voter_token: voterToken,
            p_session_secret: sessionSecret || '',
            p_request_id: cur.id,
          })
          .catch(() => {});
      }
      if (reapply) setShowRequest(true);
    },
    [rejectedNotice, voterToken, sessionSecret]
  );

  const openReveal = useCallback(async () => {
    userDismissedShowRef.current = false;
    if (isLocalDev && (isOver || forceLocalShow)) {
      if (!localShowData) await loadLocalShowData(false);
    } else if (isOver) {
      const res = await fetchRealShowResults();
      if (res.hasShow) setPublicShowReady(true);
    }
    setShowReveal(true);
  }, [isOver, isLocalDev, forceLocalShow, localShowData, loadLocalShowData, fetchRealShowResults]);

  const openModProfile = (slug) => {
    const clean = encodeURIComponent(String(slug || '').trim());
    if (window.history?.pushState) {
      window.history.pushState(null, '', `/m/${clean}`);
      setProfileSlug(String(slug || '').trim());
    } else {
      window.location.hash = `mod/${clean}`;
    }
  };

  const closeModProfile = () => {
    const nextPath = window.location.pathname.startsWith('/m/') ? '/' : window.location.pathname;
    window.history.replaceState(null, '', nextPath + window.location.search);
    setProfileSlug('');
  };

  const rawCategoryMods = sortModsForCategory(
    mods.filter(
      (m) =>
        !m.is_hidden &&
        (m.categories || []).includes(catIdx) &&
        !findThroneLeaderBySlug(getModSlug(m)) &&
        !findThroneLeaderBySlug(m.name)
    ),
    catIdx
  );
  const catWinners = isOver
    ? publicWinners.filter((w) => Number(w.category_id) === catIdx)
    : [];
  const winnerMap = new Map();
  for (const w of catWinners) {
    winnerMap.set(Number(w.mod_id), w);
  }
  const categoryMods =
    isOver && catWinners.length
      ? [...rawCategoryMods].sort((a, b) => {
          const aw = winnerMap.has(Number(a.id)) || catWinners.some((w) => w.mod_name === a.name);
          const bw = winnerMap.has(Number(b.id)) || catWinners.some((w) => w.mod_name === b.name);
          if (aw !== bw) return aw ? -1 : 1;
          return 0;
        })
      : rawCategoryMods;
  const canBrowseApp = hasValidIdentity || (isOver && archiveBrowse);
  const elevatedCanvas = Boolean(thanksData || (showReveal && isOver));

  if (accessBlock) {
    const isIpBan = accessBlock.type === 'ip_banned';
    const isSuspended = accessBlock.type === 'account_suspended';
    return (
      <div className="pub-root">
        <div className="pub-blocked-screen">
          <div className="pub-blocked-card">
            <div className="pub-blocked-ico">{isIpBan ? '🌐⛔' : isSuspended ? '⏸️🔒' : '⛔'}</div>
            <h1>
              {isIpBan
                ? 'تم حظر هذا الاتصال'
                : isSuspended
                  ? 'حسابك موقوف مؤقتاً'
                  : 'تم عمل بلوك لحسابك'}
            </h1>
            <p>
              {isIpBan
                ? 'تم حظر عنوان الإنترنت / الشبكة الخاصة بك من الوصول إلى موقع التصويت والخدمات المرتبطة به.'
                : isSuspended
                  ? 'تم إيقاف هذا الحساب مؤقتاً من قِبل الإدارة ولا يمكنه التصويت أو تصفح المرشحين حالياً.'
                  : 'هذا الحساب محظور بالكامل من الإدارة ولا يمكنه الدخول أو التصويت.'}
            </p>
            {accessBlock.reason ? (
              <div className="pub-blocked-reason">السبب: {accessBlock.reason}</div>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pub-root">
      <TrophyDefs />
      {!isShowingFinale ? (
        <>
          <div className="pub-bg" />
          <div className="pub-floor" />
          <i className="pub-beam" style={{ '--x': '-5%' }} />
          <i className="pub-beam" style={{ '--x': '70%', animationDelay: '-3s' }} />
          <FireworksCanvas elevated={elevatedCanvas} />
          <CurtainWipe triggerId={wipeTick} />
        </>
      ) : null}

      {!canBrowseApp && !isShowingFinale ? (
        resolvingGate || !settingsLoaded ? (
          <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: '#ffd76a', fontFamily: 'Lalezar, Cairo, sans-serif', fontSize: 26 }}>
            جاري التحميل...
          </div>
        ) : (
          <GateView
            initialName={voterName}
            redirectHint={Boolean(profileSlug)}
            notice={gateNotice}
            isOver={isOver}
            onOpenShow={openReveal}
            onBrowseArchive={() => setArchiveBrowse(true)}
            onEnter={handleEnter}
          />
        )
      ) : null}

      {canBrowseApp ? (
        <>
          <div style={isShowingFinale ? { display: 'none' } : undefined}>
          {dbOffline ? (
            <div
              style={{
                position: 'fixed',
                top: 12,
                left: '50%',
                transform: 'translateX(-50%)',
                zIndex: 9999,
                background: 'rgba(42, 14, 14, 0.94)',
                border: '1px solid rgba(255, 107, 107, 0.55)',
                color: '#ffd6d6',
                padding: '8px 14px',
                borderRadius: 999,
                fontSize: 13,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                boxShadow: '0 8px 24px rgba(0,0,0,.45)',
              }}
            >
              <span>⚠️ تعذر الاتصال بقاعدة البيانات حالياً</span>
              <button
                type="button"
                onClick={() => loadPublicData(true)}
                style={{
                  background: '#ff9b42',
                  color: '#1b0d00',
                  border: 0,
                  borderRadius: 999,
                  padding: '3px 10px',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                إعادة المحاولة
              </button>
            </div>
          ) : null}
          <div id="app">
            <header className="pub-header">
              <img src="/logo.webp" alt="Level One" />
              <b id="hi">
                {isOver
                  ? hasValidIdentity && Object.keys(picks).length > 0
                    ? `✨ ذكرى حفل 2026 · حفظت ${Object.keys(picks).length} من ${CATEGORIES.length}`
                    : '✨ ذكرى حفل جوائز مودات لفل ون 2026 · أرشيف الأبطال'
                  : `هلا ${voterName}، صوّتت ${Object.keys(picks).length} من ${CATEGORIES.length}`}
              </b>
            </header>

            <section className="pub-section">
              <nav className="pub-nav" id="nav">
                {CATEGORIES.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    className={`mini ${i === catIdx ? 'on' : ''} ${picks[i] ? 'ok' : ''}`}
                    title={c[0]}
                    onClick={() => goCategory(i)}
                  >
                    <FlatTrophy catIdx={i} withLogo={i === 0} />
                  </button>
                ))}
              </nav>

              <div id="cat">
                <div className="cat" key={catIdx}>
                  <CategoryWatermark catIdx={catIdx} />
                  <h2>{CATEGORIES[catIdx][0]}</h2>
                  <p>{CATEGORIES[catIdx][1]}</p>
                  <div className="t3">
                    <CategoryStageTrophy catIdx={catIdx} />
                  </div>

                  {isOver && catWinners.length ? (
                    <div className="mem-win-wrap" aria-label="الفائز بهذه الفئة">
                      {catWinners.map((w) => {
                        const winMod = mods.find(
                          (m) => Number(m.id) === Number(w.mod_id) || m.name === w.mod_name
                        ) || {
                          id: w.mod_id,
                          name: w.mod_name,
                          color: CATEGORIES[catIdx]?.[4] || '#ffd23f',
                          img_url: '',
                        };
                        return (
                          <button
                            key={w.mod_id || w.mod_name}
                            type="button"
                            className="mem-win-card"
                            style={{ '--m': CATEGORIES[catIdx]?.[4] || '#ffd23f' }}
                            onClick={() => openModProfile(getModSlug(winMod))}
                          >
                            <ModAvatar mod={winMod} />
                            <div className="mem-win-info">
                              <small>🏆 بطل {CATEGORIES[catIdx][0]} · ذكرى 2026</small>
                              <b>{winMod.name}</b>
                              <span>
                                {Number(w.total_points || 0)} نقطة · {Number(w.raw_votes || 0)} صوت
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}

                  {catIdx === 5 ? (
                    <TwoThrones pickedModName={picks[5]} onOpenProfile={openModProfile} />
                  ) : null}

                  <div className="grid">
                    {loadingMods ? (
                      <p style={{ gridColumn: '1 / -1', padding: '24px 0' }}>جاري تحميل المرشحين...</p>
                    ) : categoryMods.length ? (
                      categoryMods.map((m) => {
                        const winEntry =
                          winnerMap.get(Number(m.id)) ||
                          catWinners.find((w) => w.mod_name === m.name);
                        return (
                          <ModCard
                            key={m.id}
                            mod={m}
                            catIdx={catIdx}
                            pickedModName={picks[catIdx]}
                            isOver={isOver}
                            isVotingClosed={isVotingClosed}
                            isWinner={Boolean(winEntry)}
                            winnerPoints={Number(winEntry?.total_points || 0)}
                            onVote={handleVote}
                            onOpenProfile={openModProfile}
                            onCopyDiscord={(dc) => {
                              navigator.clipboard?.writeText(dc).catch(() => {});
                              setStatusMsg('يوزر دسكورد: ' + dc);
                            }}
                          />
                        );
                      })
                    ) : (
                      <p style={{ gridColumn: '1 / -1' }}>ما في مرشحين بهالفئة لسا</p>
                    )}
                  </div>
                </div>
              </div>

              <ActionButtons
                onPrev={() => goCategory(catIdx - 1)}
                onNext={() => goCategory(catIdx + 1)}
                onReveal={openReveal}
                isOver={isOver}
              />

              <div id="msg" role="status">
                {statusMsg}
              </div>
            </section>

            {isOver || isVotingClosed ? (
              <div className="mem-archive-banner">
                <b>✨ ذكرى حفل جوائز مودات لفل ون 2026</b>
                <span>تم إغلاق التصويت وحفظ جميع النتائج والأبطال للذكرى</span>
                <button type="button" onClick={openReveal}>
                  🎉 إعادة عرض حفل الفائزين
                </button>
              </div>
            ) : (
              <button id="rqb" type="button" onClick={() => setShowRequest(true)}>
                <span className="in">
                  <span className="med">
                    <AppIcon name="add" />
                  </span>
                  <span className="tx">
                    <b>طلبات المودات</b>
                    <small>انضم للترشيح أو عدّل بياناتك وصورتك من Kick أو X</small>
                  </span>
                  <AppIcon name="go" />
                </span>
              </button>
            )}

            <button id="sp" type="button" onClick={() => setShowSupport(true)}>
              🎧 الدعم الفني
            </button>
          </div>
          </div>

          {profileSlug ? (
            <ModProfileModal
              slugKey={profileSlug}
              mods={mods}
              loadingMods={!modsLoaded || loadingMods}
              picks={picks}
              isVotingClosed={isVotingClosed}
              isOver={isOver}
              publicWinners={publicWinners}
              onVote={handleVote}
              onClose={closeModProfile}
              onNavigateMod={openModProfile}
            />
          ) : null}

          {hasValidIdentity && rejectedNotice && !showRequest ? (
            <div className="ov" role="alertdialog" aria-modal="true" aria-label="إشعار رفض الطلب">
              <div className="box vm en rej-modal">
                <div className="med rej-med">
                  <AppIcon name="x0" />
                </div>
                <h2>⛔ تم رفض طلبك</h2>
                <p>
                  {rejectedNotice.request_type === 'add'
                    ? `تم رفض طلب انضمامك كمود باسم «${rejectedNotice.mod_name || ''}».`
                    : `تم رفض طلبك الخاص بـ «${rejectedNotice.mod_name || ''}».`}
                </p>
                <div className="rej-reason-box">
                  <b>📌 سبب الرفض من الإدارة:</b>
                  <span>{rejectedNotice.reject_reason || 'مرفوض من الإدارة'}</span>
                </div>
                <div className="ft">
                  <button type="button" className="go" onClick={() => dismissRejectedNotice(false)}>
                    حسناً، فهمت
                  </button>
                  <button type="button" className="bk" onClick={() => dismissRejectedNotice(true)}>
                    🔄 تقديم طلب جديد
                  </button>
                </div>
              </div>
            </div>
          ) : null}

          {showRequest ? (
            <ModRequestModal
              mods={mods}
              onApplied={loadPublicData}
              onViewMod={openModProfile}
              onClose={() => setShowRequest(false)}
            />
          ) : null}

          {showSupport ? <SupportModal onClose={() => setShowSupport(false)} /> : null}

          {popup ? (
            <PopupModal
              icon={popup.icon}
              title={popup.title}
              text={popup.text}
              confirmText={popup.confirmText}
              onConfirm={popup.onConfirm}
              onClose={() => setPopup(null)}
            />
          ) : null}

          {thanksData ? (
            <ThanksShareModal
              mod={thanksData.mod}
              catIdx={thanksData.catIdx}
              onClose={() => setThanksData(null)}
            />
          ) : null}

          {hasValidIdentity && unreadNotifs.length ? (
            <div className="pub-notif-stack" role="region" aria-live="polite" aria-label="إشعارات الإدارة">
              {unreadNotifs.map((m) => (
                <div className={`pub-notif-card ${m.is_direct ? 'is-direct' : ''}`} key={m.id}>
                  <div className="pub-notif-glow" aria-hidden="true" />
                  <div className="pub-notif-ico" aria-hidden="true">
                    {m.is_direct ? '📩' : '📢'}
                  </div>
                  <div className="pub-notif-body">
                    <div className="pub-notif-head">
                      <b>{m.is_direct ? 'رسالة خاصة لك من الإدارة' : 'إعلان مباشر من الإدارة'}</b>
                      <small>{new Date(m.created_at).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })}</small>
                    </div>
                    <p>{m.body}</p>
                  </div>
                  <button
                    type="button"
                    className="pub-notif-close"
                    title="إغلاق الإشعار"
                    onClick={() => dismissNotification(m.id)}
                  >
                    ✕
                  </button>
                </div>
              ))}
              {unreadNotifs.length > 1 ? (
                <button type="button" className="pub-notif-clearall" onClick={dismissAllNotifications}>
                  إغلاق كل الإشعارات ✓
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}

      {showReveal ? (
        isOver || forceLocalShow ? (
          (isLocalDev ? Boolean(localShowData || publicShowData || showDataError) : publicShowReady) ? (
            <FinaleModal
              mods={mods}
              winners={publicWinners}
              showData={isLocalDev ? (localShowData || publicShowData) : publicShowData}
              onClose={handleCloseShow}
            />
          ) : (
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 9999,
                display: 'grid',
                placeItems: 'center',
                background: 'radial-gradient(circle at 50% 40%, #2b1305, #05030a 75%)',
                color: '#ffd76a',
                fontFamily: 'Lalezar, Cairo, sans-serif',
                fontSize: 'clamp(24px, 5vw, 38px)',
                textAlign: 'center',
                padding: 24,
              }}
            >
              🎉 جاري تجهيز حفل إعلان الفائزين...
            </div>
          )
        ) : (
          <CountdownModal
            endAtMs={endAtMs}
            onFinished={() => {
              userDismissedShowRef.current = false;
              if (isLocalDev && !localShowData) loadLocalShowData(false);
              if (!isLocalDev) {
                fetchRealShowResults().then((r) => {
                  if (r.hasShow) setPublicShowReady(true);
                });
              }
              setShowReveal(true);
              if (isLocalDev) setForceLocalShow(true);
            }}
            onClose={() => setShowReveal(false)}
          />
        )
      ) : null}

      {import.meta.env.DEV && isLocalDev ? (
        <LocalShowTester
          localEndAtMs={localEndAtMs}
          realEndAtMs={realEndAtMs}
          nowMs={nowMs}
          localShowData={localShowData}
          loadingShowData={loadingShowData}
          showDataError={showDataError}
          onRefreshShowData={() => loadLocalShowData(true)}
          onSetLocalEndAt={(val) => {
            userDismissedShowRef.current = false;
            setLocalEndAtMs(val);
            if (val != null && val <= Date.now()) {
              if (!localShowData) loadLocalShowData(false);
              setForceLocalShow(true);
              setShowReveal(true);
            }
          }}
          onOpenCountdown={() => {
            setForceLocalShow(false);
            if (localEndAtMs == null || localEndAtMs <= Date.now()) {
              setLocalEndAtMs(Date.now() + 10000);
            }
            setShowReveal(true);
          }}
          onOpenShowNow={async () => {
            userDismissedShowRef.current = false;
            if (!localShowData) await loadLocalShowData(false);
            setForceLocalShow(true);
            setShowReveal(true);
          }}
        />
      ) : null}
    </div>
  );
}
