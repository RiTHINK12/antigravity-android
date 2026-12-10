package com.agy.ui;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.util.Log;

import com.agy.gateway.handlers.NotificationHandler;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Checks GitHub Releases for newer APK versions on startup and on demand.
 */
public final class UpdateChecker {

    private static final String TAG = "UpdateChecker";
    public static final String GITHUB_REPO = "RiTHINK12/antigravity-android";
    private static final String RELEASES_API =
            "https://api.github.com/repos/" + GITHUB_REPO + "/releases/latest";
    private static final AtomicBoolean CHECKED = new AtomicBoolean(false);
    private static final int UPDATE_NOTIF_ID = 9002;

    private UpdateChecker() {
    }

    public static void checkOnceInBackground(final Activity activity) {
        if (activity == null || !CHECKED.compareAndSet(false, true)) {
            return;
        }
        runCheck(activity, true, null);
    }

    public static void showOneTimeSupportDialog(final Activity activity) {
        try {
            if (activity == null) return;
            final android.content.SharedPreferences prefs = activity.getSharedPreferences("agy_prefs", Context.MODE_PRIVATE);
            if (prefs.getBoolean("support_prompt_shown_v2", false)) {
                return;
            }
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    if (activity.isFinishing() || activity.isDestroyed()) {
                        return;
                    }
                    float d = activity.getResources().getDisplayMetrics().density;
                    int pad = (int) (18 * d);
                    android.widget.LinearLayout box = new android.widget.LinearLayout(activity);
                    box.setOrientation(android.widget.LinearLayout.VERTICAL);
                    box.setPadding(pad, (int) (8 * d), pad, (int) (4 * d));

                    android.widget.Button btnMe = new android.widget.Button(activity);
                    btnMe.setText("Follow @RiTHINK12");
                    btnMe.setAllCaps(false);
                    btnMe.setOnClickListener(new android.view.View.OnClickListener() {
                        @Override
                        public void onClick(android.view.View v) {
                            try {
                                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/RiTHINK12")));
                            } catch (Throwable ignored) {}
                        }
                    });
                    box.addView(btnMe);

                    android.widget.Button btnOrig = new android.widget.Button(activity);
                    btnOrig.setText("Follow @werdio325-png (Credits)");
                    btnOrig.setAllCaps(false);
                    android.widget.LinearLayout.LayoutParams lp = new android.widget.LinearLayout.LayoutParams(
                            android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                            android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
                    lp.topMargin = (int) (8 * d);
                    btnOrig.setLayoutParams(lp);
                    btnOrig.setOnClickListener(new android.view.View.OnClickListener() {
                        @Override
                        public void onClick(android.view.View v) {
                            try {
                                activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://github.com/werdio325-png")));
                            } catch (Throwable ignored) {}
                        }
                    });
                    box.addView(btnOrig);

                    final android.widget.CheckBox dontShow = new android.widget.CheckBox(activity);
                    dontShow.setText("Don't show this again");
                    android.widget.LinearLayout.LayoutParams clp = new android.widget.LinearLayout.LayoutParams(
                            android.view.ViewGroup.LayoutParams.MATCH_PARENT,
                            android.view.ViewGroup.LayoutParams.WRAP_CONTENT);
                    clp.topMargin = (int) (10 * d);
                    dontShow.setLayoutParams(clp);
                    box.addView(dontShow);

                    new AlertDialog.Builder(activity)
                            .setTitle("Show Support")
                            .setMessage("Thank you for using Antigravity for Android! Follow the creators on GitHub:")
                            .setView(box)
                            .setNegativeButton("Cancel", new DialogInterface.OnClickListener() {
                                @Override
                                public void onClick(DialogInterface dialog, int which) {
                                    if (dontShow.isChecked()) {
                                        prefs.edit().putBoolean("support_prompt_shown_v2", true).apply();
                                    }
                                }
                            })
                            .setOnCancelListener(new DialogInterface.OnCancelListener() {
                                @Override
                                public void onCancel(DialogInterface dialog) {
                                    if (dontShow.isChecked()) {
                                        prefs.edit().putBoolean("support_prompt_shown_v2", true).apply();
                                    }
                                }
                            })
                            .show();
                }
            });
        } catch (Throwable ignored) {}
    }

    public static JSONObject checkNowBlocking(final Activity activity) {
        final JSONObject result = new JSONObject();
        try {
            if (activity == null) {
                result.put("ok", false);
                result.put("error", "No active Activity");
                return result;
            }
            UpdateInfo info = fetchLatest(getLocalVersion(activity));
            result.put("ok", true);
            result.put("currentVersion", getLocalVersion(activity));
            if (info != null) {
                result.put("latestTag", info.tag);
                result.put("updateAvailable", info.updateAvailable);
                result.put("downloadUrl", info.downloadUrl);
                if (info.updateAvailable) {
                    presentUpdate(activity, info);
                }
            } else {
                result.put("updateAvailable", false);
            }
        } catch (Throwable e) {
            try {
                result.put("ok", false);
                result.put("error", e.getMessage());
            } catch (Throwable ignored) {}
        }
        return result;
    }

    private static void runCheck(final Activity activity, final boolean initialDelay, final Runnable onDone) {
        Thread t = new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    if (initialDelay) {
                        Thread.sleep(12000);
                    }
                    UpdateInfo info = fetchLatest(getLocalVersion(activity));
                    if (info != null && info.updateAvailable) {
                        presentUpdate(activity, info);
                    }
                } catch (Throwable e) {
                    Log.d(TAG, "Update check skipped: " + e.getMessage());
                } finally {
                    if (onDone != null) {
                        onDone.run();
                    }
                }
            }
        }, "UpdateCheckThread");
        t.setDaemon(true);
        t.start();
    }

    private static final class UpdateInfo {
        final String tag;
        final String downloadUrl;
        final String notes;
        final String currentVersion;
        final boolean updateAvailable;

        UpdateInfo(String tag, String downloadUrl, String notes, String currentVersion, boolean updateAvailable) {
            this.tag = tag;
            this.downloadUrl = downloadUrl;
            this.notes = notes;
            this.currentVersion = currentVersion;
            this.updateAvailable = updateAvailable;
        }
    }

    private static UpdateInfo fetchLatest(String currentVersion) throws Exception {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(RELEASES_API);
            conn = (HttpURLConnection) url.openConnection();
            conn.setConnectTimeout(5000);
            conn.setReadTimeout(5000);
            conn.setRequestProperty("Accept", "application/vnd.github+json");
            conn.setRequestProperty("User-Agent", "Antigravity-Android/" + currentVersion);
            if (conn.getResponseCode() != 200) {
                return null;
            }
            InputStream is = conn.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            is.close();

            JSONObject json = new JSONObject(out.toString("UTF-8"));
            String tag = json.optString("tag_name", "").trim();
            String htmlUrl = json.optString("html_url", "").trim();
            String body = json.optString("body", "").trim();
            if (tag.isEmpty() || htmlUrl.isEmpty()) {
                return null;
            }

            String downloadUrl = htmlUrl;
            JSONArray assets = json.optJSONArray("assets");
            if (assets != null) {
                String fallbackApkUrl = "";
                for (int i = 0; i < assets.length(); i++) {
                    JSONObject asset = assets.optJSONObject(i);
                    if (asset == null) continue;
                    String name = asset.optString("name", "").toLowerCase();
                    String dl = asset.optString("browser_download_url", "");
                    if (name.equals("antigravity.apk") && !dl.isEmpty()) {
                        downloadUrl = dl;
                        fallbackApkUrl = "";
                        break;
                    }
                    if (name.endsWith(".apk") && !dl.isEmpty() && fallbackApkUrl.isEmpty()) {
                        fallbackApkUrl = dl;
                    }
                }
                if (!fallbackApkUrl.isEmpty()) {
                    downloadUrl = fallbackApkUrl;
                }
            }

            boolean newer = isNewerVersion(tag, currentVersion);
            return new UpdateInfo(tag, downloadUrl, body, currentVersion, newer);
        } finally {
            if (conn != null) {
                try { conn.disconnect(); } catch (Throwable ignored) {}
            }
        }
    }

    private static void presentUpdate(final Activity activity, final UpdateInfo info) {
        postUpdateNotification(activity, info);
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (activity.isFinishing() || activity.isDestroyed()) {
                    return;
                }
                String msg = "A new update (" + info.tag + ") is available on GitHub (current: v"
                        + info.currentVersion + ").";
                String cleanNotes = cleanReleaseNotes(info.notes);
                if (!cleanNotes.isEmpty()) {
                    String preview = cleanNotes.length() > 350
                            ? cleanNotes.substring(0, 350).trim() + "..."
                            : cleanNotes;
                    msg += "\n\n" + preview;
                }
                new AlertDialog.Builder(activity)
                        .setTitle("Update Available (" + info.tag + ")")
                        .setMessage(msg)
                        .setPositiveButton("Download APK", new DialogInterface.OnClickListener() {
                            @Override
                            public void onClick(DialogInterface dialog, int which) {
                                try {
                                    activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(info.downloadUrl)));
                                } catch (Throwable ignored) {}
                            }
                        })
                        .setNegativeButton("Later", null)
                        .show();
            }
        });
    }

    private static void postUpdateNotification(Context context, UpdateInfo info) {
        try {
            NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            int icon = context.getResources().getIdentifier("ic_notification", "drawable", context.getPackageName());
            if (icon == 0) icon = android.R.drawable.stat_sys_download_done;

            Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(info.downloadUrl));
            int flags = PendingIntent.FLAG_UPDATE_CURRENT
                    | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
            PendingIntent pi = PendingIntent.getActivity(context, UPDATE_NOTIF_ID, viewIntent, flags);

            Notification.Builder b = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    ? new Notification.Builder(context, NotificationHandler.CHANNEL_ALERTS)
                    : new Notification.Builder(context);
            b.setSmallIcon(icon)
                    .setContentTitle("Antigravity Update Available (" + info.tag + ")")
                    .setContentText("Tap to download the latest APK release (current: v" + info.currentVersion + ").")
                    .setContentIntent(pi)
                    .setAutoCancel(true);
            nm.notify("agy_update", UPDATE_NOTIF_ID, b.build());
        } catch (Throwable ignored) {}
    }

    private static String getLocalVersion(Activity activity) {
        try {
            PackageInfo pi = activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0);
            if (pi != null && pi.versionName != null && !pi.versionName.isEmpty()) {
                return pi.versionName;
            }
        } catch (Throwable ignored) {}
        return com.agy.BuildConfig.APP_VERSION_NAME;
    }

    static String cleanReleaseNotes(String raw) {
        if (raw == null || raw.trim().isEmpty()) return "";
        String s = raw
                .replaceAll("(?s)<!--.*?-->", " ")
                .replaceAll("(?i)<br\\s*/?>", "\n")
                .replaceAll("(?i)</(p|div|h[1-6]|li|tr)>", "\n")
                .replaceAll("<[^>]+>", " ")
                .replace("&bull;", "•")
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&nbsp;", " ");
        String[] lines = s.split("\\r?\\n");
        StringBuilder sb = new StringBuilder();
        for (String line : lines) {
            String t = line.trim();
            if (t.isEmpty()) continue;
            if (t.matches("^[-*_]{3,}$")) continue;
            if (t.matches("^\\|[\\s:\\-|]+\\|?$")) continue;
            t = t.replaceAll("^#{1,6}\\s*", "");
            if (t.startsWith("|")) {
                t = t.replaceAll("^\\|\\s*|\\s*\\|$", "").replaceAll("\\s*\\|\\s*", " — ");
            }
            t = t.replace("**", "").replace("`", "").replaceAll("\\s{2,}", " ").trim();
            if (t.isEmpty()) continue;
            if (sb.length() > 0) sb.append("\n");
            sb.append(t);
        }
        return sb.toString().trim();
    }

    static boolean isNewerVersion(String remoteTag, String localVersion) {
        String r = remoteTag.replaceAll("^[^0-9]*", "");
        String l = (localVersion == null ? "" : localVersion).replaceAll("^[^0-9]*", "");
        if (r.isEmpty()) return false;
        if (l.isEmpty()) return true;
        String[] rp = r.split("\\.");
        String[] lp = l.split("\\.");
        int max = Math.max(rp.length, lp.length);
        for (int i = 0; i < max; i++) {
            int rv = i < rp.length ? parseIntSafe(rp[i]) : 0;
            int lv = i < lp.length ? parseIntSafe(lp[i]) : 0;
            if (rv > lv) return true;
            if (rv < lv) return false;
        }
        return false;
    }

    private static int parseIntSafe(String s) {
        try {
            String digits = s.replaceAll("[^0-9].*$", "");
            return digits.isEmpty() ? 0 : Integer.parseInt(digits);
        } catch (Throwable e) {
            return 0;
        }
    }
}
