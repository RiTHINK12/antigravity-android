/* pc_parity_ui/gateway.js - Async token-gated bridge to SystemGatewayServer */
var pendingGw = {};
var gwSeq = 0;

if (!window.__agOnGatewayResponse) {
  window.__agOnGatewayResponse = function (callId, jsonStr) {
    var entry = pendingGw[callId];
    if (!entry) return;
    delete pendingGw[callId];
    clearTimeout(entry.timer);
    try {
      entry.resolve(JSON.parse(jsonStr));
    } catch (e) {
      entry.resolve({ ok: false, error: 'Invalid JSON response', raw: jsonStr });
    }
  };
}

function gwCall(command, payload) {
  return new Promise(function (resolve) {
    var token = window.__AG_NATIVE_BRIDGE_TOKEN__ || '';
    var bridge = window.Android || window.AndroidBridge;
    if (bridge && typeof bridge.gatewayCallAsync === 'function' && token) {
      var id = 'gw_' + (++gwSeq) + '_' + Date.now();
      var timer = setTimeout(function () {
        if (pendingGw[id]) {
          delete pendingGw[id];
          resolve({ ok: false, error: 'Gateway timeout: ' + command });
        }
      }, 28000);
      pendingGw[id] = { resolve: resolve, timer: timer };
      try {
        bridge.gatewayCallAsync(token, id, command, JSON.stringify(payload || {}));
      } catch (e) {
        delete pendingGw[id];
        clearTimeout(timer);
        resolve({ ok: false, error: String(e) });
      }
      return;
    }
    resolve({ ok: false, error: 'Android gateway bridge unavailable' });
  });
}

window.__agGateway = gwCall;
