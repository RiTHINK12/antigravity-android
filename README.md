<div align="center">

  <p>
    <b>English</b> &nbsp;&bull;&nbsp; <a href="README.ru.md">Русский</a>
  </p>

  <br/>

  <img src="docs/assets/logo.png" alt="Antigravity" width="88" height="88" style="border-radius: 20px;" />

  # Antigravity for Android — PC-Parity Edition

**Autonomous AI IDE & coding agent running natively on Android ARM64 (Bionic + GLIBC), upgraded with full PC-parity UI, multi-tab Chromium browser, working bash/Python/Git/Node terminal, 136-plugin Customizations catalog, and interactive notification controls.**

  [![Android](https://img.shields.io/badge/Android-7.0%2B-3DDC84?style=flat-square&logo=android&logoColor=white)](https://android.com)
  [![Arch](https://img.shields.io/badge/ARM64-v8.0--A%2B-blue?style=flat-square)](https://arm.com)
  [![Version](https://img.shields.io/badge/Version-2.4.1-blueviolet?style=flat-square)](https://github.com/RiTHINK12/antigravity-android/releases)
  [![License](https://img.shields.io/badge/License-Apache_2.0-orange?style=flat-square)](LICENSE)

  <br/>

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/hero_dark.png">
    <source media="(prefers-color-scheme: light)" srcset="docs/assets/hero_light.png">
    <img alt="Antigravity Interface" src="docs/assets/hero_dark.png" width="100%" style="border-radius: 12px; border: 1px solid rgba(128,128,128,0.2);" />
  </picture>

</div>

---

## Credits & Open-Source Invitation

- **PC-Parity Edition Maintainer:** **[@RiTHINK12](https://github.com/RiTHINK12)** ([RiTHINK12/antigravity-android](https://github.com/RiTHINK12/antigravity-android)).
- **Original Base Project:** Built upon **[@werdio325-png/antigravity-android](https://github.com/werdio325-png/antigravity-android)**. Full credit to the original author for the bare-metal Android Bionic + GLIBC runtime (`libloader.so`, `liblse_compat.so`), `pkg` package manager, `agy-daemon`, `modules/*` build pipeline, and core `language_server` patches.
- **Browser Automation Model:** Inspired by **[vercel-labs/agent-browser](https://github.com/vercel-labs/agent-browser)** (`open`, `snapshot -i`, `click @e1`, `fill`, `scroll`), implemented natively on Android Chromium `WebView`.
- **Verification & Reliability:** Bundled **GRAVITAS** skills & slash workflows (`/gravitas`, `/gravitas-highstakes`, `/gravitas-python`, `/gravitas-typescript`).
- **Contribute:** Pull requests, bug reports, UI improvements, and new plugin integrations are warmly invited—help make Antigravity on Android even better!

---

## Base Upstream vs. This Edition (What Changed)

| Area | Original Base (`v2.4.1` Upstream) | What We Added & Fixed |
| :--- | :--- | :--- |
| **UI & Settings** | Mobile-trimmed layout; several PC Settings screens hidden | **26/26 PC-parity unlocks**: `General`, `Appearance`, `Notifications`, `Models`, `Developer`, `Project`, `Conversations`, `Shortcuts`, `Security Preset` (`Default`, `Full Machine`, `Turbo Mode`) |
| **Built-in Browser** | External/standalone handoff only; no Aux Pane multi-tab | **PC-style multi-tab Chromium `WebView`** inside Right Auxiliary Pane (`[Tab] [+]`), 60fps open/close tracking, auto-hide behind `Settings`/modals |
| **AI Browser Control** | JS-only clicks; video Play blocked; `file://` & uploads didn't work | **Real Android `MotionEvent` human-touch clicks**, autoplay enabled, `file://` local HTML previews in separate tabs, `<input type="file">` Android picker (Netlify Drop/uploads), token-lean snapshots (`180` nodes) |
| **Terminal & Runtimes** | `bash` crashed (`libandroid-support.so` missing); empty `seedPackages` | **`bash 5.3` working live** via `runtime/bin/bash` bridge, `PATH` fixed, auto-seeds `python3` + `git` + `nodejs` on startup |
| **Customizations** | Empty marketplace on Android | **136 official Google & Partner plugins/skills** with real logos, full detail pages, `.zip` archive extraction, MCP & `SKILL.md` installers |
| **Storage & Media** | App-internal path friction; chat rejected videos | **System Android Files picker (SAF)** with `DocumentsContractHelper` (`primary:`, `downloads`, `msd:`) + **video uploads unlocked** (`.mp4`, `.webm`, `.mov`, `.3gp`, `.mkv`) |
| **Side Question** | Only filled raw `textContent` (ignored by Lexical) | **Working `Side Question` (`Send to Chat`)** integrated with Antigravity's Lexical editor + Send button |
| **Notifications & Updates** | Basic status notification only | **Interactive approval/question notifications** (`Allow`/`Skip`/`Reply` from shade even outside app) + **GitHub Releases auto-update checker** |

---

## All Working Features (Point-Wise)

### 1. PC-Parity UI, Navigation & Settings
- **Full Desktop & Tablet Layout:** Left sidebar (`New Conversation`, `Conversation History`, `Automations`, `Customizations`, `Projects`, `Conversations`, `Settings`) + Right Auxiliary Pane (`Terminal`, `Browser`, `Review`, `Open File`, `Side Question`, `Plugins`).
- **All Settings Screens:** `General` (`Queued Messages`, `Security Preset`, `Outside of folders file access policy`, `Terminal Command Auto Execution`, `Enable Sandbox Mode`, `Tool Permissions`, `Plan Review Policy`, `Network Access Rules`), `Appearance` (`Desktop Mode`, themes), `Notifications`, `Models`, `Developer`.
- **User-Controlled Security:** Respects whatever preset (`Default`, `Full Machine`, `Turbo Mode`) and sandbox/permission toggles the user selects.
- **Smooth Touch & Keyboard UX:**
  - Blocks random programmatic keyboard popups after tapping buttons/options (`taps.js` focus guard).
  - Removes WebView blue tap/focus flashes and heavy `backdrop-filter: blur` layers (`gpu.js`).
  - Native browser `WebView` automatically hides whenever `Settings`, dialogs, or popups open on top.

### 2. Multi-Tab Embedded Chromium Browser
- **Side-by-Side Multi-Tab Pane:** Open multiple web tabs alongside `Terminal` tabs in the Right Auxiliary Pane with Back, Forward, Reload, URL bar, Maximize, and Open External controls.
- **AI Browser Automation (`agent-browser`):**
  - Supports `open --visible`, `snapshot -i`, `click @e1`, `fill`, `type`, `press`, `scroll`, `get`, and `screenshot`.
  - Dispatches native Android `MotionEvent` taps (`ACTION_DOWN` + `ACTION_UP`) so interactive players and controls respond like real finger taps.
  - Supports `file://` local HTML/CSS/JS multi-tab previews and `<input type="file">` uploads (e.g., Netlify Drop, GitHub) via Android's system file picker.
  - Token-lean DOM snapshots capped at `180` interactive elements / `1500` chars compact text.

### 3. Terminal, Python, Git, Node & Device Access
- **Interactive `bash 5.3` PTY:** Properly exports `LD_LIBRARY_PATH="$PREFIX/lib"` and includes `$PREFIX/bin` + `runtime/bin` in `PATH`.
- **Auto-Seeded Toolchain:** Background `SeedPackageInstaller` installs `python` (`python3` + `pip`), `git`, and `nodejs` (`node` + `npm` + `npx`) via `pkg`.
- **Android System Access:** Supports `All Files Access` (`/storage/emulated/0`), Android SAF folder picker, optional Shizuku (`rish`) elevated shell, and `agy-android` app/port inspection.

### 4. Customizations Marketplace (136 Official & Partner Plugins)
- **Official Google Shelves:** `Google Workspace` (`Docs`, `Sheets`, `Slides`, `Drive`, `Calendar`, `Gmail`) and `Build with Google` (`Gemini API`, `Chrome DevTools`, `Android CLI`, `Firebase`, `Robotics`, `Google Antigravity SDK`, `Flutter`, `Looker`, `Data Agent Kit`).
- **Partner Shelves:** `Design, Creative & Media` (`Canva`, `Figma`, `invideo`, `Kling AI`, `Mobbin`), `Cloud Hosting` (`Cloudflare`, `Netlify`, `Vercel`), `Developer Tools` (`Supabase`, `GitHub`, `CodeRabbit`, `Context7`, `Auth0`, `Clerk`), `Productivity` (`Notion`, `Linear`, `Atlassian`, `ClickUp`, `n8n`), `Business` (`Stripe`, `Harvey`, `Databricks`), and `Science`.
- **Working Details & Installer:** Clicking any card opens its full details/README and installs `.zip` archives, MCP configs (`mcp_config.json`), or `SKILL.md` skills.

### 5. Media Uploads, Side Question, Notifications & Auto-Updater
- **Photo & Video Chat Attachments:** Accepts images plus `.mp4`, `.webm`, `.mov`, `.3gp`, and `.mkv` videos.
- **Side Question:** Quick modal inserts directly into the Lexical chat editor and submits cleanly.
- **Notification Shade Controls:** Shows high-priority notifications when the agent asks for approval (`Allow`, `Always Allow`, `Skip`) or input, with action buttons and inline `RemoteInput` `"Reply"` directly from the notification shade.
- **GitHub Update Checker:** Automatically checks GitHub `releases/latest` on startup (and via manual check in System modal), notifies users when a new release is pushed, and links directly to the new `.apk` download.

---

## Quick Start

1. **Download `antigravity.apk`** from [Releases](https://github.com/RiTHINK12/antigravity-android/releases) and install on Android ARM64 (Android 7.0+; Android 11+ recommended).
2. **Grant Permissions** when prompted (`All Files Access`, Notifications; optional Shizuku for `rish`).
3. **Verify Runtimes** in `Terminal`:
   ```bash
   python3 --version
   git --version
   node --version
   ```

---

## Building & Testing

```bash
# Run web patcher & bundle self-tests:
bash web/tests/selftest.sh

# Build standard release APK (dist/antigravity.apk):
bash build.sh

# Run all module test suites:
bash test_all_modules.sh
```

---

## Repository Structure

```text
antigravity/
├── config/             # App constants, environment paths, and AI rules
├── modules/            # Decoupled core modules (core, patches, io, env, builder, runner)
├── app/                # Android host app (MainActivity, InAppBrowserManager, Gateway, UpdateChecker)
├── web/                # Web frontend patches (pc_parity_ui, marketplace, touch_model_menu, gpu/taps)
├── env/                # Bionic userspace, Termux overlay, pkg manager, liblse_compat, agent-browser CLI
├── docs/assets/        # Screenshots, banners, and diagrams
├── build.sh            # Root APK build script
└── test_all_modules.sh # Test suite for all 6 modules
```

---

<div align="center">
  <sub>Licensed under the <a href="LICENSE">Apache 2.0 License</a></sub>
</div>
