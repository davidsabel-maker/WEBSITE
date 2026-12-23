(function () {
  const SHEET_URL = "https://script.google.com/macros/s/AKfycbzVUJWd5sPeP6YVETC28hBzfGWjkB_LtTI8jtmNm4I1XW0nvhK6FvCeKUWfUywx1w-L/exec";

  function logToSheet(payload) {
    try {
      // Send as classic form fields (what Apps Script reads via e.parameter),
      // with several key spellings so it matches whatever the sheet script expects.
      const p = new URLSearchParams();
      const name = payload.name || "";
      const email = payload.email || "";
      const message = payload.message || "";
      p.append("name", name);   p.append("Name", name);
      p.append("email", email); p.append("Email", email);
      p.append("message", message); p.append("Message", message);
      p.append("source", message);  p.append("Source", message);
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
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      const emailEl = form.querySelector('input[type="email"]');
      const nameEl = form.querySelector('input[name="name"]');
      const statusEl = form.querySelector(".ml-status");
      const btn = form.querySelector('button[type="submit"]');
      const email = (emailEl && emailEl.value || "").trim();
      const name = (nameEl && nameEl.value || "").trim();
      if (!email) return;

      if (btn) { btn.disabled = true; btn.textContent = "Subscribing..."; }
      logToSheet({
        name: name || "(Mailing List)",
        email: email,
        message: "Mailing list signup — Film & Book Releases (" + (form.dataset.source || location.pathname) + ")"
      });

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

  // Also log main contact form submissions to the Google Sheet before submitting to FormSubmit
  const contactForm = document.querySelector("form.contact-form");
  if (contactForm) {
    contactForm.addEventListener("submit", function () {
      const name = (contactForm.querySelector("#name")?.value || "").trim();
      const email = (contactForm.querySelector("#email")?.value || "").trim();
      const msg = (contactForm.querySelector("#message")?.value || "").trim();
      const optIn = contactForm.querySelector("#ml-optin")?.checked ? " [Opted into Mailing List]" : "";
      logToSheet({ name: name, email: email, message: msg + optIn });
    });
  }
})();
