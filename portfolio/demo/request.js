/* Demo only. This file never sends, stores, or transmits answers. */
(function () {
  "use strict";

  var STATES = [
    ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"],
    ["CA", "California"], ["CO", "Colorado"], ["CT", "Connecticut"], ["DE", "Delaware"],
    ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"], ["HI", "Hawaii"],
    ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"],
    ["KS", "Kansas"], ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"],
    ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"], ["MN", "Minnesota"],
    ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"],
    ["NV", "Nevada"], ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"],
    ["NY", "New York"], ["NC", "North Carolina"], ["ND", "North Dakota"], ["OH", "Ohio"],
    ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"],
    ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"],
    ["UT", "Utah"], ["VT", "Vermont"], ["VA", "Virginia"], ["WA", "Washington"],
    ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"]
  ];

  var STEPS = [
    { id: "step-request", label: "Request" },
    { id: "step-about", label: "About you" },
    { id: "step-details", label: "Details" },
    { id: "step-file", label: "File" },
    { id: "step-sign", label: "Signature" },
    { id: "step-review", label: "Review" }
  ];

  var ROUTES = {
    client: "Email the person who welcomes new clients, and add the name to the list the business already keeps.",
    quote: "Email the person who writes quotes, with the description and any file attached.",
    schedule: "Email the person who handles the calendar, with the requested date and time.",
    question: "Email the person who answers customers, with the question in the message."
  };

  var step = 0;
  var fileRecord = null;

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        if (key === "class") node.className = attrs[key];
        else node.setAttribute(key, attrs[key]);
      });
    }
    var list = Array.isArray(children) ? children : [children];
    list.forEach(function (child) {
      if (child == null || child === false || child === "") return;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return node;
  }

  function valueOf(id) {
    var node = document.getElementById(id);
    return node ? node.value.trim() : "";
  }

  function radioValue(name) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? node.value : "";
  }

  function radioSummary(name) {
    var node = document.querySelector('input[name="' + name + '"]:checked');
    return node ? (node.getAttribute("data-summary") || node.value) : "";
  }

  function selectText(id) {
    var node = document.getElementById(id);
    if (!node || !node.value) return "";
    return node.options[node.selectedIndex].text;
  }

  function isHidden(id) {
    var node = document.getElementById(id);
    return !node || Boolean(node.closest("[hidden]"));
  }

  function startOfToday() {
    var now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  function isoDate(date) {
    var month = String(date.getMonth() + 1).padStart(2, "0");
    var day = String(date.getDate()).padStart(2, "0");
    return date.getFullYear() + "-" + month + "-" + day;
  }

  function parseISODate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    var parts = value.split("-").map(Number);
    var date = new Date(parts[0], parts[1] - 1, parts[2]);
    if (date.getFullYear() !== parts[0] || date.getMonth() !== parts[1] - 1 || date.getDate() !== parts[2]) return null;
    return date;
  }

  function formatLong(value) {
    var date = parseISODate(value);
    if (!date) return value || "";
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function expectedName() {
    return (valueOf("first-name") + " " + valueOf("last-name")).replace(/\s+/g, " ").trim();
  }

  function signaturesMatch() {
    var typed = valueOf("signature").replace(/\s+/g, " ");
    var expected = expectedName();
    return expected.length > 0 && typed.toLowerCase() === expected.toLowerCase();
  }

  function personNameProblem(value) {
    var cleaned = value.trim().replace(/\s+/g, " ");
    if (cleaned.length < 2) return "short";
    if (!/^[A-Za-z][A-Za-z .'\u2019-]*$/.test(cleaned)) return "chars";
    if ((cleaned.match(/[A-Za-z]/g) || []).length < 2) return "short";
    return "";
  }

  function digits(value) {
    return (value || "").replace(/\D/g, "");
  }

  function formatBytes(size) {
    if (size < 1024) return size + " B";
    if (size < 1024 * 1024) return Math.max(1, Math.round(size / 1024)) + " KB";
    return (size / (1024 * 1024)).toFixed(1) + " MB";
  }

  function fileProblem(file) {
    var name = (file.name || "").toLowerCase();
    var okType = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"].indexOf(file.type) !== -1;
    var okExt = /\.(jpe?g|png|webp|gif|pdf)$/.test(name);
    if (!okType && !okExt) return "Use a JPG, PNG, WEBP, GIF, or PDF.";
    if (!file.size) return "That file is empty.";
    if (file.size > 5 * 1024 * 1024) return "That file is larger than 5 MB. Choose a smaller one.";
    return "";
  }

  function isImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf("image/") === 0) return true;
    return /\.(jpe?g|png|webp|gif)$/i.test(file.name || "");
  }

  function demoReference() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = "REQ-";
    var i;
    if (window.crypto && crypto.getRandomValues) {
      var bytes = new Uint32Array(4);
      crypto.getRandomValues(bytes);
      for (i = 0; i < bytes.length; i += 1) out += alphabet[bytes[i] % alphabet.length];
      return out;
    }
    for (i = 0; i < 4; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  function fillStates() {
    var select = document.getElementById("state");
    var first = document.createElement("option");
    first.value = "";
    first.textContent = "Choose one";
    select.append(first);
    STATES.forEach(function (pair) {
      var option = document.createElement("option");
      option.value = pair[0];
      option.textContent = pair[1];
      select.append(option);
    });
  }

  function setDateLimits() {
    var today = startOfToday();
    var max = new Date(today);
    max.setFullYear(max.getFullYear() + 1);
    ["start-date", "deadline-date", "schedule-date", "answer-date"].forEach(function (id) {
      var node = document.getElementById(id);
      node.min = isoDate(today);
      node.max = isoDate(max);
    });
    document.getElementById("sign-date").textContent = today.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  function showBlock(id, visible) {
    document.getElementById(id).hidden = !visible;
  }

  function syncAll() {
    var who = radioValue("who");
    var need = radioValue("need");
    showBlock("company-fields", who === "business");
    showBlock("panel-client", need === "client");
    showBlock("panel-quote", need === "quote");
    showBlock("panel-schedule", need === "schedule");
    showBlock("panel-question", need === "question");
    showBlock("before-fields", need === "client" && radioValue("before") === "yes");
    showBlock("deadline-fields", need === "quote" && radioValue("deadline") === "yes");
    showBlock("address-fields", need === "schedule" && radioValue("place") === "address");
    showBlock("urgent-fields", need === "question" && radioValue("urgent") === "yes");
    showBlock("attach-fields", radioValue("attach") === "yes");
    var context = document.getElementById("details-context");
    var names = {
      client: "becoming a client",
      quote: "a quote",
      schedule: "scheduling something",
      question: "a question"
    };
    context.textContent = names[need] || "the request you chose";
    syncSignatureHint();
  }

  function syncSignatureHint() {
    var expected = expectedName();
    document.getElementById("signature-hint").textContent = expected
      ? "Type " + expected + ", the same way you entered it."
      : "Type your first and last name, the same way you entered them.";
  }

  function clearFieldError(id) {
    var msg = document.getElementById(id + "-error");
    if (msg) {
      msg.hidden = true;
      msg.textContent = "";
    }
    var field = document.getElementById(id);
    if (field) field.removeAttribute("aria-invalid");
  }

  function clearErrors() {
    var summary = document.getElementById("error-summary");
    summary.hidden = true;
    summary.querySelector("ul").replaceChildren();
    Array.prototype.forEach.call(document.querySelectorAll(".field-error"), function (node) {
      node.hidden = true;
      node.textContent = "";
    });
    Array.prototype.forEach.call(document.querySelectorAll("[aria-invalid='true']"), function (node) {
      node.removeAttribute("aria-invalid");
    });
  }

  function showErrors(errors) {
    clearErrors();
    if (!errors.length) return false;
    var summary = document.getElementById("error-summary");
    var list = summary.querySelector("ul");
    errors.forEach(function (err) {
      var msg = document.getElementById(err.id + "-error");
      if (msg) {
        msg.hidden = false;
        msg.textContent = err.message;
      }
      var field = document.getElementById(err.id);
      if (field) field.setAttribute("aria-invalid", "true");
      var link = el("a", { href: "#" + (err.focus || err.id) }, err.message);
      link.addEventListener("click", function (event) {
        event.preventDefault();
        var target = document.getElementById(err.focus || err.id);
        if (!target) return;
        target.focus();
        target.scrollIntoView({ block: "center" });
      });
      list.append(el("li", null, link));
    });
    summary.hidden = false;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start" });
    return true;
  }

  function requireName(errors, id, emptyMessage) {
    if (isHidden(id)) return;
    var problem = personNameProblem(valueOf(id));
    if (problem === "chars") errors.push({ id: id, message: "Use letters only." });
    else if (problem) errors.push({ id: id, message: emptyMessage });
  }

  function requireText(errors, id, message, min) {
    if (isHidden(id)) return;
    if (valueOf(id).length < (min || 1)) errors.push({ id: id, message: message });
  }

  function requireSelect(errors, id, message) {
    if (isHidden(id)) return;
    if (!document.getElementById(id).value) errors.push({ id: id, message: message });
  }

  function requireRadio(errors, name, id, message, focus) {
    var fieldset = document.getElementById(id);
    if (!fieldset || fieldset.closest("[hidden]")) return;
    if (!radioValue(name)) errors.push({ id: id, message: message, focus: focus });
  }

  function requireCheck(errors, id, message) {
    var node = document.getElementById(id);
    if (!node || node.closest("[hidden]")) return;
    if (!node.checked) errors.push({ id: id, message: message });
  }

  function requirePhone(errors, id) {
    if (isHidden(id)) return;
    if (digits(valueOf(id)).length < 10) {
      errors.push({ id: id, message: "Enter a phone number with at least 10 digits." });
    }
  }

  function requireEmail(errors, id) {
    if (isHidden(id)) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valueOf(id))) {
      errors.push({ id: id, message: "Enter an email address like name@example.com." });
    }
  }

  function requireZip(errors, id) {
    if (isHidden(id)) return;
    if (!/^\d{5}(-\d{4})?$/.test(valueOf(id))) {
      errors.push({ id: id, message: "Enter a 5-digit ZIP code." });
    }
  }

  function requireFutureDate(errors, id, message) {
    if (isHidden(id)) return;
    var date = parseISODate(valueOf(id));
    if (!date) {
      errors.push({ id: id, message: message });
      return;
    }
    if (date < startOfToday()) errors.push({ id: id, message: "Choose today or a later date." });
  }

  function validateRequest() {
    var errors = [];
    requireRadio(errors, "who", "who", "Choose who this request is for.", "who-me");
    requireRadio(errors, "need", "need", "Choose what you need.", "need-client");
    return errors;
  }

  function validateAbout() {
    var errors = [];
    requireName(errors, "first-name", "Enter a first name.");
    requireName(errors, "last-name", "Enter a last name.");
    requireEmail(errors, "email");
    requirePhone(errors, "phone");
    requireText(errors, "company-name", "Enter the company name.", 2);
    return errors;
  }

  function validateDetails() {
    var errors = [];
    var need = radioValue("need");
    if (!need) {
      errors.push({ id: "details-context", message: "Go back and choose what you need." });
      return errors;
    }
    if (need === "client") {
      requireText(errors, "help-with", "Say what you need help with.", 10);
      requireRadio(errors, "before", "before", "Choose yes or no.", "before-yes");
      requireText(errors, "before-note", "Say what we should already know.", 2);
      requireFutureDate(errors, "start-date", "Choose a date to start.");
    } else if (need === "quote") {
      requireText(errors, "quote-work", "Describe the work.", 10);
      requireRadio(errors, "deadline", "deadline", "Choose yes or no.", "deadline-yes");
      requireFutureDate(errors, "deadline-date", "Choose the date you need it by.");
    } else if (need === "schedule") {
      requireText(errors, "schedule-what", "Say what to schedule.", 2);
      requireFutureDate(errors, "schedule-date", "Choose a preferred date.");
      requireRadio(errors, "schedule-time", "schedule-time", "Choose a time of day.", "time-morning");
      requireRadio(errors, "place", "place", "Choose where this should happen.", "place-business");
      requireText(errors, "address", "Enter a street address.", 4);
      requireText(errors, "city", "Enter a city.", 2);
      requireSelect(errors, "state", "Choose a state.");
      requireZip(errors, "zip");
    } else if (need === "question") {
      requireText(errors, "question-text", "Enter your question.", 10);
      requireRadio(errors, "urgent", "urgent", "Choose yes or no.", "urgent-yes");
      requireFutureDate(errors, "answer-date", "Choose the date you need an answer.");
    }
    return errors;
  }

  function validateFile() {
    var errors = [];
    requireRadio(errors, "attach", "attach", "Choose whether you have a file.", "attach-yes");
    if (radioValue("attach") === "yes") {
      if (!fileRecord) errors.push({ id: "request-file", message: "Attach a file, or use the sample file." });
      requireText(errors, "file-note", "Say what the file is.", 2);
    }
    return errors;
  }

  function validateSign() {
    var errors = [];
    requireCheck(errors, "agree-ok", "Confirm that you agree.");
    if (!isHidden("signature") && !signaturesMatch()) {
      var expected = expectedName();
      errors.push({
        id: "signature",
        message: expected
          ? "Type your name exactly as " + expected + "."
          : "Enter your first and last name on the About you step, then type that same name here."
      });
    }
    requireCheck(errors, "signature-intent", "Confirm that your typed name is your electronic signature.");
    return errors;
  }

  function validateStep(index) {
    if (index === 0) return validateRequest();
    if (index === 1) return validateAbout();
    if (index === 2) return validateDetails();
    if (index === 3) return validateFile();
    if (index === 4) return validateSign();
    return [];
  }

  function updateChrome() {
    var status = document.getElementById("step-status");
    status.textContent = "Step " + (step + 1) + " of " + STEPS.length + ": " + STEPS[step].label;
    Array.prototype.forEach.call(document.querySelectorAll("#progress li"), function (item, index) {
      item.classList.toggle("is-current", index === step);
      item.classList.toggle("is-complete", index < step);
      var button = item.querySelector("button");
      button.disabled = index > step;
      if (index === step) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    document.getElementById("back").hidden = step === 0;
    var next = document.getElementById("next");
    if (step === STEPS.length - 1) next.textContent = "Finish request";
    else if (step === STEPS.length - 2) next.textContent = "Review request";
    else next.textContent = "Continue";
    document.getElementById("reassure").textContent = step === STEPS.length - 1
      ? "Finishing stays on this page. Nothing is saved or sent."
      : "Your answers stay in this browser tab.";
  }

  function showStep(next, options) {
    options = options || {};
    step = next;
    STEPS.forEach(function (item, index) {
      document.getElementById(item.id).hidden = index !== step;
    });
    clearErrors();
    syncAll();
    updateChrome();
    if (step === STEPS.length - 1) renderReview();
    if (options.focus === false) return;
    var heading = document.querySelector("#" + STEPS[step].id + " h2");
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  }

  function reviewSection(title, stepIndex, rows, extras) {
    var button = el("button", { type: "button", class: "text-btn", "aria-label": "Edit " + title }, "Edit");
    button.addEventListener("click", function () { showStep(stepIndex); });
    var block = el("section", { class: "review-block" }, [
      el("div", { class: "review-head" }, [el("h3", null, title), button])
    ]);
    var list = el("dl");
    rows.forEach(function (row) {
      if (!row[1]) return;
      list.append(el("dt", null, row[0]), el("dd", null, row[1]));
    });
    block.append(list);
    (extras || []).forEach(function (node) { block.append(node); });
    return block;
  }

  function filePreviewNode() {
    if (!fileRecord) return null;
    var meta = fileRecord.file.name + ", " + formatBytes(fileRecord.file.size);
    if (isImageFile(fileRecord.file) && fileRecord.url) {
      return el("div", { class: "review-file" }, [
        el("img", { src: fileRecord.url, alt: "Preview of the file selected on this device" }),
        el("p", { class: "file-meta" }, meta)
      ]);
    }
    return el("p", { class: "file-meta" }, meta + ". Not uploaded.");
  }

  function renderReview() {
    var root = document.getElementById("review-body");
    var need = radioValue("need");
    root.replaceChildren();
    var requestRows = [
      ["Who it's for", radioSummary("who")],
      ["Request", radioSummary("need")]
    ];
    root.append(reviewSection("Request", 0, requestRows));

    var about = [
      ["Name", expectedName()],
      ["Email", valueOf("email")],
      ["Phone", valueOf("phone")]
    ];
    if (radioValue("who") === "business") about.push(["Company", valueOf("company-name")]);
    root.append(reviewSection("About you", 1, about));

    var details = [];
    if (need === "client") {
      details.push(["Help with", valueOf("help-with")]);
      details.push(["Worked with the business before", radioSummary("before")]);
      if (radioValue("before") === "yes") details.push(["Already on file", valueOf("before-note")]);
      details.push(["Start", formatLong(valueOf("start-date"))]);
    } else if (need === "quote") {
      details.push(["Work", valueOf("quote-work")]);
      details.push(["Has a deadline", radioSummary("deadline")]);
      if (radioValue("deadline") === "yes") details.push(["Needed by", formatLong(valueOf("deadline-date"))]);
    } else if (need === "schedule") {
      details.push(["What", valueOf("schedule-what")]);
      details.push(["Date", formatLong(valueOf("schedule-date"))]);
      details.push(["Time of day", radioSummary("schedule-time")]);
      details.push(["Where", radioSummary("place")]);
      if (radioValue("place") === "address") {
        details.push(["Address", [valueOf("address"), valueOf("city"), selectText("state"), valueOf("zip")].filter(Boolean).join(", ")]);
      }
    } else if (need === "question") {
      details.push(["Question", valueOf("question-text")]);
      details.push(["Needs an answer by a date", radioSummary("urgent")]);
      if (radioValue("urgent") === "yes") details.push(["Answer by", formatLong(valueOf("answer-date"))]);
    }
    root.append(reviewSection("Details", 2, details));

    var fileRows = [["File", radioSummary("attach")]];
    if (radioValue("attach") === "yes") fileRows.push(["What it is", valueOf("file-note")]);
    var preview = radioValue("attach") === "yes" ? filePreviewNode() : null;
    root.append(reviewSection("File", 3, fileRows, preview ? [preview] : []));

    root.append(reviewSection("Signature", 4, [
      ["Agreed", document.getElementById("agree-ok").checked ? "Yes" : ""],
      ["Signed name", valueOf("signature")],
      ["Date", document.getElementById("sign-date").textContent]
    ]));
  }

  function clearFile() {
    if (fileRecord && fileRecord.url) URL.revokeObjectURL(fileRecord.url);
    fileRecord = null;
    document.getElementById("file-preview").hidden = true;
    document.getElementById("file-preview-img").removeAttribute("src");
    document.getElementById("file-preview-meta").textContent = "";
    document.getElementById("request-file").value = "";
  }

  function showPreview(file) {
    var preview = document.getElementById("file-preview");
    var img = document.getElementById("file-preview-img");
    var meta = document.getElementById("file-preview-meta");
    var text = file.name + ", " + formatBytes(file.size);
    if (isImageFile(file) && fileRecord && fileRecord.url) {
      img.hidden = false;
      img.src = fileRecord.url;
      img.alt = "Preview of the file selected on this device";
      meta.textContent = text;
    } else {
      img.hidden = true;
      img.removeAttribute("src");
      meta.textContent = text + ". This PDF stays in the browser. It is not uploaded.";
    }
    preview.hidden = false;
  }

  function remember(file) {
    if (fileRecord && fileRecord.url) URL.revokeObjectURL(fileRecord.url);
    var url = isImageFile(file) ? URL.createObjectURL(file) : "";
    fileRecord = { file: file, url: url };
    clearFieldError("request-file");
    showPreview(file);
  }

  function onFile(input) {
    var file = input.files && input.files[0];
    if (!file) {
      clearFile();
      return;
    }
    var problem = fileProblem(file);
    if (problem) {
      clearFile();
      var msg = document.getElementById("request-file-error");
      msg.hidden = false;
      msg.textContent = problem;
      input.setAttribute("aria-invalid", "true");
      return;
    }
    remember(file);
  }

  function drawSample() {
    var canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 360;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#e7eef6";
    ctx.fillRect(0, 0, 640, 360);
    ctx.fillStyle = "#1f2c6c";
    ctx.fillRect(0, 0, 640, 72);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 28px sans-serif";
    ctx.fillText("Sample Company", 32, 46);
    ctx.fillStyle = "#43485c";
    ctx.font = "400 20px sans-serif";
    ctx.fillText("Sample file for this demo.", 32, 130);
    ctx.fillText("It is not a real document.", 32, 166);
    ctx.fillStyle = "#636a82";
    ctx.font = "400 16px sans-serif";
    ctx.fillText("Nothing on this page is saved or sent.", 32, 210);
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error("sample"));
          return;
        }
        resolve(new File([blob], "sample-file.png", { type: "image/png" }));
      }, "image/png");
    });
  }

  function useSample() {
    var button = document.getElementById("sample-file");
    var input = document.getElementById("request-file");
    button.disabled = true;
    drawSample().then(function (file) {
      try {
        var transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
      } catch (error) {
        /* Preview still works if the file input cannot be assigned. */
      }
      remember(file);
    }).catch(function () {
      var msg = document.getElementById("request-file-error");
      msg.hidden = false;
      msg.textContent = "The sample file could not be created in this browser. You can attach a JPG, PNG, or PDF instead.";
    }).then(function () {
      button.disabled = false;
    });
  }

  function finish() {
    var need = radioValue("need");
    var name = expectedName() || "This person";
    var recap = {
      client: name + " asked to become a client.",
      quote: name + " asked for a quote.",
      schedule: name + " asked to schedule something" + (valueOf("schedule-date") ? " on " + formatLong(valueOf("schedule-date")) : "") + ".",
      question: name + " sent a question."
    };
    document.getElementById("done-recap").textContent = recap[need] || (name + " finished the request.");
    document.getElementById("route-line").textContent = ROUTES[need] || ROUTES.question;
    document.getElementById("demo-ref").textContent = demoReference();
    document.getElementById("intro-copy").hidden = true;
    document.getElementById("where-note").hidden = true;
    document.getElementById("also-see").hidden = true;
    document.getElementById("wizard").hidden = true;
    document.getElementById("confirmation").hidden = false;
    var title = document.getElementById("done-title");
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "start" });
  }

  function resetFields() {
    Array.prototype.forEach.call(document.querySelectorAll("#wizard input, #wizard textarea, #wizard select"), function (node) {
      if (node.type === "radio" || node.type === "checkbox") node.checked = false;
      else if (node.type === "file") node.value = "";
      else node.value = "";
    });
    clearFile();
    clearErrors();
    syncAll();
  }

  function restart() {
    resetFields();
    document.getElementById("intro-copy").hidden = false;
    document.getElementById("where-note").hidden = false;
    document.getElementById("also-see").hidden = false;
    document.getElementById("confirmation").hidden = true;
    document.getElementById("wizard").hidden = false;
    document.getElementById("demo-ref").textContent = "";
    showStep(0);
  }

  function onNext() {
    var errors = validateStep(step);
    if (showErrors(errors)) return;
    if (step === STEPS.length - 1) {
      finish();
      return;
    }
    showStep(step + 1);
  }

  function bind() {
    document.getElementById("next").addEventListener("click", onNext);
    document.getElementById("back").addEventListener("click", function () {
      if (step > 0) showStep(step - 1);
    });
    document.getElementById("restart").addEventListener("click", restart);
    document.getElementById("change-request").addEventListener("click", function () { showStep(0); });
    document.getElementById("sample-file").addEventListener("click", useSample);
    document.getElementById("progress").addEventListener("click", function (event) {
      var button = event.target.closest("button[data-step]");
      if (!button || button.disabled) return;
      var index = Number(button.dataset.step);
      if (index < step) showStep(index);
    });
    document.getElementById("wizard").addEventListener("click", function (event) {
      if (event.target.closest("[data-clear='file']")) clearFile();
    });
    document.getElementById("wizard").addEventListener("change", function (event) {
      var target = event.target;
      if (target.id) clearFieldError(target.id);
      var fieldset = target.closest("fieldset");
      if (fieldset && fieldset.id) clearFieldError(fieldset.id);
      if (target.id === "request-file") onFile(target);
      if (target.id === "first-name" || target.id === "last-name") syncSignatureHint();
      syncAll();
    });
    document.getElementById("wizard").addEventListener("input", function (event) {
      if (event.target.id === "first-name" || event.target.id === "last-name") syncSignatureHint();
      if (event.target.id) clearFieldError(event.target.id);
    });
    document.getElementById("wizard").addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
      var target = event.target;
      if (!target.matches || target.matches("textarea, button, a")) return;
      if (target.matches("input, select")) {
        event.preventDefault();
        onNext();
      }
    });
  }

  fillStates();
  setDateLimits();
  bind();
  showStep(0, { focus: false });
})();
