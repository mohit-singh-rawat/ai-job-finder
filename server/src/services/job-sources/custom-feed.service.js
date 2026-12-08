// TODO: Implement custom job feeds.
import axios from 'axios';
import dns from 'dns/promises';
import net from 'net';
import { XMLParser } from 'fast-xml-parser';
import { JobSource } from './base.js';
import { requestProvider } from './provider-request.js';

const PRIVATE = /^(10\.|127\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.|::1$|fc|fd|fe80)/i;
const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: true });

function asList(value) { return Array.isArray(value) ? value : value ? [value] : []; }
function asText(value) {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  return String(value?.['#text'] || '').trim();
}

function parseRss(data) {
  const parsed = parser.parse(data);
  const entries = asList(parsed.rss?.channel?.item || parsed.feed?.entry || parsed.channel?.item);
  return entries.map((entry) => {
    const links = asList(entry.link);
    const link = links.find((item) => typeof item === 'string' || item?.['@_rel'] === 'alternate') || links[0];
    return {
      id: asText(entry.guid) || asText(entry.id) || asText(link?.['@_href']) || asText(link),
      title: asText(entry.title),
      location: asText(entry.location) || asText(entry.region) || asText(entry.city),
      description: asText(entry.description) || asText(entry.summary) || asText(entry.encoded) || asText(entry.content),
      url: asText(link?.['@_href']) || asText(link) || asText(entry.guid),
      publishedAt: asText(entry.pubDate) || asText(entry.published) || asText(entry.updated),
      companyName: asText(entry.company) || asText(entry.author?.name),
      workplaceType: asText(entry.workplaceType) || asText(entry.workplace) || asText(entry.mode),
    };
  });
}

// SSRF guard: https only, resolved IP must be public. (Does not fully stop DNS rebinding.)
async function assertPublic(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('Custom feeds must use https');
  const ips = net.isIP(u.hostname) ? [{ address: u.hostname }] : await dns.lookup(u.hostname, { all: true });
  if (ips.some((i) => PRIVATE.test(i.address))) throw new Error('Feed host resolves to a private address');
}

// Supports JSON job arrays and RSS/Atom feeds.
export default class CustomFeedSource extends JobSource {
  provider = 'custom';
  async fetchJobs() {
    await assertPublic(this.source.boardId);
    const { data, headers } = await requestProvider('Custom feed', () => axios.get(this.source.boardId, {
      timeout: 12000,
      maxRedirects: 0,
      maxContentLength: 20 * 1024 * 1024,
      responseType: 'text',
    }));
    const isXml = headers?.['content-type']?.includes('xml') || String(data).trimStart().startsWith('<');
    let payload = data;
    if (isXml) payload = parseRss(String(data));
    else if (typeof payload === 'string') {
      try { payload = JSON.parse(payload); } catch { throw new Error('Custom feed must return valid JSON, RSS, or Atom'); }
    }
    const jobs = Array.isArray(payload) ? payload : payload?.jobs || payload?.results || [];
    if (!Array.isArray(jobs)) throw new Error('Custom feed returned an unsupported data format');
    return jobs.map((job) => this.normalizeJob(job)).filter(Boolean);
  }
  normalizeJob(j) {
    return this.build({
      externalId: j.id,
      title: j.title,
      companyName: j.companyName || j.company?.name,
      location: j.location,
      html: j.description,
      workplaceType: j.workplaceType || j.workplace,
      remoteEligibilityCountries: j.remoteEligibilityCountries,
      worldwideRemote: j.worldwideRemote,
      jobUrl: j.url || j.link,
      applyUrl: j.applyUrl || j.url || j.link,
      publishedAt: j.publishedAt || j.pubDate,
    });
  }
}