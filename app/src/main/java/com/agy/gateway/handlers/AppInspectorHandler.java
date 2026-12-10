package com.agy.gateway.handlers;

import android.app.ActivityManager;
import android.app.AppOpsManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.util.Log;

import com.agy.shell.ShizukuBridge;
import com.agy.util.AppFileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.util.Collections;
import java.util.Comparator;
import java.util.List;

/**
 * Provides PC-like Android system access for the agent and UI:
 * permission audits, running apps, installed packages, UI/logcat inspection,
 * local TCP listening ports, and APK installation/launch/stop.
 */
public final class AppInspectorHandler {

    private static final String TAG = "AppInspectorHandler";

    private final Context context;
    private final ShizukuBridge shizuku;
    private final ExecHandler execHandler;

    public AppInspectorHandler(Context context, ExecHandler execHandler) {
        this.context = context.getApplicationContext();
        this.shizuku = new ShizukuBridge(this.context);
        this.execHandler = execHandler;
    }

    public JSONObject handlePermissions() {
        JSONObject resp = new JSONObject();
        try {
            resp.put("ok", true);
            resp.put("allFilesAccess", StorageFsHandler.hasAllFilesAccess());
            resp.put("usageStats", hasUsageStatsPermission());
            resp.put("installPackages", canRequestPackageInstalls());
            resp.put("batteryUnrestricted", isIgnoringBatteryOptimizations());
            resp.put("shizukuBinary", shizuku.isAvailable());
            boolean shizukuRunning = false;
            if (shizuku.isAvailable()) {
                String idOut = shizuku.exec("id");
                shizukuRunning = idOut != null && idOut.contains("uid=");
            }
            resp.put("shizukuRunning", shizukuRunning);
            resp.put("sdkInt", Build.VERSION.SDK_INT);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleOpenPermission(JSONObject payload) {
        JSONObject resp = new JSONObject();
        String kind = payload.optString("kind", "").trim().toLowerCase();
        try {
            Intent intent = null;
            if ("all_files".equals(kind)) {
                if (Build.VERSION.SDK_INT >= 30) {
                    intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:" + context.getPackageName()));
                }
            } else if ("usage_stats".equals(kind)) {
                intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
            } else if ("install_packages".equals(kind)) {
                if (Build.VERSION.SDK_INT >= 26) {
                    intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + context.getPackageName()));
                }
            } else if ("battery".equals(kind)) {
                if (Build.VERSION.SDK_INT >= 23) {
                    intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                            Uri.parse("package:" + context.getPackageName()));
                }
            } else {
                intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:" + context.getPackageName()));
            }
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            }
            resp.put("ok", true);
            resp.put("kind", kind);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handlePackages(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            boolean includeSystem = payload.optBoolean("include_system", false);
            String query = payload.optString("query", "").trim().toLowerCase();
            int limit = Math.min(500, Math.max(10, payload.optInt("limit", 150)));

            PackageManager pm = context.getPackageManager();
            List<PackageInfo> pkgs = pm.getInstalledPackages(0);
            JSONArray arr = new JSONArray();
            for (PackageInfo pi : pkgs) {
                ApplicationInfo ai = pi.applicationInfo;
                if (ai == null) continue;
                boolean isSys = (ai.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                if (!includeSystem && isSys) continue;

                String label = String.valueOf(pm.getApplicationLabel(ai));
                if (!query.isEmpty()) {
                    if (!pi.packageName.toLowerCase().contains(query)
                            && !label.toLowerCase().contains(query)) {
                        continue;
                    }
                }
                JSONObject item = new JSONObject();
                item.put("package", pi.packageName);
                item.put("label", label);
                item.put("versionName", pi.versionName != null ? pi.versionName : "");
                item.put("versionCode", Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode);
                item.put("isSystem", isSys);
                item.put("apkPath", ai.sourceDir != null ? ai.sourceDir : "");
                item.put("launchable", pm.getLaunchIntentForPackage(pi.packageName) != null);
                arr.put(item);
                if (arr.length() >= limit) break;
            }
            resp.put("ok", true);
            resp.put("count", arr.length());
            resp.put("packages", arr);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleRunning(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            JSONArray recentApps = new JSONArray();
            if (Build.VERSION.SDK_INT >= 21 && hasUsageStatsPermission()) {
                UsageStatsManager usm = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
                if (usm != null) {
                    long now = System.currentTimeMillis();
                    List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, now - 3600_000L * 24L, now);
                    if (stats != null) {
                        Collections.sort(stats, new Comparator<UsageStats>() {
                            @Override
                            public int compare(UsageStats a, UsageStats b) {
                                return Long.compare(b.getLastTimeUsed(), a.getLastTimeUsed());
                            }
                        });
                        PackageManager pm = context.getPackageManager();
                        int max = Math.min(25, stats.size());
                        for (int i = 0; i < max; i++) {
                            UsageStats us = stats.get(i);
                            if (us.getLastTimeUsed() <= 0) continue;
                            JSONObject o = new JSONObject();
                            o.put("package", us.getPackageName());
                            try {
                                ApplicationInfo ai = pm.getApplicationInfo(us.getPackageName(), 0);
                                o.put("label", String.valueOf(pm.getApplicationLabel(ai)));
                            } catch (Exception ignored) {
                                o.put("label", us.getPackageName());
                            }
                            o.put("lastUsedMs", us.getLastTimeUsed());
                            o.put("foregroundMs", us.getTotalTimeInForeground());
                            recentApps.put(o);
                        }
                    }
                }
            }

            JSONArray procs = new JSONArray();
            ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                List<ActivityManager.RunningAppProcessInfo> running = am.getRunningAppProcesses();
                if (running != null) {
                    for (ActivityManager.RunningAppProcessInfo rp : running) {
                        JSONObject p = new JSONObject();
                        p.put("processName", rp.processName);
                        p.put("pid", rp.pid);
                        p.put("importance", rp.importance);
                        procs.put(p);
                    }
                }
            }

            String shizukuTop = "";
            String shizukuPs = "";
            if (shizuku.isAvailable()) {
                String top = shizuku.exec("dumpsys activity activities | grep -E 'mResumedActivity|topResumedActivity|ResumedActivity' | head -n 10");
                if (top != null && !top.contains("Server is not running")) {
                    shizukuTop = top.trim();
                    String ps = shizuku.exec("ps -A -o PID,NAME,RSS | grep -E '\\.' | head -n 60");
                    if (ps != null) {
                        shizukuPs = ps.trim();
                    }
                }
            }

            resp.put("ok", true);
            resp.put("usageStatsGranted", hasUsageStatsPermission());
            resp.put("recentApps", recentApps);
            resp.put("appProcesses", procs);
            resp.put("shizukuTopActivity", shizukuTop);
            resp.put("shizukuProcesses", shizukuPs);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleInspect(JSONObject payload) {
        JSONObject resp = new JSONObject();
        String mode = payload.optString("mode", "logcat").trim().toLowerCase();
        String pkg = payload.optString("package", "").trim();
        int lines = Math.min(500, Math.max(20, payload.optInt("lines", 120)));
        try {
            if ("ports".equals(mode)) {
                return handlePorts();
            }
            if (!shizuku.isAvailable()) {
                if ("logcat".equals(mode)) {
                    JSONObject execReq = new JSONObject();
                    execReq.put("cmd", "logcat -d -t " + lines + (pkg.isEmpty() ? "" : " | grep -i " + quoteShell(pkg)));
                    execReq.put("source", "inspector");
                    return execHandler.handle(execReq);
                }
                putError(resp, "Shizuku (rish) binary not available for " + mode);
                return resp;
            }

            if ("ui".equals(mode) || "uiautomator".equals(mode)) {
                File outXml = new File(context.getCacheDir(), "ui_dump.xml");
                String cmd = "uiautomator dump /data/local/tmp/agy_ui_dump.xml && cat /data/local/tmp/agy_ui_dump.xml";
                String output = shizuku.exec(cmd);
                resp.put("ok", output != null && !output.contains("Server is not running"));
                resp.put("mode", "uiautomator");
                resp.put("xml", output);
                return resp;
            } else if ("screenshot".equals(mode)) {
                File outDir = new File(context.getFilesDir(), "tmp");
                if (!outDir.exists()) outDir.mkdirs();
                String tmpRemote = "/data/local/tmp/agy_screen.png";
                File dest = new File(outDir, "device_screen_" + System.currentTimeMillis() + ".png");
                String output = shizuku.exec("screencap -p " + tmpRemote + " && cat " + tmpRemote + " > " + quoteShell(dest.getAbsolutePath()));
                boolean exists = dest.isFile() && dest.length() > 0;
                resp.put("ok", exists);
                resp.put("path", exists ? dest.getAbsolutePath() : "");
                resp.put("bytes", exists ? dest.length() : 0);
                if (!exists) resp.put("output", output);
                return resp;
            } else if ("dumpsys".equals(mode)) {
                String target = pkg.isEmpty() ? "activity top" : "package " + quoteShell(pkg);
                String out = shizuku.exec("dumpsys " + target + " | head -n " + lines);
                resp.put("ok", out != null);
                resp.put("mode", "dumpsys");
                resp.put("output", out);
                return resp;
            } else {
                String cmd = "logcat -d -t " + lines + (pkg.isEmpty() ? "" : " | grep -i " + quoteShell(pkg));
                String out = shizuku.exec(cmd);
                resp.put("ok", out != null);
                resp.put("mode", "logcat");
                resp.put("output", out);
                return resp;
            }
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleDeploy(JSONObject payload) {
        JSONObject resp = new JSONObject();
        String action = payload.optString("action", "install").trim().toLowerCase();
        String apkPath = payload.optString("apk_path", "").trim();
        String pkg = payload.optString("package", "").trim();
        try {
            if ("launch".equals(action)) {
                if (pkg.isEmpty()) {
                    putError(resp, "missing package");
                    return resp;
                }
                Intent launch = context.getPackageManager().getLaunchIntentForPackage(pkg);
                if (launch != null) {
                    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    context.startActivity(launch);
                    resp.put("ok", true);
                    resp.put("method", "intent");
                    return resp;
                }
                if (shizuku.isAvailable()) {
                    String out = shizuku.exec("monkey -p " + quoteShell(pkg) + " -c android.intent.category.LAUNCHER 1");
                    resp.put("ok", out != null && !out.contains("Error"));
                    resp.put("output", out);
                    resp.put("method", "rish");
                    return resp;
                }
                putError(resp, "No launch intent found for " + pkg);
                return resp;
            } else if ("stop".equals(action)) {
                if (pkg.isEmpty()) {
                    putError(resp, "missing package");
                    return resp;
                }
                if (shizuku.isAvailable()) {
                    String out = shizuku.exec("am force-stop " + quoteShell(pkg));
                    resp.put("ok", true);
                    resp.put("output", out);
                    return resp;
                }
                putError(resp, "Shizuku is required to force-stop external apps");
                return resp;
            } else {
                if (apkPath.isEmpty()) {
                    putError(resp, "missing apk_path");
                    return resp;
                }
                File apk = new File(apkPath);
                if (!apk.isFile()) {
                    putError(resp, "APK not found: " + apkPath);
                    return resp;
                }
                boolean useShizuku = payload.optBoolean("use_shizuku", true);
                if (useShizuku && shizuku.isAvailable()) {
                    String out = shizuku.exec("pm install -r " + quoteShell(apk.getAbsolutePath()));
                    if (out != null && out.contains("Success")) {
                        resp.put("ok", true);
                        resp.put("method", "rish_pm_install");
                        resp.put("output", out.trim());
                        return resp;
                    }
                }
                Uri contentUri = AppFileProvider.getUriForFile(context, apk);
                Intent intent = new Intent(Intent.ACTION_VIEW);
                intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                context.startActivity(intent);
                resp.put("ok", true);
                resp.put("method", "android_installer_ui");
                return resp;
            }
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handlePorts() {
        JSONObject resp = new JSONObject();
        JSONArray listeners = new JSONArray();
        java.util.Set<Integer> seenPorts = new java.util.HashSet<>();
        try {
            parseProcNetTcp("/proc/net/tcp", "tcp4", listeners, seenPorts);
            parseProcNetTcp("/proc/net/tcp6", "tcp6", listeners, seenPorts);

            // Android 10+ SELinux hides /proc/net/tcp from unprivileged apps: use Shizuku if active
            if (listeners.length() == 0 && shizuku.isAvailable()) {
                String out = shizuku.exec("ss -tln 2>/dev/null || cat /proc/net/tcp /proc/net/tcp6 2>/dev/null");
                if (out != null && !out.contains("Server is not running")) {
                    parseSsOrProcOutput(out, listeners, seenPorts);
                }
            }

            // Always probe common local dev & core ports on 127.0.0.1 as guaranteed fallback
            int[] commonPorts = new int[]{3000, 3001, 4173, 5000, 5173, 8000, 8080, 8888, 45157, 45158, 45160, 45161};
            for (int p : commonPorts) {
                if (seenPorts.contains(p)) continue;
                if (isLocalPortOpen(p)) {
                    seenPorts.add(p);
                    JSONObject item = new JSONObject();
                    item.put("proto", "tcp");
                    item.put("port", p);
                    item.put("probe", true);
                    listeners.put(item);
                }
            }

            resp.put("ok", true);
            resp.put("listeners", listeners);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    private static boolean isLocalPortOpen(int port) {
        try (java.net.Socket s = new java.net.Socket()) {
            s.connect(new java.net.InetSocketAddress("127.0.0.1", port), 120);
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    private static void parseSsOrProcOutput(String out, JSONArray listeners, java.util.Set<Integer> seen) {
        String[] lines = out.split("\\r?\\n");
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.isEmpty() || trimmed.startsWith("State") || trimmed.startsWith("sl")) continue;
            if (trimmed.contains(":")) {
                String[] tokens = trimmed.split("\\s+");
                for (String tok : tokens) {
                    int idx = tok.lastIndexOf(':');
                    if (idx > 0 && idx < tok.length() - 1) {
                        String pStr = tok.substring(idx + 1).replaceAll("[^0-9A-Fa-f]", "");
                        try {
                            int port = tok.contains("0000") && pStr.length() == 4
                                    ? Integer.parseInt(pStr, 16)
                                    : Integer.parseInt(pStr);
                            if (port > 0 && port <= 65535 && !seen.contains(port)) {
                                seen.add(port);
                                JSONObject item = new JSONObject();
                                item.put("proto", "tcp");
                                item.put("port", port);
                                listeners.put(item);
                            }
                        } catch (Exception ignored) {}
                    }
                }
            }
        }
    }

    private static void parseProcNetTcp(String path, String proto, JSONArray out, java.util.Set<Integer> seen) {
        File f = new File(path);
        if (!f.canRead()) return;
        try (BufferedReader br = new BufferedReader(new FileReader(f))) {
            String line = br.readLine(); // skip header
            while ((line = br.readLine()) != null) {
                String[] cols = line.trim().split("\\s+");
                if (cols.length < 4) continue;
                // st == "0A" means TCP_LISTEN
                if (!"0A".equalsIgnoreCase(cols[3])) continue;
                String local = cols[1];
                int colon = local.indexOf(':');
                if (colon < 0) continue;
                int port = Integer.parseInt(local.substring(colon + 1), 16);
                if (seen.contains(port)) continue;
                seen.add(port);
                JSONObject item = new JSONObject();
                item.put("proto", proto);
                item.put("port", port);
                item.put("uid", cols.length > 7 ? cols[7] : "");
                out.put(item);
            }
        } catch (Exception e) {
            Log.d(TAG, "parseProcNetTcp error: " + e.getMessage());
        }
    }

    private boolean hasUsageStatsPermission() {
        try {
            AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode = Build.VERSION.SDK_INT >= 29
                    ? appOps.unsafeCheckOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName())
                    : appOps.checkOpNoThrow(AppOpsManager.OPSTR_GET_USAGE_STATS, Process.myUid(), context.getPackageName());
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Throwable t) {
            return false;
        }
    }

    private boolean canRequestPackageInstalls() {
        if (Build.VERSION.SDK_INT >= 26) {
            try {
                return context.getPackageManager().canRequestPackageInstalls();
            } catch (Throwable t) {
                return false;
            }
        }
        return true;
    }

    private boolean isIgnoringBatteryOptimizations() {
        if (Build.VERSION.SDK_INT >= 23) {
            try {
                PowerManager pm = (PowerManager) context.getSystemService(Context.POWER_SERVICE);
                return pm != null && pm.isIgnoringBatteryOptimizations(context.getPackageName());
            } catch (Throwable t) {
                return false;
            }
        }
        return true;
    }

    private static String quoteShell(String s) {
        return "'" + s.replace("'", "'\"'\"'") + "'";
    }

    private static void putError(JSONObject resp, String msg) {
        try {
            resp.put("ok", false);
            resp.put("error", msg == null ? "unknown error" : msg);
        } catch (Exception ignored) {}
    }
}
