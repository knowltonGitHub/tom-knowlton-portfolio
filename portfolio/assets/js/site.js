(function () {
  var SUCCESS_MESSAGE = "Thanks — your message was sent.";
  var ERROR_MESSAGE = "Sorry — your message could not be sent. Please try again.";
  var SENDING_MESSAGE = "Sending your message...";

  function encodeForm(form) {
    var data = new FormData(form);
    if (typeof URLSearchParams === "function") {
      return new URLSearchParams(data).toString();
    }
    var parts = [];
    data.forEach(function (value, key) {
      parts.push(encodeURIComponent(key) + "=" + encodeURIComponent(value));
    });
    return parts.join("&");
  }

  function initContactForm() {
    var form = document.querySelector('form[name="contact"]');
    if (!form || form.getAttribute("data-contact-bound") === "true") {
      return;
    }
    form.setAttribute("data-contact-bound", "true");

    var statusEl = document.getElementById("contact-status");
    var submitBtn = form.querySelector('button[type="submit"]');
    var defaultLabel = submitBtn ? submitBtn.textContent : "submit";

    function setStatus(message, kind) {
      if (!statusEl) {
        return;
      }
      statusEl.textContent = message;
      statusEl.hidden = !message;
      statusEl.classList.remove("is-success", "is-error");
      if (kind) {
        statusEl.classList.add("is-" + kind);
      }
    }

    form.addEventListener("input", function () {
      setStatus("", "");
    });
    form.addEventListener(
      "invalid",
      function () {
        setStatus("", "");
      },
      true
    );

    form.addEventListener("submit", function (event) {
      if (
        typeof window.fetch !== "function" ||
        typeof window.FormData !== "function"
      ) {
        return;
      }

      event.preventDefault();

      if (typeof form.reportValidity === "function" && !form.reportValidity()) {
        setStatus("", "");
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "sending";
      }
      setStatus(SENDING_MESSAGE, "");

      var fetchOptions = {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: encodeForm(form)
      };
      var timeoutId = null;
      if (typeof AbortController === "function") {
        var controller = new AbortController();
        fetchOptions.signal = controller.signal;
        timeoutId = setTimeout(function () {
          controller.abort();
        }, 20000);
      }

      var endpoint = form.getAttribute("action") || "/portfolio/";

      fetch(endpoint, fetchOptions)
        .then(function (response) {
          if (!response.ok) {
            throw new Error("Form submission failed");
          }
          form.reset();
          setStatus(SUCCESS_MESSAGE, "success");
        })
        .catch(function () {
          setStatus(ERROR_MESSAGE, "error");
        })
        .then(function () {
          if (timeoutId) {
            clearTimeout(timeoutId);
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = defaultLabel;
          }
        });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initContactForm);
  } else {
    initContactForm();
  }
})();
