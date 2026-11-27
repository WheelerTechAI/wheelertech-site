(function () {
  const measurementId = window.WHEELERTECH_ANALYTICS?.measurementId || '';
  const status = document.getElementById('analytics-status');
  if (!/^G-[A-Z0-9]{6,20}$/.test(measurementId)) return;

  if (status) status.textContent = 'Optional Google Analytics is configured. It runs only when you allow analytics.';

  const storageKey = 'wheelertech-analytics-consent';
  const maxPreferenceAge = 180 * 24 * 60 * 60 * 1000;
  const disableKey = 'ga-disable-' + measurementId;
  const publicPaths = new Set([
    '/', '/index.html', '/services.html', '/claude-practice.html', '/about.html',
    '/work.html', '/contact.html', '/resources.html', '/missionreach-case-study.html',
    '/nonprofit-ai-readiness-checklist.html', '/nonprofit-ai-acceptable-use-policy.html',
    '/privacy.html', '/404.html'
  ]);
  let consent = null;
  let initialized = false;
  let pageViewSent = false;
  let returnFocus = null;
  window[disableKey] = true;

  function readPreference() {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      const age = Date.now() - saved?.savedAt;
      if (age >= 0 && age < maxPreferenceAge && ['accepted', 'rejected'].includes(saved.choice)) {
        return saved.choice;
      }
    } catch {
      // A visitor can still choose for this page if storage is unavailable.
    }
    return null;
  }

  function safePagePath() {
    return publicPaths.has(window.location.pathname) ? window.location.pathname : '/404.html';
  }

  function safePageLocation() {
    return window.location.origin + safePagePath();
  }

  function safeReferrer() {
    if (!document.referrer) return '';
    try {
      const referrer = new URL(document.referrer);
      return referrer.origin;
    } catch {
      return '';
    }
  }

  function campaignParameters() {
    const parameters = new URLSearchParams(window.location.search);
    const campaign = {};
    for (const name of ['source', 'medium', 'campaign']) {
      const value = parameters.get('utm_' + name);
      if (value && /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(value)) {
        campaign[name === 'campaign' ? 'campaign_name' : 'campaign_' + name] = value;
      }
    }
    return campaign;
  }

  function sendEvent(name) {
    if (consent !== 'accepted' || !initialized || window[disableKey]) return;
    window.gtag('event', name, {
      page_location: safePageLocation(),
      page_path: safePagePath(),
      page_referrer: safeReferrer(),
      ...campaignParameters()
    });
  }

  function startAnalytics() {
    window[disableKey] = false;
    if (!initialized) {
      window.dataLayer = window.dataLayer || [];
      window.gtag = function () { window.dataLayer.push(arguments); };
      window.gtag('consent', 'default', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
      window.gtag('js', new Date());
      window.gtag('config', measurementId, {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false,
        page_location: safePageLocation(),
        page_referrer: safeReferrer(),
        ...campaignParameters()
      });
      const script = document.createElement('script');
      script.async = true;
      script.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
      document.head.appendChild(script);
      initialized = true;
    }
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    if (!pageViewSent) {
      sendEvent('page_view');
      pageViewSent = true;
    }
  }

  function stopAnalytics() {
    window[disableKey] = true;
    if (initialized) window.gtag('consent', 'update', { analytics_storage: 'denied' });
  }

  const banner = document.createElement('section');
  banner.className = 'analytics-banner';
  banner.setAttribute('aria-labelledby', 'analytics-consent-title');
  banner.hidden = true;
  banner.innerHTML = '<div><h2 id="analytics-consent-title">Optional Website Analytics</h2>' +
    '<p>Allow page-view and inquiry-event measurement to help improve this site. We do not send form contents. ' +
    '<a href="/privacy.html#optional-analytics">Read the privacy notice</a>.</p></div>' +
    '<div class="analytics-actions"><button type="button" class="btn btn-outline" data-consent="rejected">Reject Analytics</button>' +
    '<button type="button" class="btn btn-primary" data-consent="accepted">Allow Analytics</button></div>';
  document.body.appendChild(banner);

  function setBannerVisible(visible) {
    banner.hidden = !visible;
    document.body.classList.toggle('analytics-prompt-open', visible);
  }

  function chooseConsent(choice) {
    consent = choice;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({ choice: choice, savedAt: Date.now() }));
    } catch {
      // The choice still applies for this page without local storage.
    }
    if (choice === 'accepted') startAnalytics();
    else stopAnalytics();
    setBannerVisible(false);
    if (returnFocus) returnFocus.focus();
    returnFocus = null;
  }

  banner.querySelectorAll('[data-consent]').forEach(function (button) {
    button.addEventListener('click', function () { chooseConsent(button.dataset.consent); });
  });

  document.querySelectorAll('.privacy-settings').forEach(function (button) {
    button.hidden = false;
    button.addEventListener('click', function () {
      returnFocus = button;
      setBannerVisible(true);
      banner.querySelector('button').focus();
    });
  });

  window.addEventListener('storage', function (event) {
    if (event.key !== storageKey && event.key !== null) return;
    consent = readPreference();
    if (consent === 'accepted') startAnalytics();
    else stopAnalytics();
    setBannerVisible(consent === null);
  });

  document.addEventListener('wheelertech:contact-success', function () { sendEvent('generate_lead'); });
  document.addEventListener('click', function (event) {
    const link = event.target.closest('a');
    if (!link) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin === window.location.origin && destination.pathname === '/contact.html') {
      sendEvent('discovery_call_click');
    }
  });

  consent = readPreference();
  if (consent === 'accepted') startAnalytics();
  else if (consent === null) setBannerVisible(true);
})();