package com.agy.util;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.util.Log;

import java.io.File;

/**
 * Resolves Storage Access Framework (SAF) tree URIs to real filesystem paths.
 */
public final class DocumentsContractHelper {

    private static final String TAG = "DocumentsContractHelper";

    private DocumentsContractHelper() {
    }

    public static String resolveTreeUriToPath(Context context, Uri treeUri) {
        if (treeUri == null) {
            return null;
        }
        try {
            String documentId = DocumentsContract.getTreeDocumentId(treeUri);
            if (documentId == null) {
                return null;
            }
            String baseStorage = Environment.getExternalStorageDirectory().getAbsolutePath();
            String authority = treeUri.getAuthority();

            // Raw path URIs from external storage / Downloads provider
            if (documentId.startsWith("raw:")) {
                String rawPath = documentId.substring("raw:".length());
                if (!rawPath.isEmpty()) {
                    return rawPath;
                }
            }

            // Downloads provider URIs ("downloads", "msd:...", or authority com.android.providers.downloads.documents)
            if ("downloads".equalsIgnoreCase(documentId)
                    || "com.android.providers.downloads.documents".equalsIgnoreCase(authority)) {
                File downloadsDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                if ("downloads".equalsIgnoreCase(documentId)) {
                    return downloadsDir != null ? downloadsDir.getAbsolutePath() : new File(baseStorage, "Download").getAbsolutePath();
                }
                if (documentId.startsWith("msd:") || documentId.startsWith("msf:")) {
                    return downloadsDir != null ? downloadsDir.getAbsolutePath() : new File(baseStorage, "Download").getAbsolutePath();
                }
            }

            // Format is often "primary:Documents/my-project" or "home:my-project" or "<volume-uuid>:folder"
            if (documentId.startsWith("home:")) {
                String subPath = documentId.substring("home:".length());
                if (subPath.startsWith("/")) {
                    subPath = subPath.substring(1);
                }
                File docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
                String docsRoot = docs != null ? docs.getAbsolutePath() : new File(baseStorage, "Documents").getAbsolutePath();
                return subPath.isEmpty() ? docsRoot : new File(docsRoot, subPath).getAbsolutePath();
            }
            if (documentId.startsWith("primary:")) {
                String subPath = documentId.substring("primary:".length());
                if (subPath.startsWith("/")) {
                    subPath = subPath.substring(1);
                }
                return subPath.isEmpty() ? baseStorage : new File(baseStorage, subPath).getAbsolutePath();
            }

            String[] parts = documentId.split(":");
            if (parts.length > 1) {
                String volume = parts[0];
                String subPath = parts[1];
                if (subPath.startsWith("/")) {
                    subPath = subPath.substring(1);
                }
                if ("primary".equalsIgnoreCase(volume)) {
                    return subPath.isEmpty() ? baseStorage : new File(baseStorage, subPath).getAbsolutePath();
                }
                File external = new File("/storage/" + volume + "/" + subPath);
                if (external.exists()) {
                    return external.getAbsolutePath();
                }
                return subPath.isEmpty() ? baseStorage : new File(baseStorage, subPath).getAbsolutePath();
            }

            String cleanDocId = documentId.startsWith("/") ? documentId.substring(1) : documentId;
            return cleanDocId.isEmpty() ? baseStorage : new File(baseStorage, cleanDocId).getAbsolutePath();
        } catch (Throwable t) {
            Log.w(TAG, "Error resolving tree uri to path: " + treeUri, t);
            return null;
        }
    }
}
