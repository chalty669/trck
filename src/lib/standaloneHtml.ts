import { Associate, EquipmentItem } from '../types';
import { ASSOC_KEY, STORAGE_KEY } from './storage';

/**
 * Generates a complete, standalone single-file HTML version of Equipment Tracker
 * that runs locally in any modern browser (with camera QR/barcode scanning,
 * 12-hour overdue alerts, permanent reservations, and localStorage persistence).
 */
export function buildStandaloneHtml(options?: {
  equipment?: EquipmentItem[];
  associates?: Associate[];
}): string {
  const safeSerialize = (value: unknown) =>
    JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');

  const seedEqJson = options?.equipment ? safeSerialize(options.equipment) : 'null';
  const seedAssocJson = options?.associates ? safeSerialize(options.associates) : 'null';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Equipment Tracker</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://unpkg.com/lucide@0.474.0/dist/umd/lucide.min.js"></script>
  <style>
    :root { --blue:#0053e2; --blue-dark:#003fb0; --spark:#ffc220; --green:#16a34a; --red:#dc2626; }
    .bg-wblue { background-color: var(--blue); }
    .bg-wblue:hover { background-color: var(--blue-dark); }
    .text-wblue { color: var(--blue); }
    .border-wblue { border-color: var(--blue); }
    .bg-spark { background-color: var(--spark); }
    .tabular-nums { font-variant-numeric: tabular-nums; }
    [data-lucide] { display:inline-block; vertical-align:middle; flex-shrink:0; }

    .scanner-host { width:100%; overflow:hidden; border-radius:12px; background:#0f172a; }
    .scanner-host video { width:100% !important; height:auto !important; border-radius:12px; object-fit:cover; }
    .scanner-host img { display:none !important; }

    .nav-tab { color:#64748b; border-bottom:2px solid transparent; transition:color .15s, border-color .15s; }
    .nav-tab.active { color:#0053e2; border-bottom-color:#0053e2; }
    .nav-tab:hover:not(.active) { color:#0f172a; }

    .filter-btn { transition:all .15s; }
    .filter-btn.on { background:#ffffff; color:#0f172a; box-shadow:0 1px 2px rgba(0,0,0,.06); }
    .filter-btn:not(.on) { background:transparent; color:#475569; }
    .filter-btn:not(.on):hover { color:#0f172a; }

    #scan-flash { transition:opacity .15s ease-in; }
    #scan-flash.flash-out { transition:opacity .45s ease-out; }
    #toast { transition:opacity .25s ease; }
    #toast.hidden { opacity:0; pointer-events:none; }
  </style>
</head>
<body class="bg-slate-50 min-h-screen font-sans text-slate-900 antialiased">

<!-- HEADER -->
<header class="bg-white border-b border-slate-200 sticky top-0 z-40">
  <div class="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
    <div class="flex items-center gap-2.5 shrink-0">
      <span class="bg-wblue text-white rounded-lg w-8 h-8 flex items-center justify-center">
        <i data-lucide="package" class="w-4 h-4"></i>
      </span>
      <span class="font-bold text-base tracking-tight text-slate-900 whitespace-nowrap">Equipment Tracker</span>
    </div>

    <nav class="flex items-center gap-1 sm:gap-4 h-full">
      <button onclick="app.navigate('scan')" id="tab-scan" class="nav-tab active h-full px-3 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
        <i data-lucide="scan-line" class="w-4 h-4"></i><span>Scan</span>
      </button>
      <button onclick="app.navigate('dashboard')" id="tab-dashboard" class="nav-tab h-full px-3 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
        <i data-lucide="bar-chart-3" class="w-4 h-4"></i><span>Dashboard</span>
      </button>
      <button onclick="app.navigate('admin')" id="tab-admin" class="nav-tab h-full px-3 text-sm font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0">
        <i data-lucide="settings-2" class="w-4 h-4"></i><span>Admin</span>
      </button>
    </nav>

    <span id="header-clock" class="hidden sm:inline-block text-xs font-mono text-slate-500 tabular-nums shrink-0"></span>
  </div>
</header>

<!-- VIEW: SCAN -->
<main id="view-scan" class="max-w-xl mx-auto px-4 py-6 sm:py-10">
  <div id="scan-action-select" class="space-y-6">
    <div class="text-center space-y-1">
      <h1 class="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">Equipment Check-In &amp; Out</h1>
      <p class="text-sm text-slate-500">Choose an action to scan a device QR code and link an associate badge.</p>
    </div>

    <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <button onclick="app.startCheckout()" class="bg-wblue text-white rounded-2xl p-7 text-center shadow-sm active:scale-95 transition-transform flex flex-col items-center justify-center min-h-[176px]">
        <div class="mb-3.5 bg-white/15 rounded-2xl w-14 h-14 flex items-center justify-center">
          <i data-lucide="log-out" class="w-7 h-7"></i>
        </div>
        <div class="text-xl font-bold">Check Out</div>
        <div class="text-blue-100 text-sm mt-1">Scan device QR, then badge</div>
      </button>

      <button onclick="app.startCheckin()" class="bg-emerald-600 hover:bg-emerald-700 text-white rounded-2xl p-7 text-center shadow-sm active:scale-95 transition-transform flex flex-col items-center justify-center min-h-[176px]">
        <div class="mb-3.5 bg-white/15 rounded-2xl w-14 h-14 flex items-center justify-center">
          <i data-lucide="log-in" class="w-7 h-7"></i>
        </div>
        <div class="text-xl font-bold">Check In</div>
        <div class="text-emerald-100 text-sm mt-1">Scan returning devices</div>
      </button>
    </div>

    <button onclick="app.startManualCheckin()" class="w-full border border-dashed border-slate-300 bg-white rounded-xl py-3 px-4 text-slate-600 text-sm font-medium hover:border-blue-500 hover:text-wblue transition-colors inline-flex items-center justify-center gap-2">
      <i data-lucide="list-checks" class="w-4 h-4"></i>
      Manual Check-In (without camera)
    </button>

    <button id="scan-overdue-strip" onclick="app.navigate('dashboard')" class="hidden w-full text-left rounded-2xl border border-red-200 bg-red-50 p-4 hover:bg-red-100/70 transition-colors"></button>
  </div>

  <!-- ACTIVE SCAN FLOW -->
  <div id="scan-flow" class="hidden space-y-4">
    <div id="step-indicator" class="flex items-center justify-center gap-2"></div>

    <div id="scan-status" class="text-center px-4 py-3 rounded-xl border bg-blue-50 border-blue-200">
      <p id="scan-status-text" class="font-semibold text-sm text-wblue">Ready</p>
    </div>

    <!-- Camera Region -->
    <div id="reader-shell" class="hidden space-y-2">
      <div class="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-950">
        <div id="reader" class="scanner-host min-h-[220px]"></div>
        <div id="reader-loading" class="hidden min-h-[220px] flex flex-col items-center justify-center gap-3 p-6 text-slate-200">
          <div class="w-9 h-9 rounded-full border-2 border-blue-400 border-t-transparent animate-spin"></div>
          <p class="text-sm font-medium">Starting camera…</p>
          <p class="text-xs text-slate-400 text-center max-w-xs">Tap Allow if your browser asks for camera permission.</p>
        </div>
        <div id="reader-error" class="hidden min-h-[230px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-900 text-slate-100">
          <i data-lucide="camera-off" class="w-8 h-8 text-amber-400"></i>
          <p id="reader-error-title" class="text-sm font-bold">Camera Access Blocked</p>
          <p id="reader-error-msg" class="text-xs text-slate-300 max-w-sm leading-relaxed"></p>
          <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button type="button" onclick="app.triggerPhotoScan('main')" class="px-4 py-2.5 rounded-xl bg-wblue text-white text-xs font-bold inline-flex items-center gap-1.5">
              <i data-lucide="camera" class="w-4 h-4"></i>Snap Photo to Scan
            </button>
            <button type="button" id="reader-retry-btn" onclick="app.retryMainCamera()" class="px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-100 text-xs font-semibold">Retry Live Video</button>
            <button type="button" onclick="app.openMainManualInput()" class="px-3.5 py-2.5 rounded-xl bg-slate-800 text-slate-200 text-xs font-semibold">Type Code</button>
          </div>
        </div>
        <div id="reader-controls" class="hidden absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
          <button type="button" onclick="app.triggerPhotoScan('main')" class="px-2.5 py-1.5 rounded-lg bg-slate-900/75 text-white text-xs font-medium inline-flex items-center gap-1">
            <i data-lucide="camera" class="w-3.5 h-3.5"></i>Photo
          </button>
          <button type="button" onclick="app.flipMainCamera()" class="px-2.5 py-1.5 rounded-lg bg-slate-900/75 text-white text-xs font-medium inline-flex items-center gap-1">
            <i data-lucide="switch-camera" class="w-3.5 h-3.5"></i>Flip
          </button>
        </div>
      </div>
      <div id="photo-feedback" class="hidden rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800"></div>
      <div class="flex items-center justify-between gap-2 text-xs text-slate-500">
        <span id="reader-hint" class="truncate">Center the QR code inside the camera frame.</span>
        <div class="flex items-center gap-3 shrink-0">
          <button type="button" onclick="app.triggerPhotoScan('main')" class="text-slate-700 font-semibold hover:text-wblue whitespace-nowrap">Snap photo</button>
          <button type="button" onclick="app.toggleMainManualInput()" class="text-wblue font-semibold hover:underline whitespace-nowrap">Type code</button>
        </div>
      </div>
      <form id="main-manual-form" onsubmit="app.submitMainManualCode(event)" class="hidden flex gap-2">
        <input id="main-manual-input" type="text" placeholder="Type QR or badge code..." class="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-blue-600" />
        <button type="submit" class="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold">Submit</button>
      </form>
    </div>

    <!-- Selected Device Banner during Badge Scan -->
    <div id="co-device-preview" class="hidden flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"></div>

    <!-- Running Check-In Tally -->
    <div id="checkin-tally" class="hidden bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <div class="flex items-center justify-between">
        <h3 class="font-bold text-slate-900 text-sm flex items-center gap-2"><i data-lucide="clipboard-list" class="w-4 h-4 text-wblue"></i>Check-In List</h3>
        <span id="tally-count" class="text-xs font-semibold text-slate-500 tabular-nums">0 devices</span>
      </div>
      <div id="tally-list" class="space-y-1.5 max-h-44 overflow-y-auto"></div>
      <button onclick="app.confirmCheckin()" id="tally-confirm-btn" class="w-full bg-emerald-600 text-white rounded-xl py-3 font-bold text-sm">Check In All (0)</button>
    </div>

    <!-- Checkout Confirm Panel -->
    <div id="confirm-panel" class="hidden bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h3 class="font-bold text-slate-900 text-base flex items-center gap-2" id="confirm-title">Confirm Check-Out</h3>
      <div id="confirm-details" class="space-y-2.5 text-sm"></div>
      <div class="grid grid-cols-2 gap-3">
        <button onclick="app.confirmAction()" class="bg-wblue text-white rounded-xl py-3 font-bold text-sm inline-flex items-center justify-center gap-1.5"><i data-lucide="check" class="w-4 h-4"></i>Confirm</button>
        <button onclick="app.cancelScan()" class="bg-slate-100 text-slate-700 rounded-xl py-3 font-bold text-sm inline-flex items-center justify-center gap-1.5"><i data-lucide="x" class="w-4 h-4"></i>Cancel</button>
      </div>
    </div>

    <!-- Manual Check-In Picker -->
    <div id="manual-panel" class="hidden bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
      <div>
        <h3 class="font-bold text-slate-900 text-sm">Currently Checked-Out Devices</h3>
        <p class="text-xs text-slate-500">Tap a device to add it to the check-in list above.</p>
      </div>
      <div id="manual-device-list" class="space-y-2 max-h-64 overflow-y-auto"></div>
    </div>

    <button onclick="app.cancelScan()" class="w-full text-slate-500 text-sm font-medium py-2 hover:text-slate-900 inline-flex items-center justify-center gap-2">
      <i data-lucide="arrow-left" class="w-4 h-4"></i>Back to Main Screen
    </button>
  </div>
</main>

<!-- VIEW: DASHBOARD -->
<section id="view-dashboard" class="hidden max-w-6xl mx-auto px-4 py-6 space-y-5">
  <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3" id="stats-cards"></div>

  <div id="alerts-banner" class="hidden rounded-2xl border-2 border-red-300 bg-red-50 p-4 space-y-2">
    <div class="flex items-center gap-2 text-red-800">
      <i data-lucide="triangle-alert" class="w-5 h-5"></i>
      <span class="font-bold text-sm" id="alerts-title">Overdue Devices — Checked out &gt;12 hours</span>
    </div>
    <div id="alerts-list" class="divide-y divide-red-200/70"></div>
  </div>

  <div class="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap gap-3 items-center">
    <div class="flex items-center gap-1 p-1 rounded-xl bg-slate-100 overflow-x-auto">
      <button onclick="app.setFilter('all')" id="filter-all" class="filter-btn on px-3 py-1.5 rounded-lg text-xs font-semibold">All</button>
      <button onclick="app.setFilter('Available')" id="filter-Available" class="filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold">Available</button>
      <button onclick="app.setFilter('CheckedOut')" id="filter-CheckedOut" class="filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold">Checked Out</button>
      <button onclick="app.setFilter('Assigned')" id="filter-Assigned" class="filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold">Reserved</button>
      <button onclick="app.setFilter('Missing')" id="filter-Missing" class="filter-btn px-3 py-1.5 rounded-lg text-xs font-semibold">Missing</button>
    </div>
    <div class="flex flex-1 min-w-[200px] items-center gap-2 ml-auto">
      <input id="dash-search" type="text" oninput="app.renderDashboard()" placeholder="Search device, QR, or associate..." class="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs focus:bg-white focus:outline-none focus:border-blue-600" />
      <select id="dash-cat-filter" onchange="app.renderDashboard()" class="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white">
        <option value="all">All Types</option>
        <option value="Walkie">Walkies</option>
        <option value="Handheld">Handhelds</option>
        <option value="Printer">Printers</option>
      </select>
      <button onclick="app.renderDashboard()" class="text-xs border border-slate-200 rounded-xl px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1">
        <i data-lucide="refresh-cw" class="w-3.5 h-3.5"></i>Refresh
      </button>
    </div>
  </div>

  <div class="bg-white rounded-2xl border border-slate-200 overflow-hidden">
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead class="bg-slate-50 border-b border-slate-200 text-left text-xs font-semibold text-slate-500">
          <tr>
            <th class="px-4 py-3">Device</th>
            <th class="px-4 py-3 hidden sm:table-cell">Type</th>
            <th class="px-4 py-3">Status</th>
            <th class="px-4 py-3 hidden md:table-cell">Assigned / Holder</th>
            <th class="px-4 py-3 hidden md:table-cell">Duration</th>
            <th class="px-4 py-3 text-right">Action</th>
          </tr>
        </thead>
        <tbody id="dash-table-body" class="divide-y divide-slate-100"></tbody>
      </table>
    </div>
    <div class="px-4 py-2.5 border-t border-slate-100 bg-slate-50 text-xs text-slate-500 flex justify-between">
      <span>Auto-refreshes every 30s · 12h overdue threshold</span>
      <span id="dash-last-updated" class="font-mono tabular-nums"></span>
    </div>
  </div>
</section>

<!-- VIEW: ADMIN -->
<section id="view-admin" class="hidden max-w-6xl mx-auto px-4 py-6 space-y-6">
  <div class="grid lg:grid-cols-12 gap-6 items-start">
    <!-- Add Equipment -->
    <div class="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <h2 class="font-bold text-slate-900 flex items-center gap-2 text-base">
        <span class="bg-blue-50 text-wblue rounded-lg w-8 h-8 flex items-center justify-center"><i data-lucide="plus" class="w-4 h-4"></i></span>
        Add Equipment
      </h2>
      <div class="space-y-3.5">
        <div>
          <label class="text-xs font-semibold text-slate-600 block mb-1">Device Name</label>
          <input id="add-name" type="text" placeholder="e.g. Walkie Talkie #5" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-blue-600" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600 block mb-1">Category</label>
          <select id="add-category" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm bg-white">
            <option value="Walkie">Walkie Talkie</option>
            <option value="Handheld">Handheld</option>
            <option value="Printer">Printer</option>
          </select>
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600 block mb-1">QR Code Value</label>
          <div class="flex gap-2">
            <input id="add-qr" type="text" placeholder="e.g. EQ-WT-005" class="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-blue-600" />
            <button type="button" onclick="app.toggleAdminScanner()" title="Scan QR with camera" class="bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 hover:bg-blue-50 hover:border-blue-300">
              <i data-lucide="camera" class="w-4 h-4"></i>
            </button>
          </div>
          <div class="flex items-center justify-between mt-1">
            <p class="text-xs text-slate-400">Must match the QR sticker on the device.</p>
            <button type="button" onclick="app.triggerPhotoScan('admin_qr')" class="text-xs font-semibold text-wblue hover:underline">Snap photo</button>
          </div>
        </div>
        <div id="admin-reader" class="hidden scanner-host border border-blue-200"></div>
        <button onclick="app.addEquipment()" class="w-full bg-wblue text-white rounded-xl py-3 font-bold text-sm">Add to Inventory</button>
      </div>
    </div>

    <!-- Inventory -->
    <div class="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
      <div class="flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="bg-blue-50 text-wblue rounded-lg w-8 h-8 flex items-center justify-center"><i data-lucide="clipboard-list" class="w-4 h-4"></i></span>
          <div>
            <h2 class="font-bold text-slate-900 text-base">Inventory &amp; Reservations</h2>
            <p class="text-xs text-slate-500">Use Reserve to permanently assign a device.</p>
          </div>
        </div>
        <select id="admin-cat-filter" onchange="app.renderAdmin()" class="text-xs border border-slate-200 rounded-xl px-2.5 py-1.5 bg-white">
          <option value="all">All Types</option>
          <option value="Walkie">Walkies</option>
          <option value="Handheld">Handhelds</option>
          <option value="Printer">Printers</option>
        </select>
      </div>
      <div id="admin-eq-list" class="space-y-2 max-h-[440px] overflow-y-auto"></div>
      <p class="text-xs text-slate-400 tabular-nums" id="admin-count"></p>
    </div>
  </div>

  <!-- Associate Registry -->
  <div class="bg-white rounded-2xl border border-slate-200 p-5 space-y-5">
    <div class="flex items-center gap-2.5">
      <span class="bg-spark rounded-lg w-8 h-8 flex items-center justify-center"><i data-lucide="badge-check" class="w-4 h-4 text-slate-900"></i></span>
      <div>
        <h2 class="font-bold text-slate-900 text-base">Associate Registry</h2>
        <p class="text-xs text-slate-500">Link associate names to their badge barcodes.</p>
      </div>
    </div>
    <div class="grid lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-5 space-y-3.5">
        <div>
          <label class="text-xs font-semibold text-slate-600 block mb-1">Full Name</label>
          <input id="assoc-name" type="text" placeholder="e.g. Jane Smith" class="w-full border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:border-blue-600" />
        </div>
        <div>
          <label class="text-xs font-semibold text-slate-600 block mb-1">Badge Barcode</label>
          <div class="flex gap-2">
            <input id="assoc-badge" type="text" placeholder="Scan or type badge ID" class="flex-1 border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:border-blue-600" />
            <button type="button" onclick="app.toggleAssocScanner()" title="Scan badge with camera" class="bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 hover:bg-amber-50 hover:border-amber-300">
              <i data-lucide="camera" class="w-4 h-4"></i>
            </button>
          </div>
          <div class="flex items-center justify-between mt-1">
            <p class="text-xs text-slate-400">Supports UPC-A, Code 128, EAN-13, and QR.</p>
            <button type="button" onclick="app.triggerPhotoScan('admin_badge')" class="text-xs font-semibold text-wblue hover:underline">Snap photo</button>
          </div>
        </div>
        <div id="assoc-badge-reader" class="hidden scanner-host border border-amber-300"></div>
        <p id="assoc-scanner-hint" class="hidden text-xs text-center text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
          Hold the badge horizontally inside the wide window.
        </p>
        <button onclick="app.addAssociate()" class="w-full bg-spark text-slate-900 rounded-xl py-3 font-bold text-sm hover:brightness-95">Add Associate</button>
      </div>
      <div class="lg:col-span-7 space-y-2.5">
        <div class="flex items-center justify-between">
          <h3 class="text-xs font-semibold text-slate-500">Registered Associates</h3>
          <span class="text-xs text-slate-400 tabular-nums" id="assoc-count"></span>
        </div>
        <div id="assoc-list" class="space-y-2 max-h-72 overflow-y-auto"></div>
      </div>
    </div>
  </div>

  <!-- Local Backup -->
  <div class="bg-white rounded-2xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 class="font-bold text-slate-900 text-sm">Local Data Backup</h2>
      <p class="text-xs text-slate-500">All records stay in this browser&apos;s local storage. Export or import JSON backups anytime.</p>
    </div>
    <div class="flex gap-2">
      <button onclick="app.exportJson()" class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100">Export JSON</button>
      <label class="px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer">
        Import JSON
        <input type="file" accept="application/json" onchange="app.importJson(event)" class="hidden" />
      </label>
    </div>
  </div>
</section>

<!-- SCAN FLASH OVERLAY -->
<div id="scan-flash" class="fixed inset-0 z-40 pointer-events-none flex flex-col items-center justify-center gap-3 opacity-0">
  <div id="scan-flash-ring" class="bg-white/20 rounded-full w-20 h-20 flex items-center justify-center">
    <svg class="w-12 h-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/></svg>
  </div>
  <div id="scan-flash-name" class="font-bold text-2xl text-center px-8 leading-tight"></div>
  <div id="scan-flash-sub" class="text-sm font-medium opacity-85"></div>
</div>

<!-- UNKNOWN BADGE MODAL -->
<div id="badge-reg-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
  <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm p-6 space-y-4">
    <div>
      <h2 class="font-bold text-slate-900 text-base">Unregistered Badge</h2>
      <p class="text-xs text-slate-500 mt-1" id="badge-reg-sub">Enter a name to register this associate, or skip to track by badge ID.</p>
    </div>
    <input id="badge-reg-name" type="text" placeholder="Associate full name" autocomplete="off" class="border border-slate-300 rounded-xl px-3.5 py-2.5 text-sm w-full focus:outline-none focus:border-blue-600" onkeydown="if(event.key==='Enter') app._confirmBadgeReg()" />
    <div class="flex gap-2">
      <button onclick="app._confirmBadgeReg()" class="flex-1 bg-wblue text-white rounded-xl py-2.5 text-sm font-bold">Add &amp; Continue</button>
      <button onclick="app._skipBadgeReg()" class="px-4 bg-slate-100 border border-slate-200 text-slate-700 rounded-xl py-2.5 text-sm font-semibold">Skip</button>
    </div>
  </div>
</div>

<!-- IN-APP CONFIRM MODAL -->
<div id="confirm-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50">
  <div class="bg-white rounded-2xl shadow-xl border border-slate-200 w-full max-w-sm p-6 space-y-4">
    <div>
      <h2 id="cm-title" class="font-bold text-slate-900 text-base"></h2>
      <p id="cm-msg" class="text-sm text-slate-600 mt-1"></p>
    </div>
    <div class="flex justify-end gap-2">
      <button onclick="app._closeModal()" class="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-semibold">Cancel</button>
      <button id="cm-ok" class="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-bold">Confirm</button>
    </div>
  </div>
</div>

<!-- HIDDEN PHOTO DECODER (top-level for iOS Safari) -->
<div id="file-decoder-host" class="hidden" aria-hidden="true"></div>
<input id="photo-scan-input" type="file" accept="image/*" capture="environment" onchange="app.handlePhotoFile(event)" class="sr-only" />

<!-- TOAST -->
<div id="toast" class="hidden fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-white font-semibold text-sm max-w-xs text-center pointer-events-none"></div>

<script src="https://unpkg.com/html5-qrcode@2.3.8/html5-qrcode.min.js"></script>
<script>
'use strict';

const STORAGE_KEY = '${STORAGE_KEY}';
const ASSOC_KEY   = '${ASSOC_KEY}';
const ALERT_HOURS = 12;
const BUNDLED_EQ  = ${seedEqJson};
const BUNDLED_ASSOC = ${seedAssocJson};
const CATEGORY_ICON = { Walkie:'radio', Handheld:'smartphone', Printer:'printer' };

function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 9); }
function mk(name, category, qrCode) {
  return { id:uid(), name, category, qrCode, status:'Available', checkedOutTo:null, checkedOutAt:null, assignedTo:null, assignedAt:null, addedAt:Date.now() };
}
function defaultSeed() {
  return [
    mk('Walkie Talkie #1', 'Walkie', 'EQ-WT-001'),
    mk('Walkie Talkie #2', 'Walkie', 'EQ-WT-002'),
    mk('Walkie Talkie #3', 'Walkie', 'EQ-WT-003'),
    mk('Walkie Talkie #4', 'Walkie', 'EQ-WT-004'),
    mk('Handheld #1', 'Handheld', 'EQ-HH-001'),
    mk('Handheld #2', 'Handheld', 'EQ-HH-002'),
    mk('Handheld #3', 'Handheld', 'EQ-HH-003'),
    mk('Label Printer #1', 'Printer', 'EQ-PR-001'),
    mk('Label Printer #2', 'Printer', 'EQ-PR-002'),
  ];
}
function norm(s) { return String(s || '').trim().toLowerCase(); }
function isOverdue(ts) { return Boolean(ts && (Date.now() - ts) > ALERT_HOURS * 3600000); }
function fmtDuration(ms) {
  if (ms == null || ms < 0) return '—';
  const m = Math.floor(ms / 60000), h = Math.floor(m / 60);
  return h > 0 ? h + 'h ' + (m % 60) + 'm' : m + 'm';
}
function icon(name, cls) { return '<i data-lucide="' + name + '" class="' + (cls || 'w-4 h-4') + '" aria-hidden="true"></i>'; }
function catIcon(cat, cls) { return icon(CATEGORY_ICON[cat] || 'package', cls || 'w-4 h-4'); }
function renderIcons() { if (window.lucide) requestAnimationFrame(() => lucide.createIcons()); }
function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

const dbAssoc = {
  load() {
    try {
      const raw = localStorage.getItem(ASSOC_KEY);
      if (!raw && Array.isArray(BUNDLED_ASSOC)) { this.save(BUNDLED_ASSOC); return BUNDLED_ASSOC; }
      return JSON.parse(raw) || [];
    } catch { return []; }
  },
  save(d) { localStorage.setItem(ASSOC_KEY, JSON.stringify(d)); },
  findByCode(code) { return this.load().find(a => norm(a.badgeCode) === norm(code)); },
  add(item) { const d = this.load(); d.push(item); this.save(d); },
  remove(id) { this.save(this.load().filter(a => a.id !== id)); },
};

function resolveName(badgeCode) {
  if (!badgeCode) return '—';
  const a = dbAssoc.findByCode(badgeCode);
  return a ? a.name : badgeCode;
}

const db = {
  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const initial = Array.isArray(BUNDLED_EQ) ? BUNDLED_EQ : defaultSeed();
        this.save(initial);
        return initial;
      }
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : defaultSeed();
    } catch { return defaultSeed(); }
  },
  save(d) { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); },
  findByQR(qr) { return this.load().find(e => norm(e.qrCode) === norm(qr)); },
  findById(id) { return this.load().find(e => e.id === id); },
  checkout(id, badge) {
    const d = this.load(), eq = d.find(e => e.id === id);
    if (!eq) return false;
    Object.assign(eq, { status:'CheckedOut', checkedOutTo:badge, checkedOutAt:Date.now() });
    this.save(d); return true;
  },
  checkin(id) {
    const d = this.load(), eq = d.find(e => e.id === id);
    if (!eq) return false;
    Object.assign(eq, { status:'Available', checkedOutTo:null, checkedOutAt:null });
    this.save(d); return true;
  },
  markStatus(id, status) {
    const d = this.load(), eq = d.find(e => e.id === id);
    if (!eq) return;
    eq.status = status;
    if (status === 'Available') { eq.checkedOutTo = null; eq.checkedOutAt = null; }
    this.save(d);
  },
  add(item) { const d = this.load(); d.push(item); this.save(d); },
  remove(id) { this.save(this.load().filter(e => e.id !== id)); },
  assign(id, holder) {
    const d = this.load(), eq = d.find(e => e.id === id);
    if (!eq) return;
    Object.assign(eq, { status:'Assigned', assignedTo:holder, assignedAt:Date.now(), checkedOutTo:null, checkedOutAt:null });
    this.save(d);
  },
  unassign(id) {
    const d = this.load(), eq = d.find(e => e.id === id);
    if (!eq) return;
    Object.assign(eq, { status:'Available', assignedTo:null, assignedAt:null });
    this.save(d);
  },
};

let _toastTimer = null;
function toast(msg, type = 'success') {
  const el = document.getElementById('toast');
  const bg = type === 'success' ? 'bg-emerald-600' : type === 'warn' ? 'bg-amber-600' : 'bg-red-600';
  el.textContent = msg;
  el.className = 'fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-2xl shadow-xl text-white font-semibold text-sm max-w-xs text-center pointer-events-none ' + bg;
  if (_toastTimer) clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

const cam = {
  instances: { main:null, admin:null, assoc:null },
  facing: 'environment',
  lastMainMode: 'qr',
  lastMainCb: null,
  _formats(mode) {
    if (!window.Html5QrcodeSupportedFormats) return undefined;
    const F = Html5QrcodeSupportedFormats;
    return mode === 'barcode'
      ? [F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.EAN_13, F.EAN_8, F.ITF, F.QR_CODE]
      : [F.QR_CODE, F.CODE_128, F.CODE_39, F.EAN_13, F.UPC_A, F.UPC_E];
  },
  _cfg(mode) {
    return mode === 'barcode'
      ? { fps:20, qrbox:(w,h)=>({ width:Math.max(180, Math.floor(w*0.88)), height:Math.max(76, Math.floor(Math.min(w,h)*0.34)) }), aspectRatio:1.6 }
      : { fps:15, qrbox:(w,h)=>{ const s=Math.max(150, Math.floor(Math.min(w,h)*0.7)); return { width:s, height:s }; }, aspectRatio:1.45 };
  },
  async decodePhoto(file, mode) {
    if (window.BarcodeDetector && typeof createImageBitmap === 'function') {
      try {
        const bmp = await createImageBitmap(file);
        try {
          const det = new window.BarcodeDetector({
            formats: mode === 'barcode'
              ? ['upc_a','upc_e','code_128','code_39','ean_13','ean_8','itf','qr_code']
              : ['qr_code','code_128','code_39','ean_13','upc_a','upc_e'],
          });
          const res = await det.detect(bmp);
          const hit = res.find(r => r.rawValue && r.rawValue.trim());
          if (hit) return hit.rawValue.trim();
        } finally { bmp.close(); }
      } catch {}
    }
    if (!window.Html5Qrcode) return null;
    const host = document.getElementById('file-decoder-host');
    if (host) host.innerHTML = '';
    const dec = new Html5Qrcode('file-decoder-host', {
      formatsToSupport: this._formats(mode),
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false,
    });
    try {
      const text = await dec.scanFile(file, false);
      return text ? String(text).trim() : null;
    } catch { return null; }
    finally { try { dec.clear(); } catch {} }
  },
  async start(key, elementId, mode, onCode) {
    await this.stop(key);
    const isMain = key === 'main';
    if (isMain) {
      this.lastMainMode = mode;
      this.lastMainCb = onCode;
      document.getElementById('photo-feedback').classList.add('hidden');
      document.getElementById('reader-error').classList.add('hidden');
      document.getElementById('reader').classList.add('hidden');
      document.getElementById('reader-controls').classList.add('hidden');
      document.getElementById('reader-loading').classList.remove('hidden');
    }

    if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      await new Promise(r => setTimeout(r, 150));
      const msg = 'Mobile browsers block live video on local file:// pages. Tap "Snap Photo to Scan" to use your phone camera directly.';
      if (isMain) {
        document.getElementById('reader-loading').classList.add('hidden');
        document.getElementById('reader-error').classList.remove('hidden');
        document.getElementById('reader-error-title').textContent = 'Live Video Unavailable Here';
        document.getElementById('reader-error-msg').textContent = msg;
        document.getElementById('reader-retry-btn').classList.add('hidden');
        renderIcons();
      } else {
        toast('Live video blocked on local file:// — use Snap photo instead.', 'warn');
      }
      return;
    }

    if (!window.Html5Qrcode) {
      if (isMain) {
        document.getElementById('reader-loading').classList.add('hidden');
        document.getElementById('reader-error').classList.remove('hidden');
        document.getElementById('reader-error-title').textContent = 'Scanner Offline';
        document.getElementById('reader-error-msg').textContent = 'Scanner library could not load. Connect to the internet once or use Type Code.';
        renderIcons();
      } else {
        toast('Scanner library failed to load.', 'error');
      }
      return;
    }

    const host = document.getElementById(elementId);
    if (host) host.innerHTML = '';
    const inst = new Html5Qrcode(elementId, {
      formatsToSupport: this._formats(mode),
      experimentalFeatures: { useBarCodeDetectorIfSupported: true },
      verbose: false,
    });
    this.instances[key] = inst;
    const cfg = this._cfg(mode);

    const tryStart = async (camCfg) => {
      if (isMain) document.getElementById('reader').classList.remove('hidden');
      await inst.start(camCfg, cfg, onCode, () => {});
      const v = host && host.querySelector('video');
      if (v) { v.setAttribute('playsinline', 'true'); v.setAttribute('muted', 'true'); v.muted = true; }
    };

    let started = false;
    let lastErr = null;

    try { await tryStart({ facingMode: this.facing }); started = true; }
    catch (e1) { lastErr = e1; }

    const isPermDeny = (e) => {
      const s = String(e || '').toLowerCase();
      return s.includes('notallowederror') || s.includes('permission');
    };

    if (!started && !isPermDeny(lastErr)) {
      try { await tryStart({ facingMode: this.facing === 'environment' ? 'user' : 'environment' }); started = true; }
      catch (e2) { lastErr = e2; }
    }

    if (!started && !isPermDeny(lastErr)) {
      try {
        const cams = await Html5Qrcode.getCameras();
        if (cams && cams.length) {
          const pick = this.facing === 'environment'
            ? (cams.find(c => /back|rear|environment/i.test(c.label)) || cams[cams.length - 1])
            : (cams.find(c => /front|user/i.test(c.label)) || cams[0]);
          await tryStart(pick.id);
          started = true;
        }
      } catch (e3) { lastErr = e3; }
    }

    if (started) {
      if (isMain) {
        document.getElementById('reader-loading').classList.add('hidden');
        document.getElementById('reader-controls').classList.remove('hidden');
        renderIcons();
      }
      return;
    }

    await new Promise(r => setTimeout(r, 200));
    const permBlocked = isPermDeny(lastErr);
    const title = permBlocked ? 'Camera Access Blocked' : 'Could Not Start Live Camera';
    const msg = permBlocked
      ? 'Your browser blocked live camera permission. Allow Camera in browser site settings and reload, OR tap "Snap Photo to Scan" right now.'
      : 'Could not open live video. Tap Retry or use "Snap Photo to Scan" below.';
    if (isMain) {
      document.getElementById('reader-loading').classList.add('hidden');
      document.getElementById('reader').classList.add('hidden');
      document.getElementById('reader-error').classList.remove('hidden');
      document.getElementById('reader-error-title').textContent = title;
      document.getElementById('reader-error-msg').textContent = msg;
      document.getElementById('reader-retry-btn').classList.remove('hidden');
      renderIcons();
    } else {
      toast(title + ' — try Snap photo.', 'error');
    }
  },
  async stop(which = 'all') {
    const keys = which === 'all' ? ['main','admin','assoc'] : [which];
    for (const k of keys) {
      const inst = this.instances[k];
      this.instances[k] = null;
      if (inst) {
        try { if (inst.isScanning) await inst.stop(); } catch {}
        try { inst.clear(); } catch {}
      }
    }
  },
};

const app = {
  view: 'scan',
  scanPhase: 'idle',
  pending: { device:null, badge:null, tally:[] },
  _scanLock: false,
  _lockTimer: null,
  _flashTimer: null,
  assignTarget: null,
  dashFilter: 'all',

  _lock(ms = 1400) {
    app._scanLock = true;
    clearTimeout(app._lockTimer);
    app._lockTimer = setTimeout(() => { app._scanLock = false; }, ms);
  },

  _openModal(title, message, confirmLabel, danger, onOk) {
    document.getElementById('cm-title').textContent = title;
    document.getElementById('cm-msg').textContent = message;
    const okBtn = document.getElementById('cm-ok');
    okBtn.textContent = confirmLabel;
    okBtn.className = 'px-4 py-2 rounded-xl text-white text-sm font-bold ' + (danger ? 'bg-red-600' : 'bg-wblue');
    okBtn.onclick = () => { app._closeModal(); onOk(); };
    document.getElementById('confirm-modal').classList.remove('hidden');
  },
  _closeModal() {
    document.getElementById('confirm-modal').classList.add('hidden');
  },

  navigate(view) {
    cam.stop('all');
    app.scanPhase = 'idle';
    ['scan','dashboard','admin'].forEach(v => {
      document.getElementById('view-' + v).classList.toggle('hidden', v !== view);
      document.getElementById('tab-' + v).classList.toggle('active', v === view);
    });
    app.view = view;
    if (view === 'scan') { app._resetScanUI(); app._renderOverdueStrip(); }
    if (view === 'dashboard') app.renderDashboard();
    if (view === 'admin') { app.renderAdmin(); app.renderAssociates(); }
    renderIcons();
  },

  _renderOverdueStrip() {
    const overdue = db.load().filter(e => e.status === 'CheckedOut' && isOverdue(e.checkedOutAt));
    const el = document.getElementById('scan-overdue-strip');
    if (!overdue.length) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const summary = overdue.slice(0, 3).map(d => escHtml(d.name) + ' (' + escHtml(resolveName(d.checkedOutTo)) + ', ' + fmtDuration(Date.now() - d.checkedOutAt) + ')').join(' · ');
    el.innerHTML = '<div class="flex items-start gap-3"><div class="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">' + icon('triangle-alert', 'w-5 h-5') + '</div><div class="flex-1 min-w-0"><div class="flex items-center justify-between"><span class="text-sm font-bold text-red-800">' + overdue.length + ' Overdue Device' + (overdue.length !== 1 ? 's' : '') + ' (&gt;12 hrs)</span><span class="text-xs font-semibold text-red-700 underline">View Dashboard</span></div><p class="text-xs text-red-700 mt-1 truncate">' + summary + '</p></div></div>';
    renderIcons();
  },

  _resetScanUI() {
    document.getElementById('scan-action-select').classList.remove('hidden');
    document.getElementById('scan-flow').classList.add('hidden');
    document.getElementById('reader-shell').classList.add('hidden');
    document.getElementById('co-device-preview').classList.add('hidden');
    document.getElementById('confirm-panel').classList.add('hidden');
    document.getElementById('manual-panel').classList.add('hidden');
    document.getElementById('checkin-tally').classList.add('hidden');
    document.getElementById('main-manual-form').classList.add('hidden');
  },
  _showFlow() {
    document.getElementById('scan-action-select').classList.add('hidden');
    document.getElementById('scan-flow').classList.remove('hidden');
  },
  _setStatus(text, type = 'info') {
    const wrap = document.getElementById('scan-status');
    const txt = document.getElementById('scan-status-text');
    const map = { info:'bg-blue-50 border-blue-200', success:'bg-emerald-50 border-emerald-200', warn:'bg-amber-50 border-amber-200', error:'bg-red-50 border-red-200' };
    const tmap = { info:'text-wblue', success:'text-emerald-800', warn:'text-amber-800', error:'text-red-700' };
    wrap.className = 'text-center px-4 py-3 rounded-xl border ' + (map[type] || map.info);
    txt.className = 'font-semibold text-sm ' + (tmap[type] || tmap.info);
    txt.textContent = text;
  },
  _flashScan(name, sub, bg, fg = '#ffffff') {
    const el = document.getElementById('scan-flash');
    el.style.background = bg;
    el.style.color = fg;
    document.getElementById('scan-flash-ring').style.background = fg === '#ffffff' ? 'rgba(255,255,255,0.2)' : 'rgba(15,23,42,0.08)';
    document.getElementById('scan-flash-name').textContent = name;
    document.getElementById('scan-flash-sub').textContent = sub || '';
    el.classList.remove('flash-out');
    el.style.opacity = '1';
    clearTimeout(app._flashTimer);
    app._flashTimer = setTimeout(() => { el.classList.add('flash-out'); el.style.opacity = '0'; }, 800);
  },
  _renderSteps(active) {
    const labels = ['Scan Device', 'Scan Badge', 'Confirm'];
    document.getElementById('step-indicator').innerHTML = labels.map((lbl, i) => {
      const done = i < active - 1, cur = i === active - 1;
      const cls = done ? 'bg-emerald-600 text-white' : cur ? 'bg-wblue text-white' : 'bg-slate-200 text-slate-500';
      const dot = done ? icon('check', 'w-3.5 h-3.5') : String(i + 1);
      const line = i < labels.length - 1 ? '<div class="h-px w-6 ' + (done ? 'bg-emerald-500' : 'bg-slate-200') + '"></div>' : '';
      return '<div class="flex items-center gap-1.5"><div class="w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ' + cls + '">' + dot + '</div><span class="text-xs font-semibold ' + (cur ? 'text-slate-900' : 'text-slate-500') + '">' + lbl + '</span></div>' + line;
    }).join('');
    renderIcons();
  },

  _photoTarget: 'main',
  triggerPhotoScan(target) {
    app._photoTarget = target || 'main';
    const inp = document.getElementById('photo-scan-input');
    if (inp) inp.click();
  },
  async handlePhotoFile(ev) {
    const file = ev.target && ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if (!file) return;
    const target = app._photoTarget || 'main';
    const mode = (target === 'admin_badge' || (target === 'main' && app.scanPhase === 'co_badge')) ? 'barcode' : 'qr';
    const fb = document.getElementById('photo-feedback');
    if (target === 'main' && fb) {
      fb.textContent = 'Reading code from photo…';
      fb.classList.remove('hidden');
    } else {
      toast('Reading code from photo…', 'warn');
    }
    const code = await cam.decodePhoto(file, mode);
    if (fb) fb.classList.add('hidden');
    if (!code) {
      const errMsg = mode === 'barcode'
        ? 'No barcode detected in photo. Hold closer and horizontal, then snap again.'
        : 'No QR code detected in photo. Center the sticker clearly and snap again.';
      if (target === 'main' && fb) {
        fb.textContent = errMsg;
        fb.classList.remove('hidden');
      } else {
        toast(errMsg, 'error');
      }
      return;
    }
    if (target === 'admin_qr') {
      document.getElementById('add-qr').value = code;
      toast('QR captured: ' + code);
    } else if (target === 'admin_badge') {
      document.getElementById('assoc-badge').value = code;
      const known = dbAssoc.findByCode(code);
      toast(known ? 'Badge already registered to ' + known.name : 'Badge captured: ' + code, known ? 'warn' : 'success');
    } else {
      app._scanLock = false;
      app._onScan(code);
    }
  },
  retryMainCamera() {
    if (cam.lastMainCb) cam.start('main', 'reader', cam.lastMainMode, cam.lastMainCb);
  },
  flipMainCamera() {
    cam.facing = cam.facing === 'environment' ? 'user' : 'environment';
    if (cam.lastMainCb) cam.start('main', 'reader', cam.lastMainMode, cam.lastMainCb);
  },
  openMainManualInput() {
    const f = document.getElementById('main-manual-form');
    f.classList.remove('hidden');
    document.getElementById('main-manual-input').focus();
  },
  toggleMainManualInput() {
    const f = document.getElementById('main-manual-form');
    f.classList.toggle('hidden');
    if (!f.classList.contains('hidden')) document.getElementById('main-manual-input').focus();
  },
  submitMainManualCode(e) {
    e.preventDefault();
    const inp = document.getElementById('main-manual-input');
    const v = inp.value.trim();
    if (!v) return;
    inp.value = '';
    app._onScan(v);
  },

  startCheckout() {
    app._scanLock = false;
    app.scanPhase = 'co_device';
    app.pending = { device:null, badge:null, tally:[] };
    app._showFlow();
    app._renderSteps(1);
    app._setStatus('Point camera at the device QR code');
    document.getElementById('co-device-preview').classList.add('hidden');
    document.getElementById('reader-shell').classList.remove('hidden');
    document.getElementById('reader-hint').textContent = 'Center the device QR sticker inside the camera window.';
    cam.start('main', 'reader', 'qr', app._onScan);
  },

  startCheckin() {
    app._scanLock = false;
    app.scanPhase = 'ci_device';
    app.pending = { device:null, badge:null, tally:[] };
    app._showFlow();
    document.getElementById('step-indicator').innerHTML = '';
    app._setStatus('Scan returning devices one by one — camera stays active');
    document.getElementById('reader-shell').classList.remove('hidden');
    document.getElementById('reader-hint').textContent = 'Center each returning device QR code.';
    document.getElementById('checkin-tally').classList.remove('hidden');
    app._renderTally();
    cam.start('main', 'reader', 'qr', app._onScan);
  },

  startManualCheckin() {
    app.scanPhase = 'manual';
    app.pending = { device:null, badge:null, tally:[] };
    app._showFlow();
    document.getElementById('step-indicator').innerHTML = '';
    app._setStatus('Tap checked-out devices below to add them to the list', 'warn');
    document.getElementById('checkin-tally').classList.remove('hidden');
    document.getElementById('manual-panel').classList.remove('hidden');
    app._renderTally();
    app._renderManualList();
  },

  _addToTally(id) {
    const eq = db.findById(id);
    if (!eq || app.pending.tally.some(t => t.id === eq.id)) return;
    app.pending.tally.unshift(eq);
    app._renderTally();
    app._renderManualList();
    app._setStatus('Added ' + eq.name + ' — tap Check In All when ready', 'success');
  },
  _removeTallyItem(id) {
    app.pending.tally = app.pending.tally.filter(t => t.id !== id);
    app._renderTally();
    if (app.scanPhase === 'manual') app._renderManualList();
  },
  _renderTally() {
    const tally = app.pending.tally, n = tally.length, autoMode = app.scanPhase === 'ci_device';
    document.getElementById('tally-count').textContent = n + ' device' + (n !== 1 ? 's' : '');
    const btn = document.getElementById('tally-confirm-btn');
    if (autoMode) {
      btn.textContent = n ? 'Done (' + n + ' checked in)' : 'Done';
      btn.onclick = () => app.cancelScan();
      btn.className = 'w-full bg-slate-900 text-white rounded-xl py-3 font-bold text-sm';
    } else {
      btn.textContent = 'Check In All (' + n + ')';
      btn.onclick = () => app.confirmCheckin();
      btn.className = 'w-full bg-emerald-600 text-white rounded-xl py-3 font-bold text-sm';
    }
    document.getElementById('tally-list').innerHTML = n === 0
      ? '<p class="text-xs text-slate-400 text-center py-2">' + (autoMode ? 'Scan a device QR to check it in immediately.' : 'No devices selected yet.') + '</p>'
      : tally.map(e => '<div class="flex items-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">' + catIcon(e.category, 'w-4 h-4 text-emerald-700') + '<span class="flex-1 text-sm font-semibold truncate">' + escHtml(e.name) + '</span>' + (autoMode ? '<span class="text-emerald-600">' + icon('check-circle-2', 'w-4 h-4') + '</span>' : '<span class="text-xs text-slate-500">' + escHtml(resolveName(e.checkedOutTo)) + '</span><button onclick="app._removeTallyItem(\\'' + e.id + '\\')" class="text-slate-400 hover:text-red-600 ml-1">' + icon('x', 'w-4 h-4') + '</button>') + '</div>').join('');
    renderIcons();
  },
  confirmCheckin() {
    const tally = app.pending.tally;
    if (!tally.length) { toast('Select at least one device first.', 'warn'); return; }
    tally.forEach(eq => db.checkin(eq.id));
    toast(tally.length + ' device' + (tally.length !== 1 ? 's' : '') + ' checked in!');
    app.cancelScan();
  },
  _renderManualList() {
    const ids = new Set(app.pending.tally.map(t => t.id));
    const out = db.load().filter(e => e.status === 'CheckedOut' && !ids.has(e.id));
    const el = document.getElementById('manual-device-list');
    if (!out.length) {
      el.innerHTML = '<p class="text-xs text-slate-400 text-center py-4">' + (ids.size ? 'All checked-out devices are queued above.' : 'No devices currently checked out.') + '</p>';
      return;
    }
    el.innerHTML = out.map(e => {
      const over = isOverdue(e.checkedOutAt);
      return '<button onclick="app._addToTally(\\'' + e.id + '\\')" class="w-full text-left border rounded-xl p-3 transition-colors flex items-center gap-3 ' + (over ? 'border-red-200 bg-red-50/50 hover:bg-red-50' : 'border-slate-200 bg-white hover:bg-emerald-50') + '">' + catIcon(e.category, 'w-4 h-4 text-slate-600') + '<div class="flex-1 min-w-0"><div class="font-semibold text-sm flex items-center gap-2"><span>' + escHtml(e.name) + '</span>' + (over ? '<span class="text-xs font-bold text-red-700">&gt;12h</span>' : '') + '</div><div class="text-xs text-slate-500 font-mono">' + escHtml(e.qrCode) + ' · ' + escHtml(resolveName(e.checkedOutTo)) + ' · ' + fmtDuration(Date.now() - e.checkedOutAt) + '</div></div><span class="text-emerald-600">' + icon('plus', 'w-4 h-4') + '</span></button>';
    }).join('');
    renderIcons();
  },

  _onScan(code) {
    if (app._scanLock) return;
    const cleaned = String(code || '').trim();
    if (!cleaned) return;
    const phase = app.scanPhase;

    if (phase === 'co_device') {
      const eq = db.findByQR(cleaned);
      if (!eq) { app._setStatus('Device QR not found: "' + cleaned + '"', 'error'); app._lock(1000); return; }
      if (eq.status === 'CheckedOut') { app._setStatus(eq.name + ' is already checked out to ' + resolveName(eq.checkedOutTo), 'warn'); app._lock(1200); return; }
      if (eq.status === 'Assigned') { app._setStatus(eq.name + ' is permanently reserved to ' + (eq.assignedTo || 'a holder') + ' — release in Admin first', 'warn'); app._lock(1400); return; }
      if (eq.status === 'Missing') { app._setStatus(eq.name + ' is marked Missing — restore in Admin first', 'warn'); app._lock(1400); return; }

      app._lock(1500);
      app.pending.device = eq;
      app.scanPhase = 'co_badge';
      app._renderSteps(2);
      app._setStatus(eq.name + ' scanned. Now scan associate badge barcode', 'success');
      app._flashScan(eq.name, 'Now scan associate badge', '#0053e2', '#ffffff');
      const prev = document.getElementById('co-device-preview');
      prev.classList.remove('hidden');
      prev.innerHTML = '<div class="flex items-center gap-2.5">' + catIcon(eq.category, 'w-5 h-5 text-wblue') + '<div><div class="text-sm font-semibold">' + escHtml(eq.name) + '</div><div class="text-xs text-slate-500 font-mono">' + escHtml(eq.qrCode) + ' · Ready for badge</div></div></div><button onclick="app.startCheckout()" class="text-xs font-semibold text-slate-500 hover:text-slate-900">Change</button>';
      document.getElementById('reader-hint').textContent = 'Hold associate badge horizontally inside the wide scan frame.';
      renderIcons();
      // Restart scanner in wide horizontal barcode mode!
      cam.start('main', 'reader', 'barcode', app._onScan);
    }
    else if (phase === 'co_badge') {
      if (app.pending.device && norm(app.pending.device.qrCode) === norm(cleaned)) {
        app._setStatus('That is the device QR — scan the associate badge barcode instead', 'warn');
        app._lock(1000);
        return;
      }
      const otherDev = db.findByQR(cleaned);
      if (otherDev) {
        app._setStatus('"' + otherDev.name + '" is a device QR — scan the associate badge barcode', 'warn');
        app._lock(1200);
        return;
      }
      app._scanLock = true;
      app.pending.badge = cleaned;
      cam.stop('main');
      const known = dbAssoc.findByCode(cleaned);
      app._flashScan(known ? known.name : 'Badge Scanned', known ? 'Registered associate' : 'Unregistered badge', '#ffffff', '#0f172a');
      if (known) app._showCheckoutConfirm();
      else app._showBadgeRegModal(cleaned);
    }
    else if (phase === 'ci_device') {
      const eq = db.findByQR(cleaned);
      if (!eq) { app._setStatus('Device QR not found: "' + cleaned + '"', 'error'); app._lock(1000); return; }
      if (eq.status === 'Available') { app._setStatus(eq.name + ' is already available', 'warn'); app._lock(1100); return; }
      if (eq.status === 'Assigned') { app._setStatus(eq.name + ' is permanently reserved — release in Admin first', 'warn'); app._lock(1400); return; }
      if (app.pending.tally.some(t => t.id === eq.id)) { app._setStatus(eq.name + ' already checked in', 'warn'); app._lock(1000); return; }
      app._lock(1400);
      db.checkin(eq.id);
      app.pending.tally.unshift({ ...eq });
      app._renderTally();
      app._flashScan(eq.name, 'Checked in', '#16a34a', '#ffffff');
      app._setStatus(eq.name + ' checked in — ready for next device', 'success');
    }
    else if (phase === 'admin_qr') {
      document.getElementById('add-qr').value = cleaned;
      cam.stop('admin');
      document.getElementById('admin-reader').classList.add('hidden');
      app.scanPhase = 'idle';
      toast('QR captured: ' + cleaned);
    }
    else if (phase === 'admin_badge') {
      document.getElementById('assoc-badge').value = cleaned;
      cam.stop('assoc');
      document.getElementById('assoc-badge-reader').classList.add('hidden');
      document.getElementById('assoc-scanner-hint').classList.add('hidden');
      app.scanPhase = 'idle';
      const known = dbAssoc.findByCode(cleaned);
      toast(known ? 'Badge already registered to ' + known.name : 'Badge captured: ' + cleaned, known ? 'warn' : 'success');
    }
  },

  _showBadgeRegModal(code) {
    document.getElementById('badge-reg-name').value = '';
    document.getElementById('badge-reg-sub').textContent = 'Badge "' + code + '" is not registered yet. Enter a name or skip.';
    document.getElementById('badge-reg-modal').classList.remove('hidden');
    setTimeout(() => document.getElementById('badge-reg-name').focus(), 50);
  },
  _confirmBadgeReg() {
    const name = document.getElementById('badge-reg-name').value.trim();
    if (!name) { document.getElementById('badge-reg-name').focus(); return; }
    dbAssoc.add({ id:uid(), name, badgeCode:app.pending.badge, addedAt:Date.now() });
    toast(name + ' registered!');
    document.getElementById('badge-reg-modal').classList.add('hidden');
    app._showCheckoutConfirm();
  },
  _skipBadgeReg() {
    document.getElementById('badge-reg-modal').classList.add('hidden');
    app._showCheckoutConfirm();
  },

  _showCheckoutConfirm() {
    const { device:eq, badge } = app.pending;
    const assocName = resolveName(badge);
    app._renderSteps(3);
    app._setStatus('Verify details and confirm check-out', 'success');
    document.getElementById('reader-shell').classList.add('hidden');
    document.getElementById('co-device-preview').classList.add('hidden');
    document.getElementById('confirm-panel').classList.remove('hidden');
    document.getElementById('confirm-details').innerHTML =
      '<div class="flex items-center gap-3 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">' + catIcon(eq.category, 'w-6 h-6 text-wblue') + '<div><div class="font-bold">' + escHtml(eq.name) + '</div><div class="text-xs text-slate-500 font-mono">' + escHtml(eq.qrCode) + ' · ' + escHtml(eq.category) + '</div></div></div>' +
      '<div class="flex items-center gap-3 p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl">' + icon('badge-check', 'w-6 h-6 text-emerald-700') + '<div><div class="font-bold">' + escHtml(assocName) + '</div><div class="text-xs text-slate-600">' + (assocName !== badge ? 'Registered associate' : 'Unregistered badge (' + escHtml(badge) + ')') + '</div></div></div>';
    renderIcons();
  },
  confirmAction() {
    const { device:eq, badge } = app.pending;
    if (!eq || !badge) return;
    db.checkout(eq.id, badge);
    toast(eq.name + ' checked out to ' + resolveName(badge));
    app.cancelScan();
  },
  cancelScan() {
    cam.stop('main');
    app.scanPhase = 'idle';
    app._scanLock = false;
    app.pending = { device:null, badge:null, tally:[] };
    document.getElementById('badge-reg-modal').classList.add('hidden');
    app._resetScanUI();
    app._renderOverdueStrip();
  },

  setFilter(status) {
    app.dashFilter = status;
    document.querySelectorAll('.filter-btn').forEach(b => b.classList.toggle('on', b.id === 'filter-' + status));
    app.renderDashboard();
  },
  quickCheckin(id) {
    const eq = db.findById(id);
    if (!eq) return;
    db.checkin(id);
    toast(eq.name + ' checked in!');
    app.renderDashboard();
  },
  renderDashboard() {
    const all = db.load();
    const cat = document.getElementById('dash-cat-filter').value;
    const q = (document.getElementById('dash-search').value || '').trim().toLowerCase();
    const cnt = { Available:0, CheckedOut:0, Assigned:0, Missing:0 };
    all.forEach(e => { cnt[e.status] = (cnt[e.status] || 0) + 1; });

    document.getElementById('stats-cards').innerHTML = [
      { label:'Total', val:all.length, cls:'text-slate-900', f:'all' },
      { label:'Available', val:cnt.Available, cls:'text-emerald-700', f:'Available' },
      { label:'Checked Out', val:cnt.CheckedOut, cls:'text-wblue', f:'CheckedOut' },
      { label:'Reserved', val:cnt.Assigned, cls:'text-violet-700', f:'Assigned' },
      { label:'Missing', val:cnt.Missing, cls:'text-red-700', f:'Missing' },
    ].map(s => '<button onclick="app.setFilter(\\'' + s.f + '\\')" class="text-left bg-white rounded-2xl border border-slate-200 p-4 hover:border-slate-300"><div class="text-xs font-semibold text-slate-500 mb-1">' + s.label + '</div><div class="text-3xl font-bold font-mono tabular-nums ' + s.cls + '">' + s.val + '</div></button>').join('');

    const overdue = all.filter(e => e.status === 'CheckedOut' && isOverdue(e.checkedOutAt));
    const banner = document.getElementById('alerts-banner');
    banner.classList.toggle('hidden', !overdue.length);
    if (overdue.length) {
      document.getElementById('alerts-title').textContent = 'Overdue Devices — Checked out longer than 12 hours (' + overdue.length + ')';
      document.getElementById('alerts-list').innerHTML = overdue.map(e =>
        '<div class="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><div class="text-red-900"><span class="font-semibold">' + escHtml(e.name) + '</span> · ' + escHtml(resolveName(e.checkedOutTo)) + ' · <span class="font-mono font-bold text-red-700">' + fmtDuration(Date.now() - e.checkedOutAt) + '</span></div><button onclick="app.quickCheckin(\\'' + e.id + '\\')" class="px-3 py-1 rounded-lg bg-white border border-red-300 text-xs font-semibold text-red-800 hover:bg-red-100">Check In</button></div>'
      ).join('');
    }

    const rows = all.filter(e => {
      if (cat !== 'all' && e.category !== cat) return false;
      if (app.dashFilter !== 'all' && e.status !== app.dashFilter) return false;
      if (q) {
        const holder = e.status === 'Assigned' ? (e.assignedTo || '') : resolveName(e.checkedOutTo);
        if (!(e.name + ' ' + e.qrCode + ' ' + e.category + ' ' + holder).toLowerCase().includes(q)) return false;
      }
      return true;
    });

    const tbody = document.getElementById('dash-table-body');
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6" class="text-center py-10 text-slate-400">No devices match the current filter.</td></tr>';
    } else {
      tbody.innerHTML = rows.map(e => {
        const elapsed = e.checkedOutAt ? Date.now() - e.checkedOutAt : null;
        const over = e.status === 'CheckedOut' && isOverdue(e.checkedOutAt);
        const holder = e.status === 'Assigned' ? (e.assignedTo || '—') : resolveName(e.checkedOutTo);
        const statusHtml = e.status === 'Available'
          ? '<span class="text-xs font-semibold text-emerald-700">Available</span>'
          : e.status === 'CheckedOut'
          ? '<span class="text-xs font-semibold ' + (over ? 'text-red-700' : 'text-wblue') + '">' + (over ? 'Overdue (>12h)' : 'Checked Out') + '</span>'
          : e.status === 'Assigned'
          ? '<span class="text-xs font-semibold text-violet-700">Reserved</span>'
          : '<span class="text-xs font-semibold text-red-700">Missing</span>';
        return '<tr class="' + (over ? 'bg-red-50/60' : 'hover:bg-slate-50') + '">' +
          '<td class="px-4 py-3"><div class="flex items-center gap-2">' + catIcon(e.category, 'w-4 h-4 text-slate-400') + '<div><div class="font-semibold">' + escHtml(e.name) + '</div><div class="text-xs text-slate-400 font-mono">' + escHtml(e.qrCode) + '</div></div></div></td>' +
          '<td class="px-4 py-3 text-xs text-slate-500 hidden sm:table-cell">' + escHtml(e.category) + '</td>' +
          '<td class="px-4 py-3">' + statusHtml + '</td>' +
          '<td class="px-4 py-3 text-xs text-slate-600 hidden md:table-cell">' + escHtml(holder) + '</td>' +
          '<td class="px-4 py-3 text-xs font-mono tabular-nums hidden md:table-cell ' + (over ? 'text-red-700 font-bold' : 'text-slate-500') + '">' + (elapsed != null ? fmtDuration(elapsed) : e.status === 'Assigned' ? 'Permanent' : '—') + '</td>' +
          '<td class="px-4 py-3 text-right">' + (e.status === 'CheckedOut' ? '<button onclick="app.quickCheckin(\\'' + e.id + '\\')" class="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-800">Check In</button>' : '<span class="text-xs text-slate-300">—</span>') + '</td></tr>';
      }).join('');
    }
    document.getElementById('dash-last-updated').textContent = 'Updated ' + new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
    renderIcons();
  },

  addEquipment() {
    const name = document.getElementById('add-name').value.trim();
    const category = document.getElementById('add-category').value;
    const qrCode = document.getElementById('add-qr').value.trim();
    if (!name || !qrCode) { toast('Device name and QR code are required.', 'error'); return; }
    if (db.findByQR(qrCode)) { toast('QR "' + qrCode + '" already exists.', 'error'); return; }
    db.add(mk(name, category, qrCode));
    toast(name + ' added!');
    document.getElementById('add-name').value = '';
    document.getElementById('add-qr').value = '';
    app.renderAdmin();
  },
  removeEquipment(id) {
    const eq = db.findById(id);
    if (!eq) return;
    if (eq.status === 'CheckedOut' || eq.status === 'Assigned') {
      app._openModal('Remove ' + eq.name + '?', 'This device is currently active (' + eq.status + '). Remove it anyway?', 'Remove', true, () => {
        db.remove(id); toast(eq.name + ' removed.'); app.renderAdmin();
      });
      return;
    }
    db.remove(id);
    toast(eq.name + ' removed.');
    app.renderAdmin();
  },
  setMissingStatus(id) {
    const eq = db.findById(id);
    if (!eq) return;
    if (eq.status === 'Assigned') { toast('Release reservation first.', 'warn'); return; }
    const next = eq.status === 'Missing' ? 'Available' : 'Missing';
    db.markStatus(id, next);
    toast(eq.name + ' marked ' + next + '.', next === 'Missing' ? 'warn' : 'success');
    app.renderAdmin();
  },
  startAssign(id) {
    app.assignTarget = id;
    app.renderAdmin();
    setTimeout(() => { const el = document.getElementById('assign-input-' + id); if (el) el.focus(); }, 40);
  },
  cancelAssign() { app.assignTarget = null; app.renderAdmin(); },
  confirmAssign(id) {
    const val = (document.getElementById('assign-input-' + id)?.value || '').trim();
    if (!val) { toast('Enter a name for permanent reservation.', 'error'); return; }
    db.assign(id, val);
    app.assignTarget = null;
    toast('Permanently reserved to ' + val + '!');
    app.renderAdmin();
  },
  unassignDevice(id) {
    const eq = db.findById(id);
    if (!eq) return;
    app._openModal('Release ' + eq.name + '?', 'Remove permanent reservation from ' + (eq.assignedTo || 'holder') + ' and return to available pool?', 'Release', false, () => {
      db.unassign(id); toast(eq.name + ' returned to pool.'); app.renderAdmin();
    });
  },
  toggleAdminScanner() {
    const el = document.getElementById('admin-reader');
    if (!el.classList.contains('hidden')) { el.classList.add('hidden'); cam.stop('admin'); app.scanPhase = 'idle'; return; }
    cam.stop('assoc');
    document.getElementById('assoc-badge-reader').classList.add('hidden');
    document.getElementById('assoc-scanner-hint').classList.add('hidden');
    el.classList.remove('hidden');
    app.scanPhase = 'admin_qr';
    cam.start('admin', 'admin-reader', 'qr', app._onScan);
  },
  renderAdmin() {
    const cat = document.getElementById('admin-cat-filter').value;
    const all = db.load();
    const filtered = cat === 'all' ? all : all.filter(e => e.category === cat);
    const el = document.getElementById('admin-eq-list');
    if (!filtered.length) {
      el.innerHTML = '<p class="text-sm text-slate-400 text-center py-6">No equipment found.</p>';
    } else {
      el.innerHTML = filtered.map(e => {
        const isAssigned = e.status === 'Assigned', isMissing = e.status === 'Missing', isOut = e.status === 'CheckedOut';
        const over = isOut && isOverdue(e.checkedOutAt);
        const isAssigning = app.assignTarget === e.id;
        const rowCls = isAssigned ? 'bg-violet-50 border-violet-200' : (isMissing || over) ? 'bg-red-50 border-red-200' : isOut ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200';
        const meta = escHtml(e.qrCode) + ' · ' + (isAssigned ? 'Reserved: ' + escHtml(e.assignedTo || '') : isOut ? escHtml(resolveName(e.checkedOutTo)) + ' (' + fmtDuration(Date.now() - e.checkedOutAt) + ')' : e.status);
        const btns = isAssigning
          ? '<div class="flex gap-1 items-center"><input id="assign-input-' + e.id + '" type="text" placeholder="Holder name" onkeydown="if(event.key===\\'Enter\\') app.confirmAssign(\\'' + e.id + '\\')" class="border border-violet-300 bg-white rounded-lg px-2 py-1 text-xs w-32" /><button onclick="app.confirmAssign(\\'' + e.id + '\\')" class="bg-violet-600 text-white rounded-lg p-1.5">' + icon('check', 'w-3.5 h-3.5') + '</button><button onclick="app.cancelAssign()" class="bg-slate-100 border border-slate-200 rounded-lg p-1.5">' + icon('x', 'w-3.5 h-3.5') + '</button></div>'
          : '<div class="flex gap-1.5 shrink-0">' + (isAssigned
            ? '<button onclick="app.unassignDevice(\\'' + e.id + '\\')" class="text-xs bg-white border border-violet-300 text-violet-700 rounded-lg px-2.5 py-1.5 font-semibold inline-flex items-center gap-1">' + icon('pin-off', 'w-3.5 h-3.5') + 'Release</button>'
            : '<button onclick="app.startAssign(\\'' + e.id + '\\')" class="text-xs bg-violet-50 border border-violet-300 text-violet-700 rounded-lg px-2.5 py-1.5 font-semibold inline-flex items-center gap-1">' + icon('pin', 'w-3.5 h-3.5') + 'Reserve</button>' +
              '<button onclick="app.setMissingStatus(\\'' + e.id + '\\')" class="text-xs border rounded-lg px-2.5 py-1.5 font-semibold ' + (isMissing ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-amber-50 border-amber-300 text-amber-800') + '">' + (isMissing ? 'Restore' : 'Missing') + '</button>') +
            '<button onclick="app.removeEquipment(\\'' + e.id + '\\')" class="bg-red-50 border border-red-200 text-red-600 rounded-lg p-1.5">' + icon('trash-2', 'w-3.5 h-3.5') + '</button></div>';
        return '<div class="flex flex-wrap items-center justify-between gap-2 border rounded-xl p-3 ' + rowCls + '"><div class="flex items-center gap-2.5 min-w-0 flex-1">' + catIcon(e.category, 'w-4 h-4 text-slate-600') + '<div class="min-w-0"><div class="text-sm font-semibold truncate">' + escHtml(e.name) + (over ? ' <span class="text-xs text-red-700 font-bold">&gt;12h</span>' : '') + '</div><div class="text-xs text-slate-500 font-mono truncate">' + meta + '</div></div></div>' + btns + '</div>';
      }).join('');
    }
    document.getElementById('admin-count').textContent = 'Showing ' + filtered.length + ' of ' + all.length + ' total devices';
    renderIcons();
  },

  addAssociate() {
    const name = document.getElementById('assoc-name').value.trim();
    const badgeCode = document.getElementById('assoc-badge').value.trim();
    if (!name || !badgeCode) { toast('Name and badge barcode are required.', 'error'); return; }
    const ex = dbAssoc.findByCode(badgeCode);
    if (ex) { toast('Badge already registered to ' + ex.name, 'error'); return; }
    dbAssoc.add({ id:uid(), name, badgeCode, addedAt:Date.now() });
    toast(name + ' registered!');
    document.getElementById('assoc-name').value = '';
    document.getElementById('assoc-badge').value = '';
    app.renderAssociates();
  },
  removeAssociate(id) {
    const a = dbAssoc.load().find(x => x.id === id);
    if (!a) return;
    dbAssoc.remove(id);
    toast(a.name + ' removed.');
    app.renderAssociates();
  },
  toggleAssocScanner() {
    const el = document.getElementById('assoc-badge-reader');
    const hint = document.getElementById('assoc-scanner-hint');
    if (!el.classList.contains('hidden')) { el.classList.add('hidden'); hint.classList.add('hidden'); cam.stop('assoc'); app.scanPhase = 'idle'; return; }
    cam.stop('admin');
    document.getElementById('admin-reader').classList.add('hidden');
    el.classList.remove('hidden');
    hint.classList.remove('hidden');
    app.scanPhase = 'admin_badge';
    cam.start('assoc', 'assoc-badge-reader', 'barcode', app._onScan);
  },
  renderAssociates() {
    const all = dbAssoc.load(), el = document.getElementById('assoc-list');
    el.innerHTML = !all.length
      ? '<p class="text-sm text-slate-400 text-center py-6 border border-dashed border-slate-200 rounded-xl">No associates registered yet.</p>'
      : all.map(a => '<div class="flex items-center gap-3 border border-slate-200 rounded-xl p-3 bg-white"><span class="text-wblue bg-blue-50 rounded-lg w-8 h-8 flex items-center justify-center">' + icon('badge-check', 'w-4 h-4') + '</span><div class="flex-1 min-w-0"><div class="text-sm font-semibold truncate">' + escHtml(a.name) + '</div><div class="text-xs text-slate-400 font-mono truncate">Badge: ' + escHtml(a.badgeCode) + '</div></div><button onclick="app.removeAssociate(\\'' + a.id + '\\')" class="bg-red-50 border border-red-200 text-red-600 rounded-lg p-1.5">' + icon('trash-2', 'w-3.5 h-3.5') + '</button></div>').join('');
    document.getElementById('assoc-count').textContent = all.length + ' registered';
    renderIcons();
  },

  exportJson() {
    const blob = new Blob([JSON.stringify({ exportedAt:new Date().toISOString(), equipment:db.load(), associates:dbAssoc.load() }, null, 2)], { type:'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'equipment-tracker-backup.json'; a.click();
    URL.revokeObjectURL(url);
    toast('Backup JSON downloaded.');
  },
  importJson(ev) {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        if (!Array.isArray(data.equipment) || !Array.isArray(data.associates)) throw new Error();
        db.save(data.equipment);
        dbAssoc.save(data.associates);
        app.renderAdmin();
        app.renderAssociates();
        toast('Backup imported!');
      } catch { toast('Invalid JSON backup file.', 'error'); }
    };
    reader.readAsText(file);
    ev.target.value = '';
  },

  init() {
    db.load();
    dbAssoc.load();
    const tick = () => {
      const el = document.getElementById('header-clock');
      if (el) el.textContent = new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
    };
    tick();
    setInterval(tick, 10000);
    setInterval(() => {
      if (app.view === 'dashboard') app.renderDashboard();
      if (app.view === 'scan' && app.scanPhase === 'idle') app._renderOverdueStrip();
    }, 30000);
    app.navigate('scan');
  },
};

document.addEventListener('DOMContentLoaded', () => app.init());
</script>
</body>
</html>`;
}
