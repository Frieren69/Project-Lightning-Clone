const fs = require('fs');
const path = require('path');
const { extractArchive, detectArchiveTypeByMagic } = require('./extract-worker');
const { fetchNexusJson } = require('./nexus-api');
const { resolveDownloadTarget } = require('./downloads/managers');

function detectCharset(contentType, buf) {
  const ctMatch = String(contentType || '').match(/charset=([^\s;]+)/i);
  if (ctMatch) return ctMatch[1].replace(/['"]/g, '').toLowerCase();
  const head = buf.subarray(0, 1024).toString('latin1');
  const metaMatch = head.match(/<meta[^>]+charset=["']?([a-z0-9_-]+)/i);
  return metaMatch ? metaMatch[1].toLowerCase() : 'utf-8';
}

async function fetchTextWithCharset(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      Accept: 'application/json, text/html;q=0.9, */*;q=0.8'
    }
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch catalog: HTTP ${response.status}`);
  }
  const contentType = String(response.headers.get('content-type') || '').toLowerCase();
  const buf = Buffer.from(await response.arrayBuffer());
  const charset = detectCharset(contentType, buf);
  const decoderName = charset === 'cp1251' || charset === 'windows-1251' ? 'windows-1251' : 'utf-8';
  let text;
  try {
    text = new TextDecoder(decoderName).decode(buf);
  } catch {
    text = buf.toString('utf8');
  }
  return { contentType, text };
}

function cleanCatalogTitle(rawTitle) {
  return decodeHtmlEntities(rawTitle)
    .replace(/\s+по\s+сети$/i, '')
    .replace(/\s+online$/i, '')
    .trim();
}

function decodeHtmlEntities(str = '') {
  return String(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function resolveCatalogUrl(raw, baseUrl) {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('javascript:')) return '';
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return '';
  }
}

function extractImageFromBlock(block, baseUrl) {
  const imgTagMatch = block.match(/<img\b[^>]*>/i);
  if (!imgTagMatch) return '';
  const tag = imgTagMatch[0];
  const attrOrder = ['data-src', 'data-lazy-src', 'data-original', 'src'];
  for (const attr of attrOrder) {
    const m = tag.match(new RegExp(`\\b${attr}=["']([^"']+)["']`, 'i'));
    if (!m?.[1]) continue;
    const val = m[1].trim();
    if (!val || val.startsWith('data:') || /(?:blank|spacer|placeholder|loading)\.(?:gif|png|svg)/i.test(val)) {
      continue;
    }
    const resolved = resolveCatalogUrl(val, baseUrl);
    if (resolved) return resolved;
  }
  return '';
}

function parseHtmlCatalog(html, baseUrl) {
  const source = String(html || '');
  const blocks = [];
  const articleMatches = source.match(/<article\b[\s\S]*?<\/article>/gi);
  if (articleMatches && articleMatches.length > 0) {
    blocks.push(...articleMatches);
  }
  if (blocks.length < 2) {
    const cardMatches = source.match(/<(?:div|li)\b[^>]*class=["'][^"']*(?:news|post|card|game|item|article)[^"']*["'][^>]*>[\s\S]*?<\/(?:div|li)>/gi);
    if (cardMatches) blocks.push(...cardMatches);
  }
  if (blocks.length < 2) {
    const anchorMatches = source.match(/<a\b[^>]*href=["'][^"']+["'][^>]*>[\s\S]*?<img\b[\s\S]*?<\/a>/gi);
    if (anchorMatches) blocks.push(...anchorMatches);
  }

  const seen = new Set();
  const downloads = [];
  for (const block of blocks) {
    const headerImage = extractImageFromBlock(block, baseUrl);
    const linkMatch = block.match(/<a\b[^>]*href=["']([^"'#][^"']*)["']/i);
    const headingMatch = block.match(/<h[1-4]\b[^>]*>([\s\S]*?)<\/h[1-4]>/i);
    const titleAttrMatch = block.match(/\btitle=["']([^"']+)["']/i);
    const altAttrMatch = block.match(/\balt=["']([^"']+)["']/i);

    const rawTitle = headingMatch?.[1] || titleAttrMatch?.[1] || altAttrMatch?.[1] || '';
    const title = cleanCatalogTitle(rawTitle);
    if (!title || title.length < 2) continue;

    const key = title.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const linkUrl = resolveCatalogUrl(linkMatch?.[1] || '', baseUrl);
    const isArchive = /\.(zip|rar|7z)(\?|$)/i.test(linkUrl);

    downloads.push({
      title,
      'header-image': headerImage,
      uris: isArchive ? [linkUrl] : [],
      pageUrl: linkUrl || ''
    });
  }
  return { downloads };
}

function extractPaginationUrls(html, baseUrl, maxPages = 50) {
  const base = new URL(baseUrl);
  const pathPrefix = base.pathname.replace(/\/+$/, '');
  const matches = [...String(html || '').matchAll(/href=["']([^"']+)["']/gi)];
  let highest = 1;
  let template = null;

  for (const m of matches) {
    const resolved = resolveCatalogUrl(m[1], baseUrl);
    if (!resolved) continue;
    try {
      const u = new URL(resolved);
      if (u.origin !== base.origin) continue;
      const pagePathMatch = u.pathname.match(/^(.*?)\/page\/(\d+)\/?$/i);
      if (pagePathMatch && (!pathPrefix || pagePathMatch[1].startsWith(pathPrefix))) {
        const num = Number(pagePathMatch[2]);
        if (num > highest) {
          highest = num;
          template = (p) => `${u.origin}${pagePathMatch[1]}/page/${p}/`;
        }
      }
      const queryPage = u.searchParams.get('page');
      if (queryPage && /^\d+$/.test(queryPage) && u.pathname === base.pathname) {
        const num = Number(queryPage);
        if (num > highest) {
          highest = num;
          template = (p) => {
            const next = new URL(base.toString());
            next.searchParams.set('page', String(p));
            return next.toString();
          };
        }
      }
    } catch {
      // Ignore malformed URL
    }
  }

  if (!template || highest <= 1) return [];
  const cap = Math.min(highest, maxPages);
  const urls = [];
  for (let p = 2; p <= cap; p += 1) {
    urls.push(template(p));
  }
  return urls;
}

function registrarFixesIPC({ ipcMain, sendProgress, tempDir }) {
  ipcMain.handle('fixes:fetchCatalog', async (_event, { url, firstPageOnly = false } = {}) => {
    if (!url || typeof url !== 'string') {
      throw new Error('Catalog URL is required');
    }
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      throw new Error('Catalog URL must use http or https');
    }
    const { contentType, text } = await fetchTextWithCharset(parsed.toString());
    const trimmed = text.trim();

    if (trimmed.startsWith('{') || trimmed.startsWith('[') || contentType.includes('application/json')) {
      return JSON.parse(text);
    }

    if (trimmed.startsWith('<') || contentType.includes('text/html')) {
      const firstPage = parseHtmlCatalog(text, parsed.toString());
      const extraUrls = extractPaginationUrls(text, parsed.toString(), 50);

      if (firstPageOnly) {
        if (firstPage.downloads.length === 0) {
          throw new Error('Webpage did not return a recognizable game list (it may require browser verification or login)');
        }
        return { downloads: firstPage.downloads, extraUrls };
      }

      const seen = new Set(firstPage.downloads.map((d) => d.title.toLowerCase()));
      const allDownloads = [...firstPage.downloads];
      const BATCH_SIZE = 6;
      for (let i = 0; i < extraUrls.length; i += BATCH_SIZE) {
        const batch = extraUrls.slice(i, i + BATCH_SIZE);
        const results = await Promise.allSettled(
          batch.map(async (pageUrl) => {
            const { text: pageHtml } = await fetchTextWithCharset(pageUrl);
            return parseHtmlCatalog(pageHtml, pageUrl).downloads;
          })
        );
        for (const r of results) {
          if (r.status !== 'fulfilled') continue;
          for (const item of r.value) {
            const key = item.title.toLowerCase();
            if (!seen.has(key)) {
              seen.add(key);
              allDownloads.push(item);
            }
          }
        }
      }

      if (allDownloads.length === 0) {
        throw new Error('Webpage did not return a recognizable game list (it may require browser verification or login)');
      }
      return { downloads: allDownloads };
    }

    throw new Error('Unsupported catalog response format (expected JSON or HTML webpage)');
  });

  ipcMain.handle('fixes:fetchCatalogPages', async (_event, { urls = [] } = {}) => {
    if (!Array.isArray(urls) || urls.length === 0) return { downloads: [] };
    const results = await Promise.allSettled(
      urls.map(async (pageUrl) => {
        const parsed = new URL(pageUrl);
        if (!['http:', 'https:'].includes(parsed.protocol)) return [];
        const { text: pageHtml } = await fetchTextWithCharset(parsed.toString());
        return parseHtmlCatalog(pageHtml, parsed.toString()).downloads;
      })
    );
    const downloads = [];
    for (const r of results) {
      if (r.status === 'fulfilled' && Array.isArray(r.value)) {
        downloads.push(...r.value);
      }
    }
    return { downloads };
  });

  const imageCache = new Map();
  const imageQueue = [];
  let activeImageFetches = 0;
  const MAX_IMAGE_CONCURRENCY = 6;

  function runNextImageTask() {
    if (activeImageFetches >= MAX_IMAGE_CONCURRENCY || imageQueue.length === 0) return;
    const task = imageQueue.shift();
    activeImageFetches += 1;
    task().finally(() => {
      activeImageFetches -= 1;
      runNextImageTask();
    });
  }

  function enqueueImageFetch(fn) {
    return new Promise((resolve, reject) => {
      imageQueue.push(() => fn().then(resolve, reject));
      runNextImageTask();
    });
  }

  ipcMain.handle('fixes:fetchImage', async (_event, { url } = {}) => {
    if (!url || typeof url !== 'string') return null;
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    const target = parsed.toString();
    if (imageCache.has(target)) return imageCache.get(target);

    return enqueueImageFetch(async () => {
      if (imageCache.has(target)) return imageCache.get(target);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const response = await fetch(target, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              Referer: `${parsed.origin}/`,
              Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8'
            }
          });
          if (!response.ok) {
            if (attempt === 0 && (response.status === 429 || response.status >= 500)) {
              await new Promise((r) => setTimeout(r, 500));
              continue;
            }
            return null;
          }
          const mime = (response.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
          const buf = Buffer.from(await response.arrayBuffer());
          if (buf.length === 0) return null;
          const dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
          if (imageCache.size >= 400) {
            const firstKey = imageCache.keys().next().value;
            if (firstKey) imageCache.delete(firstKey);
          }
          imageCache.set(target, dataUrl);
          return dataUrl;
        } catch {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 400));
            continue;
          }
          return null;
        }
      }
      return null;
    });
  });

  ipcMain.handle('fixes:resolveFixPage', async (_event, { pageUrl } = {}) => {
    if (!pageUrl || typeof pageUrl !== 'string') {
      return { uris: [] };
    }
    const parsed = new URL(pageUrl);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { uris: [] };
    }
    const { text } = await fetchTextWithCharset(parsed.toString());
    const matches = [...text.matchAll(/href=["']([^"']+\.(?:zip|rar|7z)(?:\?[^"']*)?)["']/gi)];
    const uris = [...new Set(matches.map((m) => resolveCatalogUrl(m[1], parsed.toString())).filter(Boolean))];
    return { uris };
  });

  ipcMain.handle('fixes:apply', async (_event, { url, appid, destinationDir, password = null } = {}) => {
    let targetUrl = url;
    if (!targetUrl && appid) {
      const metadata = await fetchNexusJson({ action: 'fix', appid: String(appid) });
      targetUrl = metadata?.url || metadata?.downloadUrl || null;
    }
    if (!targetUrl || !destinationDir) {
      throw new Error('Fix archive URL (or appid) and destination directory are required');
    }
    if (!fs.existsSync(destinationDir)) {
      throw new Error(`Destination directory does not exist: ${destinationDir}`);
    }

    fs.mkdirSync(tempDir, { recursive: true });
    const archivePath = path.join(tempDir, `fix-${Date.now()}.bin`);

    sendProgress({ stage: 'downloading', progress: 10 });
    let downloadUrl = targetUrl;
    let downloadHeaders = {};
    if (!/\.(zip|rar|7z)(\?|$)/i.test(targetUrl)) {
      const resolved = await resolveDownloadTarget(targetUrl);
      if (resolved?.directUrl) {
        downloadUrl = resolved.directUrl;
        downloadHeaders = resolved.headers || {};
      }
    }
    const response = await fetch(downloadUrl, { headers: downloadHeaders });
    if (!response.ok) {
      throw new Error(`Failed to download fix: HTTP ${response.status}`);
    }
    const buf = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(archivePath, buf);

    sendProgress({ stage: 'extracting', progress: 65 });
    const kind = detectArchiveTypeByMagic(archivePath);
    if (!['zip', 'rar', '7z'].includes(kind)) {
      fs.unlinkSync(archivePath);
      throw new Error(`Unsupported fix archive format: ${kind}`);
    }

    await extractArchive(archivePath, destinationDir, { password });
    fs.unlinkSync(archivePath);
    sendProgress({ stage: 'completed', progress: 100 });

    return { ok: true, destinationDir, kind };
  });
}

module.exports = {
  registrarFixesIPC
};
