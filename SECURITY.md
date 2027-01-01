# Security & Privacy Architecture / Безопасность и приватность

- **Profile Isolation & Integrity:** The KRbrowser user profile (`Data`) is isolated from other browsers. Real secrets must never be used in automated tests. Always verify release archives against `SHA256.txt` before extraction; in-app updates verify **ECDSA P-256** signatures (`KRUPDATE1` / `KRSETUP1`) in addition to **SHA-256**.
- **Media Hunter:** Holds candidate media URLs strictly in memory/session until navigation or tab close (they may contain temporary signed tokens). Downloads run through Chromium's native network context and honor active VPN/Kill Switch settings.
- **Encrypted Backups (`KRBOARD2`):**
  - Current format uses an 8-byte ASCII header `KRBOARD2`, a random 16-byte salt, and a random 12-byte IV (`36`-byte header authenticated in full as AAD).
  - Encrypted with **AES-256-GCM** (128-bit authentication tag) using a key derived via **PBKDF2-HMAC-SHA256** (`600,000` iterations, UTF-8 password without trimming or normalization) through Web Crypto.
  - Legacy `KRBOARD1` files remain readable for backward-compatible import; all new exports are written in `KRBOARD2`.
  - Covers Speed Dial, appearance, bookmarks, tabs, optional browsing history (up to 60,000 visits), ad-block rules, per-tab volume, site themes, privacy modes/exceptions, subtitle settings, download categories, language, `reduced_motion`, and Memory Saver exclusions (sensitive items such as custom NUC hosts require explicit confirmation).
  - **Excluded from backups:** passwords (export separately via Password Manager CSV), payment cards, cookies, DPAPI-protected VPN keys, and third-party extension data.
  - Restore runs only after integrity verification, URL/field validation, and explicit user confirmation. Does not protect against local malware already running on the host OS or guarantee immediate zeroization in JS heap memory. References: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html and https://developer.mozilla.org/en-US/docs/Web/API/AesGcmParams.
- **Built-in VPN Client (`KRNet` / `sing-box`):**
  - Verified in linked binaries via `vpn/native-test.cjs`. KRNet is a **VPN client** requiring the user's own VPN server or subscription — no bundled proxy servers are provided.
  - The WebUI handler is scoped to the internal third-party NTP controller and rejects private and child profiles. Only named broker operations are accepted and mutations require transient user activation.
  - The broker process inherits only anonymous pipes and a null diagnostics handle (no shell or HTTP management server). Stored server links are encrypted with Windows DPAPI (protects stored keys on disk, not clipboard, page memory, or crash dumps).
  - Profile proxy (`socks5://127.0.0.1:<port>`) and WebRTC leak protection (`disable_non_proxied_udp`) apply strictly inside KRbrowser without changing Windows system proxy settings. On unexpected broker termination while Kill Switch is enabled, a fail-closed loopback sentinel blocks fallback leaks until reconnect or manual Disconnect.
- **KR Translate (Local Subtitles & Opt-In Voiceover):**
  - **Local subtitles** run 100% locally via `127.0.0.1` on an ephemeral port with a per-session `X-KR-Token` header and parent-PID watchdog; zero background processes remain when off.
  - **Opt-in cloud voiceover** sends only the canonical public video URL, duration, and selected languages to an external unofficial Yandex endpoint on explicit user click (**Voice** / **Both**). Cookies, page tokens, and system audio are never sent; disabled in Incognito. Do not use cloud voiceover on private/confidential links.
