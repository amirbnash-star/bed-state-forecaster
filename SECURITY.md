# Security policy

## Design

Bed State Forecaster is a static, client-side web app.

- **No backend.** There is no server code, database, account system or API. GitHub Pages serves static files only.
- **No tracking.** No analytics, no cookies, no third-party scripts or fonts. Fonts are self-hosted.
- **No data leaves the browser.** Simulations and calibration run in Web Workers on the user's device. Settings are kept in the browser's `localStorage` on that device only. A shared scenario link carries its inputs inside the URL fragment (`#…`), which browsers do not send to the server.
- **Content Security Policy.** The built page sets `default-src 'self'` with `object-src 'none'`, `base-uri 'self'` and `form-action 'none'`, so it cannot load or send to any other origin.
- **Untrusted input.** CSV files are limited to 2 MB / 5,000 rows and parsed strictly (dates, non-negative numbers, no formulas). Shared links are size-limited, version-checked, decompressed with an output cap and validated against a schema. User text is never rendered as HTML (`dangerouslySetInnerHTML` and `innerHTML` are blocked by lint rules).

## Data you put in

The Calibrate screen accepts **aggregate daily counts only** (admissions, discharges, occupied beds, patients with no criteria to reside). Never enter patient-identifiable data.

## Supported versions

Only the latest version on the `main` branch, deployed to GitHub Pages, is supported.

## Reporting a vulnerability

Please report security issues privately through GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Do not open a public issue.

Please include steps to reproduce and the browser you used. You should receive a reply within 7 days.
