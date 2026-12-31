import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { extractXProfileData } from './api/extract-x.js';
import { buildShowDataset } from './src/lib/showDataset.js';

const kickProxy = {
  '/kick-api': {
    target: 'https://kick.com/api/v2',
    changeOrigin: true,
    rewrite: (p) => p.replace(/^\/kick-api/, ''),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
  },
};

function localApiPlugin() {
  const attach = (server) => {
    server.middlewares.use('/api/extract-x', async (req, res, next) => {
      try {
        const urlObj = new URL(req.url || '/', 'http://localhost');
        let body = {};
        if (req.method === 'POST') {
          const chunks = [];
          for await (const chunk of req) chunks.push(chunk);
          const raw = Buffer.concat(chunks).toString('utf8');
          body = raw ? JSON.parse(raw) : {};
        }
        const handle = body.handle || urlObj.searchParams.get('handle') || '';
        const mode = body.mode || urlObj.searchParams.get('mode') || 'both';
        const inline = body.inline === true || urlObj.searchParams.get('inline') === '1';
        const result = await extractXProfileData(handle, { mode, inline });
        res.statusCode = result.status;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify(result.payload));
      } catch (err) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
      }
    });
  };
  return {
    name: 'local-api-extract-x',
    configureServer: attach,
    configurePreviewServer: attach,
  };
}

function resolveSiteBase(env) {
  const raw =
    env.VITE_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '') ||
    (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
    process.env.URL ||
    '';
  return String(raw).trim().replace(/[?#].*$/, '').replace(/\/+$/, '');
}

function ogMetaPlugin(siteUrl) {
  return {
    name: 'og-meta-base-url',
    transformIndexHtml(html) {
      return html
        .replace(/__OG_BASE__/g, siteUrl)
        .replace(/__OG_URL__/g, siteUrl ? `${siteUrl}/` : '/');
    },
    closeBundle() {
      if (!siteUrl) return;
      const distMDir = path.resolve(process.cwd(), 'dist', 'm');
      if (!fs.existsSync(distMDir)) return;
      for (const entry of fs.readdirSync(distMDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const idx = path.join(distMDir, entry.name, 'index.html');
        if (!fs.existsSync(idx)) continue;
        let content = fs.readFileSync(idx, 'utf8');
        content = content
          .replace(/content="\/og\//g, `content="${siteUrl}/og/`)
          .replace(/content="\/m\//g, `content="${siteUrl}/m/`);
        fs.writeFileSync(idx, content, 'utf8');
      }
    },
  };
}

function localShowDataPlugin(env) {
  let cachedAt = 0;
  let cachedPayload = null;

  async function fetchAllVotes(baseUrl, headers) {
    const all = [];
    let offset = 0;
    const pageSize = 1000;
    while (true) {
      const r = await fetch(
        `${baseUrl}/rest/v1/votes?select=voter_token,voter_name,category_id,mod_id,mod_name&limit=${pageSize}&offset=${offset}`,
        { headers }
      );
      if (!r.ok) throw new Error(`votes_http_${r.status}`);
      const rows = await r.json();
      if (!Array.isArray(rows)) break;
      all.push(...rows);
      if (rows.length < pageSize) break;
      offset += pageSize;
    }
    return all;
  }

  return {
    name: 'local-show-data-readonly',
    configureServer(server) {
      server.middlewares.use('/api/local-show-data', async (req, res) => {
        try {
          const urlObj = new URL(req.url || '/', 'http://localhost');
          const force = urlObj.searchParams.get('fresh') === '1';
          if (!force && cachedPayload && Date.now() - cachedAt < 10000) {
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify(cachedPayload));
            return;
          }

          const localEnv = {};
          const localEnvPath = path.resolve(process.cwd(), '.env.local');
          if (fs.existsSync(localEnvPath)) {
            for (const line of fs.readFileSync(localEnvPath, 'utf8').split(/\r?\n/)) {
              const m = line.match(/^([^#=]+)=(.*)$/);
              if (m) localEnv[m[1].trim()] = m[2].trim();
            }
          }
          const sbUrl = (
            localEnv.SUPABASE_URL ||
            env.VITE_SUPABASE_URL ||
            env.SUPABASE_URL ||
            ''
          ).replace(/\/+$/, '');
          const sbKey = localEnv.SUPABASE_SECRET_KEY || env.SUPABASE_SECRET_KEY || '';
          if (!sbUrl || !sbKey) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: 'missing_local_supabase_secret' }));
            return;
          }

          const headers = { apikey: sbKey, Authorization: `Bearer ${sbKey}` };
          const [modsRes, votes, swRes] = await Promise.all([
            fetch(
              `${sbUrl}/rest/v1/mods?select=id,name,color,img_url,banner_url,x_handle,is_hidden,categories`,
              { headers }
            ),
            fetchAllVotes(sbUrl, headers),
            fetch(`${sbUrl}/rest/v1/streamer_weights?select=voter_token,weight`, { headers }),
          ]);

          if (!modsRes.ok || !swRes.ok) {
            throw new Error(`supabase_http_${modsRes.status}_${swRes.status}`);
          }

          const [mods, streamerWeights] = await Promise.all([modsRes.json(), swRes.json()]);
          const dataset = buildShowDataset({ mods, votes, streamerWeights });
          cachedPayload = { ok: true, dataset };
          cachedAt = Date.now();

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify(cachedPayload));
        } catch (err) {
          console.error('[local-show-data]', err);
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(
            JSON.stringify({
              ok: false,
              error: String(err?.cause?.message || err?.cause?.code || err?.message || err),
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteBase = resolveSiteBase(env);
  return {
    plugins: [react(), localApiPlugin(), localShowDataPlugin(env), ogMetaPlugin(siteBase)],
    server: {
      host: true,
      port: 5173,
      proxy: kickProxy,
    },
    preview: {
      host: true,
      port: 4173,
      proxy: kickProxy,
    },
  };
});
