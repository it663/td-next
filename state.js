// =============================================================
// state.js
// Constants, app state, shared helpers, local storage, toast.
// Must load first — everything else depends on these.
// =============================================================
'use strict';

// ----- App constants -----
const STORAGE_KEY = 'tdnext_tasks_v3';
const STATUSES = ['progress', 'done', 'future'];
const STATUS_LABEL = {
  progress: 'กำลังดำเนินการ',
  done:     'เสร็จแล้ว',
  future:   'วางแผนในอนาคต'
};
const PRIORITY_LABEL = { high: 'สูง', med: 'กลาง', low: 'ต่ำ' };
const TEAMS = [
  'Technology & R&D',
  'Sales & Business Development',
  'Customer Success / Support',
  'Technical'
];
const MAX_IMAGES = 10;
const MAX_IMAGE_DIM = 1200;
const IMAGE_QUALITY = 0.85;

// ----- App state -----
let tasks = loadTasks();
let editingId = null;
let editingImages = [];
let currentImageIndex = 0;
let activePriorityFilter = 'all';
let activeTeamFilter = 'all';
let searchQuery = '';
let activeView = 'board';
let timelineScale = 'day';
let editingTargetVersion = null; // null = update (new revision), 'inplace' = edit current, number = edit revision
let currentPreviewVersion = 'current';

// ----- Helpers -----
function uid() {
  return 't_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}

// Owner can be array (new format) or string (legacy). Always return clean array of team names.
function getTeams(t) {
  if (!t) return [];
  const v = t.owner;
  if (Array.isArray(v)) return v.map(s => String(s).trim()).filter(Boolean);
  if (typeof v === 'string' && v.trim()) {
    return v.split(/[,;·]\s*|\s*\/\s*/).map(s => s.trim()).filter(Boolean);
  }
  return [];
}
function formatTeams(arr) {
  if (!Array.isArray(arr)) arr = getTeams({ owner: arr });
  return arr.join(', ');
}

function seedTasks() { return []; }

function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return '';
  return d.toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}
function isOverdue(iso, status) {
  if (!iso || status === 'done') return false;
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(iso + 'T00:00:00');
  return d < today;
}
function fmtTimestamp(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  } catch (e) { return iso; }
}

// ----- Image helpers -----
// Image object shape:
//   - Supabase: { url: 'https://...', path: 'img_xxx.jpg' }
//   - Pending upload (local only): { dataUrl: 'data:image/...' }
//   - Legacy string: 'data:image/...'
function normalizeImage(img) {
  if (!img) return null;
  if (typeof img === 'string') return { dataUrl: img };
  return img;
}
function getImageSrc(img) {
  img = normalizeImage(img);
  if (!img) return null;
  if (img.url) return img.url;
  if (img.dataUrl) return img.dataUrl;
  return null;
}
function setImageElement(imgEl, img, onLoaded) {
  img = normalizeImage(img);
  if (!img) { imgEl.src = ''; return; }
  const src = img.url || img.dataUrl;
  if (src) {
    imgEl.src = src;
    if (onLoaded) onLoaded();
  } else {
    imgEl.src = '';
    imgEl.alt = '✗ ไม่มีรูป';
  }
}

// ----- Storage (local) -----
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return seedTasks();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return seedTasks();
    return parsed;
  } catch (e) {
    return seedTasks();
  }
}
function saveTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (e) {
    toast('บันทึกไม่สำเร็จ — พื้นที่เต็ม');
  }
  // Schedule cloud sync (Supabase) — function lives in supabase.js
  if (typeof scheduleCloudSync === 'function') scheduleCloudSync();
}

// ----- Toast -----
let toastTimer;
function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}
