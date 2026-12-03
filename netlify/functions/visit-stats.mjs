import { getStore } from "@netlify/blobs";
import {
  applyVisit,
  clientAddress,
  emptyState,
  headerValue,
  isBotUserAgent,
  normalizePage,
  normalizeRef,
  readGeo,
  summarize,
  tokensMatch,
  visitorKey,
} from "../lib/visit-logic.mjs";

const STATE_KEY = "summary";
const MAX_BODY = 2000;

function json(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}

function empty(status) {
  return new Response(null, {
    status,
    headers: { "cache-control": "no-store" },
  });
}

export async function openStore() {
  try {
    const store = getStore("visit-stats");
    if (!store || typeof store.getWithMetadata !== "function" || typeof store.setJSON !== "function") {
      return null;
    }
    await store.get(STATE_KEY, { type: "json", consistency: "strong" });
    return store;
  } catch {
    return null;
  }
}

async function readState(store) {
  const entry = await store.getWithMetadata(STATE_KEY, {
    type: "json",
    consistency: "strong",
  });
  if (!entry || !entry.data || typeof entry.data !== "object") {
    return { state: emptyState(), etag: null };
  }
  return { state: entry.data, etag: entry.etag || null };
}

async function writeState(store, state, etag) {
  const options = etag ? { onlyIfMatch: etag } : { onlyIfNew: true };
  await store.setJSON(STATE_KEY, state, options);
}

function requestUrl(req) {
  try {
    return new URL(req.url);
  } catch {
    return new URL(req.url, "https://tom-knowlton-portfolio.netlify.app");
  }
}

function expectedToken() {
  return (process.env.STATS_TOKEN || "").trim();
}

function providedToken(req, url) {
  const headerToken = headerValue(req.headers, "x-stats-token").trim();
  if (headerToken) return headerToken;
  const authorization = headerValue(req.headers, "authorization");
  if (authorization.toLowerCase().startsWith("bearer ")) return authorization.slice(7).trim();
  return (url.searchParams.get("token") || "").trim();
}

async function readSummary(loadStore) {
  const expected = expectedToken();
  if (!expected) return json(503, { error: "stats token is not configured" });

  const store = await loadStore();
  if (!store) return json(200, { ...summarize(emptyState()), storage: "unavailable" });

  try {
    const { state } = await readState(store);
    return json(200, summarize(state));
  } catch {
    return json(200, { ...summarize(emptyState()), storage: "unavailable" });
  }
}

async function recordVisit(req, context, loadStore) {
  let text = "";
  try {
    text = await req.text();
  } catch {
    return json(400, { error: "invalid payload" });
  }
  if (text.length > MAX_BODY) return json(413, { error: "payload too large" });

  let payload;
  try {
    payload = text ? JSON.parse(text) : {};
  } catch {
    return json(400, { error: "invalid payload" });
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return json(400, { error: "invalid payload" });
  }

  const page = normalizePage(payload.page);
  const ref = normalizeRef(payload.ref);
  if (!page || ref == null) return json(400, { error: "invalid payload" });

  const userAgent = headerValue(req.headers, "user-agent");
  if (isBotUserAgent(userAgent)) return empty(204);

  const store = await loadStore();
  if (!store) return json(200, { ok: true, stored: false, storage: "unavailable" });

  const geo = readGeo(context, req.headers);
  const visit = {
    page,
    ref,
    ts: new Date().toISOString(),
    city: geo.city,
    state: geo.state,
    country: geo.country,
    visitor: visitorKey(clientAddress(req.headers), userAgent),
  };

  try {
    let { state, etag } = await readState(store);
    let result = applyVisit(state, visit, Date.now());
    if (!result.stored) return json(200, { ok: true, stored: false });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await writeState(store, result.state, etag);
        return json(200, { ok: true, stored: true });
      } catch {
        const reloaded = await readState(store);
        state = reloaded.state;
        etag = reloaded.etag;
        result = applyVisit(state, visit, Date.now());
        if (!result.stored) return json(200, { ok: true, stored: false });
      }
    }
  } catch {
    return json(200, { ok: true, stored: false, storage: "unavailable" });
  }

  return json(200, { ok: true, stored: false, storage: "unavailable" });
}

export async function handleVisitRequest(req, context = {}, deps = {}) {
  const loadStore = deps.loadStore || openStore;
  const method = (req.method || "GET").toUpperCase();

  if (method === "OPTIONS") return empty(204);
  if (method === "GET") {
    const url = requestUrl(req);
    const expected = expectedToken();
    if (!expected) return json(503, { error: "stats token is not configured" });
    if (!tokensMatch(providedToken(req, url), expected)) return json(401, { error: "unauthorized" });
    return readSummary(loadStore);
  }
  if (method === "POST") return recordVisit(req, context, loadStore);
  return json(405, { error: "method not allowed" });
}

export default async (req, context) => {
  try {
    return await handleVisitRequest(req, context);
  } catch {
    return json(500, { error: "unavailable" });
  }
};
