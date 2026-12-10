package com.agy.browser;

import android.app.Activity;
import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.TextUtils;
import android.util.Base64;
import android.util.Log;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import com.agy.theme.ThemeManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.LinkedList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Built-in Chromium WebView browser panel with agent-browser compatible
 * accessibility-tree snapshot (@e1, @e2 refs), DOM interaction, console/error
 * capture, and bitmap screenshot support.
 */
public final class InAppBrowserManager {

    private static final String TAG = "InAppBrowser";
    private static final int MAX_LOG_ITEMS = 120;
    private static volatile InAppBrowserManager instance;

    private final Context appContext;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final LinkedList<JSONObject> consoleLogs = new LinkedList<>();
    private final LinkedList<JSONObject> pageErrors = new LinkedList<>();

    private WeakReference<Activity> activityRef;
    private WeakReference<FrameLayout> hostRootRef;
    private ThemeManager themeManager;

    private LinearLayout panelContainer;
    private EditText urlInput;
    private ProgressBar progressBar;
    private TextView statusBadge;
    private WebView browserWebView;
    private final java.util.Map<String, WebView> slotWebViews = new java.util.HashMap<>();
    private String activeSlotId = null;
    private boolean visible = false;
    private boolean desktopUa = false;
    private boolean halfScreen = true;
    private volatile String currentUrl = "https://www.google.com";
    private volatile String currentTitle = "Antigravity Browser";
    private volatile boolean pageLoading = false;
    private volatile CountDownLatch pageLoadLatch = null;

    private InAppBrowserManager(Context context) {
        this.appContext = context.getApplicationContext();
    }

    public static InAppBrowserManager getInstance(Context context) {
        if (instance == null) {
            synchronized (InAppBrowserManager.class) {
                if (instance == null) {
                    instance = new InAppBrowserManager(context);
                }
            }
        }
        return instance;
    }

    public void attachActivity(Activity activity, FrameLayout rootLayout, ThemeManager theme) {
        this.activityRef = new WeakReference<>(activity);
        this.hostRootRef = new WeakReference<>(rootLayout);
        this.themeManager = theme;
        ensureUiBuilt();
    }

    public void detachActivity(Activity activity) {
        Activity current = activityRef != null ? activityRef.get() : null;
        if (current == activity) {
            if (browserWebView != null) {
                try {
                    browserWebView.stopLoading();
                    browserWebView.destroy();
                } catch (Throwable ignored) {}
            }
            for (WebView wv : slotWebViews.values()) {
                try {
                    wv.stopLoading();
                    wv.destroy();
                } catch (Throwable ignored) {}
            }
            slotWebViews.clear();
            activeSlotId = null;
            panelContainer = null;
            browserWebView = null;
            activityRef = null;
            hostRootRef = null;
        }
    }

    public boolean isVisible() {
        return visible;
    }

    private void ensureUiBuilt() {
        final Activity act = activityRef != null ? activityRef.get() : null;
        final FrameLayout root = hostRootRef != null ? hostRootRef.get() : null;
        if (act == null || root == null) return;

        Runnable buildTask = new Runnable() {
            @Override
            public void run() {
                if (panelContainer != null && panelContainer.getParent() == root) {
                    return;
                }
                boolean dark = themeManager != null && themeManager.isDark();
                int bg = dark ? Color.parseColor("#111318") : Color.parseColor("#FFFFFF");
                int barBg = dark ? Color.parseColor("#181B22") : Color.parseColor("#F3F4F6");
                int border = dark ? Color.parseColor("#2A2F3D") : Color.parseColor("#E5E7EB");
                int fg = dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#111827");
                int muted = dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#6B7280");

                panelContainer = new LinearLayout(act);
                panelContainer.setOrientation(LinearLayout.VERTICAL);
                panelContainer.setBackgroundColor(bg);
                panelContainer.setVisibility(visible ? View.VISIBLE : View.GONE);
                panelContainer.setClickable(true);

                // Top browser toolbar
                LinearLayout toolbar = new LinearLayout(act);
                toolbar.setOrientation(LinearLayout.HORIZONTAL);
                toolbar.setGravity(Gravity.CENTER_VERTICAL);
                toolbar.setBackgroundColor(barBg);
                toolbar.setPadding(dp(act, 8), dp(act, 6), dp(act, 8), dp(act, 6));

                Button backBtn = makeToolbarBtn(act, "<", bg, fg, border);
                backBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { if (browserWebView != null && browserWebView.canGoBack()) browserWebView.goBack(); }
                });
                toolbar.addView(backBtn);

                Button fwdBtn = makeToolbarBtn(act, ">", bg, fg, border);
                fwdBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { if (browserWebView != null && browserWebView.canGoForward()) browserWebView.goForward(); }
                });
                toolbar.addView(fwdBtn);

                Button reloadBtn = makeToolbarBtn(act, "R", bg, fg, border);
                reloadBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { if (browserWebView != null) browserWebView.reload(); }
                });
                toolbar.addView(reloadBtn);

                urlInput = new EditText(act);
                urlInput.setText(currentUrl);
                urlInput.setHint("https://localhost:3000 or URL");
                urlInput.setHintTextColor(muted);
                urlInput.setTextColor(fg);
                urlInput.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
                urlInput.setSingleLine(true);
                urlInput.setImeOptions(EditorInfo.IME_ACTION_GO);
                urlInput.setBackground(roundedBg(act, bg, border, 8));
                urlInput.setPadding(dp(act, 10), dp(act, 6), dp(act, 10), dp(act, 6));
                urlInput.setOnEditorActionListener(new TextView.OnEditorActionListener() {
                    @Override
                    public boolean onEditorAction(TextView v, int actionId, KeyEvent event) {
                        if (actionId == EditorInfo.IME_ACTION_GO || (event != null && event.getKeyCode() == KeyEvent.KEYCODE_ENTER)) {
                            navigateInternal(v.getText().toString());
                            return true;
                        }
                        return false;
                    }
                });
                LinearLayout.LayoutParams urlLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
                urlLp.leftMargin = dp(act, 6);
                urlLp.rightMargin = dp(act, 6);
                toolbar.addView(urlInput, urlLp);

                statusBadge = new TextView(act);
                statusBadge.setText("agent-browser");
                statusBadge.setTextColor(Color.parseColor("#38BDF8"));
                statusBadge.setTextSize(TypedValue.COMPLEX_UNIT_SP, 10);
                statusBadge.setTypeface(Typeface.DEFAULT_BOLD);
                statusBadge.setPadding(dp(act, 6), dp(act, 4), dp(act, 6), dp(act, 4));
                toolbar.addView(statusBadge);

                final Button uaBtn = makeToolbarBtn(act, desktopUa ? "PC" : "Mob", bg, fg, border);
                uaBtn.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        desktopUa = !desktopUa;
                        uaBtn.setText(desktopUa ? "PC" : "Mob");
                        applyUserAgent();
                        if (browserWebView != null) browserWebView.reload();
                    }
                });
                toolbar.addView(uaBtn);

                final Button splitBtn = makeToolbarBtn(act, halfScreen ? "Full" : "Half", bg, fg, border);
                splitBtn.setOnClickListener(new View.OnClickListener() {
                    @Override
                    public void onClick(View v) {
                        halfScreen = !halfScreen;
                        splitBtn.setText(halfScreen ? "Full" : "Half");
                        updatePanelLayoutParams();
                    }
                });
                toolbar.addView(splitBtn);

                Button closeBtn = makeToolbarBtn(act, "Hide", Color.parseColor("#2563EB"), Color.WHITE, Color.TRANSPARENT);
                closeBtn.setOnClickListener(new View.OnClickListener() {
                    @Override public void onClick(View v) { setVisible(false); }
                });
                toolbar.addView(closeBtn);

                panelContainer.addView(toolbar, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

                progressBar = new ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal);
                progressBar.setMax(100);
                progressBar.setVisibility(View.GONE);
                panelContainer.addView(progressBar, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, dp(act, 3)));

                browserWebView = new WebView(act);
                browserWebView.setBackgroundColor(Color.WHITE);
                try {
                    if (Build.VERSION.SDK_INT >= 19) {
                        WebView.setWebContentsDebuggingEnabled(true);
                    }
                } catch (Throwable ignored) {}

                WebSettings ws = browserWebView.getSettings();
                ws.setJavaScriptEnabled(true);
                ws.setDomStorageEnabled(true);
                ws.setDatabaseEnabled(true);
                ws.setUseWideViewPort(true);
                ws.setLoadWithOverviewMode(true);
                ws.setBuiltInZoomControls(true);
                ws.setDisplayZoomControls(false);
                ws.setAllowFileAccess(true);
                ws.setAllowFileAccessFromFileURLs(true);
                ws.setAllowUniversalAccessFromFileURLs(true);
                ws.setMediaPlaybackRequiresUserGesture(false);
                if (Build.VERSION.SDK_INT >= 21) {
                    ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
                }
                applyUserAgent();

                browserWebView.addJavascriptInterface(new Object() {
                    @JavascriptInterface
                    public void onPageError(String msg, String stack) {
                        recordError(msg, stack);
                    }
                }, "__agBrowserInternal");

                browserWebView.setWebChromeClient(new WebChromeClient() {
                    @Override
                    public void onProgressChanged(WebView view, int newProgress) {
                        if (progressBar != null) {
                            progressBar.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
                            progressBar.setProgress(newProgress);
                        }
                    }

                    @Override
                    public void onReceivedTitle(WebView view, String title) {
                        if (title != null && !title.isEmpty()) {
                            currentTitle = title;
                        }
                    }

                    @Override
                    public boolean onConsoleMessage(ConsoleMessage cm) {
                        if (cm != null) {
                            recordConsole(cm.messageLevel() != null ? cm.messageLevel().name() : "LOG",
                                    cm.message(), cm.sourceId(), cm.lineNumber());
                        }
                        return true;
                    }

                    @Override
                    public boolean onShowFileChooser(WebView view,
                            android.webkit.ValueCallback<android.net.Uri[]> filePathCallback,
                            FileChooserParams fileChooserParams) {
                        Activity act = activityRef != null ? activityRef.get() : null;
                        if (act instanceof com.agy.ui.MainActivity) {
                            return ((com.agy.ui.MainActivity) act).onShowFileChooser(view, filePathCallback, fileChooserParams);
                        }
                        return false;
                    }
                });

                browserWebView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageStarted(WebView view, String url, Bitmap favicon) {
                        pageLoading = true;
                        if (url != null) {
                            currentUrl = url;
                            if (urlInput != null && !urlInput.hasFocus()) {
                                urlInput.setText(url);
                            }
                        }
                    }

                    @Override
                    public void onPageFinished(WebView view, String url) {
                        pageLoading = false;
                        if (url != null) {
                            currentUrl = url;
                            if (urlInput != null && !urlInput.hasFocus()) {
                                urlInput.setText(url);
                            }
                        }
                        if (view.getTitle() != null) {
                            currentTitle = view.getTitle();
                        }
                        injectAgentHelper(view);
                        CountDownLatch latch = pageLoadLatch;
                        if (latch != null) latch.countDown();
                    }

                    @Override
                    public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                        if (req != null && req.isForMainFrame()) {
                            recordError(err != null && Build.VERSION.SDK_INT >= 23
                                    ? String.valueOf(err.getDescription()) : "Page load error", req.getUrl().toString());
                            pageLoading = false;
                            CountDownLatch latch = pageLoadLatch;
                            if (latch != null) latch.countDown();
                        }
                    }
                });

                panelContainer.addView(browserWebView, new LinearLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

                root.addView(panelContainer, computePanelLayoutParams(act));
            }
        };

        if (Looper.myLooper() == Looper.getMainLooper()) {
            buildTask.run();
        } else {
            runOnUiAndWait(buildTask, 3000);
        }
    }

    private void applyUserAgent() {
        if (browserWebView == null) return;
        WebSettings ws = browserWebView.getSettings();
        if (desktopUa) {
            ws.setUserAgentString("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
        } else {
            ws.setUserAgentString(null);
        }
    }

    private WebView getOrCreateSlotWebView(final Activity act, final FrameLayout root, final String tabId, final String initialUrl) {
        WebView existing = slotWebViews.get(tabId);
        if (existing != null) {
            return existing;
        }
        final WebView wv = new WebView(act);
        wv.setBackgroundColor(Color.WHITE);
        wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        try {
            if (Build.VERSION.SDK_INT >= 19) {
                WebView.setWebContentsDebuggingEnabled(true);
            }
        } catch (Throwable ignored) {}
        WebSettings ws = wv.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setDatabaseEnabled(true);
        ws.setUseWideViewPort(true);
        ws.setLoadWithOverviewMode(true);
        ws.setBuiltInZoomControls(true);
        ws.setDisplayZoomControls(false);
        ws.setAllowFileAccess(true);
        ws.setAllowFileAccessFromFileURLs(true);
        ws.setAllowUniversalAccessFromFileURLs(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        if (Build.VERSION.SDK_INT >= 21) {
            ws.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        }
        if (desktopUa) {
            ws.setUserAgentString("Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36");
        }
        wv.setVisibility(View.GONE);
        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onReceivedTitle(WebView view, String title) {
                if (title != null && !title.isEmpty()) {
                    currentTitle = title;
                    dispatchSlotEvent(tabId, "page-title-updated", "{\"title\":" + JSONObject.quote(title) + "}");
                }
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage cm) {
                if (cm != null) {
                    recordConsole(cm.messageLevel() != null ? cm.messageLevel().name() : "LOG",
                            cm.message(), cm.sourceId(), cm.lineNumber());
                }
                return true;
            }

            @Override
            public boolean onShowFileChooser(WebView view,
                    android.webkit.ValueCallback<android.net.Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams) {
                Activity act = activityRef != null ? activityRef.get() : null;
                if (act instanceof com.agy.ui.MainActivity) {
                    return ((com.agy.ui.MainActivity) act).onShowFileChooser(view, filePathCallback, fileChooserParams);
                }
                return false;
            }
        });
        wv.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                if (url != null) currentUrl = url;
                dispatchSlotEvent(tabId, "did-start-loading", "{\"url\":" + JSONObject.quote(url != null ? url : "") + "}");
                dispatchSlotEvent(tabId, "did-start-navigation", "{\"isMainFrame\":true,\"url\":" + JSONObject.quote(url != null ? url : "") + "}");
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                if (url != null) currentUrl = url;
                if (view.getTitle() != null) currentTitle = view.getTitle();
                injectAgentHelper(view);
                String payload = "{\"url\":" + JSONObject.quote(url != null ? url : "")
                        + ",\"title\":" + JSONObject.quote(view.getTitle() != null ? view.getTitle() : "")
                        + ",\"canGoBack\":" + view.canGoBack()
                        + ",\"canGoForward\":" + view.canGoForward() + "}";
                dispatchSlotEvent(tabId, "did-navigate", payload);
                dispatchSlotEvent(tabId, "dom-ready", payload);
                dispatchSlotEvent(tabId, "did-stop-loading", payload);
                if (pageLoadLatch != null) pageLoadLatch.countDown();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req != null && req.isForMainFrame()) {
                    recordError(err != null && Build.VERSION.SDK_INT >= 23
                            ? String.valueOf(err.getDescription()) : "Page load error", req.getUrl().toString());
                    dispatchSlotEvent(tabId, "did-stop-loading", "{}");
                }
            }
        });
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(1, 1, Gravity.TOP | Gravity.START);
        root.addView(wv, lp);
        slotWebViews.put(tabId, wv);
        wv.loadUrl(normalizeUrl(initialUrl));
        return wv;
    }

    private void dispatchSlotEvent(String tabId, String eventName, String detailJson) {
        Activity act = activityRef != null ? activityRef.get() : null;
        if (act instanceof com.agy.ui.MainActivity) {
            ((com.agy.ui.MainActivity) act).evaluateMainJs(
                    "window.__agBrowserSlotEvent && window.__agBrowserSlotEvent("
                            + JSONObject.quote(tabId) + ","
                            + JSONObject.quote(eventName) + ","
                            + (detailJson != null ? detailJson : "{}") + ");");
        }
    }

    private JSONObject handleSlotCreate(final JSONObject payload) {
        final Activity act = activityRef != null ? activityRef.get() : null;
        final FrameLayout root = hostRootRef != null ? hostRootRef.get() : null;
        if (act == null || root == null) return statusJson();
        final String tabId = payload.optString("tabId", "default");
        final String url = payload.optString("url", "https://www.google.com/");
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                WebView wv = getOrCreateSlotWebView(act, root, tabId, url);
                browserWebView = wv;
            }
        }, 3000);
        return statusJson();
    }

    private JSONObject handleSlotShow(final JSONObject payload) {
        final Activity act = activityRef != null ? activityRef.get() : null;
        final FrameLayout root = hostRootRef != null ? hostRootRef.get() : null;
        if (act == null || root == null) return statusJson();
        final String tabId = payload.optString("tabId", "default");
        final int x = Math.max(0, (int) Math.round(payload.optDouble("x", 0)));
        final int y = Math.max(0, (int) Math.round(payload.optDouble("y", 0)));
        final int w = Math.max(1, (int) Math.round(payload.optDouble("width", 400)));
        final int h = Math.max(1, (int) Math.round(payload.optDouble("height", 400)));
        final String url = payload.optString("url", "https://www.google.com/");
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                if (panelContainer != null && panelContainer.getVisibility() == View.VISIBLE) {
                    panelContainer.setVisibility(View.GONE);
                }
                for (java.util.Map.Entry<String, WebView> entry : slotWebViews.entrySet()) {
                    if (!entry.getKey().equals(tabId)) {
                        entry.getValue().setVisibility(View.GONE);
                    }
                }
                WebView wv = getOrCreateSlotWebView(act, root, tabId, url);
                FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(w, h, Gravity.TOP | Gravity.START);
                lp.leftMargin = x;
                lp.topMargin = y;
                wv.setLayoutParams(lp);
                wv.setVisibility(View.VISIBLE);
                wv.onResume();
                wv.resumeTimers();
                wv.bringToFront();
                wv.requestLayout();
                wv.invalidate();
                activeSlotId = tabId;
                browserWebView = wv;
                if (wv.getUrl() != null) currentUrl = wv.getUrl();
                if (wv.getTitle() != null) currentTitle = wv.getTitle();
            }
        }, 3000);
        return statusJson();
    }

    private JSONObject handleSlotHide(final JSONObject payload) {
        final String tabId = payload.optString("tabId", "");
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                if (tabId.isEmpty()) {
                    for (WebView wv : slotWebViews.values()) wv.setVisibility(View.GONE);
                    activeSlotId = null;
                } else {
                    WebView wv = slotWebViews.get(tabId);
                    if (wv != null) wv.setVisibility(View.GONE);
                    if (tabId.equals(activeSlotId)) activeSlotId = null;
                }
            }
        }, 2000);
        return statusJson();
    }

    private JSONObject handleSlotDispose(final JSONObject payload) {
        final String tabId = payload.optString("tabId", "");
        final FrameLayout root = hostRootRef != null ? hostRootRef.get() : null;
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                WebView wv = slotWebViews.remove(tabId);
                if (wv != null) {
                    if (root != null) root.removeView(wv);
                    try { wv.stopLoading(); wv.destroy(); } catch (Throwable ignored) {}
                }
                if (tabId.equals(activeSlotId)) activeSlotId = null;
            }
        }, 2000);
        return statusJson();
    }

    private JSONObject handleSlotNav(final JSONObject payload) {
        final String tabId = payload.optString("tabId", "");
        final String url = normalizeUrl(payload.optString("url", ""));
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                WebView wv = slotWebViews.get(tabId);
                if (wv != null) {
                    currentUrl = url;
                    wv.loadUrl(url);
                }
            }
        }, 2000);
        return statusJson();
    }

    private JSONObject handleSlotHistory(final JSONObject payload, final int dir) {
        final String tabId = payload.optString("tabId", "");
        runOnUiAndWait(new Runnable() {
            @Override
            public void run() {
                WebView wv = slotWebViews.get(tabId);
                if (wv == null) return;
                if (dir < 0 && wv.canGoBack()) wv.goBack();
                else if (dir > 0 && wv.canGoForward()) wv.goForward();
                else if (dir == 0) wv.reload();
            }
        }, 2000);
        return statusJson();
    }

    private JSONObject handleSlotJs(final JSONObject payload) {
        final String tabId = payload.optString("tabId", "");
        final String script = payload.optString("script", "");
        final AtomicReference<String> resRef = new AtomicReference<>("null");
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                WebView wv = slotWebViews.get(tabId);
                if (wv == null) { latch.countDown(); return; }
                wv.evaluateJavascript(script, new android.webkit.ValueCallback<String>() {
                    @Override public void onReceiveValue(String v) { resRef.set(v); latch.countDown(); }
                });
            }
        });
        try { latch.await(4, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
        JSONObject out = new JSONObject();
        try { out.put("ok", true); out.put("raw", resRef.get()); } catch (Exception ignored) {}
        return out;
    }

    private boolean openViaAuxTabIfPossible(String resolvedUrl) {
        Activity act = activityRef != null ? activityRef.get() : null;
        final String prevSlotId = activeSlotId;
        if (act instanceof com.agy.ui.MainActivity && (prevSlotId == null || !resolvedUrl.equals(currentUrl))) {
            pageLoadLatch = new CountDownLatch(1);
            ((com.agy.ui.MainActivity) act).evaluateMainJs(
                    "window.__agOpenAuxBrowserTab && window.__agOpenAuxBrowserTab(" + JSONObject.quote(resolvedUrl) + ");");
            long deadline = System.currentTimeMillis() + 1800;
            while (System.currentTimeMillis() < deadline) {
                if (activeSlotId != null && !activeSlotId.equals(prevSlotId)) {
                    return true;
                }
                try { Thread.sleep(60); } catch (InterruptedException ignored) { break; }
            }
        }
        if (activeSlotId != null && slotWebViews.containsKey(activeSlotId)) {
            pageLoadLatch = new CountDownLatch(1);
            final String tabId = activeSlotId;
            final String u = resolvedUrl;
            runOnUiAndWait(new Runnable() {
                @Override
                public void run() {
                    WebView wv = slotWebViews.get(tabId);
                    if (wv != null) {
                        currentUrl = u;
                        browserWebView = wv;
                        wv.setVisibility(View.VISIBLE);
                        wv.onResume();
                        wv.resumeTimers();
                        wv.loadUrl(u);
                    }
                }
            }, 2000);
            return true;
        }
        return false;
    }

    private FrameLayout.LayoutParams computePanelLayoutParams(Activity act) {
        int widthPx = act.getResources().getDisplayMetrics().widthPixels;
        int heightPx = act.getResources().getDisplayMetrics().heightPixels;
        boolean wide = widthPx > heightPx || widthPx >= dp(act, 720);
        if (halfScreen && wide) {
            int halfW = Math.max(dp(act, 360), widthPx / 2);
            return new FrameLayout.LayoutParams(halfW, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.END);
        }
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private void updatePanelLayoutParams() {
        final Activity act = activityRef != null ? activityRef.get() : null;
        if (act == null || panelContainer == null) return;
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                if (panelContainer != null) {
                    panelContainer.setLayoutParams(computePanelLayoutParams(act));
                }
            }
        });
    }

    public void setVisible(final boolean show) {
        this.visible = show;
        ensureUiBuilt();
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                if (panelContainer != null) {
                    Activity act = activityRef != null ? activityRef.get() : null;
                    if (act != null && show) {
                        panelContainer.setLayoutParams(computePanelLayoutParams(act));
                    }
                    panelContainer.setVisibility(show ? View.VISIBLE : View.GONE);
                    if (show) {
                        panelContainer.bringToFront();
                    }
                }
            }
        });
    }

    public JSONObject execute(JSONObject payload) {
        ensureUiBuilt();
        JSONObject resp = new JSONObject();
        if (browserWebView == null) {
            putError(resp, "In-app browser unavailable (MainActivity not attached)");
            return resp;
        }
        String action = payload.optString("action", "status").trim().toLowerCase();
        try {
            switch (action) {
                case "show": {
                    String url = payload.optString("url", "").trim();
                    if (openViaAuxTabIfPossible(url.isEmpty() ? "https://www.google.com/" : normalizeUrl(url))) {
                        return statusJson();
                    }
                    setVisible(true);
                    if (!url.isEmpty()) {
                        return openUrl(url, payload.optBoolean("wait", true));
                    }
                    String loaded = null;
                    try {
                        final AtomicReference<String> uRef = new AtomicReference<>(null);
                        runOnUiAndWait(new Runnable() {
                            @Override public void run() { if (browserWebView != null) uRef.set(browserWebView.getUrl()); }
                        }, 1000);
                        loaded = uRef.get();
                    } catch (Throwable ignored) {}
                    if (loaded == null || loaded.isEmpty() || "about:blank".equals(loaded)) {
                        return openUrl("https://www.google.com", false);
                    }
                    return statusJson();
                }
                case "slot_create":
                    return handleSlotCreate(payload);
                case "slot_show":
                    return handleSlotShow(payload);
                case "slot_hide":
                    return handleSlotHide(payload);
                case "slot_dispose":
                    return handleSlotDispose(payload);
                case "slot_nav":
                    return handleSlotNav(payload);
                case "slot_back":
                    return handleSlotHistory(payload, -1);
                case "slot_forward":
                    return handleSlotHistory(payload, 1);
                case "slot_reload":
                    return handleSlotHistory(payload, 0);
                case "slot_js":
                    return handleSlotJs(payload);
                case "hide":
                    setVisible(false);
                    return statusJson();
                case "status":
                    return statusJson();
                case "open":
                case "goto":
                case "navigate": {
                    String url = payload.optString("url", "").trim();
                    if (url.isEmpty()) {
                        putError(resp, "missing url");
                        return resp;
                    }
                    if (payload.optBoolean("visible", false)) {
                        if (openViaAuxTabIfPossible(normalizeUrl(url))) {
                            if (payload.optBoolean("wait", true)) {
                                try {
                                    if (pageLoadLatch != null) pageLoadLatch.await(12, TimeUnit.SECONDS);
                                } catch (InterruptedException ignored) {}
                            }
                            return statusJson();
                        }
                        setVisible(true);
                    }
                    return openUrl(url, payload.optBoolean("wait", true));
                }
                case "back":
                    runOnUiAndWait(new Runnable() {
                        @Override public void run() { if (browserWebView.canGoBack()) browserWebView.goBack(); }
                    }, 2000);
                    return statusJson();
                case "forward":
                    runOnUiAndWait(new Runnable() {
                        @Override public void run() { if (browserWebView.canGoForward()) browserWebView.goForward(); }
                    }, 2000);
                    return statusJson();
                case "reload":
                    pageLoadLatch = new CountDownLatch(1);
                    runOnUiAndWait(new Runnable() {
                        @Override public void run() { browserWebView.reload(); }
                    }, 2000);
                    pageLoadLatch.await(10, TimeUnit.SECONDS);
                    return statusJson();
                case "snapshot": {
                    boolean interactive = payload.optBoolean("interactive", true);
                    boolean compact = payload.optBoolean("compact", false);
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.snapshot("
                            + interactive + "," + compact + ");})()";
                    return evalBridgeJson(js);
                }
                case "click": {
                    String target = JSONObject.quote(payload.optString("target", ""));
                    JSONObject loc = evalBridgeJson("(function(){return window.__agBrowser&&window.__agBrowser.act('locate'," + target + ");})()");
                    if (loc.optBoolean("ok") && dispatchTouchTap(loc.optDouble("cx", -1), loc.optDouble("cy", -1))) {
                        loc.put("clicked", payload.optString("target", ""));
                        loc.put("touch", true);
                        return loc;
                    }
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.act("
                            + JSONObject.quote(action) + "," + target + ");})()";
                    return evalBridgeJson(js);
                }
                case "dblclick":
                case "hover":
                case "focus":
                case "check":
                case "uncheck":
                case "highlight": {
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.act("
                            + JSONObject.quote(action) + "," + target + ");})()";
                    return evalBridgeJson(js);
                }
                case "fill":
                case "type":
                case "select": {
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String value = JSONObject.quote(payload.optString("value", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.input("
                            + JSONObject.quote(action) + "," + target + "," + value + ");})()";
                    return evalBridgeJson(js);
                }
                case "press": {
                    String key = JSONObject.quote(payload.optString("key", "Enter"));
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.press("
                            + key + "," + target + ");})()";
                    return evalBridgeJson(js);
                }
                case "scroll": {
                    String dir = JSONObject.quote(payload.optString("direction", "down"));
                    int amount = payload.optInt("amount", 480);
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.scroll("
                            + dir + "," + amount + "," + target + ");})()";
                    return evalBridgeJson(js);
                }
                case "get": {
                    String what = JSONObject.quote(payload.optString("what", "url"));
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String attr = JSONObject.quote(payload.optString("attr", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.get("
                            + what + "," + target + "," + attr + ");})()";
                    return evalBridgeJson(js);
                }
                case "is": {
                    String what = JSONObject.quote(payload.optString("what", "visible"));
                    String target = JSONObject.quote(payload.optString("target", ""));
                    String js = "(function(){return window.__agBrowser&&window.__agBrowser.isState("
                            + what + "," + target + ");})()";
                    return evalBridgeJson(js);
                }
                case "eval": {
                    String script = payload.optString("script", "");
                    String js = "(function(){try{var r=(function(){return eval("
                            + JSONObject.quote(script)
                            + ");})();return JSON.stringify({ok:true,result:r===undefined?null:r});}"
                            + "catch(e){return JSON.stringify({ok:false,error:String(e)});}})()";
                    return evalBridgeJson(js);
                }
                case "wait": {
                    long ms = payload.optLong("ms", 1000);
                    String selector = payload.optString("target", "").trim();
                    if (selector.isEmpty()) {
                        Thread.sleep(Math.min(15000, Math.max(50, ms)));
                        return statusJson();
                    }
                    long deadline = System.currentTimeMillis() + Math.min(15000, Math.max(500, ms));
                    while (System.currentTimeMillis() < deadline) {
                        JSONObject check = evalBridgeJson("(function(){return window.__agBrowser&&window.__agBrowser.isState('visible'," + JSONObject.quote(selector) + ");})()");
                        if (check.optBoolean("value", false)) {
                            return check;
                        }
                        Thread.sleep(200);
                    }
                    putError(resp, "Timeout waiting for: " + selector);
                    return resp;
                }
                case "screenshot":
                    return captureScreenshot(payload);
                case "console":
                    resp.put("ok", true);
                    synchronized (consoleLogs) {
                        resp.put("messages", new JSONArray(consoleLogs));
                    }
                    return resp;
                case "errors":
                    resp.put("ok", true);
                    synchronized (pageErrors) {
                        resp.put("errors", new JSONArray(pageErrors));
                    }
                    return resp;
                case "cookies":
                    resp.put("ok", true);
                    String c = CookieManager.getInstance().getCookie(currentUrl);
                    resp.put("url", currentUrl);
                    resp.put("cookies", c != null ? c : "");
                    return resp;
                case "storage":
                    return evalBridgeJson("(function(){try{return JSON.stringify({ok:true,localStorage:Object.assign({},localStorage),sessionStorage:Object.assign({},sessionStorage)});}catch(e){return JSON.stringify({ok:false,error:String(e)});}})()");
                case "close":
                    setVisible(false);
                    navigateInternal("about:blank");
                    return statusJson();
                default:
                    putError(resp, "Unknown agent_browser action: " + action);
                    return resp;
            }
        } catch (Exception e) {
            putError(resp, e.getMessage());
            return resp;
        }
    }

    private JSONObject openUrl(String url, boolean waitForLoad) {
        final String resolved = normalizeUrl(url);
        pageLoadLatch = new CountDownLatch(1);
        navigateInternal(resolved);
        if (waitForLoad) {
            try {
                pageLoadLatch.await(12, TimeUnit.SECONDS);
            } catch (InterruptedException ignored) {}
        }
        return statusJson();
    }

    private void navigateInternal(String rawUrl) {
        final String url = normalizeUrl(rawUrl);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                if (browserWebView != null) {
                    currentUrl = url;
                    if (urlInput != null) urlInput.setText(url);
                    browserWebView.loadUrl(url);
                }
            }
        });
    }

    private static String normalizeUrl(String raw) {
        String u = raw == null ? "" : raw.trim();
        if (u.isEmpty() || "about:blank".equalsIgnoreCase(u)) return "https://www.google.com";
        if (!u.contains("://") && !u.startsWith("about:") && !u.startsWith("data:") && !u.startsWith("javascript:")) {
            if (u.startsWith("localhost") || u.startsWith("127.0.0.1") || u.startsWith("192.168.") || u.startsWith("10.")) {
                return "http://" + u;
            }
            if (u.contains(" ") || !u.contains(".")) {
                try {
                    return "https://www.google.com/search?q=" + java.net.URLEncoder.encode(u, "UTF-8");
                } catch (Exception ignored) {
                    return "https://www.google.com/search?q=" + u.replace(" ", "+");
                }
            }
            return "https://" + u;
        }
        return u;
    }

    private JSONObject statusJson() {
        JSONObject resp = new JSONObject();
        try {
            resp.put("ok", true);
            resp.put("visible", visible);
            resp.put("url", currentUrl);
            resp.put("title", currentTitle);
            resp.put("loading", pageLoading);
            resp.put("desktopUa", desktopUa);
        } catch (Exception ignored) {}
        return resp;
    }

    private WebView getAgentTargetWebView() {
        if (activeSlotId != null) {
            WebView slotWv = slotWebViews.get(activeSlotId);
            if (slotWv != null && slotWv.getVisibility() == View.VISIBLE) {
                return slotWv;
            }
        }
        return browserWebView;
    }

    private boolean dispatchTouchTap(final double cssX, final double cssY) {
        if (cssX < 0 || cssY < 0) return false;
        final java.util.concurrent.atomic.AtomicBoolean ok = new java.util.concurrent.atomic.AtomicBoolean(false);
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    final WebView wv = getAgentTargetWebView();
                    if (wv == null || wv.getWidth() <= 0 || wv.getHeight() <= 0) {
                        return;
                    }
                    float scale = wv.getScale();
                    if (scale <= 0f) scale = wv.getResources().getDisplayMetrics().density;
                    final float px = Math.max(1f, Math.min(wv.getWidth() - 1f, (float) (cssX * scale)));
                    final float py = Math.max(1f, Math.min(wv.getHeight() - 1f, (float) (cssY * scale)));
                    final long downTime = SystemClock.uptimeMillis();
                    MotionEvent down = MotionEvent.obtain(downTime, downTime, MotionEvent.ACTION_DOWN, px, py, 0);
                    wv.dispatchTouchEvent(down);
                    down.recycle();
                    ok.set(true);
                    mainHandler.postDelayed(new Runnable() {
                        @Override
                        public void run() {
                            long upTime = SystemClock.uptimeMillis();
                            MotionEvent up = MotionEvent.obtain(downTime, upTime, MotionEvent.ACTION_UP, px, py, 0);
                            wv.dispatchTouchEvent(up);
                            up.recycle();
                        }
                    }, 35);
                } finally {
                    latch.countDown();
                }
            }
        });
        try { latch.await(2, TimeUnit.SECONDS); } catch (InterruptedException ignored) {}
        return ok.get();
    }

    private JSONObject evalBridgeJson(final String js) {
        final AtomicReference<String> rawRef = new AtomicReference<>(null);
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                WebView targetWv = getAgentTargetWebView();
                if (targetWv == null) {
                    latch.countDown();
                    return;
                }
                // Ensure helper is present
                targetWv.evaluateJavascript(AGENT_BROWSER_JS, null);
                targetWv.evaluateJavascript(js, new android.webkit.ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        rawRef.set(value);
                        latch.countDown();
                    }
                });
            }
        });
        try {
            latch.await(8, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {}

        String raw = rawRef.get();
        if (raw == null || "null".equals(raw)) {
            JSONObject err = new JSONObject();
            putError(err, "No response from browser DOM bridge");
            return err;
        }
        try {
            // WebView wraps returned JS string in JSON quotes
            String unwrapped = raw;
            if (raw.startsWith("\"") && raw.endsWith("\"")) {
                unwrapped = new JSONObject("{\"v\":" + raw + "}").getString("v");
            }
            return new JSONObject(unwrapped);
        } catch (Exception e) {
            JSONObject ok = new JSONObject();
            try {
                ok.put("ok", true);
                ok.put("raw", raw);
            } catch (Exception ignored) {}
            return ok;
        }
    }

    private JSONObject captureScreenshot(JSONObject payload) {
        final JSONObject resp = new JSONObject();
        final AtomicReference<Bitmap> bmpRef = new AtomicReference<>(null);
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    if (browserWebView != null) {
                        int w = Math.max(browserWebView.getWidth(), 720);
                        int h = Math.max(browserWebView.getHeight(), 1080);
                        if (browserWebView.getWidth() == 0 || browserWebView.getHeight() == 0) {
                            browserWebView.measure(
                                    View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
                                    View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
                            browserWebView.layout(0, 0, w, h);
                        }
                        Bitmap bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                        Canvas c = new Canvas(bmp);
                        browserWebView.draw(c);
                        bmpRef.set(bmp);
                    }
                } catch (Throwable t) {
                    Log.w(TAG, "screenshot failed: " + t.getMessage());
                } finally {
                    latch.countDown();
                }
            }
        });
        try {
            latch.await(5, TimeUnit.SECONDS);
        } catch (InterruptedException ignored) {}

        Bitmap bmp = bmpRef.get();
        if (bmp == null) {
            putError(resp, "Failed to capture WebView bitmap");
            return resp;
        }
        try {
            String customPath = payload.optString("path", "").trim();
            File outFile;
            if (!customPath.isEmpty()) {
                outFile = new File(customPath);
            } else {
                File tmpDir = new File(appContext.getFilesDir(), "tmp");
                if (!tmpDir.exists()) tmpDir.mkdirs();
                outFile = new File(tmpDir, "agent_browser_" + System.currentTimeMillis() + ".png");
            }
            if (outFile.getParentFile() != null && !outFile.getParentFile().exists()) {
                outFile.getParentFile().mkdirs();
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            bmp.compress(Bitmap.CompressFormat.PNG, 90, baos);
            byte[] png = baos.toByteArray();
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(png);
            }
            resp.put("ok", true);
            resp.put("path", outFile.getAbsolutePath());
            resp.put("width", bmp.getWidth());
            resp.put("height", bmp.getHeight());
            resp.put("bytes", png.length);
            if (payload.optBoolean("base64", false)) {
                resp.put("base64", Base64.encodeToString(png, Base64.NO_WRAP));
            }
            bmp.recycle();
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    private void injectAgentHelper(WebView view) {
        if (view != null) {
            view.evaluateJavascript(AGENT_BROWSER_JS, null);
        }
    }

    private void recordConsole(String level, String message, String source, int line) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ts", System.currentTimeMillis());
            obj.put("level", level);
            obj.put("text", message != null ? message : "");
            obj.put("source", source != null ? source : "");
            obj.put("line", line);
            synchronized (consoleLogs) {
                consoleLogs.add(obj);
                while (consoleLogs.size() > MAX_LOG_ITEMS) consoleLogs.removeFirst();
            }
        } catch (Exception ignored) {}
    }

    private void recordError(String message, String detail) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("ts", System.currentTimeMillis());
            obj.put("message", message != null ? message : "");
            obj.put("detail", detail != null ? detail : "");
            synchronized (pageErrors) {
                pageErrors.add(obj);
                while (pageErrors.size() > MAX_LOG_ITEMS) pageErrors.removeFirst();
            }
        } catch (Exception ignored) {}
    }

    private void runOnUiAndWait(final Runnable task, long timeoutMs) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            task.run();
            return;
        }
        final CountDownLatch latch = new CountDownLatch(1);
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    task.run();
                } finally {
                    latch.countDown();
                }
            }
        });
        try {
            latch.await(timeoutMs, TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {}
    }

    private static Button makeToolbarBtn(Context ctx, String text, int bg, int fg, int border) {
        Button b = new Button(ctx);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        b.setBackground(roundedBg(ctx, bg, border, 6));
        b.setPadding(dp(ctx, 8), dp(ctx, 4), dp(ctx, 8), dp(ctx, 4));
        b.setMinHeight(dp(ctx, 28));
        b.setMinimumHeight(dp(ctx, 28));
        b.setMinWidth(dp(ctx, 28));
        b.setMinimumWidth(dp(ctx, 28));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(ctx, 4);
        b.setLayoutParams(lp);
        return b;
    }

    private static GradientDrawable roundedBg(Context ctx, int fill, int stroke, int radiusDp) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(fill);
        gd.setCornerRadius(dp(ctx, radiusDp));
        if (stroke != Color.TRANSPARENT) {
            gd.setStroke(1, stroke);
        }
        return gd;
    }

    private static int dp(Context ctx, int v) {
        return Math.round(v * ctx.getResources().getDisplayMetrics().density);
    }

    private static void putError(JSONObject resp, String msg) {
        try {
            resp.put("ok", false);
            resp.put("error", msg == null ? "unknown error" : msg);
        } catch (Exception ignored) {}
    }

    /**
     * Embedded agent-browser compatible DOM accessibility tree & element ref engine.
     */
    private static final String AGENT_BROWSER_JS =
            "(function(){"
            + "if(window.__agBrowser)return;"
            + "if(!window.__agErrHooked){window.__agErrHooked=true;"
            + "window.addEventListener('error',function(e){try{window.__agBrowserInternal&&window.__agBrowserInternal.onPageError(String(e.message||'Error'),String(e.filename||''));}catch(_){}});"
            + "window.addEventListener('unhandledrejection',function(e){try{window.__agBrowserInternal&&window.__agBrowserInternal.onPageError('UnhandledRejection',String(e.reason||''));}catch(_){}});}"
            + "var refs={};"
            + "function isVisible(el){if(!el||el.nodeType!==1)return false;var st=getComputedStyle(el);if(st.display==='none'||st.visibility==='hidden'||parseFloat(st.opacity)===0)return false;var r=el.getBoundingClientRect();return r.width>0&&r.height>0;}"
            + "function roleOf(el){var r=el.getAttribute('role');if(r)return r;var t=el.tagName.toLowerCase();if(t==='a'&&el.hasAttribute('href'))return 'link';if(t==='button'||(t==='input'&&/^(submit|button|reset)$/i.test(el.type)))return 'button';if(t==='input'){if(/^(checkbox)$/i.test(el.type))return 'checkbox';if(/^(radio)$/i.test(el.type))return 'radio';return 'textbox';}if(t==='textarea')return 'textbox';if(t==='select')return 'combobox';if(/^h[1-6]$/.test(t))return 'heading';if(t==='img')return 'img';return t;}"
            + "function labelOf(el){var l=el.getAttribute('aria-label')||el.getAttribute('placeholder')||el.getAttribute('title')||el.getAttribute('alt')||'';if(!l){l=(el.innerText||el.textContent||el.value||'').replace(/\\s+/g,' ').trim();}return l.slice(0,120);}"
            + "function resolve(t){if(!t)return null;var k=t.replace(/^@+/,'');if(refs[k]&&document.contains(refs[k]))return refs[k];if(t.indexOf('text=')===0){var txt=t.slice(5).toLowerCase();var all=document.querySelectorAll('a,button,input,textarea,select,[role],[onclick]');for(var i=0;i<all.length;i++){if(labelOf(all[i]).toLowerCase().indexOf(txt)>=0)return all[i];}return null;}try{return document.querySelector(t);}catch(_){return null;}}"
            + "function flash(el){try{var prev=el.style.outline;el.style.outline='2px solid #38bdf8';setTimeout(function(){el.style.outline=prev;},900);}catch(_){}}"
            + "window.__agBrowser={"
            + "snapshot:function(interactiveOnly,compact){refs={};var lines=[];var idx=0;var sel=interactiveOnly?'a[href],button,input,textarea,select,[role=\"button\"],[role=\"link\"],[role=\"textbox\"],[role=\"checkbox\"],[role=\"menuitem\"],[role=\"tab\"],[tabindex]:not([tabindex=\"-1\"])':'h1,h2,h3,h4,a[href],button,input,textarea,select,[role],[tabindex]:not([tabindex=\"-1\"]),p,li';var nodes=document.querySelectorAll(sel);for(var i=0;i<nodes.length;i++){var el=nodes[i];if(!isVisible(el))continue;var role=roleOf(el);var lbl=labelOf(el);var interactive=/^(a|button|input|textarea|select)$/i.test(el.tagName)||el.hasAttribute('role')||el.hasAttribute('tabindex');if(interactiveOnly&&!interactive)continue;var refStr='';if(interactive){idx++;var ref='e'+idx;refs[ref]=el;el.setAttribute('data-ag-ref',ref);refStr=' [ref='+ref+']';}var extra='';if(el.tagName==='INPUT'&&el.value&&el.type!=='password')extra+=' value=\"'+String(el.value).slice(0,60)+'\"';if(el.checked)extra+=' [checked]';if(el.disabled)extra+=' [disabled]';if(lbl||refStr){lines.push('- '+role+(lbl?' \"'+lbl+'\"':'')+extra+refStr);}if(lines.length>=180)break;}if(compact&&lines.length===0&&document.body){lines.push((document.body.innerText||'').slice(0,1500));}return JSON.stringify({ok:true,url:location.href,title:document.title,refCount:idx,snapshot:lines.join('\\n')});},"
            + "act:function(kind,t){var el=resolve(t);if(!el)return JSON.stringify({ok:false,error:'Element not found: '+t});if(!isVisible(el))return JSON.stringify({ok:false,error:'Element not visible: '+t});if(el.disabled)return JSON.stringify({ok:false,error:'Element disabled: '+t});el.scrollIntoView({block:'center',inline:'center'});flash(el);if(kind==='locate'){var rc=el.getBoundingClientRect();return JSON.stringify({ok:true,cx:rc.left+rc.width/2,cy:rc.top+rc.height/2,url:location.href});}if(kind==='highlight')return JSON.stringify({ok:true,highlighted:t});if(kind==='focus'){el.focus();return JSON.stringify({ok:true});}if(kind==='hover'){el.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));el.dispatchEvent(new MouseEvent('mouseenter',{bubbles:true}));return JSON.stringify({ok:true});}if(kind==='check'||kind==='uncheck'){var want=kind==='check';if('checked' in el&&el.checked!==want){el.click();}return JSON.stringify({ok:true,checked:!!el.checked});}el.focus();el.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true}));el.dispatchEvent(new MouseEvent('mouseup',{bubbles:true,cancelable:true}));el.click();if(kind==='dblclick')el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true,cancelable:true}));return JSON.stringify({ok:true,clicked:t,url:location.href});},"
            + "input:function(kind,t,val){var el=resolve(t);if(!el)return JSON.stringify({ok:false,error:'Element not found: '+t});el.scrollIntoView({block:'center'});flash(el);el.focus();if(kind==='select'){el.value=val;el.dispatchEvent(new Event('change',{bubbles:true}));return JSON.stringify({ok:true,value:el.value});}var proto=el.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;var desc=Object.getOwnPropertyDescriptor(proto,'value');var next=kind==='type'?(String(el.value||'')+val):val;if(desc&&desc.set)desc.set.call(el,next);else el.value=next;el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return JSON.stringify({ok:true,value:el.value});},"
            + "press:function(key,t){var el=t?resolve(t):document.activeElement||document.body;var ev={key:key,code:key,bubbles:true,cancelable:true};el.dispatchEvent(new KeyboardEvent('keydown',ev));el.dispatchEvent(new KeyboardEvent('keypress',ev));el.dispatchEvent(new KeyboardEvent('keyup',ev));if(key==='Enter'&&el&&el.form){try{el.form.requestSubmit?el.form.requestSubmit():el.form.submit();}catch(_){}}return JSON.stringify({ok:true,key:key});},"
            + "scroll:function(dir,amt,t){var box=t?resolve(t):window;var dx=dir==='left'?-amt:dir==='right'?amt:0;var dy=dir==='up'?-amt:dir==='down'?amt:0;if(box&&box.scrollBy)box.scrollBy(dx,dy);else window.scrollBy(dx,dy);return JSON.stringify({ok:true,scrollX:window.scrollX,scrollY:window.scrollY});},"
            + "get:function(what,t,attr){if(what==='url')return JSON.stringify({ok:true,value:location.href});if(what==='title')return JSON.stringify({ok:true,value:document.title});if(what==='count'){return JSON.stringify({ok:true,value:document.querySelectorAll(t).length});}var el=t?resolve(t):document.body;if(!el)return JSON.stringify({ok:false,error:'Element not found: '+t});if(what==='html')return JSON.stringify({ok:true,value:el.outerHTML.slice(0,50000)});if(what==='value')return JSON.stringify({ok:true,value:el.value!==undefined?el.value:''});if(what==='attr')return JSON.stringify({ok:true,value:el.getAttribute(attr)});return JSON.stringify({ok:true,value:(el.innerText||el.textContent||'').trim()});},"
            + "isState:function(what,t){var el=resolve(t);if(!el)return JSON.stringify({ok:true,value:false});if(what==='enabled')return JSON.stringify({ok:true,value:!el.disabled});if(what==='checked')return JSON.stringify({ok:true,value:!!el.checked});return JSON.stringify({ok:true,value:isVisible(el)});}"
            + "};"
            + "})();";
}
