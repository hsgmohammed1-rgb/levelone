import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CATEGORIES, cleanHandle, getModSlug, isValidPicUrl, safeHex } from '../../lib/constants';
import {
  fetchHsg2ChatMessages,
  getActiveModRequestId,
  KICK_VERIFY_CHANNEL,
  KICK_VERIFY_URL,
  kickSenderMatches,
  saveActiveModRequestId,
  subscribeHsg2ChatWebSocket,
} from '../../lib/kickMonitor';
import {
  extractAndStoreFromX,
  extractDominantColorFromImage,
  extractFromKick,
} from '../../lib/mediaExtractor';
import { getVoterToken, supabase } from '../../lib/supabase';
import { AppIcon } from '../AppIcon';
import { triggerBurst } from '../FireworksCanvas';
import { FlatTrophy } from '../Trophy3D';
import { ModAvatar } from './Avatar';

const REQ_TYPES = {
  add: ['أضفني كمود', 'انضم للمرشحين حتى 4 فئات (يراجعها الإدارة)'],
  change: ['غيّر فئاتي', 'يتحدّث فوراً لحظة توثيق حسابك في شات الكيك'],
  edit: ['عدّل بياناتي', 'يتحدّث فوراً لحظة توثيق حسابك في شات الكيك'],
};

const FIELD_LABELS = {
  name: 'اسمك',
  streamer_name: 'أنت مود عند أي ستريمر؟',
  kick: 'يوزرك في كيك',
  x_handle: 'يوزرك في تويتر X',
  discord: 'يوزرك في دسكورد (اختياري)',
};

const COLOR_SWATCHES = ['#53fc18', '#ffc21a', '#ff6a13', '#2fd6c8', '#3aa0ff', '#a866ff', '#ff4d7d', '#e85bff'];

function formatLeft(ms) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export function ModRequestModal({ mods, onApplied, onViewMod, onClose }) {
  const [step, setStep] = useState(0); // 0=type, 1=form, 2=cats, 3=review, 4=verify-in-kick-chat
  const [reqType, setReqType] = useState('');
  const [who, setWho] = useState('');
  const [targetModId, setTargetModId] = useState(null);
  const [name, setName] = useState('');
  const [streamerName, setStreamerName] = useState('');
  const [kick, setKick] = useState('');
  const [xHandle, setXHandle] = useState('');
  const [discord, setDiscord] = useState('');
  const [src, setSrc] = useState(''); // '' | 'kick' | 'x'
  const [cats, setCats] = useState([]);
  const [search, setSearch] = useState('');

  // Pre-extracted media (X uploaded to Storage on requester device / Kick extracted via API)
  const [extractedImg, setExtractedImg] = useState('');
  const [extractedBanner, setExtractedBanner] = useState('');
  const [customImgFile, setCustomImgFile] = useState(null);
  const [customBannerFile, setCustomBannerFile] = useState(null);
  const [extractStatus, setExtractStatus] = useState('');
  const [extracting, setExtracting] = useState(false);
  const lastExtractedHandleRef = useRef('');

  // Card Design Color ('auto' = extracted from avatar/logo, 'manual' = custom color chosen by user)
  const [colorMode, setColorMode] = useState('auto');
  const [designColor, setDesignColor] = useState('#53fc18');
  const [colorChanged, setColorChanged] = useState(false);
  const [extractingColor, setExtractingColor] = useState(false);

  // Kick Chat Ownership Verification state (Step 4)
  const [verifyReq, setVerifyReq] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [monitorMode, setMonitorMode] = useState('connecting'); // 'live' | 'polling'
  const [recentChat, setRecentChat] = useState([]);
  const [checkingNow, setCheckingNow] = useState(false);
  const [tickNow, setTickNow] = useState(() => Date.now());
  const verifyingLockRef = useRef(false);
  const edgeUnavailableRef = useRef(false);

  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  // Result states
  const [resultState, setResultState] = useState(null);
  // { kind: 'auto_applied' | 'pending_admin' | 'rejected', modName, modSlug, reason, sender }

  const selectedMod = mods.find((m) => m.name === who);
  const effectiveXHandle = cleanHandle(xHandle) || cleanHandle(selectedMod?.x_handle);
  const effectiveKickHandle =
    reqType === 'add' ? cleanHandle(kick) : cleanHandle(selectedMod?.kick);
  const previewColor = safeHex(designColor);

  // Automatically derive card theme color from logo/avatar whenever 'auto' mode is active
  useEffect(() => {
    if (colorMode !== 'auto') return;
    const candidateImg = extractedImg || selectedMod?.img_url || '';
    if (!candidateImg) return;
    let active = true;
    setExtractingColor(true);
    extractDominantColorFromImage(
      candidateImg,
      selectedMod?.color || (src === 'x' ? '#1d9bf0' : '#53fc18')
    ).then((hex) => {
      if (active && hex) setDesignColor(hex);
      if (active) setExtractingColor(false);
    });
    return () => {
      active = false;
    };
  }, [colorMode, extractedImg, selectedMod, src]);

  // Auto-resume saved verification request if requester left to Kick & returned
  useEffect(() => {
    const savedId = getActiveModRequestId();
    const tok = getVoterToken();
    if (!tok) return;

    supabase
      .rpc('get_my_pending_mod_request', {
        p_requester_token: tok,
        p_request_id: savedId || null,
      })
      .then(({ data }) => {
        if (!data) {
          if (savedId) saveActiveModRequestId('');
          return;
        }
        if (data.status === 'auto_applied') {
          saveActiveModRequestId('');
          setReqType(data.request_type);
          onApplied?.();
          setResultState({
            kind: 'auto_applied',
            modName: data.target_mod_name,
            modSlug:
              data.mod_slug ||
              getModSlug({ kick: data.kick || data.verify_kick_username, name: data.target_mod_name }),
          });
          return;
        }
        if (data.status === 'pending') {
          saveActiveModRequestId('');
          setReqType(data.request_type);
          setResultState({
            kind: 'pending_admin',
            modName: data.target_mod_name,
          });
          return;
        }
        if (data.status === 'rejected') {
          saveActiveModRequestId('');
          if (savedId) {
            setReqType(data.request_type);
            setResultState({
              kind: 'rejected',
              modName: data.target_mod_name,
              reason: data.reject_reason || 'تم رفض التوثيق',
              sender: data.verified_chat_sender || '',
            });
          }
          return;
        }
        if (data.status === 'awaiting_verification') {
          saveActiveModRequestId(data.id);
          setReqType(data.request_type);
          setWho(data.target_mod_name || '');
          setVerifyReq({
            request_id: data.id,
            request_type: data.request_type,
            target_mod_name: data.target_mod_name,
            verify_code: data.verify_code,
            verify_kick_username: data.verify_kick_username,
            verify_expires_at: data.verify_expires_at,
            created_at: data.created_at,
            avatar_source: data.avatar_source,
            kick: data.kick,
          });
          setStep(4);
        }
      });
  }, [onApplied]);

  const handleVerificationOutcome = useCallback(
    async (res, reqInfo) => {
      if (!res) return false;
      if (res.rejected || res.error === 'wrong_sender') {
        saveActiveModRequestId('');
        setResultState({
          kind: 'rejected',
          modName: reqInfo.target_mod_name,
          reason: `الرمز أُرسل من حساب (@${res.sender || 'غير مطابق'}) وليس من حساب المود (@${res.expected || reqInfo.verify_kick_username})`,
          sender: res.sender || '',
        });
        return true;
      }
      if (res.ok && res.applied) {
        saveActiveModRequestId('');
        await onApplied?.();
        triggerBurst(window.innerWidth / 2, window.innerHeight * 0.6, 220);
        setResultState({
          kind: 'auto_applied',
          modName: res.mod_name || reqInfo.target_mod_name,
          modSlug:
            res.mod_slug ||
            getModSlug({ kick: reqInfo.kick || reqInfo.verify_kick_username, name: reqInfo.target_mod_name }),
        });
        return true;
      }
      if (res.ok && res.status === 'pending') {
        saveActiveModRequestId('');
        triggerBurst(window.innerWidth / 2, window.innerHeight * 0.6, 180);
        setResultState({
          kind: 'pending_admin',
          modName: res.mod_name || reqInfo.target_mod_name,
        });
        return true;
      }
      return false;
    },
    [onApplied]
  );

  const inspectIncomingMessage = useCallback(
    async (msg, reqInfo) => {
      if (!reqInfo || !msg) return false;
      const code = String(reqInfo.verify_code || '').toUpperCase();
      if (!code || !String(msg.content || '').toUpperCase().includes(code)) return false;

      const createdAtMs = Date.parse(reqInfo.created_at || '') || 0;
      const msgTs = Date.parse(msg.created_at || '') || Date.now();
      if (createdAtMs && msgTs < createdAtMs - 90000) return false;

      let kImg = '';
      let kBan = '';
      if (kickSenderMatches(msg, reqInfo.verify_kick_username) && reqInfo.avatar_source === 'kick') {
        try {
          const media = await extractFromKick(reqInfo.kick || reqInfo.verify_kick_username);
          kImg = media.img || '';
          kBan = media.banner || '';
        } catch {
          // keep pre-fetched or existing
        }
      }

      const { data, error } = await supabase.rpc('verify_and_finalize_mod_request', {
        p_request_id: reqInfo.request_id,
        p_requester_token: getVoterToken(),
        p_chat_sender: msg.senderName || msg.sender?.username || msg.sender?.slug || '',
        p_chat_message_id: String(msg.id || ''),
        p_chat_content: String(msg.content || ''),
        p_chat_created_at: msg.created_at || new Date().toISOString(),
        p_kick_img: kImg,
        p_kick_banner: kBan,
      });

      if (error) {
        if (error.message?.includes('verification_expired')) {
          saveActiveModRequestId('');
          setResultState({
            kind: 'rejected',
            modName: reqInfo.target_mod_name,
            reason: 'انتهت مهلة التوثيق (15 دقيقة) قبل إرسال الرمز.',
          });
          return true;
        }
        return false;
      }

      return handleVerificationOutcome(data, reqInfo);
    },
    [handleVerificationOutcome]
  );

  const checkKickChatOnce = useCallback(
    async (reqInfo = verifyReq, manual = false) => {
      if (!reqInfo || verifyingLockRef.current) return;
      if (manual) setCheckingNow(true);
      verifyingLockRef.current = true;
      setErr('');

      try {
        // 1. Try Edge Function first if deployed
        let edgeHandled = false;
        if (!edgeUnavailableRef.current) {
          try {
            const { data: fnData, error: fnErr } = await supabase.functions.invoke('verify-kick-chat', {
              body: {
                request_id: reqInfo.request_id,
                requester_token: getVoterToken(),
              },
            });
            if (fnErr) {
              edgeUnavailableRef.current = true;
            } else if (fnData) {
              if (Array.isArray(fnData.recent_messages)) {
                setRecentChat(
                  fnData.recent_messages.map((m) => ({
                    id: m.id,
                    senderName: m.sender,
                    content: m.content,
                    created_at: m.created_at,
                  }))
                );
              }
              const done = await handleVerificationOutcome(fnData, reqInfo);
              if (done) return;
              edgeHandled = Boolean(fnData.waiting);
            }
          } catch {
            edgeUnavailableRef.current = true;
          }
        }

        if (!edgeHandled) {
          const list = await fetchHsg2ChatMessages();
          setRecentChat(
            list.slice(0, 6).map((m) => ({
              id: m.id,
              senderName: m.senderName,
              content: m.content,
              created_at: m.created_at,
            }))
          );

          const code = String(reqInfo.verify_code || '').toUpperCase();
          const minTs = (Date.parse(reqInfo.created_at || '') || 0) - 90000;
          const matches = list.filter(
            (m) =>
              (!minTs || (Date.parse(m.created_at || '') || 0) >= minTs) &&
              String(m.content || '').toUpperCase().includes(code)
          );

          const ownerMsg = matches.find((m) => kickSenderMatches(m, reqInfo.verify_kick_username));
          const targetMsg = ownerMsg || matches[0];
          if (targetMsg) {
            const done = await inspectIncomingMessage(targetMsg, reqInfo);
            if (done) return;
          } else if (manual) {
            setErr(
              `لسا ما وصل الرمز ${reqInfo.verify_code} من @${reqInfo.verify_kick_username} في شات kick.com/${KICK_VERIFY_CHANNEL}`
            );
          }
        }
      } catch (e) {
        if (manual) setErr(e?.message || 'تعذر قراءة الشات الآن، المحاولة مستمرة تلقائياً');
      } finally {
        verifyingLockRef.current = false;
        if (manual) setCheckingNow(false);
      }
    },
    [verifyReq, handleVerificationOutcome, inspectIncomingMessage]
  );

  // Real-time Kick WebSocket + 2.5s API Polling + 1s Countdown in Step 4
  useEffect(() => {
    if (step !== 4 || !verifyReq || resultState) return;

    checkKickChatOnce(verifyReq, false);

    const unsubWs = subscribeHsg2ChatWebSocket({
      onStatus: (st) => setMonitorMode(st),
      onMessage: async (msg) => {
        setRecentChat((prev) => [
          {
            id: msg.id,
            senderName: msg.senderName,
            content: msg.content,
            created_at: msg.created_at,
          },
          ...prev.filter((x) => x.id !== msg.id),
        ].slice(0, 6));

        const code = String(verifyReq.verify_code || '').toUpperCase();
        if (String(msg.content || '').toUpperCase().includes(code) && !verifyingLockRef.current) {
          verifyingLockRef.current = true;
          try {
            await inspectIncomingMessage(msg, verifyReq);
          } finally {
            verifyingLockRef.current = false;
          }
        }
      },
    });

    const pollId = setInterval(() => checkKickChatOnce(verifyReq, false), 2500);
    const clockId = setInterval(() => setTickNow(Date.now()), 1000);
    const onFocus = () => checkKickChatOnce(verifyReq, false);
    window.addEventListener('focus', onFocus);

    return () => {
      unsubWs();
      clearInterval(pollId);
      clearInterval(clockId);
      window.removeEventListener('focus', onFocus);
    };
  }, [step, verifyReq, resultState, checkKickChatOnce, inspectIncomingMessage]);

  const runExtractionPreview = async (
    chosenSrc = src,
    overrideImgFile = customImgFile,
    overrideBannerFile = customBannerFile
  ) => {
    setErr('');
    if (chosenSrc === 'x') {
      if (!effectiveXHandle && !overrideImgFile && !overrideBannerFile) {
        setErr('اكتب يوزرك في X أول عشان نستخرج صورتك والبانر');
        return null;
      }
      setExtracting(true);
      setExtractStatus('جاري استخراج صورتك من X ورفعها لتخزين Supabase من جهازك...');
      try {
        const result = await extractAndStoreFromX({
          handle: effectiveXHandle,
          folder: 'requests',
          customImgFile: overrideImgFile,
          customBannerFile: overrideBannerFile,
          onProgress: (msg) => setExtractStatus(msg),
        });
        setExtractedImg(result.imgUrl || '');
        setExtractedBanner(result.bannerUrl || '');
        lastExtractedHandleRef.current = effectiveXHandle;
        setExtractStatus(
          result.bannerMissing
            ? 'تم استخراج وحفظ صورة X في التخزين ✓ (إذا ما طلع بانر X تقدر ترفعه يدوياً بالأسفل)'
            : 'تم استخراج وحفظ الصورة والبانر من X في Supabase بنجاح ✓'
        );
        return result;
      } catch (e) {
        setErr(e?.message || 'تعذر الاستخراج من X');
        setExtractStatus('');
        return null;
      } finally {
        setExtracting(false);
      }
    }

    if (chosenSrc === 'kick') {
      if (!effectiveKickHandle) {
        setErr('اكتب يوزرك في كيك أول');
        return null;
      }
      setExtracting(true);
      setExtractStatus('جاري سحب الصورة والبانر من Kick API...');
      try {
        const result = await extractFromKick(effectiveKickHandle);
        setExtractedImg(result.img || '');
        setExtractedBanner(result.banner || '');
        setExtractStatus('تم التحقق من صورة وبانر Kick بنجاح ✓');
        return { imgUrl: result.img, bannerUrl: result.banner };
      } catch (e) {
        setErr(e?.message || 'تعذر جلب البيانات من Kick');
        setExtractStatus('');
        return null;
      } finally {
        setExtracting(false);
      }
    }
    return null;
  };

  const handleSelectSource = async (chosen) => {
    const next = src === chosen ? '' : chosen;
    setSrc(next);
    setExtractedImg('');
    setExtractedBanner('');
    setExtractStatus('');
    if (next === 'x' && (effectiveXHandle || customImgFile || customBannerFile)) {
      await runExtractionPreview('x');
    } else if (next === 'kick' && effectiveKickHandle) {
      await runExtractionPreview('kick');
    }
  };

  const validateStep = () => {
    const u = (v) => !v || /^[\w.-]{2,32}$/.test(v);
    const ck = cleanHandle(kick);
    const cx = cleanHandle(xHandle);
    const cd = cleanHandle(discord);

    if (!u(ck) || !u(cx) || !u(cd)) {
      return 'اكتب اليوزر فقط، بدون روابط أو مسافات';
    }

    if (step === 1) {
      if (reqType === 'add') {
        if (!name.trim() || !streamerName.trim() || !ck || !cx) {
          return 'الاسم واسم الستريمر (أنت مود عند من؟) ويوزر كيك وتويتر مطلوبين';
        }
        if (mods.some((m) => m.name.toLowerCase() === name.trim().toLowerCase())) {
          return 'اسمك موجود، اختر «غيّر فئاتي» أو «عدّل بياناتي»';
        }
      } else {
        if (!who) return 'اختر اسمك من القائمة';
        if (reqType === 'edit') {
          if (!(cx || cd || src || customImgFile || customBannerFile || colorChanged)) {
            return 'ما غيرت شي';
          }
          if (src === 'kick' && !effectiveKickHandle) return 'لا يوجد يوزر كيك مسجل لهذا المود';
          if (src === 'x' && !effectiveXHandle && !customImgFile && !customBannerFile) {
            return 'اكتب يوزرك في X';
          }
        }
      }
    }

    if (step === 2) {
      if (!cats.length) return 'اختر فئة على الأقل';
      if (reqType === 'add' && !src) return 'اختر من وين نجيب صورتك والبانر';
    }

    return '';
  };

  const handleNext = async () => {
    if (busy || extracting) return;
    const msg = validateStep();
    if (msg) {
      setErr(msg);
      return;
    }
    setErr('');

    if (step === 3) {
      await startKickVerification();
      return;
    }

    if (
      src === 'x' &&
      (effectiveXHandle || customImgFile || customBannerFile) &&
      (lastExtractedHandleRef.current !== effectiveXHandle || (!extractedImg && !extractedBanner))
    ) {
      await runExtractionPreview('x');
    }

    if (step === 1 && reqType === 'edit') {
      setStep(3);
    } else {
      setStep((s) => s + 1);
    }
  };

  const startKickVerification = async () => {
    setBusy(true);
    setErr('');
    try {
      let finalImg = extractedImg;
      let finalBanner = extractedBanner;

      if (src === 'x' && (lastExtractedHandleRef.current !== effectiveXHandle || (!finalImg && !finalBanner))) {
        const res = await runExtractionPreview('x');
        if (res) {
          finalImg = res.imgUrl || '';
          finalBanner = res.bannerUrl || '';
        }
      } else if (src === 'kick' && !finalImg && !finalBanner && effectiveKickHandle) {
        try {
          const res = await extractFromKick(effectiveKickHandle);
          finalImg = res.img || '';
          finalBanner = res.banner || '';
        } catch {
          // also refreshed on verification
        }
      }

      const colorToSend =
        reqType === 'add' || colorChanged || src ? safeHex(designColor) : '';
      const cleanStreamer = reqType === 'add' ? streamerName.trim().slice(0, 60) : '';

      let { data, error } = await supabase.rpc('create_mod_request_with_verification', {
        p_requester_token: getVoterToken(),
        p_request_type: reqType,
        p_target_mod_id: targetModId || null,
        p_target_mod_name: who || '',
        p_name: reqType === 'add' ? name.trim().slice(0, 24) : '',
        p_kick: reqType === 'add' ? cleanHandle(kick) : '',
        p_x_handle: cleanHandle(xHandle),
        p_discord: cleanHandle(discord),
        p_avatar_source: src || '',
        p_extracted_img_url: finalImg || '',
        p_extracted_banner_url: finalBanner || '',
        p_categories: cats,
        p_color: colorToSend,
        p_streamer_name: cleanStreamer,
      });

      // Fallback if 14-arg function hasn't been reloaded in Supabase schema yet
      if (error?.code === 'PGRST202') {
        const fb = await supabase.rpc('create_mod_request_with_verification', {
          p_requester_token: getVoterToken(),
          p_request_type: reqType,
          p_target_mod_id: targetModId || null,
          p_target_mod_name: who || '',
          p_name: reqType === 'add' ? name.trim().slice(0, 24) : '',
          p_kick: reqType === 'add' ? cleanHandle(kick) : '',
          p_x_handle: cleanHandle(xHandle),
          p_discord: cleanHandle(discord),
          p_avatar_source: src || '',
          p_extracted_img_url: finalImg || '',
          p_extracted_banner_url: finalBanner || '',
          p_categories: cats,
          p_color: colorToSend,
        });
        data = fb.data;
        error = fb.error;
        if (error?.code === 'PGRST202') {
          const fb2 = await supabase.rpc('create_mod_request_with_verification', {
            p_requester_token: getVoterToken(),
            p_request_type: reqType,
            p_target_mod_id: targetModId || null,
            p_target_mod_name: who || '',
            p_name: reqType === 'add' ? name.trim().slice(0, 24) : '',
            p_kick: reqType === 'add' ? cleanHandle(kick) : '',
            p_x_handle: cleanHandle(xHandle),
            p_discord: cleanHandle(discord),
            p_avatar_source: src || '',
            p_extracted_img_url: finalImg || '',
            p_extracted_banner_url: finalBanner || '',
            p_categories: cats,
          });
          data = fb2.data;
          error = fb2.error;
        }
      }

      if (error) {
        if (error.message?.includes('mod_exists')) throw new Error('هذا الاسم موجود بالفعل في المرشحين');
        if (error.message?.includes('kick_required')) throw new Error('يلزم وجود يوزر Kick للمود لإتمام التوثيق');
        throw new Error(error.message);
      }

      saveActiveModRequestId(data.request_id);
      setVerifyReq({
        ...data,
        avatar_source: src || '',
        kick: reqType === 'add' ? cleanHandle(kick) : cleanHandle(selectedMod?.kick),
      });
      setStep(4);
    } catch (e) {
      setErr(e?.message || 'ما قدرنا نبدأ التوثيق، جرب مرة ثانية');
    } finally {
      setBusy(false);
    }
  };

  const cancelVerification = async () => {
    if (verifyReq?.request_id) {
      await supabase
        .rpc('cancel_my_mod_request', {
          p_request_id: verifyReq.request_id,
          p_requester_token: getVoterToken(),
        })
        .catch(() => {});
    }
    saveActiveModRequestId('');
    setVerifyReq(null);
    setStep(0);
    setErr('');
  };

  const filteredMods = mods.filter(
    (m) => !m.is_hidden && m.name.toLowerCase().includes(search.trim().toLowerCase())
  );

  // Final Result Views (Auto-applied / Pending admin / Rejected wrong sender)
  if (resultState) {
    if (resultState.kind === 'auto_applied') {
      return (
        <div className="ov">
          <div className="box done en">
            <div className="tick">
              <AppIcon name="ok" />
            </div>
            <h2>تم توثيق حسابك وتعديل معلوماتك فوراً ✓</h2>
            <p style={{ lineHeight: 1.8 }}>
              تم التحقق من هويتك عبر شات <b>kick.com/{KICK_VERIFY_CHANNEL}</b> وتطبيق تعديلات <b>{resultState.modName}</b> مباشرة في الموقع!
            </p>
            <div className="ft" style={{ flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <button
                type="button"
                className="go"
                onClick={() => {
                  if (resultState.modSlug && onViewMod) {
                    onClose();
                    onViewMod(resultState.modSlug);
                  } else {
                    onClose();
                  }
                }}
              >
                👀 شاهد معلوماتك المحدّثة هنا الآن
              </button>
              <button type="button" className="bk" onClick={onClose}>
                إغلاق
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (resultState.kind === 'pending_admin') {
      return (
        <div className="ov">
          <div className="box done en">
            <div className="tick">
              <AppIcon name="ok" />
            </div>
            <h2>تم توثيق حسابك وإرسال الطلب للإدارة ✓</h2>
            <p style={{ lineHeight: 1.8 }}>
              تم إثبات ملكية حساب Kick بنجاح. طلب إضافة <b>{resultState.modName}</b> وصل للإدارة الآن للمراجعة والقبول قبل ظهوره في التصويت.
            </p>
            <div className="ft">
              <button type="button" className="go" onClick={onClose}>
                تمام
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="ov">
        <div className="box done en" style={{ borderColor: '#ff4d6d' }}>
          <div
            className="tick"
            style={{ borderColor: '#ff4d6d', color: '#ff4d6d', boxShadow: '0 0 34px #ff4d6d88' }}
          >
            <AppIcon name="x0" />
          </div>
          <h2 style={{ color: '#ff8ea2' }}>تم رفض التوثيق ⛔</h2>
          <p style={{ lineHeight: 1.8, color: '#ffd6de' }}>{resultState.reason}</p>
          <div className="ft" style={{ marginTop: 14 }}>
            <button
              type="button"
              className="go"
              onClick={() => {
                setResultState(null);
                setVerifyReq(null);
                setStep(0);
              }}
            >
              🔄 طلب جديد
            </button>
            <button type="button" className="bk" onClick={onClose}>
              إغلاق
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderInputs = (keys) =>
    keys.map((k) => {
      const val =
        k === 'name'
          ? name
          : k === 'streamer_name'
            ? streamerName
            : k === 'kick'
              ? kick
              : k === 'x_handle'
                ? xHandle
                : discord;
      const setter =
        k === 'name'
          ? setName
          : k === 'streamer_name'
            ? setStreamerName
            : k === 'kick'
              ? setKick
              : k === 'x_handle'
                ? setXHandle
                : setDiscord;
      const iconName = k === 'x_handle' ? 'x' : k === 'streamer_name' ? 'streamer' : k;
      return (
        <label key={k}>
          {FIELD_LABELS[k]}
          <span className="fld">
            <AppIcon name={iconName} />
            <input
              value={val}
              maxLength={k === 'streamer_name' ? 60 : 32}
              dir={k === 'name' || k === 'streamer_name' ? 'rtl' : 'ltr'}
              placeholder={k === 'streamer_name' ? 'مثال: IABS أو اسم الستريمر' : undefined}
              onChange={(e) => setter(e.target.value)}
            />
          </span>
        </label>
      );
    });

  const renderSourceSelector = () => (
    <div style={{ marginTop: 14 }}>
      <h3>
        <AppIcon name="img" /> من وين نجيب صورتك والبانر؟
      </h3>
      <div>
        <button
          type="button"
          className={`ch2 ${src === 'kick' ? 'on' : ''}`}
          onClick={() => handleSelectSource('kick')}
        >
          <AppIcon name="kick" /> من كيك (Kick API)
        </button>
        <button
          type="button"
          className={`ch2 ${src === 'x' ? 'on' : ''}`}
          onClick={() => handleSelectSource('x')}
        >
          <AppIcon name="x" /> من تويتر (X)
        </button>
      </div>

      {src ? (
        <div className="x-extract-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <small style={{ color: '#ffd76a', fontWeight: 800 }}>
              {src === 'x'
                ? 'سيتم استخراج الصورة والبانر من X وتخزينها في Supabase مباشرة من جهازك لمنع التعليق'
                : 'سيتم جلب الصورة والبانر مباشرة من Kick API'}
            </small>
            <button
              type="button"
              disabled={extracting}
              onClick={() => runExtractionPreview(src)}
              style={{ fontSize: 13, padding: '4px 12px' }}
            >
              {extracting ? 'جاري الاستخراج...' : '⚡ استخراج ومعاينة الآن'}
            </button>
          </div>

          {extractStatus ? (
            <p style={{ fontSize: 12, color: '#8dff8d', marginTop: 6, fontWeight: 700 }}>{extractStatus}</p>
          ) : null}

          {src === 'x' ? (
            <div style={{ marginTop: 8 }}>
              <label style={{ fontSize: 12 }}>
                رفع صورة شخصية يدوياً (اختياري / بديل)
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0] || null;
                    setCustomImgFile(f);
                    if (f) await runExtractionPreview('x', f, customBannerFile);
                  }}
                />
              </label>
              <label style={{ fontSize: 12 }}>
                رفع بانر X يدوياً (اختياري إذا كان البانر محجوب من X)
                <input
                  type="file"
                  accept="image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0] || null;
                    setCustomBannerFile(f);
                    if (f) await runExtractionPreview('x', customImgFile, f);
                  }}
                />
              </label>
            </div>
          ) : null}

          {isValidPicUrl(extractedImg) || isValidPicUrl(extractedBanner) ? (
            <div className="x-preview-card" style={{ '--m': previewColor }}>
              <div className="x-preview-bn">
                {isValidPicUrl(extractedBanner) ? <img src={extractedBanner} alt="Banner Preview" /> : null}
              </div>
              {isValidPicUrl(extractedImg) ? (
                <img className="x-preview-av" src={extractedImg} alt="Avatar Preview" />
              ) : (
                <span className="x-preview-av">؟</span>
              )}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  const renderColorSelector = () => (
    <div className="color-mode-box" style={{ '--m': previewColor }}>
      <h3>🎨 لون تصميم البطاقة</h3>
      <div className="color-mode-tabs">
        <button
          type="button"
          className={`ch2 ${colorMode === 'auto' ? 'on' : ''}`}
          onClick={() => {
            setColorMode('auto');
            setColorChanged(true);
          }}
        >
          🪄 تلقائي من اللوقو/الصورة
        </button>
        <button
          type="button"
          className={`ch2 ${colorMode === 'manual' ? 'on' : ''}`}
          onClick={() => {
            setColorMode('manual');
            setColorChanged(true);
          }}
        >
          🎨 أختار اللون بنفسي
        </button>
      </div>

      {colorMode === 'manual' ? (
        <div className="color-swatches">
          <input
            type="color"
            className="color-picker-native"
            aria-label="اختيار لون البطاقة"
            value={previewColor}
            onChange={(e) => {
              setDesignColor(e.target.value);
              setColorChanged(true);
            }}
          />
          {COLOR_SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              className={`color-swatch ${previewColor.toLowerCase() === c.toLowerCase() ? 'on' : ''}`}
              style={{ background: c, color: c }}
              aria-label={`لون ${c}`}
              onClick={() => {
                setDesignColor(c);
                setColorChanged(true);
              }}
            />
          ))}
        </div>
      ) : (
        <p style={{ fontSize: 12, color: '#d8b88c', marginTop: 8 }}>
          {extractingColor
            ? 'جاري تحليل ألوان الصورة/اللوقو...'
            : extractedImg || selectedMod?.img_url
              ? 'تم سحب اللون الأنسب من صورتك واللوقو تلقائياً ✓'
              : 'سيتم استخراج اللون تلقائياً بمجرد جلب صورتك من Kick أو X'}
        </p>
      )}

      <div className="color-preview-pill">
        <i />
        <span>
          معاينة لون التصميم: <code dir="ltr">{previewColor}</code>
        </span>
      </div>
    </div>
  );

  const expiresMs = verifyReq?.verify_expires_at ? Date.parse(verifyReq.verify_expires_at) - tickNow : 0;

  return (
    <div className="ov">
      <div className="box en">
        <button type="button" className="cx" aria-label="إغلاق" onClick={onClose}>
          <AppIcon name="x0" />
        </button>
        <div className="hd">
          <AppIcon name={step === 4 ? 'shield' : step ? reqType : 'cup'} />
        </div>
        <h2>{step === 4 ? 'توثيق ملكية الحساب' : 'طلبات المودات'}</h2>

        <div className="pg">
          {['grid', 'name', 'cup', 'send', 'shield'].map((n, i) => (
            <i key={n} className={i < step ? 'dn' : i === step ? 'at' : ''}>
              <AppIcon name={i < step ? 'ok' : n} />
            </i>
          ))}
        </div>

        <div className="bd">
          {step === 0
            ? Object.entries(REQ_TYPES).map(([k, [t, d]]) => (
                <button
                  key={k}
                  type="button"
                  className={`ty ${k}`}
                  onClick={() => {
                    setReqType(k);
                    setWho('');
                    setTargetModId(null);
                    setName('');
                    setStreamerName('');
                    setKick('');
                    setXHandle('');
                    setDiscord('');
                    setSrc('');
                    setCats([]);
                    setExtractedImg('');
                    setExtractedBanner('');
                    setColorMode('auto');
                    setDesignColor('#53fc18');
                    setColorChanged(false);
                    setStep(1);
                  }}
                >
                  <span className="med">
                    <AppIcon name={k} />
                  </span>
                  <span className="tx">
                    <b>{t}</b>
                    <small>{d}</small>
                  </span>
                  <AppIcon name="go" />
                </button>
              ))
            : null}

          {step === 1 && reqType === 'add'
            ? renderInputs(['name', 'streamer_name', 'kick', 'x_handle', 'discord'])
            : null}

          {step === 1 && reqType !== 'add' ? (
            <>
              <label>
                ابحث عن اسمك
                <span className="fld">
                  <AppIcon name="find" />
                  <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="اكتب اسم المود" />
                </span>
              </label>
              <div style={{ maxHeight: 200, overflowY: 'auto', marginTop: 8 }}>
                {filteredMods.length ? (
                  filteredMods.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`ch2 ${who === m.name ? 'on' : ''}`}
                      onClick={() => {
                        setWho(m.name);
                        setTargetModId(m.id);
                        if (m.color) setDesignColor(safeHex(m.color));
                      }}
                    >
                      <ModAvatar mod={m} />
                      <span>{m.name}</span>
                    </button>
                  ))
                ) : (
                  <p>ما لقينا هالاسم</p>
                )}
              </div>
              {reqType === 'edit' ? (
                <>
                  {selectedMod?.kick ? (
                    <p style={{ marginTop: 10, fontSize: 12.5, color: '#8dff8d', background: '#53fc1812', border: '1px solid #53fc1833', borderRadius: 12, padding: '6px 10px' }}>
                      🔒 حساب Kick الموثّق للتأكيد: <b dir="ltr">@{cleanHandle(selectedMod.kick)}</b> (مقفل للحماية)
                    </p>
                  ) : null}
                  <p style={{ marginTop: 10 }}>عبّي بس اللي بدك تغيره أو تختار مصدر جديد للصورة والبانر</p>
                  {renderInputs(['x_handle', 'discord'])}
                  {renderSourceSelector()}
                  {renderColorSelector()}
                </>
              ) : null}
            </>
          ) : null}

          {step === 2 ? (
            <>
              <h3>
                <AppIcon name="cup" /> اختر الفئات — بحد أقصى 4 ({cats.length}/4)
              </h3>
              <div className="cg">
                {CATEGORIES.map((c, i) => {
                  const active = cats.includes(i);
                  return (
                    <button
                      key={i}
                      type="button"
                      className={active ? 'on' : ''}
                      onClick={() => {
                        setErr('');
                        if (active) {
                          setCats(cats.filter((x) => x !== i));
                        } else if (cats.length < 4) {
                          setCats([...cats, i]);
                        } else {
                          setErr('4 فئات بالكثير في الطلب');
                        }
                      }}
                    >
                      <FlatTrophy catIdx={i} withLogo={i === 0} />
                      <span>{c[0]}</span>
                    </button>
                  );
                })}
              </div>
              {reqType === 'add' ? (
                <>
                  {renderSourceSelector()}
                  {renderColorSelector()}
                </>
              ) : null}
            </>
          ) : null}

          {step === 3 ? (
            <>
              <h3>راجع طلبك: {REQ_TYPES[reqType]?.[0]}</h3>
              <div className="sum">
                {[
                  ['الاسم', who || name],
                  ['مود عند الستريمر', reqType === 'add' ? streamerName.trim() : ''],
                  ['كيك (للتوثيق)', effectiveKickHandle],
                  ['تويتر X', cleanHandle(xHandle)],
                  ['دسكورد', cleanHandle(discord)],
                  ['الفئات', cats.map((i) => CATEGORIES[i]?.[0]).join(' + ')],
                  ['الصورة والبانر من', src ? (src === 'kick' ? 'كيك (Kick API)' : 'تويتر X (مرفوعة للتخزين)') : ''],
                  ['لون التصميم', (reqType === 'add' || colorChanged || src) ? `${previewColor} (${colorMode === 'auto' ? 'من اللوقو' : 'مختار يدوياً'})` : ''],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <p key={k}>
                      <b>{k}</b> {v}
                    </p>
                  ))}
              </div>
              {isValidPicUrl(extractedImg) || isValidPicUrl(extractedBanner) ? (
                <div className="x-preview-card" style={{ '--m': previewColor }}>
                  <div className="x-preview-bn">
                    {isValidPicUrl(extractedBanner) ? <img src={extractedBanner} alt="" /> : null}
                  </div>
                  {isValidPicUrl(extractedImg) ? <img className="x-preview-av" src={extractedImg} alt="" /> : null}
                </div>
              ) : null}
              <p className="kv-pre-note">
                🔐 الخطوة الأخيرة: توثيق إنك مالك حساب الكيك عبر إرسال رمز مؤقت في شات <b>kick.com/{KICK_VERIFY_CHANNEL}</b>
              </p>
            </>
          ) : null}

          {step === 4 && verifyReq ? (
            <div className="kv-wrap">
              <div className="kv-status-bar">
                <span className="kv-dot" />
                <span>
                  {monitorMode === 'live'
                    ? `مراقبة شات ${KICK_VERIFY_CHANNEL} مباشرةً الآن`
                    : `مراقبة شات ${KICK_VERIFY_CHANNEL} تلقائياً`}
                </span>
                <b dir="ltr">{formatLeft(expiresMs)}</b>
              </div>

              <p className="kv-instr">
                انسخ هذا الرمز وأرسله في شات قناة <b>HSG</b> على Kick باستخدام حسابك{' '}
                <b dir="ltr" style={{ color: '#53fc18' }}>@{verifyReq.verify_kick_username}</b> فقط:
              </p>

              <div className="kv-code-box">
                <span dir="ltr">{verifyReq.verify_code}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(verifyReq.verify_code).catch(() => {});
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 2000);
                  }}
                >
                  {copiedCode ? '✓ تم النسخ' : '📋 نسخ الرمز'}
                </button>
              </div>

              <a
                className="kv-kick-btn"
                href={KICK_VERIFY_URL}
                target="_blank"
                rel="noopener noreferrer"
              >
                <AppIcon name="kick" />
                <span>افتح شات kick.com/{KICK_VERIFY_CHANNEL} واكتب الرمز</span>
              </a>

              <p className="kv-away-note">
                💡 عادي تطلع من الموقع تكتب الرمز في Kick وترجع، طلبك محفوظ والمراقب يتأكد تلقائياً.
                <br />
                ⛔ أي رسالة بالرمز من حساب غير <b dir="ltr">@{verifyReq.verify_kick_username}</b> ترفض الطلب فوراً.
              </p>

              <div className="kv-feed">
                <div className="kv-feed-head">
                  <span>📡 أحدث رسائل شات {KICK_VERIFY_CHANNEL}</span>
                  <button
                    type="button"
                    disabled={checkingNow}
                    onClick={() => checkKickChatOnce(verifyReq, true)}
                  >
                    {checkingNow ? 'جاري الفحص...' : '🔍 فحص الآن'}
                  </button>
                </div>
                {recentChat.length ? (
                  <ul>
                    {recentChat.slice(0, 4).map((m, idx) => (
                      <li key={m.id || idx}>
                        <b dir="ltr">@{m.senderName}:</b> <span>{m.content}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <small>في انتظار رسائل الشات...</small>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <p className="er" role="alert">
          {err}
        </p>

        {step > 0 && step < 4 ? (
          <div className="ft">
            <button type="button" className="go" disabled={busy || extracting} onClick={handleNext}>
              <AppIcon name={step === 3 ? 'shield' : 'go'} />
              {busy ? 'جاري التحضير...' : step === 3 ? 'التوثيق عبر Kick' : 'التالي'}
            </button>
            <button
              type="button"
              className="bk"
              disabled={busy || extracting}
              onClick={() => {
                setErr('');
                setStep((s) => (s === 3 && reqType === 'edit' ? 1 : s - 1));
              }}
            >
              <AppIcon name="back" />
              رجوع
            </button>
          </div>
        ) : step === 4 ? (
          <div className="ft">
            <button type="button" className="go" disabled={checkingNow} onClick={() => checkKickChatOnce(verifyReq, true)}>
              {checkingNow ? 'جاري التحقق...' : '✅ تحقّقت، افحص الشات'}
            </button>
            <button type="button" className="bk" onClick={cancelVerification}>
              إلغاء الطلب
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
