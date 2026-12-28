(function () {
  const SHEET_URL = "https://script.google.com/macros/s/AKfycbzVUJWd5sPeP6YVETC28hBzfGWjkB_LtTI8jtmNm4I1XW0nvhK6FvCeKUWfUywx1w-L/exec";
  const FORM_LOADED_AT = Date.now();
  const BLOCKED_DOMAINS = ["example.com", "mailinator.com", "tempmail.com", "guerrillamail.com", "10minutemail.com", "yopmail.com"];

  function isGibberish(str) {
    const s = String(str || "").trim();
    const clean = s.replace(/\s+/g, "");
    if (clean.length < 4) return false;
    // Don't penalize URLs in messages
    if (/https?:\/\//i.test(s)) return false;
    const transitions = (s.match(/[a-z][A-Z]/g) || []).length;
    const singleLongToken = s.length >= 14 && !/\s/.test(s) && transitions >= 2;
    // Use >=7 consecutive consonants so real words/names (strengths, Schwartz, McGrath) are never blocked
    const longConsonants = /[bcdfghjklmnpqrstvwxyz]{7,}/i.test(clean);
    const vowels = (clean.match(/[aeiou]/gi) || []).length;
    const lowVowels = clean.length >= 10 && !/\s/.test(s) && vowels / clean.length < 0.2;
    return singleLongToken || longConsonants || lowVowels;
  }

  function isLikelySpam(data) {
    const name = String(data.name || "").trim();
    const email = String(data.email || "").trim().toLowerCase();
    const message = String(data.message || "").trim();
    const honeypot = String(data.honeypot || "").trim();
    const loadedAt = Number(data.form_loaded_at || FORM_LOADED_AT);

    if (honeypot) return "honeypot";
    if (loadedAt > 0 && Date.now() - loadedAt < 2500) return "too_fast";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "invalid_email";

    const parts = email.split("@");
    const local = parts[0] || "";
    const domain = parts[1] || "";
    if (BLOCKED_DOMAINS.indexOf(domain) !== -1) return "blocked_domain";
    if ((domain === "gmail.com" || domain === "googlemail.com") && (local.match(/\./g) || []).length >= 4) {
      return "gmail_dot_trick";
    }

    const isMailingList = name === "(Mailing List)" || message.indexOf("Mailing list signup") === 0;
    if (!isMailingList) {
      if (!name || !message) return "missing_fields";
      if (isGibberish(name)) return "gibberish_name";
      if (isGibberish(message.replace(/\[Opted into Mailing List\]/gi, "").trim())) return "gibberish_message";
    }
    return null;
  }

  function ensureHoneypot(form) {
    if (form.querySelector('input[name="website_hp"]')) return;
    const hp = document.createElement("input");
    hp.type = "text";
    hp.name = "website_hp";
    hp.tabIndex = -1;
    hp.autocomplete = "off";
    hp.setAttribute("aria-hidden", "true");
    hp.style.cssText = "position:absolute;left:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;";
    form.appendChild(hp);
  }

  function logToSheet(payload) {
    try {
      const p = new URLSearchParams();
      const name = payload.name || "";
      const email = payload.email || "";
      const message = payload.message || "";
      const honeypot = payload.honeypot || "";
      p.append("name", name);     p.append("Name", name);
      p.append("email", email);   p.append("Email", email);
      p.append("message", message); p.append("Message", message);
      p.append("source", message);  p.append("Source", message);
      p.append("honeypot", honeypot);
      p.append("form_loaded_at", String(FORM_LOADED_AT));
      fetch(SHEET_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: p.toString()
      });
    } catch (e) {}
  }

  // Handle mailing-list signup forms (index, contact, books)
  document.querySelectorAll(".mailing-list-form").forEach(function (form) {
    ensureHoneypot(form);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const emailEl = form.querySelector('input[type="email"]');
      const nameEl = form.querySelector('input[name="name"]');
      const hpEl = form.querySelector('input[name="website_hp"]');
      const statusEl = form.querySelector(".ml-status");
      const btn = form.querySelector('button[type="submit"]');
      const email = (emailEl && emailEl.value || "").trim();
      const name = (nameEl && nameEl.value || "").trim();
      const honeypot = (hpEl && hpEl.value || "").trim();
      if (!email) return;

      const payload = {
        name: name || "(Mailing List)",
        email: email,
        message: "Mailing list signup — Film & Book Releases (" + (form.dataset.source || location.pathname) + ")",
        honeypot: honeypot,
        form_loaded_at: FORM_LOADED_AT
      };

      if (btn) { btn.disabled = true; btn.textContent = "Subscribing..."; }
      // Silently pretend success if spam so bots move on
      if (!isLikelySpam(payload)) {
        logToSheet(payload);
      }

      setTimeout(function () {
        if (statusEl) {
          statusEl.textContent = "Thanks — you’re on the list for film and book updates.";
          statusEl.style.display = "block";
        }
        form.reset();
        if (btn) { btn.disabled = false; btn.textContent = "Subscribe"; }
      }, 350);
    });
  });

  // Guard and log main contact form submissions before submitting to FormSubmit
  const contactForm = document.querySelector("form.contact-form");
  if (contactForm) {
    ensureHoneypot(contactForm);
    contactForm.addEventListener("submit", function (e) {
      const name = (contactForm.querySelector("#name")?.value || "").trim();
      const email = (contactForm.querySelector("#email")?.value || "").trim();
      const msg = (contactForm.querySelector("#message")?.value || "").trim();
      const hp = (contactForm.querySelector('input[name="website_hp"]')?.value || "").trim();
      const honey = (contactForm.querySelector('input[name="_honey"]')?.value || "").trim();
      const optIn = contactForm.querySelector("#ml-optin")?.checked ? " [Opted into Mailing List]" : "";
      const payload = {
        name: name,
        email: email,
        message: msg + optIn,
        honeypot: hp || honey,
        form_loaded_at: FORM_LOADED_AT
      };
      if (isLikelySpam(payload)) {
        e.preventDefault();
        contactForm.innerHTML = '<p style="color:#7dd3fc;font-weight:600;">Thanks — your message has been sent.</p>';
        return;
      }
      logToSheet(payload);
    });
  }
})();
