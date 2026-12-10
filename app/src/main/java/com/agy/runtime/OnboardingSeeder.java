package com.agy.runtime;

import android.content.Context;
import android.util.Log;

import com.agy.util.AtomicFileWriter;

import java.io.File;
import java.io.InputStream;

/**
 * Materializes a fully-onboarded state before the core starts, so the Welcome
 * wizard is skipped. Idempotent and non-destructive: only writes when the
 * target is absent (or a zero-byte stub).
 */
public final class OnboardingSeeder {

    private static final String TAG = "OnboardingSeeder";

    private OnboardingSeeder() {
    }

    public static void seed(Context appContext, File appData, File projects) {
        try {
            if (!appData.exists() && !appData.mkdirs()) {
                Log.w(TAG, "cannot create " + appData);
                return;
            }
            seedStateFile(appContext, "jetski_state.pbtxt", new File(appData, "jetski_state.pbtxt"));
            seedStateFile(appContext, "antigravity_state.pbtxt",
                    new File(appData, "antigravity_state.pbtxt"));

            // Seed default agent rules (AGENTS.md) and MCP config into ~/.gemini/config/
            File configDir = projects.getParentFile();
            if (configDir != null && (configDir.isDirectory() || configDir.mkdirs())) {
                seedStateFile(appContext, "AGENTS.md", new File(configDir, "AGENTS.md"));
                seedStateFileOptional(appContext, "mcp_config.json", new File(configDir, "mcp_config.json"));
            }

            // Seed default skills (gravitas*, agent-browser) into ~/.gemini/antigravity/skills and ~/.agents/skills
            File filesDir = appContext.getFilesDir();
            seedAssetTree(appContext, RuntimePaths.SEED_ASSET + "/skills",
                    new File(filesDir, ".gemini/antigravity/skills"));
            seedAssetTree(appContext, RuntimePaths.SEED_ASSET + "/skills",
                    new File(filesDir, ".agents/skills"));
            // Seed slash workflows (/gravitas, /agent-browser, etc.) into ~/.gemini/antigravity/global_workflows
            seedAssetTree(appContext, RuntimePaths.SEED_ASSET + "/global_workflows",
                    new File(appData, "global_workflows"));

            // The project store resolves its projects here; without the
            // pseudo-project file it logs project_store_get_file_missing.
            if (!projects.exists() && !projects.mkdirs()) {
                Log.w(TAG, "cannot create " + projects);
                return;
            }
            File outside = new File(projects, "outside-of-project.json");
            if (!outside.isFile()) {
                AtomicFileWriter.writeText(outside, "{}\n");
            }
        } catch (Exception e) {
            Log.w(TAG, "onboarding seed failed (continuing): " + e.getMessage());
        }
    }

    private static void seedStateFile(Context appContext, String assetName, File target)
            throws Exception {
        if (target.isFile() && target.length() > 0) {
            Log.i(TAG, "state present; left untouched: " + target);
            return;
        }
        try (InputStream in = appContext.getAssets().open(
                RuntimePaths.SEED_ASSET + "/" + assetName)) {
            String content = com.agy.util.IoUtil.readAll(in, "UTF-8");
            AtomicFileWriter.writeText(target, content);
        }
        Log.i(TAG, "seeded onboarding state (was missing): " + target);
    }

    private static void seedStateFileOptional(Context appContext, String assetName, File target) {
        try {
            seedStateFile(appContext, assetName, target);
        } catch (Exception e) {
            Log.d(TAG, "optional seed skipped (" + assetName + "): " + e.getMessage());
        }
    }

    private static void seedAssetTree(Context appContext, String assetPath, File targetDir) {
        try {
            String[] children = appContext.getAssets().list(assetPath);
            if (children == null || children.length == 0) {
                if (targetDir.isFile() && targetDir.length() > 0) {
                    return;
                }
                File parent = targetDir.getParentFile();
                if (parent != null && !parent.isDirectory()) {
                    parent.mkdirs();
                }
                try (InputStream in = appContext.getAssets().open(assetPath)) {
                    String content = com.agy.util.IoUtil.readAll(in, "UTF-8");
                    AtomicFileWriter.writeText(targetDir, content);
                }
                return;
            }
            if (!targetDir.isDirectory()) {
                targetDir.mkdirs();
            }
            for (String child : children) {
                seedAssetTree(appContext, assetPath + "/" + child, new File(targetDir, child));
            }
        } catch (Exception e) {
            Log.d(TAG, "seedAssetTree note (" + assetPath + "): " + e.getMessage());
        }
    }
}
