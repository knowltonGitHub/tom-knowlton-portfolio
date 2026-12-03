import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { handleVisitRequest } from "../netlify/functions/visit-stats.mjs";
import {
  applyVisit,
  emptyState,
  isBotUserAgent,
  normalizePage,
  normalizeRef,
  readGeo,
  summarize,
  tokensMatch,
  visitorKey,
} from "../netlify/lib/visit-logic.mjs";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const CUBOT =
  "Mozilla/5.0 (Linux; Android 10; CUBOT NOTE 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/88.0.4324.181 Mobile Safari/537.36";

function memoryStore(initial = null) {
  let data = initial ? structuredClone(initial) : null;
  let etag = data ? '"1"' : null;
  let writes = 0;
  return {
    get writes() {
      return writes;
    },
    async get() {
      return data ? structuredClone(data) : null;
    },
    async getWithMetadata() {
      if (!data) return null;
      return { data: structuredClone(data), etag };
    },
    async setJSON(_key, value, options = {}) {
      if (options.onlyIfNew && data) {
        throw new Error("blob already exists");
      }
      if (options.onlyIfMatch && options.onlyIfMatch !== etag) {
        throw new Error("etag mismatch");
      }
      data = structuredClone(value);
      const current = Number(String(etag || "0").replaceAll('"', "")) || 0;
      etag = `"${current + 1}"`;
      writes += 1;
      return { modified: true, etag };
    },
  };
}

function post(body, { ua = CHROME, ip = "203.0.113.10", geo } = {}) {
  return new Request("https://tom-knowlton-portfolio.netlify.app/.netlify/functions/visit-stats", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": ua,
      "x-nf-client-connection-ip": ip,
    },
    body: JSON.stringify(body),
  });
}

describe("visit filters", () => {
  it("accepts browsers and filters crawlers, including a Cubot phone", () => {
    assert.equal(isBotUserAgent(CHROME), false);
    assert.equal(isBotUserAgent(CUBOT), false);
    assert.equal(isBotUserAgent(""), true);
    assert.equal(isBotUserAgent("short"), true);
    assert.equal(isBotUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"), true);
    assert.equal(isBotUserAgent("curl/8.4.0"), true);
    assert.equal(isBotUserAgent(`${CHROME} HeadlessChrome`), true);
  });

  it("keeps only the three public pages and campaign-style ref tags", () => {
    assert.equal(normalizePage("/portfolio"), "/portfolio/");
    assert.equal(normalizePage("/portfolio/index.html"), "/portfolio/");
    assert.equal(normalizePage("/portfolio/demo/intake/"), "/portfolio/demo/intake/");
    assert.equal(normalizePage("/portfolio/demo/intake/index.html"), "/portfolio/demo/intake/");
    assert.equal(normalizePage("/portfolio/case-studies"), "/portfolio/case-studies/");
    assert.equal(normalizePage("https://example.com/portfolio/case-studies/?ref=cvpm"), "/portfolio/case-studies/");
    assert.equal(normalizePage("/portfolio/demo/intake/secret"), null);
    assert.equal(normalizePage("/etc/passwd"), null);

    assert.equal(normalizeRef(""), "");
    assert.equal(normalizeRef(null), "");
    assert.equal(normalizeRef("cvpm"), "cvpm");
    assert.equal(normalizeRef("ca-batch"), "ca-batch");
    assert.equal(normalizeRef("../etc"), null);
    assert.equal(normalizeRef("has space"), null);
  });
});

describe("visit log", () => {
  it("counts hits, uniques, pages, and ref tags without exposing the visitor key", () => {
    const first = applyVisit(emptyState(), {
      page: "/portfolio/",
      ref: "cvpm",
      ts: "2026-12-03T18:00:00.000Z",
      city: "Lehi",
      state: "UT",
      country: "US",
      visitor: "hash-one",
    }, Date.parse("2026-12-03T18:00:00.000Z"));
    assert.equal(first.stored, true);

    const duplicate = applyVisit(first.state, {
      page: "/portfolio/",
      ref: "cvpm",
      ts: "2026-12-03T18:10:00.000Z",
      city: "Lehi",
      state: "UT",
      country: "US",
      visitor: "hash-one",
    }, Date.parse("2026-12-03T18:10:00.000Z"));
    assert.equal(duplicate.stored, false);

    const secondPage = applyVisit(first.state, {
      page: "/portfolio/case-studies/",
      ref: "ca-batch",
      ts: "2026-12-03T18:20:00.000Z",
      city: "Provo",
      state: "UT",
      country: "US",
      visitor: "hash-two",
    }, Date.parse("2026-12-03T18:20:00.000Z"));

    const untagged = applyVisit(secondPage.state, {
      page: "/portfolio/demo/intake/",
      ref: "",
      ts: "2026-12-03T18:30:00.000Z",
      city: "",
      state: "",
      country: "",
      visitor: "hash-two",
    }, Date.parse("2026-12-03T18:30:00.000Z"));

    const summary = summarize(untagged.state);
    assert.equal(summary.totalHits, 3);
    assert.equal(summary.uniqueVisitors, 2);
    assert.deepEqual(summary.byPage, {
      "/portfolio/": 1,
      "/portfolio/case-studies/": 1,
      "/portfolio/demo/intake/": 1,
    });
    assert.deepEqual(summary.byRef, {
      cvpm: 1,
      "ca-batch": 1,
      "(none)": 1,
    });
    assert.equal(summary.recentTagged.length, 2);
    assert.deepEqual(summary.recentTagged[0], {
      page: "/portfolio/case-studies/",
      ref: "ca-batch",
      city: "Provo",
      state: "UT",
      country: "US",
      timestamp: "2026-12-03T18:20:00.000Z",
    });
    assert.equal(JSON.stringify(summary).includes("hash-one"), false);
    assert.equal(JSON.stringify(summary).includes("hash-two"), false);
  });

  it("stops one visitor from minting unlimited ref tags", () => {
    let state = emptyState();
    const start = Date.parse("2026-12-03T12:00:00.000Z");
    for (let index = 0; index < 12; index += 1) {
      const result = applyVisit(state, {
        page: "/portfolio/",
        ref: `tag-${index}`,
        ts: new Date(start + index * 60000).toISOString(),
        city: "Lehi",
        state: "UT",
        country: "US",
        visitor: "same-person",
      }, start + index * 60000);
      assert.equal(result.stored, true);
      state = result.state;
    }
    const blocked = applyVisit(state, {
      page: "/portfolio/",
      ref: "tag-extra",
      ts: "2026-12-03T12:30:00.000Z",
      city: "Lehi",
      state: "UT",
      country: "US",
      visitor: "same-person",
    }, Date.parse("2026-12-03T12:30:00.000Z"));
    assert.equal(blocked.stored, false);
    assert.equal(blocked.reason, "rate");
  });
});

describe("geo and visitor key", () => {
  it("reads Netlify context geo, then the x-nf-geo header", () => {
    assert.deepEqual(
      readGeo({
        geo: {
          city: "Lehi",
          country: { code: "US", name: "United States" },
          subdivision: { code: "UT", name: "Utah" },
        },
      }, {}),
      { city: "Lehi", state: "UT", country: "US" }
    );

    const encoded = Buffer.from(JSON.stringify({
      city: "Salt Lake City",
      country: { code: "US" },
      subdivision: { name: "Utah" },
    })).toString("base64");
    assert.deepEqual(readGeo({}, { "x-nf-geo": encoded }), {
      city: "Salt Lake City",
      state: "Utah",
      country: "US",
    });
  });

  it("hashes a stable visitor key that is not the raw address", () => {
    const first = visitorKey("203.0.113.8", CHROME);
    const second = visitorKey("203.0.113.8", CHROME);
    const other = visitorKey("203.0.113.9", CHROME);
    assert.equal(first, second);
    assert.notEqual(first, other);
    assert.equal(first.includes("203.0.113.8"), false);
    assert.equal(first.length, 32);
    assert.equal(tokensMatch("correct-token", "correct-token"), true);
    assert.equal(tokensMatch("correct-token", "other-token"), false);
    assert.equal(tokensMatch("", "correct-token"), false);
  });
});

describe("visit-stats endpoint", () => {
  it("stores a browser ping and returns a private summary", async () => {
    const previous = process.env.STATS_TOKEN;
    process.env.STATS_TOKEN = "correct-token";
    const store = memoryStore();
    try {
      const denied = await handleVisitRequest(
        new Request("https://example.netlify.app/.netlify/functions/visit-stats?token=wrong"),
        {},
        { loadStore: async () => store }
      );
      assert.equal(denied.status, 401);

      const recorded = await handleVisitRequest(
        post({ page: "/portfolio/case-studies/index.html", ref: "cvpm" }, {
          geo: undefined,
        }),
        {
          geo: {
            city: "Lehi",
            country: { code: "US", name: "United States" },
            subdivision: { code: "UT", name: "Utah" },
          },
        },
        { loadStore: async () => store }
      );
      assert.equal(recorded.status, 200);
      assert.deepEqual(await recorded.json(), { ok: true, stored: true });

      const again = await handleVisitRequest(
        post({ page: "/portfolio/case-studies/", ref: "cvpm" }),
        { geo: { city: "Lehi", country: { code: "US" }, subdivision: { code: "UT" } } },
        { loadStore: async () => store }
      );
      assert.deepEqual(await again.json(), { ok: true, stored: false });
      assert.equal(store.writes, 1);

      const summaryResponse = await handleVisitRequest(
        new Request("https://example.netlify.app/.netlify/functions/visit-stats?token=correct-token"),
        {},
        { loadStore: async () => store }
      );
      assert.equal(summaryResponse.status, 200);
      const summary = await summaryResponse.json();
      assert.equal(summary.totalHits, 1);
      assert.equal(summary.uniqueVisitors, 1);
      assert.equal(summary.byPage["/portfolio/case-studies/"], 1);
      assert.equal(summary.byRef.cvpm, 1);
      assert.equal(summary.recentTagged[0].city, "Lehi");
      assert.equal(summary.recentTagged[0].state, "UT");
      assert.equal(summary.recentTagged[0].ref, "cvpm");
      assert.equal(typeof summary.recentTagged[0].timestamp, "string");
      assert.equal(Object.hasOwn(summary, "visitorKeys"), false);
    } finally {
      if (previous === undefined) delete process.env.STATS_TOKEN;
      else process.env.STATS_TOKEN = previous;
    }
  });

  it("drops crawlers and keeps working when Blobs is unavailable", async () => {
    const previous = process.env.STATS_TOKEN;
    delete process.env.STATS_TOKEN;
    let opened = false;
    try {
      const unconfigured = await handleVisitRequest(
        new Request("https://example.netlify.app/.netlify/functions/visit-stats?token=anything"),
        {},
        { loadStore: async () => null }
      );
      assert.equal(unconfigured.status, 503);

      process.env.STATS_TOKEN = "correct-token";
      const bot = await handleVisitRequest(
        post({ page: "/portfolio/", ref: "cvpm" }, { ua: "Mozilla/5.0 (compatible; Googlebot/2.1)" }),
        {},
        {
          loadStore: async () => {
            opened = true;
            return memoryStore();
          },
        }
      );
      assert.equal(bot.status, 204);
      assert.equal(opened, false);

      const offline = await handleVisitRequest(
        post({ page: "/portfolio/", ref: "ca-batch" }),
        {},
        { loadStore: async () => null }
      );
      assert.equal(offline.status, 200);
      assert.deepEqual(await offline.json(), { ok: true, stored: false, storage: "unavailable" });

      const emptySummary = await handleVisitRequest(
        new Request("https://example.netlify.app/.netlify/functions/visit-stats", {
          headers: { "x-stats-token": "correct-token" },
        }),
        {},
        { loadStore: async () => null }
      );
      const body = await emptySummary.json();
      assert.equal(body.totalHits, 0);
      assert.equal(body.uniqueVisitors, 0);
      assert.deepEqual(body.recentTagged, []);
      assert.equal(body.storage, "unavailable");
    } finally {
      if (previous === undefined) delete process.env.STATS_TOKEN;
      else process.env.STATS_TOKEN = previous;
    }
  });
});

describe("pages", () => {
  const root = new URL("../", import.meta.url);

  it("publishes the case studies and wires the beacon without a public counter", () => {
    const studies = readFileSync(new URL("portfolio/case-studies/index.html", root), "utf8");
    const portfolio = readFileSync(new URL("portfolio/index.html", root), "utf8");
    const intake = readFileSync(new URL("portfolio/demo/intake/index.html", root), "utf8");
    const beacon = readFileSync(new URL("portfolio/assets/js/visit-beacon.js", root), "utf8");

    for (const sentence of [
      "Tom Knowlton – Selected Case Studies",
      "Open the sample online intake form",
      "Nothing entered in the demo is sent or saved.",
      "How I help small offices",
      "A free written outline of how the form would work for your office",
      "Letters that go out on their own (Buyers Fund)",
      "Reporting accuracy improved by 80%.",
      "One change, updated everywhere (DealerSocket)",
      "Built with C#, ASP.NET Web Forms, HTML, JavaScript, and CSS.",
      "A simpler, faster way to request software builds (Novell)",
      "Accuracy and speed improved by 85%.",
      "The system was submitted for a patent.",
    ]) {
      assert.equal(studies.includes(sentence), true, sentence);
    }

    assert.match(studies, /href="\.\.\/"/);
    assert.match(studies, /href="\.\.\/demo\/intake\/"/);
    assert.match(studies, /visit-beacon\.js/);
    assert.match(portfolio, /href="case-studies\/"/);
    assert.match(portfolio, /visit-beacon\.js/);
    assert.match(intake, /case-studies\//);
    assert.match(intake, /visit-beacon\.js/);
    assert.equal(studies.includes("visitor-count"), false);
    assert.equal(portfolio.includes("visitor-count"), false);
    assert.equal(intake.includes("visitor-count"), false);
    assert.match(beacon, /\/\.netlify\/functions\/visit-stats/);
    assert.match(beacon, /page: page, ref: ref/);
    assert.equal(beacon.includes("visitor-count"), false);
  });

  it("keeps the stats dashboard private, unlisted, and off the visit beacon", () => {
    const stats = readFileSync(new URL("portfolio/stats/index.html", root), "utf8");
    const script = readFileSync(new URL("portfolio/stats/stats.js", root), "utf8");
    const studies = readFileSync(new URL("portfolio/case-studies/index.html", root), "utf8");
    const portfolio = readFileSync(new URL("portfolio/index.html", root), "utf8");
    const intake = readFileSync(new URL("portfolio/demo/intake/index.html", root), "utf8");
    const config = readFileSync(new URL("netlify.toml", root), "utf8");

    assert.match(stats, /<meta\s+name="robots"\s+content="noindex,\s*nofollow"\s*>/);
    assert.equal(stats.includes("visit-beacon"), false);
    assert.match(stats, /type="password"/);
    assert.match(stats, />Refresh</);
    assert.match(stats, />Clear token</);
    assert.match(stats, /Total Visits/);
    assert.match(stats, /Unique Visitors/);
    assert.match(stats, /By cold-email tag/);
    assert.match(stats, /Recent tagged visits/);
    assert.match(script, /x-stats-token/);
    assert.match(script, /localStorage/);
    assert.match(script, /\/\.netlify\/functions\/visit-stats/);
    assert.match(script, /Direct \/ untagged/);
    assert.match(script, /"Portfolio"/);
    assert.match(script, /"Case Studies"/);
    assert.match(script, /"Intake Demo"/);
    assert.equal(script.includes('method: "POST"'), false);
    assert.equal(/href\s*=\s*["'][^"']*stats\/?/i.test(portfolio), false);
    assert.equal(/href\s*=\s*["'][^"']*stats\/?/i.test(studies), false);
    assert.equal(/href\s*=\s*["'][^"']*stats\/?/i.test(intake), false);
    assert.match(config, /\/portfolio\/stats/);
    assert.match(config, /noindex, nofollow/);
  });
});
