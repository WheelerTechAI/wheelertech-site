// Shared navigation and the progressively enhanced contact form.
document.documentElement.classList.add('js');

const navToggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');
const mobileNavigation = window.matchMedia('(max-width: 1024px)');

function setNavigationOpen(open) {
  if (!navToggle || !navLinks) return;
  navLinks.classList.toggle('open', open);
  navToggle.setAttribute('aria-expanded', String(open));
  navToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
}

if (navToggle && navLinks) {
  navToggle.addEventListener('click', function () {
    setNavigationOpen(navToggle.getAttribute('aria-expanded') !== 'true');
  });
  navLinks.addEventListener('click', function (event) {
    if (event.target.closest('a')) setNavigationOpen(false);
  });
}

const serviceDropdown = document.querySelector('.nav-item-dropdown');
const serviceToggle = document.querySelector('.nav-dropdown-toggle');
const serviceMenu = document.querySelector('.nav-dropdown');

function setServicesOpen(open) {
  if (!serviceDropdown || !serviceToggle || !serviceMenu) return;
  serviceDropdown.classList.toggle('is-open', open);
  serviceToggle.setAttribute('aria-expanded', String(open));
  serviceMenu.hidden = !open;
}

if (serviceDropdown && serviceToggle && serviceMenu) {
  serviceToggle.addEventListener('click', function () {
    setServicesOpen(serviceToggle.getAttribute('aria-expanded') !== 'true');
  });
  serviceDropdown.addEventListener('pointerenter', function (event) {
    if (!mobileNavigation.matches && event.pointerType === 'mouse') setServicesOpen(true);
  });
  serviceDropdown.addEventListener('pointerleave', function () {
    if (!serviceDropdown.contains(document.activeElement)) setServicesOpen(false);
  });
  serviceDropdown.addEventListener('focusout', function (event) {
    if (!serviceDropdown.contains(event.relatedTarget)) setServicesOpen(false);
  });
}

document.addEventListener('click', function (event) {
  if (!event.target.closest('.nav')) setNavigationOpen(false);
  if (!event.target.closest('.nav-item-dropdown')) setServicesOpen(false);
});

document.addEventListener('keydown', function (event) {
  if (event.key !== 'Escape') return;
  if (serviceToggle && serviceToggle.getAttribute('aria-expanded') === 'true') {
    setServicesOpen(false);
    serviceToggle.focus();
  } else if (navToggle && navToggle.getAttribute('aria-expanded') === 'true') {
    setNavigationOpen(false);
    navToggle.focus();
  }
});

mobileNavigation.addEventListener('change', function () {
  setNavigationOpen(false);
  setServicesOpen(false);
});

const currentPath = window.location.pathname.split('/').pop() || 'index.html';
document.querySelectorAll('.nav-links a').forEach(function (link) {
  if (link.getAttribute('href') === currentPath) {
    link.classList.add('active');
    link.setAttribute('aria-current', 'page');
  }
});

document.querySelectorAll('[data-print-guide]').forEach(function (button) {
  button.addEventListener('click', function () { window.print(); });
});

const form = document.getElementById('contact-form');
const formSuccess = document.getElementById('form-success');
const formError = document.getElementById('form-error');

if (form && formSuccess && formError) {
  let submitting = false;
  const submitButton = form.querySelector('button[type="submit"]');

  form.addEventListener('submit', async function (event) {
    event.preventDefault();
    if (submitting || !form.reportValidity()) return;

    submitting = true;
    formError.hidden = true;
    formSuccess.hidden = true;
    form.setAttribute('aria-busy', 'true');
    submitButton.disabled = true;
    submitButton.textContent = 'Sending…';

    const controller = new AbortController();
    const timeout = window.setTimeout(function () { controller.abort(); }, 15000);

    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });

      if (!response.ok) throw new Error('Submission failed');

      form.reset();
      form.hidden = true;
      formSuccess.hidden = false;
      formSuccess.focus();
      document.dispatchEvent(new CustomEvent('wheelertech:contact-success'));
    } catch (error) {
      const message = error.name === 'AbortError'
        ? 'The request timed out. Your message has not been confirmed. Please try again or email bill@wheelertech.ai.'
        : 'We could not confirm delivery. Please try again or email bill@wheelertech.ai.';
      formError.textContent = message;
      formError.hidden = false;
      formError.focus();
    } finally {
      window.clearTimeout(timeout);
      submitting = false;
      form.removeAttribute('aria-busy');
      submitButton.disabled = false;
      submitButton.textContent = 'Request a Discovery Call';
    }
  });
}
