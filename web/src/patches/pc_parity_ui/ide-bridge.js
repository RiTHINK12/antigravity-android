/* pc_parity_ui/ide-bridge.js - Seed PC custom flags & provide window.ide bridge */
var DEFAULT_PC_FLAGS = {
  'enable-plugins': true,
  'enable-plugin-auth': true,
  'enable-ui-sidecars': true,
  'enable-sidecars': true,
  'enable-aux-pane-redesign': true,
  'enable-plugin-bundles': true,
  'enable-developer-mode': true,
  'enable-auto-permission-preset': true,
  'policy-guardian-allowed': true,
  'scheduled-tasks-v2': true,
  'jetski-sidecar-declared-permissions': true,
  'enable-hub-builtin-browser': true,
  'enable-jetbox-terminal-v2': true,
  'enable-notifications-settings': true,
  'enable-conversation-groups': true,
  'enable-conversation-forking': true,
  'enable-terminal-setup-script': true,
  'enable-split-view': true
};

try {
  var rawFlags = window.localStorage.getItem('jetski.developer.customFlagOverrides');
  var currentFlags = rawFlags ? JSON.parse(rawFlags) : {};
  if (!currentFlags || typeof currentFlags !== 'object' || Array.isArray(currentFlags)) {
    currentFlags = {};
  }
  var changed = false;
  for (var fk in DEFAULT_PC_FLAGS) {
    if (Object.prototype.hasOwnProperty.call(DEFAULT_PC_FLAGS, fk) && !(fk in currentFlags)) {
      currentFlags[fk] = DEFAULT_PC_FLAGS[fk];
      changed = true;
    }
  }
  if (changed) {
    window.localStorage.setItem('jetski.developer.customFlagOverrides', JSON.stringify(currentFlags));
  }
} catch (e) {}

if (!window.ide) {
  window.ide = {
    isInstalled: function () { return Promise.resolve(true); },
    open: function (target) {
      if (window.__agPcUi && typeof window.__agPcUi.openPanel === 'function') {
        window.__agPcUi.openPanel('files', target);
      }
      return Promise.resolve(true);
    }
  };
}

try {
  var origWindowOpen = window.open;
  window.open = function (url, target, features) {
    if (typeof url === 'string' && url.indexOf('antigravity-ide://') === 0) {
      var filePath = url.replace(/^antigravity-ide:\/\/file/, '').replace(/^antigravity-ide:\/\/\??/, '');
      if (window.__agPcUi) {
        window.__agPcUi.openPanel('files', filePath || undefined);
      }
      return null;
    }
    return origWindowOpen ? origWindowOpen.apply(window, arguments) : null;
  };
} catch (e) {}
