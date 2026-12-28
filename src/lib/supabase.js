import { createClient } from '@supabase/supabase-js';

export const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
export const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_KEY || 'public-anon-placeholder',
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  }
);

export function createEphemeralSupabaseClient() {
  return createClient(
    SUPABASE_URL || 'https://placeholder.supabase.co',
    SUPABASE_KEY || 'public-anon-placeholder',
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    }
  );
}

const KEY_TOKEN = 'l1_voter_token_v2';
const KEY_NAME = 'l1_voter_name_v2';
const KEY_SECRET = 'l1_voter_secret_v2';
const KEY_USERNAME = 'l1_voter_username_v2';

const IDB_NAME = 'l1_voter_lock_db';
const IDB_STORE = 'auth_lock';
const IDB_KEY = 'current_account';

function openLockDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('no_idb'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function writeIdbAuth(payload) {
  try {
    const db = await openLockDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore IDB unavailable
  }
}

async function readIdbAuth() {
  try {
    const db = await openLockDb();
    const val = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return val;
  } catch {
    return null;
  }
}

async function deleteIdbAuth() {
  try {
    const db = await openLockDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // ignore
  }
}

export function getStoredVoterAuth() {
  try {
    return {
      voterToken: localStorage.getItem(KEY_TOKEN) || '',
      voterName: localStorage.getItem(KEY_NAME) || '',
      sessionSecret: localStorage.getItem(KEY_SECRET) || '',
      username: localStorage.getItem(KEY_USERNAME) || '',
    };
  } catch {
    return { voterToken: '', voterName: '', sessionSecret: '', username: '' };
  }
}

export function saveStoredVoterAuth({ voterToken, voterName, sessionSecret, username }) {
  try {
    if (voterToken) localStorage.setItem(KEY_TOKEN, voterToken);
    if (voterName !== undefined) localStorage.setItem(KEY_NAME, voterName || '');
    if (sessionSecret !== undefined) localStorage.setItem(KEY_SECRET, sessionSecret || '');
    if (username !== undefined) localStorage.setItem(KEY_USERNAME, username || '');
  } catch {
    // ignore storage quota errors
  }
  const snapshot = getStoredVoterAuth();
  if (snapshot.voterToken && snapshot.voterName) {
    writeIdbAuth(snapshot);
  }
}

export async function restoreStoredVoterAuth() {
  const ls = getStoredVoterAuth();
  if (ls.voterToken && ls.voterName) {
    writeIdbAuth(ls);
    return ls;
  }
  const idb = await readIdbAuth();
  if (idb?.voterToken && idb?.voterName) {
    try {
      localStorage.setItem(KEY_TOKEN, idb.voterToken);
      localStorage.setItem(KEY_NAME, idb.voterName || '');
      localStorage.setItem(KEY_SECRET, idb.sessionSecret || '');
      localStorage.setItem(KEY_USERNAME, idb.username || '');
    } catch {
      // ignore
    }
    return idb;
  }
  return ls;
}

// Called ONLY if an admin permanently deleted the account from database
export function clearStoredVoterAuth() {
  try {
    localStorage.removeItem(KEY_TOKEN);
    localStorage.removeItem(KEY_NAME);
    localStorage.removeItem(KEY_SECRET);
    localStorage.removeItem(KEY_USERNAME);
  } catch {
    // ignore storage quota errors
  }
  deleteIdbAuth();
}

export function getVoterToken() {
  try {
    let tok = localStorage.getItem(KEY_TOKEN);
    if (tok && tok.length >= 24) return tok;
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    tok = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(KEY_TOKEN, tok);
    return tok;
  } catch {
    return 'mem_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 14);
  }
}

export function getVoterSecret() {
  try {
    return localStorage.getItem(KEY_SECRET) || '';
  } catch {
    return '';
  }
}

export function getVoterName() {
  try {
    return localStorage.getItem(KEY_NAME) || '';
  } catch {
    return '';
  }
}

export function saveVoterName(name) {
  try {
    localStorage.setItem(KEY_NAME, name);
  } catch {
    // ignore storage quota errors
  }
}

export function withTimeout(promise, ms = 7000, message = 'request_timeout') {
  let timerId;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timerId = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timerId));
}
