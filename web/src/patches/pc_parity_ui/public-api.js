/* pc_parity_ui/public-api.js - Expose native UI hooks for patch_main.py without adding any floating overlays */
window.__agPcUi = {
  openBrowser: function (url) {
    if (window.__agOpenAuxBrowserTab && window.__agOpenAuxBrowserTab(url)) {
      return Promise.resolve(true);
    }
    return openBrowserPanel(url);
  },
  openSideQuestion: openSideQuestionModal,
  openPlugins: function () {
    try {
      var el = document.querySelector('a[href*="/customizations"], [data-testid="sidebar-plugins-button"]');
      if (el) { el.click(); return Promise.resolve(true); }
      if (window.history && window.history.pushState) {
        window.history.pushState({}, '', '/customizations');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } catch (e) {}
    return Promise.resolve(true);
  },
  openPanel: function (tabName, targetDir) {
    if (tabName === 'browser') return openBrowserPanel(targetDir);
    if (tabName === 'sideq') return openSideQuestionModal();
    if (tabName === 'system') return openSystemModal();
    return openIdeModal(targetDir);
  },
  openSystem: openSystemModal,
  openFolder: function () {
    if (window.dialog && typeof window.dialog.showOpenDialog === 'function') {
      return window.dialog.showOpenDialog();
    }
    return Promise.resolve(null);
  },
  gateway: gwCall
};
