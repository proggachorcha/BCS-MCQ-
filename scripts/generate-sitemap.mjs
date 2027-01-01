import fs from 'node:fs';
import path from 'node:path';

export const PUBLIC_SITE_URL = 'https://proggachorcha.github.io/BCS-MCQ-/';

function xmlEscape(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function toDateOnly(isoStr) {
  if (!isoStr || typeof isoStr !== 'string') return '';
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(isoStr.trim());
  return m ? m[1] : '';
}

function loadFirebaseConfig() {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    return {
      projectId: String(parsed.projectId || '').trim(),
      firestoreDatabaseId: String(parsed.firestoreDatabaseId || '(default)').trim() || '(default)',
    };
  } catch {
    return { projectId: '', firestoreDatabaseId: '(default)' };
  }
}

export async function fetchPublishedPostsForSitemap() {
  const cfg = loadFirebaseConfig();
  if (!cfg.projectId) return [];

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:runQuery`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'blogPosts' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'status' },
              op: 'EQUAL',
              value: { stringValue: 'published' },
            },
          },
          limit: 200,
        },
      }),
    });
    if (!res.ok) return [];
    const rows = await res.json();
    if (!Array.isArray(rows)) return [];

    const posts = [];
    for (const row of rows) {
      const doc = row?.document;
      if (!doc?.name || !doc?.fields) continue;
      const docId = String(doc.name).split('/').pop() || '';
      const f = doc.fields;
      const slug = String(f.slug?.stringValue || '').trim() || docId;
      if (!slug || !/^[a-zA-Z0-9_-]{1,120}$/.test(slug)) continue;
      const lastmod =
        toDateOnly(f.updatedAt?.timestampValue) ||
        toDateOnly(f.publishedAt?.timestampValue) ||
        toDateOnly(f.createdAt?.timestampValue);
      posts.push({ slug, lastmod });
    }
    posts.sort((a, b) => (b.lastmod || '').localeCompare(a.lastmod || ''));
    return posts;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

export function buildSitemapXml(posts) {
  const staticUrls = [
    { loc: PUBLIC_SITE_URL, changefreq: 'daily', priority: '1.0' },
    { loc: `${PUBLIC_SITE_URL}?tab=blog`, changefreq: 'daily', priority: '0.9' },
    { loc: `${PUBLIC_SITE_URL}?tab=contest`, changefreq: 'weekly', priority: '0.8' },
    { loc: `${PUBLIC_SITE_URL}?tab=store`, changefreq: 'weekly', priority: '0.7' },
  ];

  const entries = staticUrls.map(
    (u) => `  <url>
    <loc>${xmlEscape(u.loc)}</loc>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`,
  );

  const seen = new Set();
  for (const post of posts) {
    if (!post.slug || seen.has(post.slug)) continue;
    seen.add(post.slug);
    const loc = `${PUBLIC_SITE_URL}?post=${encodeURIComponent(post.slug)}`;
    const lastmodTag = post.lastmod ? `\n    <lastmod>${xmlEscape(post.lastmod)}</lastmod>` : '';
    entries.push(
      `  <url>
    <loc>${xmlEscape(loc)}</loc>${lastmodTag}
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`,
    );
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`;
}

export async function writeSitemapToFile(targetPath) {
  const posts = await fetchPublishedPostsForSitemap();
  if (posts.length === 0 && fs.existsSync(targetPath)) {
    return { written: false, count: 0 };
  }
  const xml = buildSitemapXml(posts);
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.writeFileSync(targetPath, xml, 'utf8');
  return { written: true, count: posts.length };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const targets = [
    path.resolve(process.cwd(), 'public/sitemap.xml'),
    ...(fs.existsSync(path.resolve(process.cwd(), 'dist'))
      ? [path.resolve(process.cwd(), 'dist/sitemap.xml')]
      : []),
  ];
  for (const t of targets) {
    const res = await writeSitemapToFile(t);
    console.log(`sitemap -> ${path.relative(process.cwd(), t)} (${res.count} published blog posts)`);
  }
}
