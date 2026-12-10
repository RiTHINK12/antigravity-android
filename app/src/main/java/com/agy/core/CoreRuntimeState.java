package com.agy.core;

import android.content.Context;

import com.agy.gateway.GatewayDispatcher;
import com.agy.log.LogRingBuffer;
import com.agy.runtime.RuntimeConfig;

/** Cross-component state shared by the service, the bridge and the UI. */
public final class CoreRuntimeState {

    private CoreRuntimeState() {
    }

    /** Published once the core answers on its loopback port. */
    public static volatile String serverUrl = null;
    public static volatile int httpsPort = RuntimeConfig.DEFAULT_HTTPS_PORT;
    public static volatile String csrfToken = null;
    public static volatile GatewayDispatcher activeDispatcher = null;

    /** Fail-closed startup error, surfaced to the UI instead of a hung splash. */
    public static volatile String lastError = null;
    /** True while an unexpected exit is being auto-restarted (transient, not fatal). */
    public static volatile boolean restarting = false;
    /** Bumped on every successful ready; the UI reloads the app when it changes. */
    public static volatile int readyGeneration = 0;

    public static synchronized GatewayDispatcher getOrCreateDispatcher(Context context) {
        if (activeDispatcher == null && context != null) {
            activeDispatcher = new GatewayDispatcher(context.getApplicationContext(), new LogRingBuffer());
        }
        return activeDispatcher;
    }
}
