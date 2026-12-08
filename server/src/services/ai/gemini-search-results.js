import { z } from 'zod';
import { safeUrl } from '../../utils/text.js';

const responseSchema = z.object({
  items: z.array(z.object({
    title: z.string().trim().min(1).max(200),
    company: z.string().trim().min(1).max(200),
    location: z.string().trim().max(200).default('Not specified'),
    workplaceType: z.enum(['Remote', 'Hybrid', 'Onsite', 'Unknown']).default('Unknown'),
    summary: z.string().trim().max(1000).default(''),
    postedAt: z.string().trim().max(100).default(''),
    requiredSkills: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    preferredSkills: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
    sourceUrl: z.string().trim().min(1).max(2000),
  })).max(8),
});

function extractJson(text) {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('Gemini returned no JSON job results');
  return JSON.parse(cleaned.slice(start, end + 1));
}

export function parseGroundedJobs(text, sources) {
  const citations = [...new Map(sources
    .map((source) => source.type === 'url_citation'
      ? { web: { uri: source.url, title: source.title } }
      : source)
    .filter((chunk) => chunk.web?.uri)
    .map((chunk) => {
      const url = safeUrl(chunk.web.uri);
      return url ? [url, { url, title: chunk.web.title || url }] : null;
    })
    .filter(Boolean))].map(([, citation]) => citation);
  if (!citations.length) throw new Error('Google Search returned no verifiable source links');

  const allowedSources = new Set(citations.map((citation) => citation.url));
  const parsed = responseSchema.parse(extractJson(text));
  const items = parsed.items.flatMap((item) => {
    const sourceUrl = safeUrl(item.sourceUrl);
    if (!sourceUrl || !allowedSources.has(sourceUrl)) return [];
    const citation = citations.find((entry) => entry.url === sourceUrl);
    return [{ ...item, sourceUrl, sourceTitle: citation.title }];
  });
  return { items, citations };
}
