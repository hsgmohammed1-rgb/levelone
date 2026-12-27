import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const kickProxy = {
  '/kick-api': {
    target: 'https://kick.com/api/v2',
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/kick-api/, ''),
    headers: {
      Accept: 'application/json',
      'User-Agent': 'Mozilla/5.0',
    },
  },
};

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
    plugins: [react(), ogMetaPlugin(siteBase)],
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
