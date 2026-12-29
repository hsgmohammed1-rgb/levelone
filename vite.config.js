import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { extractXProfileData } from './api/extract-x.js';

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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteBase = resolveSiteBase(env);
  return {
    plugins: [react(), localApiPlugin(), ogMetaPlugin(siteBase)],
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
