<div align="center">
  <img src="icons/logo-mark.svg" alt="Unmask logo" width="64" height="64">
  <h1>unmask</h1>
  <p><strong>Free privacy and security tools that run in your browser. Nothing is uploaded.</strong></p>
  <p>
    <a href="https://un-mask.netlify.app/">Live Site</a> ·
    <a href="#tools">Tools</a> ·
    <a href="#run-locally">Run Locally</a> ·
    <a href="LICENSE">MIT License</a>
  </p>
</div>

---

## Why Unmask?

Most online utilities ask you to upload your photos, paste live links, or hand over sensitive text to a remote server. **Unmask** runs 100% client-side in vanilla HTML, CSS, and JavaScript—zero frameworks, zero build steps, zero tracking, and zero uploads.

## Tools

| Tool | What it does |
| --- | --- |
| **Metadata viewer** | Inspect and strip hidden EXIF, GPS, device, author, and edit history from photos (JPG, PNG, WebP, HEIC), videos, PDFs, Office files, and MP3s. |
| **Link inspector** | Break down URLs to spot look-alike/punycode domains, hidden `@` logins, redirects, IP loggers, and tracking parameters without opening the link. |
| **Hash checker** | Compute MD5, SHA-1, SHA-256, and SHA-512 locally for files or text and compare against a trusted hash. |
| **Header analyzer** | Parse raw email headers or `.eml` files to check SPF, DKIM, DMARC, ARC, spoofing clues, and hop-by-hop delivery delays. |
| **QR code inspector** | Decode QR code images (with a pure-JS Reed-Solomon fallback for Brave/Firefox) to inspect URLs, Wi-Fi payloads, and text before scanning. |
| **Image redactor** | Permanently black out or pixelate sensitive areas on an image and export a clean PNG/JPEG with all metadata stripped. |
| **Password & passphrase** | Check password entropy and common leak patterns offline, or generate random passwords and passphrases using `crypto.getRandomValues`. |
| **Hidden text unmasker** | Reveal invisible zero-width watermarks, Unicode Tag-block smuggling, Bidi overrides, and look-alike homoglyphs while preserving real emojis. |
| **Clipboard inspector** | Inspect every MIME layer on your clipboard (`text/html`, `text/rtf`, `text/plain`, images) for tracking pixels, RTF metadata leaks, and disguised links. |
| **SVG inspector** | Audit `.svg` files for `<script>` tags, `on*` handlers, `<foreignObject>`, external tracking URLs, and metadata, then download a sanitized copy. |

## Technical Highlights

- **Zero dependencies:** Pure vanilla ES6+, semantic HTML, and CSS custom properties.
- **Browser APIs used:** Web Crypto (`crypto.subtle`), HTML5 `<canvas>`, `DOMParser`, `Intl.Segmenter`, `Clipboard` API, and `BarcodeDetector` with a custom pure-JS GF(256) Reed-Solomon QR decoder fallback.
- **Accessible & responsive:** Keyboard-navigable, `aria-live` status feedback, and `prefers-reduced-motion` support.

## Run Locally

Because tools using `crypto.subtle` require a secure context (`http://localhost` or `https://`), serve the folder with any static server:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Project Structure

```text
UnMask/
├── index.html          # Tool directory
├── about.html          # Live browser exposure demo
├── contact.html        # Contact & feedback
├── css/                # Shared theme & page styles
├── js/                 # Shared navigation & tile interactions
├── icons/              # Logo mark, favicons, and social preview
└── tools/              # Self-contained tool modules (html/css/js)
```

## License

Released under the [MIT License](LICENSE).
