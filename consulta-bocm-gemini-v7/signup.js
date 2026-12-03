const banner = document.querySelector('#signup-banner');
const form = document.querySelector('#signup-form');
const status = document.querySelector('#signup-status');
const button = document.querySelector('#signup-submit');
const dismissedKey = 'bocmi-signup-dismissed';

function dismiss() {
  banner.hidden = true;
  try { sessionStorage.setItem(dismissedKey, '1'); } catch { /* Private browsing. */ }
}

document.querySelector('#signup-close').addEventListener('click', dismiss);
document.querySelector('#signup-later').addEventListener('click', dismiss);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  status.textContent = '';
  button.disabled = true;
  try {
    const response = await fetch('/api/subscribe', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: form.elements.namedItem('email').value.trim(),
        consent: form.elements.namedItem('consent').checked,
        website: form.elements.namedItem('website').value })
    });
    if (!response.ok) throw new Error('No pudimos registrar la solicitud. Inténtalo más tarde.');
    form.reset();
    status.textContent = 'Solicitud recibida. Revisaremos tu alta.';
    button.hidden = true;
    document.querySelector('.signup-consent').hidden = true;
    document.querySelector('#signup-email').hidden = true;
    document.querySelector('label[for="signup-email"]').hidden = true;
    document.querySelector('#signup-later').textContent = 'Cerrar';
    try { sessionStorage.setItem(dismissedKey, '1'); } catch { /* Private browsing. */ }
  } catch (error) {
    status.textContent = error.message;
  } finally { button.disabled = false; }
});

let dismissed = false;
try { dismissed = sessionStorage.getItem(dismissedKey) === '1'; } catch { /* Private browsing. */ }
if (!dismissed) {
  fetch('/api/subscribe', { headers: { Accept: 'application/json' } })
    .then(response => response.ok ? response.json() : null)
    .then(data => { if (data?.enabled) banner.hidden = false; })
    .catch(() => { /* An unavailable signup must not affect bulletin searches. */ });
}
