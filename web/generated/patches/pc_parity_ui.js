(function(){
/* pc_parity_ui/gateway.js - Async token-gated bridge to SystemGatewayServer */
var pendingGw = {};
var gwSeq = 0;

if (!window.__agOnGatewayResponse) {
  window.__agOnGatewayResponse = function (callId, jsonStr) {
    var entry = pendingGw[callId];
    if (!entry) return;
    delete pendingGw[callId];
    clearTimeout(entry.timer);
    try {
      entry.resolve(JSON.parse(jsonStr));
    } catch (e) {
      entry.resolve({ ok: false, error: 'Invalid JSON response', raw: jsonStr });
    }
  };
}

function gwCall(command, payload) {
  return new Promise(function (resolve) {
    var token = window.__AG_NATIVE_BRIDGE_TOKEN__ || '';
    var bridge = window.Android || window.AndroidBridge;
    if (bridge && typeof bridge.gatewayCallAsync === 'function' && token) {
      var id = 'gw_' + (++gwSeq) + '_' + Date.now();
      var timer = setTimeout(function () {
        if (pendingGw[id]) {
          delete pendingGw[id];
          resolve({ ok: false, error: 'Gateway timeout: ' + command });
        }
      }, 28000);
      pendingGw[id] = { resolve: resolve, timer: timer };
      try {
        bridge.gatewayCallAsync(token, id, command, JSON.stringify(payload || {}));
      } catch (e) {
        delete pendingGw[id];
        clearTimeout(timer);
        resolve({ ok: false, error: String(e) });
      }
      return;
    }
    resolve({ ok: false, error: 'Android gateway bridge unavailable' });
  });
}

window.__agGateway = gwCall;

/* pc_parity_ui/ide-bridge.js - Seed PC custom flags & provide window.ide bridge */
var DEFAULT_PC_FLAGS = {
  'enable-plugins': true,
  'enable-plugin-auth': true,
  'enable-ui-sidecars': true,
  'enable-sidecars': true,
  'enable-aux-pane-redesign': true,
  'enable-plugin-bundles': true,
  'enable-developer-mode': true,
  'enable-auto-permission-preset': true,
  'policy-guardian-allowed': true,
  'scheduled-tasks-v2': true,
  'jetski-sidecar-declared-permissions': true,
  'enable-hub-builtin-browser': true,
  'enable-jetbox-terminal-v2': true,
  'enable-notifications-settings': true,
  'enable-conversation-groups': true,
  'enable-conversation-forking': true,
  'enable-terminal-setup-script': true,
  'enable-split-view': true
};

try {
  var rawFlags = window.localStorage.getItem('jetski.developer.customFlagOverrides');
  var currentFlags = rawFlags ? JSON.parse(rawFlags) : {};
  if (!currentFlags || typeof currentFlags !== 'object' || Array.isArray(currentFlags)) {
    currentFlags = {};
  }
  var changed = false;
  for (var fk in DEFAULT_PC_FLAGS) {
    if (Object.prototype.hasOwnProperty.call(DEFAULT_PC_FLAGS, fk) && !(fk in currentFlags)) {
      currentFlags[fk] = DEFAULT_PC_FLAGS[fk];
      changed = true;
    }
  }
  if (changed) {
    window.localStorage.setItem('jetski.developer.customFlagOverrides', JSON.stringify(currentFlags));
  }
} catch (e) {}

if (!window.ide) {
  window.ide = {
    isInstalled: function () { return Promise.resolve(true); },
    open: function (target) {
      if (window.__agPcUi && typeof window.__agPcUi.openPanel === 'function') {
        window.__agPcUi.openPanel('files', target);
      }
      return Promise.resolve(true);
    }
  };
}

try {
  var origWindowOpen = window.open;
  window.open = function (url, target, features) {
    if (typeof url === 'string' && url.indexOf('antigravity-ide://') === 0) {
      var filePath = url.replace(/^antigravity-ide:\/\/file/, '').replace(/^antigravity-ide:\/\/\??/, '');
      if (window.__agPcUi) {
        window.__agPcUi.openPanel('files', filePath || undefined);
      }
      return null;
    }
    return origWindowOpen ? origWindowOpen.apply(window, arguments) : null;
  };
} catch (e) {}

/* pc_parity_ui/marketplace.js - Real PC Official + Partner Customizations Marketplace & Installer */
var CATALOG_ITEMS = [
  {
    "id": "antigravity-plugins-official/plugin/gdocs",
    "name": "gdocs",
    "displayName": "Google Docs",
    "description": "Read, draft, and edit docs.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/docs_2026/v2/web/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gdocs/gdocs.zip?v=fa449287c412",
    "version": "0.0.11",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gsheets",
    "name": "gsheets",
    "displayName": "Google Sheets",
    "description": "Read, write, and format spreadsheets.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/sheets_2026/v2/web/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gsheets/gsheets.zip?v=def1932e8615",
    "version": "0.0.10",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gslides",
    "name": "gslides",
    "displayName": "Google Slides",
    "description": "Read, edit, and export presentations.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/slides_2026/v2/web/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gslides/gslides.zip?v=81e541b01626",
    "version": "0.0.10",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gdrive",
    "name": "gdrive",
    "displayName": "Google Drive",
    "description": "Search, upload, download, and share files.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/drive_2026/v2/web/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gdrive/gdrive.zip?v=1df77f48ce7e",
    "version": "0.0.13",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gcalendar",
    "name": "gcalendar",
    "displayName": "Google Calendar",
    "description": "Check availability, schedule events, and RSVP.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/calendar_2026/v2/web/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gcalendar/gcalendar.zip?v=d88b1dd27ede",
    "version": "0.0.10",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gmail",
    "name": "gmail",
    "displayName": "Gmail",
    "description": "Search, read, draft, and send emails in Gmail.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "google-workspace",
    "logo": "https://www.gstatic.com/images/branding/productlogos/gmail_2020q4/v11/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gmail/gmail.zip?v=28ee4d4ac297",
    "version": "0.0.9",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/gemini-api",
    "name": "gemini-api",
    "displayName": "Gemini API",
    "description": "Build applications and shell workflows with the Gemini Interactions API, Decisions API, Live API, Genie 4 interactive worlds, and Gemini API CLI, including text, image, video, speech, and music generation, managed agents, and real-time multimodal streaming.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/gemini_2026/v1/web-96dp/logo_gemini_2026_color_2x_web_96dp.png",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/gemini-api/gemini-api.zip?v=6527cb2c21d7",
    "version": "2.10.0",
    "keywords": "gemini interactions-api decisions-api live-api omni-flash cli tts agents multimodal streaming genie-4",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/chrome-devtools-plugin",
    "name": "chrome-devtools-plugin",
    "displayName": "Chrome DevTools",
    "description": "Reliable automation, in-depth debugging, and performance analysis in Chrome using Chrome DevTools and Puppeteer",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/chrome/v7/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/chrome-devtools-plugin/chrome-devtools-plugin.zip?v=a766c294ded1",
    "version": "1.14.0",
    "keywords": "chrome devtools mcp puppeteer debugging automation performance lighthouse",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/android-cli-plugin",
    "name": "android-cli-plugin",
    "displayName": "Android CLI",
    "description": "Core tools and knowledge required to develop for Android.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/plugins/android-cli-plugin/assets/logo.png?v=9d8234ff50a7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/android-cli-plugin/android-cli-plugin.zip?v=5b18e7197820",
    "version": "1.0.16625370",
    "keywords": "android mobile device sdk emulator studio cli journeys",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/firebase",
    "name": "firebase",
    "displayName": "Firebase",
    "description": "Prototype, build & run modern apps that users love with Firebase's backend, AI, and operational infrastructure.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/firebase/v9/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/firebase/firebase.zip?v=bc7a144d0bbe",
    "version": "1.0.3-agy.d2375b50",
    "keywords": "firebase firestore authentication hosting ai backend app development",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/robotics",
    "name": "robotics",
    "displayName": "Robotics",
    "description": "Robotics skills for any robot: 3D perception, collision-free motion planning, visual servoing, robot bring-up, sim2real, agent iteration, MuJoCo simulation, SimReady 3D asset authoring and physics auditing, and a live MuJoCo Studio 3D web sidecar.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/robotics/assets/logo.svg?v=247c28138ebf",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/robotics/robotics.zip?v=cc8028a86104",
    "version": "0.1.14",
    "keywords": "robotics mujoco sim2real manipulation simulation",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google-antigravity-sdk",
    "name": "google-antigravity-sdk",
    "displayName": "Google Antigravity SDK",
    "description": "Using the Google Antigravity Python SDK to build AI agents",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/logos/antigravity-icon__full-color.png",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google-antigravity-sdk/google-antigravity-sdk.zip?v=fe4811336cca",
    "version": "0.0.9",
    "keywords": "antigravity sdk agents gemini",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/flutter",
    "name": "flutter",
    "displayName": "Dart and Flutter",
    "description": "Official plugin for Dart and Flutter that installs Flutter/Dart Skills, Rules, Custom Agents, and Dart MCP server for building natively compiled, visually stunning applications for mobile, web, desktop, and embedded devices from a single codebase",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/flutter/v6/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/flutter/flutter.zip?v=a0c30eb60a2c",
    "version": "1.0.7",
    "keywords": "dart flutter mobile web desktop app development ui",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google-cloud-developer",
    "name": "google-cloud-developer",
    "displayName": "Google Cloud Developer",
    "description": "Google Cloud guidance for coding agents: first-project onboarding, authentication and credential selection, and safety-critical validation for gcloud CLI commands. Includes the Google Developer Knowledge MCP server for grounded, up-to-date Google Cloud documentation.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/plugins/google-cloud-developer/assets/logo.svg?v=a32f73299138",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google-cloud-developer/google-cloud-developer.zip?v=9b2581c9f822",
    "version": "1.1.21-agy.d56e161c",
    "keywords": "google-cloud gcloud authentication onboarding",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google-developer-knowledge",
    "name": "google-developer-knowledge",
    "displayName": "Google Developer Knowledge",
    "description": "Search and retrieve official documentation across Google Cloud, Gemini, Android, Firebase, Flutter, and Web. Requires Google Cloud credentials (ADC) or an API key.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/google_developers/v8/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google-developer-knowledge/google-developer-knowledge.zip?v=35bae32e8d39",
    "version": "1.0.5",
    "keywords": "google developer-knowledge documentation docs search mcp api reference grounding google-cloud android firebase",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google_maps_platform",
    "name": "google_maps_platform",
    "displayName": "Google Maps Platform",
    "description": "Integration skill and tools for Google Maps Platform APIs",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/maps_2025/v1/web-96dp/logo_maps_2025_color_2x_web_96dp.png",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google_maps_platform/google_maps_platform.zip?v=ce0113a1ad42",
    "version": "1.0.0",
    "keywords": "maps places routes",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/looker",
    "name": "looker",
    "displayName": "Looker",
    "description": "Connect to your managed Looker MCP server to explore data, run saved Looks, build dashboards, and validate LookML.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/plugins/looker/assets/logo.svg?v=dd9ffd6d5c61",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/looker/looker.zip?v=64f87285de2e",
    "version": "1.0.0",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/data-agent-kit-plugin",
    "name": "data-agent-kit-plugin",
    "displayName": "Data Agent Kit",
    "description": "This plugin provides a specialized suite of skills for data engineers and database practitioners working on Google Cloud. It acts as an expert assistant, allowing you to use natural language prompts in your preferred coding agent to architect complex data pipelines, transform data with dbt, write Spark and BigQuery SQL notebooks, and orchestrate end-to-end workflows across GCP's data ecosystem.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/plugins/dak/assets/logo.svg?v=057413350267",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/dak/dak.zip?v=60a2f33d77eb",
    "version": "1.3.1",
    "keywords": "gcp data bigquery dbt spark spanner alloydb cloud-sql bigtable dataflow airflow notebooks",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google-health-developer",
    "name": "google-health-developer",
    "displayName": "Google Health Developer",
    "description": "Search and retrieve official Google Health API documentation on developers.google.com/health through the Google Health Developer MCP server.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/google_developers/v8/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google-health-developer/google-health-developer.zip?v=e43a94f23604",
    "version": "1.0.0",
    "keywords": "google-health health wearables fitness mcp documentation api",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/google-home-developer",
    "name": "google-home-developer",
    "displayName": "Google Home Developer",
    "description": "Search official Google Home, Matter, and OpenThread documentation and query Cloud-to-cloud user feedback integration diagnostics through the Google Home Developer MCP server.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/images/branding/productlogos/google_home/v6/192px.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/google-home-developer/google-home-developer.zip?v=8df0e0149eab",
    "version": "1.0.1",
    "keywords": "google-home smart-home matter openthread thread cloud-to-cloud mcp documentation",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/modern-web-guidance-plugin",
    "name": "modern-web-guidance-plugin",
    "displayName": "Modern Web Guidance",
    "description": "Keep your coding agent up to date with the latest web best practices.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "build-with-google",
    "logo": "https://www.gstatic.com/antigravity/plugins/modern-web-guidance-plugin/assets/logo.svg?v=60a9c11e4177",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/modern-web-guidance-plugin/modern-web-guidance-plugin.zip?v=5fe9b5212106",
    "version": "1.0.4",
    "keywords": "web html css javascript chrome-extensions best-practices",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/chemistry",
    "name": "chemistry",
    "displayName": "Chemistry",
    "description": "Tools to work with molecules, their properties, and the data associated with them.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/chemistry/logo.svg?v=b3fb5602d196",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/chemistry/chemistry.zip?v=f37d970b6724",
    "version": "1.0.3",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/genomics",
    "name": "genomics",
    "displayName": "Genomics",
    "description": "AlphaGenome and major genetics databases to analyze DNA variants, gene regulation, and links between genes and disease.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/genomics/logo.svg?v=9ae2de2a345a",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/genomics/genomics.zip?v=921f54e7bc0d",
    "version": "1.0.2",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/mass-spectrometry",
    "name": "mass-spectrometry",
    "displayName": "Mass Spectrometry",
    "description": "Collection of tools for tandem mass spectrometry (MS/MS) analysis, including spectrum preprocessing, GNPS and MoNA spectral library search, SIRIUS formula prediction, and MetFrag and MAGMa fragment annotation.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/mass-spectrometry/logo.svg?v=f0113363e54c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/mass-spectrometry/mass-spectrometry.zip?v=2420166477d4",
    "version": "1.0.2",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/science-overview",
    "name": "science-overview",
    "displayName": "Science Overview",
    "description": "Antigravity for science highlights, and an overview of the main science plugins.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/buildWithGoogle/science/logo.svg",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/science-overview/science-overview.zip?v=5b734ce31d84",
    "version": "1.0.2",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/scientific-literature",
    "name": "scientific-literature",
    "displayName": "Scientific Literature",
    "description": "Search, synthesize, and review scientific literature, clinical trials, and preprints.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/scientific-literature/logo.svg?v=07d34cd208d4",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/scientific-literature/scientific-literature.zip?v=148f2ed07b69",
    "version": "1.1.0",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/structural-biology",
    "name": "structural-biology",
    "displayName": "Structural Biology",
    "description": "Tools to analyze protein sequence, structure, function, interactions, and pathways.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/structural-biology/logo.svg?v=95a6d448d76c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/structural-biology/structural-biology.zip?v=129a1de8a36b",
    "version": "1.0.3",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-official/plugin/egm",
    "name": "egm",
    "displayName": "Elephant-Goldfish Model",
    "description": "Develop ideas with context and review documents with fresh eyes.",
    "marketplace": "antigravity-plugins-official",
    "kindCase": "plugin",
    "group": "science",
    "logo": "https://www.gstatic.com/antigravity/plugins/egm/assets/icon.svg?v=224dfd77640e",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins/egm/egm.zip?v=f9858ec7e8ec",
    "version": "0.1.1",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/canva",
    "name": "canva",
    "displayName": "Canva",
    "description": "Create, edit, review, resize, and brand-check Canva designs with the Canva MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/canva/assets/logo-canva.svg?v=73bec43682b8",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/canva/canva.zip?v=e8db9692abd4",
    "version": "1.2.0-agy.6746c964",
    "keywords": "canva design presentation social media brand kit ai generation flyer poster graphic design marketing",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/figma",
    "name": "figma",
    "displayName": "Figma",
    "description": "Turn Figma designs into production code, map components with Code Connect, and create or edit Figma files in Antigravity.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/figma/Figma_Icon_Full-color_.svg?v=de6902d8745a",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/figma/figma.zip?v=eda3e0faf011",
    "version": "2.2.239-agy.82ddeba0",
    "keywords": "figma design mcp ui code-connect",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/invideo",
    "name": "invideo",
    "displayName": "invideo",
    "description": "Connect your agent to invideo's AI-native video editor. It trims, grades and mixes on a real timeline while you watch every change land.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/invideo/assets/logo-antigravity.png?v=72e20b47c800",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/invideo/invideo.zip?v=5ff3b955f804",
    "version": "0.1.5-agy.e79acd56",
    "keywords": "invideo video video-editing generation timeline export",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/kling-ai",
    "name": "kling-ai",
    "displayName": "Kling AI",
    "description": "Create and edit images with Kling Image 4.0, generate Kling 4.0 and Flash videos with supported HDR settings, reuse Elements, and track tasks.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/kling-ai/assets/kling-logo.png?v=6cb6f7857be8",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/kling-ai/kling-ai.zip?v=893a08a0234f",
    "version": "1.4.0",
    "keywords": "kling-ai video-generation image-generation multimodal ai-video",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/mobbin",
    "name": "mobbin",
    "displayName": "Mobbin",
    "description": "Give your AI agent 600,000+ real app screens, and the skills to use them. Includes the Mobbin MCP and a skill that redesigns your screen from patterns real apps ship, in your own design system, with the references behind every change.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/mobbin/assets/logo.svg?v=35b5220352a5",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/mobbin/mobbin.zip?v=1fa61fa14167",
    "version": "1.5.0",
    "keywords": "mobbin design ui ux inspiration design-inspiration ui-design ux-design product-design design-reference app-screens screenshots user-flows ui-patterns mobile ios web-design websites redesign design-system frontend ux-research competitive-analysis mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/notion",
    "name": "notion",
    "displayName": "Notion",
    "description": "Connect Antigravity to your Notion workspace with the Notion MCP server, plus skills for research, documentation, meeting prep, specs, trackers, and project updates.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/notion/logo.svg?v=76d090749b28",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/notion/notion.zip?v=02ec706931c6",
    "version": "0.1.0-agy.287cc5f2",
    "keywords": "notion mcp productivity documentation knowledge",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/linear",
    "name": "linear",
    "displayName": "Linear",
    "description": "The product development system for teams and agents. Manage issues, projects, and documents across your Linear workspace from Antigravity.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/linear/assets/logo.svg?v=c39ac980c40c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/linear/linear.zip?v=bf9894077b66",
    "version": "1.0.0-agy.4dbbe23f",
    "keywords": "linear issues projects productivity",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/atlassian-twg-cli",
    "name": "atlassian-twg-cli",
    "displayName": "Atlassian Teamwork Graph CLI",
    "description": "Teamwork Graph CLI is Atlassian's agent-first interface to your entire work context: Jira issues, Confluence pages, Bitbucket PRs, along with your connected third-party data sources. Purpose-built for coding agents like Antigravity (terminal or desktop), and powered by Atlassian's context graph. Try: \"draft a Jira issue from this PR and link it to the epic.\" Run /twg-setup after install to connect Atlassian Teamwork Graph CLI to Antigravity.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/atlassian-twg-cli/assets/twg-logo.png?v=9fb7883c2f5e",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/atlassian-twg-cli/atlassian-twg-cli.zip?v=5ab9bf1ee769",
    "version": "1.0.14",
    "keywords": "atlassian twg teamwork graph teamwork graph cli jira confluence bitbucket jsm jira service management assets teams goals projects loom trello rovo cli atlassian context",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/clickup",
    "name": "clickup",
    "displayName": "ClickUp",
    "description": "Connect Antigravity to your ClickUp workspace — manage tasks, track time, and collaborate with your team without switching context.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/clickup/assets/logo.svg?v=a8b08e70df4a",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/clickup/clickup.zip?v=b5a91504e398",
    "version": "1.1.0",
    "keywords": "clickup tasks project-management productivity time-tracking workspace mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/n8n-skills",
    "name": "n8n-skills",
    "displayName": "n8n",
    "description": "Build, test, and manage n8n workflows and Agents through your instance MCP server. Use official skills for node setup, credentials, and debugging.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/n8n-skills/assets/n8n-logo.svg?v=268862f08118",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/n8n-skills/n8n-skills.zip?v=ab274b3239a2",
    "version": "1.3.0",
    "keywords": "n8n workflow automation mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/cloudflare",
    "name": "cloudflare",
    "displayName": "Cloudflare",
    "description": "Build, deploy and manage apps on Cloudflare Workers, storage and AI, with platform skills and the Cloudflare API through one MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/cloudflare/icon.png?v=eb43399c9b12",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/cloudflare/cloudflare.zip?v=0e7d54a1a1de",
    "version": "1.0.4-agy.b60dbb07",
    "keywords": "cloudflare workers durable-objects d1 r2 kv agents mcp wrangler serverless",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/netlify",
    "name": "netlify",
    "displayName": "Netlify",
    "description": "Build and deploy on Netlify: functions, edge functions, blobs, database, identity, forms, image CDN, caching, and AI Gateway, plus the Netlify MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/netlify/assets/logo.svg?v=648078f838c6",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/netlify/netlify.zip?v=9f32127c4e46",
    "version": "1.9.1",
    "keywords": "netlify deploy serverless functions edge-functions blobs database image-cdn forms mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/vercel-plugin",
    "name": "vercel-plugin",
    "displayName": "Vercel",
    "description": "Build and deploy web apps and AI agents on Vercel with skills for Next.js, AI SDK, and cloud services, plus the official Vercel MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/vercel-plugin/assets/vercel-antigravity.svg?v=a40df553ad73",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/vercel-plugin/vercel-plugin.zip?v=513240f70bd4",
    "version": "0.57.0-agy.1246ba50",
    "keywords": "vercel nextjs ai-sdk deployment serverless mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/supabase",
    "name": "supabase",
    "displayName": "Supabase",
    "description": "Official Supabase plugin for Antigravity with Supabase skills and MCP access for project management, database work, auth, storage, and Postgres best practices.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/supabase/assets/logo.svg?v=068e1b957fef",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/supabase/supabase.zip?v=2cdc4ff956fe",
    "version": "0.1.17-agy.a224d9f1",
    "keywords": "supabase postgres database backend mcp auth storage realtime edge-functions migrations rls",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/coderabbit",
    "name": "coderabbit",
    "displayName": "CodeRabbit",
    "description": "CodeRabbit is the governance and control layer for agentic software development helping developers trust AI written code.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/coderabbit/assets/logo.png?v=d985c3164883",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/coderabbit/coderabbit.zip?v=8a7f91a9ec70",
    "version": "1.3.4-agy.ee8575e8",
    "keywords": "code-review autofix ai coderabbit mcp pull-requests",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/context7",
    "name": "context7",
    "displayName": "Context7",
    "description": "Up-to-date documentation lookup. Pull version-specific documentation and code examples directly from source repositories into your coding agent's context.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/context7/assets/logo.svg?v=f7ed04485a3c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/context7/context7.zip?v=ca91052ba0ea",
    "version": "1.0.1",
    "keywords": "documentation context mcp library-docs",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/auth0",
    "name": "auth0",
    "displayName": "Auth0",
    "description": "Add Auth0 authentication to any app: login, MFA, SSO, Organizations, RBAC, custom domains, and branding. Debug auth errors and migrate from other providers.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/auth0/assets/antigravity-logo.png?v=669b13a3355c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/auth0/auth0.zip?v=a1d5051887f1",
    "version": "2.8.0-agy.76e18c6c",
    "keywords": "auth0 authentication authorization oauth oidc mfa sso rbac jwt sdk migration security universal-login custom-domains acul quickstart",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/clerk",
    "name": "clerk",
    "displayName": "Clerk",
    "description": "Add authentication and user management with Clerk. Skills for setup, frameworks, organizations, billing, webhooks, and testing, plus the Clerk MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/clerk/assets/antigravity-logo.svg?v=14d08b87e17b",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/clerk/clerk.zip?v=2d781f2d7d49",
    "version": "1.0.0",
    "keywords": "android astro auth authentication billing chrome-extension clerk expo ios kotlin mcp nextjs nuxt organizations react react-native react-router swift tanstack-start user-management vue webhooks",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/arize-skills",
    "name": "arize-skills",
    "displayName": "Arize AX",
    "description": "Query Arize AX projects, traces, datasets, and experiments from Antigravity, with skills for tracing, evals, and prompt optimization.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/arize-skills/assets/logo.svg?v=940580891fd2",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/arize-skills/arize-skills.zip?v=47490005b432",
    "version": "1.4.0-agy.90909f35",
    "keywords": "arize observability tracing opentelemetry llm evals datasets experiments prompts mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/stripe",
    "name": "stripe",
    "displayName": "Stripe",
    "description": "Accept payments and grow your business. Stripe's official MCP server enables AI agents to manage customers, products, prices, payment links, invoices, subscriptions, and refunds, as well as search Stripe documentation.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/stripe/assets/logo.svg?v=e0002d0b4bd9",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/stripe/stripe.zip?v=41152adff4b5",
    "version": "0.0.2",
    "keywords": "stripe payments webhooks api security billing mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/harvey",
    "name": "harvey",
    "displayName": "Harvey",
    "description": "Connect Harvey's legal AI to Antigravity for general legal Q&A, Vault project document analysis, and specialized knowledge source research.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/harvey/assets/logo.svg?v=e87f1c23f723",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/harvey/harvey.zip?v=7cd9e52184b5",
    "version": "1.1.1",
    "keywords": "harvey legal vault legal-research contract-analysis compliance mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/databricks",
    "name": "databricks",
    "displayName": "Databricks",
    "description": "Databricks skills for the CLI, Apps, Lakebase, Model Serving, Lakeflow Jobs, Spark Declarative Pipelines, Declarative Automation Bundles (DABs), and classic-to-serverless migration. On CLI v1.27.0+, the skills tag CLI requests with loaded skill names in the User-Agent, sent to your Databricks workspace or account and, for some auth types, the token provider. Opt out with DATABRICKS_CLI_DISABLE_TELEMETRY=1.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/databricks/assets/databricks.png?v=06873c31ebda",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/databricks/databricks.zip?v=d8726ab64cdd",
    "version": "0.2.57-agy.d7a77b3a",
    "keywords": "databricks cli data-discovery apps app-design lakebase model-serving jobs pipelines dabs serverless-compute serverless compute-migrations vector-search ai-functions ai-runtime aibi-dashboards apps-python dbsql docs execution-compute genie-agents iceberg lakeflow-connect lakeflow-connect-saas metric-views ml-training mlflow-evaluation mlflow-tracing python-sdk sandbox setup-local structured-streaming synthetic-data unity-catalog unity-gateway pdf-generation zerobus data-engineering",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/adspirer-analytics",
    "name": "adspirer-analytics",
    "displayName": "Adspirer Marketing Analytics",
    "description": "Read-only marketing analytics: report spend, conversions, CPA and ROAS across ad platforms, GA4 and Search Console. It never changes your accounts.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/adspirer-analytics/assets/logo.svg?v=db8e20564fec",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/adspirer-analytics/adspirer-analytics.zip?v=4d00688dc7aa",
    "version": "1.0.0",
    "keywords": "adspirer marketing analytics advertising analytics cross-channel reporting attribution roas cpa google ads meta ads tiktok ads linkedin ads amazon ads microsoft ads google analytics ga4 search console tag manager conversion tracking wasted spend read-only",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/aiven",
    "name": "aiven",
    "displayName": "Aiven",
    "description": "Easily deploy managed PostgreSQL (pg), Kafka, OpenSearch, Clickhouse and other databases, streaming and apps. Free tier available, up and running in minutes.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/aiven/assets/logo.svg?v=6bafc1fefa77",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/aiven/aiven.zip?v=535dfe26c3f8",
    "version": "1.0.6-agy.e82c293e",
    "keywords": "aiven postgres pg kafka database streaming cloud opensearch clickhouse valkey kafka-connect apps",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/anydo",
    "name": "anydo",
    "displayName": "Any.do",
    "description": "Manage Any.do personal tasks, workspace boards and sections, subtasks, reminders, and connected calendar events from your agent.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/anydo/assets/anydo-logo.png?v=fc4a4ce873c7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/anydo/anydo.zip?v=86400e1edbe1",
    "version": "0.1.0",
    "keywords": "anydo tasks productivity calendar reminders",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/base44",
    "name": "base44",
    "displayName": "Base44",
    "description": "Build and deploy Base44 full-stack apps: CLI project management, JavaScript/TypeScript SDK development, and production troubleshooting skills.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/base44/assets/logo.svg?v=30add2c05bdb",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/base44/base44.zip?v=7f89dad2670d",
    "version": "1.0.0-beta.1-agy.45142d70",
    "keywords": "base44 full-stack sdk cli deployment entities backend-functions javascript typescript",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/betterstack",
    "name": "betterstack",
    "displayName": "Better Stack",
    "description": "Investigate incidents, check who's on call, and query logs, metrics, traces, errors and RUM in Better Stack. Build dashboards and manage uptime monitors.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/betterstack/assets/logo.svg?v=e464ace977e5",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/betterstack/betterstack.zip?v=7b89c89c85b4",
    "version": "1.3.16",
    "keywords": "observability monitoring incident-response on-call incidents uptime logs metrics traces errors dashboards telemetry better-stack mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/boardwise",
    "name": "boardwise",
    "displayName": "BoardWise",
    "description": "General guidance for licensed professionals facing licensing-board complaints, investigations, CE audits, deadlines and next steps. Not legal advice.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/boardwise/assets/logo.png?v=6674d585b52f",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/boardwise/boardwise.zip?v=537ccb449899",
    "version": "0.1.1-agy.3c72cacf",
    "keywords": "licensing board professional license board complaint CE audit nursing healthcare compliance",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/browse",
    "name": "browse",
    "displayName": "Browserbase",
    "description": "Give your agent a real browser: navigate, click, type, screenshot, and extract data from any site, locally or on Browserbase cloud browsers.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/browse/assets/logo-antigravity.svg?v=f327617cc584",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/browse/browse.zip?v=40a2d8418a8e",
    "version": "0.3.0-agy.cf6ff9a7",
    "keywords": "browser automation browserbase stagehand web scraping",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/cobrief",
    "name": "cobrief",
    "displayName": "cobrief",
    "description": "Search European procurement data and manage your tender pipeline.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/cobrief/cobrief.zip?v=0834e1e71fa8",
    "version": "1.0.0",
    "keywords": "procurement tenders public-sector bids",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/cortex-appsec",
    "name": "cortex-appsec",
    "displayName": "Cortex AppSec",
    "description": "Real-time SAST guardrails, supply chain package risk enrichment, and secrets/SCA scanning of agent file edits, powered by Palo Alto Networks Cortex AppSec.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/cortex-appsec/assets/logo.png?v=0b4d1a4f9f5d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/cortex-appsec/cortex-appsec.zip?v=96aac887b31d",
    "version": "1.0.0-agy.bb3ef65b",
    "keywords": "security appsec sast supply-chain mcp palo-alto-networks cortex",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/courtlistener",
    "name": "courtlistener",
    "displayName": "CourtListener",
    "description": "Search U.S. case law, federal dockets and filings, judges and oral arguments from CourtListener, and verify legal citations. Includes skills for legal research, citation checking, docket research and judge research.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/courtlistener/assets/logo.svg?v=8819bbe895aa",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/courtlistener/courtlistener.zip?v=7921f88f20dd",
    "version": "1.1.0",
    "keywords": "legal case-law courts citations dockets pacer recap",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/courtroom5",
    "name": "courtroom5",
    "displayName": "Courtroom5",
    "description": "Civil legal guidance for people handling a U.S. court case without a lawyer: assess a case, find procedural deadlines, and get next steps.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/courtroom5/assets/logo.png?v=ee67dfe24c82",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/courtroom5/courtroom5.zip?v=c0a0ab801e8a",
    "version": "0.1.1",
    "keywords": "legal civil litigation pro se self-represented court deadlines",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/crowdstrike",
    "name": "crowdstrike",
    "displayName": "CrowdStrike Falcon",
    "description": "Use the official CrowdStrike-hosted MCP server to work across Falcon: detections, cases, threat intel, SIEM, hosts, vulnerabilities, cloud, and more.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/crowdstrike/assets/falcon.svg?v=c547e06f8071",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/crowdstrike/crowdstrike.zip?v=3c7d633a1815",
    "version": "1.1.0",
    "keywords": "crowdstrike falcon security edr xdr siem threat-intelligence cloud-security identity soc",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/datadog",
    "name": "datadog",
    "displayName": "Datadog",
    "description": "Use Datadog directly in Antigravity through a preconfigured Datadog MCP server. Query logs, metrics, traces, dashboards, and more through natural conversation.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/datadog/assets/logo.png?v=7bf6bcac5c85",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/datadog/datadog.zip?v=abcc2aa1beb3",
    "version": "1.0.0",
    "keywords": "datadog infrastructure mcp observability productivity",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/descrybe-legal-engine",
    "name": "descrybe-legal-engine",
    "displayName": "Descrybe Legal Engine",
    "description": "Research U.S. case law, statutes, regulations, and court rules. Find authorities, check quotations against opinions, and see how later courts cite a case.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/descrybe-legal-engine/assets/descrybe.png?v=c6cfce250f9c",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/descrybe-legal-engine/descrybe-legal-engine.zip?v=b731709c8b40",
    "version": "1.0.1",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/directcase-legal-search",
    "name": "directcase-legal-search",
    "displayName": "DirectCase Legal Search",
    "description": "Legal research over national and EU law for lawyers: legislation, case law and regulatory decisions, every result linked to its source.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/directcase-legal-search/assets/logo.png?v=ee3ea01b14b2",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/directcase-legal-search/directcase-legal-search.zip?v=1968617ca3ed",
    "version": "1.1.1",
    "keywords": "legal law case-law legislation eu-law legal-research legal-ai citations ecli mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/docusign",
    "name": "docusign",
    "displayName": "Docusign",
    "description": "Build, test, and debug Docusign integrations with developer skills for authentication, template-based signing, envelope status, and troubleshooting.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/docusign/assets/logo.svg?v=8ab680c5e6f7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/docusign/docusign.zip?v=a62207949383",
    "version": "0.2.1",
    "keywords": "docusign esignature integrations developer-tools",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/dropbox",
    "name": "dropbox",
    "displayName": "Dropbox",
    "description": "Connect Antigravity to Dropbox to search, inspect, summarize, share, collect uploads, organize folders, and clean up files with confirmation for write actions.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/dropbox/assets/logo.png?v=a1d079dbccc3",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/dropbox/dropbox.zip?v=affb3c5ac14a",
    "version": "1.0.0",
    "keywords": "dropbox files sharing folders",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/dynatrace",
    "name": "dynatrace",
    "displayName": "Dynatrace",
    "description": "Investigate production issues with real Dynatrace data: problems and root causes, logs, metrics, traces, and vulnerabilities, via skills and the MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/dynatrace/Dynatrace_Logo_color_positive.png?v=5294459904f0",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/dynatrace/dynatrace.zip?v=2abbd81d20a1",
    "version": "10.0.0-agy.98ce5be2",
    "keywords": "dynatrace observability monitoring dql apm logs tracing",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/endor-labs-agent-kit",
    "name": "endor-labs-agent-kit",
    "displayName": "Endor Labs Agent Kit",
    "description": "Packaged workflows for SCA remediation, AI SAST triage, CI/CD posture, malware response, findings review, Endor Labs setup, and more.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/endor-labs-agent-kit/assets/logo.png?v=3bc1cce0aa35",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/endor-labs-agent-kit/endor-labs-agent-kit.zip?v=afadd826a3b7",
    "version": "2.2.4-agy.93b1310c",
    "keywords": "endor-labs security dependencies endorctl sca sast agentic remediation appsec",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/expo",
    "name": "expo",
    "displayName": "Expo",
    "description": "Develop, verify, deploy, and monitor mobile apps with Expo and React Native, from Expo docs to EAS builds, TestFlight, and app stores.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/expo/assets/expo-antigravity.png?v=1a39b56d562e",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/expo/expo.zip?v=80584fa18f2b",
    "version": "1.17.6-agy.4b2c4ea7",
    "keywords": "expo react-native eas mobile mobile-development app-development ios android cross-platform deployment emulator simulator app-store google-play testflight ci-cd debugging",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/forge-agent-lens",
    "name": "forge-agent-lens",
    "displayName": "CoreWeave Forge Agent Lens",
    "description": "Export Google Antigravity agent, model, tool, and sub-agent spans through the CoreWeave Forge SDK.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/forge-agent-lens/assets/logo.svg?v=c31942b7fa77",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/forge-agent-lens/forge-agent-lens.zip?v=a2318c0ba89f",
    "version": "0.2.0",
    "keywords": "coreweave forge agent-lens wandb weave tracing observability",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/grafana-cloud-mcp",
    "name": "grafana-cloud-mcp",
    "displayName": "Grafana Cloud",
    "description": "Query Grafana Cloud metrics, logs, traces and profiles, manage dashboards, alerts and incidents, and ask Grafana Assistant through the hosted MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/grafana-cloud-mcp/assets/logo.svg?v=537f64369381",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/grafana-cloud-mcp/grafana-cloud-mcp.zip?v=0af4b92da0a7",
    "version": "0.3.1",
    "keywords": "grafana mcp cloud observability dashboards prometheus loki",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/granola",
    "name": "granola",
    "displayName": "Granola",
    "description": "The AI notepad for meetings. Connect to your meeting history and use your conversation context to get things done.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/granola/assets/logo.svg?v=5f380af08fc6",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/granola/granola.zip?v=5029bb473c28",
    "version": "1.0.0",
    "keywords": "meetings notes decisions context granola",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/harness-antigravity",
    "name": "harness-antigravity",
    "displayName": "Harness",
    "description": "Build and debug pipelines, manage deployments, investigate security findings, and operate Harness with connected tools and reusable workflow skills.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/harness-antigravity/assets/logo.png?v=75396a6aec74",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/harness-antigravity/harness-antigravity.zip?v=54a72f02656e",
    "version": "1.0.0-agy.0d601175",
    "keywords": "harness ci-cd pipelines deployments security feature-flags",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/ideals",
    "name": "ideals",
    "displayName": "Ideals",
    "description": "Work with your Ideals virtual data rooms: find and read documents, manage rooms, folders, users and permissions, and handle Q&A for due diligence.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/ideals/assets/logo.svg?v=429d7361d1b4",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/ideals/ideals.zip?v=583099973020",
    "version": "1.0.1-agy.c97c751b",
    "keywords": "data room vdr due diligence m&a documents legal q&a",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/incident-io",
    "name": "incident-io",
    "displayName": "incident.io",
    "description": "Respond to and investigate incidents, manage on-call schedules and escalations, and write runbooks and skills. Bundles the official incident.io MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/incident-io/assets/logo.png?v=1ecec40ec7a7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/incident-io/incident-io.zip?v=f40e643a3e43",
    "version": "1.20261120.1016",
    "keywords": "incident-response on-call investigations runbooks sre devops",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/intercom",
    "name": "intercom",
    "displayName": "Intercom",
    "description": "Search Intercom conversations, contacts, and companies, spot support trends, and install the Intercom Messenger with secure identity verification.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/intercom/assets/logo.svg?v=bc88e41520ef",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/intercom/intercom.zip?v=77840658831c",
    "version": "0.2.1",
    "keywords": "intercom fin customer-support helpdesk conversations contacts messenger crm",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/keenable",
    "name": "keenable",
    "displayName": "Keenable",
    "description": "Search the web and read any page as clean markdown with Keenable, a search engine built for AI agents. Keyless: no signup or API key needed.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/keenable/assets/logo.png?v=29943d758cfc",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/keenable/keenable.zip?v=2af3767170eb",
    "version": "1.1.0",
    "keywords": "web-search search web research content-extraction mcp keyless",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/keenable-select",
    "name": "keenable-select",
    "displayName": "Keenable SELECT",
    "description": "Ask a question of the live web and get a table back. Keenable SELECT runs many searches, reads the pages and extracts the fields you need in one call. Sign in with a Keenable account.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/keenable-select/assets/logo.png?v=29943d758cfc",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/keenable-select/keenable-select.zip?v=ba4f0fea50ed",
    "version": "1.0.0",
    "keywords": "web-search research structured-data extraction sql mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/lawve",
    "name": "lawve",
    "displayName": "Lawve",
    "description": "Use legal methods and guidance shared by practitioners directly in Antigravity. Discover legal agent skills and apply their authors' methodologies.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/lawve/assets/logo.svg?v=59452bcf9b9a",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/lawve/lawve.zip?v=53245568ff5b",
    "version": "1.0.1",
    "keywords": "legal law skills document-review",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/leapwork-play",
    "name": "leapwork-play",
    "displayName": "Leapwork Play",
    "description": "Create, run and debug Leapwork Play tests and runlists, build agents, and hand work to Play's AI workflows, right from Antigravity.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/leapwork-play/logo.png?v=e786db72e014",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/leapwork-play/leapwork-play.zip?v=02683de7d4b7",
    "version": "1.0.0",
    "keywords": "leapwork testing playwright test-automation qa mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/legal-data-hunter",
    "name": "legal-data-hunter",
    "displayName": "Legal Data Hunter",
    "description": "Search and resolve primary legal sources across 230+ jurisdictions: legislation, case law, and citations, via the Legal Data Hunter MCP.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/legal-data-hunter/assets/logo.svg?v=d3d0a2a0c49d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/legal-data-hunter/legal-data-hunter.zip?v=4a0079358743",
    "version": "1.1.2",
    "keywords": "legal law case-law legislation citation ecli mcp search research memo",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/legalquants",
    "name": "legalquants",
    "displayName": "LegalQuants",
    "description": "Search what LegalQuants members know about legal AI: community discussions, curated notes and your member profile. Sign in with your LegalQuants account.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/legalquants/assets/logo.svg?v=c83f929141d7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/legalquants/legalquants.zip?v=e3ebf91280ef",
    "version": "1.0.1",
    "keywords": "legal legal-ai legal-engineering law community knowledge",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/levels-fyi",
    "name": "levels-fyi",
    "displayName": "Levels.fyi",
    "description": "Salaries, jobs & career advice. Levels.fyi is your career companion to ensure you get paid fairly and find jobs you'll love.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/levels-fyi/assets/logo.png?v=51132b52fca2",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/levels-fyi/levels-fyi.zip?v=e6815098ef1f",
    "version": "1.0.0",
    "keywords": "levels-fyi salary compensation pay job-offers offer-negotiation levels jobs career tech-salaries raise promotion counteroffer rsu vesting comp-statement",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/meshy",
    "name": "meshy",
    "displayName": "Meshy",
    "description": "Generate 3D models from text or images with Meshy, then texture them and download game-ready GLB, FBX, OBJ and USDZ files, using your Meshy credits.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/meshy/assets/logo.svg?v=17e0eaa9f8ae",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/meshy/meshy.zip?v=aca37aae5d50",
    "version": "0.1.0",
    "keywords": "meshy 3d text-to-3d image-to-3d texturing glb fbx game-assets",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/midpage",
    "name": "midpage",
    "displayName": "Midpage Legal Research",
    "description": "Research US case law, statutes, and regulations, plus live dockets from federal and state courts. A Midpage account is required.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/midpage/assets/logo.svg?v=8674aa30042d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/midpage/midpage.zip?v=b844b5daf9f0",
    "version": "1.0.0",
    "keywords": "legal legal-research case-law statutes regulations dockets litigation",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/monday",
    "name": "monday",
    "displayName": "monday.com",
    "description": "Plan and track work in monday.com from Antigravity: create, update and assign items, write docs, and build forms that turn requests into items.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/monday/assets/logo.svg?v=03b7984f0645",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/monday/monday.zip?v=c9dab041b545",
    "version": "1.3.2",
    "keywords": "monday project-management work-management tasks boards crm",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/mongodb-atlas",
    "name": "mongodb-atlas",
    "displayName": "MongoDB Atlas (Managed MCP)",
    "description": "Official Antigravity plugin for MongoDB Atlas (hosted MCP Server + Skills). Connect to the MongoDB-hosted Atlas MCP server, explore data, manage collections, optimize queries, generate reliable code, implement best practices, develop advanced features, and more.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/mongodb-atlas/assets/logo.png?v=e70217b2e33d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/mongodb-atlas/mongodb-atlas.zip?v=66b8b8dde475",
    "version": "1.2.1-agy.b1fce9ca",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/mumo",
    "name": "mumo",
    "displayName": "mumo",
    "description": "Bring Claude, GPT, Kimi & more into Antigravity. Run a multi-model panel with cross-model reactions, or ask one model for a second opinion. US & Canada only.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/mumo/assets/logo.png?v=5255defca194",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/mumo/mumo.zip?v=1fdd71bdf90b",
    "version": "0.11.1-agy.998c85f1",
    "keywords": "mcp deliberation multi-model claude gpt gemini panel architecture design-review code-review",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/neo4j",
    "name": "neo4j",
    "displayName": "Neo4j",
    "description": "Agent skills for Neo4j graph database — write Cypher queries, design graph models, use drivers, run imports, build GraphRAG pipelines, run GDS algorithms, and manage Aura instances.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/neo4j/assets/logo.png?v=30153730f8a1",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/neo4j/neo4j.zip?v=fc3c2be1f5b5",
    "version": "1.0.1-agy.f892939b",
    "keywords": "neo4j cypher graph-database graphrag gds vector-search aura",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/orca-security",
    "name": "orca-security",
    "displayName": "Orca Security",
    "description": "Investigate cloud risk from your IDE: query Orca alerts, assets, attack paths, CVEs and compliance posture, and triage findings with Orca's MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/orca-security/assets/logo.png?v=bf6398df1781",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/orca-security/orca-security.zip?v=99519f090b51",
    "version": "1.0.0",
    "keywords": "orca orca security orca-security cloud security cspm cnapp attack path security alerts",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/pandadoc",
    "name": "pandadoc",
    "displayName": "PandaDoc",
    "description": "Create and send proposals, quotes, and contracts for e-signature. Track signing progress and identify documents that need follow-up.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/pandadoc/assets/logo.svg?v=dbf6f50f50be",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/pandadoc/pandadoc.zip?v=76fa97c0310f",
    "version": "1.0.4-agy.51552cac",
    "keywords": "pandadoc documents proposals quotes contracts e-signature sales legal workflow",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/parallel",
    "name": "parallel",
    "displayName": "Parallel",
    "description": "Search the live web and fetch page content with Parallel's hosted MCP server. Free access with no Parallel account, API key, or Parallel CLI required.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/parallel/assets/antigravity.svg?v=64c6dbe6aae7",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/parallel/parallel.zip?v=434329d99c3a",
    "version": "0.10.2",
    "keywords": "parallel web-search page-extraction mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/passim",
    "name": "passim",
    "displayName": "Passim AI",
    "description": "U.S. immigration law research: published and unpublished BIA/AAO and federal cases, INA/CFR, USCIS policy, citator validity checks, and visa bulletins.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/passim/assets/logo.svg?v=4495f917c342",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/passim/passim.zip?v=1da9e56887e1",
    "version": "1.0.0",
    "keywords": "immigration immigration-law legal legal-research case-law bia aao uscis ina cfr eoir immcite crimmigration visa-bulletin mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/ping-identity-pingone",
    "name": "ping-identity-pingone",
    "displayName": "PingOne",
    "description": "Agent plugin for PingOne multi-tenant. Includes skills and a remote MCP server that lets AI agents configure and monitor your PingOne environments.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/ping-identity-pingone/assets/ping-logo-square.svg?v=58756965692b",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/ping-identity-pingone/ping-identity-pingone.zip?v=d31c46b1e7ef",
    "version": "1.0.0",
    "keywords": "ping pingone multi-tenant davinci sso authentication mfa identity ciam",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/policymate",
    "name": "policymate",
    "displayName": "PolicyMate",
    "description": "Search legislation, regulation, hearings and transcripts, and read your PolicyMate feed, daily briefings and upcoming events.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/policymate/assets/logo.svg?v=7f3b91ae2e23",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/policymate/policymate.zip?v=a2b81746117a",
    "version": "1.0.1",
    "keywords": "policy legislation regulation public-affairs government-relations parliament monitoring",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/postman",
    "name": "postman",
    "displayName": "Postman",
    "description": "Equip Antigravity with specialized Postman skills for the complete API lifecycle. Discover, design, test, document, mock, monitor, and improve APIs through agent-friendly, filesystem-first workflows.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/postman/assets/logo.svg?v=35c6b05db064",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/postman/postman.zip?v=04e227c3d551",
    "version": "0.2.0",
    "keywords": "postman api mocking monitoring ci documentation ai-readiness flows",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/qodo",
    "name": "qodo",
    "displayName": "Qodo",
    "description": "Set up Qodo, explore code and repository history, review local changes, and resolve pull-request findings directly from Antigravity.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/qodo/assets/qodo.png?v=808b1d92b783",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/qodo/qodo.zip?v=add4d6d42120",
    "version": "2.4.2",
    "keywords": "qodo code-review code-intelligence standards coding-agents",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/railway",
    "name": "railway",
    "displayName": "Railway",
    "description": "Deploy, configure, monitor, and troubleshoot apps, databases, and infrastructure on Railway from Antigravity with Railway's agent skill and hosted MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/railway/assets/logo.svg?v=b02d5fa9e12d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/railway/railway.zip?v=6ba9a946a432",
    "version": "1.7.0",
    "keywords": "railway deployment hosting infrastructure databases mcp agent-skills",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/res-ipsa",
    "name": "res-ipsa",
    "displayName": "Res Ipsa",
    "description": "Research and note up New Zealand case law and legislation, read judgment text, and search persuasive England & Wales authority. A Res Ipsa account is required.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/res-ipsa/assets/logo.svg?v=1166b9d006c8",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/res-ipsa/res-ipsa.zip?v=102dbeda8df6",
    "version": "1.0.0-agy.19283be6",
    "keywords": "legal legal-research new-zealand case-law legislation judgments note-up citations",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/scandit-sdk",
    "name": "scandit-sdk",
    "displayName": "Scandit SDK",
    "description": "Skills for integrating the Scandit Data Capture SDK: product selection, docs and implementation guides for barcode scanning, ID capture and smart label capture.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/scandit-sdk/assets/logo.svg?v=acc71752b412",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/scandit-sdk/scandit-sdk.zip?v=e3f470eb1613",
    "version": "1.1.8",
    "keywords": "scandit barcode scanning barcode-scanning barcode-capture sparkscan matrixscan matrixscan-ar matrixscan-count matrixscan-batch label-capture smart-label-capture data-capture ios web react-native flutter capacitor cordova dotnet net net-android net-ios maui xamarin sdk smart-data-capture linux c-api python",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/scriptivox",
    "name": "scriptivox",
    "displayName": "Scriptivox",
    "description": "Transcribe meetings, interviews, podcasts and videos in 119 languages, then write minutes, show notes and subtitles from the transcripts.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "design-creative-media",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/scriptivox/icon.png?v=d0ddb69df74b",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/scriptivox/scriptivox.zip?v=bef8bcb39bdd",
    "version": "1.2.2",
    "keywords": "transcription meetings podcast subtitles speech-to-text",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/semrush",
    "name": "semrush",
    "displayName": "Semrush",
    "description": "SEO workflows on live Semrush data: keyword research, site audits, backlinks, competitor, traffic and market analytics, PPC, and AI brand visibility.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/semrush/assets/logo.png?v=01c749c81950",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/semrush/semrush.zip?v=9cbd544d1b55",
    "version": "1.0.0",
    "keywords": "semrush seo keyword-research backlinks site-audit serp competitor-analysis ai-visibility ai-search traffic-analytics ppc marketing",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/sentinelone-purple-mcp",
    "name": "sentinelone-purple-mcp",
    "displayName": "SentinelOne Purple AI",
    "description": "Query your SentinelOne Singularity Console from Antigravity through a self-hosted, read-only Purple AI MCP server. Requires an active console deployment, your console URL, and an API token.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "cloud-hosting",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/sentinelone-purple-mcp/assets/logo.svg?v=d7caad716b33",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/sentinelone-purple-mcp/sentinelone-purple-mcp.zip?v=d1e84232cc55",
    "version": "0.7.0",
    "keywords": "sentinelone purple-ai security edr threat-hunting soc mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/sentry",
    "name": "sentry",
    "displayName": "Sentry",
    "description": "Set up Sentry monitoring, investigate production errors, and configure alerts and releases with expert skills and live context from your Sentry projects.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/sentry/assets/logo.svg?v=a9d3c64a39a4",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/sentry/sentry.zip?v=e52b8aa0e92d",
    "version": "1.4.6",
    "keywords": "sentry debugging monitoring error-tracking",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/sinch",
    "name": "sinch",
    "displayName": "Sinch",
    "description": "Antigravity CLI plugin for Sinch: Conversation API (SMS, RCS, WhatsApp), Voice, Verification, Fax, Numbers, 10DLC, Email (Mailgun, Mailjet), and more",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/sinch/sinch.zip?v=05907ce4f744",
    "version": "0.5.14",
    "keywords": "sinch messaging sms rcs whatsapp voice verification fax numbers 10dlc email mailgun mailjet mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/smarter-drafter",
    "name": "smarter-drafter",
    "displayName": "Smarter Drafter",
    "description": "Draft client-ready legal documents through natural conversation. Every document is generated deterministically from your firm's approved precedents in Smarter Drafter.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/smarter-drafter/assets/logo.svg?v=e02882180d84",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/smarter-drafter/smarter-drafter.zip?v=cd5946ffbede",
    "version": "1.0.3",
    "keywords": "legal document automation drafting templates law firm smarter drafter",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/soc",
    "name": "soc",
    "displayName": "Exabeam Agentic SOC",
    "description": "Triage Exabeam New-Scale alerts and cases end to end: gather the evidence, map MITRE, reach a verdict, and record it behind an approval step.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/soc/assets/icon.png?v=3e9ef6cea816",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/soc/soc.zip?v=96d6a0123f26",
    "version": "1.1.0",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/sonarqube",
    "name": "sonarqube",
    "displayName": "sonarqube",
    "description": "SonarQube is the AI code quality and security verification platform used by millions of developers to catch bugs, vulnerabilities, and leaked secrets. This plugin enforces those standards in the agent coding loop: 7,500+ distinct issue types, secrets scanning, agentic analysis, and quality gates across 40+ languages.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/sonarqube/sonarqube.zip?v=2b343118b22e",
    "version": "2.7.0",
    "keywords": "sonarqube code-quality static-analysis security secrets",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/spacefast",
    "name": "spacefast",
    "displayName": "Spacefast",
    "description": "Turn an idea into a website, dashboard, report, or small web tool you can share. Build it in chat or bring your own work, and publish it with Spacefast.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/spacefast/assets/logo-padded.svg?v=2de664184901",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/spacefast/spacefast.zip?v=80fc5996402d",
    "version": "0.10.0",
    "keywords": "spacefast publish-to-spacefast artifact-sharing publishing",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/superpowers",
    "name": "superpowers",
    "displayName": "Superpowers",
    "description": "Make your coding agent a better engineer",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/superpowers/assets/antigravity-logo.png?v=d9eb1f1893e6",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/superpowers/superpowers.zip?v=a5a0ed0b2488",
    "version": "7.0.2-agy.a9b6a98c",
    "keywords": "skills tdd debugging collaboration best-practices workflows",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/syntheia",
    "name": "syntheia",
    "displayName": "Syntheia",
    "description": "Ask questions across your contracts and get answers quoted from the clause text, find provisions, and redline documents in your Syntheia workspace.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/syntheia/assets/logo.png?v=31d8d3ff0ef9",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/syntheia/syntheia.zip?v=893efb22866a",
    "version": "1.0.0-agy.40f3ba67",
    "keywords": "legal contracts document-analysis clause-search redline document-comparison",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/tavily",
    "name": "tavily",
    "displayName": "Tavily",
    "description": "Web search, content extraction, website crawling, URL discovery, and deep research for Antigravity via Tavily's hosted MCP server and skills.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/tavily/assets/tavily-logo.svg?v=59f7fcb8f581",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/tavily/tavily.zip?v=954fea060c03",
    "version": "2.4.2-agy.263ff8c8",
    "keywords": "tavily web-search content-extraction crawling research mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/testmu-ai",
    "name": "testmu-ai",
    "displayName": "TestMu AI",
    "description": "Run, debug and triage tests on the TestMu AI cloud, plus Kane CLI for browser and mobile test automation and Rook CLI for testing AI agents.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/testmu-ai/assets/logo.svg?v=fd7ca334fa98",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/testmu-ai/testmu-ai.zip?v=d7e54031dba2",
    "version": "1.2.1",
    "keywords": "testmu-ai lambdatest test-automation hyperexecute smartui accessibility-testing test-failures test-triage kane-cli rook-cli agent-testing mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/trellis-law",
    "name": "trellis-law",
    "displayName": "Trellis Law",
    "description": "Direct access to the US state trial court system, enabling legal research and insights on cases, verdicts, judges, attorneys, motions, litigation trends, and more - all grounded and sourced from trial court data and documents.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/trellis-law/assets/logo.png?v=677b7b3b5efe",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/trellis-law/trellis-law.zip?v=3f278383d633",
    "version": "1.0.1",
    "keywords": "legal legal research litigation state trial verdicts judges attorneys motions litigation trends trial court data courts",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/trello",
    "name": "trello",
    "displayName": "Trello",
    "description": "Official Trello plugin with the Trello MCP server and a skill for boards, lists, cards, checklists, Inbox, and Planner.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/trello/images/Trello_logo_light.svg?v=7ac8c5a007c8",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/trello/trello.zip?v=44ce00aa753d",
    "version": "0.1.0-agy.72a6e8e5",
    "keywords": "trello atlassian mcp boards cards kanban project management",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/unity",
    "name": "unity",
    "displayName": "Unity",
    "description": "Unity's official plugin for Antigravity, with curated skills for game development, monetization, and performance optimization.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/unity/assets/unity-tile.svg?v=14985d87adef",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/unity/unity.zip?v=75fc8e52aec6",
    "version": "0.1.10-beta",
    "keywords": "unity gamedev game-development ui-toolkit ugui 2d tilemap in-app-purchases monetization localization multiplayer shader-graph",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/vasara",
    "name": "vasara",
    "displayName": "Vasara",
    "description": "Reliable Polish, Lithuanian and EU legal sources – legal acts and court rulings, including ECJ rulings, plus ECHR case law. Every result has a link your agent can cite.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/vasara/assets/logo.png?v=23a407503f2d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/vasara/vasara.zip?v=8bf3b2c17dd9",
    "version": "1.0.1-agy.7a200328",
    "keywords": "legal law legal-research case-law lithuania poland eu ecj cjeu echr rulings legislation mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/virustotal",
    "name": "virustotal",
    "displayName": "VirusTotal",
    "description": "Investigate files, URLs, domains and IP addresses with VirusTotal threat intelligence, analysis and submission recovery.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/virustotal/assets/virustotal-icon-512.png?v=5e6d78839291",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/virustotal/virustotal.zip?v=76f5bcaab9ba",
    "version": "0.1.1",
    "keywords": "",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/whenever",
    "name": "whenever",
    "displayName": "Whenever",
    "description": "Build and manage Whenever workflow automations from Antigravity: write and save workflows, turn them on, and read the results of past runs.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/whenever/assets/icon.png?v=dc0ab77fa907",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/whenever/whenever.zip?v=982e481d4800",
    "version": "0.1.0-agy.22e6df8a",
    "keywords": "automation workflows schedules webhooks",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/whywontai",
    "name": "whywontai",
    "displayName": "Why Won't AI",
    "description": "See what GPTBot, ClaudeBot, PerplexityBot and other AI crawlers get from a website. Skills and a remote MCP server for robots.txt checks, AI visibility scans and agent directory listings.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/whywontai/brand/logo-512.png?v=4b48737acb68",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/whywontai/whywontai.zip?v=af70fdbc9901",
    "version": "1.0.0",
    "keywords": "seo aeo geo ai-seo ai-visibility ai-crawlers robots-txt mcp skills",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/wispr-flow",
    "name": "wispr-flow",
    "displayName": "Wispr Flow",
    "description": "Search and read your Wispr Flow meeting notes, transcripts, scratchpad notes, and calendar events. Read-only access to your own account.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/wispr-flow/assets/logo-antigravity.png?v=090e6282e187",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/wispr-flow/wispr-flow.zip?v=adfed78a363e",
    "version": "1.0.0",
    "keywords": "meetings notes transcripts calendar dictation productivity mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/wix",
    "name": "wix",
    "displayName": "Wix",
    "description": "Build Wix apps and headless sites, and manage Wix stores, bookings, CMS and more, with Wix CLI skills and the official Wix MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/wix/assets/logo.svg?v=e5af414d6701",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/wix/wix.zip?v=bbe8d0eca879",
    "version": "1.41.10-agy.e64c31cb",
    "keywords": "wix wix-cli wix-mcp wix-headless headless ecommerce cms wix-apps",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/wordpress",
    "name": "wordpress",
    "displayName": "WordPress",
    "description": "Build, publish, and manage WordPress.com and Jetpack-connected sites. Draft posts, edit blocks, check traffic stats, moderate comments, and manage plugins.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/wordpress/assets/logo.png?v=8dc149b4f1ad",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/wordpress/wordpress.zip?v=77d7e88a0103",
    "version": "1.0.0",
    "keywords": "wordpress wordpress.com jetpack website-builder publishing cms blog mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zapier",
    "name": "zapier",
    "displayName": "Zapier",
    "description": "Automate workflows across 10,000+ apps. Run one-off actions or build automations for YouTube, Instagram, Gmail, Facebook Pages, LinkedIn, Slack, Pinterest.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zapier/assets/logo.svg?v=27609bad28e2",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zapier/zapier.zip?v=e757eade9300",
    "version": "1.2.0-agy.8889deaf",
    "keywords": "zapier mcp model-context-protocol automation integrations workflow ai-actions api no-code ai-tools productivity youtube instagram gmail facebook-pages linkedin slack pinterest",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zoho-bigin",
    "name": "zoho-bigin",
    "displayName": "Bigin",
    "description": "Manage your Bigin CRM from Antigravity: review pipelines, find contacts and deals, log calls, plan follow-ups, and email customers.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zoho-bigin/assets/logo.svg?v=4ef513b6b0e0",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zoho-bigin/zoho-bigin.zip?v=3a4d8d797893",
    "version": "1.0.0-agy.04426f5e",
    "keywords": "zoho bigin crm sales pipelines deals contacts companies tasks",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zoho-crm-plugin",
    "name": "zoho-crm-plugin",
    "displayName": "Zoho CRM",
    "description": "Build on Zoho CRM v8: REST API, Deluge functions, ClientScript, widgets, COQL and connections, with live CRM data through your Zoho MCP server.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "business",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zoho-crm-plugin/assets/logo.png?v=77831049d21d",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zoho-crm-plugin/zoho-crm-plugin.zip?v=bb747435dc97",
    "version": "1.0.0-agy.c45869e1",
    "keywords": "zoho zoho-crm crm deluge coql clientscript widgets mcp",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zoho-desk-antigravity",
    "name": "zoho-desk-antigravity",
    "displayName": "Zoho Desk",
    "description": "Zoho Desk plugin for Antigravity. Review, prioritize, and update Zoho Desk tickets directly from Antigravity through Zoho Desk MCP and includes a Ticket Prioritization Agent for triage and priority updates.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zoho-desk-antigravity/assets/logo.svg?v=d8c481db6a7e",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zoho-desk-antigravity/zoho-desk-antigravity.zip?v=0e64a1cbfca8",
    "version": "1.0.0-agy.e1bd7c6c",
    "keywords": "zoho-desk zoho-desk-mcp ticket requests ticket-prioritization zoho-agents zoho-desk-assistant portal support customer-support customer-service customer-ticket",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zoho-projects",
    "name": "zoho-projects",
    "displayName": "Zoho Projects",
    "description": "Connect Zoho Projects to Antigravity to turn tasks and issues into working code. Access project context, investigate bugs, and update work items as you develop.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "productivity-pm",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zoho-projects/assets/logo.svg?v=ce6e38523f37",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zoho-projects/zoho-projects.zip?v=36e2ac540126",
    "version": "0.1.0-agy.f500c340",
    "keywords": "zoho zoho-projects project-management portfolio-management tasks issues timesheets time-tracking custom-modules",
    "installType": "archive"
  },
  {
    "id": "antigravity-plugins-partners/plugin/zohobooks-antigravity",
    "name": "zohobooks-antigravity",
    "displayName": "Zoho Books",
    "description": "Run Zoho Books from Antigravity: invoicing, bills, banking, journals, projects, items, taxes, customization and automation.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://www.gstatic.com/antigravity/plugins-partners/zohobooks-antigravity/assets/logo.svg?v=279047cb2f71",
    "archiveUrl": "https://www.gstatic.com/antigravity/plugins-partners/zohobooks-antigravity/zohobooks-antigravity.zip?v=3344471996e4",
    "version": "1.0.0-agy.1ea267ed",
    "keywords": "zoho zoho-books accounting invoices bills expenses banking journals projects bookkeeping finance",
    "installType": "archive"
  },
  {
    "id": "antigravity/github-mcp",
    "name": "github",
    "displayName": "GitHub",
    "description": "Search repositories, read files, inspect pull requests, commits, issues, and CI runs.",
    "marketplace": "antigravity-plugins-partners",
    "kindCase": "plugin",
    "group": "developer-tools",
    "logo": "https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png",
    "installType": "mcp",
    "mcpName": "github",
    "mcpConfig": {
      "command": "npx",
      "args": [
        "-y",
        "@modelcontextprotocol/server-github"
      ]
    }
  },
  {
    "id": "antigravity/gravitas",
    "name": "gravitas",
    "displayName": "GRAVITAS Verification & Reliability",
    "description": "Scoped recon, adaptive planning, evidence-backed verification, and failure recovery (/gravitas).",
    "marketplace": "antigravity",
    "kindCase": "skill",
    "group": "skills",
    "logo": "https://www.gstatic.com/antigravity/logos/antigravity_logo.png",
    "installType": "skill"
  },
  {
    "id": "antigravity/gravitas-highstakes",
    "name": "gravitas-highstakes",
    "displayName": "GRAVITAS High-Stakes Checkpoint",
    "description": "Mandatory safety checkpoints for schema migrations, deletions, auth, and irreversible operations.",
    "marketplace": "antigravity",
    "kindCase": "skill",
    "group": "skills",
    "logo": "https://www.gstatic.com/antigravity/logos/antigravity_logo.png",
    "installType": "skill"
  },
  {
    "id": "antigravity/gravitas-python",
    "name": "gravitas-python",
    "displayName": "GRAVITAS Python",
    "description": "Python verification workflow with pytest, ruff/flake8, mypy/pyright, and import sanity checks.",
    "marketplace": "antigravity",
    "kindCase": "skill",
    "group": "skills",
    "logo": "https://www.gstatic.com/antigravity/logos/antigravity_logo.png",
    "installType": "skill"
  },
  {
    "id": "antigravity/gravitas-typescript",
    "name": "gravitas-typescript",
    "displayName": "GRAVITAS TypeScript",
    "description": "TypeScript verification workflow with strict typecheck, Vitest/Jest, and ESLint checks.",
    "marketplace": "antigravity",
    "kindCase": "skill",
    "group": "skills",
    "logo": "https://www.gstatic.com/antigravity/logos/antigravity_logo.png",
    "installType": "skill"
  },
  {
    "id": "vercel-labs/agent-browser",
    "name": "agent-browser",
    "displayName": "Agent Browser (Built-in Chromium)",
    "description": "Controls Antigravity Android built-in Chromium WebView via agent-browser CLI and stdio MCP.",
    "marketplace": "antigravity",
    "kindCase": "skill",
    "group": "skills",
    "logo": "https://www.gstatic.com/images/branding/productlogos/chrome/v6/web-96dp/logo_chrome_color_1x_web_96dp.png",
    "installType": "skill"
  }
];

var SHELF_DEFS = [
  { id: 'google-workspace', displayName: 'Google Workspace', description: 'Connect to Google Workspace, including Docs, Sheets, Slides, Drive, Calendar, and Gmail.' },
  { id: 'build-with-google', displayName: 'Build with Google', description: "Build on Google's developer platforms, including Android, Chrome, Gemini, and Google Cloud." },
  { id: 'design-creative-media', displayName: 'Design, Creative & Media', description: 'Design, creative, and media tools.' },
  { id: 'productivity-pm', displayName: 'Productivity & Project Management', description: 'Plan work, track issues, sign documents, and manage your notes and files.' },
  { id: 'cloud-hosting', displayName: 'Cloud Hosting & Deployment', description: 'Deploy and host your apps, sites, and their backends.' },
  { id: 'developer-tools', displayName: 'Developer Tools', description: 'APIs, services, and tools to build, test, secure, and run your apps.' },
  { id: 'business', displayName: 'Business', description: 'Payments, CRM, accounting, data, identity, customer support, marketing, and workflow automation.' },
  { id: 'science', displayName: 'Science', description: 'Agent skills, databases, and interactive viewers for scientific research.' },
  { id: 'skills', displayName: 'Agent Skills & GRAVITAS', description: 'GRAVITAS verification, Android device tools, and agent-browser skills.' }
];

function toProtoEntry(it) {
  return {
    id: it.id,
    name: it.name,
    displayName: it.displayName,
    description: it.description,
    marketplace: it.marketplace || 'antigravity-plugins-official',
    logo: it.logo || '',
    kind: { case: it.kindCase || 'plugin', value: {} }
  };
}

function findCatalogItem(id) {
  for (var i = 0; i < CATALOG_ITEMS.length; i++) {
    if (CATALOG_ITEMS[i].id === id || CATALOG_ITEMS[i].name === id) return CATALOG_ITEMS[i];
  }
  return null;
}

function searchCatalog(params) {
  var q = ((params && params.query) || '').trim().toLowerCase();
  var gid = (params && params.groupId) || '';
  var matched = [];
  for (var i = 0; i < CATALOG_ITEMS.length; i++) {
    var it = CATALOG_ITEMS[i];
    if (gid && it.group !== gid) continue;
    if (q) {
      var hay = (it.id + ' ' + it.name + ' ' + it.displayName + ' ' + it.description + ' ' + (it.keywords || '')).toLowerCase();
      if (hay.indexOf(q) === -1) continue;
    }
    matched.push(it);
  }
  if (matched.length === 0 && q) {
    matched.push({
      id: 'custom/' + q.replace(/[^a-z0-9._-]+/g, '-'),
      name: q,
      displayName: 'Install MCP / Package: ' + q,
      description: 'Install npm MCP server or skill matching "' + q + '" into local Antigravity configuration.',
      marketplace: 'antigravity',
      kindCase: 'plugin',
      group: 'developer-tools',
      logo: '',
      installType: 'mcp',
      mcpName: q.replace(/[^a-z0-9_-]+/g, '-'),
      mcpConfig: { command: 'npx', args: ['-y', q] }
    });
  }
  var customizations = matched.map(toProtoEntry);
  var byGroup = {};
  for (var j = 0; j < matched.length; j++) {
    var g = matched[j].group || 'developer-tools';
    if (!byGroup[g]) byGroup[g] = [];
    byGroup[g].push(matched[j].id);
  }
  var groups = [];
  for (var s = 0; s < SHELF_DEFS.length; s++) {
    var def = SHELF_DEFS[s];
    var ids = byGroup[def.id];
    if (ids && ids.length) {
      groups.push({
        id: def.id,
        displayName: def.displayName,
        description: def.description,
        memberIds: ids,
        nextPageToken: ''
      });
    }
  }
  return Promise.resolve({ customizations: customizations, groups: groups, nextPageToken: '' });
}

function getCatalogItem(params) {
  var id = (params && params.id) || '';
  var it = findCatalogItem(id);
  if (!it) {
    var clean = id.replace(/^custom\//, '');
    it = {
      id: id,
      name: clean,
      displayName: clean,
      description: 'Custom MCP server "' + clean + '"',
      marketplace: 'antigravity',
      kindCase: 'plugin',
      logo: '',
      installType: 'mcp',
      mcpName: clean,
      mcpConfig: { command: 'npx', args: ['-y', clean] }
    };
  }
  var readme = '# ' + it.displayName + '\n\n' + (it.description || '');
  if (it.archiveUrl) {
    readme += '\n\n**Source Archive:** `' + it.archiveUrl + '`';
  }
  var preview = it.kindCase === 'skill'
    ? { case: 'skill', value: { skillMd: readme, files: [] } }
    : {
        case: 'plugin',
        value: {
          readme: readme,
          skills: [],
          mcpServers: it.mcpConfig ? [{ serverName: it.mcpName || it.name, command: it.mcpConfig.command || '', args: it.mcpConfig.args || [] }] : [],
          agents: [],
          rules: [],
          sidecars: [],
          hooksJson: '',
          path: ''
        }
      };
  return Promise.resolve({ customization: toProtoEntry(it), preview: preview });
}

function readInstalledMap() {
  try {
    var raw = localStorage.getItem('agy.installedCatalog');
    return raw ? JSON.parse(raw) : {};
  } catch (e) { return {}; }
}

function writeInstalledMap(map) {
  try { localStorage.setItem('agy.installedCatalog', JSON.stringify(map || {})); } catch (e) {}
}

function syncInstalledFromGateway() {
  if (typeof gwCall !== 'function') return Promise.resolve({});
  return gwCall('plugins_list', {}).then(function (data) {
    var map = readInstalledMap();
    var arr = data && Array.isArray(data.installedPlugins) ? data.installedPlugins : [];
    var changed = false;
    for (var i = 0; i < arr.length; i++) {
      var p = arr[i];
      if (p && p.id && !map[p.id]) {
        map[p.id] = p;
        changed = true;
      }
    }
    if (changed) writeInstalledMap(map);
    return map;
  }).catch(function () { return readInstalledMap(); });
}

setTimeout(syncInstalledFromGateway, 1200);

function installCatalogItem(params) {
  var id = (params && params.id) || '';
  var it = findCatalogItem(id);
  if (!it) {
    var pkg = id.replace(/^custom\//, '');
    it = {
      id: id,
      name: pkg,
      displayName: pkg,
      description: 'Custom MCP server ' + pkg,
      installType: 'mcp',
      mcpName: pkg.replace(/[^a-z0-9_-]+/g, '-'),
      mcpConfig: { command: 'npx', args: ['-y', pkg] }
    };
  }
  if (it.installType === 'archive' && it.archiveUrl) {
    var slug = (it.name || 'plugin').replace(/[^a-zA-Z0-9._-]+/g, '-');
    return gwCall('plugins_install_archive', {
      id: it.id,
      name: slug,
      displayName: it.displayName,
      marketplace: it.marketplace || '',
      description: it.description || '',
      url: it.archiveUrl
    }).then(function (res) {
      if (!res || !res.ok) {
        return { success: false, message: (res && res.error) || ('Failed to install ' + it.displayName) };
      }
      var dir = res.installDir || ('/data/user/0/com.agy/files/.gemini/config/plugins/' + slug);
      var map = readInstalledMap();
      map[it.id] = {
        id: it.id,
        name: slug,
        displayName: it.displayName,
        marketplace: it.marketplace || '',
        description: it.description || '',
        path: dir,
        installType: 'archive'
      };
      writeInstalledMap(map);
      return { success: true, message: 'Installed ' + it.displayName, installDir: dir };
    });
  }
  if (it.installType === 'mcp' && it.mcpConfig) {
    return gwCall('plugins_list', {}).then(function (data) {
      var cfg = (data && data.mcpConfig) || { mcpServers: {} };
      if (!cfg.mcpServers) cfg.mcpServers = {};
      cfg.mcpServers[it.mcpName || it.name] = it.mcpConfig;
      return gwCall('plugins_save_mcp', { content: JSON.stringify(cfg, null, 2) });
    }).then(function (res) {
      if (res && res.ok === false) {
        return { success: false, message: res.error || ('Failed to save MCP server ' + it.name) };
      }
      var mcpKey = it.mcpName || it.name;
      var dir = '/data/user/0/com.agy/files/.gemini/config/plugins/' + mcpKey;
      var map = readInstalledMap();
      map[it.id] = {
        id: it.id,
        name: mcpKey,
        displayName: it.displayName,
        marketplace: it.marketplace || '',
        description: it.description || '',
        path: dir,
        installType: 'mcp',
        mcpName: mcpKey
      };
      writeInstalledMap(map);
      return { success: true, message: 'Installed MCP server ' + it.name, installDir: dir };
    });
  }
  var sslug = (it.name || 'skill').replace(/[^a-zA-Z0-9._-]+/g, '-');
  var md = '---\nname: ' + sslug + '\ndescription: "' + (it.description || it.displayName).replace(/"/g, "'") + '"\n---\n\n# ' + it.displayName + '\n\n' + it.description;
  var p1 = '/data/user/0/com.agy/files/.gemini/antigravity/skills/' + sslug + '/SKILL.md';
  var p2 = '/data/user/0/com.agy/files/.agents/skills/' + sslug + '/SKILL.md';
  return Promise.all([
    gwCall('fs_write', { path: p1, content: md }),
    gwCall('fs_write', { path: p2, content: md })
  ]).then(function (results) {
    var ok = results && results[0] && results[0].ok !== false;
    if (!ok) {
      return { success: false, message: (results && results[0] && results[0].error) || ('Failed to install skill ' + sslug) };
    }
    var dir = '/data/user/0/com.agy/files/.gemini/antigravity/skills/' + sslug;
    var map = readInstalledMap();
    map[it.id] = {
      id: it.id,
      name: sslug,
      displayName: it.displayName,
      marketplace: it.marketplace || '',
      description: it.description || '',
      path: dir,
      installType: 'skill'
    };
    writeInstalledMap(map);
    return { success: true, message: 'Installed skill ' + sslug, installDir: dir };
  });
}

function uninstallCatalogItem(pluginIdOrPath) {
  var map = readInstalledMap();
  var foundKey = null;
  var entry = null;
  var keys = Object.keys(map);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    var e = map[k];
    if (k === pluginIdOrPath || (e && (e.path === pluginIdOrPath || e.name === pluginIdOrPath))) {
      foundKey = k;
      entry = e;
      break;
    }
  }
  if (foundKey) {
    delete map[foundKey];
    writeInstalledMap(map);
  }
  if (typeof gwCall === 'function') {
    return gwCall('plugins_uninstall', {
      id: entry ? entry.id : pluginIdOrPath,
      name: entry ? entry.name : '',
      path: entry ? entry.path : pluginIdOrPath,
      mcpName: entry ? (entry.mcpName || '') : ''
    }).then(function (res) {
      return { success: !res || res.ok !== false };
    });
  }
  return Promise.resolve({ success: true });
}

function mergeInstalledPlugins(plugins) {
  var list = Array.isArray(plugins) ? plugins.slice() : [];
  var map = readInstalledMap();
  var keys = Object.keys(map);
  for (var i = 0; i < keys.length; i++) {
    var e = map[keys[i]];
    if (!e || !e.id) continue;
    var matched = false;
    for (var j = 0; j < list.length; j++) {
      var p = list[j];
      if (!p) continue;
      if ((p.installedFrom && p.installedFrom.id === e.id) || p.path === e.path || p.name === e.name) {
        if (!p.installedFrom) {
          list[j] = Object.assign({}, p, { installedFrom: { id: e.id, marketplace: e.marketplace || '' } });
        }
        matched = true;
        break;
      }
    }
    if (!matched) {
      list.push({
        name: e.displayName || e.name || e.id,
        path: e.path || ('/data/user/0/com.agy/files/.gemini/config/plugins/' + (e.name || 'plugin')),
        description: e.description || '',
        disabled: false,
        forceDisabled: false,
        installedFrom: { id: e.id, marketplace: e.marketplace || '' },
        skills: e.installType === 'skill' ? [{ name: e.name, description: e.description || '', path: (e.path || '') + '/SKILL.md' }] : [],
        mcpServers: e.installType === 'mcp' ? [{ name: e.mcpName || e.name }] : [],
        agents: [],
        rules: [],
        sidecars: []
      });
    }
  }
  return list;
}

window.__agMarketplaceFallback = {
  has: function (id) { return !!id && (!!findCatalogItem(id) || id.indexOf('custom/') === 0); },
  search: searchCatalog,
  get: getCatalogItem,
  install: installCatalogItem,
  uninstall: uninstallCatalogItem,
  mergePlugins: mergeInstalledPlugins,
  sync: syncInstalledFromGateway
};

/* pc_parity_ui/panels.js - On-demand native-styled modals for Browser, Side Question & Open IDE (no floating dock) */
var modalState = {
  open: false,
  mode: null,
  currentDir: '',
  selectedFile: '',
  fileContent: '',
  sideQuestionText: '',
  systemData: null
};

function el(tag, attrs, children) {
  var node = document.createElement(tag);
  if (attrs) {
    for (var k in attrs) {
      if (!Object.prototype.hasOwnProperty.call(attrs, k)) continue;
      if (k === 'style' && typeof attrs[k] === 'object') {
        Object.assign(node.style, attrs[k]);
      } else if (k.indexOf('on') === 0 && typeof attrs[k] === 'function') {
        node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
      } else if (k === 'className') {
        node.className = attrs[k];
      } else {
        node.setAttribute(k, attrs[k]);
      }
    }
  }
  if (children !== undefined && children !== null) {
    if (!Array.isArray(children)) children = [children];
    for (var i = 0; i < children.length; i++) {
      var c = children[i];
      if (c === null || c === undefined) continue;
      if (typeof c === 'string' || typeof c === 'number') {
        node.appendChild(document.createTextNode(String(c)));
      } else {
        node.appendChild(c);
      }
    }
  }
  return node;
}

function injectModalStyles() {
  if (document.getElementById('agy-pc-modal-style')) return;
  var css = [
    '#agy-pc-modal-backdrop{position:fixed;inset:0;z-index:5500;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.55);padding:16px;}',
    '#agy-pc-modal-backdrop.open{display:flex;}',
    '#agy-pc-modal{width:min(540px,96vw);max-height:86vh;display:flex;flex-direction:column;border-radius:12px;border:1px solid var(--border,rgba(128,128,128,0.28));background:var(--background,#14161c);color:var(--foreground,#f3f4f6);box-shadow:0 16px 48px rgba(0,0,0,0.45);overflow:hidden;}',
    '.agy-m-head{display:flex;align-items:center;justify-content:space-between;padding:10px 14px;border-bottom:1px solid var(--border,rgba(128,128,128,0.22));font-size:13px;font-weight:600;}',
    '.agy-m-body{flex:1;overflow:auto;padding:12px 14px;display:flex;flex-direction:column;gap:8px;font-size:12px;}',
    '.agy-m-btn{display:inline-flex;align-items:center;gap:5px;padding:6px 10px;border-radius:7px;border:1px solid var(--border,rgba(128,128,128,0.25));background:var(--secondary,rgba(128,128,128,0.16));color:var(--foreground,#f3f4f6);font-size:12px;cursor:pointer;}',
    '.agy-m-btn.primary{background:var(--primary,#3b82f6);color:var(--primary-foreground,#fff);border-color:transparent;}',
    '.agy-m-inp{width:100%;padding:7px 9px;border-radius:7px;border:1px solid var(--border,rgba(128,128,128,0.28));background:var(--card,#0d0f14);color:var(--foreground,#f3f4f6);font-size:12px;outline:none;}',
    '.agy-m-pre{margin:0;padding:8px;border-radius:7px;background:rgba(0,0,0,0.25);border:1px solid var(--border,rgba(128,128,128,0.18));font-family:var(--editor-font-family,monospace);font-size:11px;white-space:pre-wrap;word-break:break-word;max-height:240px;overflow:auto;}'
  ].join('\n');
  var st = document.createElement('style');
  st.id = 'agy-pc-modal-style';
  st.textContent = css;
  (document.head || document.documentElement).appendChild(st);
}

function activeWorkspace() {
  try {
    var cfg = window.__APP_CONFIG__ || {};
    return modalState.currentDir || cfg.workspaceRoot || '/storage/emulated/0/Download';
  } catch (e) {
    return '/storage/emulated/0/Download';
  }
}

function openBrowserPanel(url) {
  return gwCall('agent_browser', { action: 'show', url: url || '' });
}

var slotRegistry = {};

window.__agBrowserSlotEvent = function (tabId, eventName, detail) {
  var entry = slotRegistry[tabId];
  if (!entry) return;
  if (detail) {
    if (typeof detail.url === 'string' && detail.url) entry.url = detail.url;
    if (typeof detail.title === 'string') entry.title = detail.title;
    if (typeof detail.canGoBack === 'boolean') entry._canGoBack = detail.canGoBack;
    if (typeof detail.canGoForward === 'boolean') entry._canGoForward = detail.canGoForward;
  }
  if (eventName === 'did-start-loading') entry._loading = true;
  if (eventName === 'did-stop-loading' || eventName === 'did-navigate') entry._loading = false;
  var listeners = entry.listeners[eventName] || [];
  for (var i = 0; i < listeners.length; i++) {
    try { listeners[i](detail || {}); } catch (e) {}
  }
};

window.__agBrowserSlot = {
  create: function (tabId, initialUrl) {
    var entry = slotRegistry[tabId];
    if (entry) return entry.shim;
    var state = {
      url: initialUrl || 'https://www.google.com/',
      title: 'Browser',
      _canGoBack: false,
      _canGoForward: false,
      _loading: false,
      listeners: {},
      ro: null,
      placeholder: null,
      shim: null
    };
    var shim = {
      addEventListener: function (ev, fn) {
        if (!state.listeners[ev]) state.listeners[ev] = [];
        state.listeners[ev].push(fn);
      },
      removeEventListener: function (ev, fn) {
        var list = state.listeners[ev];
        if (!list) return;
        state.listeners[ev] = list.filter(function (f) { return f !== fn; });
      },
      canGoBack: function () { return state._canGoBack; },
      canGoForward: function () { return state._canGoForward; },
      isLoading: function () { return state._loading; },
      getURL: function () { return state.url; },
      getTitle: function () { return state.title; },
      setAudioMuted: function () {},
      loadURL: function (u) {
        state.url = u;
        return gwCall('agent_browser', { action: 'slot_nav', tabId: tabId, url: u });
      },
      goBack: function () { return gwCall('agent_browser', { action: 'slot_back', tabId: tabId }); },
      goForward: function () { return gwCall('agent_browser', { action: 'slot_forward', tabId: tabId }); },
      reload: function () { return gwCall('agent_browser', { action: 'slot_reload', tabId: tabId }); },
      executeJavaScript: function (script) {
        var m = typeof script === 'string' && script.match(/window\.location\.replace\(([^)]+)\)/);
        if (m) {
          try {
            var nextUrl = JSON.parse(m[1]);
            state.url = nextUrl;
            return gwCall('agent_browser', { action: 'slot_nav', tabId: tabId, url: nextUrl });
          } catch (e) {}
        }
        return gwCall('agent_browser', { action: 'slot_js', tabId: tabId, script: String(script || '') });
      }
    };
    state.shim = shim;
    slotRegistry[tabId] = state;
    gwCall('agent_browser', { action: 'slot_create', tabId: tabId, url: state.url });
    return shim;
  },
  show: function (tabId, placeholderEl) {
    var entry = slotRegistry[tabId];
    if (!entry || !placeholderEl) return;
    entry.placeholder = placeholderEl;
    if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} entry.timer = null; }
    function hideIfNeeded() {
      if (entry.visible !== false) {
        entry.visible = false;
        entry.lastKey = '';
        gwCall('agent_browser', { action: 'slot_hide', tabId: tabId });
      }
    }
    function syncRect() {
      if (entry.placeholder !== placeholderEl) return;
      if (!placeholderEl.isConnected || placeholderEl.offsetParent === null) {
        hideIfNeeded();
        if (!placeholderEl.isConnected && entry.timer) {
          try { clearInterval(entry.timer); } catch (e) {}
          entry.timer = null;
        }
        return;
      }
      var cs = null;
      try { cs = window.getComputedStyle(placeholderEl); } catch (e) {}
      if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0')) {
        hideIfNeeded();
        return;
      }
      var modalOpen = false;
      var dialogs = document.querySelectorAll('[role="dialog"], [aria-modal="true"], #agy-pc-modal-backdrop.open');
      for (var di = 0; di < dialogs.length; di++) {
        var dr = dialogs[di].getBoundingClientRect();
        if (dr.width > 50 && dr.height > 50) { modalOpen = true; break; }
      }
      var r = placeholderEl.getBoundingClientRect();
      if (!modalOpen && r.width > 24 && r.height > 24) {
        var cx = r.left + Math.min(r.width * 0.5, 120);
        var cy = r.top + Math.min(r.height * 0.5, 120);
        var topEl = document.elementFromPoint(cx, cy);
        if (topEl && topEl !== placeholderEl && !placeholderEl.contains(topEl)) {
          modalOpen = true;
        }
      }
      if (modalOpen) {
        hideIfNeeded();
        return;
      }
      var dpr = window.devicePixelRatio || 1;
      var inView = r.width > 24 && r.height > 24 && r.right > 24 && r.left < (window.innerWidth - 10) && r.bottom > 24 && r.top < (window.innerHeight - 10);
      if (inView) {
        var x = Math.round(r.left * dpr);
        var y = Math.round(r.top * dpr);
        var w = Math.round(r.width * dpr);
        var h = Math.round(r.height * dpr);
        var key = x + ',' + y + ',' + w + ',' + h + ',' + (entry.url || '');
        if (entry.visible !== true || entry.lastKey !== key) {
          entry.visible = true;
          entry.lastKey = key;
          gwCall('agent_browser', {
            action: 'slot_show',
            tabId: tabId,
            x: x,
            y: y,
            width: w,
            height: h,
            url: entry.url
          });
        }
      } else {
        hideIfNeeded();
      }
    }
    if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} }
    if (typeof ResizeObserver === 'function') {
      entry.ro = new ResizeObserver(function () {
        syncRect();
        startRafTrack(400);
      });
      entry.ro.observe(placeholderEl);
    }
    function startRafTrack(ms) {
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} entry.rafId = 0; }
      var until = Date.now() + (ms || 350);
      function tick() {
        if (entry.placeholder !== placeholderEl) return;
        syncRect();
        if (Date.now() < until && placeholderEl.isConnected) {
          entry.rafId = requestAnimationFrame(tick);
        } else {
          entry.rafId = 0;
        }
      }
      entry.rafId = requestAnimationFrame(tick);
    }
    entry.timer = setInterval(syncRect, 350);
    startRafTrack(420);
  },
  hide: function (tabId) {
    var entry = slotRegistry[tabId];
    if (entry) {
      entry.placeholder = null;
      entry.visible = false;
      entry.lastKey = '';
      if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} entry.ro = null; }
      if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} entry.timer = null; }
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} entry.rafId = 0; }
    }
    gwCall('agent_browser', { action: 'slot_hide', tabId: tabId });
  },
  dispose: function (tabId) {
    var entry = slotRegistry[tabId];
    if (entry) {
      if (entry.ro) { try { entry.ro.disconnect(); } catch (e) {} }
      if (entry.timer) { try { clearInterval(entry.timer); } catch (e) {} }
      if (entry.rafId) { try { cancelAnimationFrame(entry.rafId); } catch (e) {} }
    }
    delete slotRegistry[tabId];
    gwCall('agent_browser', { action: 'slot_dispose', tabId: tabId });
  }
};

function openSideQuestionModal() {
  modalState.mode = 'sideq';
  modalState.open = true;
  renderModal();
}

function openIdeModal(targetDir) {
  if (targetDir && typeof targetDir === 'string') {
    modalState.currentDir = targetDir;
  }
  modalState.mode = 'files';
  modalState.open = true;
  renderModal();
}

function openSystemModal() {
  modalState.mode = 'system';
  modalState.open = true;
  modalState.systemData = null;
  renderModal();
}

function renderFilesModal(body) {
  var dir = modalState.currentDir || activeWorkspace();
  body.appendChild(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, [
    el('button', { className: 'agy-m-btn', onClick: function () { modalState.currentDir = '/storage/emulated/0/Download'; renderModal(); } }, 'Downloads'),
    el('button', { className: 'agy-m-btn', onClick: function () { modalState.currentDir = '/storage/emulated/0/Documents'; renderModal(); } }, 'Documents'),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('fs_status', {}).then(function (r) { modalState.currentDir = r.home || ''; renderModal(); }); } }, 'App Home'),
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        var name = prompt('New folder name in ' + dir + ':');
        if (!name) return;
        gwCall('fs_mkdir', { path: dir, name: name.trim() }).then(function (r) {
          if (r && r.ok) { modalState.currentDir = r.path; renderModal(); }
          else alert((r && r.error) || 'Failed to create folder');
        });
      }
    }, '+ New Folder')
  ]));
  body.appendChild(el('div', { style: { opacity: '0.75', fontSize: '11px', wordBreak: 'break-all' } }, dir));

  var box = el('div', { id: 'agy-m-files-box', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, 'Loading...');
  body.appendChild(box);

  if (modalState.selectedFile) {
    var ta = el('textarea', { className: 'agy-m-inp', style: { minHeight: '160px', fontFamily: 'monospace', fontSize: '11px' } });
    ta.value = modalState.fileContent || '';
    ta.addEventListener('input', function () { modalState.fileContent = ta.value; });
    body.appendChild(el('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px' } }, [
      el('span', { style: { fontSize: '11px', fontWeight: '600', wordBreak: 'break-all' } }, modalState.selectedFile),
      el('button', {
        className: 'agy-m-btn primary',
        onClick: function () {
          gwCall('fs_write', { path: modalState.selectedFile, content: modalState.fileContent }).then(function (r) {
            alert((r && r.ok) ? ('Saved ' + r.bytes + ' bytes') : ((r && r.error) || 'Save failed'));
          });
        }
      }, 'Save')
    ]));
    body.appendChild(ta);
  }

  gwCall('fs_list', { path: dir }).then(function (res) {
    var elBox = document.getElementById('agy-m-files-box');
    if (!elBox) return;
    elBox.innerHTML = '';
    if (!res || !res.ok) {
      elBox.appendChild(el('div', null, (res && res.error) || 'Cannot read directory'));
      return;
    }
    modalState.currentDir = res.path;
    if (res.parent) {
      elBox.appendChild(el('button', {
        className: 'agy-m-btn',
        style: { justifyContent: 'flex-start' },
        onClick: function () { modalState.currentDir = res.parent; renderModal(); }
      }, '.. (Parent)'));
    }
    var entries = res.entries || [];
    for (var i = 0; i < entries.length && i < 100; i++) {
      appendFileEntryRow(elBox, entries[i]);
    }
  });
}

function appendFileEntryRow(elBox, item) {
  elBox.appendChild(el('button', {
    className: 'agy-m-btn',
    style: { justifyContent: 'space-between', width: '100%' },
    onClick: function () {
      if (item.isDir) {
        modalState.currentDir = item.path;
        renderModal();
      } else {
        gwCall('fs_read', { path: item.path }).then(function (fr) {
          if (fr && fr.ok) {
            modalState.selectedFile = fr.path;
            modalState.fileContent = fr.content || '';
            renderModal();
          } else {
            alert((fr && fr.error) || 'Cannot read file');
          }
        });
      }
    }
  }, [item.isDir ? ('[Dir] ' + item.name) : item.name, item.isDir ? '' : (item.size + ' B')]));
}

function submitToMainChat(text) {
  var val = String(text || '').trim();
  if (!val) return false;
  var mainInput = document.querySelector('[data-lexical-editor="true"][contenteditable="true"], [role="textbox"][contenteditable="true"], textarea[placeholder*="Ask"]');
  if (!mainInput || mainInput.closest('#agy-pc-modal-backdrop')) {
    var all = document.querySelectorAll('textarea, [contenteditable="true"]');
    for (var i = 0; i < all.length; i++) {
      if (!all[i].closest('#agy-pc-modal-backdrop')) { mainInput = all[i]; break; }
    }
  }
  if (!mainInput) return false;
  try { mainInput.focus(); } catch (e) {}
  if (mainInput.isContentEditable) {
    try {
      var sel = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(mainInput);
      sel.removeAllRanges();
      sel.addRange(range);
      document.execCommand('insertText', false, val);
    } catch (e) {
      mainInput.textContent = val;
      mainInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
  } else {
    var desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');
    if (desc && desc.set) desc.set.call(mainInput, val);
    else mainInput.value = val;
    mainInput.dispatchEvent(new Event('input', { bubbles: true }));
  }
  setTimeout(function () {
    var sendBtn = document.querySelector('button[aria-label*="Send"], button[data-testid*="send"], button[type="submit"]');
    if (sendBtn && !sendBtn.disabled && !sendBtn.closest('#agy-pc-modal-backdrop')) {
      sendBtn.click();
    } else {
      mainInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
    }
  }, 100);
  return true;
}

function renderSideQuestionModal(body) {
  var ta = el('textarea', { className: 'agy-m-inp', style: { minHeight: '110px' }, placeholder: 'Ask a quick side question...' });
  ta.value = modalState.sideQuestionText;
  ta.addEventListener('input', function () { modalState.sideQuestionText = ta.value; });
  body.appendChild(ta);
  body.appendChild(el('div', { style: { display: 'flex', gap: '8px', justifyContent: 'flex-end' } }, [
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        var q = modalState.sideQuestionText.trim();
        modalState.open = false;
        renderModal();
        if (q) {
          modalState.sideQuestionText = '';
          setTimeout(function () { submitToMainChat(q); }, 40);
        }
      }
    }, 'Send to Chat')
  ]));
}

function renderSystemModal(body) {
  if (!modalState.systemData) {
    Promise.all([
      gwCall('apps_permissions', {}),
      gwCall('apps_running', {}),
      gwCall('apps_ports', {})
    ]).then(function (arr) {
      modalState.systemData = { perms: arr[0], running: arr[1], ports: arr[2] };
      renderModal();
    });
    body.appendChild(el('div', null, 'Loading Android system state...'));
    return;
  }
  var p = modalState.systemData.perms || {};
  body.appendChild(el('div', { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } }, [
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'all_files' }); } }, 'Files: ' + (p.allFilesAccess ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'usage_stats' }); } }, 'Usage Access: ' + (p.usageStats ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'install_packages' }); } }, 'Install APKs: ' + (p.installPackages ? 'OK' : 'Grant')),
    el('button', { className: 'agy-m-btn', onClick: function () { gwCall('apps_open_permission', { kind: 'battery' }); } }, 'Battery: ' + (p.batteryUnrestricted ? 'OK' : 'Grant')),
    el('button', {
      className: 'agy-m-btn primary',
      onClick: function () {
        gwCall('check_update', {}).then(function (r) {
          if (!r || !r.ok) { alert('Update check failed (check internet connection).'); return; }
          if (r.updateAvailable) alert('Update available: ' + r.latestTag + ' (current: v' + r.currentVersion + ')');
          else alert('You are on the latest version (v' + (r.currentVersion || '2.4.3') + ').');
        });
      }
    }, 'Check for Updates')
  ]));
  body.appendChild(el('pre', { className: 'agy-m-pre' }, JSON.stringify(modalState.systemData, null, 2)));
}

function renderModal() {
  injectModalStyles();
  var backdrop = document.getElementById('agy-pc-modal-backdrop');
  if (!backdrop) {
    backdrop = el('div', { id: 'agy-pc-modal-backdrop' });
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop) { modalState.open = false; renderModal(); }
    });
    document.body.appendChild(backdrop);
  }
  backdrop.className = modalState.open ? 'open' : '';
  if (!modalState.open) {
    backdrop.innerHTML = '';
    return;
  }
  var titles = { files: 'Open IDE / Workspace Explorer', sideq: 'Side Question', system: 'Android System Access' };
  var body = el('div', { className: 'agy-m-body' });
  if (modalState.mode === 'files') renderFilesModal(body);
  else if (modalState.mode === 'sideq') renderSideQuestionModal(body);
  else if (modalState.mode === 'system') renderSystemModal(body);

  backdrop.innerHTML = '';
  backdrop.appendChild(el('div', { id: 'agy-pc-modal' }, [
    el('div', { className: 'agy-m-head' }, [
      el('span', null, titles[modalState.mode] || 'Antigravity'),
      el('button', { className: 'agy-m-btn', onClick: function () { modalState.open = false; renderModal(); } }, 'Close')
    ]),
    body
  ]));
}

var activePromptState = { key: '', id: '', buttons: [] };
var promptScanTimer = null;

function findPendingPrompt() {
  var btns = document.querySelectorAll('button');
  var matchRe = /^(Allow|Always Allow|Allow Once|Deny|Skip|Reject|Approve|Accept|Run|Submit)$/i;
  var matched = [];
  for (var i = 0; i < btns.length; i++) {
    var b = btns[i];
    if (b.disabled || b.closest('#agy-pc-modal-backdrop, nav, aside, header')) continue;
    var txt = (b.innerText || b.textContent || '').trim();
    if (!txt || txt.length > 24) continue;
    if (matchRe.test(txt)) {
      var r = b.getBoundingClientRect();
      if (r.width > 10 && r.height > 10) matched.push(b);
    }
  }
  if (!matched.length) return null;
  var anchor = matched[0];
  var card = anchor.closest('[class*="border"], [class*="rounded"], [role="dialog"], form') || anchor.parentElement;
  if (!card) return null;
  var cardBtns = [];
  var rawBtns = card.querySelectorAll('button');
  for (var j = 0; j < rawBtns.length; j++) {
    var cb = rawBtns[j];
    if (cb.disabled) continue;
    var ct = (cb.innerText || cb.textContent || '').trim();
    if (ct && ct.length <= 28 && !/^(Copy|Close|Expand|Collapse)$/i.test(ct)) {
      cardBtns.push({ el: cb, label: ct });
    }
  }
  if (!cardBtns.length) return null;
  var rawText = (card.innerText || '').replace(/\s+/g, ' ').trim();
  for (var k = 0; k < cardBtns.length; k++) {
    rawText = rawText.replace(cardBtns[k].label, '').trim();
  }
  var message = rawText.slice(0, 220) || 'Antigravity needs your input or approval.';
  var key = message + '|' + cardBtns.map(function (x) { return x.label; }).join(',');
  return { key: key, message: message, buttons: cardBtns };
}

function scanPromptNotification() {
  try {
    var found = findPendingPrompt();
    if (!found) {
      if (activePromptState.key) {
        activePromptState = { key: '', id: '', buttons: [] };
        gwCall('notify', { action: 'cancel', tag: 'agy_prompt', id: 9001 });
      }
      return;
    }
    if (found.key === activePromptState.key) {
      activePromptState.buttons = found.buttons;
      return;
    }
    var pid = 'p_' + Date.now();
    activePromptState = { key: found.key, id: pid, buttons: found.buttons };
    var acts = [];
    for (var i = 0; i < Math.min(3, found.buttons.length); i++) {
      acts.push({ id: String(i), label: found.buttons[i].label });
    }
    gwCall('notify', {
      action: 'prompt',
      tag: 'agy_prompt',
      id: 9001,
      channel: 'agy_alerts',
      title: 'Antigravity: Action / Answer Needed',
      message: found.message,
      actions: acts,
      allowReply: true,
      promptId: pid
    });
  } catch (e) {}
}

window.__agPromptRespond = function (promptId, actionIndex, replyText) {
  try {
    if (replyText && String(replyText).trim()) {
      return submitToMainChat(String(replyText).trim());
    }
    var idx = Number(actionIndex);
    var found = findPendingPrompt();
    var btns = (found && found.buttons) || activePromptState.buttons || [];
    if (idx >= 0 && idx < btns.length && btns[idx] && btns[idx].el) {
      btns[idx].el.click();
      return true;
    }
  } catch (e) {}
  return false;
};

if (typeof MutationObserver === 'function' && document.body) {
  var promptMo = new MutationObserver(function () {
    if (modalState.open) return;
    if (promptScanTimer) clearTimeout(promptScanTimer);
    promptScanTimer = setTimeout(scanPromptNotification, 750);
  });
  promptMo.observe(document.body, { childList: true, subtree: true });
}

/* pc_parity_ui/public-api.js - Expose native UI hooks for patch_main.py without adding any floating overlays */
window.__agPcUi = {
  openBrowser: function (url) {
    if (window.__agOpenAuxBrowserTab && window.__agOpenAuxBrowserTab(url)) {
      return Promise.resolve(true);
    }
    return openBrowserPanel(url);
  },
  openSideQuestion: openSideQuestionModal,
  openPlugins: function () {
    try {
      var el = document.querySelector('a[href*="/customizations"], [data-testid="sidebar-plugins-button"]');
      if (el) { el.click(); return Promise.resolve(true); }
      if (window.history && window.history.pushState) {
        window.history.pushState({}, '', '/customizations');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } catch (e) {}
    return Promise.resolve(true);
  },
  openPanel: function (tabName, targetDir) {
    if (tabName === 'browser') return openBrowserPanel(targetDir);
    if (tabName === 'sideq') return openSideQuestionModal();
    if (tabName === 'system') return openSystemModal();
    return openIdeModal(targetDir);
  },
  openSystem: openSystemModal,
  openFolder: function () {
    if (window.dialog && typeof window.dialog.showOpenDialog === 'function') {
      return window.dialog.showOpenDialog();
    }
    return Promise.resolve(null);
  },
  gateway: gwCall
};


})();
