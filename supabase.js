// =============================================================
// supabase.js
// Cloud storage via Supabase: shared task data in Postgres,
// images in Storage bucket, real-time sync across team.
// Depends on: state.js (uses tasks, render, toast)
// =============================================================
'use strict';

// ----- Configuration -----
const SUPABASE_URL = 'https://zmlrwybrjoyafsbvqzua.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InptbHJ3eWJyam95YWZzYnZxenVhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0MzcxNTUsImV4cCI6MjA5NTAxMzE1NX0.iVFsI1dMCl6et6PKP7wePr_0Kk5X575rpgAt_dAfOs4';
const STORAGE_BUCKET = 'task-images';

// ----- Module state -----
let supabaseClient = null;
let cloudSyncTimer = null;
let cloudIsSyncing = false;
let cloudRealtimeChannel = null;
let lastCloudUpdatedAt = null;

// ----- Status indicator -----
function setCloudStatus(text, type) {
  const el = document.getElementById('driveStatus');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'drive-status' + (type ? ' ' + type : '');
}
function nowTime() {
  return new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
}

// ----- Initialize -----
function initSupabase() {
  if (!window.supabase || !window.supabase.createClient) {
    setTimeout(initSupabase, 200);
    return;
  }
  try {
    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  } catch (e) {
    console.error('Supabase init failed:', e);
    setCloudStatus('✗ Cloud init error', 'err');
    return;
  }
  loadFromCloud();
  subscribeToCloudChanges();
}

// ----- Load tasks from cloud -----
async function loadFromCloud() {
  if (!supabaseClient) return;
  setCloudStatus('⟳ โหลด...', 'busy');
  try {
    const { data, error } = await supabaseClient
      .from('app_data')
      .select('tasks, updated_at')
      .eq('id', 1)
      .single();
    if (error) throw error;
    if (Array.isArray(data.tasks)) {
      if (data.tasks.length === 0 && tasks.length > 0) {
        // Cloud empty, local has data → push local up
        await saveToCloudNow(true);
        setCloudStatus('✓ Sync ขึ้น Cloud · ' + nowTime(), 'ok');
      } else {
        tasks = data.tasks;
        lastCloudUpdatedAt = data.updated_at;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch (e) {}
        if (typeof render === 'function') render();
        setCloudStatus('✓ โหลดจาก Cloud · ' + nowTime(), 'ok');
      }
    } else {
      await saveToCloudNow(true);
      setCloudStatus('✓ Sync ขึ้น Cloud · ' + nowTime(), 'ok');
    }
  } catch (e) {
    console.error('Cloud load:', e);
    setCloudStatus('✗ โหลดไม่สำเร็จ', 'err');
  }
}

// ----- Debounced save -----
function scheduleCloudSync() {
  if (!supabaseClient) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  setCloudStatus('● รอบันทึก...', 'busy');
  cloudSyncTimer = setTimeout(saveToCloudNow, 1500);
}

async function saveToCloudNow(silent) {
  if (!supabaseClient) return;
  if (cloudIsSyncing) {
    if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
    cloudSyncTimer = setTimeout(saveToCloudNow, 1500);
    return;
  }
  cloudIsSyncing = true;
  if (!silent) setCloudStatus('⟳ บันทึก Cloud...', 'busy');
  try {
    const { data, error } = await supabaseClient
      .from('app_data')
      .update({ tasks, updated_at: new Date().toISOString() })
      .eq('id', 1)
      .select('updated_at')
      .single();
    if (error) throw error;
    if (data) lastCloudUpdatedAt = data.updated_at;
    setCloudStatus('✓ บันทึก Cloud · ' + nowTime(), 'ok');
  } catch (e) {
    console.error('Cloud save:', e);
    setCloudStatus('✗ บันทึกไม่สำเร็จ', 'err');
  }
  cloudIsSyncing = false;
}

// ----- Real-time: pull remote updates -----
function subscribeToCloudChanges() {
  if (!supabaseClient || cloudRealtimeChannel) return;
  cloudRealtimeChannel = supabaseClient
    .channel('app_data_changes')
    .on('postgres_changes',
      { event: 'UPDATE', schema: 'public', table: 'app_data', filter: 'id=eq.1' },
      (payload) => {
        const incoming = payload.new;
        if (!incoming || !Array.isArray(incoming.tasks)) return;
        if (incoming.updated_at === lastCloudUpdatedAt) return; // our own echo
        if (cloudIsSyncing) return; // mid-save
        tasks = incoming.tasks;
        lastCloudUpdatedAt = incoming.updated_at;
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); } catch (e) {}
        if (typeof render === 'function') render();
        setCloudStatus('✓ Sync จากทีม · ' + nowTime(), 'ok');
      }
    )
    .subscribe();
}

// ----- Image upload / delete -----
async function uploadImageToCloud(dataUrl) {
  if (!supabaseClient) throw new Error('Cloud not ready');
  const blob = await (await fetch(dataUrl)).blob();
  const ext = blob.type === 'image/png' ? 'png' : 'jpg';
  const fileName = 'img_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '.' + ext;
  const { error } = await supabaseClient.storage
    .from(STORAGE_BUCKET)
    .upload(fileName, blob, { contentType: blob.type, upsert: false });
  if (error) throw error;
  const { data: pub } = supabaseClient.storage
    .from(STORAGE_BUCKET)
    .getPublicUrl(fileName);
  return { path: fileName, url: pub.publicUrl };
}

async function deleteImageFromCloud(path) {
  if (!supabaseClient || !path) return;
  try {
    await supabaseClient.storage.from(STORAGE_BUCKET).remove([path]);
  } catch (e) {
    console.warn('Cloud image delete failed:', e);
  }
}
