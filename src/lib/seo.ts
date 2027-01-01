import { PUBLIC_SITE_URL } from './bangladesh';
import type { BlogPostMeta } from './blogApi';

const DEFAULT_TITLE = 'প্রজ্ঞাচর্চা · বিসিএস ও সরকারি চাকরি প্রস্তুতি | BCS MCQ';
const DEFAULT_DESCRIPTION =
  'প্রজ্ঞাচর্চা (Proggachorcha) — বিসিএস প্রিলিমিনারি ও সরকারি চাকরির প্রস্তুতির জন্য BCS MCQ প্রশ্নব্যাংক, মডেল টেস্ট, লাইভ কনটেস্ট, ব্যাখ্যাসহ সমাধান ও PDF নোট।';
const DEFAULT_OG_IMAGE = `${PUBLIC_SITE_URL}icon-512.png`;

const BLOG_FEED_TITLE = 'ব্লগ ও প্রস্তুতি গাইড · প্রজ্ঞাচর্চা | BCS MCQ';
const BLOG_FEED_DESCRIPTION =
  'বিসিএস প্রিলিমিনারি, ব্যাংক ও সরকারি চাকরির প্রস্তুতি কৌশল, সাম্প্রতিক তথ্য, পরীক্ষার নোটিশ ও বিষয়ভিত্তিক বিশ্লেষণ পড়ুন প্রজ্ঞাচর্চা ব্লগে।';

const DYNAMIC_JSONLD_ID = 'prg-dynamic-jsonld';

export function stripMarkdownForSeo(input: string, maxLen = 158): string {
  const cleaned = String(input || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/^[-*+]\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxLen) return cleaned;
  const slice = cleaned.slice(0, maxLen - 1);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace > maxLen * 0.6 ? slice.slice(0, lastSpace) : slice;
  return `${trimmed.trimEnd()}…`;
}

function setMetaByName(name: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setMetaByProperty(property: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLMetaElement>(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('property', property);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', url);
}

function setDynamicJsonLd(payload: Record<string, unknown> | null): void {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById(DYNAMIC_JSONLD_ID);
  if (!payload) {
    existing?.remove();
    return;
  }
  let script = existing as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = DYNAMIC_JSONLD_ID;
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

function resolveHttpsImage(url?: string): string {
  const candidate = String(url || '').trim();
  if (candidate.startsWith('https://')) return candidate;
  return DEFAULT_OG_IMAGE;
}

export function applyDefaultSeo(): void {
  if (typeof document === 'undefined') return;
  document.title = DEFAULT_TITLE;
  setMetaByName('description', DEFAULT_DESCRIPTION);
  setMetaByProperty('og:type', 'website');
  setMetaByProperty('og:url', PUBLIC_SITE_URL);
  setMetaByProperty('og:title', DEFAULT_TITLE);
  setMetaByProperty('og:description', DEFAULT_DESCRIPTION);
  setMetaByProperty('og:image', DEFAULT_OG_IMAGE);
  setMetaByName('twitter:title', DEFAULT_TITLE);
  setMetaByName('twitter:description', DEFAULT_DESCRIPTION);
  setMetaByName('twitter:image', DEFAULT_OG_IMAGE);
  setCanonical(PUBLIC_SITE_URL);
  setDynamicJsonLd(null);
}

export function applyBlogFeedSeo(): void {
  if (typeof document === 'undefined') return;
  const blogUrl = `${PUBLIC_SITE_URL}?tab=blog`;
  document.title = BLOG_FEED_TITLE;
  setMetaByName('description', BLOG_FEED_DESCRIPTION);
  setMetaByProperty('og:type', 'website');
  setMetaByProperty('og:url', blogUrl);
  setMetaByProperty('og:title', BLOG_FEED_TITLE);
  setMetaByProperty('og:description', BLOG_FEED_DESCRIPTION);
  setMetaByProperty('og:image', DEFAULT_OG_IMAGE);
  setMetaByName('twitter:title', BLOG_FEED_TITLE);
  setMetaByName('twitter:description', BLOG_FEED_DESCRIPTION);
  setMetaByName('twitter:image', DEFAULT_OG_IMAGE);
  setCanonical(blogUrl);
  setDynamicJsonLd({
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'প্রজ্ঞাচর্চা ব্লগ',
    description: BLOG_FEED_DESCRIPTION,
    url: blogUrl,
    inLanguage: 'bn',
    publisher: {
      '@type': 'Organization',
      name: 'প্রজ্ঞাচর্চা (Proggachorcha)',
      url: PUBLIC_SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: DEFAULT_OG_IMAGE,
      },
    },
  });
}

export function applyBlogPostSeo(post: BlogPostMeta, fullBody?: string): void {
  if (typeof document === 'undefined') return;
  const slugOrId = (post.slug || post.id || '').trim();
  const postUrl = `${PUBLIC_SITE_URL}?post=${encodeURIComponent(slugOrId)}`;
  const rawTitle = (post.title || 'ব্লগ পোস্ট').trim();
  const pageTitle = `${rawTitle} | প্রজ্ঞাচর্চা ব্লগ`;
  const description =
    stripMarkdownForSeo(post.excerpt || fullBody || '') || BLOG_FEED_DESCRIPTION;
  const ogImage = resolveHttpsImage(post.coverUrl);
  const publishedIso = post.publishedAtMs
    ? new Date(post.publishedAtMs).toISOString()
    : post.createdAtMs
      ? new Date(post.createdAtMs).toISOString()
      : undefined;
  const modifiedIso = post.updatedAtMs
    ? new Date(post.updatedAtMs).toISOString()
    : publishedIso;

  document.title = pageTitle;
  setMetaByName('description', description);
  setMetaByProperty('og:type', 'article');
  setMetaByProperty('og:url', postUrl);
  setMetaByProperty('og:title', pageTitle);
  setMetaByProperty('og:description', description);
  setMetaByProperty('og:image', ogImage);
  setMetaByName('twitter:title', pageTitle);
  setMetaByName('twitter:description', description);
  setMetaByName('twitter:image', ogImage);
  setCanonical(postUrl);

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: rawTitle.slice(0, 110),
    description,
    url: postUrl,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': postUrl,
    },
    image: ogImage,
    inLanguage: 'bn',
    articleSection: post.category || 'বিসিএস গাইড',
    author: {
      '@type': 'Organization',
      name: 'প্রজ্ঞাচর্চা (Proggachorcha)',
      url: PUBLIC_SITE_URL,
    },
    publisher: {
      '@type': 'Organization',
      name: 'প্রজ্ঞাচর্চা (Proggachorcha)',
      url: PUBLIC_SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: DEFAULT_OG_IMAGE,
      },
    },
  };
  if (publishedIso) schema.datePublished = publishedIso;
  if (modifiedIso) schema.dateModified = modifiedIso;
  if (post.status === 'published') {
    setDynamicJsonLd(schema);
  } else {
    setDynamicJsonLd(null);
  }
}
