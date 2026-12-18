(() => {
  const form = document.getElementById('contact-form');
  const button = document.getElementById('send');
  const status = document.getElementById('status');
  if (!form) return;

  const fields = [
    { id: 'name', required: 'Name is required.' },
    { id: 'email', required: 'Email is required.', invalid: 'Enter a valid email address.' },
    { id: 'message', required: 'Message is required.' }
  ].map((f) => ({
    ...f,
    input: document.getElementById(f.id),
    error: document.getElementById(f.id + '-error'),
    wrap: document.getElementById(f.id + '-wrap')
  }));

  const say = (text, kind) => {
    status.textContent = text;
    status.className = 'status' + (kind ? ' ' + kind : '');
  };

  const SHOW_MS = 5000;
  const FADE_MS = 650;

  const showError = (f, text) => {
    clearTimeout(f.timer);
    clearTimeout(f.wipe);
    f.error.textContent = text;
    f.wrap.classList.add('show');
    f.input.setAttribute('aria-invalid', 'true');
    f.timer = setTimeout(() => clearError(f), SHOW_MS);
  };

  const clearError = (f) => {
    clearTimeout(f.timer);
    clearTimeout(f.wipe);
    f.wrap.classList.remove('show');
    f.input.removeAttribute('aria-invalid');
    f.wipe = setTimeout(() => { f.error.textContent = ''; }, FADE_MS);
  };

  const validate = () => {
    let firstBad = null;
    fields.forEach((f) => {
      clearError(f);
      const value = f.input.value.trim();
      if (!value) {
        showError(f, f.required);
      } else if (f.invalid && !f.input.checkValidity()) {
        showError(f, f.invalid);
      } else {
        return;
      }
      if (!firstBad) firstBad = f;
    });
    return firstBad;
  };

  fields.forEach((f) => f.input.addEventListener('input', () => clearError(f)));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    say('');

    const bad = validate();
    if (bad) {
      bad.input.focus();
      return;
    }

    button.disabled = true;
    say('Sending...');

    try {
      const formData = new FormData(form);
      const res = await fetch('/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(formData).toString()
      });

      if (res.ok) {
        form.reset();
        say('Message sent. Thank you.', 'ok popup');
        setTimeout(() => {
          say('');
        }, 2000);
      } else {
        say('Could not send your message. Please try again.', 'err');
      }
    } catch {
      say('Network error. Please try again.', 'err');
    } finally {
      button.disabled = false;
    }
  });
})();