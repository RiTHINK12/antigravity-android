package com.agy.gateway.handlers;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Manages local Antigravity Skills, MCP server configurations, and background
 * automations (agy-daemon) for the Customizations / Plugins UI.
 */
public final class PluginsHandler {

    private final Context context;

    public PluginsHandler(Context context) {
        this.context = context.getApplicationContext();
    }

    public JSONObject handleList(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            File files = context.getFilesDir();
            String workspace = payload.optString("workspace", "").trim();

            JSONArray skills = new JSONArray();
            collectSkills(new File(files, ".gemini/antigravity/skills"), "global", skills);
            collectSkills(new File(files, ".agents/skills"), "agent", skills);
            if (!workspace.isEmpty()) {
                collectSkills(new File(workspace, ".agents/skills"), "workspace", skills);
            }

            File mcpFile = new File(files, ".gemini/config/mcp_config.json");
            JSONObject mcpServers = readMcpServers(mcpFile);

            resp.put("ok", true);
            resp.put("skills", skills);
            resp.put("mcpServers", mcpServers);
            resp.put("mcpConfigPath", mcpFile.getAbsolutePath());
            resp.put("installedPlugins", readInstalledManifest());
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleSaveMcp(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            File mcpFile = new File(context.getFilesDir(), ".gemini/config/mcp_config.json");
            if (mcpFile.getParentFile() != null && !mcpFile.getParentFile().exists()) {
                mcpFile.getParentFile().mkdirs();
            }
            if (payload.has("content")) {
                String content = payload.optString("content", "").trim();
                JSONObject parsed = new JSONObject(content.isEmpty() ? "{\"mcpServers\":{}}" : content);
                try (FileOutputStream fos = new FileOutputStream(mcpFile, false)) {
                    fos.write(parsed.toString(2).getBytes(StandardCharsets.UTF_8));
                }
                resp.put("ok", true);
                resp.put("mcpServers", parsed.optJSONObject("mcpServers"));
                return resp;
            }
            String name = payload.optString("name", "").trim();
            String command = payload.optString("command", "").trim();
            JSONArray args = payload.optJSONArray("args");
            boolean disabled = payload.optBoolean("disabled", false);
            if (name.isEmpty() || command.isEmpty()) {
                putError(resp, "missing name or command");
                return resp;
            }
            JSONObject root = new JSONObject();
            if (mcpFile.isFile()) {
                try {
                    root = new JSONObject(readFileText(mcpFile));
                } catch (Exception ignored) {}
            }
            JSONObject servers = root.optJSONObject("mcpServers");
            if (servers == null) {
                servers = new JSONObject();
            }
            JSONObject entry = new JSONObject();
            entry.put("command", command);
            entry.put("args", args != null ? args : new JSONArray());
            entry.put("disabled", disabled);
            servers.put(name, entry);
            root.put("mcpServers", servers);

            try (FileOutputStream fos = new FileOutputStream(mcpFile, false)) {
                fos.write(root.toString(2).getBytes(StandardCharsets.UTF_8));
            }
            resp.put("ok", true);
            resp.put("mcpServers", servers);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleInstallArchive(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String id = payload.optString("id", "").trim();
            String name = payload.optString("name", "").trim().replaceAll("[^a-zA-Z0-9._-]+", "-");
            String displayName = payload.optString("displayName", name);
            String marketplace = payload.optString("marketplace", "antigravity-plugins-official");
            String description = payload.optString("description", "");
            String urlStr = payload.optString("url", "").trim();
            if (name.isEmpty() || urlStr.isEmpty()) {
                putError(resp, "missing name or url");
                return resp;
            }
            File filesDir = context.getFilesDir();
            File cfgPluginDir = new File(filesDir, ".gemini/config/plugins/" + name);
            File agPluginDir = new File(filesDir, ".gemini/antigravity/plugins/" + name);
            File tmpZip = new File(context.getCacheDir(), "plugin_" + name + ".zip");

            downloadFile(urlStr, tmpZip);
            unzipToDir(tmpZip, cfgPluginDir);
            unzipToDir(tmpZip, agPluginDir);
            if (tmpZip.isFile()) tmpZip.delete();

            // Copy any bundled skills into global skill roots so the agent discovers them immediately
            copyBundledSkills(cfgPluginDir, new File(filesDir, ".gemini/antigravity/skills"));
            copyBundledSkills(cfgPluginDir, new File(filesDir, ".agents/skills"));

            // Merge any bundled mcp_config.json or .mcp.json servers into ~/.gemini/config/mcp_config.json
            mergeBundledMcp(cfgPluginDir, new File(filesDir, ".gemini/config/mcp_config.json"));

            // Record in .agy_installed.json
            JSONObject rec = new JSONObject();
            rec.put("id", id);
            rec.put("name", name);
            rec.put("displayName", displayName);
            rec.put("marketplace", marketplace);
            rec.put("description", description);
            rec.put("installDir", cfgPluginDir.getAbsolutePath());
            rec.put("installedAt", System.currentTimeMillis());
            saveInstalledRecord(rec);

            resp.put("ok", true);
            resp.put("installDir", cfgPluginDir.getAbsolutePath());
            resp.put("record", rec);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleUninstall(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String id = payload.optString("id", "").trim();
            String name = payload.optString("name", "").trim().replaceAll("[^a-zA-Z0-9._-]+", "-");
            File filesDir = context.getFilesDir();
            if (!name.isEmpty()) {
                deleteRecursive(new File(filesDir, ".gemini/config/plugins/" + name));
                deleteRecursive(new File(filesDir, ".gemini/antigravity/plugins/" + name));
            }
            removeInstalledRecord(id, name);
            resp.put("ok", true);
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    private static void downloadFile(String urlStr, File dest) throws Exception {
        String current = urlStr;
        for (int hops = 0; hops < 5; hops++) {
            HttpURLConnection conn = (HttpURLConnection) new URL(current).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "Antigravity-Android/2.4.2");
            int code = conn.getResponseCode();
            if (code == 301 || code == 302 || code == 307 || code == 308) {
                String loc = conn.getHeaderField("Location");
                conn.disconnect();
                if (loc == null || loc.isEmpty()) throw new Exception("Empty redirect");
                current = loc;
                continue;
            }
            if (code < 200 || code >= 300) {
                conn.disconnect();
                throw new Exception("HTTP " + code + " downloading plugin");
            }
            try (InputStream in = conn.getInputStream(); FileOutputStream out = new FileOutputStream(dest, false)) {
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                }
            } finally {
                conn.disconnect();
            }
            return;
        }
        throw new Exception("Too many redirects");
    }

    private static void unzipToDir(File zipFile, File targetDir) throws Exception {
        if (!targetDir.exists()) targetDir.mkdirs();
        String canonRoot = targetDir.getCanonicalPath();
        byte[] buf = new byte[8192];
        try (ZipInputStream zis = new ZipInputStream(new FileInputStream(zipFile))) {
            ZipEntry entry;
            while ((entry = zis.getNextEntry()) != null) {
                File outFile = new File(targetDir, entry.getName());
                String canonOut = outFile.getCanonicalPath();
                if (!canonOut.equals(canonRoot) && !canonOut.startsWith(canonRoot + File.separator)) {
                    throw new SecurityException("Blocked zip-slip entry: " + entry.getName());
                }
                if (entry.isDirectory()) {
                    if (!outFile.exists()) outFile.mkdirs();
                } else {
                    File parent = outFile.getParentFile();
                    if (parent != null && !parent.exists()) parent.mkdirs();
                    try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
                        int n;
                        while ((n = zis.read(buf)) > 0) {
                            fos.write(buf, 0, n);
                        }
                    }
                }
                zis.closeEntry();
            }
        }
    }

    private static void copyBundledSkills(File pluginDir, File destSkillsRoot) {
        File skillsSub = new File(pluginDir, "skills");
        if (!skillsSub.isDirectory()) return;
        File[] items = skillsSub.listFiles();
        if (items == null) return;
        for (File s : items) {
            if (s.isDirectory() && new File(s, "SKILL.md").isFile()) {
                copyRecursive(s, new File(destSkillsRoot, s.getName()));
            }
        }
    }

    private static void copyRecursive(File src, File dst) {
        try {
            if (src.isDirectory()) {
                if (!dst.exists()) dst.mkdirs();
                File[] children = src.listFiles();
                if (children != null) {
                    for (File c : children) copyRecursive(c, new File(dst, c.getName()));
                }
            } else if (src.isFile()) {
                File p = dst.getParentFile();
                if (p != null && !p.exists()) p.mkdirs();
                byte[] buf = new byte[8192];
                try (FileInputStream in = new FileInputStream(src); FileOutputStream out = new FileOutputStream(dst, false)) {
                    int n;
                    while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                }
            }
        } catch (Exception ignored) {}
    }

    private static void mergeBundledMcp(File pluginDir, File globalMcpFile) {
        try {
            File cand = new File(pluginDir, "mcp_config.json");
            if (!cand.isFile()) cand = new File(pluginDir, ".mcp.json");
            if (!cand.isFile()) return;
            JSONObject srcRoot = new JSONObject(readFileText(cand));
            JSONObject srcServers = srcRoot.optJSONObject("mcpServers");
            if (srcServers == null || srcServers.length() == 0) return;

            if (globalMcpFile.getParentFile() != null && !globalMcpFile.getParentFile().exists()) {
                globalMcpFile.getParentFile().mkdirs();
            }
            JSONObject dstRoot = globalMcpFile.isFile() ? new JSONObject(readFileText(globalMcpFile)) : new JSONObject();
            JSONObject dstServers = dstRoot.optJSONObject("mcpServers");
            if (dstServers == null) dstServers = new JSONObject();
            Iterator<String> keys = srcServers.keys();
            while (keys.hasNext()) {
                String k = keys.next();
                dstServers.put(k, srcServers.get(k));
            }
            dstRoot.put("mcpServers", dstServers);
            try (FileOutputStream fos = new FileOutputStream(globalMcpFile, false)) {
                fos.write(dstRoot.toString(2).getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private JSONArray readInstalledManifest() {
        try {
            File f = new File(context.getFilesDir(), ".gemini/config/plugins/.agy_installed.json");
            if (f.isFile()) {
                return new JSONArray(readFileText(f));
            }
        } catch (Exception ignored) {}
        return new JSONArray();
    }

    private void saveInstalledRecord(JSONObject rec) {
        try {
            File f = new File(context.getFilesDir(), ".gemini/config/plugins/.agy_installed.json");
            if (f.getParentFile() != null && !f.getParentFile().exists()) f.getParentFile().mkdirs();
            JSONArray arr = readInstalledManifest();
            JSONArray next = new JSONArray();
            String id = rec.optString("id", "");
            String name = rec.optString("name", "");
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if (id.equals(o.optString("id")) || name.equals(o.optString("name"))) continue;
                next.put(o);
            }
            next.put(rec);
            try (FileOutputStream fos = new FileOutputStream(f, false)) {
                fos.write(next.toString(2).getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private void removeInstalledRecord(String id, String name) {
        try {
            File f = new File(context.getFilesDir(), ".gemini/config/plugins/.agy_installed.json");
            if (!f.isFile()) return;
            JSONArray arr = readInstalledManifest();
            JSONArray next = new JSONArray();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject o = arr.optJSONObject(i);
                if (o == null) continue;
                if ((!id.isEmpty() && id.equals(o.optString("id"))) || (!name.isEmpty() && name.equals(o.optString("name")))) {
                    continue;
                }
                next.put(o);
            }
            try (FileOutputStream fos = new FileOutputStream(f, false)) {
                fos.write(next.toString(2).getBytes(StandardCharsets.UTF_8));
            }
        } catch (Exception ignored) {}
    }

    private static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] c = f.listFiles();
            if (c != null) for (File x : c) deleteRecursive(x);
        }
        f.delete();
    }

    private void collectSkills(File dir, String scope, JSONArray out) {
        if (!dir.isDirectory()) return;
        File[] children = dir.listFiles();
        if (children == null) return;
        for (File child : children) {
            if (!child.isDirectory()) continue;
            File skillMd = new File(child, "SKILL.md");
            if (!skillMd.isFile()) continue;
            try {
                JSONObject item = new JSONObject();
                item.put("id", child.getName());
                item.put("name", child.getName());
                item.put("scope", scope);
                item.put("path", skillMd.getAbsolutePath());
                item.put("description", extractDescription(readFileText(skillMd)));
                out.put(item);
            } catch (Exception ignored) {}
        }
    }

    private static String extractDescription(String md) {
        if (md == null) return "";
        String[] lines = md.split("\\r?\\n");
        StringBuilder descBuf = new StringBuilder();
        boolean inDescBlock = false;
        for (String line : lines) {
            String trimmed = line.trim();
            if (inDescBlock) {
                if (trimmed.isEmpty() || trimmed.equals("---") || (!line.startsWith(" ") && !line.startsWith("\t") && trimmed.contains(":"))) {
                    break;
                }
                if (descBuf.length() > 0) descBuf.append(' ');
                descBuf.append(trimmed);
                continue;
            }
            if (trimmed.startsWith("description:")) {
                String rest = trimmed.substring("description:".length()).trim();
                if (rest.equals(">") || rest.equals("|") || rest.equals(">-") || rest.equals("|-") || rest.isEmpty()) {
                    inDescBlock = true;
                } else {
                    return rest;
                }
            }
        }
        if (descBuf.length() > 0) {
            String out = descBuf.toString().trim();
            return out.length() > 160 ? out.substring(0, 157) + "..." : out;
        }
        for (String line : lines) {
            String t = line.trim();
            if (!t.isEmpty() && !t.equals("---") && !t.startsWith("name:") && !t.startsWith("license:") && !t.startsWith("#")) {
                return t.length() > 140 ? t.substring(0, 140) + "..." : t;
            }
        }
        return "";
    }

    private static JSONObject readMcpServers(File mcpFile) {
        try {
            if (!mcpFile.isFile()) return new JSONObject();
            JSONObject root = new JSONObject(readFileText(mcpFile));
            JSONObject servers = root.optJSONObject("mcpServers");
            return servers != null ? servers : new JSONObject();
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    private static String readFileText(File f) throws Exception {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        try (FileInputStream fis = new FileInputStream(f)) {
            int r;
            while ((r = fis.read(buf)) != -1) {
                baos.write(buf, 0, r);
            }
        }
        return new String(baos.toByteArray(), StandardCharsets.UTF_8);
    }

    private static void putError(JSONObject resp, String msg) {
        try {
            resp.put("ok", false);
            resp.put("error", msg == null ? "unknown error" : msg);
        } catch (Exception ignored) {}
    }
}
