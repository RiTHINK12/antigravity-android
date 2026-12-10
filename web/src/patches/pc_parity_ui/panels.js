/* pc_parity_ui/panels.js - On-demand native-styled modals for Browser, Side Question & Open IDE (no floating dock) */
var modalState = {
  open: false,
  mode: null,
  currentDir: '',
  selectedFile: '',
  fileContent: '',
  sideQuestionText: '',
  systemData: null
};

function el(tag, attrs, children) {
  var node = document.createElement(tag);
  if (attrs) {
    for (var k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === 'style' && typeof attrs[k] === 'object') {
        Object.assign(node.style, attrs[k]);
      } else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      } else if (k === 'className') {
        node.className = attrs[k];
      } else {
        node.setAttribute(k, attrs[k]);
      }
    }
  }
  if (children !== undefined && children !== null) {
    if (!Array.isArray(children)) children = [children];
    for (var i = 0; i < children.length; i++) {
      var c = children[i];
      if (c === null || c === undefined) continue;
      if (typeof c === 'string' || typeof c === 'number') {
        node.appendChild(document.createTextNode(String(c)));
      } else {
        node.appendChild(c);
      }
    }
  }
  return node;
}

function injectModalStyles() {
  if (document.getElementById('agy-pc-modal-style')) return;
  var css = [
    '#agy-pc-modal-backdrop{position:fixed;inset:0;z-index:5500;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);padding:16px;}',
    '#agy-pc-modal-backdrop.open{display:flex;}',
    '#agy-pc-modal{width:min(540px,96vw);max-height:86vh;display:flex;flex-direction:column;border-radius:12px;border:1px solid var(--border,rgba(128,128,128,0.28));background:var(--background,#14161c);color:var(--foreground,#f3f4f6);box-shadow:0 16px 48px rgba(0,0,0,0.45);overflow:hidden;}',
    '.agy-m-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--border,rgba(128,128,128,0.22));font-size:13px;font-weight:600;}',
    '.agy-m-body{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;font-size:12px;}',
    '.agy-m-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:7px;border:1px solid var(--border,rgba(128,128,128,0.25));background:var(--secondary,rgba(128,128,128,0.16));color:var(--foreground,#f3f4f6);font-size:12px;cursor:pointer;}',
    '.agy-m-btn.primary{background:var(--primary,#3b82f6);color:var(--primary-foreground,#fff);border-color:transparent;}',
    '.agy-m-inp{width:100%;padding:7px 9px;border-radius:7px;border:1px solid var(--border,rgba(128,128,128,0.28));background:var(--card,#0d0f14);color:var(--foreground,#f3f4f6);font-size:12px;outline:none;}',
    '.agy-m-pre{margin:0;padding:8px;border-radius:7px;background:rgba(0,0,0,0.25);border:1px solid var(--border,rgba(128,128,128,0.18));font-family:var(--editor-font-family,monospace);font-size:11px;white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto;}'
  ].join('\n');
  var st = document.createElement('style');
  st.id = 'agy-pc-modal-style';
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
}

function activeWorkspace() {
  try {
    var cfg = window.__APP_CONFIG__ || {};
    return modalState.currentDir || cfg.workspaceRoot || '/storage/emulated/0/Download';
  } catch (e) {
    return '/storage/emulated/0/Download';
  }
}

function openBrowserPanel(url) {
  return gwCall('agent_browser', { action: 'show', url: url || '' });
}

var slotRegistry = {};

window.__agBrowserSlotEvent = function (tabId, eventName, detail) {
  var entry = slotRegistry[tabId];
  if (!entry) return;
  if (detail) {
    if (typeof detail.url === 'string' && detail.url) entry.url = detail.url;
    if (typeof detail.title === 'string') entry.title = detail.title;
    if (typeof detail.canGoBack === 'boolean') entry._canGoBack = detail.canGoBack;
    if (typeof detail.canGoForward === 'boolean') entry._canGoForward = detail.canGoForward;
  }
  if (eventName === 'did-start-loading') entry._loading = true;
  if (eventName === 'did-stop-loading' || eventName === 'did-navigate') entry._loading = false;
  var listeners = entry.listeners[eventName] || [];
  for (var i = 0; i < listeners.length; i++) {
    try { listeners[i](detail || {}); } catch (e) {}
  }
};

window.__agBrowserSlot = {
  create: function (tabId, initialUrl) {
    var entry = slotRegistry[tabId];
    if (entry) return entry.shim;
    var state = {
      url: initialUrl || 'https://www.google.com/',
      title: 'Browser',
      _canGoBack: false,
      _canGoForward: false,
      _loading: false,
      listeners: {},
      ro: null,
      placeholder: null,
      shim: null
    };
    var shim = {
      addEventListener: function (ev, fn) {
        if (!state.listeners[ev]) state.listeners[ev] = [];
        state.listeners[ev].push(fn);
      },
      removeEventListener: function (ev, fn) {
        var list = state.listeners[ev];
        if (!list) return;
        state.listeners[ev] = list.filter(function (f) { return f !== fn; });
      },
      canGoBack: function () { return state._canGoBack; },
      canGoForward: function () { return state._canGoForward; },
      isLoading: function () { return state._loading; },
      getURL: function () { return state.url; },
      getTitle: function () { return state.title; },
      setAudioMuted: function () {},
      loadURL: function (u) {
        state.url = u;
        return gwCall('agent_browser', { action: 'slot_nav', tabId: tabId, url: u });
      },
      goBack: function () { return gwCall('agent_browser', { action: 'slot_back', tabId: tabId }); },
      goForward: function () { return gwCall('agent_browser', { action: 'slot_forward', tabId: tabId }); },
      reload: function () { return gwCall('agent_browser', { action: 'slot_reload', tabId: tabId }); },
      executeJavaScript: function (script) {
        var m = typeof script === 'string' && script.match(/window\.location\.replace\(([^)]+)\)/);
        if (m) {
          try {
            var nextUrl = JSON.parse(m[1]);
            state.url = nextUrl;
            return gwCall('agent_browser', { action: 'slot_nav', tabId: tabId, url: nextUrl });
          } catch (e) {}
        }
        return gwCall('agent_browser', { action: 'slot_js', tabId: tabId, script: String(script || '') });
      }
    };
    state.shim = shim;
    slotRegistry[tabId] = state;
    gwCall('agent_browser', { action: 'slot_create', tabId: tabId, url: state.url });
    return shim;
  },
  show: function (tabId, placeholderEl) {
    var entry = slotRegistry[tabId];
    if (!entry || !placeholderEl) return;
    entry.placeholder = placeholderEl;
    if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} entry.timer = null; }
    function hideIfNeeded() {
      if (entry.visible !== false) {
        entry.visible = false;
        entry.lastKey = '';
        gwCall('agent_browser', { action: 'slot_hide', tabId: tabId });
      }
    }
    function syncRect() {
      if (entry.placeholder !== placeholderEl) return;
      if (!placeholderEl.isConnected || placeholderEl.offsetParent === null) {
        hideIfNeeded();
        if (!placeholderEl.isConnected && entry.timer) {
          try { clearInterval(entry.timer); } catch (e) {}
          entry.timer = null;
        }
        return;
      }
      var cs = null;
      try { cs = window.getComputedStyle(placeholderEl); } catch (e) {}
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) {
        hideIfNeeded();
        return;
      }
      var modalOpen = false;
      var dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"], #agy-pc-modal-backdrop.open');
      for (var di = 0; di < dialogs.length; di++) {
        var dr = dialogs[di].getBoundingClientRect();
        if (dr.width > 50 && dr.height > 50) { modalOpen = true; break; }
      }
      var r = placeholderEl.getBoundingClientRect();
      if (!modalOpen && r.width > 24 && r.height > 24) {
        var cx = r.left + Math.min(r.width * 0.5, 120);
        var cy = r.top + Math.min(r.height * 0.5, 120);
        var topEl = document.elementFromPoint(cx, cy);
        if (topEl && topEl !== placeholderEl && !placeholderEl.contains(topEl)) {
          modalOpen = true;
        }
      }
      if (modalOpen) {
        hideIfNeeded();
        return;
      }
      var dpr = window.devicePixelRatio || 1;
      var inView = r.width > 24 && r.height > 24 && r.right > 24 && r.left < (window.innerWidth - 10) && r.bottom > 24 && r.top < (window.innerHeight - 10);
      if (inView) {
        var x = Math.round(r.left * dpr);
        var y = Math.round(r.top * dpr);
        var w = Math.round(r.width * dpr);
        var h = Math.round(r.height * dpr);
        var key = x + ',' + y + ',' + w + ',' + h + ',' + (entry.url || '');
        if (entry.visible !== true || entry.lastKey !== key) {
          entry.visible = true;
          entry.lastKey = key;
          gwCall('agent_browser', {
            action: 'slot_show',
            tabId: tabId,
            x: x,
            y: y,
            width: w,
            height: h,
            url: entry.url
          });
        }
      } else {
        hideIfNeeded();
      }
    }
    if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} }
    if (typeof ResizeObserver === 'function') {
      entry.ro = new ResizeObserver(function () {
        syncRect();
        startRafTrack(400);
      });
      entry.ro.observe(placeholderEl);
    }
    function startRafTrack(ms) {
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} entry.rafId = 0; }
      var until = Date.now() + (ms || 350);
      function tick() {
        if (entry.placeholder !== placeholderEl) return;
        syncRect();
        if (Date.now() < until && placeholderEl.isConnected) {
          entry.rafId = requestAnimationFrame(tick);
        } else {
          entry.rafId = 0;
        }
      }
      entry.rafId = requestAnimationFrame(tick);
    }
    entry.timer = setInterval(syncRect, 350);
    startRafTrack(420);
  },
  hide: function (tabId) {
    var entry = slotRegistry[tabId];
    if (entry) {
      entry.placeholder = null;
      entry.visible = false;
      entry.lastKey = '';
      if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} entry.ro = null; }
      if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} entry.timer = null; }
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} entry.rafId = 0; }
    }
    gwCall('agent_browser', { action: 'slot_hide', tabId: tabId });
  },
  dispose: function (tabId) {
    var entry = slotRegistry[tabId];
    if (entry) {
      if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} }
      if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} }
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} }
    }
    delete slotRegistry[tabId];
    gwCall('agent_browser', { action: 'slot_dispose', tabId: tabId });
  }
};

function openSideQuestionModal() {
  modalState.mode = 'sideq';
  modalState.open = true;
  renderModal();
}

function openIdeModal(targetDir) {
  if (targetDir && typeof targetDir === 'string') {
    modalState.currentDir = targetDir;
  }
  modalState.mode = 'files';
  modalState.open = true;
  renderModal();
}

function openSystemModal() {
  modalState.mode = 'system';
  modalState.open = true;
  modalState.systemData = null;
  renderModal();
}

function renderFilesModal(body) {
  var dir = modalState.currentDir || activeWorkspace();
  body.appendChild(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, [
    el('button', { className: 'agy-m-btn', onClick: function () { modalState.currentDir = '/storage/emulated/0/Download'; renderModal(); } }, 'Downloads'),
    el('button', { className: 'agy-m-btn', onClick: function () { modalState.currentDir = '/storage/emulated/0/Documents'; renderModal(); } }, 'Documents'),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('fs_status', {}).then(function (r) { modalState.currentDir = r.home || ''; renderModal(); }); } }, 'App Home'),
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        var name = prompt('New folder name in ' + dir + ':');
        if (!name) return;
        gwCall('fs_mkdir', { path: dir, name: name.trim() }).then(function (r) {
          if (r && r.ok) { modalState.currentDir = r.path; renderModal(); }
          else alert((r && r.error) || 'Failed to create folder');
        });
      }
    }, '+ New Folder')
  ]));
  body.appendChild(el('div', { style: { opacity: '0.75', fontSize: '11px', wordBreak: 'break-all' } }, dir));

  var box = el('div', { id: 'agy-m-files-box', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, 'Loading...');
  body.appendChild(box);

  if (modalState.selectedFile) {
    var ta = el('textarea', { className: 'agy-m-inp', style: { minHeight: '160px', fontFamily: 'monospace', fontSize: '11px' } });
    ta.value = modalState.fileContent || '';
    ta.addEventListener('input', function () { modalState.fileContent = ta.value; });
    body.appendChild(el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' } }, [
      el('span', { style: { fontSize: '11px', fontWeight: '600', wordBreak: 'break-all' } }, modalState.selectedFile),
      el('button', {
        className: 'agy-m-btn primary',
        onClick: function () {
          gwCall('fs_write', { path: modalState.selectedFile, content: modalState.fileContent }).then(function (r) {
            alert((r && r.ok) ? ('Saved ' + r.bytes + ' bytes') : ((r && r.error) || 'Save failed'));
          });
        }
      }, 'Save')
    ]));
    body.appendChild(ta);
  }

  gwCall('fs_list', { path: dir }).then(function (res) {
    var elBox = document.getElementById('agy-m-files-box');
    if (!elBox) return;
    elBox.innerHTML = '';
    if (!res || !res.ok) {
      elBox.appendChild(el('div', null, (res && res.error) || 'Cannot read directory'));
      return;
    }
    modalState.currentDir = res.path;
    if (res.parent) {
      elBox.appendChild(el('button', {
        className: 'agy-m-btn',
        style: { justifyContent: 'flex-start' },
        onClick: function () { modalState.currentDir = res.parent; renderModal(); }
      }, '.. (Parent)'));
    }
    var entries = res.entries || [];
    for (var i = 0; i < entries.length && i < 100; i++) {
      appendFileEntryRow(elBox, entries[i]);
    }
  });
}

function appendFileEntryRow(elBox, item) {
  elBox.appendChild(el('button', {
    className: 'agy-m-btn',
    style: { justifyContent: 'space-between', width: '100%' },
    onClick: function () {
      if (item.isDir) {
        modalState.currentDir = item.path;
        renderModal();
      } else {
        gwCall('fs_read', { path: item.path }).then(function (fr) {
          if (fr && fr.ok) {
            modalState.selectedFile = fr.path;
            modalState.fileContent = fr.content || '';
            renderModal();
          } else {
            alert((fr && fr.error) || 'Cannot read file');
          }
        });
      }
    }
  }, [item.isDir ? ('[Dir] ' + item.name) : item.name, item.isDir ? '' : (item.size + ' B')]));
}

function submitToMainChat(text) {
  var val = String(text || '').trim();
  if (!val) return false;
  var mainInput = document.querySelector('[data-lexical-editor="true"][contenteditable="true"], [role="textbox"][contenteditable="true"], textarea[placeholder*="Ask"]');
  if (!mainInput || mainInput.closest('#agy-pc-modal-backdrop')) {
    var all = document.querySelectorAll('textarea, [contenteditable="true"]');
    for (var i = 0; i < all.length; i++) {
      if (!all[i].closest('#agy-pc-modal-backdrop')) { mainInput = all[i]; break; }
    }
  }
  if (!mainInput) return false;
  try { mainInput.focus(); } catch (e) {}
  if (mainInput.isContentEditable) {
    try {
      var sel = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(mainInput);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('insertText', false, val);
    } catch (e) {
      mainInput.textContent = val;
      mainInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    var desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(mainInput, val);
    else mainInput.value = val;
    mainInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
  setTimeout(function () {
    var sendBtn = document.querySelector('button[aria-label*="Send"], button[data-testid*="send"], button[type="submit"]');
    if (sendBtn && !sendBtn.disabled && !sendBtn.closest('#agy-pc-modal-backdrop')) {
      sendBtn.click();
    } else {
      mainInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
  }, 100);
  return true;
}

function renderSideQuestionModal(body) {
  var ta = el('textarea', { className: 'agy-m-inp', style: { minHeight: '110px' }, placeholder: 'Ask a quick side question...' });
  ta.value = modalState.sideQuestionText;
  ta.addEventListener('input', function () { modalState.sideQuestionText = ta.value; });
  body.appendChild(ta);
  body.appendChild(el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } }, [
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        var q = modalState.sideQuestionText.trim();
        modalState.open = false;
        renderModal();
        if (q) {
          modalState.sideQuestionText = '';
          setTimeout(function () { submitToMainChat(q); }, 40);
        }
      }
    }, 'Send to Chat')
  ]));
}

function renderSystemModal(body) {
  if (!modalState.systemData) {
    Promise.all([
      gwCall('apps_permissions', {}),
      gwCall('apps_running', {}),
      gwCall('apps_ports', {})
    ]).then(function (arr) {
      modalState.systemData = { perms: arr[0], running: arr[1], ports: arr[2] };
      renderModal();
    });
    body.appendChild(el('div', null, 'Loading Android system state...'));
    return;
  }
  var p = modalState.systemData.perms || {};
  body.appendChild(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, [
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'all_files' }); } }, 'Files: ' + (p.allFilesAccess ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'usage_stats' }); } }, 'Usage Access: ' + (p.usageStats ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'install_packages' }); } }, 'Install APKs: ' + (p.installPackages ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'battery' }); } }, 'Battery: ' + (p.batteryUnrestricted ? 'OK' : 'Grant')),
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        gwCall('check_update', {}).then(function (r) {
          if (!r || !r.ok) { alert('Update check failed (check internet connection).'); return; }
          if (r.updateAvailable) alert('Update available: ' + r.latestTag + ' (current: v' + r.currentVersion + ')');
          else alert('You are on the latest version (v' + (r.currentVersion || '2.4.3') + ').');
        });
      }
    }, 'Check for Updates')
  ]));
  body.appendChild(el('pre', { className: 'agy-m-pre' }, JSON.stringify(modalState.systemData, null, 2)));
}

function renderModal() {
  injectModalStyles();
  var backdrop = document.getElementById('agy-pc-modal-backdrop');
  if (!backdrop) {
    backdrop = el('div', { id: 'agy-pc-modal-backdrop' });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) { modalState.open = false; renderModal(); }
    });
    document.body.appendChild(backdrop);
  }
  backdrop.className = modalState.open ? 'open' : '';
  if (!modalState.open) {
    backdrop.innerHTML = '';
    return;
  }
  var titles = { files: 'Open IDE / Workspace Explorer', sideq: 'Side Question', system: 'Android System Access' };
  var body = el('div', { className: 'agy-m-body' });
  if (modalState.mode === 'files') renderFilesModal(body);
  else if (modalState.mode === 'sideq') renderSideQuestionModal(body);
  else if (modalState.mode === 'system') renderSystemModal(body);

  backdrop.innerHTML = '';
  backdrop.appendChild(el('div', { id: 'agy-pc-modal' }, [
    el('div', { className: 'agy-m-head' }, [
      el('span', null, titles[modalState.mode] || 'Antigravity'),
      el('button', { className: 'agy-m-btn', onClick: function () { modalState.open = false; renderModal(); } }, 'Close')
    ]),
    body
  ]));
}

var activePromptState = { key: '', id: '', buttons: [] };
var promptScanTimer = null;

function findPendingPrompt() {
  var btns = document.querySelectorAll('button');
  var matchRe = /^(Allow|Always Allow|Allow Once|Deny|Skip|Reject|Approve|Accept|Run|Submit)$/i;
  var matched = [];
  for (var i = 0; i < btns.length; i++) {
    var b = btns[i];
    if (b.disabled || b.closest('#agy-pc-modal-backdrop, nav, aside, header')) continue;
    var txt = (b.innerText || b.textContent || '').trim();
    if (!txt || txt.length > 24) continue;
    if (matchRe.test(txt)) {
      var r = b.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) matched.push(b);
    }
  }
  if (!matched.length) return null;
  var anchor = matched[0];
  var card = anchor.closest('[class*="border"], [class*="rounded"], [role="dialog"], form') || anchor.parentElement;
  if (!card) return null;
  var cardBtns = [];
  var rawBtns = card.querySelectorAll('button');
  for (var j = 0; j < rawBtns.length; j++) {
    var cb = rawBtns[j];
    if (cb.disabled) continue;
    var ct = (cb.innerText || cb.textContent || '').trim();
    if (ct && ct.length <= 28 && !/^(Copy|Close|Expand|Collapse)$/i.test(ct)) {
      cardBtns.push({ el: cb, label: ct });
    }
  }
  if (!cardBtns.length) return null;
  var rawText = (card.innerText || '').replace(/\s+/g, ' ').trim();
  for (var k = 0; k < cardBtns.length; k++) {
    rawText = rawText.replace(cardBtns[k].label, '').trim();
  }
  var message = rawText.slice(0, 220) || 'Antigravity needs your input or approval.';
  var key = message + '|' + cardBtns.map(function (x) { return x.label; }).join(',');
  return { key: key, message: message, buttons: cardBtns };
}

function scanPromptNotification() {
  try {
    var found = findPendingPrompt();
    if (!found) {
      if (activePromptState.key) {
        activePromptState = { key: '', id: '', buttons: [] };
        gwCall('notify', { action: 'cancel', tag: 'agy_prompt', id: 9001 });
      }
      return;
    }
    if (found.key === activePromptState.key) {
      activePromptState.buttons = found.buttons;
      return;
    }
    var pid = 'p_' + Date.now();
    activePromptState = { key: found.key, id: pid, buttons: found.buttons };
    var acts = [];
    for (var i = 0; i < Math.min(3, found.buttons.length); i++) {
      acts.push({ id: String(i), label: found.buttons[i].label });
    }
    gwCall('notify', {
      action: 'prompt',
      tag: 'agy_prompt',
      id: 9001,
      channel: 'agy_alerts',
      title: 'Antigravity: Action / Answer Needed',
      message: found.message,
      actions: acts,
      allowReply: true,
      promptId: pid
    });
  } catch (e) {}
}

window.__agPromptRespond = function (promptId, actionIndex, replyText) {
  try {
    if (replyText && String(replyText).trim()) {
      return submitToMainChat(String(replyText).trim());
    }
    var idx = Number(actionIndex);
    var found = findPendingPrompt();
    var btns = (found && found.buttons) || activePromptState.buttons || [];
    if (idx >= 0 && idx < btns.length && btns[idx] && btns[idx].el) {
      btns[idx].el.click();
      return true;
    }
  } catch (e) {}
  return false;
};

if (typeof MutationObserver === 'function' && document.body) {
  var promptMo = new MutationObserver(function () {
    if (modalState.open) return;
    if (promptScanTimer) clearTimeout(promptScanTimer);
    promptScanTimer = setTimeout(scanPromptNotification, 750);
  });
  promptMo.observe(document.body, { childList: true, subtree: true });
}
