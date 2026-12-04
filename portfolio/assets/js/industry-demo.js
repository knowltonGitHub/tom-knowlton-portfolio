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

  var configNode = document.getElementById("demo-config");
  var root = document.getElementById("demo-root");
  if (!configNode || !root) return;

  var config;
  try {
    config = JSON.parse(configNode.textContent);
  } catch (error) {
    root.append(paragraph("This sample form could not be loaded in this browser."));
    return;
  }

  var fieldsById = {};
  var files = {};
  var step = 0;
  var steps = (config.steps || []).concat([{
    id: "review",
    label: "Review",
    title: config.reviewTitle || "Review and finish",
    lead: config.reviewLead || "Check each section. Finishing does not send this form.",
    fields: []
  }]);

  (config.steps || []).forEach(function (item) {
    indexFields(item.fields);
  });

  function paragraph(text) {
    var node = document.createElement("p");
    node.className = "note";
    node.textContent = text;
    return node;
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === "class") node.className = value;
        else node.setAttribute(key, value);
      });
    }
    appendChildren(node, children);
    return node;
  }

  function appendChildren(node, children) {
    if (children == null || children === false) return;
    var list = Array.isArray(children) ? children : [children];
    list.forEach(function (child) {
      if (child == null || child === false || child === "") return;
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    });
  }

  function indexFields(list) {
    (list || []).forEach(function (field) {
      if (field.id) fieldsById[field.id] = field;
      if (field.type === "group") indexFields(field.fields);
    });
  }

  function inputId(id) { return "in-" + id; }
  function inputName(id) { return "n-" + id; }

  function requiredMark() {
    return el("abbr", { class: "req", title: "required" }, "*");
  }

  function labelText(field) {
    var text = field.label || field.legend || "";
    if (field.required) return [text + " ", requiredMark()];
    if (field.type === "file" || field.optional) return [text + " ", el("span", { class: "optional" }, "(optional)")];
    return text;
  }

  function optionList(field) {
    if (field.options === "states") {
      return STATES.map(function (pair) {
        return { value: pair[0], label: pair[1] };
      });
    }
    return (field.options || []).map(function (option) {
      if (typeof option === "string") return { value: option, label: option, summary: option };
      return {
        value: option.value,
        label: option.label || option.title || option.value,
        title: option.title || option.label || option.value,
        meta: option.meta || "",
        summary: option.summary || option.title || option.label || option.value
      };
    });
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

  function ageYears(dob) {
    var today = startOfToday();
    var age = today.getFullYear() - dob.getFullYear();
    var beforeBirthday = today.getMonth() < dob.getMonth() || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate());
    if (beforeBirthday) age -= 1;
    return age;
  }

  function formatLong(value) {
    var date = parseISODate(value);
    if (!date) return value || "";
    return date.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }

  function formatBytes(size) {
    if (size < 1024) return size + " B";
    if (size < 1024 * 1024) return Math.max(1, Math.round(size / 1024)) + " KB";
    return (size / (1024 * 1024)).toFixed(1) + " MB";
  }

  function personNameProblem(value) {
    var cleaned = value.trim().replace(/\s+/g, " ");
    if (cleaned.length < 2) return "short";
    if (!/^[A-Za-z][A-Za-z .'\u2019-]*$/.test(cleaned)) return "chars";
    if ((cleaned.match(/[A-Za-z]/g) || []).length < 2) return "short";
    return "";
  }

  function fileProblem(file) {
    var allowed = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    if (allowed.indexOf(file.type) === -1) return "Use a JPG, PNG, WEBP, or GIF so the preview can open in this browser.";
    if (!file.size) return "That file is empty.";
    if (file.size > 5 * 1024 * 1024) return "That file is larger than 5 MB. Choose a smaller photo.";
    return "";
  }

  function getValue(id) {
    var field = fieldsById[id];
    if (!field) return "";
    if (field.type === "radio") {
      var picked = document.querySelector('input[name="' + inputName(id) + '"]:checked');
      return picked ? picked.value : "";
    }
    if (field.type === "checks") {
      return Array.prototype.map.call(
        document.querySelectorAll('input[name="' + inputName(id) + '"]:checked'),
        function (node) { return node.value; }
      );
    }
    var node = document.getElementById(inputId(id));
    if (!node) return "";
    return String(node.value || "").trim();
  }

  function ruleMatches(rule) {
    if (!rule) return true;
    if (rule.anyOf) return rule.anyOf.some(ruleMatches);
    if (rule.allOf) return rule.allOf.every(ruleMatches);
    if (rule.dob) {
      var date = parseISODate(getValue(rule.dob));
      if (!date) return false;
      return ageYears(date) < Number(rule.ageUnder);
    }
    var current = getValue(rule.id);
    if (Array.isArray(current)) {
      if (rule.any) return rule.any.some(function (value) { return current.indexOf(value) !== -1; });
      return current.indexOf(rule.value) !== -1;
    }
    if (rule.any) return rule.any.indexOf(current) !== -1;
    return current === rule.value;
  }

  function isShown(field) {
    return ruleMatches(field.showWhen);
  }

  function isVisible(field) {
    if (!field || !isShown(field)) return false;
    var node = root.querySelector('[data-field-id="' + field.id + '"]');
    if (!node) return false;
    var current = node;
    while (current && current !== root) {
      if (current.hasAttribute && current.hasAttribute("data-field-id") && current.hidden) return false;
      current = current.parentElement;
    }
    return true;
  }

  function syncVisibility() {
    Array.prototype.forEach.call(root.querySelectorAll("[data-field-id]"), function (node) {
      var field = fieldsById[node.getAttribute("data-field-id")];
      if (!field) return;
      node.hidden = !isShown(field);
    });
    syncSignatureHint();
    syncRanges();
  }

  function expectedName() {
    return (config.nameFields || []).map(getValue).join(" ").replace(/\s+/g, " ").trim();
  }

  function syncSignatureHint() {
    var hint = document.getElementById("signature-hint");
    if (!hint) return;
    var name = expectedName();
    hint.textContent = name
      ? "Type your name exactly as " + name + "."
      : "Type the same first and last name you entered earlier.";
  }

  function syncRanges() {
    Array.prototype.forEach.call(root.querySelectorAll("input[type='range']"), function (node) {
      var readout = document.getElementById(node.id + "-value");
      if (readout) readout.textContent = node.value;
    });
  }

  function renderField(field) {
    if (field.type === "group") {
      var group = el("div", { "data-field-id": field.id, class: field.layout || null });
      (field.fields || []).forEach(function (child) { group.append(renderField(child)); });
      return group;
    }
    if (field.type === "note") {
      return el("p", { class: "note", "data-field-id": field.id }, field.text);
    }
    if (field.type === "radio") return renderRadio(field);
    if (field.type === "checks") return renderChecks(field);
    if (field.type === "select") return renderSelect(field);
    if (field.type === "range") return renderRange(field);
    if (field.type === "file") return renderFile(field);
    if (field.type === "policies") return renderPolicies(field);
    if (field.type === "signature") return renderSignature(field);
    return renderText(field);
  }

  function renderRadio(field) {
    var options = optionList(field);
    var grid = el("div", { class: "choice-grid cols-" + (field.columns || 2) });
    options.forEach(function (option) {
      grid.append(el("label", { class: "choice" }, [
        el("input", {
          type: "radio",
          name: inputName(field.id),
          id: inputId(field.id) + "-" + option.value,
          value: option.value,
          "data-summary": option.summary
        }),
        el("span", { class: "choice-title" }, option.title || option.label),
        option.meta ? el("span", { class: "choice-meta" }, option.meta) : null
      ]));
    });
    return el("fieldset", { id: "fs-" + field.id, "data-field-id": field.id }, [
      el("legend", null, field.required ? [field.legend + " ", requiredMark()] : field.legend),
      grid,
      errorNode(field.id)
    ]);
  }

  function renderChecks(field) {
    var grid = el("div", { class: "choice-grid cols-" + (field.columns || 2) });
    optionList(field).forEach(function (option) {
      grid.append(el("label", { class: "check" }, [
        el("input", {
          type: "checkbox",
          name: inputName(field.id),
          id: inputId(field.id) + "-" + option.value,
          value: option.value
        }),
        el("span", null, option.label)
      ]));
    });
    return el("fieldset", { id: "fs-" + field.id, "data-field-id": field.id }, [
      el("legend", null, field.required ? [field.legend + " ", requiredMark()] : field.legend),
      grid,
      errorNode(field.id)
    ]);
  }

  function renderSelect(field) {
    var select = el("select", {
      id: inputId(field.id),
      autocomplete: field.autocomplete || (field.options === "states" ? "address-level1" : "off"),
      "aria-describedby": [field.hint ? field.id + "-hint" : "", errorId(field.id)].filter(Boolean).join(" ")
    });
    select.append(el("option", { value: "" }, field.placeholder || "Choose one"));
    optionList(field).forEach(function (option) {
      var node = el("option", { value: option.value }, option.label);
      if (field.default && field.default === option.value) node.selected = true;
      select.append(node);
    });
    if (field.default) select.value = field.default;
    return el("div", { class: "field", "data-field-id": field.id }, [
      el("label", { for: inputId(field.id) }, labelText(field)),
      select,
      field.hint ? el("p", { class: "hint", id: field.id + "-hint" }, field.hint) : null,
      errorNode(field.id)
    ]);
  }

  function renderText(field) {
    var tag = field.type === "textarea" ? "textarea" : "input";
    var attrs = {
      id: inputId(field.id),
      "aria-describedby": [field.hint ? field.id + "-hint" : "", errorId(field.id)].filter(Boolean).join(" ")
    };
    if (tag === "input") {
      attrs.type = field.type === "email" || field.type === "tel" || field.type === "date" ? field.type : "text";
      attrs.autocomplete = field.autocomplete || (field.type === "email" ? "email" : field.type === "tel" ? "tel" : "off");
      if (field.type === "email") attrs.inputmode = "email";
      if (field.type === "tel") attrs.inputmode = "tel";
      if (field.placeholder) attrs.placeholder = field.placeholder;
    }
    attrs.maxlength = String(field.maxlength || (field.type === "textarea" ? 1000 : field.type === "email" ? 80 : 80));
    var node = el(tag, attrs);
    return el("div", { class: "field", "data-field-id": field.id }, [
      el("label", { for: inputId(field.id) }, labelText(field)),
      node,
      field.hint ? el("p", { class: "hint", id: field.id + "-hint" }, field.hint) : null,
      errorNode(field.id)
    ]);
  }

  function renderRange(field) {
    var max = field.max == null ? 10 : field.max;
    var min = field.min == null ? 0 : field.min;
    var start = field.default == null ? 5 : field.default;
    return el("div", { class: "field", "data-field-id": field.id }, [
      el("label", { for: inputId(field.id) }, field.label),
      el("div", { class: "range-row" }, [
        el("span", null, String(min)),
        el("input", {
          type: "range",
          id: inputId(field.id),
          min: String(min),
          max: String(max),
          step: "1",
          value: String(start),
          "aria-describedby": field.id + "-hint"
        }),
        el("span", null, String(max))
      ]),
      el("p", { class: "pain-readout" }, ["Current answer: ", el("strong", { id: inputId(field.id) + "-value" }, String(start)), " out of " + max]),
      field.hint ? el("p", { class: "hint", id: field.id + "-hint" }, field.hint) : null
    ]);
  }

  function renderFile(field) {
    return el("div", { class: "upload", "data-field-id": field.id }, [
      el("label", { for: inputId(field.id) }, labelText(field)),
      el("p", { class: "hint", id: field.id + "-hint" }, field.hint || "JPG, PNG, WEBP, or GIF, up to 5 MB. The preview stays in this browser."),
      el("input", {
        id: inputId(field.id),
        type: "file",
        accept: "image/jpeg,image/png,image/webp,image/gif,.jpg,.jpeg,.png,.webp,.gif",
        "aria-describedby": field.id + "-hint " + errorId(field.id)
      }),
      el("button", { type: "button", class: "btn btn-secondary btn-small", id: "sample-" + field.id, "data-sample": field.id }, field.sampleLabel || "Use a sample image"),
      errorNode(field.id),
      el("div", { class: "preview", id: "preview-" + field.id, hidden: true }, [
        el("img", { id: "preview-img-" + field.id, alt: "Preview of the file selected in this browser. It is not uploaded." }),
        el("p", { class: "file-meta", id: "preview-meta-" + field.id }),
        el("button", { type: "button", class: "text-btn", "data-clear": field.id }, "Remove file")
      ])
    ]);
  }

  function renderPolicies(field) {
    var box = el("div", { "data-field-id": field.id });
    (field.items || []).forEach(function (item) {
      box.append(
        el("h3", { class: "policy-title" }, item.title),
        el("div", { class: "policy", tabindex: "0" }, (item.paragraphs || [item.body]).map(function (text) {
          return el("p", null, text);
        })),
        el("label", { class: "check" }, [
          el("input", { type: "checkbox", id: inputId(item.id), "aria-describedby": errorId(item.id) }),
          el("span", null, [item.label + " ", requiredMark()])
        ]),
        errorNode(item.id)
      );
    });
    return box;
  }

  function renderSignature(field) {
    return el("div", { class: "sign-box", "data-field-id": field.id }, [
      el("div", { class: "field" }, [
        el("label", { for: inputId(field.id) }, [field.label || "Type your full name", " ", requiredMark()]),
        el("input", {
          type: "text",
          id: inputId(field.id),
          class: "signature-input",
          maxlength: "80",
          autocomplete: "name",
          "aria-describedby": "signature-hint " + errorId(field.id)
        }),
        el("p", { class: "hint", id: "signature-hint" }, "Type the same first and last name you entered earlier."),
        errorNode(field.id)
      ]),
      el("p", { class: "sign-date" }, ["Dated ", el("strong", { id: "sign-date" }, "")]),
      el("label", { class: "check" }, [
        el("input", { type: "checkbox", id: inputId(field.id) + "-intent", "aria-describedby": errorId(field.id + "-intent") }),
        el("span", null, [(field.intentLabel || "I intend this typed name to be my electronic signature.") + " ", requiredMark()])
      ]),
      errorNode(field.id + "-intent"),
      el("p", { class: "hint" }, "A real form would store that name with the date. Nothing you type here is stored.")
    ]);
  }

  function errorId(id) { return "err-" + id; }

  function errorNode(id) {
    return el("p", { class: "field-error", id: errorId(id), hidden: true });
  }

  function renderProgress() {
    var list = el("ol");
    steps.forEach(function (item, index) {
      list.append(el("li", null, [
        el("button", { type: "button", "data-step": String(index), disabled: index > 0 }, [
          el("span", { class: "step-index" }, String(index + 1)),
          el("span", { class: "step-name" }, item.label)
        ])
      ]));
    });
    return el("nav", { class: "progress", id: "demo-progress", "aria-label": "Form progress" }, list);
  }

  function renderWizard() {
    var wizard = el("div", { id: "demo-wizard" }, [
      el("div", { class: "clinic-head" }, [
        el("p", { class: "eyebrow" }, config.kicker || "Fictional office"),
        el("p", { class: "lede", id: "demo-lede" }, config.formTitle || "Sample form")
      ]),
      renderProgress(),
      el("p", { class: "step-status", id: "demo-status", "aria-live": "polite" }, ""),
      el("div", { id: "demo-errors", class: "error-summary", tabindex: "-1", hidden: true }, [
        el("p", null, "Please fix the following:"),
        el("ul")
      ])
    ]);
    steps.forEach(function (item, index) {
      var section = el("section", { class: "step", id: "demo-step-" + index, "aria-labelledby": "demo-step-title-" + index, hidden: index !== 0 }, [
        el("h2", { id: "demo-step-title-" + index, tabindex: "-1" }, item.title),
        item.lead ? el("p", { class: "step-lead" }, item.lead) : null
      ]);
      (item.fields || []).forEach(function (field) { section.append(renderField(field)); });
      if (index === steps.length - 1) section.append(el("div", { id: "review-body" }));
      wizard.append(section);
    });
    wizard.append(
      el("div", { class: "actions" }, [
        el("button", { type: "button", class: "btn btn-secondary", id: "demo-back", hidden: true }, "Back"),
        el("button", { type: "button", class: "btn btn-primary", id: "demo-next" }, "Continue")
      ]),
      el("p", { class: "reassure", id: "demo-reassure" }, "Your answers stay in this browser tab.")
    );
    return wizard;
  }

  function svgCheck() {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "32");
    svg.setAttribute("height", "32");
    var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M5 12.5 9.2 17 19 7");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "#ffffff");
    path.setAttribute("stroke-width", "2.4");
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    return svg;
  }

  function renderDone() {
    return el("div", { id: "demo-done", hidden: true }, [
      el("div", { class: "done-icon", "aria-hidden": "true" }, svgCheck()),
      el("h2", { id: "done-title", tabindex: "-1" }, config.doneTitle || "Form finished"),
      el("p", null, config.doneBody || "This is the screen someone would see after sending the form. This demo stops here: nothing was saved, and no one was notified."),
      el("p", { id: "done-recap" }),
      el("h3", null, "What would happen next in a real office"),
      el("ol", { class: "next-list", id: "done-next" }),
      el("p", null, ["Sample reference ", el("span", { class: "ref", id: "demo-ref" }, "")]),
      el("p", { class: "hint" }, config.doneHint || "That number was created in this browser for the walkthrough. It is not a real confirmation, and it disappears when you refresh the page."),
      el("div", { class: "actions" }, [
        el("button", { type: "button", class: "btn btn-secondary", id: "demo-restart" }, "Start over"),
        el("a", { class: "btn btn-primary", href: "#ask" }, "Email about this form")
      ])
    ]);
  }

  function clearErrors() {
    var summary = document.getElementById("demo-errors");
    summary.hidden = true;
    summary.querySelector("ul").replaceChildren();
    Array.prototype.forEach.call(root.querySelectorAll(".field-error"), function (node) {
      node.hidden = true;
      node.textContent = "";
    });
    Array.prototype.forEach.call(root.querySelectorAll("[aria-invalid='true']"), function (node) {
      node.removeAttribute("aria-invalid");
    });
  }

  function showErrors(errors) {
    clearErrors();
    if (!errors.length) return false;
    var summary = document.getElementById("demo-errors");
    var list = summary.querySelector("ul");
    errors.forEach(function (err) {
      var msg = document.getElementById(errorId(err.id));
      if (msg) {
        msg.hidden = false;
        msg.textContent = err.message;
      }
      var field = document.getElementById(err.focus || inputId(err.id));
      var invalidTarget = document.getElementById(err.invalid || err.focus || inputId(err.id));
      if (invalidTarget) invalidTarget.setAttribute("aria-invalid", "true");
      var link = el("a", { href: "#" + (err.focus || inputId(err.id)) }, err.message);
      link.addEventListener("click", function (event) {
        event.preventDefault();
        if (!field) return;
        field.focus();
        field.scrollIntoView({ block: "center" });
      });
      list.append(el("li", null, link));
    });
    summary.hidden = false;
    summary.focus({ preventScroll: true });
    summary.scrollIntoView({ block: "start" });
    return true;
  }

  function addError(errors, id, message, focus, invalid) {
    errors.push({ id: id, message: message, focus: focus || inputId(id), invalid: invalid || focus || inputId(id) });
  }

  function validateField(field, errors) {
    if (!field || field.type === "note") return;
    if (!isVisible(field)) return;
    if (field.type === "group") {
      (field.fields || []).forEach(function (child) { validateField(child, errors); });
      return;
    }
    if (field.type === "radio") {
      if (field.required && !getValue(field.id)) {
        var first = optionList(field)[0];
        addError(errors, field.id, field.error || "Choose one.", inputId(field.id) + "-" + (first ? first.value : ""), "fs-" + field.id);
      }
      return;
    }
    if (field.type === "checks") {
      if (field.required && !getValue(field.id).length) {
        var firstCheck = optionList(field)[0];
        addError(errors, field.id, field.error || "Choose at least one.", inputId(field.id) + "-" + (firstCheck ? firstCheck.value : ""), "fs-" + field.id);
      }
      return;
    }
    if (field.type === "select") {
      if (field.required && !getValue(field.id)) addError(errors, field.id, field.error || "Choose one.");
      return;
    }
    if (field.type === "range") return;
    if (field.type === "file") {
      var record = files[field.id];
      if (field.required && !record) addError(errors, field.id, field.error || "Add a file, or use the sample image.");
      else if (record) {
        var problem = fileProblem(record.file);
        if (problem) addError(errors, field.id, problem);
      }
      return;
    }
    if (field.type === "policies") {
      (field.items || []).forEach(function (item) {
        var box = document.getElementById(inputId(item.id));
        if (!box || !box.checked) addError(errors, item.id, item.error || "Confirm that you agree.");
      });
      return;
    }
    if (field.type === "signature") {
      var expected = expectedName();
      var typed = getValue(field.id).replace(/\s+/g, " ");
      if (!expected || typed.toLowerCase() !== expected.toLowerCase()) {
        addError(errors, field.id, expected
          ? "Type your name exactly as " + expected + "."
          : "Enter your first and last name on the earlier step, then type that same name here.");
      }
      var intent = document.getElementById(inputId(field.id) + "-intent");
      if (!intent || !intent.checked) addError(errors, field.id + "-intent", "Confirm that your typed name is your electronic signature.");
      return;
    }
    var value = getValue(field.id);
    if (field.name) {
      var nameProblem = personNameProblem(value);
      if (!value || nameProblem === "short") addError(errors, field.id, field.error || "Enter a name.");
      else if (nameProblem === "chars") addError(errors, field.id, "Use letters only.");
      return;
    }
    if (field.type === "email") {
      if ((field.required || value) && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
        addError(errors, field.id, field.error || "Enter an email address like name@example.com.");
      }
      return;
    }
    if (field.phone || field.type === "tel") {
      if (field.required || value) {
        var digits = value.replace(/\D/g, "");
        var ok = digits.length === 10 || (digits.length === 11 && digits.charAt(0) === "1");
        if (!ok) addError(errors, field.id, field.error || "Enter a 10-digit phone number.");
      }
      return;
    }
    if (field.zip) {
      if ((field.required || value) && !/^\d{5}(-\d{4})?$/.test(value)) {
        addError(errors, field.id, field.error || "Enter a 5-digit ZIP code.");
      }
      return;
    }
    if (field.type === "date") {
      if (!value) {
        if (field.required) addError(errors, field.id, field.error || "Enter a date.");
        return;
      }
      var date = parseISODate(value);
      if (!date) {
        addError(errors, field.id, "Enter a real date.");
        return;
      }
      var today = startOfToday();
      if (field.dateRule === "future" && date < today) addError(errors, field.id, "Choose today or a later date.");
      if (field.dateRule === "past" && date > today) addError(errors, field.id, "That date is in the future.");
      if (field.dateRule === "past" && field.maxAge != null && ageYears(date) > field.maxAge) addError(errors, field.id, "Check the year on that date.");
      return;
    }
    if (field.required && value.length < (field.min || 1)) addError(errors, field.id, field.error || "Fill in this field.");
  }

  function validateStep(index) {
    var errors = [];
    (steps[index].fields || []).forEach(function (field) { validateField(field, errors); });
    return errors;
  }

  function updateChrome() {
    var status = document.getElementById("demo-status");
    status.textContent = "Step " + (step + 1) + " of " + steps.length + ": " + steps[step].label;
    Array.prototype.forEach.call(document.querySelectorAll("#demo-progress li"), function (item, index) {
      item.classList.toggle("is-current", index === step);
      item.classList.toggle("is-complete", index < step);
      var button = item.querySelector("button");
      button.disabled = index > step;
      if (index === step) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    });
    document.getElementById("demo-back").hidden = step === 0;
    var next = document.getElementById("demo-next");
    if (step === steps.length - 1) next.textContent = config.finishButton || "Finish";
    else if (step === steps.length - 2) next.textContent = config.reviewButton || "Review";
    else next.textContent = "Continue";
    document.getElementById("demo-reassure").textContent = step === steps.length - 1
      ? "Finishing stays on this page. Nothing is saved or sent."
      : "Your answers stay in this browser tab.";
  }

  function displayValue(field) {
    if (field.type === "radio") {
      var picked = document.querySelector('input[name="' + inputName(field.id) + '"]:checked');
      if (!picked) return "";
      return picked.getAttribute("data-summary") || picked.value;
    }
    if (field.type === "checks") {
      return Array.prototype.map.call(
        document.querySelectorAll('input[name="' + inputName(field.id) + '"]:checked'),
        function (node) {
          var label = node.closest("label");
          return label ? label.innerText.replace(/\s+/g, " ").trim() : node.value;
        }
      ).join(", ");
    }
    if (field.type === "select") {
      var select = document.getElementById(inputId(field.id));
      if (!select || !select.value) return "";
      return select.options[select.selectedIndex].text;
    }
    if (field.type === "range") {
      var range = document.getElementById(inputId(field.id));
      return range ? range.value + " out of " + range.max : "";
    }
    if (field.type === "date") return formatLong(getValue(field.id));
    if (field.type === "file" || field.type === "policies" || field.type === "signature" || field.type === "group" || field.type === "note") return "";
    return getValue(field.id);
  }

  function pushRows(field, rows, extras) {
    if (!isVisible(field)) return;
    if (field.type === "group") {
      (field.fields || []).forEach(function (child) { pushRows(child, rows, extras); });
      return;
    }
    if (field.type === "note") return;
    if (field.type === "policies") {
      (field.items || []).forEach(function (item) {
        var box = document.getElementById(inputId(item.id));
        rows.push([item.title, box && box.checked ? "Agreed" : ""]);
      });
      return;
    }
    if (field.type === "signature") {
      rows.push(["Signed name", getValue(field.id)]);
      var dated = document.getElementById("sign-date");
      rows.push(["Date", dated ? dated.textContent : ""]);
      return;
    }
    if (field.type === "file") {
      extras.push(el("h4", null, field.label || "File"));
      extras.push(previewFigure(files[field.id], "No file added."));
      return;
    }
    var value = displayValue(field);
    if (!value) return;
    rows.push([field.review || field.label || field.legend, value]);
  }

  function previewFigure(record, empty) {
    if (!record) return el("p", { class: "hint" }, empty);
    return el("div", { class: "review-file" }, [
      el("img", { src: record.url, alt: "Preview of the file selected in this browser. It is not uploaded." }),
      el("p", { class: "file-meta" }, record.file.name + ", " + formatBytes(record.file.size))
    ]);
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

  function renderReview() {
    var body = document.getElementById("review-body");
    body.replaceChildren();
    steps.forEach(function (item, index) {
      if (item.id === "review") return;
      var rows = [];
      var extras = [];
      (item.fields || []).forEach(function (field) { pushRows(field, rows, extras); });
      body.append(reviewSection(item.title, index, rows, extras));
    });
  }

  function showStep(next, options) {
    options = options || {};
    step = next;
    steps.forEach(function (item, index) {
      document.getElementById("demo-step-" + index).hidden = index !== step;
    });
    clearErrors();
    syncVisibility();
    updateChrome();
    if (step === steps.length - 1) renderReview();
    if (options.focus === false) return;
    var heading = document.getElementById("demo-step-title-" + step);
    if (!heading) return;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start" });
  }

  function fill(template) {
    return String(template || "").replace(/\{([a-z0-9-]+)\}/g, function (_, id) {
      var field = fieldsById[id];
      if (!field) return "";
      return displayValue(field);
    });
  }

  function demoReference() {
    var alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    var out = (config.refPrefix || "DEMO") + "-";
    var index;
    if (window.crypto && crypto.getRandomValues) {
      var bytes = new Uint32Array(4);
      crypto.getRandomValues(bytes);
      for (index = 0; index < bytes.length; index += 1) out += alphabet[bytes[index] % alphabet.length];
      return out;
    }
    for (index = 0; index < 4; index += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
    return out;
  }

  function finish() {
    document.getElementById("done-recap").textContent = fill(config.recap || "");
    var list = document.getElementById("done-next");
    list.replaceChildren();
    (config.nextSteps || []).forEach(function (text) {
      list.append(el("li", null, text));
    });
    document.getElementById("demo-ref").textContent = demoReference();
    var lede = document.getElementById("demo-lede");
    if (lede) lede.textContent = config.doneLede || "Form complete";
    document.getElementById("demo-wizard").hidden = true;
    document.getElementById("demo-done").hidden = false;
    var title = document.getElementById("done-title");
    title.focus({ preventScroll: true });
    title.scrollIntoView({ block: "start" });
  }

  function onNext() {
    syncVisibility();
    if (showErrors(validateStep(step))) return;
    if (step === steps.length - 1) {
      finish();
      return;
    }
    showStep(step + 1);
  }

  function remember(id, file) {
    if (files[id] && files[id].url) URL.revokeObjectURL(files[id].url);
    var url = URL.createObjectURL(file);
    files[id] = { file: file, url: url };
    document.getElementById("preview-img-" + id).src = url;
    document.getElementById("preview-meta-" + id).textContent = file.name + ", " + formatBytes(file.size);
    document.getElementById("preview-" + id).hidden = false;
  }

  function clearStored(id) {
    if (files[id] && files[id].url) URL.revokeObjectURL(files[id].url);
    delete files[id];
    var input = document.getElementById(inputId(id));
    if (input) input.value = "";
    var preview = document.getElementById("preview-" + id);
    if (preview) preview.hidden = true;
    var image = document.getElementById("preview-img-" + id);
    if (image) image.removeAttribute("src");
    var meta = document.getElementById("preview-meta-" + id);
    if (meta) meta.textContent = "";
  }

  function onFile(id, input) {
    var file = input.files && input.files[0];
    if (!file) return;
    var problem = fileProblem(file);
    if (problem) {
      input.value = "";
      var msg = document.getElementById(errorId(id));
      msg.hidden = false;
      msg.textContent = problem;
      input.setAttribute("aria-invalid", "true");
      return;
    }
    var existing = document.getElementById(errorId(id));
    if (existing) {
      existing.hidden = true;
      existing.textContent = "";
    }
    input.removeAttribute("aria-invalid");
    remember(id, file);
  }

  function drawSample(field) {
    var canvas = document.createElement("canvas");
    canvas.width = 880;
    canvas.height = 520;
    var ctx = canvas.getContext("2d");
    ctx.fillStyle = "#1f2c6c";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#88BBD9";
    ctx.fillRect(0, 0, 22, canvas.height);
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "#ffffff";
    ctx.font = "700 120px sans-serif";
    ctx.translate(560, 430);
    ctx.rotate(-0.25);
    ctx.fillText("DEMO", 0, 0);
    ctx.restore();
    ctx.fillStyle = "#ffe7cb";
    ctx.fillRect(canvas.width - 190, 40, 130, 12);
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 32px sans-serif";
    ctx.fillText(field.sampleTitle || "Sample file", 56, 92);
    ctx.font = "500 18px sans-serif";
    ctx.fillStyle = "#d2e5f7";
    ctx.fillText(field.sampleNote || "NOT A REAL DOCUMENT", 56, 132);
    (field.sampleLines || []).forEach(function (pair, index) {
      var y = 190 + index * 64;
      ctx.fillStyle = "#88BBD9";
      ctx.font = "600 16px sans-serif";
      ctx.fillText(pair[0], 56, y);
      ctx.fillStyle = "#ffffff";
      ctx.font = "500 26px sans-serif";
      ctx.fillText(pair[1], 56, y + 32);
    });
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (!blob) {
          reject(new Error("sample"));
          return;
        }
        resolve(new File([blob], field.sampleFile || "sample.png", { type: "image/png" }));
      }, "image/png");
    });
  }

  function useSample(id) {
    var field = fieldsById[id];
    var button = document.getElementById("sample-" + id);
    var input = document.getElementById(inputId(id));
    if (!field || !button || !input) return;
    button.disabled = true;
    drawSample(field).then(function (file) {
      try {
        var transfer = new DataTransfer();
        transfer.items.add(file);
        input.files = transfer.files;
      } catch (error) {
        /* Preview still works if the file input cannot be assigned. */
      }
      var msg = document.getElementById(errorId(id));
      if (msg) {
        msg.hidden = true;
        msg.textContent = "";
      }
      input.removeAttribute("aria-invalid");
      remember(id, file);
    }).catch(function () {
      var msg = document.getElementById(errorId(id));
      msg.hidden = false;
      msg.textContent = "The sample image could not be created in this browser. You can attach a JPG or PNG instead.";
    }).then(function () {
      button.disabled = false;
    });
  }

  function syncExclusive(target) {
    var field = Object.keys(fieldsById).map(function (id) { return fieldsById[id]; }).filter(function (item) {
      return item.type === "checks" && target.name === inputName(item.id);
    })[0];
    if (!field || !field.exclusive) return;
    var boxes = Array.prototype.slice.call(document.querySelectorAll('input[name="' + target.name + '"]'));
    if (target.value === field.exclusive && target.checked) {
      boxes.forEach(function (box) {
        if (box !== target) box.checked = false;
      });
    } else if (target.checked) {
      boxes.forEach(function (box) {
        if (box.value === field.exclusive) box.checked = false;
      });
    }
  }

  function setDateLimits() {
    var today = startOfToday();
    Object.keys(fieldsById).forEach(function (id) {
      var field = fieldsById[id];
      if (field.type !== "date") return;
      var input = document.getElementById(inputId(id));
      if (!input) return;
      if (field.dateRule === "future") {
        input.min = isoDate(today);
        var nextYear = new Date(today);
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        input.max = isoDate(nextYear);
      }
      if (field.dateRule === "past") {
        input.max = isoDate(today);
        var oldest = new Date(today);
        oldest.setFullYear(oldest.getFullYear() - (field.maxAge || 120));
        input.min = isoDate(oldest);
      }
    });
    var sign = document.getElementById("sign-date");
    if (sign) {
      sign.textContent = today.toLocaleDateString("en-US", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric"
      });
    }
  }

  function resetFields() {
    Object.keys(files).forEach(clearStored);
    Array.prototype.forEach.call(root.querySelectorAll("input, textarea, select"), function (node) {
      if (node.type === "radio" || node.type === "checkbox") node.checked = false;
      else if (node.type === "file") node.value = "";
      else if (node.type === "range") node.value = node.defaultValue || "5";
      else node.value = "";
    });
    Object.keys(fieldsById).forEach(function (id) {
      var field = fieldsById[id];
      if (field.type === "select" && field.default) {
        var select = document.getElementById(inputId(id));
        if (select) select.value = field.default;
      }
    });
    clearErrors();
    syncVisibility();
  }

  function restart() {
    resetFields();
    var lede = document.getElementById("demo-lede");
    if (lede) lede.textContent = config.formTitle || "Sample form";
    document.getElementById("demo-done").hidden = true;
    document.getElementById("demo-wizard").hidden = false;
    document.getElementById("demo-ref").textContent = "";
    showStep(0);
  }

  function fieldIdFromControl(node) {
    if (!node || !node.id) return "";
    var id = node.id.replace(/^in-/, "");
    if (fieldsById[id]) return id;
    var match = id.match(/^(.*)-[^-]+$/);
    if (match && fieldsById[match[1]]) return match[1];
    return id;
  }

  function bind() {
    document.getElementById("demo-next").addEventListener("click", onNext);
    document.getElementById("demo-back").addEventListener("click", function () {
      if (step > 0) showStep(step - 1);
    });
    document.getElementById("demo-restart").addEventListener("click", restart);
    root.addEventListener("click", function (event) {
      var sample = event.target.closest("[data-sample]");
      if (sample) {
        useSample(sample.getAttribute("data-sample"));
        return;
      }
      var clearer = event.target.closest("[data-clear]");
      if (clearer) clearStored(clearer.getAttribute("data-clear"));
      var jump = event.target.closest("#demo-progress button[data-step]");
      if (!jump || jump.disabled) return;
      var index = Number(jump.getAttribute("data-step"));
      if (index < step) showStep(index);
    });
    root.addEventListener("change", function (event) {
      var target = event.target;
      if (target.type === "checkbox") syncExclusive(target);
      if (target.type === "file") onFile(target.id.replace(/^in-/, ""), target);
      syncVisibility();
      var id = fieldIdFromControl(target);
      var msg = document.getElementById(errorId(id));
      if (msg) {
        msg.hidden = true;
        msg.textContent = "";
      }
      if (target.removeAttribute) target.removeAttribute("aria-invalid");
    });
    root.addEventListener("input", function (event) {
      if (event.target.type === "range") syncRanges();
      syncSignatureHint();
      if (event.target.id === inputId((config.nameFields || [])[0]) || event.target.type === "date") syncVisibility();
    });
    root.addEventListener("keydown", function (event) {
      if (event.key !== "Enter" || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
      var target = event.target;
      if (!target.matches || target.matches("textarea, button, a")) return;
      if (target.matches("input, select")) {
        event.preventDefault();
        onNext();
      }
    });
  }

  root.append(renderWizard(), renderDone());
  setDateLimits();
  bind();
  showStep(0, { focus: false });
})();
