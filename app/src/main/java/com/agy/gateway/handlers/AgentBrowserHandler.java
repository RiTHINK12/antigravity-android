package com.agy.gateway.handlers;

import android.content.Context;

import com.agy.browser.InAppBrowserManager;

import org.json.JSONObject;

/**
 * Gateway handler routing `agent_browser` commands to the InAppBrowserManager.
 */
public final class AgentBrowserHandler {

    private final Context context;

    public AgentBrowserHandler(Context context) {
        this.context = context.getApplicationContext();
    }

    public JSONObject handle(JSONObject payload) {
        return InAppBrowserManager.getInstance(context).execute(payload);
    }
}
