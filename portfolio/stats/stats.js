/* Private stats viewer. Reads with x-stats-token. Does not record a visit. */
(function () {
  var TOKEN_KEY = "knowlton-stats-token";
  var ENDPOINT = "/.netlify/functions/visit-stats";
  var PAGE_LABELS = {
    "/portfolio/": "Portfolio",
    "/portfolio/case-studies/": "Case Studies",
    "/portfolio/demo/": "Sample form",
    "/portfolio/demo/intake/": "Intake Demo",
    "/portfolio/automate/": "What I automate",
    "/portfolio/industries/": "Industries",
    "/portfolio/industries/veterinary/": "Veterinary",
    "/portfolio/industries/dental/": "Dental",
    "/portfolio/industries/physical-therapy/": "Physical Therapy",
    "/portfolio/industries/chiropractic/": "Chiropractic",
    "/portfolio/industries/counseling/": "Counseling",
    "/portfolio/industries/property-management/": "Property Management",
    "/portfolio/pricing/": "Pricing",
    "/portfolio/pilot/central-valley/": "Central Valley Pilot"
  };
  var KNOWN_PAGES = [
    "/portfolio/",
    "/portfolio/case-studies/",
    "/portfolio/demo/",
    "/portfolio/demo/intake/",
    "/portfolio/automate/",
    "/portfolio/industries/",
    "/portfolio/industries/veterinary/",
    "/portfolio/industries/dental/",
    "/portfolio/industries/physical-therapy/",
    "/portfolio/industries/chiropractic/",
    "/portfolio/industries/counseling/",
    "/portfolio/industries/property-management/",
    "/portfolio/pricing/",
    "/portfolio/pilot/central-valley/"
  ];

  var gate = document.getElementById("gate");
  var dashboard = document.getElementById("dashboard");
  var form = document.getElementById("token-form");
  var tokenInput = document.getElementById("stats-token");
  var submitButton = document.getElementById("token-submit");
  var gateError = document.getElementById("gate-error");
  var gateLoading = document.getElementById("gate-loading");
  var dashError = document.getElementById("dash-error");
  var dashTitle = document.getElementById("dash-title");
  var storageNote = document.getElementById("storage-note");
  var statsBody = document.getElementById("stats-body");
  var updated = document.getElementById("updated");
  var totalVisits = document.getElementById("total-visits");
  var uniqueVisitors = document.getElementById("unique-visitors");
  var byPage = document.getElementById("by-page");
  var byRef = document.getElementById("by-ref");
  var recent = document.getElementById("recent");
  var refreshButton = document.getElementById("refresh");
  var clearButton = document.getElementById("clear-token");

  var activeToken = "";
  var loading = false;
  var requestSerial = 0;
  var hasStats = false;

  function readToken() {
    try {
      return (localStorage.getItem(TOKEN_KEY) || "").trim();
    } catch (error) {
      return "";
    }
  }

  function writeToken(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
      return true;
    } catch (error) {
      return false;
    }
  }

  function forgetToken() {
    activeToken = "";
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch (error) {
      /* Private mode can block storage. The in-memory copy is already cleared. */
    }
  }

  function setMessage(node, message) {
    if (!message) {
      node.hidden = true;
      node.textContent = "";
      return;
    }
    node.hidden = false;
    node.textContent = message;
  }

  function showGate(message, clearInput) {
    dashboard.hidden = true;
    gate.hidden = false;
    form.hidden = false;
    gateLoading.hidden = true;
    setMessage(gateError, message);
    setMessage(dashError, "");
    tokenInput.setAttribute("aria-invalid", message ? "true" : "false");
    if (clearInput) tokenInput.value = "";
    submitButton.disabled = false;
    submitButton.textContent = "View stats";
  }

  function showDashboard(moveFocus) {
    var wasHidden = dashboard.hidden;
    gate.hidden = true;
    form.hidden = false;
    gateLoading.hidden = true;
    dashboard.hidden = false;
    tokenInput.value = "";
    tokenInput.setAttribute("aria-invalid", "false");
    setMessage(gateError, "");
    if (moveFocus && wasHidden) {
      try {
        dashTitle.focus({ preventScroll: true, focusVisible: false });
      } catch (error) {
        dashTitle.focus();
      }
    }
  }

  function formatWhen(value) {
    var date = value instanceof Date ? value : new Date(value);
    if (!isFinite(date.getTime())) return "Unknown time";
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit"
    }).format(date);
  }

  function formatCount(value) {
    return countOf(value).toLocaleString("en-US");
  }

  function countOf(value) {
    var number = Number(value);
    if (!isFinite(number) || number <= 0) return 0;
    return Math.round(number);
  }

  function pageLabel(path) {
    if (PAGE_LABELS[path]) return PAGE_LABELS[path];
    if (typeof path !== "string" || !path) return "Unknown page";
    return path;
  }

  function refLabel(key) {
    if (!key || key === "(none)") return "Direct / untagged";
    if (key === "(other)") return "Other tags";
    return String(key);
  }

  function placeLabel(item) {
    var city = item && item.city ? String(item.city).trim() : "";
    var state = item && item.state ? String(item.state).trim() : "";
    if (city && state) return city + ", " + state;
    if (city) return city;
    if (state) return state;
    var country = item && item.country ? String(item.country).trim() : "";
    if (country) return country;
    return "Location unavailable";
  }

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderBars(container, rows, emptyText) {
    container.replaceChildren();
    if (!rows.length) {
      container.appendChild(el("p", "empty", emptyText));
      return;
    }
    var max = 0;
    rows.forEach(function (row) {
      if (row.count > max) max = row.count;
    });
    rows.forEach(function (row) {
      var item = el("div", "bar-row");
      var label = el("div", "bar-label");
      label.appendChild(el("span", "bar-name", row.label));
      label.appendChild(el("span", "bar-count", formatCount(row.count)));
      var track = el("div", "bar-track");
      track.setAttribute("aria-hidden", "true");
      var fill = el("div", "bar-fill");
      fill.style.width = (max > 0 ? (row.count / max) * 100 : 0) + "%";
      if (row.count > 0) fill.classList.add("is-present");
      track.appendChild(fill);
      item.appendChild(label);
      item.appendChild(track);
      container.appendChild(item);
    });
  }

  function pageRows(byPageMap) {
    var map = byPageMap && typeof byPageMap === "object" ? byPageMap : {};
    var seen = Object.create(null);
    var rows = KNOWN_PAGES.map(function (path) {
      seen[path] = true;
      return { label: pageLabel(path), count: countOf(map[path]) };
    });
    Object.keys(map).sort().forEach(function (path) {
      if (seen[path]) return;
      rows.push({ label: pageLabel(path), count: countOf(map[path]) });
    });
    return rows;
  }

  function refRows(byRefMap) {
    var map = byRefMap && typeof byRefMap === "object" ? byRefMap : {};
    return Object.keys(map).map(function (key) {
      return { label: refLabel(key), count: countOf(map[key]) };
    }).sort(function (a, b) {
      if (b.count !== a.count) return b.count - a.count;
      return a.label.localeCompare(b.label);
    });
  }

  function renderRecent(items) {
    recent.replaceChildren();
    var list = Array.isArray(items) ? items : [];
    if (!list.length) {
      var emptyCard = el("div", "card empty-card");
      emptyCard.appendChild(el("p", "empty", "No tagged visits yet."));
      recent.appendChild(emptyCard);
      return;
    }
    list.forEach(function (item) {
      var card = el("article", "visit");
      var stamp = item && item.timestamp ? String(item.timestamp) : "";
      var tag = el("h3", "visit-tag", item && item.ref ? String(item.ref) : "Tagged");
      var page = el("p", "visit-page", pageLabel(item && item.page));
      var place = el("p", "visit-place", placeLabel(item));
      var time = document.createElement("time");
      time.className = "visit-time";
      if (stamp) time.setAttribute("datetime", stamp);
      time.textContent = formatWhen(stamp);
      card.appendChild(tag);
      card.appendChild(page);
      card.appendChild(place);
      card.appendChild(time);
      recent.appendChild(card);
    });
  }

  function renderSummary(data, persisted) {
    totalVisits.textContent = formatCount(data && data.totalHits);
    uniqueVisitors.textContent = formatCount(data && data.uniqueVisitors);
    updated.textContent = "Last updated " + formatWhen(new Date());
    renderBars(byPage, pageRows(data && data.byPage), "No page visits yet.");
    renderBars(byRef, refRows(data && data.byRef), "No visits recorded yet.");
    renderRecent(data && data.recentTagged);
    var notes = [];
    if (data && data.storage === "unavailable") {
      notes.push("Visit storage isn't available right now, so these numbers may be empty.");
    }
    if (!persisted) {
      notes.push("This browser blocked saving the token. You can view stats now, and you'll need to enter it again next visit.");
    }
    if (notes.length) {
      storageNote.hidden = false;
      storageNote.textContent = notes.join(" ");
    } else {
      storageNote.hidden = true;
      storageNote.textContent = "";
    }
    statsBody.hidden = false;
    hasStats = true;
  }

  function errorForStatus(status) {
    if (status === 401) return "That token doesn't match. Check it and try again.";
    if (status === 503) return "The stats service returned 503. The stats token isn't configured on the server yet.";
    return "The stats service returned an error (" + status + "). Try again in a moment.";
  }

  function setBusy(isBusy) {
    loading = isBusy;
    submitButton.disabled = isBusy;
    refreshButton.disabled = isBusy;
    submitButton.textContent = isBusy ? "Checking…" : "View stats";
    refreshButton.textContent = isBusy ? "Refreshing…" : "Refresh";
    dashboard.setAttribute("aria-busy", isBusy ? "true" : "false");
  }

  function failLoad(message, fromSignIn, hadDashboard) {
    if (hadDashboard || (!fromSignIn && activeToken)) {
      showDashboard(false);
      setMessage(dashError, message);
      if (!hasStats) statsBody.hidden = true;
      return;
    }
    showGate(message, false);
  }

  async function loadStats(token, fromSignIn) {
    if (!token || loading) return;
    var serial = ++requestSerial;
    var hadDashboard = !dashboard.hidden;
    activeToken = token;
    setBusy(true);
    if (!hadDashboard && !fromSignIn) {
      form.hidden = true;
      gateLoading.hidden = false;
      setMessage(gateError, "");
    }
    try {
      var response = await fetch(ENDPOINT, {
        method: "GET",
        headers: {
          accept: "application/json",
          "x-stats-token": token
        },
        cache: "no-store",
        credentials: "same-origin"
      });
      if (serial !== requestSerial) return;
      if (response.status === 401) {
        forgetToken();
        hasStats = false;
        showGate(errorForStatus(401), !fromSignIn);
        return;
      }
      if (!response.ok) {
        if (fromSignIn) activeToken = "";
        failLoad(errorForStatus(response.status), fromSignIn, hadDashboard);
        return;
      }
      var data = await response.json();
      if (serial !== requestSerial) return;
      if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("bad json");
      }
      var persisted = writeToken(token);
      activeToken = token;
      setMessage(dashError, "");
      renderSummary(data, persisted);
      showDashboard(fromSignIn);
    } catch (error) {
      if (serial !== requestSerial) return;
      if (fromSignIn) activeToken = "";
      failLoad("Couldn't reach the stats service. Check your connection and try again.", fromSignIn, hadDashboard);
    } finally {
      if (serial === requestSerial) setBusy(false);
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var token = tokenInput.value.trim();
    if (!token) {
      showGate("Enter your Stats Token.", false);
      tokenInput.focus();
      return;
    }
    loadStats(token, true);
  });

  refreshButton.addEventListener("click", function () {
    var token = activeToken || readToken();
    if (!token) {
      showGate("Enter your Stats Token.", true);
      tokenInput.focus();
      return;
    }
    loadStats(token, false);
  });

  clearButton.addEventListener("click", function () {
    requestSerial += 1;
    setBusy(false);
    forgetToken();
    hasStats = false;
    tokenInput.value = "";
    showGate("", true);
    tokenInput.focus();
  });

  window.addEventListener("pageshow", function () {
    if (!dashboard.hidden) tokenInput.value = "";
  });

  var saved = readToken();
  if (saved) {
    loadStats(saved, false);
  } else {
    showGate("", false);
  }
})();
