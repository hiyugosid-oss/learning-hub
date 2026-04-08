import { jstSyllabus as localSyllabus } from './jstSyllabus';

const CONTENT_SOURCE_CONFIG_KEY = 'jst-content-source-config-v1';
const CONTENT_CACHE_KEY = 'jst-content-cache-v2';
const SUMMARY_CACHE_KEY = 'jst-topic-summary-cache-v1';

const termReplacements = [
  [/\bmitochondria\b/gi, 'energy makers in cells'],
  [/\bnucleus\b/gi, 'control center of the cell'],
  [/\bchloroplast\b/gi, 'part of the plant cell that makes food'],
  [/\bphotosynthesis\b/gi, 'the process plants use to make food using sunlight'],
  [/\brespiration\b/gi, 'the process of releasing energy from food'],
  [/\bhormone\b/gi, 'chemical messenger'],
  [/\benzyme\b/gi, 'helper protein that speeds up a reaction'],
  [/\bion\b/gi, 'charged particle'],
  [/\batom\b/gi, 'small unit of matter'],
  [/\bcompound\b/gi, 'substance made from two or more elements'],
  [/\bdominant\b/gi, 'stronger trait'],
  [/\brecessive\b/gi, 'weaker trait'],
  [/\bvalence\b/gi, 'outer shell'],
  [/\bmetabolism\b/gi, 'all the chemical work happening in the body'],
  [/\bcapillaries\b/gi, 'tiny blood vessels'],
  [/\bmembrane\b/gi, 'thin protective layer'],
  [/\bperiodic table\b/gi, 'chart of all elements'],
  [/\bneutralization\b/gi, 'acid and base cancelling each other out'],
  [/\boxidation\b/gi, 'loss of electrons'],
  [/\breduction\b/gi, 'gain of electrons'],
];

function readCachedJson(key) {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeCachedJson(key, value) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore cache write failures
  }
}

function readSourceConfig() {
  try {
    if (typeof window === 'undefined') return {};
    const raw = window.localStorage.getItem(CONTENT_SOURCE_CONFIG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeSourceConfig(config) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(CONTENT_SOURCE_CONFIG_KEY, JSON.stringify(config || {}));
  } catch {
    // ignore config write failures
  }
}

export function getStoredContentSourceConfig() {
  const config = readSourceConfig();
  return {
    githubUrl: String(config.githubUrl || import.meta.env.VITE_GITHUB_CONTENT_URL || '').trim(),
    apiUrl: String(config.apiUrl || import.meta.env.VITE_API_CONTENT_URL || '').trim(),
    cmsUrl: String(config.cmsUrl || import.meta.env.VITE_CMS_CONTENT_URL || '').trim(),
    legacyUrl: String(config.legacyUrl || import.meta.env.VITE_CONTENT_URL || '').trim(),
  };
}

export function saveContentSourceConfig(nextConfig) {
  const current = getStoredContentSourceConfig();
  const merged = {
    githubUrl: String(nextConfig?.githubUrl ?? current.githubUrl ?? '').trim(),
    apiUrl: String(nextConfig?.apiUrl ?? current.apiUrl ?? '').trim(),
    cmsUrl: String(nextConfig?.cmsUrl ?? current.cmsUrl ?? '').trim(),
    legacyUrl: String(nextConfig?.legacyUrl ?? current.legacyUrl ?? '').trim(),
  };

  writeSourceConfig(merged);
  return merged;
}

export function clearContentSourceConfig() {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.removeItem(CONTENT_SOURCE_CONFIG_KEY);
  } catch {
    // ignore config removal failures
  }
}

function normalizeSubjectRecord(subjectKey, subjectValue) {
  if (!subjectValue || typeof subjectValue !== 'object') return null;
  if (!Array.isArray(subjectValue.notes) || !Array.isArray(subjectValue.mcqs)) return null;

  const normalizedNotes = subjectValue.notes
    .filter((note) => note && typeof note === 'object')
    .map((note) => ({
      topic: String(note.topic || note.title || 'Untitled Topic'),
      points: Array.isArray(note.points)
        ? note.points.map((point) => String(point))
        : Array.isArray(note.bullets)
          ? note.bullets.map((point) => String(point))
          : [],
    }))
    .filter((note) => note.topic && note.points.length);

  const normalizedMcqs = subjectValue.mcqs
    .filter((item) => item && typeof item === 'object')
    .map((item) => ({
      q: String(item.q || item.question || ''),
      opts: Array.isArray(item.opts)
        ? item.opts.map((option) => String(option))
        : Array.isArray(item.options)
          ? item.options.map((option) => String(option))
          : [],
      ans: Number.isInteger(item.ans) ? item.ans : Number.isInteger(item.answerIndex) ? item.answerIndex : 0,
    }))
    .filter((item) => item.q && item.opts.length >= 2);

  if (!normalizedNotes.length || !normalizedMcqs.length) return null;

  return {
    key: String(subjectValue.key || subjectValue.slug || subjectKey),
    label: String(subjectValue.label || subjectValue.title || subjectKey),
    emoji: String(subjectValue.emoji || '📘'),
    notes: normalizedNotes,
    mcqs: normalizedMcqs,
  };
}

function normalizeContentDataset(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (Array.isArray(raw)) {
    const arrayDataset = {};
    raw.forEach((subjectValue, index) => {
      const subjectKey = String(subjectValue?.key || subjectValue?.slug || subjectValue?.id || `subject-${index}`);
      const normalized = normalizeSubjectRecord(subjectKey, subjectValue);
      if (normalized) {
        arrayDataset[subjectKey] = normalized;
      }
    });
    return Object.keys(arrayDataset).length ? arrayDataset : null;
  }

  if (raw.data) {
    const nested = normalizeContentDataset(raw.data);
    if (nested) return nested;
  }

  if (raw.payload) {
    const nested = normalizeContentDataset(raw.payload);
    if (nested) return nested;
  }

  if (raw.content) {
    const nested = normalizeContentDataset(raw.content);
    if (nested) return nested;
  }

  if (raw.syllabus) {
    const nested = normalizeContentDataset(raw.syllabus);
    if (nested) return nested;
  }

  if (raw.result) {
    const nested = normalizeContentDataset(raw.result);
    if (nested) return nested;
  }

  if (Array.isArray(raw.subjects)) {
    const nested = normalizeContentDataset(raw.subjects);
    if (nested) return nested;
  }

  const normalized = {};
  for (const [subjectKey, subjectValue] of Object.entries(raw)) {
    const subjectData = normalizeSubjectRecord(subjectKey, subjectValue);
    if (subjectData) {
      normalized[subjectKey] = subjectData;
    }
  }

  return Object.keys(normalized).length ? normalized : null;
}

async function fetchJson(url) {
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Failed to load content from ${url}: ${response.status}`);
  return response.json();
}

function getSourceEndpoints() {
  const config = getStoredContentSourceConfig();
  return [
    { type: 'github', label: 'GitHub JSON', url: config.githubUrl },
    { type: 'api', label: 'REST API', url: config.apiUrl },
    { type: 'cms', label: 'CMS', url: config.cmsUrl },
    { type: 'legacy', label: 'Legacy Content URL', url: config.legacyUrl },
  ].filter((entry) => entry.url);
}

function simplifyText(text) {
  let result = String(text || '').trim();

  for (const [pattern, replacement] of termReplacements) {
    result = result.replace(pattern, replacement);
  }

  result = result
    .replace(/\s+/g, ' ')
    .replace(/([.!?])\s*/g, '$1 ')
    .replace(/\s,\s/g, ', ')
    .trim();

  if (!result) return '';

  const sentences = result
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .map((sentence) => (sentence.length > 140 ? sentence.replace(/, /g, ', ') : sentence));

  return sentences.join(' ');
}

async function fetchWikipediaSummary(query) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
  const searchResponse = await fetch(searchUrl, { cache: 'no-store' });
  if (!searchResponse.ok) throw new Error('Wikipedia search failed');

  const searchData = await searchResponse.json();
  const topResult = searchData?.query?.search?.[0];
  if (!topResult?.title) throw new Error('No Wikipedia result');

  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topResult.title)}`;
  const summaryResponse = await fetch(summaryUrl, { cache: 'no-store' });
  if (!summaryResponse.ok) throw new Error('Wikipedia summary failed');

  const summaryData = await summaryResponse.json();
  return {
    title: summaryData.title || topResult.title,
    summary: summaryData.extract || summaryData.description || '',
    source: summaryData?.content_urls?.desktop?.page || summaryUrl,
  };
}

function readCachedContent() {
  const cached = readCachedJson(CONTENT_CACHE_KEY);
  if (!cached) return null;

  if (cached.data) {
    const normalized = normalizeContentDataset(cached.data);
    if (normalized) {
      return { data: normalized, source: cached.source || 'cache', sourceLabel: cached.sourceLabel || 'Cached content' };
    }
  }

  const legacyNormalized = normalizeContentDataset(cached);
  if (legacyNormalized) {
    return { data: legacyNormalized, source: 'cache', sourceLabel: 'Cached content' };
  }

  return null;
}

export async function loadSyllabusContent() {
  const endpoints = getSourceEndpoints();

  for (const endpoint of endpoints) {
    try {
      const raw = await fetchJson(endpoint.url);
      const normalized = normalizeContentDataset(raw);
      if (!normalized) throw new Error(`Unsupported payload from ${endpoint.label}`);

      writeCachedJson(CONTENT_CACHE_KEY, {
        source: endpoint.type,
        sourceLabel: endpoint.label,
        data: normalized,
      });

      return { data: normalized, source: endpoint.type, sourceLabel: endpoint.label };
    } catch {
      // try next source
    }
  }

  const cached = readCachedContent();
  if (cached) return cached;

  return { data: localSyllabus, source: 'local', sourceLabel: 'Built-in content' };
}

export async function getTopicExplainer(subjectLabel, topic, fallbackPoints = []) {
  const cacheKey = `${subjectLabel}::${topic}`.toLowerCase();
  const cached = readCachedJson(SUMMARY_CACHE_KEY) || {};
  if (cached[cacheKey]) return cached[cacheKey];

  let summary = '';
  let source = 'local';

  try {
    const wiki = await fetchWikipediaSummary(`${subjectLabel} ${topic}`);
    summary = wiki.summary;
    source = wiki.source;
  } catch {
    const fallbackText = fallbackPoints.slice(0, 3).join(' ');
    summary = fallbackText;
  }

  const simplified = simplifyText(summary || fallbackPoints.slice(0, 3).join(' '));
  const payload = {
    summary,
    simplified,
    source,
    fetchedAt: Date.now(),
  };

  cached[cacheKey] = payload;
  writeCachedJson(SUMMARY_CACHE_KEY, cached);

  return payload;
}

export function simplifyLocalText(text) {
  return simplifyText(text);
}
