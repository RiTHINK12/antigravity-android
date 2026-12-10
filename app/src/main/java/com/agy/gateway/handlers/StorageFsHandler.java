package com.agy.gateway.handlers;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.Settings;
import android.util.Log;

import com.agy.shell.ShizukuBridge;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Comparator;

/**
 * Handles direct filesystem inspection, directory browsing, folder creation
 * (including /storage/emulated/0/Download), and git safe.directory registration.
 */
public final class StorageFsHandler {

    private static final String TAG = "StorageFsHandler";
    private static final int MAX_READ_BYTES = 512 * 1024;

    private final Context context;
    private final ShizukuBridge shizuku;

    public StorageFsHandler(Context context) {
        this.context = context.getApplicationContext();
        this.shizuku = new ShizukuBridge(this.context);
    }

    public static boolean hasAllFilesAccess() {
        if (Build.VERSION.SDK_INT >= 30) {
            try {
                return Environment.isExternalStorageManager();
            } catch (Throwable t) {
                return false;
            }
        }
        return true;
    }

    public JSONObject handleStatus() {
        JSONObject resp = new JSONObject();
        try {
            File ext = Environment.getExternalStorageDirectory();
            File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
            File documents = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
            File home = context.getFilesDir();
            File projects = new File(home, "projects");

            resp.put("ok", true);
            resp.put("allFilesAccess", hasAllFilesAccess());
            resp.put("sdkInt", Build.VERSION.SDK_INT);
            resp.put("storage", ext != null ? ext.getAbsolutePath() : "/storage/emulated/0");
            resp.put("downloads", downloads != null ? downloads.getAbsolutePath() : "/storage/emulated/0/Download");
            resp.put("documents", documents != null ? documents.getAbsolutePath() : "/storage/emulated/0/Documents");
            resp.put("home", home.getAbsolutePath());
            resp.put("projects", projects.getAbsolutePath());
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleList(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String rawPath = payload.optString("path", "").trim();
            boolean showHidden = payload.optBoolean("hidden", false);
            if (rawPath.isEmpty()) {
                rawPath = Environment.getExternalStorageDirectory().getAbsolutePath();
            }
            File dir = new File(rawPath);
            if (!dir.exists() || !dir.isDirectory()) {
                // Fallback via Shizuku for protected dirs like Android/data
                if (shizuku.isAvailable()) {
                    String out = shizuku.exec("ls -la " + quoteShell(rawPath));
                    resp.put("ok", true);
                    resp.put("path", rawPath);
                    resp.put("viaShizuku", true);
                    resp.put("rawListing", out);
                    resp.put("entries", new JSONArray());
                    return resp;
                }
                putError(resp, "Not a directory: " + rawPath);
                return resp;
            }

            File[] children = dir.listFiles();
            if (children == null) {
                if (shizuku.isAvailable()) {
                    String out = shizuku.exec("ls -la " + quoteShell(dir.getAbsolutePath()));
                    resp.put("ok", true);
                    resp.put("path", dir.getAbsolutePath());
                    resp.put("viaShizuku", true);
                    resp.put("rawListing", out);
                    resp.put("entries", new JSONArray());
                    return resp;
                }
                putError(resp, "Cannot read directory (check All Files Access): " + dir.getAbsolutePath());
                return resp;
            }

            Arrays.sort(children, new Comparator<File>() {
                @Override
                public int compare(File a, File b) {
                    if (a.isDirectory() != b.isDirectory()) {
                        return a.isDirectory() ? -1 : 1;
                    }
                    return a.getName().compareToIgnoreCase(b.getName());
                }
            });

            JSONArray entries = new JSONArray();
            for (File child : children) {
                String name = child.getName();
                if (!showHidden && name.startsWith(".")) {
                    continue;
                }
                JSONObject item = new JSONObject();
                item.put("name", name);
                item.put("path", child.getAbsolutePath());
                item.put("isDir", child.isDirectory());
                item.put("size", child.isDirectory() ? 0L : child.length());
                item.put("mtime", child.lastModified());
                item.put("canWrite", child.canWrite());
                entries.put(item);
            }

            resp.put("ok", true);
            resp.put("path", dir.getAbsolutePath());
            resp.put("parent", dir.getParent() != null ? dir.getParent() : "");
            resp.put("canWrite", dir.canWrite());
            resp.put("allFilesAccess", hasAllFilesAccess());
            resp.put("entries", entries);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleMkdir(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String rawPath = payload.optString("path", "").trim();
            String name = payload.optString("name", "").trim();
            if (rawPath.isEmpty()) {
                putError(resp, "missing path");
                return resp;
            }
            File target = name.isEmpty() ? new File(rawPath) : new File(rawPath, name);
            if (target.exists()) {
                if (target.isDirectory()) {
                    resp.put("ok", true);
                    resp.put("path", target.getAbsolutePath());
                    resp.put("created", false);
                    return resp;
                }
                putError(resp, "A file already exists at: " + target.getAbsolutePath());
                return resp;
            }

            boolean created = target.mkdirs();
            if (!created && shizuku.isAvailable()) {
                shizuku.exec("mkdir -p " + quoteShell(target.getAbsolutePath()));
                created = target.isDirectory();
            }
            if (!created) {
                putError(resp, "Failed to create folder (grant All Files Access): " + target.getAbsolutePath());
                return resp;
            }
            resp.put("ok", true);
            resp.put("path", target.getAbsolutePath());
            resp.put("created", true);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleRead(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String rawPath = payload.optString("path", "").trim();
            int maxBytes = Math.min(MAX_READ_BYTES, Math.max(1024, payload.optInt("max_bytes", 131072)));
            if (rawPath.isEmpty()) {
                putError(resp, "missing path");
                return resp;
            }
            File f = new File(rawPath);
            if (!f.isFile()) {
                putError(resp, "File not found: " + rawPath);
                return resp;
            }
            ByteArrayOutputStream baos = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0;
            boolean truncated = false;
            try (FileInputStream fis = new FileInputStream(f)) {
                int r;
                while ((r = fis.read(buf)) != -1) {
                    if (total + r > maxBytes) {
                        baos.write(buf, 0, maxBytes - total);
                        truncated = true;
                        break;
                    }
                    baos.write(buf, 0, r);
                    total += r;
                }
            }
            resp.put("ok", true);
            resp.put("path", f.getAbsolutePath());
            resp.put("size", f.length());
            resp.put("truncated", truncated);
            resp.put("content", new String(baos.toByteArray(), StandardCharsets.UTF_8));
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleWrite(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String rawPath = payload.optString("path", "").trim();
            String content = payload.optString("content", "");
            if (rawPath.isEmpty()) {
                putError(resp, "missing path");
                return resp;
            }
            File f = new File(rawPath);
            File parent = f.getParentFile();
            if (parent != null && !parent.exists()) {
                parent.mkdirs();
            }
            try (FileOutputStream fos = new FileOutputStream(f, false)) {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
                fos.flush();
            }
            resp.put("ok", true);
            resp.put("path", f.getAbsolutePath());
            resp.put("bytes", content.getBytes(StandardCharsets.UTF_8).length);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleOpenAllFilesPermission() {
        JSONObject resp = new JSONObject();
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION);
                intent.setData(Uri.parse("package:" + context.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(intent);
            }
            resp.put("ok", true);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION);
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(fallback);
                resp.put("ok", true);
            } catch (Exception ex) {
                putError(resp, ex.getMessage());
            }
        }
        return resp;
    }

    public static void registerGitSafeDirectoryAsync(final Context ctx, final String path) {
        if (path == null || path.trim().isEmpty()) {
            return;
        }
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String home = ctx.getFilesDir().getAbsolutePath();
                    File gitBin = new File(home, "usr/bin/git");
                    if (!gitBin.isFile()) {
                        return;
                    }
                    ProcessBuilder pb = new ProcessBuilder(
                            gitBin.getAbsolutePath(),
                            "config", "--global", "--add", "safe.directory", path);
                    pb.environment().put("HOME", home);
                    pb.environment().put("GIT_CONFIG_NOSYSTEM", "1");
                    pb.environment().put("PATH", home + "/usr/bin:/system/bin");
                    Process p = pb.start();
                    p.waitFor();
                } catch (Throwable t) {
                    Log.d(TAG, "git safe.directory skipped: " + t.getMessage());
                }
            }
        }, "GitSafeDir").start();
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
