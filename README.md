# Wheeler Tech AI Website

Static HTML, CSS, and JavaScript for [wheelertech.ai](https://wheelertech.ai/). When `main` changes, CI validates the site and stages an allowlisted public artifact for Azure Static Web Apps. No bundler or JavaScript framework is required.

## Local Development

Use Node.js 22 or later. Install development dependencies with `npm ci`, then start the local preview with `npm start`. The preview serves only public website files and mirrors the homepage redirect and custom 404 behavior.

- `npm test`: validate HTML and run metadata, local-link, asset, and routing checks.
- `npm run test:browser`: run desktop, mobile, accessibility, contact, and analytics checks with Playwright. Contact and analytics requests are intercepted; tests do not send real inquiries.
- `npm run build`: run the static checks and copy public website files into the ignored deployment artifact directory. Azure uploads only that artifact, without dependencies, tests, or development documentation.

Browser tests can use an installed Microsoft Edge. On other machines, install Playwright's Chromium with `npx playwright install chromium`, or set `PLAYWRIGHT_BROWSER_PATH` to an installed Chromium-based browser executable.

## Content and Design

- The public resources are [the readiness checklist](nonprofit-ai-readiness-checklist.html) and [the acceptable use policy starter](nonprofit-ai-acceptable-use-policy.html). Both are ungated and support printing or saving as PDF.
- [The MissionReach brief](missionreach-case-study.html) uses the platform and architectural facts already documented on the site. Do not add testimonials, pricing, measured outcomes, or partner authorization without evidence and permission.
- Original background graphics are [the mission network](assets/images/mission-network.svg) and [the mission contours](assets/images/mission-contours.svg). They are decorative CSS backgrounds, stay static, and fade on small screens. Reading and printing do not depend on them.
- [The social card source](assets/images/social-card.svg) and its checked-in PNG are 1200 by 630 pixels. Keep the generated image dimensions consistent with the page metadata when updating the artwork.
- Preserve the navy-and-gold palette, Inter body text, and Plus Jakarta Sans headings. Use darker gold for small text on light backgrounds.

## Contact Form

[The contact page](contact.html) posts to the existing Formspree endpoint `https://formspree.io/f/mrerkank`. [Shared JavaScript](js/main.js) adds pending, success, timeout, and error feedback without a second SDK handler. The native POST action remains available if JavaScript fails or is disabled.

The form asks for name, email, organization, and a short message, with an optional referral source. It does not subscribe an inquiry to marketing emails. Confirm any Formspree account-level required fields match these names and use a deliberate owner-approved test to verify delivery to the intended inbox after deployment. Automated tests use mocked submissions only.

## Analytics: Disabled Until Configured

[Analytics configuration](js/analytics-config.js) has an empty `measurementId`. No Google Analytics request, consent prompt, or analytics local-storage write occurs until the site owner supplies its own valid GA4 ID.

To enable measurement:

1. Create or select an owned GA4 web stream, and set `measurementId` to its `G-…` identifier.
2. In that stream, **disable Enhanced Measurement and automatic form, click, search, and history/page-view tracking**. This implementation sends its own minimized events. Do not add another tag manager or auto-tracking script.
3. Keep Google Signals and advertising features off, and choose an appropriate retention setting in the GA account. Review [the privacy notice](privacy.html) against the account's configuration.
4. Test rejection and acceptance. The Google script loads only after affirmative consent. Visitors can change the preference from the footer; the preference expires after 180 days.
5. Mark `generate_lead` as a key event in GA4. The other implemented events are `page_view` and `discovery_call_click`.

Events use the page URL without its query string or fragment and a minimized referrer. Only `utm_source`, `utm_medium`, and `utm_campaign` are accepted, and only with short alphanumeric, underscore, or hyphen values. Never place personal information in campaign values. Names, email addresses, organizations, message text, and self-reported referral answers are not sent to analytics.

These events measure inquiries, not booked appointments or revenue. Confirm those outcomes in the business's follow-up records.

## Search and Launch Checks

- Verify ownership in Google Search Console and Bing Webmaster Tools, then submit [the sitemap](sitemap.xml). Verification requires the site owner's accounts; no verification token is fabricated here.
- Canonicals use `https://wheelertech.ai/`. If both the bare and `www` domains are enabled, configure one host-level redirect in the hosting/domain setup. The repository does not assume a host redirect is already present.
- Check that `/index.html` redirects to `/` and unknown URLs return the custom HTTP 404, including nested URLs.
- Check the new social preview, navigation on mobile, keyboard focus, printed guides, and contact feedback after deployment.
- Keep `lastmod`, article dates, and structured data in sync with substantive content changes. Search engines decide indexing and rankings; metadata is not a traffic guarantee.
