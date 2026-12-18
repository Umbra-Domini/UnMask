<div align="center">
  <img src="icons/logo-mark.svg" alt="Unmask logo" width="68" height="68">
  <h1>unmask</h1>
  <p><strong>Free privacy and security tools that run in your browser. Your files are never uploaded.</strong></p>
  <p>
    <img src="https://img.shields.io/badge/dependencies-zero-5FFFBF?style=flat-square&labelColor=002B36" alt="Zero dependencies">
    <img src="https://img.shields.io/badge/execution-100%25%20client--side-27c93f?style=flat-square&labelColor=002B36" alt="100% client-side">
    <img src="https://img.shields.io/badge/license-MIT-93A1A1?style=flat-square&labelColor=002B36" alt="MIT License">
  </p>
  <p>
    <a href="https://un-mask.netlify.app/">Live Demo</a> ·
    <a href="#tools">Tools</a> ·
    <a href="#engineering">Engineering</a> ·
    <a href="#network-requests">Network Requests</a> ·
    <a href="#run-locally">Run Locally</a> ·
    <a href="SECURITY.md">Security</a>
  </p>
</div>

---

## Overview

Most online utilities ask you to upload your photos, paste live links, or send sensitive files to a remote server. **Unmask** is a suite of 10 privacy and security tools that run entirely inside your browser using vanilla HTML, CSS, and JavaScript, with no frameworks, no build step, and no analytics. Your files, images, text, and clipboard contents never leave your device. The only network requests are listed under [Network Requests](#network-requests).

## Tools

| Tool | Purpose |
| --- | --- |
| **Metadata viewer** | View and strip EXIF, GPS, device, author, and edit history from photos (JPG, PNG, WebP, HEIC), videos, PDFs, Office files, and MP3s. |
| **Link inspector** | Break down URLs to spot look-alike/punycode domains, hidden `@` logins, redirects, IP loggers, and tracking parameters without opening the link. |
| **Hash checker** | Compute MD5, SHA-1, SHA-256, and SHA-512 locally for files or text and verify them against a trusted hash. |
| **Header analyzer** | Parse raw email headers or `.eml` files to check SPF, DKIM, DMARC, ARC, spoofing clues, and hop-by-hop delivery delays. |
| **QR code inspector** | Decode QR code images locally (using `BarcodeDetector` with a pure-JS Reed-Solomon fallback) to inspect URLs, Wi-Fi configs, and text before scanning. |
| **Image redactor** | Permanently black out or pixelate sensitive areas on an image and export a clean PNG or JPEG with all metadata stripped. |
| **Password & passphrase** | Check password entropy and common leak patterns offline, or generate random passwords and passphrases via `crypto.getRandomValues`. |
| **Hidden text unmasker** | Reveal invisible zero-width watermarks, Unicode Tag-block smuggling, Bidi overrides, and look-alike homoglyphs while preserving real emojis. |
| **Clipboard inspector** | Inspect every MIME layer on your clipboard (`text/html`, `text/rtf`, `text/plain`, images) for tracking pixels, RTF metadata leaks, and disguised links. |
| **SVG inspector** | Audit `.svg` files for `<script>` tags, `on*` handlers, `<foreignObject>`, external tracking URLs, and metadata, then download a sanitized copy. |

## Engineering

- **Zero dependencies:** Written in modular ES6+, semantic HTML, and CSS custom properties with no external runtime libraries.
- **Native browser APIs:** Uses Web Crypto (`crypto.subtle`), HTML5 `<canvas>`, `DOMParser` (isolated XML/HTML parsing), `Intl.Segmenter`, the Async Clipboard API, and `BarcodeDetector` paired with a custom pure-JS GF(256) Reed-Solomon QR decoder.
- **Security by design:** Active content (SVGs, pasted HTML, suspicious URLs) is never executed or fetched by default.
- **Auditable:** There is no build step, so the files in this repo are the files served on the live site.
- **Accessible & responsive:** Keyboard-navigable controls, `aria-live` status announcements, and `prefers-reduced-motion` support.

## Network Requests

Everything you analyze stays on your device. These are the only network requests the site makes, so you can verify them in the source and in your browser's network tab:

| Request | When | What is sent | Where |
| --- | --- | --- | --- |
| **Blocklist download** (Link inspector) | Automatically when the Link inspector page loads. Cached in `localStorage` for 24 hours. | Nothing from you. It is a plain `GET` for a public text file, but like any request, the host can see your IP address. | `raw.githubusercontent.com/Umbra-Domini/threat-lists` |
| **Online link check** (Link inspector) | Only if you click **Check online** and confirm the warning. | The link you entered. The part after `?` is left out unless you tick the box. | An Unmask check service hosted on Cloudflare Workers, which looks up the domain and the abuse.ch URLhaus blocklist. Links are not kept. |
| **Contact form** | Only when you submit the form on the contact page. | The name, email, and message you typed. | Netlify Forms |

No other tool makes network requests. There are no analytics, trackers, third-party scripts, or external fonts. If the blocklist download fails, the Link inspector falls back to its built-in lists.

## Run Locally

Tools that use `crypto.subtle` require a secure context (`http://localhost` or `https://`). Serve the project root with any static HTTP server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Project Structure

```text
UnMask/
├── index.html          # Tool directory
├── about.html          # Live browser exposure demo
├── contact.html        # Contact and feedback
├── css/                # Shared theme and page styles
├── js/                 # Shared navigation and tile interactions
├── icons/              # Logo mark, favicons, and social preview
├── SECURITY.md         # How to report vulnerabilities
├── LICENSE             # MIT License
└── tools/              # Self-contained tool modules (html/css/js)
```

## Contributing

Bug reports, new detection ideas, and file-format fixes are welcome. Open an issue or a pull request. Please keep the project dependency-free and client-side, and do not add any request that sends user data anywhere without an explicit opt-in.

## Security

Found a vulnerability? Please report it privately. See [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).
