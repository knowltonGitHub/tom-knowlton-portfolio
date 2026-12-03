/* Records a page view for cold-email links. Sends only the path and ref tag. */
(function () {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;

  var ref = "";
  try {
    ref = new URLSearchParams(window.location.search).get("ref") || "";
  } catch (error) {
    ref = "";
  }

  var page = window.location.pathname || "/";
  var storageKey = "visit-ping:" + page + ":" + ref;
  try {
    if (window.sessionStorage && sessionStorage.getItem(storageKey)) return;
  } catch (error) {
    storageKey = "";
  }

  var body;
  try {
    body = JSON.stringify({ page: page, ref: ref });
  } catch (error) {
    return;
  }

  fetch("/.netlify/functions/visit-stats", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: body,
    keepalive: true,
    credentials: "same-origin",
  })
    .then(function (response) {
      if (!response || !response.ok || !storageKey) return;
      try {
        sessionStorage.setItem(storageKey, "1");
      } catch (error) {
        /* Session storage can be blocked. The server also de-duplicates. */
      }
    })
    .catch(function () {
      /* Local preview and blocked requests should not affect the page. */
    });
})();
