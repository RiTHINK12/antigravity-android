---
name: agent-browser
description: >
  Browser automation CLI and MCP server for Antigravity Android driving the
  built-in Chromium WebView panel with accessibility-tree snapshots (@e1/@e2 refs),
  DOM interaction, console/error capture, and screenshots.
---

# agent-browser (Antigravity Android)

Use `agent-browser` (or the `agent-browser` MCP tools) whenever testing web apps,
checking localhost dev servers, or interacting with live web pages on Android.

## Core Loop
1. `agent-browser open <url> --visible` (or omit `--visible` for background)
2. `agent-browser snapshot -i` -> returns interactive elements with `[ref=e1]`, `[ref=e2]`, ...
3. Act on refs:
   - `agent-browser click @e1`
   - `agent-browser fill @e2 "text"`
   - `agent-browser press Enter`
   - `agent-browser scroll down 500`
4. Re-run `agent-browser snapshot -i` after navigation or DOM changes.
5. Inspect & capture:
   - `agent-browser get url` / `title` / `text @e1`
   - `agent-browser console` / `errors`
   - `agent-browser screenshot`
