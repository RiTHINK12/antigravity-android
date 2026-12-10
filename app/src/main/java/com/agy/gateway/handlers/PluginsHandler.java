package com.agy.gateway.handlers;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;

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
        } catch (Exception e) {
            putError(resp, e.getMessage());
        }
        return resp;
    }

    public JSONObject handleSaveMcp(JSONObject payload) {
        JSONObject resp = new JSONObject();
        try {
            String name = payload.optString("name", "").trim();
            String command = payload.optString("command", "").trim();
            JSONArray args = payload.optJSONArray("args");
            boolean disabled = payload.optBoolean("disabled", false);
            if (name.isEmpty() || command.isEmpty()) {
                putError(resp, "missing name or command");
                return resp;
            }
            File mcpFile = new File(context.getFilesDir(), ".gemini/config/mcp_config.json");
            if (mcpFile.getParentFile() != null && !mcpFile.getParentFile().exists()) {
                mcpFile.getParentFile().mkdirs();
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
