/* Fundy waitlist form: posts to Supabase (insert-only RLS; the publishable key is public by design). */
(function () {
  "use strict";

  var ENDPOINT = "https://nhfgyktnpjgngoexqeev.supabase.co/rest/v1/waitlist";
  var PUBLISHABLE_KEY = "sb_publishable_JYrlIkiP05JtKA25LKVC3g_0OJAnEaT";
  var TIMEOUT_MS = 15000;

  var MSG = {
    emailEmpty: "Please enter your email address.",
    emailInvalid: "Please enter a valid email address.",
    zipEmpty: "Please enter your 5-digit ZIP code.",
    zipInvalid: "Please enter a 5-digit ZIP code.",
    invalid: "Please check your email address and ZIP code, then try again.",
    duplicate: "You're already on the list.",
    retry: "Sorry, we couldn't add you right now. Please check your connection and try again.",
    busy: "Adding you to the list\u2026"
  };

  var form = document.getElementById("waitlist");
  if (!form) return;

  var emailEl = document.getElementById("email");
  var zipEl = document.getElementById("zip");
  var proEl = document.getElementById("is_pro");
  var hpEl = document.getElementById("company");
  var btn = form.querySelector('button[type="submit"]');
  var btnLabel = btn.textContent;
  var msgEl = document.getElementById("form-msg");
  var doneEl = document.getElementById("form-done");
  var doneTitle = document.getElementById("done-title");
  var doneText = document.getElementById("done-text");
  var emailErr = document.getElementById("email-err");
  var zipErr = document.getElementById("zip-err");
  var submitting = false;

  var EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
  var ZIP_RE = /^\d{5}$/;

  function setFieldError(input, errEl, text) {
    errEl.textContent = text || "";
    if (text) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
  }

  function showMsg(text, kind) {
    msgEl.textContent = text;
    msgEl.className = "form-msg " + (kind || "info");
    msgEl.hidden = !text;
  }

  function showDone(title, text) {
    doneTitle.textContent = title;
    doneText.textContent = text;
    doneText.hidden = !text;
    form.classList.add("sent");
    doneEl.hidden = false;
    try { doneEl.focus({ preventScroll: true }); } catch (e) { /* older browsers */ }
  }

  function validate() {
    var email = emailEl.value.trim();
    var zip = zipEl.value.trim();
    var firstBad = null;

    var eErr = "";
    if (!email) eErr = MSG.emailEmpty;
    else if (email.length < 5 || email.length > 254 || !EMAIL_RE.test(email)) eErr = MSG.emailInvalid;
    setFieldError(emailEl, emailErr, eErr);
    if (eErr) firstBad = emailEl;

    var zErr = "";
    if (!zip) zErr = MSG.zipEmpty;
    else if (!ZIP_RE.test(zip)) zErr = MSG.zipInvalid;
    setFieldError(zipEl, zipErr, zErr);
    if (zErr && !firstBad) firstBad = zipEl;

    if (firstBad) { firstBad.focus(); return null; }
    return { email: email.toLowerCase(), zip: zip, is_pro: !!proEl.checked, source: "fundyhome.com" };
  }

  function setBusy(on) {
    submitting = on;
    btn.disabled = on;
    btn.textContent = on ? MSG.busy : btnLabel;
    form.setAttribute("aria-busy", on ? "true" : "false");
  }

  // Keep digits only in the ZIP field.
  zipEl.addEventListener("input", function () {
    var cleaned = zipEl.value.replace(/\D/g, "").slice(0, 5);
    if (cleaned !== zipEl.value) zipEl.value = cleaned;
    if (zipEl.getAttribute("aria-invalid")) setFieldError(zipEl, zipErr, "");
  });
  emailEl.addEventListener("input", function () {
    if (emailEl.getAttribute("aria-invalid")) setFieldError(emailEl, emailErr, "");
  });

  form.addEventListener("submit", function (ev) {
    ev.preventDefault();
    if (submitting) return;

    // Honeypot: bots that fill the hidden field get a thank-you, but nothing is sent.
    if (hpEl && hpEl.value.trim() !== "") {
      showMsg("", "info");
      showDone("You're on the list.", "Thanks for joining. We'll email you when Fundy opens near you.");
      return;
    }

    showMsg("", "info");
    var payload = validate();
    if (!payload) return;

    setBusy(true);
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, TIMEOUT_MS) : null;

    fetch(ENDPOINT, {
      method: "POST",
      headers: {
        "apikey": PUBLISHABLE_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal"
      },
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      if (res.status === 201 || res.status === 200 || res.status === 204) {
        showDone("You're on the list.", "Thanks for joining. We'll email you when Fundy opens near you.");
        return;
      }
      return res.text().then(function (body) {
        var code = "";
        try { code = (JSON.parse(body) || {}).code || ""; } catch (e) { /* not JSON */ }
        if (res.status === 409 || code === "23505") {
          showMsg(MSG.duplicate, "info");
        } else if (res.status === 400) {
          showMsg(MSG.invalid, "error");
        } else {
          showMsg(MSG.retry, "error");
        }
      });
    }).catch(function () {
      showMsg(MSG.retry, "error");
    }).then(function () {
      if (timer) clearTimeout(timer);
      if (!form.classList.contains("sent")) setBusy(false);
    });
  });
})();
