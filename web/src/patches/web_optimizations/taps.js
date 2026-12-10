/**
 * patches/web_optimizations/taps.js - kill the 300ms double-tap delay.
 */
'use strict';

function installTaps(doc) {
  try {
    var style = doc.createElement('style');
    style.setAttribute('data-agy', 'web-optimizations');
    style.textContent =
      'button,a,[role="button"],input,select,textarea{touch-action:manipulation;}';
    (doc.head || doc.documentElement).appendChild(style);
  } catch (e) {}

  try {
    if (!window.__agFocusGuardInstalled) {
      window.__agFocusGuardInstalled = true;
      var lastInputTapTs = 0;
      var inputSel = 'input,textarea,select,[contenteditable="true"],[contenteditable=""],.xterm-helper-textarea';
      doc.addEventListener('pointerdown', function (e) {
        var t = e && e.target;
        if (t && typeof t.closest === 'function' && t.closest(inputSel)) {
          lastInputTapTs = Date.now();
        }
      }, true);
      var origFocus = HTMLElement.prototype.focus;
      HTMLElement.prototype.focus = function (opts) {
        try {
          if (this && (this.tagName === 'INPUT' || this.tagName === 'TEXTAREA' || this.isContentEditable)) {
            if ((Date.now() - lastInputTapTs) > 500 && doc.activeElement !== this) {
              return;
            }
          }
        } catch (err) {}
        return origFocus.apply(this, arguments);
      };
    }
  } catch (e) {}
}
