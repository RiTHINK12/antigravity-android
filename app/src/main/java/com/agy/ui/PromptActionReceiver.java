package com.agy.ui;

import android.app.NotificationManager;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

/**
 * Handles inline replies and action button taps from approval/question notifications.
 */
public final class PromptActionReceiver extends BroadcastReceiver {

    public static final String ACTION_PROMPT_RESPONSE = "com.agy.ACTION_PROMPT_RESPONSE";
    public static final String EXTRA_PROMPT_ID = "prompt_id";
    public static final String EXTRA_ACTION_INDEX = "action_index";
    public static final String EXTRA_NOTIF_ID = "notif_id";
    public static final String EXTRA_NOTIF_TAG = "notif_tag";
    public static final String KEY_REPLY_TEXT = "ag_reply_text";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !ACTION_PROMPT_RESPONSE.equals(intent.getAction())) {
            return;
        }
        String promptId = intent.getStringExtra(EXTRA_PROMPT_ID);
        int actionIndex = intent.getIntExtra(EXTRA_ACTION_INDEX, -1);
        int notifId = intent.getIntExtra(EXTRA_NOTIF_ID, 9001);
        String notifTag = intent.getStringExtra(EXTRA_NOTIF_TAG);
        if (notifTag == null || notifTag.isEmpty()) {
            notifTag = "agy_prompt";
        }

        String replyText = "";
        Bundle results = RemoteInput.getResultsFromIntent(intent);
        if (results != null) {
            CharSequence cs = results.getCharSequence(KEY_REPLY_TEXT);
            if (cs != null) {
                replyText = cs.toString();
            }
        }

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(notifTag, notifId);
        }

        MainActivity.dispatchPromptResponse(promptId != null ? promptId : "", actionIndex, replyText);
    }
}
