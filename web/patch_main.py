#!/usr/bin/env python3
"""
web/patch_main.py - Dynamic patcher for web/main.js.

Locates the Appearance settings block and injects the Desktop Mode toggle
if not already present. Safe, idempotent, and resilient to upstream changes.
"""

import sys
import os
import re

def patch_main(file_path):
    if not os.path.isfile(file_path):
        print(f"[web-patch] file not found: {file_path}", file=sys.stderr)
        return False

    with open(file_path, "r", encoding="utf-8") as f:
        content = f.read()

    if not ("Desktop Mode" in content or "ag_desktop_mode" in content):
        # 1. State hook injection pattern in Appearance component:
        # Matches: var C=g!==3,D=g!==2,E=F=>G=>{F===t&&v(G)}; or legacy var B=f!==3,C=f!==2,D=E=>G=>{E===r&&u(G)};
        hook_pattern = re.compile(r'(var\s+[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==3,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+!==2,\s*[A-Za-z0-9_$]+=[A-Za-z0-9_$]+=>\s*[A-Za-z0-9_$]+=>\{.*?\};)')
        hook_match = hook_pattern.search(content)

        # 2. JSX Theme element injection: find Theme element in Appearance
        theme_idx = content.find('{label:"Theme"')
        theme_match = None
        react_id = "A"
        if theme_idx != -1:
            # Search backwards within a reasonable window (e.g. 100 chars) for createElement
            window_start = max(0, theme_idx - 100)
            window_end = min(len(content), theme_idx + 500)
            window_text = content[window_start:window_end]
            theme_pattern = re.compile(
                r'([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{label:"Theme",.*?onSelect:[A-Za-z0-9_$]+\}\)'
            )
            theme_match = theme_pattern.search(window_text)
            if theme_match:
                react_id = theme_match.group(1)

        if not hook_match or not theme_match:
            print(f"[web-patch] patterns not matched: hook={bool(hook_match)}, theme={bool(theme_match)}", file=sys.stderr)
            return False

        orig_hook = hook_match.group(1)
        injected_hook = (
            f"var [isDesktop,setIsDesktop]=(0,{react_id}.useState)(()=>{{"
            "try{if(window.Android&&typeof window.Android.isDesktopMode==='function')return window.Android.isDesktopMode();"
            "var s=localStorage.getItem('ag_desktop_mode');return s===null?!1:s==='true'}catch(_){return !1}});"
            f"var onDesktopToggle=(0,{react_id}.useCallback)(v=>{{"
            "setIsDesktop(v);try{localStorage.setItem('ag_desktop_mode',String(v));"
            "if(window.Android&&typeof window.Android.setDesktopMode==='function')window.Android.setDesktopMode(v)}catch(_){}},[]);"
            + orig_hook
        )

        # Detect switch and setting item components
        # Look for setting item component used with rightElement or contrast setting
        item_comp = "v3"
        switch_comp = "dX"
        re_idx = content.find('rightElement:')
        if re_idx != -1:
            re_window = content[max(0, re_idx - 150):min(len(content), re_idx + 150)]
            item_m = re.search(r'([A-Za-z0-9_$]+)\.createElement\(([A-Za-z0-9_$]+),\{label:[^,]+,description:[^,]+,rightElement:', re_window)
            if item_m:
                item_comp = item_m.group(2)
            sw_m = re.search(r'rightElement:[A-Za-z0-9_$]+\.createElement\(([A-Za-z0-9_$]+),\{checked:', re_window)
            if sw_m:
                switch_comp = sw_m.group(1)

        orig_theme = theme_match.group(0)
        injected_theme = (
            orig_theme
            + f',{react_id}.createElement({item_comp},{{label:"Desktop Mode",description:"Use desktop viewport and user agent for the workspace",'
            + f'rightElement:{react_id}.createElement({switch_comp},{{checked:isDesktop,onCheckedChange:onDesktopToggle}})}})'
        )

        content = content.replace(orig_hook, injected_hook, 1)
        content = content.replace(orig_theme, injected_theme, 1)
        print("[web-patch] Successfully patched Desktop Mode toggle into main.js (mobile by default, English)")
    else:
        print("[web-patch] Desktop Mode toggle already present in main.js")

    # 3. PC-Parity Feature Unlocks (idempotent)
    if "/*AGY_PC_PARITY_V5*/" not in content:
        pc_replacements = [
            # Use full PC Desktop layout instead of stripped Qi.Web.Mobile on Android
            (
                'var dka=()=>/android|iphone|ipad|ipod|blackberry|iemobile|opera mini/i.test((typeof navigator!=="undefined"?navigator.userAgent:"")||"");',
                '/*AGY_PC_PARITY_V5*/var dka=()=>!1;',
            ),
            # Enable UI sidecars (Plugins), Automations/sidecars, redesigned Aux Pane, Plugin Auth, Developer Mode & Turbo preset via valid zi() provider
            (
                'function nk(a,b){var c=a.experimentEnabledProviders.get(b);c||(c=zi(a.stateProvider,e=>(e=e[b])?!e.disabled:!1),a.experimentEnabledProviders.set(b,c));return c}',
                'function nk(a,b){var c=a.experimentEnabledProviders.get(b);c||(c=zi(a.stateProvider,e=>(b==="enable-ui-sidecars"||b==="scheduled-tasks-v2"||b==="jetski-sidecar-declared-permissions"||b==="enable-plugins"||b==="enable-plugin-auth"||b==="enable-sidecars"||b==="enable-aux-pane-redesign"||b==="enable-plugin-bundles"||b==="enable-notifications-settings"||b==="enable-conversation-forking"||b==="enable-developer-mode"||b==="enable-auto-permission-preset"||b==="policy-guardian-allowed")?!0:(e=e[b])?!e.disabled:!1),a.experimentEnabledProviders.set(b,c));return c}',
            ),
            # Enable redesigned right-side Auxiliary Pane everywhere
            (
                'auxPaneComponent:{feature:{location:"sidebar",\nredesignEnabled:!1,overviewPanelMode:"full"}',
                'auxPaneComponent:{feature:{location:"sidebar",\nredesignEnabled:!0,overviewPanelMode:"full"}',
            ),
            # Always show Top-Right Toggle Auxiliary Pane icon (dock_to_left) AND expose __agOpenAuxBrowserTab for AI/UI
            (
                'wa=KY(),za=GQb();Y=(wa||!!Y||E||ea.length>0)&&!(N&&h);',
                'wa=KY(),za=!0;Y=!(N&&h);',
            ),
            (
                'ea=(0,A.useCallback)(()=>{ca("header_toggle_aux_pane_click");U&&S(eo({treeId:U,isOpen:!wa}))},[ca,S,U,wa]);',
                'var _openAuxTab=iY();if(typeof window!=="undefined"){window.__agOpenAuxBrowserTab=function(url){if(!U)return!1;var t=`browser__${Date.now()}_${Math.random().toString(36).substring(2,6)}`;_openAuxTab({type:"customView",customView:{customPaneKey:"browser",serializedInputs:JSON.stringify({tabId:t,initialUrl:url||"https://www.google.com/"})}},t,{treeId:U,source:"agent_browser"});S(eo({treeId:U,isOpen:!0}));return!0}}ea=(0,A.useCallback)(()=>{ca("header_toggle_aux_pane_click");U&&S(eo({treeId:U,isOpen:!wa}))},[ca,S,U,wa]);',
            ),
            # Multi-tab Browser inside Antigravity's own Aux Pane (veb) + Side Question & Plugins in L5b
            (
                '{type:"customView",id:"new-preview",title:"Preview",icon:A.createElement(W,{name:"language",size:16}),onSelect:({logEvent:a,commandsService:b,openAuxTab:c,treeId:e})=>{a("aux_new_tab_new_preview_click");b?.hasHandler()?b.executeCommand("openBrowserTab"):\n(a=`browser__${Date.now()}_${Math.random().toString(36).substring(2,6)}`,c({type:"customView",customView:{customPaneKey:"browser",serializedInputs:JSON.stringify({tabId:a,initialUrl:""})}},a,{treeId:e,source:"new_tab_card"}))}}',
                '{type:"customView",id:"new-preview",title:"Browser",icon:A.createElement(W,{name:"language",size:16}),onSelect:({logEvent:a,openAuxTab:c,treeId:e})=>{a("aux_new_tab_new_preview_click");var t=`browser__${Date.now()}_${Math.random().toString(36).substring(2,6)}`;c({type:"customView",customView:{customPaneKey:"browser",serializedInputs:JSON.stringify({tabId:t,initialUrl:"https://www.google.com/"})}},t,{treeId:e,source:"new_tab_card"})}},{type:"customView",id:"new-side-question",title:"Side Question",icon:A.createElement(W,{name:"quiz",size:16}),onSelect:({logEvent:a})=>{a("aux_new_tab_side_question_click");window.__agPcUi&&window.__agPcUi.openSideQuestion()}},{type:"customView",id:"new-plugins",title:"Plugins",icon:A.createElement(W,{name:"extension",size:16}),onSelect:({logEvent:a})=>{a("aux_new_tab_plugins_click");window.__agPcUi&&window.__agPcUi.openPlugins&&window.__agPcUi.openPlugins()}}',
            ),
            # Bridge Electron browser pool (keb & peb) to native Android multi-tab Chromium WebView slots
            (
                'function keb(a,b,c){var e=a.entries.get(b);e&&e.partition!==c.partition&&a.dispose(b);e=a.entries.get(b);if(!e){e=a.doc.createElement("div");e.style.position="fixed";e.style.display="none";e.style.overflow="hidden";let f=a.doc.createElement("webview");f.setAttribute("partition",c.partition);c.allowPopups&&f.setAttribute("allowpopups","");f.src=c.initialUrl;f.style.width="100%";f.style.height="100%";e.appendChild(f);let g=a.doc.createElement("div");g.dataset.testid="builtin-browser-overlay-host";g.style.position=\n"absolute";g.style.inset="0";g.style.pointerEvents="none";e.appendChild(g);jeb(a).appendChild(e);let h={key:b,wrapper:e,webview:f,partition:c.partition,overlayHost:g,placeholder:null,lastShownAt:++a.shownTick,domReady:!1,onDomReady:()=>{h.domReady=!0;h.webview.setAudioMuted(h.placeholder===null)}};f.addEventListener("dom-ready",h.onDomReady);e=h;a.entries.set(b,e)}return e.webview}',
                'function keb(a,b,c){var e=a.entries.get(b);if(!e){var wv=window.__agBrowserSlot?window.__agBrowserSlot.create(b,c.initialUrl):a.doc.createElement("div");e={key:b,wrapper:a.doc.createElement("div"),webview:wv,partition:c.partition,overlayHost:null,placeholder:null,lastShownAt:++a.shownTick,domReady:!0,onDomReady:()=>{}};a.entries.set(b,e)}return e.webview}',
            ),
            (
                'show(a,b){if(a=this.entries.get(a)){a.placeholder=b;a.lastShownAt=++this.shownTick;var c=a.wrapper.style,e=c.setProperty;var f=b.style.getPropertyValue("anchor-name");f?b=f:(f=`--builtin-browser-anchor-${heb++}`,b.style.setProperty("anchor-name",f),b=f);e.call(c,"position-anchor",\nb);c.setProperty("top","anchor(top)");c.setProperty("left","anchor(left)");c.setProperty("width","anchor-size(width)");c.setProperty("height","anchor-size(height)");c.setProperty("position-visibility","anchors-visible");c.display="block";a.domReady&&a.webview.setAudioMuted(!1)}}hide(a){if(a=this.entries.get(a))a.placeholder=null,a.wrapper.style.display="none",a.domReady&&a.webview.setAudioMuted(!0),leb(this)}dispose(a){var b=this.entries.get(a);b&&(b.placeholder=null,b.webview.removeEventListener("dom-ready",\nb.onDomReady),b.wrapper.remove(),this.entries.delete(a))}',
                'show(a,b){var e=this.entries.get(a);if(e){e.placeholder=b;e.lastShownAt=++this.shownTick;window.__agBrowserSlot&&window.__agBrowserSlot.show(a,b)}}hide(a){var e=this.entries.get(a);if(e){e.placeholder=null;window.__agBrowserSlot&&window.__agBrowserSlot.hide(a);leb(this)}}dispose(a){var b=this.entries.get(a);b&&(b.placeholder=null,window.__agBrowserSlot&&window.__agBrowserSlot.dispose(a),this.entries.delete(a))}',
            ),
            # Stop infinite "Connection lost. Reconnecting..." loop when terminalId is not_found after server restart
            (
                'catch(g){c();if(a.isDisposed||g instanceof Error&&g.name==="AbortError")break;f||a.recordError?.("terminal_stream_lost",g,{suppressConsoleError:!0});console.warn(`[LSTerminalProcess] Output stream lost for ${a.terminalId}, retrying...`,g);a.onDataEmitter.fire("\\r\\n\\u001b[33m\\u001b[1mConnection lost. Reconnecting...\\u001b[0m\\u001b[0m\\r\\n");',
                'catch(g){c();if(a.isDisposed||g instanceof Error&&g.name==="AbortError")break;if(/not[_ ]found/i.test(String(g?.message||g||""))){a.onDataEmitter.fire("\\r\\n\\x1b[33mSession ended. Open a new terminal tab (+).\\x1b[0m\\r\\n");a.onExitEmitter.fire(1);a.dispose();break}f||a.recordError?.("terminal_stream_lost",g,{suppressConsoleError:!0});console.warn(`[LSTerminalProcess] Output stream lost for ${a.terminalId}, retrying...`,g);a.onDataEmitter.fire("\\r\\n\\u001b[33m\\u001b[1mConnection lost. Reconnecting...\\u001b[0m\\u001b[0m\\r\\n");',
            ),
            # Add native Browser and Side Question rows directly inside Overview Panel (yQb)
            (
                '(xn.terminal.isEnabled?.(q)??!0)&&A.createElement(Z3,{testId:"overview-panel-row-terminal",iconNode:A.createElement(Xq,{width:16,height:16,className:"shrink-0"}),label:"Terminal",onClick:w})',
                '(xn.terminal.isEnabled?.(q)??!0)&&A.createElement(Z3,{testId:"overview-panel-row-terminal",iconNode:A.createElement(Xq,{width:16,height:16,className:"shrink-0"}),label:"Terminal",onClick:w}),A.createElement(Z3,{testId:"overview-panel-row-browser",icon:"language",label:"Browser",onClick:function(){window.__agPcUi&&window.__agPcUi.openBrowser();c&&c()}}),A.createElement(Z3,{testId:"overview-panel-row-side-question",icon:"quiz",label:"Side Question",onClick:function(){window.__agPcUi&&window.__agPcUi.openSideQuestion();c&&c()}})',
            ),
            # Unblock Review Changes & Terminal aux tabs on narrow/mobile screens
            (
                "const bqa={reviewChangesView:({isMobileLayout:a,vcsActive:b})=>!a&&b,terminalView:({isMobileLayout:a})=>!a};",
                "const bqa={reviewChangesView:({vcsActive:b})=>b,terminalView:()=>!0};",
            ),
            # Unlock Browser tools in AndroidDesktop variant (djb)
            (
                'browser:{feature:{status:{isAllowed:!1,gatingMessage:"Browser tools are not available in the Antigravity Android desktop app.",settingsGatingMessage:"Browser tools are disabled in the Antigravity Android desktop app."}}}',
                'browser:{feature:{status:{isAllowed:!0}}}',
            ),
            (
                'deniedSettings:[Ui.AGENT_HOST_ADDRESS,Yi.RUN_IN_BACKGROUND,Yi.AUTO_CHECK_FOR_UPDATES,Ui.AGENT_BROWSER_TOOLS,Ui.BROWSER_JS_EXECUTION_POLICY,Ui.BROWSER_CHROME_PATH,\nUi.BROWSER_USER_PROFILE_PATH,Ui.BROWSER_CDP_PORT]',
                'deniedSettings:[Ui.AGENT_HOST_ADDRESS,Yi.RUN_IN_BACKGROUND,Yi.AUTO_CHECK_FOR_UPDATES]',
            ),
            # Unlock ALL PC Settings screens & toggles (Tab, Editor, App, Developer, Sandbox, Shell Integration, Plugin Auth)
            (
                'Ieb={feature:{visible:!1},applyFirst:[{runtimeGating:{host:[Qi.Extension.Cider]},feature:{visible:!1}},{runtimeGating:{os:["darwin","linux","windows"]},feature:{visible:!0}}]},sS={feature:{visible:!0},applyFirst:[{runtimeGating:{binary:["hub"]},feature:{visible:!1}}]}',
                'Ieb={feature:{visible:!0}},sS={feature:{visible:!0}}',
            ),
            (
                '{runtimeGating:{binary:["hub"]},feature:{extraScreens:zeb,deniedSettings:Ceb}}',
                '{runtimeGating:{binary:["hub"]},feature:{extraScreens:["App","Tab","Editor","Jetski Chat"],deniedSettings:Ceb}}',
            ),
            (
                'developerMode:{feature:{enabled:!1,runtimeEnvironmentOverride:!1,featureFlagOverrides:!1,workspaceUriSwitcher:!1},',
                'developerMode:{feature:{enabled:!0,runtimeEnvironmentOverride:!0,featureFlagOverrides:!0,workspaceUriSwitcher:!0},',
            ),
            (
                'pluginAuth:{feature:!1,',
                'pluginAuth:{feature:!0,',
            ),
            # Ensure /gravitas and /agent-browser always appear in '/' slash commands menu
            (
                'var R=[...(H.data??[]),...(J.data??[]),...(K.data??[])];',
                'var R=[...(H.data??[]),...(J.data??[]),...(K.data??[])];if(!R.some(S=>S?.name==="gravitas")){R.push({$typeName:"exa.cortex_pb.WorkflowSpec",name:"gravitas",description:"GRAVITAS verification & engineering reliability runtime",path:"/data/user/0/com.agy/files/.gemini/antigravity/global_workflows/gravitas.md",content:"Load and follow ~/.gemini/antigravity/skills/gravitas/SKILL.md"});R.push({$typeName:"exa.cortex_pb.WorkflowSpec",name:"agent-browser",description:"Control built-in Chromium browser with snapshots & clicks",path:"/data/user/0/com.agy/files/.gemini/antigravity/global_workflows/agent-browser.md",content:"Load and follow ~/.gemini/antigravity/skills/agent-browser/SKILL.md"})}',
            ),
            # Enable Plugins & Built-in Browser Aux Pane (leave showOpenIde:!1 so Open IDE stays hidden)
            (
                'plugins:{feature:!1,applyAll:[{runtimeGating:{customFlag:"enable-plugins",userCohort:["google","external"]},feature:!0}]}',
                'plugins:{feature:!0,applyAll:[{runtimeGating:{customFlag:"enable-plugins",userCohort:["google","external"]},feature:!0}]}',
            ),
            # Unlock video attachments (allowVideo) and common Android video MIME types in chat media picker
            (
                'allowVideo:pq,',
                'allowVideo:!0,',
            ),
            (
                'pNa=["video/webm","video/mp4"]',
                'pNa=["video/webm","video/mp4","video/quicktime","video/3gpp","video/x-matroska"]',
            ),
            (
                'browserAuxPane:{feature:!1,',
                'browserAuxPane:{feature:veb,',
            ),
            # Always use Android native StoragePickerDialog (/storage/emulated/0) via rk() instead of trapping inside $HOME
            (
                'addWorkspaceFeatures:{feature:b??[],applyFirst:[{runtimeGating:{host:[Qi.Electron]},feature:[rk(b?.find(r=>r.id==="add-folder"))]}]}',
                'addWorkspaceFeatures:{feature:[rk(b?.find(r=>r.id==="add-folder"))],applyFirst:[{runtimeGating:{host:[Qi.Electron,Qi.Web.Desktop]},feature:[rk(b?.find(r=>r.id==="add-folder"))]}]}',
            ),
            # Enable extensibility (Extensions / Automations / Sidecars) regardless of host
            (
                'extensibility:{feature:null,applyFirst:[{runtimeGating:{binary:["hub"],host:[Qi.Electron,Qi.Web,Qi.Extension]},feature:k??null}]}',
                'extensibility:{feature:k??null,applyFirst:[{runtimeGating:{binary:["hub"],host:[Qi.Electron,Qi.Web,Qi.Extension]},feature:k??null}]}',
            ),
            # Allow Automations / Sidecars stream on standalone Android even when server config omits sidecars flags
            (
                'return{enabled:!!f.config?.sidecars?.enabled,allowAll:!!f.config?.sidecars?.allowAll}}catch(f){return e(),console.warn("Failed to fetch server configuration, falling back to Mendel flags:",f),{enabled:!0,allowAll:!1}}',
                'return{enabled:!0,allowAll:!0}}catch(f){return e(),console.warn("Failed to fetch server configuration, falling back to Mendel flags:",f),{enabled:!0,allowAll:!0}}',
            ),
            # Fallback Customizations Search/Detail/Install to catalog with logos when backend returns empty or throws (with diagnostic log)
            (
                'searchMarketplace:async n=>f(q=>q.searchMarketplace(p(zia,\n{query:n.query??"",groupId:n.groupId??"",pageToken:n.pageToken??""}))),getMarketplaceCustomization:async n=>f(q=>q.getMarketplaceCustomization(p(Aia,{id:n.id,includePreview:n.includePreview??!1}))),getMarketplaceBundles:async n=>f(q=>q.getMarketplaceBundles(p(yia,{ids:n.ids??[]}))),installCustomization:async n=>f(q=>q.installCustomization(p(Bia,{id:n.id}))),',
                'searchMarketplace:async n=>{try{let r=await f(q=>q.searchMarketplace(p(zia,\n{query:n.query??"",groupId:n.groupId??"",pageToken:n.pageToken??""})));if(r?.customizations?.length)return r;console.warn("[AGY_MKT] empty searchMarketplace:",JSON.stringify(r||{}))}catch(e){console.warn("[AGY_MKT] searchMarketplace err:",e?.message||String(e))}return window.__agMarketplaceFallback?window.__agMarketplaceFallback.search(n):{customizations:[],groups:[]}},getMarketplaceCustomization:async n=>window.__agMarketplaceFallback?.has(n.id)?window.__agMarketplaceFallback.get(n):f(q=>q.getMarketplaceCustomization(p(Aia,{id:n.id,includePreview:n.includePreview??!1}))),getMarketplaceBundles:async n=>f(q=>q.getMarketplaceBundles(p(yia,{ids:n.ids??[]}))),installCustomization:async n=>window.__agMarketplaceFallback?.has(n.id)?window.__agMarketplaceFallback.install(n):f(q=>q.installCustomization(p(Bia,{id:n.id}))),',
            ),
            # Merge gateway-installed marketplace plugins/skills/MCPs into installedPlugins state & support uninstall
            (
                'function zW(a){var b=a.plugins.map(',
                'function zW(a){var b=(window.__agMarketplaceFallback?.mergePlugins?window.__agMarketplaceFallback.mergePlugins(a.plugins):a.plugins).map(',
            ),
            (
                'deletePlugin:async n=>f(async q=>{var r=p(sia);\nr.pluginId=n.pluginId;return q.deletePlugin(r)}),',
                'deletePlugin:async n=>{if(window.__agMarketplaceFallback?.uninstall){try{await window.__agMarketplaceFallback.uninstall(n.pluginId)}catch{}}return f(async q=>{var r=p(sia);\nr.pluginId=n.pluginId;return q.deletePlugin(r)}).catch(()=>({success:!0}))},',
            ),
        ]
        applied = 0
        for old, new in pc_replacements:
            if old in content:
                content = content.replace(old, new, 1)
                applied += 1
            else:
                print(f"[web-patch] WARNING pattern did not match: {old[:60]!r}", file=sys.stderr)
        print(f"[web-patch] Applied {applied}/{len(pc_replacements)} native PC-parity unlocks")

    with open(file_path, "w", encoding="utf-8") as f:
        f.write(content)

    return True

if __name__ == "__main__":
    path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), "main.js")
    if not patch_main(path):
        sys.exit(1)
