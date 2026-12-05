import { createHash, timingSafeEqual } from "node:crypto";

const HASH_SALT = "knowlton-portfolio-visit-v1";
const DEDUP_MS = 30 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_PER_VISITOR_DAY = 12;
const MAX_TAGGED = 40;
const MAX_RECENT_KEYS = 500;
const MAX_VISITOR_KEYS = 10000;
const MAX_REF_KEYS = 40;

const ALLOWED_PAGES = new Set([
  "/portfolio/",
  "/portfolio/demo/",
  "/portfolio/demo/intake/",
  "/portfolio/automate/",
  "/portfolio/case-studies/",
  "/portfolio/industries/",
  "/portfolio/industries/veterinary/",
  "/portfolio/industries/dental/",
  "/portfolio/industries/physical-therapy/",
  "/portfolio/industries/chiropractic/",
  "/portfolio/industries/counseling/",
  "/portfolio/industries/property-management/",
  "/portfolio/pricing/",
  "/portfolio/pilot/central-valley/",
]);

const BOT_SNIPPETS = [
  "crawler",
  "spider",
  "slurp",
  "wget",
  "curl/",
  "python-requests",
  "python-urllib",
  "httpclient",
  "headless",
  "phantomjs",
  "selenium",
  "puppeteer",
  "playwright",
  "scrapy",
  "ahrefs",
  "semrush",
  "mj12",
  "dotbot",
  "petalbot",
  "bytespider",
  "gptbot",
  "claudebot",
  "amazonbot",
  "applebot",
  "bingpreview",
  "facebookexternal",
  "slackbot",
  "twitterbot",
  "linkedinbot",
  "whatsapp",
  "telegrambot",
  "discordbot",
  "embedly",
  "pinterestbot",
  "redditbot",
  "lighthouse",
  "pagespeed",
  "gtmetrix",
  "pingdom",
  "uptimerobot",
  "statuscake",
  "feedfetcher",
  "adsbot",
  "yandex",
  "baiduspider",
  "duckduckbot",
  "ia_archiver",
  "screaming frog",
  "siteaudit",
  "zoominfobot",
  "dataforseo",
  "serpstat",
  "go-http-client",
  "java/",
  "libwww",
  "okhttp",
  "axios/",
  "node-fetch",
  "undici",
  "postmanruntime",
  "insomnia",
  "httpie",
  "sqlmap",
  "nikto",
  "masscan",
  "zgrab",
  "urlscan",
  "proofpoint",
  "mimecast",
  "barracuda",
  "safelinks",
  "trendmicro",
  "fireeye",
  "bitdefender",
  "messagelabs",
  "ironport",
];

const BOT_WORD = /\b(?!cubot\b)[a-z]*bots?\b/i;

export function emptyState() {
  return {
    totalHits: 0,
    visitorKeys: [],
    byPage: {},
    byRef: {},
    recentTagged: [],
    recentKeys: [],
  };
}

export function isBotUserAgent(userAgent) {
  if (typeof userAgent !== "string") return true;
  const trimmed = userAgent.trim();
  if (trimmed.length < 12) return true;
  const lower = trimmed.toLowerCase();
  if (BOT_SNIPPETS.some((snippet) => lower.includes(snippet))) return true;
  return BOT_WORD.test(lower);
}

export function normalizePage(input) {
  if (typeof input !== "string") return null;
  let path = input.trim();
  if (!path || path.length > 200) return null;
  if (/[\u0000-\u001f]/.test(path)) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  path = path.split("?")[0].split("#")[0];
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.replace(/\/{2,}/g, "/");
  path = path.replace(/\/index\.html$/i, "/");
  if (!path.endsWith("/")) path = `${path}/`;
  return ALLOWED_PAGES.has(path) ? path : null;
}

export function normalizeRef(input) {
  if (input == null || input === "") return "";
  const value = String(input).trim();
  if (!value) return "";
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/.test(value)) return null;
  return value;
}

export function visitorKey(ip, userAgent) {
  const cleanIp = String(ip || "").slice(0, 80);
  const cleanUa = String(userAgent || "").slice(0, 300);
  return createHash("sha256")
    .update(`${HASH_SALT}|${cleanIp}|${cleanUa}`)
    .digest("hex")
    .slice(0, 32);
}

export function tokensMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  if (!provided || !expected) return false;
  const left = createHash("sha256").update(provided).digest();
  const right = createHash("sha256").update(expected).digest();
  return timingSafeEqual(left, right);
}

export function headerValue(headers, name) {
  if (!headers) return "";
  if (typeof headers.get === "function") return headers.get(name) || "";
  const target = name.toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === target) {
      const value = headers[key];
      if (Array.isArray(value)) return value[0] || "";
      return value == null ? "" : String(value);
    }
  }
  return "";
}

function cleanPlace(value) {
  return String(value || "")
    .replace(/[\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function geoFromObject(geo) {
  if (!geo || typeof geo !== "object") return null;
  const city = cleanPlace(geo.city);
  let state = "";
  if (geo.subdivision && typeof geo.subdivision === "object") {
    state = cleanPlace(geo.subdivision.code || geo.subdivision.name);
  } else if (typeof geo.subdivision === "string") {
    state = cleanPlace(geo.subdivision);
  }
  let country = "";
  if (geo.country && typeof geo.country === "object") {
    country = cleanPlace(geo.country.code || geo.country.name);
  } else if (typeof geo.country === "string") {
    country = cleanPlace(geo.country);
  }
  if (!city && !state && !country) return null;
  return { city, state, country };
}

export function readGeo(context, headers) {
  const fromContext = geoFromObject(context && context.geo);
  if (fromContext) return fromContext;

  const encoded = headerValue(headers, "x-nf-geo");
  if (encoded) {
    try {
      const json = JSON.parse(Buffer.from(encoded, "base64").toString("utf8"));
      const fromHeader = geoFromObject(json);
      if (fromHeader) return fromHeader;
    } catch {
      // Ignore a malformed geo header and fall through.
    }
  }

  return {
    city: cleanPlace(headerValue(headers, "x-city")),
    state: cleanPlace(
      headerValue(headers, "x-subdivision-code") || headerValue(headers, "x-geo-region")
    ),
    country: cleanPlace(headerValue(headers, "x-country")),
  };
}

export function clientAddress(headers) {
  return (
    headerValue(headers, "x-nf-client-connection-ip") ||
    headerValue(headers, "client-ip") ||
    headerValue(headers, "x-forwarded-for").split(",")[0].trim()
  );
}

function cloneState(state) {
  const base = state && typeof state === "object" ? state : {};
  return {
    totalHits: Number.isFinite(base.totalHits) ? base.totalHits : 0,
    visitorKeys: Array.isArray(base.visitorKeys) ? base.visitorKeys.filter((key) => typeof key === "string") : [],
    byPage: base.byPage && typeof base.byPage === "object" ? { ...base.byPage } : {},
    byRef: base.byRef && typeof base.byRef === "object" ? { ...base.byRef } : {},
    recentTagged: Array.isArray(base.recentTagged)
      ? base.recentTagged.map((item) => ({
          page: item.page || "",
          ref: item.ref || "",
          city: item.city || "",
          state: item.state || "",
          country: item.country || "",
          timestamp: item.timestamp || "",
        }))
      : [],
    recentKeys: Array.isArray(base.recentKeys)
      ? base.recentKeys.map((item) => ({
          visitor: item.visitor || "",
          page: item.page || "",
          ref: item.ref || "",
          ts: item.ts || "",
        }))
      : [],
  };
}

export function applyVisit(state, visit, nowMs) {
  const next = cloneState(state);
  const now = Number.isFinite(nowMs) ? nowMs : Date.parse(visit.ts);
  next.recentKeys = next.recentKeys.filter((entry) => {
    const seen = Date.parse(entry.ts);
    return Number.isFinite(seen) && now - seen < DAY_MS && now - seen >= 0;
  });

  const duplicate = next.recentKeys.some((entry) => {
    const seen = Date.parse(entry.ts);
    return (
      entry.visitor === visit.visitor &&
      entry.page === visit.page &&
      entry.ref === visit.ref &&
      now - seen < DEDUP_MS
    );
  });
  if (duplicate) return { state: next, stored: false, reason: "duplicate" };

  const todayCount = next.recentKeys.filter((entry) => entry.visitor === visit.visitor).length;
  if (todayCount >= MAX_PER_VISITOR_DAY) {
    return { state: next, stored: false, reason: "rate" };
  }

  next.totalHits += 1;
  if (!next.visitorKeys.includes(visit.visitor)) {
    next.visitorKeys.push(visit.visitor);
    if (next.visitorKeys.length > MAX_VISITOR_KEYS) {
      next.visitorKeys = next.visitorKeys.slice(-MAX_VISITOR_KEYS);
    }
  }

  next.byPage[visit.page] = (Number(next.byPage[visit.page]) || 0) + 1;

  const refKey = visit.ref || "(none)";
  const knownRefs = Object.keys(next.byRef);
  const bucket =
    !visit.ref || knownRefs.includes(refKey) || knownRefs.length < MAX_REF_KEYS ? refKey : "(other)";
  next.byRef[bucket] = (Number(next.byRef[bucket]) || 0) + 1;

  if (visit.ref) {
    next.recentTagged.unshift({
      page: visit.page,
      ref: visit.ref,
      city: visit.city || "",
      state: visit.state || "",
      country: visit.country || "",
      timestamp: visit.ts,
    });
    next.recentTagged = next.recentTagged.slice(0, MAX_TAGGED);
  }

  next.recentKeys.push({
    visitor: visit.visitor,
    page: visit.page,
    ref: visit.ref,
    ts: visit.ts,
  });
  if (next.recentKeys.length > MAX_RECENT_KEYS) {
    next.recentKeys = next.recentKeys.slice(-MAX_RECENT_KEYS);
  }

  return { state: next, stored: true, reason: "stored" };
}

export function summarize(state) {
  const safe = cloneState(state);
  return {
    totalHits: safe.totalHits,
    uniqueVisitors: safe.visitorKeys.length,
    byPage: safe.byPage,
    byRef: safe.byRef,
    recentTagged: safe.recentTagged.map((item) => ({
      page: item.page,
      ref: item.ref,
      city: item.city,
      state: item.state,
      country: item.country,
      timestamp: item.timestamp,
    })),
  };
}
