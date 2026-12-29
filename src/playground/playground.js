// SPDX-License-Identifier: AGPL-3.0-only
import { runZymbol as runZymbolTw } from '../zymbol/zymbol.js';
import { runZymbolVM } from '../zymbol/zymbol_vm.js';
import { highlightCode } from './highlight.js';
import { readZyp } from '../zymbol/zyp.js';
import { makeResolver } from '../zymbol/module-resolver.js';
import { keyOf, RESIZE } from '../zymbol/keys.js';
import { cellsOf, inkOnLight } from './canvas-text.js';
import { createStore, dirOf, baseOf, USER } from './filestore.js';
import { createSidebar } from './sidebar.js';
import { loadCatalog, mountEntry, collectPackage, resolveDeepLink, deepLinkOf } from './catalog.js';
import { registerWebMcpTools } from './webmcp.js';
import { createHover } from './hover.js';
import { createProblems } from './problems.js';
import { createGutter } from './gutter.js';
import { initI18n, t, locale, setLocale, languageList, onLocaleChange } from '../i18n/i18n.js';

// ─── Editor sync ──────────────────────────────────────────────────────────────
const editor    = document.getElementById('editor');
const highlight = document.getElementById('editor-highlight');
const gutter    = createGutter({
  wrapper: document.getElementById('editor-wrapper'),
  editor,
  gutter: document.getElementById('editor-gutter'),
});

// Declared here, built at boot: syncHighlight runs before the wiring block and reaches for
// it with `?.`, which would still throw on a `let` that has not been evaluated yet.
let problems = null;
let hover    = null;

function syncHighlight() {
  const code = editor.value;
  highlight.innerHTML = highlightCode(code) + '\n';
  gutter.sync();
  // Rebuilding either layer threw away the diagnostic tints with it.
  problems?.remark();
  syncScroll();
}
function syncScroll() {
  highlight.scrollTop  = editor.scrollTop;
  highlight.scrollLeft = editor.scrollLeft;
  // Vertically only: the numbers are a ruler beside the code, not part of it.
  gutter.scroll();
}

editor.addEventListener('scroll', syncScroll);

// ─── File store + tabs ────────────────────────────────────────────────────────
//
// `store` keeps two lists: mounted files (visible to the module resolver and the sidebar)
// and open tabs (a subset). See filestore.js — the split is why mounting a 22-file package
// no longer opens 22 tabs.
const store = createStore({
  onChange: () => { renderFileTabs(); refreshRunUI(); sidebar?.render(); },
});

// ▶ Run always executes the focused tab — there is no second, hidden notion of "what runs".
//
// It used to execute a separate `runTarget`, the [[script]] the picker pointed at, which
// survived every tab switch: after loading GO.zyp, opening another file and pressing ▶ Run
// still launched GO, and the only way out was an "— active tab —" option in the picker that
// nobody found because nothing on screen said the picker outranked the editor. The picker is
// now a shortcut *to a script's tab*, so what it names and what runs can never disagree.
const scriptSelectEl = document.getElementById('zyp-script-select');
const argsInputEl    = document.getElementById('args-input');
const runBtnEl       = document.getElementById('run-btn');
let sidebar = null;

/** Rebuilds the [[script]] picker and points it at the tab ▶ Run will execute. */
function refreshScriptSelect() {
  const withScripts = store.mountList().filter(m => m.scripts?.length);
  if (!withScripts.length) {
    scriptSelectEl.style.display = 'none';
    scriptSelectEl.innerHTML = '';
    return;
  }
  const activeName = store.active()?.name ?? null;
  const isScript   = withScripts.some(m => m.scripts.some(s => s.path === activeName));
  scriptSelectEl.innerHTML = '';
  if (!isScript) {
    // The focused tab is not a [[script]] — a module of the package, a loose example, a file
    // of the user's own. It still is what runs, so it heads the list: the picker must never
    // name a program other than the one ▶ Run is about to execute.
    const cur = document.createElement('option');
    cur.value = '';
    cur.textContent = activeName ? baseOf(activeName) : '(no file)';
    scriptSelectEl.appendChild(cur);
  }
  for (const m of withScripts) {
    const group = document.createElement('optgroup');
    group.label = m.title;
    for (const s of m.scripts) {
      const opt = document.createElement('option');
      opt.value = s.path;
      opt.textContent = s.desc ? `${s.name} — ${s.desc}` : s.name;
      group.appendChild(opt);
    }
    scriptSelectEl.appendChild(group);
  }
  scriptSelectEl.value = isScript ? activeName : '';
  scriptSelectEl.style.display = '';
}

/** Names the file on the Run button, so "what will this run?" is answered before the click. */
function refreshRunButton() {
  const name = store.active()?.name;
  runBtnEl.title = name
    ? `Run ${baseOf(name)} — the focused tab (Ctrl+Enter)`
    : 'Run (Ctrl+Enter)';
}

function refreshRunUI() {
  refreshScriptSelect();
  refreshRunButton();
}

// Picking a script focuses its tab; ▶ Run then does what it always does. `refreshRunUI` runs
// via the store's onChange, so the picker re-syncs itself from the new active file.
scriptSelectEl.addEventListener('change', () => {
  const f = scriptSelectEl.value ? store.byName(scriptSelectEl.value) : null;
  if (f) openFile(f.id);
  else refreshRunUI();
});

// ─── Mounting examples and packages ──────────────────────────────────────────
//
// One path for every source of files — a catalog entry, an uploaded `.zyp`, a dropped `.zy`.
// The only decision that needs the user is what to do with unsaved edits the incoming copy
// would replace: silently preferring the stale edit means the program runs as a mix of
// package and leftover code with nothing on screen saying so.
function askOverwrite(conflicts) {
  return window.confirm(
    `${conflicts.length} open file(s) have unsaved edits that this would replace:\n\n` +
    conflicts.slice(0, 10).join('\n') +
    (conflicts.length > 10 ? `\n…and ${conflicts.length - 10} more` : '') +
    `\n\nOK — use the fresh copies (your edits are lost)\n` +
    `Cancel — keep your edits (it runs with them instead)`
  );
}

/**
 * Mounts a bundle and opens exactly one file from it.
 * @param {{id,title,root,files:Map,entryName,scripts,args,needs}} bundle
 * @param {{isBundle?:boolean, kind?:string, open?:string}} opts `open` is a mounted name to
 *   show instead of the bundle's entry file (a deep link into a package) — and since ▶ Run
 *   follows the tab, that file is then what runs; the package's `[[script]]`s stay one click
 *   away in the picker.
 */
function mountAndOpen(bundle, { isBundle = false, kind = 'dir', open = null } = {}) {
  flushEditor();
  const conflicts = store.conflictsWith(bundle);
  let overwriteDirty = false;
  if (conflicts.length) overwriteDirty = askOverwrite(conflicts);

  store.mountBundle({ ...bundle, isBundle, kind }, { overwriteDirty });
  if (bundle.args !== undefined) argsInputEl.value = bundle.args;

  const file = (open && store.byName(open)) || store.byName(bundle.entryName);
  if (file) openFile(file.id);
  else { renderFileTabs(); refreshRunUI(); sidebar?.render(); }

  if (conflicts.length && !overwriteDirty) {
    appendOutput(
      `(kept your unsaved edits in ${conflicts.length} file(s) — it will run with them, ` +
      `not with the original copies)`,
      'out-meta'
    );
  }
  return file;
}

/**
 * Rewrites the address bar to the entry that is showing, so the URL in the bar is always the
 * link to share — no copy button to find, no id to look up. Slashes stay literal
 * (`?open=games/classic/go.zyp`); only the segments are escaped, so a link keeps reading as
 * the path it is.
 */
function syncDeepLink(path) {
  if (!path) return;
  const pretty = path.split('/').map(encodeURIComponent).join('/');
  history.replaceState(null, '', `${location.pathname}?open=${pretty}${location.hash}`);
}

/**
 * @param {object} entry catalog entry
 * @param {{file?: string}} opts `file` opens one file of the entry instead of its entry file
 *   — that is what `?open=games/classic/go/核/盤.zy` resolves to.
 */
async function openCatalogEntry(entry, { file } = {}) {
  try {
    const bundle = await mountEntry(entry);
    // A link into a package can name a file the package no longer ships: say so and fall
    // back to the entry file rather than opening nothing.
    const wanted = file && bundle.files.has(file) ? file : null;
    const opened = mountAndOpen(bundle, {
      isBundle: !!(entry.dir || entry.zyp),
      kind: entry.zyp ? 'zyp' : 'dir',
      open: wanted,
    });
    if (file && !wanted) {
      appendOutput(`('${file}' is not in ${entry.title} — opened its entry file instead)`,
                   'out-meta');
    }
    syncDeepLink(wanted ?? deepLinkOf(entry));
    if (bundle.files.size > 1) {
      appendOutput(
        `(mounted '${entry.title}' — ${bundle.files.size} file(s)` +
        `${bundle.scripts.length ? `, ${bundle.scripts.length} script(s)` : ''}; ` +
        `opened ${opened ? baseOf(opened.name) : 'nothing'})`,
        'out-meta'
      );
    }
    sidebar?.closeDrawer();
  } catch (err) {
    clearOutput();
    appendOutput(`(could not load '${entry.title}': ${err.message ?? err})`, 'out-error');
  }
}

// ─── Tabs (open files only) ──────────────────────────────────────────────────
const fileTabsEl = document.getElementById('file-tabs');

function openFile(id) {
  const wasActive = store.activeId === id;
  flushEditor();
  const f = store.open(id);
  if (!f) return;
  editor.value = f.code;
  syncHighlight();
  // Only when the file actually changes: clicking the already-focused file in the tree
  // should not throw away the output you are looking at.
  if (!wasActive) clearOutput();
  renderFileTabs();
  sidebar?.render();
}

/** Writes the editor buffer back into the model without touching the dirty flag. */
function flushEditor() {
  store.syncActiveCode(editor.value);
}

function showActiveInEditor() {
  const f = store.active();
  editor.value = f ? f.code : '';
  syncHighlight();
}

function renderFileTabs() {
  fileTabsEl.innerHTML = '';
  for (const f of store.tabs()) {
    const tab = document.createElement('div');
    tab.className = 'ftab' + (f.id === store.activeId ? ' active' : '');
    tab.title = f.name;

    const nameSpan = document.createElement('span');
    nameSpan.className = 'ftab-name';
    // Label with the basename: mounted names are full relative paths
    // (`packages/go/核/盤.zy`) and would blow the tab strip apart.
    nameSpan.textContent = baseOf(f.name);

    const dot = document.createElement('span');
    dot.className = 'ftab-dot';
    dot.textContent = f.dirty ? '●' : '';
    dot.title = f.dirty ? 'Modified' : '';

    const closeBtn = document.createElement('button');
    closeBtn.className = 'ftab-close';
    closeBtn.textContent = '×';
    closeBtn.title = 'Close tab (the file stays mounted)';
    closeBtn.addEventListener('click', e => {
      e.stopPropagation();
      flushEditor();
      store.closeTab(f.id);
      showActiveInEditor();
    });

    tab.appendChild(nameSpan);
    tab.appendChild(dot);
    tab.appendChild(closeBtn);
    tab.addEventListener('click', () => openFile(f.id));
    tab.addEventListener('dblclick', e => { e.stopPropagation(); startRename(tab, nameSpan, f); });

    fileTabsEl.appendChild(tab);
  }

  const addBtn = document.createElement('button');
  addBtn.className = 'ftab-add';
  addBtn.textContent = '+';
  addBtn.title = 'New file';
  addBtn.addEventListener('click', () => newUserFile());
  fileTabsEl.appendChild(addBtn);

  const activeTab = fileTabsEl.querySelector('.ftab.active');
  if (activeTab) activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function newUserFile() {
  flushEditor();
  const f = store.newFile();
  editor.value = f.code;
  syncHighlight();
  clearOutput();
  renderFileTabs();
  sidebar?.render();
}

function startRename(tabEl, nameSpan, file) {
  if (tabEl.querySelector('.ftab-rename-input')) return;
  const inp = document.createElement('input');
  inp.type = 'text';
  inp.className = 'ftab-rename-input';
  inp.value = file.name;
  nameSpan.replaceWith(inp);
  inp.focus();
  inp.select();

  let committed = false;
  function commit() {
    if (committed) return;
    committed = true;
    store.rename(file.id, inp.value);
    renderFileTabs();
    sidebar?.render();
  }
  inp.addEventListener('blur', commit);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Enter')  { e.preventDefault(); commit(); }
    if (e.key === 'Escape') { committed = true; renderFileTabs(); }
  });
}

// Track edits → mark file dirty
editor.addEventListener('input', () => {
  syncHighlight();
  problems?.schedule();
  if (store.setActiveCode(editor.value)) {
    renderFileTabs();      // refresh the • marker the first time
    sidebar?.render();
  }
});

// Tab → 4 spaces
editor.addEventListener('keydown', e => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const s = editor.selectionStart, end = editor.selectionEnd;
    editor.value = editor.value.slice(0, s) + '    ' + editor.value.slice(end);
    editor.selectionStart = editor.selectionEnd = s + 4;
    syncHighlight();
    store.setActiveCode(editor.value);
  }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    runCode();
  }
});

// ─── Output ───────────────────────────────────────────────────────────────────
const outputEl = document.getElementById('output-content');

function appendOutput(text, cls = 'out-text') {
  const span = document.createElement('span');
  span.className = cls;
  span.textContent = text;
  outputEl.appendChild(span);
  outputEl.scrollTop = outputEl.scrollHeight;
}

function clearOutput() {
  outputEl.innerHTML = '';
}

// ─── TUI canvas support ───────────────────────────────────────────────────────
function ansi256Rgb(n) {
  const ANSI16 = [
    [0,0,0],[128,0,0],[0,128,0],[128,128,0],[0,0,128],[128,0,128],[0,128,128],[192,192,192],
    [128,128,128],[255,0,0],[0,255,0],[255,255,0],[0,0,255],[255,0,255],[0,255,255],[255,255,255],
  ];
  if (n < 16)  return ANSI16[n];
  if (n < 232) {
    n -= 16;
    const c = v => v === 0 ? 0 : v * 40 + 55;
    return [c(Math.floor(n / 36)), c(Math.floor(n / 6) % 6), c(n % 6)];
  }
  const v = (n - 232) * 10 + 8;
  return [v, v, v];
}
const ansi256ToRgb = n => `rgb(${ansi256Rgb(n)})`;

// Font stack for canvas text, read from the page's own `--mono` custom property so the TUI
// draws with exactly the fonts the rest of the playground uses. It used to be hardcoded
// here — three separate copies of `"JetBrains Mono","Courier New",monospace` — and drifted
// from the CSS once `pIqaD-qolqoS` was added to `--mono`: pIqaD is Private Use Area
// (U+F8D0–U+F8FF), so with no font in the stack that maps those code points, every Klingon
// glyph on the canvas fell back to tofu while the same text rendered fine in the editor.
const CANVAS_FONT_SIZE = 13;
function canvasFontStack() {
  const fromCss = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim();
  return fromCss || "'pIqaD-qolqoS','JetBrains Mono','Courier New',monospace";
}
function canvasFont(style = '') {
  return `${style}${CANVAS_FONT_SIZE}px ${canvasFontStack()}`;
}

// A canvas does not trigger webfont loading the way DOM text does: if nothing on the page
// has painted with the font yet, the first draw silently uses a fallback and never repaints.
// Ask for it explicitly, once, at startup.
document.fonts?.load(canvasFont())?.catch(() => {});

// Canvas pixels can't reference CSS custom properties, so these mirror --bg/--hi from :root
// and html.light in playground.css. Only the "no color given" default reacts to the site
// theme — an explicit ANSI color is kept, since a program that asked for a specific color
// should have it regardless of theme, unless it cannot be read: on the light background, with
// no background of its own, `inkOnLight` gives it enough contrast.
const TUI_BG_LIGHT = '#f8f8f8', TUI_BG_LIGHT_RGB = [248, 248, 248];
function tuiBg() { return document.documentElement.classList.contains('light') ? TUI_BG_LIGHT : '#0c0c0c'; }
function tuiFg() { return document.documentElement.classList.contains('light') ? '#111'    : '#ddd'; }

class BrowserTUI {
  constructor(canvas, outputDiv) {
    this.canvas       = canvas;
    this.wrap         = document.getElementById('tui-wrap');
    this.stopBtn      = document.getElementById('tui-stop-btn');
    this.inputBar     = document.getElementById('tui-input-bar');
    this.inputField   = document.getElementById('tui-input-field');
    this.keyBar       = document.getElementById('tui-key-bar');
    this.keyField     = document.getElementById('tui-key-field');
    this.keysBtn      = document.getElementById('tui-keys-btn');
    this.keyCloseBtn  = document.getElementById('tui-key-close');
    this.outputDiv    = outputDiv;
    this.ctx          = null;   // the frame being drawn: an offscreen canvas (GAP-ZYE-015)
    this.screen       = null;   // the canvas the user sees
    this.back         = null;
    this.dirty        = false;
    this.rows         = 0;
    this.cols         = 0;
    this.cellW        = 0;
    this.cellH        = 0;
    this.keyQueue     = [];
    this.keyWaiters   = [];
    this.keyListener  = null;
    this.active       = false;
    this.aborted      = false;
    this._sleepCancel     = null;
    this._inputResolve    = null;
    this._inputKeyHandler = null;
    this._touchStart      = null;
    this._touchMove       = null;
    this._touchEnd        = null;
    this._touchCancel     = null;
    this._keypadOpen      = false;
    this._keypadHandlers  = null;
    this.caret            = null;   // `>>~ (row, col)`: where the cursor is shown (D-16)
    this._resizeObs       = null;   // the panel's size, while `>>|` is open (D-17)
    this.caretEl          = null;
    // Pre-compute dimensions so >>? works even before >>| is entered
    this._measureCells();
  }

  _measureCells() {
    const tmp = document.createElement('canvas');
    const ctx = tmp.getContext('2d');
    ctx.font = canvasFont();
    this.cellW = Math.ceil(ctx.measureText('M').width) || 8;
    this.cellH = 16;
    // wrap is display:none in constructor — use output-panel (always visible)
    const panel = this.outputDiv?.parentElement;
    const w = (panel && panel.clientWidth)  || 600;
    const h = (panel && panel.clientHeight) || 400;
    this.cols = Math.max(10, Math.floor(w / this.cellW));
    this.rows = Math.max(5,  Math.floor(h / this.cellH));
  }

  enter() {
    // Show wrap first so clientWidth/Height are real
    this.outputDiv.style.display = 'none';
    this.wrap.classList.add('active');

    // The frame (GAP-ZYE-015, D-09): a program draws on `back`, offscreen, and the user
    // sees it when the program waits — `<<|`, `<<|?`, `@~`, `<<` — through `show()`. The
    // interpreter hands the page its turn every 16 ms while it computes, so drawing on the
    // visible canvas showed a screen half drawn, as a terminal does without a frame.
    this.screen = this.canvas.getContext('2d');
    this.back   = document.createElement('canvas');
    this.ctx    = this.back.getContext('2d');

    const w   = this.wrap.clientWidth  || 600;
    const h   = this.wrap.clientHeight || 400;
    const dpr = window.devicePixelRatio || 1;

    // HiDPI: buffer in physical pixels, draw in CSS pixels
    this.canvas.width        = Math.round(w * dpr);
    this.canvas.height       = Math.round(h * dpr);
    this.canvas.style.width  = w + 'px';
    this.canvas.style.height = h + 'px';
    this.back.width          = this.canvas.width;
    this.back.height         = this.canvas.height;
    this.ctx.scale(dpr, dpr);

    this.ctx.font = canvasFont();
    this.cellW = Math.ceil(this.ctx.measureText('M').width) || 8;
    this.cellH = 16;

    this.cols = Math.max(10, Math.floor(w / this.cellW));
    this.rows = Math.max(5,  Math.floor(h / this.cellH));

    this.canvas.focus();

    // Locked in for the whole session rather than read live: toggling the site theme
    // mid-game used to repaint only whatever got redrawn next (e.g. the cell under a moving
    // cursor), leaving the rest of an already-drawn board in the old colors — a patchwork.
    // There's no retained screen buffer to replay in full on a theme change, so the correct
    // "change everything, never just a piece of it" is to not change mid-session at all; the
    // new theme takes effect the next time a program enters TUI mode.
    this._bg = tuiBg();
    this._fg = tuiFg();

    this.ctx.fillStyle = this._bg;
    this.ctx.fillRect(0, 0, w, h);
    this.dirty = true;
    this.show();

    this.printRow = 1;
    this.printCol = 1;
    this.caret    = null;           // `>>|` begins with the cursor hidden (D-16)
    this.keyQueue        = [];
    this.lastMods        = 0;
    this.keyWaiters      = [];
    this.aborted         = false;
    this._sleepCancel    = null;
    this._inputResolve   = null;
    this._inputKeyHandler = null;
    this.keyListener = e => {
      // Either input surface takes over completely while it is open, or a physical keypress
      // would be delivered twice: once by this document-level listener and once by the
      // field's own handler.
      if (this.inputBar.classList.contains('active') || this._keypadOpen) return;
      const key = keyOf(e);
      if (key === null) return;        // a modifier on its own is not a key
      e.preventDefault();
      this._pushKey(key[0], key[1]);
    };
    document.addEventListener('keydown', this.keyListener);
    this._installKeypad();

    // Swipe gestures → arrow keys (mobile).
    //
    // Three things have to be true or the browser eats the gesture before we see it, and the
    // failure is directional, which is what makes it confusing: an upward finger swipe is the
    // canonical "scroll down" gesture, so it is the first one Chrome claims.
    //
    //   1. The listeners must be NON-passive. A passive listener cannot preventDefault(), so
    //      the browser stays free to treat the touch as a scroll, an overscroll/pull-to-
    //      refresh, or an edge back-navigation.
    //   2. `touchcancel` must be handled. Once the browser decides the gesture is a scroll it
    //      stops sending touchmove/touchend and sends touchcancel instead — with only a
    //      touchend handler the swipe is silently dropped.
    //   3. The direction must be decided during touchmove, as soon as the threshold is
    //      crossed, not on release. That fires the instant the player moves (it matters in a
    //      game) and it survives a cancel that arrives afterwards.
    //
    // `touch-action: none` on the canvas (playground.css) is the other half: it tells the
    // compositor not to consider pans on this element at all, so 1–2 rarely even trigger.
    const SWIPE_PX = 24;
    let _sx = 0, _sy = 0, _fired = false, _tracking = false;
    const emit = ch => this._pushKey(ch);

    this._touchStart = e => {
      if (this.inputBar.classList.contains('active')) return;
      if (e.touches.length > 1) { _tracking = false; return; }   // pinch/zoom: not ours
      _sx = e.touches[0].clientX;
      _sy = e.touches[0].clientY;
      _fired = false;
      _tracking = true;
      e.preventDefault();     // no double-tap zoom, no synthetic click, no scroll hand-off
    };
    this._touchMove = e => {
      if (!_tracking) return;
      e.preventDefault();
      if (_fired) return;
      const dx = e.touches[0].clientX - _sx;
      const dy = e.touches[0].clientY - _sy;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      if (Math.max(ax, ay) < SWIPE_PX) return;
      emit(ax > ay ? (dx > 0 ? '→' : '←') : (dy > 0 ? '↓' : '↑'));
      _fired = true;
    };
    this._touchEnd = e => {
      if (!_tracking) return;
      _tracking = false;
      if (e.cancelable) e.preventDefault();
      if (!_fired) emit('\n');                 // never moved far enough → tap → Enter
    };
    // A cancelled gesture is not a tap: emit nothing if the direction never fired, rather
    // than sending a spurious Enter (which, in a game, is usually "confirm").
    this._touchCancel = () => { _tracking = false; };

    this.canvas.addEventListener('touchstart',  this._touchStart,  { passive: false });
    this.canvas.addEventListener('touchmove',   this._touchMove,   { passive: false });
    this.canvas.addEventListener('touchend',    this._touchEnd,    { passive: false });
    this.canvas.addEventListener('touchcancel', this._touchCancel, { passive: true });

    this.active = true;
    // The panel changing size is `⤢` at `<<|` (D-17), as a terminal's window is.
    if (typeof ResizeObserver === 'function') {
      this._resizeObs = new ResizeObserver(() => this._onResize());
      this._resizeObs.observe(this.wrap);
    }
  }

  // The panel changed size. When the grid of cells changes, the canvases are
  // remade at the new size with what was drawn kept in its place — what no longer
  // fits is cut, as on a terminal's alternate screen — `>>?` answers the new size,
  // and the program is woken by `⤢`, once however many resizes it has not read.
  _onResize() {
    if (!this.active || !this.ctx) return;
    const w = this.wrap.clientWidth, h = this.wrap.clientHeight;
    if (!w || !h) return;                 // a collapsed panel has no size to report
    const cols = Math.max(10, Math.floor(w / this.cellW));
    const rows = Math.max(5,  Math.floor(h / this.cellH));
    if (rows === this.rows && cols === this.cols) return;
    const dpr = window.devicePixelRatio || 1;
    const old = this.back;
    this.back = document.createElement('canvas');
    this.back.width  = Math.round(w * dpr);
    this.back.height = Math.round(h * dpr);
    this.ctx = this.back.getContext('2d');
    this.ctx.fillStyle = this._bg;
    this.ctx.fillRect(0, 0, this.back.width, this.back.height);
    this.ctx.drawImage(old, 0, 0);
    this.ctx.scale(dpr, dpr);
    this.ctx.font = canvasFont();
    this.canvas.width        = this.back.width;
    this.canvas.height       = this.back.height;
    this.canvas.style.width  = w + 'px';
    this.canvas.style.height = h + 'px';
    this.rows = rows;
    this.cols = cols;
    this.dirty = true;
    this.show();
    const last = this.keyQueue[this.keyQueue.length - 1];
    if (!(last && last[0] === RESIZE)) this._pushKey(RESIZE, 0);
  }

  /** Queues one keypress and its modifiers (Shift 1, Alt 2, Ctrl 4), as the document-level key listener does. */
  _pushKey(ch, mods = 0) {
    if (this.keyWaiters.length > 0) this.keyWaiters.shift()([ch, mods]);
    else this.keyQueue.push([ch, mods]);
  }

  // ─── Keypad ────────────────────────────────────────────────────────────────
  //
  // A program reading `<<|` can ask for any character; on a touch device the only ones
  // reachable were the four arrows (swipe) and Enter (tap). Every package in the pool needs
  // more than that — `p` passes in GO, `q` quits, klingon_galaxy reads digits — so without
  // this those games are unplayable on a phone, not merely awkward.
  //
  // The field is an overlay, never part of the flex flow: `>>?` reports the canvas size and
  // programs lay their screen out from it, so reflowing the canvas after the program has
  // measured would leave a board drawn to a height that no longer exists.
  _installKeypad() {
    const open  = () => this._openKeypad();
    const close = () => this._closeKeypad();

    // A soft keyboard is not a keyboard. On Android, GBoard commonly reports `keydown` with
    // `key: 'Unidentified'` (keyCode 229) and delivers the real character only through the
    // input events, so reading `e.key` here would work on a desktop and silently do nothing
    // on the device this whole feature exists for. `beforeinput` carries the text, and
    // preventing it keeps the field empty so no visible string accumulates.
    const onBeforeInput = e => {
      if (e.inputType !== 'insertText' || !e.data) return;
      e.preventDefault();
      for (const ch of e.data) this._pushKey(ch);
    };
    // Belt and braces: some IMEs (and composition-based input) bypass beforeinput. Anything
    // that reaches the value is drained and the field reset.
    const onInput = () => {
      const v = this.keyField.value;
      if (!v) return;
      this.keyField.value = '';
      for (const ch of v) this._pushKey(ch);
    };
    // Keys that produce no text: these DO arrive reliably as keydown, on soft keyboards too.
    // Read through the same rule as a physical key (keys.js, D-13): a named key that is
    // not text — Unidentified, a lone modifier and anything the language does not name
    // are left to the input events.
    const onKeyDown = e => {
      if ([...e.key].length === 1) return;
      const key = keyOf(e);
      if (key === null || key[0] === '\0') return;
      e.preventDefault();
      // Escape closes the keypad rather than reaching the program: with the OS keyboard
      // covering half the screen, getting out has to be possible from the keyboard itself.
      if (e.key === 'Escape') { close(); return; }
      this._pushKey(key[0], key[1]);
    };

    this._keypadHandlers = { open, close, onBeforeInput, onInput, onKeyDown };
    this.keysBtn.addEventListener('click', open);
    this.keyCloseBtn.addEventListener('click', close);
    this.keyField.addEventListener('beforeinput', onBeforeInput);
    this.keyField.addEventListener('input', onInput);
    this.keyField.addEventListener('keydown', onKeyDown);
    this.keysBtn.classList.add('visible');
  }

  _openKeypad() {
    if (!this.active || this._keypadOpen) return;
    this._keypadOpen = true;
    this.keyBar.classList.add('active');
    this.keysBtn.classList.remove('visible');
    this.keyField.value = '';
    // focus() is what raises the device keyboard, and it only works inside the user gesture
    // that opened the keypad — hence the direct call rather than anything deferred.
    this.keyField.focus();
  }

  _closeKeypad() {
    if (!this._keypadOpen) return;
    this._keypadOpen = false;
    this.keyBar.classList.remove('active');
    this.keyField.value = '';
    this.keyField.blur();
    if (this.active) {
      this.keysBtn.classList.add('visible');
      this.canvas.focus();
    }
  }

  _removeKeypad() {
    const h = this._keypadHandlers;
    if (h) {
      this.keysBtn.removeEventListener('click', h.open);
      this.keyCloseBtn.removeEventListener('click', h.close);
      this.keyField.removeEventListener('beforeinput', h.onBeforeInput);
      this.keyField.removeEventListener('input', h.onInput);
      this.keyField.removeEventListener('keydown', h.onKeyDown);
      this._keypadHandlers = null;
    }
    this._keypadOpen = false;
    this.keyBar.classList.remove('active');
    this.keysBtn.classList.remove('visible');
    this.keyField.value = '';
    this.keyField.blur();
  }

  // The program waits: the user sees the frame, whole. Nothing drawn since the last
  // wait copies nothing.
  show() {
    if (!this.dirty || !this.screen) return;
    this.dirty = false;
    this.screen.setTransform(1, 0, 0, 1, 0, 0);
    this.screen.drawImage(this.back, 0, 0);
    this._placeCaret();
  }

  // `>>~ (row, col)` with nothing to print shows the cursor there, `null` hides it
  // (D-16). Like a terminal's, it moves when the user next sees the screen.
  setCaret(caret) {
    this.caret = caret;
    this.dirty = true;
  }

  // The cursor is an element over the canvas, not pixels in it: it blinks without
  // the frame being redrawn, and inverts whatever cell it stands on, as a block
  // cursor does in a terminal.
  _placeCaret() {
    if (!this.caretEl) {
      this.caretEl = document.createElement('div');
      this.caretEl.id = 'tui-caret';
      this.caretEl.setAttribute('aria-hidden', 'true');
      this.wrap.appendChild(this.caretEl);
    }
    const c = this.caret;
    if (!c || !this.active || c[0] > this.rows || c[1] > this.cols) {
      this.caretEl.style.display = 'none';
      return;
    }
    const st = this.caretEl.style;
    st.display = 'block';
    st.left   = (this.canvas.offsetLeft + Math.round((c[1] - 1) * this.cellW)) + 'px';
    st.top    = (this.canvas.offsetTop  + Math.round((c[0] - 1) * this.cellH)) + 'px';
    st.width  = Math.round(this.cellW) + 'px';
    st.height = Math.round(this.cellH) + 'px';
    // Restart the blink, so a cursor that moves is seen at once.
    this.caretEl.style.animation = 'none';
    void this.caretEl.offsetWidth;
    this.caretEl.style.animation = '';
  }

  leave() {
    this.show();
    if (this._resizeObs) { this._resizeObs.disconnect(); this._resizeObs = null; }
    this.caret = null;
    if (this.caretEl) this.caretEl.style.display = 'none';
    if (!this.active) return;
    this._removeKeypad();
    document.removeEventListener('keydown', this.keyListener);
    this.keyListener = null;
    if (this._touchStart)  this.canvas.removeEventListener('touchstart',  this._touchStart);
    if (this._touchMove)   this.canvas.removeEventListener('touchmove',   this._touchMove);
    if (this._touchEnd)    this.canvas.removeEventListener('touchend',    this._touchEnd);
    if (this._touchCancel) this.canvas.removeEventListener('touchcancel', this._touchCancel);
    this._touchStart  = null;
    this._touchMove   = null;
    this._touchEnd    = null;
    this._touchCancel = null;
    while (this.keyWaiters.length > 0) this.keyWaiters.shift()('\x1b');
    this.inputBar.classList.remove('active');
    this.wrap.classList.remove('active');
    this.outputDiv.style.display = '';
    this.active = false;
  }

  abort() {
    this.aborted = true;
    while (this.keyWaiters.length > 0) this.keyWaiters.shift()('\x1b');
    if (this._sleepCancel) { this._sleepCancel(); this._sleepCancel = null; }
    if (this._inputResolve) {
      if (this._inputKeyHandler) this.inputField.removeEventListener('keydown', this._inputKeyHandler);
      this._inputResolve('');
      this._inputResolve = null;
    }
  }

  readLine() {
    this.show();
    return new Promise(resolve => {
      // Two fields cannot share one device keyboard: whichever was focused last wins and the
      // other keeps a caret that no longer receives anything.
      this._closeKeypad();
      this.inputBar.classList.add('active');
      this.inputField.value = '';
      this.inputField.focus();
      this._inputResolve = val => {
        this.inputBar.classList.remove('active');
        this._inputResolve   = null;
        this._inputKeyHandler = null;
        this.canvas.focus();
        resolve(val);
      };
      const onKey = e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation(); // prevent Enter from leaking into canvas keyQueue
          const val = this.inputField.value;
          this.inputField.removeEventListener('keydown', onKey);
          if (this._inputResolve) this._inputResolve(val);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          this.inputField.removeEventListener('keydown', onKey);
          if (this._inputResolve) this._inputResolve('');
        } else {
          e.stopPropagation(); // block all typing from reaching canvas keyQueue
        }
      };
      this._inputKeyHandler = onKey;
      this.inputField.addEventListener('keydown', onKey);
    });
  }

  clear() {
    if (!this.ctx) return;
    this.dirty = true;
    this.ctx.fillStyle = this._bg;
    this.ctx.fillRect(0, 0, this.cols * this.cellW, this.rows * this.cellH);
    this.printRow = 1;
    this.printCol = 1;
  }

  // The ink of a cell: the color asked for, readable on the theme's own background.
  _ink(fg, bg) {
    if (fg === null || fg === undefined) return this._fg;
    if (this._bg !== TUI_BG_LIGHT || (bg !== null && bg !== undefined)) return ansi256ToRgb(fg);
    return `rgb(${inkOnLight(ansi256Rgb(fg), TUI_BG_LIGHT_RGB)})`;
  }

  // Draws one grapheme cluster in the `width` cells std/term says it takes (cellsOf). The two
  // have to agree: a program lays its screen out from std/term, and GO's stones (⚫ U+26AB)
  // were half moons while the canvas had a width table of its own.
  _drawChar(row, col, ch, width, bks, fg, bg) {
    if (!this.ctx || row < 1 || row > this.rows || col < 1 || col > this.cols) return;
    this.dirty = true;
    // Snap cell boundaries to integers to avoid sub-pixel accumulation
    const x  = Math.round((col - 1) * this.cellW);
    const y  = Math.round((row - 1) * this.cellH);
    const x2 = Math.round( col      * this.cellW);
    const y2 = Math.round( row      * this.cellH);
    const cw = x2 - x;
    const ch2 = y2 - y;
    const clipW = width === 1 ? cw : Math.round((col - 1 + width) * this.cellW) - x;
    // Only its own cells: every glyph is clipped to them, so there is no bleed to clear, and
    // clearing one pixel more left a line beside a character drawn over a row.
    this.ctx.fillStyle = (bg !== null && bg !== undefined) ? ansi256ToRgb(bg) : this._bg;
    this.ctx.fillRect(x, y, clipW, ch2);
    if (!ch || ch === ' ') return;
    let style = '';
    if (bks & 1) style += 'bold ';
    if (bks & 2) style += 'italic ';
    this.ctx.font = canvasFont(style);
    this.ctx.textBaseline = 'top';
    this.ctx.fillStyle = this._ink(fg, bg);
    // Clip to its cells: prevents glyph bleed into further neighbors
    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(x, y, clipW, ch2);
    this.ctx.clip();
    // A script the monospace font lacks comes from a proportional one: squeezed into its
    // cells rather than cut by the clip.
    if (ch.length === 1 && ch < '\x7f') this.ctx.fillText(ch, x, y + 1);
    else this.ctx.fillText(ch, x, y + 1, clipW);
    this.ctx.restore();
    if (bks & 4) {
      this.ctx.fillStyle = this._ink(fg, bg);
      this.ctx.fillRect(x, y + ch2 - 2, clipW, 1);
    }
  }

  // Positioned output (>>~) — draws at absolute position and updates streaming cursor
  // With no row and no column — `>>~ (,,, 196) > "red"` — it goes on from the cursor, as a
  // terminal does; it was drawn at row `null`, which is nowhere, and so was the next `>>`.
  printAt(row, col, text, bks, fg, bg) {
    if (!this.ctx) return;
    row ??= this.printRow;
    col ??= this.printCol;
    for (const { text: ch, width } of cellsOf(String(text))) {
      if (width === 0) continue;
      this._drawChar(row, col, ch, width, bks, fg, bg);
      col += width;
    }
    this.printRow = row;
    this.printCol = col;
  }

  // Streaming output (>>) — renders at current cursor position, continues after >>~ output
  print(text) {
    for (const { text: ch, width } of cellsOf(String(text))) {
      if (ch === '\n') { this.printRow++; this.printCol = 1; }
      else if (width > 0) {
        this._drawChar(this.printRow, this.printCol, ch, width, 0, null, null);
        this.printCol += width;
      }
    }
  }

  // `readKey` and `pollKey` answer with the character; the modifiers of the
  // key they last handed back are `lastMods`, which `<<| k, m` reads (D-14).
  async readKey() {
    this.show();
    const [ch, mods] = this.keyQueue.length > 0
      ? this.keyQueue.shift()
      : await new Promise(resolve => this.keyWaiters.push(resolve));
    this.lastMods = mods;
    return ch;
  }

  pollKey() {
    this.show();
    const [ch, mods] = this.keyQueue.length > 0 ? this.keyQueue.shift() : ['\0', 0];
    this.lastMods = mods;
    return ch;
  }

  getSize() { return [this.rows, this.cols]; }

}

// ─── Interactive input ────────────────────────────────────────────────────────
function inputFn() {
  return new Promise(resolve => {
    const line = document.createElement('div');
    line.className = 'out-input-line';

    const caret = document.createElement('span');
    caret.className = 'out-input-prompt';
    caret.textContent = '❮❮ ';

    const inp = document.createElement('input');
    inp.className = 'out-input-field';
    inp.type = 'text';
    inp.setAttribute('autocomplete', 'off');
    inp.setAttribute('spellcheck', 'false');

    line.appendChild(caret);
    line.appendChild(inp);
    outputEl.appendChild(line);
    outputEl.scrollTop = outputEl.scrollHeight;
    inp.focus();

    inp.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        // Cancel = EOF: typed input (<< ###(n) …) re-prompts until valid, so the
        // user needs a way out; the interpreter aborts like the CLI on closed stdin.
        inp.remove();
        line.remove();
        resolve(null);
        return;
      }
      if (e.key !== 'Enter') return;
      const value = inp.value;
      inp.remove();
      const val = document.createElement('span');
      val.className = 'out-input-value';
      val.textContent = value;
      line.appendChild(val);
      outputEl.appendChild(document.createTextNode('\n'));
      outputEl.scrollTop = outputEl.scrollHeight;
      resolve(value);
    });
  });
}

// ─── Module resolver: look up other MOUNTED files by full relative path ──────
//
// Mounted, not open: this is what lets a package run in full from a single tab. The
// resolver sees every mounted file, so `<# ../核/盤` finds 盤.zy whether or not it has a tab.
//
// An earlier version collapsed every import to its basename (`./核/盤` and `../核/盤` both
// became `盤.zy`), which worked by accident for flat single-directory examples but breaks in
// two real ways once mounted names are full relative paths (which they always are now):
//
//   1. Two same-named modules in different directories collide onto one file.
//   2. It never returned `resolvedPath`, so zymbol.js's module cache (keyed by the *raw,
//      un-normalized* import string when resolvedPath is absent) treated `./核/盤` and
//      `../核/盤` — the same file, imported from two different files — as two distinct
//      modules, loading and running it twice with two independent copies of its state.
//
// The path-normalizing logic lives in module-resolver.js (factored out so it can be
// unit-tested without a DOM); this just binds it to the store.
function buildModuleResolver(baseDir = '') {
  return makeResolver(name => store.codeOf(name), baseDir);
}

// ─── Parse CLI args (shell-like: spaces split, quotes group) ─────────────────
function parseCliArgs(str) {
  const args = [];
  let cur = '', quote = null;
  for (const ch of str) {
    if (quote) {
      if (ch === quote) quote = null;
      else cur += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ' ') {
      if (cur) { args.push(cur); cur = ''; }
    } else {
      cur += ch;
    }
  }
  if (cur) args.push(cur);
  return args;
}

// ─── Engine ───────────────────────────────────────────────────────────────────
// Two engines, one language. VM (the default since v0.0.11, as in the CLI):
// zymbol_vm.js compiles the program to the register VM's bytecode — the bytecode
// the Rust compiler builds — and runs it on a JavaScript port of the VM. TW:
// zymbol.js walks the tree, as the playground did before. The choice is kept per
// browser; `?engine=tw` or `?engine=vm` in the address sets it for that visit
// (`js` is read as `tw`). The VM needs the mounted files by name, for modules.
const ENGINE_KEY = 'zymbol.playground.engine';
const engineSelectEl = document.getElementById('engine-select');
let ENGINE = (() => {
  const asked = new URLSearchParams(location.search).get('engine');
  if (asked === 'vm') return 'vm';
  if (asked === 'tw' || asked === 'js') return 'tw';
  try { return localStorage.getItem(ENGINE_KEY) === 'tw' ? 'tw' : 'vm'; } catch { return 'vm'; }
})();
engineSelectEl.value = ENGINE;
engineSelectEl.addEventListener('change', () => {
  ENGINE = engineSelectEl.value === 'tw' ? 'tw' : 'vm';
  try { localStorage.setItem(ENGINE_KEY, ENGINE); } catch { /* private mode: this visit only */ }
});
const engineName = () => (ENGINE === 'vm' ? 'VM · zymbol_vm.js' : 'TW · zymbol.js');
const runZymbol = (src, inputFn, onOutput, resolver, filePath, tui = null, cliArgs = [], opts = {}) =>
  ENGINE === 'tw'
    ? runZymbolTw(src, inputFn, onOutput, resolver, filePath, tui, cliArgs, opts)
    : runZymbolVM(src, inputFn, onOutput, resolver, filePath, tui, cliArgs, { ...opts, readFile: name => store.codeOf(name) ?? null });

// ─── Run ──────────────────────────────────────────────────────────────────────
// Set below by the "Split panel + output toggle" block once it wires up the Output panel.
// A plain closure bridge rather than a custom event: runCode only ever fires from a click,
// long after that block has already run at module load, so the assignment always lands
// before this is ever called.
let expandOutputPanel = () => {};

// While a program runs, ▶ Run is ■ Stop: the VM has no step ceiling (zymbol.js
// stops a loose program at 50 000 steps), so a loop that never ends is ended here.
let running = null;   // { stop() } while a program runs

async function runCode() {
  if (running) { running.stop(); return; }
  expandOutputPanel();
  clearOutput();
  // A card left hanging over the editor while the program runs is stale by definition.
  hover?.hide();

  // The model is only written back on tab switches and on `input`, so flush first: pressing
  // Run must always execute what is on screen, not the last copy the model happened to see.
  flushEditor();

  // What runs is the focused tab, always. See the picker's comment above.
  const active = store.active();
  const src = (active?.code ?? '').trim();
  if (!src) { appendOutput('(empty program)', 'out-meta'); return; }
  // Resolve against the active file's own directory, not the root: imports resolve relative
  // to the file containing them (the CLI's rule, ModulePath::resolve_from), and with a
  // package mounted the focused tab can itself be a nested module (e.g. 表示/描画.zy) whose
  // `../核/盤` only resolves correctly relative to 表示/.
  const resolver    = buildModuleResolver(dirOf(active?.name ?? ''));
  const displayPath = active?.name ?? null;
  // A package or multi-file project is typically a real program (a board being drawn, a small
  // tournament), not the single-statement snippets the default limits were sized for. A loose
  // file keeps zymbol.js's defaults.
  const activeMount = active ? store.mountOf(active) : null;
  const execOpts    = activeMount?.bundle ? { maxSteps: 2_000_000, maxBytes: 2_000_000 } : {};

  const cliArgs = parseCliArgs(argsInputEl.value);
  const tui = new BrowserTUI(
    document.getElementById('tui-canvas'),
    outputEl
  );
  const stopBtn = document.getElementById('tui-stop-btn');
  const onStop = () => tui.abort();
  stopBtn.addEventListener('click', onStop);
  const runBtn = document.getElementById('run-btn');
  const runLabel = runBtn.innerHTML;
  let stopped = false;
  running = { stop() { stopped = true; tui.abort(); } };
  runBtn.innerHTML = '■ Stop';
  engineSelectEl.disabled = true;
  // Route << input through canvas bar when TUI is active
  const activeInputFn = () => tui.active ? tui.readLine() : inputFn();
  const t0 = performance.now();
  try {
    await runZymbol(src, activeInputFn, text => appendOutput(text), resolver, displayPath, tui, cliArgs,
      { ...execOpts, shouldStop: () => stopped });
    if (stopped) appendOutput(`\n— stopped · ${engineName()} —`, 'out-meta');
    else if (!tui.aborted) appendOutput(`\n— done · ${engineName()} · ${Math.round(performance.now() - t0)} ms —`, 'out-meta');
  } catch (err) {
    tui.leave();
    if (!tui.aborted) appendOutput('\n' + (err.message ?? String(err)), 'out-error');
  } finally {
    stopBtn.removeEventListener('click', onStop);
    running = null;
    runBtn.innerHTML = runLabel;
    engineSelectEl.disabled = false;
  }
}

document.getElementById('run-btn').addEventListener('click', runCode);
document.getElementById('clear-code-btn').addEventListener('click', () => {
  editor.value = '';
  syncHighlight();
  store.clearActive();
});

// ─── Download active file ─────────────────────────────────────────────────────
document.getElementById('download-btn').addEventListener('click', () => {
  flushEditor();
  const f = store.active();
  if (!f) return;
  const blob = new Blob([f.code], { type: 'text/plain' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: baseOf(f.name) });
  a.click();
  URL.revokeObjectURL(url);
});

// ─── Upload .zy files / .zyp packages ────────────────────────────────────────
const uploadInput = document.getElementById('upload-input');

document.getElementById('upload-btn').addEventListener('click', () => uploadInput.click());

uploadInput.addEventListener('change', async () => {
  const picked = [...uploadInput.files];
  uploadInput.value = '';          // reset so the same file can be re-uploaded
  if (!picked.length) return;

  const loose = [];
  for (const file of picked) {
    if (file.name.endsWith('.zyp')) await uploadZyp(file);
    else loose.push(file);
  }
  if (!loose.length) return;

  flushEditor();
  let firstId = null;
  for (const file of loose) {
    const name = file.name.endsWith('.zy') ? file.name : file.name + '.zy';
    const code = await file.text();
    // Reuse an empty, untouched tab rather than leaving a stray prog1.zy behind.
    const active = store.active();
    let f;
    if (!firstId && active && !active.dirty && active.code.trim() === '' && active.origin === USER) {
      store.rename(active.id, name);
      active.code = code;
      f = active;
    } else {
      f = store.mount(name, code, { origin: USER });
    }
    firstId ??= f.id;
    store.open(f.id, { activate: false });
  }
  if (firstId) openFile(firstId);
});

/**
 * A `.zyp` picked from disk takes exactly the same path as a catalog package entry —
 * mounted under the archive's own name, one tab opened, scripts in the picker.
 */
async function uploadZyp(file) {
  const root = file.name.replace(/\.zyp$/, '');
  try {
    const pkg = await readZyp(await file.arrayBuffer());
    const { files, scripts, entryName } = collectPackage(pkg, root);
    mountAndOpen({
      id: 'upload:' + root, title: pkg.manifest.package?.name ?? root,
      root, files, entryName, scripts,
    }, { isBundle: true, kind: 'zyp' });
    appendOutput(
      `(mounted package '${pkg.manifest.package?.name ?? file.name}' — ` +
      `${files.size} file(s), ${scripts.length} script(s))`,
      'out-meta'
    );
  } catch (err) {
    appendOutput(`(failed to read ${file.name}: ${err.message ?? err})`, 'out-error');
  }
}

document.getElementById('clear-output-btn').addEventListener('click', clearOutput);

// ─── Sidebar: WORKSPACE + the example catalog ───────────────────────────────
sidebar = createSidebar({
  store,
  hooks: {
    openEntry: openCatalogEntry,
    openFile,
    newFile: newUserFile,
    isRunTarget: path => store.active()?.name === path,
    renameFile(id) {
      // The tab strip owns inline renaming; from the tree, focus the tab and start there.
      openFile(id);
      const tab = fileTabsEl.querySelector('.ftab.active');
      const name = tab?.querySelector('.ftab-name');
      const f = store.byId(id);
      if (tab && name && f) startRename(tab, name, f);
    },
    runScript(mount, script) {
      // Focus the script's tab first: ▶ Run and this button must launch the same file.
      const f = store.byName(script.path);
      if (f) openFile(f.id);
      sidebar.closeDrawer();
      runCode();
    },
    unmountFile(id) {
      const f = store.byId(id);
      if (f?.dirty && !window.confirm(`'${f.name}' has unsaved edits. Unmount anyway?`)) return;
      flushEditor();
      store.unmount(id);
      showActiveInEditor();
    },
    unmountBundle(originId) {
      const m = store.mountList().find(x => x.id === originId);
      const dirty = store.all().filter(f => f.origin === originId && f.dirty);
      if (dirty.length && !window.confirm(
            `${dirty.length} file(s) of '${m?.title ?? originId}' have unsaved edits. ` +
            `Unmount anyway?`)) return;
      flushEditor();
      store.unmountBundle(originId);
      showActiveInEditor();
    },
  },
});

// ─── Theme toggle ─────────────────────────────────────────────────────────────
const themeBtn  = document.getElementById('theme-toggle');
const themeIcon = themeBtn;

function applyTheme(light) {
  document.documentElement.classList.toggle('light', light);
  themeIcon.textContent = light ? '🌙' : '☀️';
  localStorage.setItem('zy-theme', light ? 'light' : 'dark');
}

themeBtn.addEventListener('click', () => {
  applyTheme(!document.documentElement.classList.contains('light'));
});
applyTheme(document.documentElement.classList.contains('light'));

// ─── Reading help: hover cards and the problems strip ─────────────────────────

/** Puts the caret on a line and scrolls it into view — what a diagnostic click does. */
function gotoLine(line) {
  const lines = editor.value.split('\n');
  let offset = 0;
  for (let i = 0; i < Math.min(line - 1, lines.length); i++) offset += lines[i].length + 1;
  editor.focus();
  editor.setSelectionRange(offset, offset + (lines[line - 1]?.length ?? 0));

  const lineHeight = parseFloat(getComputedStyle(editor).lineHeight) || 20;
  const target = (line - 1) * lineHeight;
  // Only scroll when the line is not already on screen: yanking the view for a line the
  // reader is looking at is worse than not scrolling.
  if (target < editor.scrollTop || target > editor.scrollTop + editor.clientHeight - lineHeight) {
    editor.scrollTop = Math.max(0, target - editor.clientHeight / 3);
  }
  syncScroll();
}

problems = createProblems({
  panel:        document.getElementById('problems'),
  list:         document.getElementById('problems-list'),
  countEl:      document.getElementById('problems-count'),
  titleEl:      document.getElementById('problems-title'),
  toggleBtn:    document.getElementById('problems-toggle'),
  warningsBox:  document.getElementById('problems-warnings'),
  warningsText: document.getElementById('problems-warnings-text'),
  highlight,
  gutter,
  getSource: () => editor.value,
  gotoLine,
});

hover = createHover({
  editor,
  highlight,
  wrapper: document.getElementById('editor-wrapper'),
  card:    document.getElementById('hover-card'),
  getSource: () => editor.value,
});

const checkBtn = document.getElementById('check-btn');
checkBtn.addEventListener('click', () => problems.run());
editor.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.shiftKey && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    problems.run();
  }
});

// ─── Language ─────────────────────────────────────────────────────────────────
//
// The picker offers every language the site has, in two tiers: the ones with a full
// playground catalogue, and the rest — which keep an English interface but get their own
// word for the 16 concepts the landing page already translates everywhere. Saying so in
// the picker is the honest version of a 111-entry list where most entries change little.
const langSelect = document.getElementById('lang-select');

function buildLanguagePicker(current) {
  const langs = languageList();
  if (!langs.length) { langSelect.style.display = 'none'; return; }

  langSelect.innerHTML = '';
  const full = document.createElement('optgroup');
  full.label = t('ui.languageFull');
  const partial = document.createElement('optgroup');
  partial.label = t('ui.languageLabels');

  for (const l of langs) {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = l.native;
    (l.full ? full : partial).appendChild(opt);
  }
  if (full.children.length) langSelect.appendChild(full);
  if (partial.children.length) langSelect.appendChild(partial);
  langSelect.value = current;
  langSelect.title = t('ui.languageTitle');
}

langSelect.addEventListener('change', () => setLocale(langSelect.value));

/**
 * Re-labels the parts of the chrome that are translated. Cards and lists redraw themselves.
 *
 * Direction is set on the elements that hold translated prose — the hover card and the
 * problems strip — and deliberately not on the document: an Arabic reader on the
 * symbol-labels tier still has an English interface, and mirroring the whole editor around
 * it would move the panels, the split handle and the drag arithmetic for the sake of two
 * cards. A full RTL catalogue can revisit that with the layout in hand.
 */
function applyLocaleToChrome() {
  checkBtn.textContent = `✓ ${t('ui.check')}`;
  checkBtn.title = t('ui.checkTitle');
  buildLanguagePicker(locale());
}
onLocaleChange(applyLocaleToChrome);

// ─── Boot ─────────────────────────────────────────────────────────────────────
//
// Two phases, because clean example files are not persisted (see filestore.js): the local
// state comes back synchronously, then the catalog is fetched and the previously mounted
// entries are re-mounted from `examples/`.
const restore = store.load();
showActiveInEditor();
renderFileTabs();
refreshRunUI();
sidebar.render();

(async function boot() {
  // Before anything renders a word: the picker, the check button and every card built
  // below all read from the catalogue, and relabelling them afterwards would show the
  // reader an English flash of an interface they asked for in their own language.
  await initI18n();
  applyLocaleToChrome();

  let catalog;
  try {
    catalog = await loadCatalog();
    sidebar.setCatalog(catalog);
  } catch (err) {
    sidebar.setError(String(err.message ?? err));
    return;
  }

  // Re-mount what was mounted last session, without stealing focus or clobbering edits:
  // a persisted dirty copy of an example file already sits in the store and wins.
  for (const id of restore.mountIds) {
    const entry = catalog.byId.get(id);
    if (!entry) continue;                     // entry renamed or retired since
    try {
      const bundle = await mountEntry(entry);
      store.mountBundle({ ...bundle, isBundle: !!(entry.dir || entry.zyp),
                         kind: entry.zyp ? 'zyp' : 'dir' });
    } catch { /* offline or moved — the tree just won't show it */ }
  }
  for (const name of restore.openNames) {
    const f = store.byName(name);
    if (f) store.open(f.id, { activate: false });
  }
  const active = restore.activeName ? store.byName(restore.activeName) : null;
  if (active) store.open(active.id);
  refreshRunUI();
  showActiveInEditor();
  renderFileTabs();
  sidebar.render();

  // WebMCP — let an agent driving this browser use the playground instead of only reading
  // it. Registered here because the tools need the catalog, and no-ops entirely where
  // navigator.modelContext does not exist, which today is nearly everywhere.
  registerWebMcpTools({
    // Headless: the agent's program runs in the same engine as ▶ Run, against the same
    // mounted files, but never overwrites what the person has open.
    runSource: async (source) => {
      let out = '';
      try {
        await runZymbol(source, inputFn, text => { out += text; }, buildModuleResolver(''), 'agent.zy');
      } catch (err) {
        out += `\n${err.message ?? String(err)}`;
      }
      appendOutput(out, 'out-text');
      return out;
    },
    getEditor: () => {
      flushEditor();
      const active = store.active();
      return { name: active?.name ?? null, code: active?.code ?? '' };
    },
    setEditor: (source) => {
      editor.value = source;
      syncHighlight();
      store.setActiveCode(source);
    },
    listExamples: (query) => {
      const q = query?.toLowerCase();
      const out = [];
      for (const group of catalog.groups ?? []) {
        for (const cat of group.categories ?? []) {
          for (const entry of cat.entries ?? []) {
            const path = deepLinkOf(entry);
            const hay = `${path} ${entry.title ?? ''} ${entry.desc ?? ''}`.toLowerCase();
            if (!q || hay.includes(q)) out.push({ path, title: entry.title ?? path, desc: entry.desc });
          }
        }
      }
      return out;
    },
    openExample: async (path) => {
      const hit = resolveDeepLink(catalog, path);
      if (!hit) return `No example at '${path}'. Call zymbol_list_examples for valid paths.`;
      await openCatalogEntry(hit.entry, { file: hit.file });
      const active = store.active();
      return `Opened ${active?.name ?? path}.`;
    },
    note: (text) => appendOutput(text, 'out-meta'),
  });

  // Deep link, so docs, the course, the landing page — or anyone sharing a game — can point
  // at one entry instead of "open the playground and scroll". Two forms:
  //
  //   ?open=games/classic/go.zyp        by path under examples/, the form the address bar
  //   ?open=rosetta-stone/klingon.zy    shows and the one worth sharing
  //   ?example=pkg-go                   by catalog id — the original form, still honoured
  //
  const params     = new URLSearchParams(location.search);
  const wantedPath = params.get('open');
  const wantedId   = params.get('example');
  if (wantedPath) {
    const hit = resolveDeepLink(catalog, wantedPath);
    if (hit) await openCatalogEntry(hit.entry, { file: hit.file });
    else appendOutput(`(no example at '${wantedPath}')`, 'out-error');
  } else if (wantedId) {
    const entry = catalog.byId.get(wantedId);
    if (entry) await openCatalogEntry(entry);
    else appendOutput(`(unknown example '${wantedId}')`, 'out-error');
  }
})();

// ─── Playground notice ────────────────────────────────────────────────────────
(function () {
  const NOTICE_KEY = 'zy-pg-notice-seen';
  const backdrop   = document.getElementById('pg-notice-backdrop');
  const okBtn      = document.getElementById('pg-notice-ok');

  function dismiss() {
    backdrop.classList.add('hidden');
    localStorage.setItem(NOTICE_KEY, '1');
  }

  if (!localStorage.getItem(NOTICE_KEY)) {
    backdrop.classList.remove('hidden');
  }

  document.getElementById('pg-about-btn').addEventListener('click', () => {
    backdrop.classList.remove('hidden');
  });

  okBtn.addEventListener('click', dismiss);
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) dismiss();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) dismiss();
  });
})();

// ─── Split panel + output toggle ─────────────────────────────────────────────
(function () {
  // #split, not #playground: the drag positions the divider as a percentage of the
  // editor+output area, which no longer spans the whole row now that the sidebar is in it.
  const playgroundEl     = document.getElementById('split');
  const editorPanel      = document.getElementById('editor-panel');
  const outputPanel      = document.getElementById('output-panel');
  const splitHandle      = document.getElementById('split-handle');
  const toggleOutputBtn  = document.getElementById('toggle-output-btn');
  const layoutToggleBtn  = document.getElementById('layout-toggle-btn');

  const LS_LAYOUT = 'zy-split-layout'; // desktop-only preference: 'row' (side) or 'column' (bottom)

  let dragging      = false;
  let outputHidden  = false;
  let savedEditorPct = 50;
  let userLayout = localStorage.getItem(LS_LAYOUT) === 'column' ? 'column' : 'row';

  function isMobile() { return window.innerWidth <= 700; }
  // Mobile is always stacked (no room for side-by-side); on desktop it's the user's call.
  function isStacked() { return isMobile() || userLayout === 'column'; }

  function applyLayoutClass() {
    playgroundEl.classList.toggle('stacked', isStacked());
  }

  // Icon depicts the destination layout (a square with the half where output would land
  // filled in), not the current one — same "shows where it's going" convention as most
  // IDE panel-move icons.
  function updateLayoutBtnIcon() {
    if (!layoutToggleBtn) return;
    if (userLayout === 'column') {
      layoutToggleBtn.textContent = '◨';
      layoutToggleBtn.title = 'Move output to the side';
    } else {
      layoutToggleBtn.textContent = '⬓';
      layoutToggleBtn.title = 'Move output to the bottom';
    }
  }

  // Chevron points toward the edge the panel is collapsing to (output is the rightmost/
  // bottommost panel), so it reads as "this button pushes the boundary that way".
  function updateToggleIcon() {
    if (outputHidden) {
      toggleOutputBtn.textContent = isStacked() ? '▲' : '◀';
      toggleOutputBtn.title = 'Show output';
    } else {
      toggleOutputBtn.textContent = isStacked() ? '▼' : '▶';
      toggleOutputBtn.title = 'Hide output';
    }
  }

  function showOutput() {
    if (!outputHidden) return;
    outputPanel.classList.remove('output-collapsed');
    splitHandle.classList.remove('output-collapsed');
    editorPanel.style.flex = `0 0 ${savedEditorPct}%`;
    outputPanel.style.flex = `0 0 ${100 - savedEditorPct}%`;
    outputHidden = false;
    updateToggleIcon();
  }

  toggleOutputBtn.addEventListener('click', () => {
    if (outputHidden) {
      showOutput();
      return;
    }
    const pgRect  = playgroundEl.getBoundingClientRect();
    const edRect  = editorPanel.getBoundingClientRect();
    savedEditorPct = isStacked()
      ? (edRect.height / pgRect.height) * 100
      : (edRect.width  / pgRect.width)  * 100;
    editorPanel.style.flex = '1 1 auto';
    outputPanel.style.flex = '';
    outputPanel.classList.add('output-collapsed');
    splitHandle.classList.add('output-collapsed');
    outputHidden = true;
    updateToggleIcon();
  });

  // Running a program while Output is collapsed should surface the result rather than
  // silently write into a strip the user can't see.
  expandOutputPanel = showOutput;

  // Desktop-only: mobile hides this button entirely (see CSS) since there's no side-by-side
  // option to switch to. Toggling clears any dragged split percentage and collapse state —
  // a ratio dragged along one axis isn't a meaningful default for the other.
  layoutToggleBtn?.addEventListener('click', () => {
    userLayout = userLayout === 'column' ? 'row' : 'column';
    localStorage.setItem(LS_LAYOUT, userLayout);
    applyLayoutClass();
    updateLayoutBtnIcon();
    if (outputHidden) {
      outputPanel.classList.remove('output-collapsed');
      splitHandle.classList.remove('output-collapsed');
      outputHidden = false;
    }
    editorPanel.style.flex = '';
    outputPanel.style.flex = '';
    updateToggleIcon();
  });

  // Drag start
  function onDragStart(e) {
    if (outputHidden) return;
    dragging = true;
    splitHandle.classList.add('dragging');
    playgroundEl.classList.add('dragging');
    document.body.style.userSelect = 'none';
    if (e.cancelable) e.preventDefault();
  }

  // Drag move
  function onDragMove(clientX, clientY) {
    if (!dragging) return;
    const pgRect = playgroundEl.getBoundingClientRect();
    let pct = isStacked()
      ? ((clientY - pgRect.top)  / pgRect.height) * 100
      : ((clientX - pgRect.left) / pgRect.width)  * 100;
    pct = Math.max(15, Math.min(85, pct));
    editorPanel.style.flex = `0 0 ${pct}%`;
    outputPanel.style.flex = `0 0 ${100 - pct}%`;
  }

  // Drag end
  function onDragEnd() {
    if (!dragging) return;
    dragging = false;
    splitHandle.classList.remove('dragging');
    playgroundEl.classList.remove('dragging');
    document.body.style.userSelect = '';
  }

  splitHandle.addEventListener('mousedown',  e => onDragStart(e));
  splitHandle.addEventListener('touchstart', e => onDragStart(e), { passive: false });
  document.addEventListener('mousemove',  e => onDragMove(e.clientX, e.clientY));
  document.addEventListener('touchmove',  e => { const t = e.touches[0]; onDragMove(t.clientX, t.clientY); }, { passive: true });
  document.addEventListener('mouseup',   onDragEnd);
  document.addEventListener('touchend',  onDragEnd);

  // Keep everything in sync as the viewport crosses the mobile breakpoint.
  window.addEventListener('resize', () => {
    applyLayoutClass();
    updateToggleIcon();
  });
  applyLayoutClass();
  updateLayoutBtnIcon();
  updateToggleIcon();
})();

