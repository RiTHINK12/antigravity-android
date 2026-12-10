package com.agy.ui.picker;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Dialog;
import android.content.DialogInterface;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Environment;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.AdapterView;
import android.widget.ArrayAdapter;
import android.widget.Button;
import android.widget.EditText;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ListView;
import android.widget.TextView;
import android.widget.Toast;

import com.agy.gateway.handlers.StorageFsHandler;
import com.agy.theme.ThemeManager;

import java.io.File;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

/**
 * In-app native directory browser and folder creator.
 * Fixes Android 11+ SAF restrictions that block selecting /storage/emulated/0/Download
 * and makes creating project folders inside Downloads/Documents effortless.
 */
public final class StoragePickerDialog {

    public interface Callback {
        void onDirectorySelected(String path);
        void onFallbackSafRequested();
        void onCancelled();
    }

    private final Activity activity;
    private final ThemeManager themeManager;
    private final Callback callback;

    private Dialog dialog;
    private File currentDir;
    private TextView pathView;
    private LinearLayout permissionBanner;
    private ListView listView;
    private final List<File> displayedDirs = new ArrayList<>();
    private final List<String> displayedLabels = new ArrayList<>();
    private ArrayAdapter<String> adapter;
    private boolean handled = false;

    public StoragePickerDialog(Activity activity, ThemeManager themeManager, Callback callback) {
        this.activity = activity;
        this.themeManager = themeManager;
        this.callback = callback;
        File ext = Environment.getExternalStorageDirectory();
        File downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        if (ext != null && ext.isDirectory()) {
            this.currentDir = ext;
        } else if (downloads != null && downloads.isDirectory()) {
            this.currentDir = downloads;
        } else {
            this.currentDir = activity.getFilesDir();
        }
    }

    public boolean isShowing() {
        return dialog != null && dialog.isShowing();
    }

    public void refreshPermissionAndListing() {
        if (dialog == null || !dialog.isShowing() || currentDir == null) return;
        navigateTo(currentDir);
    }

    public void show() {
        boolean dark = themeManager != null && themeManager.isDark();
        int bgColor = dark ? Color.parseColor("#14161D") : Color.parseColor("#FFFFFF");
        int cardColor = dark ? Color.parseColor("#1E222D") : Color.parseColor("#F3F4F6");
        int borderColor = dark ? Color.parseColor("#2D3342") : Color.parseColor("#E5E7EB");
        int fgColor = dark ? Color.parseColor("#F3F4F6") : Color.parseColor("#111827");
        int mutedColor = dark ? Color.parseColor("#9CA3AF") : Color.parseColor("#6B7280");
        int accentColor = Color.parseColor("#3B82F6");

        dialog = new Dialog(activity);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        dialog.setOnCancelListener(new DialogInterface.OnCancelListener() {
            @Override
            public void onCancel(DialogInterface d) {
                if (!handled) {
                    handled = true;
                    callback.onCancelled();
                }
            }
        });

        LinearLayout root = new LinearLayout(activity);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(bgColor);
        int pad = dp(16);
        root.setPadding(pad, pad, pad, pad);

        // Header row: Title + "+ New Folder"
        LinearLayout header = new LinearLayout(activity);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setGravity(Gravity.CENTER_VERTICAL);

        TextView title = new TextView(activity);
        title.setText("Open or Create Project Folder");
        title.setTextColor(fgColor);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        LinearLayout.LayoutParams titleLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        header.addView(title, titleLp);

        Button newFolderBtn = makeButton("+ New Folder", cardColor, fgColor, borderColor);
        newFolderBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                promptNewFolder(dark, fgColor);
            }
        });
        header.addView(newFolderBtn);
        root.addView(header);

        // Quick-jump chips (Downloads, Documents, Storage, Home, Projects)
        HorizontalScrollView chipsScroll = new HorizontalScrollView(activity);
        chipsScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout chipsRow = new LinearLayout(activity);
        chipsRow.setOrientation(LinearLayout.HORIZONTAL);
        chipsRow.setPadding(0, dp(10), 0, dp(8));

        addChip(chipsRow, "Downloads", Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), cardColor, fgColor, borderColor);
        addChip(chipsRow, "Documents", Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), cardColor, fgColor, borderColor);
        addChip(chipsRow, "Storage", Environment.getExternalStorageDirectory(), cardColor, fgColor, borderColor);
        addChip(chipsRow, "App Home", activity.getFilesDir(), cardColor, fgColor, borderColor);
        File projDir = new File(activity.getFilesDir(), "projects");
        if (!projDir.exists()) projDir.mkdirs();
        addChip(chipsRow, "Projects", projDir, cardColor, fgColor, borderColor);

        chipsScroll.addView(chipsRow);
        root.addView(chipsScroll);

        // Current path breadcrumb + Up button
        LinearLayout pathBar = new LinearLayout(activity);
        pathBar.setOrientation(LinearLayout.HORIZONTAL);
        pathBar.setGravity(Gravity.CENTER_VERTICAL);
        pathBar.setBackground(roundedBg(cardColor, borderColor, dp(8)));
        pathBar.setPadding(dp(10), dp(8), dp(10), dp(8));

        Button upBtn = makeButton("Up", bgColor, fgColor, borderColor);
        upBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (currentDir != null && currentDir.getParentFile() != null) {
                    navigateTo(currentDir.getParentFile());
                }
            }
        });
        pathBar.addView(upBtn);

        pathView = new TextView(activity);
        pathView.setTextColor(mutedColor);
        pathView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        pathView.setSingleLine(true);
        pathView.setEllipsize(TextUtils.TruncateAt.START);
        LinearLayout.LayoutParams pathLp = new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        pathLp.leftMargin = dp(8);
        pathBar.addView(pathView, pathLp);
        root.addView(pathBar);

        // All Files Access warning banner if missing
        permissionBanner = new LinearLayout(activity);
        permissionBanner.setOrientation(LinearLayout.HORIZONTAL);
        permissionBanner.setGravity(Gravity.CENTER_VERTICAL);
        permissionBanner.setBackground(roundedBg(Color.parseColor("#422006"), Color.parseColor("#CA8A04"), dp(8)));
        permissionBanner.setPadding(dp(10), dp(8), dp(10), dp(8));
        LinearLayout.LayoutParams bannerLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bannerLp.topMargin = dp(8);

        TextView warnText = new TextView(activity);
        warnText.setText("Full Storage Access needed to pick/create folders anywhere on device (e.g. Downloads)");
        warnText.setTextColor(Color.parseColor("#FEF08A"));
        warnText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        permissionBanner.addView(warnText, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button grantBtn = makeButton("Grant Access", Color.parseColor("#CA8A04"), Color.BLACK, Color.TRANSPARENT);
        grantBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                new StorageFsHandler(activity).handleOpenAllFilesPermission();
            }
        });
        permissionBanner.addView(grantBtn);
        root.addView(permissionBanner, bannerLp);

        // Directory list
        listView = new ListView(activity);
        listView.setDividerHeight(1);
        adapter = new ArrayAdapter<String>(activity, android.R.layout.simple_list_item_1, displayedLabels) {
            @Override
            public View getView(int position, View convertView, ViewGroup parent) {
                TextView tv = (TextView) super.getView(position, convertView, parent);
                tv.setTextColor(fgColor);
                tv.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
                tv.setPadding(dp(10), dp(10), dp(10), dp(10));
                return tv;
            }
        };
        listView.setAdapter(adapter);
        listView.setOnItemClickListener(new AdapterView.OnItemClickListener() {
            @Override
            public void onItemClick(AdapterView<?> parent, View view, int position, long id) {
                if (position >= 0 && position < displayedDirs.size()) {
                    navigateTo(displayedDirs.get(position));
                }
            }
        });
        LinearLayout.LayoutParams listLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(300));
        listLp.topMargin = dp(8);
        listLp.bottomMargin = dp(10);
        root.addView(listView, listLp);

        // Footer actions: System SAF | Cancel | Select This Folder
        LinearLayout footer = new LinearLayout(activity);
        footer.setOrientation(LinearLayout.HORIZONTAL);
        footer.setGravity(Gravity.CENTER_VERTICAL);

        Button safBtn = makeButton("System SAF", cardColor, mutedColor, borderColor);
        safBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                handled = true;
                dialog.dismiss();
                callback.onFallbackSafRequested();
            }
        });
        footer.addView(safBtn);

        View spacer = new View(activity);
        footer.addView(spacer, new LinearLayout.LayoutParams(0, 1, 1f));

        Button cancelBtn = makeButton("Cancel", cardColor, fgColor, borderColor);
        cancelBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                handled = true;
                dialog.dismiss();
                callback.onCancelled();
            }
        });
        LinearLayout.LayoutParams cancelLp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        cancelLp.rightMargin = dp(8);
        footer.addView(cancelBtn, cancelLp);

        Button selectBtn = makeButton("Select Folder", accentColor, Color.WHITE, accentColor);
        selectBtn.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (currentDir == null) return;
                handled = true;
                String chosen = currentDir.getAbsolutePath();
                StorageFsHandler.registerGitSafeDirectoryAsync(activity, chosen);
                dialog.dismiss();
                callback.onDirectorySelected(chosen);
            }
        });
        footer.addView(selectBtn);
        root.addView(footer);

        dialog.setContentView(root);
        Window win = dialog.getWindow();
        if (win != null) {
            int width = (int) (activity.getResources().getDisplayMetrics().widthPixels * 0.94f);
            win.setLayout(width, ViewGroup.LayoutParams.WRAP_CONTENT);
        }

        navigateTo(currentDir);
        dialog.show();
    }

    private void addChip(LinearLayout parent, String label, final File target, int bg, int fg, int border) {
        if (target == null) return;
        Button b = makeButton(label, bg, fg, border);
        b.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                if (!target.exists()) target.mkdirs();
                navigateTo(target);
            }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.rightMargin = dp(6);
        parent.addView(b, lp);
    }

    private void navigateTo(File dir) {
        if (dir == null) return;
        currentDir = dir;
        pathView.setText(dir.getAbsolutePath());
        permissionBanner.setVisibility(StorageFsHandler.hasAllFilesAccess() ? View.GONE : View.VISIBLE);

        displayedDirs.clear();
        displayedLabels.clear();

        File parent = dir.getParentFile();
        boolean canTraverseUp = parent != null && (parent.canRead() || "/storage/emulated".equals(parent.getAbsolutePath()) || "/storage".equals(parent.getAbsolutePath()));
        if (canTraverseUp) {
            displayedDirs.add(parent);
            displayedLabels.add(".. (Parent Folder)");
        }

        File[] files = dir.listFiles();
        if (files != null && files.length > 0) {
            Arrays.sort(files, new Comparator<File>() {
                @Override
                public int compare(File a, File b) {
                    return a.getName().compareToIgnoreCase(b.getName());
                }
            });
            for (File f : files) {
                if (f.isDirectory() && !f.getName().startsWith(".")) {
                    displayedDirs.add(f);
                    displayedLabels.add("[Dir] " + f.getName());
                }
            }
        }
        if (files == null) {
            displayedLabels.add("(Directory unreadable - tap Grant Access above or use System SAF)");
        } else if (displayedDirs.isEmpty() || (canTraverseUp && displayedDirs.size() == 1)) {
            displayedLabels.add("(No subfolders here - tap Select Folder or + New Folder)");
        }
        adapter.notifyDataSetChanged();
    }

    private void promptNewFolder(boolean dark, int fgColor) {
        final EditText input = new EditText(activity);
        input.setHint("e.g. my-app");
        input.setSingleLine(true);

        new AlertDialog.Builder(activity)
                .setTitle("Create Folder in " + (currentDir != null ? currentDir.getName() : ""))
                .setView(input)
                .setPositiveButton("Create", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface d, int which) {
                        String name = input.getText() != null ? input.getText().toString().trim() : "";
                        if (name.isEmpty() || name.contains("/") || name.contains("..")) {
                            Toast.makeText(activity, "Invalid folder name", Toast.LENGTH_SHORT).show();
                            return;
                        }
                        File target = new File(currentDir, name);
                        if (target.exists() || target.mkdirs()) {
                            navigateTo(target);
                        } else {
                            Toast.makeText(activity, "Cannot create folder (check All Files Access)", Toast.LENGTH_LONG).show();
                        }
                    }
                })
                .setNegativeButton("Cancel", null)
                .show();
    }

    private Button makeButton(String text, int bg, int fg, int border) {
        Button b = new Button(activity);
        b.setText(text);
        b.setAllCaps(false);
        b.setTextColor(fg);
        b.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        b.setBackground(roundedBg(bg, border, dp(8)));
        b.setPadding(dp(12), dp(6), dp(12), dp(6));
        b.setMinHeight(dp(34));
        b.setMinimumHeight(dp(34));
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        return b;
    }

    private GradientDrawable roundedBg(int fill, int stroke, int radius) {
        GradientDrawable gd = new GradientDrawable();
        gd.setColor(fill);
        gd.setCornerRadius(radius);
        if (stroke != Color.TRANSPARENT) {
            gd.setStroke(1, stroke);
        }
        return gd;
    }

    private int dp(int v) {
        return Math.round(v * activity.getResources().getDisplayMetrics().density);
    }
}
