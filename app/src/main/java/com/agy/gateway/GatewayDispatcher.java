package com.agy.gateway;

import android.content.Context;
import com.agy.gateway.handlers.*;
import com.agy.log.CrashRecorder;
import com.agy.log.LogRingBuffer;
import org.json.JSONObject;

/**
 * Dispatches incoming JSON commands from the environment layer to specialized handlers.
 */
public final class GatewayDispatcher {

    private final NotificationHandler notificationHandler;
    private final BrowserHandler browserHandler;
    private final PowerHandler powerHandler;
    private final ClipboardHandler clipboardHandler;
    private final DeviceHandler deviceHandler;
    private final StorageFsHandler storageFsHandler;
    private final AppInspectorHandler appInspectorHandler;
    private final AgentBrowserHandler agentBrowserHandler;
    private final PluginsHandler pluginsHandler;
    private final LogRingBuffer logBuffer;
    private final com.agy.log.CommandHistory commandHistory;
    private final ExecHandler execHandler;

    public GatewayDispatcher(Context context, LogRingBuffer logBuffer) {
        this.notificationHandler = new NotificationHandler(context);
        this.browserHandler = new BrowserHandler(context);
        this.powerHandler = new PowerHandler(context);
        this.clipboardHandler = new ClipboardHandler(context);
        this.deviceHandler = new DeviceHandler(context);
        this.storageFsHandler = new StorageFsHandler(context);
        this.logBuffer = logBuffer;
        this.commandHistory = new com.agy.log.CommandHistory();
        this.execHandler = new ExecHandler(context, this.commandHistory, logBuffer);
        this.appInspectorHandler = new AppInspectorHandler(context, this.execHandler);
        this.agentBrowserHandler = new AgentBrowserHandler(context);
        this.pluginsHandler = new PluginsHandler(context);
    }

    public JSONObject dispatch(String command, JSONObject payload) {
        if (payload == null) {
            payload = new JSONObject();
        }

        switch (command) {
            case "notify":
                return notificationHandler.handle(payload);
            case "open_url":
                return browserHandler.handle(payload);
            case "wakelock":
                return powerHandler.handle(payload);
            case "clipboard":
            case "clipboard_set":
                return clipboardHandler.handle(payload);
            case "system_info":
                return deviceHandler.handleSystemInfo();
            case "vibrate":
                return deviceHandler.handleVibrate(payload);
            case "toast":
                return deviceHandler.handleToast(payload);
            case "logs":
                JSONObject logsResp = new JSONObject();
                try {
                    int tail = payload.optInt("tail", 50);
                    logsResp.put("ok", true);
                    logsResp.put("logs", LogRingBuffer.toJsonArray(logBuffer.getRecent(tail)));
                } catch (Exception ignored) {}
                return logsResp;
            case "exec":
                return execHandler.handle(payload);
            case "commands":
                JSONObject cmdResp = new JSONObject();
                try {
                    int limit = payload.optInt("limit", 20);
                    cmdResp.put("ok", true);
                    cmdResp.put("commands", com.agy.log.CommandHistory.toJsonArray(commandHistory.getRecent(limit)));
                } catch (Exception ignored) {}
                return cmdResp;
            case "command_get":
                JSONObject singleResp = new JSONObject();
                try {
                    String id = payload.optString("id", "");
                    com.agy.log.CommandRecord rec = commandHistory.getById(id);
                    singleResp.put("ok", rec != null);
                    singleResp.put("command", rec != null ? rec.toJson() : JSONObject.NULL);
                } catch (Exception ignored) {}
                return singleResp;
            case "crash":
                JSONObject crashResp = new JSONObject();
                try {
                    JSONObject latest = CrashRecorder.getLatestCrash();
                    crashResp.put("ok", true);
                    crashResp.put("crash", latest != null ? latest : JSONObject.NULL);
                } catch (Exception ignored) {}
                return crashResp;
            case "fs_status":
                return storageFsHandler.handleStatus();
            case "fs_list":
                return storageFsHandler.handleList(payload);
            case "fs_mkdir":
                return storageFsHandler.handleMkdir(payload);
            case "fs_read":
                return storageFsHandler.handleRead(payload);
            case "fs_write":
                return storageFsHandler.handleWrite(payload);
            case "fs_open_permissions":
                return storageFsHandler.handleOpenAllFilesPermission();
            case "apps_permissions":
                return appInspectorHandler.handlePermissions();
            case "apps_open_permission":
                return appInspectorHandler.handleOpenPermission(payload);
            case "apps_packages":
                return appInspectorHandler.handlePackages(payload);
            case "apps_running":
                return appInspectorHandler.handleRunning(payload);
            case "apps_inspect":
                return appInspectorHandler.handleInspect(payload);
            case "apps_deploy":
                return appInspectorHandler.handleDeploy(payload);
            case "apps_ports":
                return appInspectorHandler.handlePorts();
            case "agent_browser":
                return agentBrowserHandler.handle(payload);
            case "plugins_list":
                return pluginsHandler.handleList(payload);
            case "plugins_save_mcp":
                return pluginsHandler.handleSaveMcp(payload);
            case "plugins_install_archive":
                return pluginsHandler.handleInstallArchive(payload);
            case "plugins_uninstall":
                return pluginsHandler.handleUninstall(payload);
            case "check_update":
                return com.agy.ui.UpdateChecker.checkNowBlocking(com.agy.ui.MainActivity.activeActivity);
            default:
                JSONObject err = new JSONObject();
                try {
                    err.put("ok", false);
                    err.put("error", "unknown command: " + command);
                } catch (Exception ignored) {}
                return err;
        }
    }

    public com.agy.log.CommandHistory getCommandHistory() {
        return commandHistory;
    }

    public void releaseResources() {
        powerHandler.releaseAll();
    }
}
