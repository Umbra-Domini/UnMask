# Security Policy

Unmask is a privacy and security toolkit, so security reports are taken seriously.

## Supported versions

Only the latest version on the `main` branch (the one deployed at https://un-mask.netlify.app/) is supported. There are no versioned releases.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report privately using either of these:

1. **GitHub private reporting:** go to the repository's **Security** tab and click **Report a vulnerability**.
2. **Email:** ManraajSingh@proton.me with the subject line `Unmask security report`.

Please include:

- Which tool is affected (for example, Link inspector or SVG inspector)
- Steps to reproduce, or a proof-of-concept file or URL
- The browser and version you tested in
- What you think the impact is

You can expect an acknowledgement within **7 days**. I'll keep you updated while the issue is investigated and fixed, and I'm happy to credit you in the fix notes if you'd like.

## What counts as a vulnerability

Examples of things I want to hear about:

- Cross-site scripting (XSS) or any way an uploaded file, pasted content, or crafted URL can run code inside a tool
- A tool that sends file contents, text, or other user data anywhere without the user clearly opting in
- A way to make the site load third-party scripts or tracking resources
- Bypasses of the SVG sanitizer, URL parsing, or hidden-text detection that cause a tool to report something unsafe as safe
- Problems with the optional online link check that expose user data or let it be abused

Not in scope:

- Missing detections for brand-new phishing or malware techniques (feel free to open a normal issue or PR instead)
- Findings that need a modified browser, a malicious browser extension, or physical access to the device
- Denial of service through very large local files (everything runs in your own browser)
- Reports from automated scanners with no demonstrated impact

## Privacy design promises

These are the properties the project aims to keep, and breaking any of them is treated as a security bug:

- All analysis runs locally in the browser.
- Files, images, text, and clipboard contents are never uploaded.
- Active content (SVG scripts, pasted HTML, suspicious URLs) is never executed or fetched by default.
- The only network requests are the ones documented in the README. Anything beyond them needs an explicit user action.
- No analytics or tracking.

## Verifying what you are running

The live site is built directly from this repository with no build step, so the files served are the files in the repo. You can compare any file at https://un-mask.netlify.app/ with the matching file on GitHub, or run the project locally (see the README).
