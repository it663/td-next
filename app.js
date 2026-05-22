// =============================================================
// app.js
// Main UI: preview pane render, board/timeline render, modal flows
// (open/update/edit/delete), all event listeners, app init.
// Depends on: state.js, supabase.js, images.js
// =============================================================
'use strict';

// ----- Preview pane render -----
function renderPreview(t, options) {
  options = options || {};
  const c = document.getElementById('previewContent');
  c.innerHTML = '';
  if (!t) return;

  currentPreviewVersion = options.viewingVersion || 'current';
  const isOld = currentPreviewVersion !== 'current';
  const editBtn = document.getElementById('previewEditBtn');
  const delBtn = document.getElementById('previewDeleteBtn');
  if (editBtn) {
    editBtn.textContent = isOld ? 'แก้ไขเวอร์ชันนี้' : 'แก้ไขงาน';
    editBtn.disabled = false;
    editBtn.title = '';
  }
  if (delBtn) {
    delBtn.textContent = isOld ? 'ลบเวอร์ชันนี้' : 'ลบงาน';
    delBtn.style.display = '';
  }

  // Badges
  const badges = document.createElement('div');
  badges.className = 'preview-badges';
  const statusBadge = document.createElement('span');
  statusBadge.className = 'preview-status-badge s-' + (t.status || 'progress');
  statusBadge.textContent = STATUS_LABEL[t.status] || '';
  badges.appendChild(statusBadge);
  const priBadge = document.createElement('span');
  priBadge.className = 'preview-priority-badge ' + (t.priority || 'med');
  priBadge.textContent = 'Priority: ' + (PRIORITY_LABEL[t.priority] || 'กลาง');
  badges.appendChild(priBadge);
  c.appendChild(badges);

  const title = document.createElement('h2');
  title.className = 'preview-title';
  title.textContent = t.title || '';
  c.appendChild(title);

  if (Array.isArray(t.images) && t.images.length > 0) {
    c.appendChild(buildPreviewCarousel(t.images));
  }

  if (t.description) {
    const sec = document.createElement('div');
    sec.className = 'preview-section';
    sec.innerHTML = '<div class="preview-section-label">รายละเอียด</div>';
    const ct = document.createElement('div');
    ct.className = 'preview-section-content';
    ct.textContent = t.description;
    sec.appendChild(ct);
    c.appendChild(sec);
  }

  const info = document.createElement('div');
  info.className = 'preview-info-grid';
  function addInfo(label, value) {
    const item = document.createElement('div');
    item.className = 'preview-info-item';
    const lab = document.createElement('div');
    lab.className = 'preview-info-item-label';
    lab.textContent = label;
    const val = document.createElement('div');
    val.className = 'preview-info-item-value';
    val.textContent = value;
    item.appendChild(lab);
    item.appendChild(val);
    info.appendChild(item);
  }
  addInfo('ทีม', formatTeams(getTeams(t)) || '—');
  addInfo('วันเริ่มต้น', t.start ? fmtDate(t.start) : '—');
  addInfo('กำหนดเสร็จ', t.due ? fmtDate(t.due) : '—');
  c.appendChild(info);

  if (t.url) {
    const sec = document.createElement('div');
    sec.className = 'preview-section';
    sec.innerHTML = '<div class="preview-section-label">ลิงก์</div>';
    const a = document.createElement('a');
    a.className = 'preview-url';
    a.href = t.url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg><span>' + escapeHtml(t.url) + '</span>';
    sec.appendChild(a);
    c.appendChild(sec);
  }

  if (t.notes) {
    const sec = document.createElement('div');
    sec.className = 'preview-section';
    sec.innerHTML = '<div class="preview-section-label">หมายเหตุ</div>';
    const ct = document.createElement('div');
    ct.className = 'preview-section-content notes';
    ct.textContent = t.notes;
    sec.appendChild(ct);
    c.appendChild(sec);
  }
}

// ----- Board render -----
function filterTasks() {
  return tasks.filter(t => {
    if (activePriorityFilter !== 'all' && t.priority !== activePriorityFilter) return false;
    if (activeTeamFilter !== 'all') {
      const teams = getTeams(t);
      if (activeTeamFilter === '__none__') {
        if (teams.length) return false;
      } else if (!teams.includes(activeTeamFilter)) {
        return false;
      }
    }
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      const hay = (t.title + ' ' + (t.description||'') + ' ' + getTeams(t).join(' ') + ' ' + (t.notes||'')).toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function render() {
  renderTeamFilters();
  const filtered = filterTasks();

  // Stats: respect team filter, ignore priority/search to keep totals stable.
  const teamScope = tasks.filter(t => {
    if (activeTeamFilter === 'all') return true;
    const teams = getTeams(t);
    if (activeTeamFilter === '__none__') return teams.length === 0;
    return teams.includes(activeTeamFilter);
  });
  document.getElementById('statTotal').textContent    = teamScope.length;
  document.getElementById('statDone').textContent     = teamScope.filter(t => t.status === 'done').length;
  document.getElementById('statProgress').textContent = teamScope.filter(t => t.status === 'progress').length;
  document.getElementById('statFuture').textContent   = teamScope.filter(t => t.status === 'future').length;

  STATUSES.forEach(st => {
    const cap = st.charAt(0).toUpperCase() + st.slice(1);
    const list = filtered.filter(t => t.status === st);
    document.getElementById('count' + cap).textContent = list.length;
    const col = document.getElementById('col' + cap);
    col.innerHTML = '';
    if (list.length === 0) {
      col.appendChild(emptyEl(st));
    } else {
      list.forEach(t => col.appendChild(taskEl(t)));
    }
  });

  if (activeView === 'timeline') renderTimeline(filtered);
}

function renderTeamFilters() {
  const container = document.getElementById('teamFilters');
  const row = document.getElementById('teamFilterRow');

  const teamCounts = new Map();
  let unassigned = 0;
  tasks.forEach(t => {
    const teams = getTeams(t);
    if (teams.length === 0) {
      unassigned++;
    } else {
      teams.forEach(name => teamCounts.set(name, (teamCounts.get(name) || 0) + 1));
    }
  });

  row.classList.remove('empty');
  container.innerHTML = '';

  const allChip = document.createElement('div');
  allChip.className = 'chip team-chip' + (activeTeamFilter === 'all' ? ' active' : '');
  allChip.dataset.team = 'all';
  allChip.textContent = 'ทุกทีม (' + tasks.length + ')';
  container.appendChild(allChip);

  TEAMS.forEach(name => {
    const count = teamCounts.get(name) || 0;
    const chip = document.createElement('div');
    chip.className = 'chip team-chip' + (activeTeamFilter === name ? ' active' : '');
    chip.dataset.team = name;
    chip.textContent = name + ' (' + count + ')';
    container.appendChild(chip);
  });

  Array.from(teamCounts.keys())
    .filter(name => !TEAMS.includes(name))
    .sort((a, b) => a.localeCompare(b, 'th'))
    .forEach(name => {
      const chip = document.createElement('div');
      chip.className = 'chip team-chip' + (activeTeamFilter === name ? ' active' : '');
      chip.dataset.team = name;
      chip.textContent = name + ' (' + teamCounts.get(name) + ')';
      container.appendChild(chip);
    });

  if (unassigned > 0) {
    const chip = document.createElement('div');
    chip.className = 'chip team-chip' + (activeTeamFilter === '__none__' ? ' active' : '');
    chip.dataset.team = '__none__';
    chip.textContent = 'ไม่ระบุทีม (' + unassigned + ')';
    container.appendChild(chip);
  }
}

function emptyEl(status) {
  const div = document.createElement('div');
  div.className = 'empty-state';
  const message = status === 'done' ? 'ยังไม่มีงานที่เสร็จ'
                : status === 'progress' ? 'ยังไม่มีงานที่กำลังทำ'
                : 'ยังไม่มีงานในแผนอนาคต';
  div.innerHTML = `
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" style="display:block;margin:0 auto;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
    <div>${escapeHtml(message)}</div>
    <div style="margin-top:6px; font-size:12px;">คลิก + เพื่อเพิ่มงาน</div>
  `;
  return div;
}

function taskEl(t) {
  const card = document.createElement('div');
  card.className = 'task p-' + (t.priority || 'med') + (t.status === 'done' ? ' done' : '');
  card.setAttribute('draggable', 'true');
  card.dataset.id = t.id;
  const overdueClass = isOverdue(t.due, t.status) ? ' overdue' : '';
  let dateTag = '';
  if (t.start && t.due) {
    dateTag = `<span class="tag due${overdueClass}">📅 ${fmtDate(t.start)} → ${fmtDate(t.due)}</span>`;
  } else if (t.start) {
    dateTag = `<span class="tag due">📅 เริ่ม ${fmtDate(t.start)}</span>`;
  } else if (t.due) {
    dateTag = `<span class="tag due${overdueClass}">📅 ครบ ${fmtDate(t.due)}</span>`;
  }
  card.innerHTML = `
    <div class="task-priority"></div>
    <div class="task-row">
      <div class="task-title">${escapeHtml(t.title)}</div>
      <button class="task-menu" title="แก้ไข" aria-label="แก้ไขงาน">⋯</button>
    </div>
    ${t.description ? `<p class="task-desc">${escapeHtml(t.description)}</p>` : ''}
    ${t.notes ? `<div class="task-notes"><span class="task-notes-label">หมายเหตุ</span>${escapeHtml(t.notes)}</div>` : ''}
    ${Array.isArray(t.images) && t.images.length > 0 ? (() => {
      const first = normalizeImage(t.images[0]) || {};
      const src = getImageSrc(first);
      const imgTag = src
        ? `<img src="${escapeHtml(src)}" alt="" loading="lazy">`
        : '<div></div>';
      return `<div class="task-image">${imgTag}${t.images.length > 1 ? `<span class="task-image-badge">+${t.images.length - 1}</span>` : ''}</div>`;
    })() : ''}
    <div class="task-meta">
      <span class="tag priority-${t.priority||'med'}">● ${PRIORITY_LABEL[t.priority||'med']}</span>
      ${getTeams(t).map(name => `<span class="tag owner">@${escapeHtml(name)}</span>`).join('')}
      ${dateTag}
    </div>
  `;
  // No more Drive hydration needed — images are Supabase public URLs set directly in the template above.
  card.addEventListener('click', (e) => openModal(t.id));
  card.addEventListener('dragstart', (e) => {
    e.dataTransfer.setData('text/plain', t.id);
    e.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
  });
  card.addEventListener('dragend', () => card.classList.remove('dragging'));
  return card;
}

// ----- Timeline view -----
const DAY_MS = 86400000;
const TASK_COL_WIDTH = 280;
const TH_MONTHS = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const TIMELINE_SCALES = {
  day:   { pxPerDay: 32, daysPerStep: 1 },
  week:  { pxPerDay: 14, daysPerStep: 7 },
  month: { pxPerDay: 5,  daysPerStep: 0 }
};

function startOfDay(d) { const x = new Date(d); x.setHours(0,0,0,0); return x; }
function daysBetween(a, b) { return Math.round((startOfDay(b) - startOfDay(a)) / DAY_MS); }
function parseDate(iso) {
  if (!iso) return null;
  const d = new Date(iso + 'T00:00:00');
  return isNaN(d) ? null : d;
}

function renderTimeline(filtered) {
  if (!filtered) filtered = filterTasks();
  const content = document.getElementById('timelineContent');
  content.innerHTML = '';

  const withDates = filtered
    .filter(t => t.start || t.due)
    .slice()
    .sort((a, b) => (a.start || a.due).localeCompare(b.start || b.due));
  const noDates = filtered.filter(t => !t.start && !t.due);

  if (withDates.length === 0 && noDates.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'timeline-empty';
    empty.textContent = 'ไม่มีงานในขอบเขตที่กรอง — ลองเปลี่ยน filter หรือเพิ่มงานใหม่';
    content.style.width = '';
    content.appendChild(empty);
    return;
  }

  // Date range
  const today = startOfDay(new Date());
  let minDate = null, maxDate = null;
  withDates.forEach(t => {
    [parseDate(t.start), parseDate(t.due)].forEach(d => {
      if (!d) return;
      if (!minDate || d < minDate) minDate = d;
      if (!maxDate || d > maxDate) maxDate = d;
    });
  });
  if (!minDate) minDate = new Date(today);
  if (!maxDate) maxDate = new Date(today);
  if (today < minDate) minDate = new Date(today);
  if (today > maxDate) maxDate = new Date(today);
  minDate = startOfDay(minDate); maxDate = startOfDay(maxDate);
  minDate.setDate(minDate.getDate() - 7);
  const endOfYear = startOfDay(new Date(today.getFullYear(), 11, 31));
  if (maxDate < endOfYear) {
    maxDate = endOfYear;
  } else {
    maxDate.setDate(maxDate.getDate() + 14);
  }

  const scale = TIMELINE_SCALES[timelineScale];
  const pxPerDay = scale.pxPerDay;
  const stepDays = scale.daysPerStep;

  if (timelineScale === 'week') {
    const dowMin = minDate.getDay();
    minDate.setDate(minDate.getDate() - ((dowMin + 6) % 7));
    const dowMax = maxDate.getDay();
    maxDate.setDate(maxDate.getDate() + ((7 - dowMax) % 7));
  }
  if (timelineScale === 'month') {
    minDate = new Date(minDate.getFullYear(), minDate.getMonth(), 1);
    maxDate = new Date(maxDate.getFullYear(), maxDate.getMonth() + 1, 0);
  }

  const totalDays = daysBetween(minDate, maxDate) + 1;
  const trackWidth = totalDays * pxPerDay;
  content.style.width = (TASK_COL_WIDTH + trackWidth) + 'px';
  const todayOffset = daysBetween(minDate, today) * pxPerDay;

  // Today highlight rectangle
  let todayHlLeft, todayHlWidth;
  if (timelineScale === 'week') {
    const dow = today.getDay();
    const ws = new Date(today); ws.setDate(ws.getDate() - ((dow + 6) % 7));
    todayHlLeft = daysBetween(minDate, ws) * pxPerDay;
    todayHlWidth = 7 * pxPerDay;
  } else if (timelineScale === 'month') {
    const ms = new Date(today.getFullYear(), today.getMonth(), 1);
    const me = new Date(today.getFullYear(), today.getMonth() + 1, 0);
    todayHlLeft = daysBetween(minDate, ms) * pxPerDay;
    todayHlWidth = (daysBetween(ms, me) + 1) * pxPerDay;
  } else {
    todayHlLeft = todayOffset;
    todayHlWidth = pxPerDay;
  }

  // Header row
  const headRow = document.createElement('div');
  headRow.className = 'timeline-row timeline-row-head';
  const headTask = document.createElement('div');
  headTask.className = 'timeline-task-col head';
  headTask.textContent = 'งาน';
  headRow.appendChild(headTask);

  const headTrack = document.createElement('div');
  headTrack.className = 'timeline-track-area head';
  headTrack.style.width = trackWidth + 'px';

  if (timelineScale === 'month') {
    let curYear = null, yearStart = 0;
    for (let i = 0; i <= totalDays; i++) {
      const d = new Date(minDate); d.setDate(d.getDate() + i);
      const y = d.getFullYear();
      if (y !== curYear) {
        if (curYear !== null) {
          const lbl = document.createElement('div');
          lbl.className = 'timeline-month-bar';
          lbl.style.left = (yearStart * pxPerDay) + 'px';
          lbl.style.width = ((i - yearStart) * pxPerDay) + 'px';
          lbl.textContent = 'พ.ศ. ' + (curYear + 543);
          headTrack.appendChild(lbl);
        }
        curYear = y;
        yearStart = i;
      }
    }
  } else {
    let curMonthKey = null, monthStart = 0;
    for (let i = 0; i <= totalDays; i++) {
      const d = new Date(minDate); d.setDate(d.getDate() + i);
      const k = d.getFullYear() + '-' + d.getMonth();
      if (k !== curMonthKey) {
        if (curMonthKey !== null) {
          const [y, m] = curMonthKey.split('-').map(Number);
          const lbl = document.createElement('div');
          lbl.className = 'timeline-month-bar';
          lbl.style.left = (monthStart * pxPerDay) + 'px';
          lbl.style.width = ((i - monthStart) * pxPerDay) + 'px';
          lbl.textContent = TH_MONTHS[m] + ' ' + ((y + 543) % 100).toString().padStart(2, '0');
          headTrack.appendChild(lbl);
        }
        curMonthKey = k;
        monthStart = i;
      }
    }
  }

  if (timelineScale === 'month') {
    let curM = null, mStart = 0;
    for (let i = 0; i <= totalDays; i++) {
      const d = new Date(minDate); d.setDate(d.getDate() + i);
      const k = d.getFullYear() * 12 + d.getMonth();
      if (k !== curM) {
        if (curM !== null) {
          const y = Math.floor(curM / 12), m = curM % 12;
          const cell = document.createElement('div');
          cell.className = 'timeline-day-cell';
          cell.style.left = (mStart * pxPerDay) + 'px';
          cell.style.width = ((i - mStart) * pxPerDay) + 'px';
          cell.textContent = TH_MONTHS[m];
          const ms = new Date(y, m, 1);
          const me = new Date(y, m + 1, 0);
          if (today >= ms && today <= me) cell.classList.add('today');
          headTrack.appendChild(cell);
        }
        curM = k;
        mStart = i;
      }
    }
  } else {
    for (let i = 0; i < totalDays; i += stepDays) {
      const d = new Date(minDate); d.setDate(d.getDate() + i);
      const cell = document.createElement('div');
      cell.className = 'timeline-day-cell';
      cell.style.left = (i * pxPerDay) + 'px';
      cell.style.width = (stepDays * pxPerDay) + 'px';
      if (timelineScale === 'day') {
        const dow = d.getDay();
        if (dow === 0 || dow === 6) cell.classList.add('weekend');
        if (+d === +today) cell.classList.add('today');
        cell.textContent = d.getDate();
      } else {
        const we = new Date(d); we.setDate(we.getDate() + 6);
        if (today >= d && today <= we) cell.classList.add('today');
        cell.textContent = d.getDate() + ' ' + TH_MONTHS[d.getMonth()];
      }
      headTrack.appendChild(cell);
    }
  }

  headRow.appendChild(headTrack);
  content.appendChild(headRow);

  function makeRow(t) {
    const row = document.createElement('div');
    row.className = 'timeline-row';
    row.dataset.id = t.id;

    const taskCell = document.createElement('div');
    taskCell.className = 'timeline-task-col';
    const status = t.status || 'progress';
    const teamNames = getTeams(t);
    const ownerLine = teamNames.length
      ? teamNames.map(n => '@' + escapeHtml(n)).join(' · ')
      : '<span style="opacity:0.5;">ไม่ระบุทีม</span>';
    let dateLine = '';
    if (t.start && t.due) dateLine = fmtDate(t.start) + ' → ' + fmtDate(t.due);
    else if (t.start) dateLine = 'เริ่ม ' + fmtDate(t.start);
    else if (t.due) dateLine = 'ครบ ' + fmtDate(t.due);
    else dateLine = 'ยังไม่ระบุวัน';
    taskCell.innerHTML =
      '<div class="timeline-task-title">' +
        '<span class="timeline-status-dot s-' + status + '"></span>' +
        '<span class="timeline-task-title-text">' + escapeHtml(t.title) + '</span>' +
      '</div>' +
      '<div class="timeline-task-meta">' + ownerLine + '</div>' +
      '<div class="timeline-task-dates">' + dateLine + '</div>';
    taskCell.addEventListener('click', () => openModal(t.id));
    row.appendChild(taskCell);

    const track = document.createElement('div');
    track.className = 'timeline-track-area';
    track.style.width = trackWidth + 'px';

    if (timelineScale === 'day') {
      for (let i = 0; i < totalDays; i++) {
        const d = new Date(minDate); d.setDate(d.getDate() + i);
        const dow = d.getDay();
        if (dow === 0 || dow === 6) {
          const bg = document.createElement('div');
          bg.className = 'timeline-track-weekend';
          bg.style.left = (i * pxPerDay) + 'px';
          bg.style.width = pxPerDay + 'px';
          track.appendChild(bg);
        }
      }
    }

    if (todayHlLeft >= 0 && todayHlLeft < trackWidth) {
      const tbg = document.createElement('div');
      tbg.className = 'timeline-track-today';
      tbg.style.left = todayHlLeft + 'px';
      tbg.style.width = todayHlWidth + 'px';
      track.appendChild(tbg);
    }

    const sDate = parseDate(t.start);
    const dDate = parseDate(t.due);
    if (sDate || dDate) {
      const barStart = sDate || dDate;
      const barEnd = dDate || sDate;
      const offset = daysBetween(minDate, barStart) * pxPerDay;
      const span = (daysBetween(barStart, barEnd) + 1) * pxPerDay;
      const bar = document.createElement('div');
      bar.className = 'timeline-bar s-' + (t.status || 'progress');
      bar.style.left = offset + 'px';
      bar.style.width = span + 'px';
      let tip = t.title;
      if (t.start) tip += '\nเริ่ม: ' + fmtDate(t.start);
      if (t.due) tip += '\nครบ: ' + fmtDate(t.due);
      bar.title = tip;
      bar.setAttribute('aria-label', t.title);
      bar.addEventListener('click', () => openModal(t.id));
      track.appendChild(bar);
    } else {
      const ghost = document.createElement('div');
      ghost.className = 'timeline-bar-empty';
      ghost.textContent = 'ยังไม่ได้กำหนดวัน — คลิกเพื่อแก้ไข';
      track.appendChild(ghost);
    }

    if (todayOffset >= 0 && todayOffset < trackWidth) {
      const line = document.createElement('div');
      line.className = 'timeline-today-line';
      line.style.left = (todayOffset + pxPerDay / 2 - 1) + 'px';
      track.appendChild(line);
    }

    row.appendChild(track);
    return row;
  }

  withDates.forEach(t => content.appendChild(makeRow(t)));

  if (noDates.length > 0) {
    const sep = document.createElement('div');
    sep.className = 'timeline-section-head';
    sep.textContent = 'ยังไม่ได้กำหนดวันที่ (' + noDates.length + ')';
    content.appendChild(sep);
    noDates.forEach(t => content.appendChild(makeRow(t)));
  }

  const scroll = document.getElementById('timelineScroll');
  if (todayOffset > 200 && scroll.scrollLeft === 0) {
    scroll.scrollLeft = Math.max(0, todayOffset - 200);
  }
}

function setView(view) {
  activeView = view;
  document.querySelectorAll('#viewToggle button').forEach(b => {
    b.classList.toggle('active', b.dataset.view === view);
  });
  document.querySelector('.board').classList.toggle('hidden', view !== 'board');
  document.getElementById('timelineView').classList.toggle('active', view === 'timeline');
  if (view === 'timeline') renderTimeline();
}

// ----- Modal: element refs -----
const modal = document.getElementById('modal');
const form = document.getElementById('taskForm');

// ----- Modal: open + populate -----
function openModal(id, defaultStatus) {
  editingId = id || null;
  const isEdit = !!id;
  const titleEl = document.getElementById('modalTitle');
  const tabsEl = document.getElementById('modalTabs');
  document.getElementById('deleteBtn').style.display = isEdit ? 'inline-flex' : 'none';
  document.getElementById('saveBtn').textContent = isEdit ? 'อัปเดต' : 'บันทึก';
  if (isEdit) {
    const t = tasks.find(x => x.id === id);
    if (!t) return;
    editingTargetVersion = null;
    populateFormFromData(t);
    document.getElementById('deleteBtn').textContent = 'ลบงาน';
    titleEl.style.display = 'none';
    tabsEl.style.display = '';
    buildModalTabs(t);
    setModalTab('preview');
  } else {
    form.reset();
    form.status.value = defaultStatus || 'progress';
    form.priority.value = 'med';
    populateOwnerCheckboxes([]);
    setFormToolbarVisible(false);
    editingImages = [];
    titleEl.style.display = '';
    titleEl.textContent = 'เพิ่มงานใหม่';
    tabsEl.style.display = 'none';
    setModalTab('edit');
  }
  currentImageIndex = 0;
  renderImageCarousel();
  modal.classList.add('open');
  if (!isEdit) setTimeout(() => form.title.focus(), 80);
}

function populateFormFromData(d) {
  form.title.value = d.title || '';
  form.description.value = d.description || '';
  form.status.value = d.status || 'progress';
  form.priority.value = d.priority || 'med';
  populateOwnerCheckboxes(getTeams(d));
  form.start.value = d.start || '';
  form.due.value = d.due || '';
  form.url.value = d.url || '';
  form.notes.value = d.notes || '';
  editingImages = Array.isArray(d.images) ? d.images.slice() : [];
  currentImageIndex = 0;
  renderImageCarousel();
}

function setFormToolbarVisible(visible) {
  const tb = document.getElementById('formToolbar');
  if (tb) tb.style.display = visible ? '' : 'none';
}

// ----- Modal: edit / update / revision flows -----
// Edit current in place — submit overwrites current, NO revision snapshot.
function startEditCurrent() {
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task) return;
  editingTargetVersion = 'inplace';
  populateFormFromData(task);
  document.getElementById('deleteBtn').textContent = 'ลบงาน';
  document.getElementById('saveBtn').textContent = 'บันทึก';
  setFormToolbarVisible(false);
  setModalTab('edit');
}

// Write a new update — pre-fill current data, submit snapshots old current → new revision.
function startUpdateBlank() {
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task) return;
  editingTargetVersion = null;
  populateFormFromData(task);
  document.getElementById('deleteBtn').textContent = 'ลบงาน';
  document.getElementById('saveBtn').textContent = 'อัปเดต';
  setFormToolbarVisible(true);
  setModalTab('edit');
  setTimeout(() => form.title.focus(), 80);
}

function startEditRevision(revIdx) {
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task || !Array.isArray(task.revisions) || !task.revisions[revIdx]) return;
  editingTargetVersion = revIdx;
  populateFormFromData(task.revisions[revIdx]);
  document.getElementById('deleteBtn').textContent = 'ลบ v' + (revIdx + 1);
  document.getElementById('saveBtn').textContent = 'บันทึก v' + (revIdx + 1);
  setFormToolbarVisible(false);
  setModalTab('edit');
}

function clearFormKeepTitle() {
  form.description.value = '';
  form.status.value = 'progress';
  form.priority.value = 'med';
  populateOwnerCheckboxes([]);
  form.start.value = '';
  form.due.value = '';
  form.url.value = '';
  form.notes.value = '';
  editingImages = [];
  currentImageIndex = 0;
  renderImageCarousel();
}

// Delete only the current version. If a previous revision exists, promote it
// to be the new current. If this is the only version, ask whether to remove
// the whole task (no fallback to promote to).
function deleteCurrentVersion() {
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task) return;
  const revisions = Array.isArray(task.revisions) ? task.revisions : [];

  if (revisions.length === 0) {
    if (!confirm('นี่เป็นเวอร์ชันเดียวที่มี — ลบจะหายทั้งงาน ดำเนินการต่อ?')) return;
    (task.images || []).forEach(img => {
      const n = normalizeImage(img);
      if (n && n.path) deleteImageFromCloud(n.path);
    });
    tasks = tasks.filter(t => t.id !== editingId);
    saveTasks();
    render();
    closeModal();
    toast('ลบแล้ว');
    return;
  }

  if (!confirm('ลบเวอร์ชันปัจจุบัน? (เวอร์ชันก่อนหน้าจะกลายเป็นปัจจุบันแทน)')) return;

  // Delete from cloud any images that only the current uses (not in any surviving revision)
  const surviving = new Set();
  revisions.forEach(r => {
    (r.images || []).forEach(img => {
      const n = normalizeImage(img);
      if (n && n.path) surviving.add(n.path);
    });
  });
  (task.images || []).forEach(img => {
    const n = normalizeImage(img);
    if (n && n.path && !surviving.has(n.path)) {
      deleteImageFromCloud(n.path);
    }
  });

  // Promote last revision to current
  const newCurrent = revisions[revisions.length - 1];
  task.title = newCurrent.title || '';
  task.description = newCurrent.description || '';
  task.status = newCurrent.status || 'progress';
  task.priority = newCurrent.priority || 'med';
  task.owner = getTeams(newCurrent);
  task.start = newCurrent.start || '';
  task.due = newCurrent.due || '';
  task.url = newCurrent.url || '';
  task.notes = newCurrent.notes || '';
  task.images = Array.isArray(newCurrent.images) ? newCurrent.images.slice() : [];
  task.revisions = revisions.slice(0, -1);

  saveTasks();
  render();
  buildModalTabs(task);
  setModalTab('preview'); // new latest
  toast('ลบเวอร์ชันแล้ว');
}

function deleteRevisionAt(revIdx) {
  if (!editingId) return;
  const task = tasks.find(t => t.id === editingId);
  if (!task || !Array.isArray(task.revisions) || !task.revisions[revIdx]) return;
  if (!confirm('ลบเวอร์ชัน v' + (revIdx + 1) + ' นี้?')) return;
  const rev = task.revisions[revIdx];
  // Find images that are ONLY in this revision → safe to delete from cloud
  const otherPaths = new Set();
  (task.images || []).forEach(img => {
    const n = normalizeImage(img);
    if (n && n.path) otherPaths.add(n.path);
  });
  task.revisions.forEach((r, i) => {
    if (i === revIdx) return;
    (r.images || []).forEach(img => {
      const n = normalizeImage(img);
      if (n && n.path) otherPaths.add(n.path);
    });
  });
  (rev.images || []).forEach(img => {
    const n = normalizeImage(img);
    if (n && n.path && !otherPaths.has(n.path)) {
      deleteImageFromCloud(n.path);
    }
  });
  task.revisions.splice(revIdx, 1);
  saveTasks();
  render();
  buildModalTabs(task);
  setModalTab('preview');
  toast('ลบเวอร์ชันแล้ว');
}

// ----- Modal: tabs (version preview tabs + Update tab) -----
function setModalTab(tab, version) {
  const task = editingId ? tasks.find(t => t.id === editingId) : null;
  const total = task ? ((task.revisions || []).length + 1) : 1;
  if (tab === 'preview' && version === undefined) version = total;

  document.querySelectorAll('#modalTabs .modal-tab').forEach(b => {
    if (b.dataset.tab === 'edit') {
      b.classList.toggle('active', tab === 'edit');
    } else if (b.dataset.tab === 'preview') {
      const btnVer = parseInt(b.dataset.version, 10);
      b.classList.toggle('active', tab === 'preview' && btnVer === version);
    }
  });
  const verSel = document.getElementById('modalVersionSelect');
  if (verSel) {
    verSel.classList.toggle('active', tab === 'preview');
    if (tab === 'preview' && version !== undefined) {
      verSel.value = String(version);
    }
  }
  document.querySelectorAll('.modal-pane').forEach(p => {
    p.classList.toggle('active', p.dataset.tab === tab);
  });
  if (tab === 'preview') {
    if (!task) {
      renderPreviewFromForm();
    } else if (version === total) {
      // Current version → actual saved data (not form, which may be mid-edit/blank)
      renderPreview(task, { viewingVersion: 'current', taskRef: task });
    } else {
      const revIdx = version - 1;
      renderPreview(task.revisions[revIdx], { viewingVersion: String(revIdx), taskRef: task });
    }
  }
}

const VERSION_TAB_LIMIT = 6;

function buildModalTabs(task) {
  const tabsEl = document.getElementById('modalTabs');
  tabsEl.innerHTML = '';
  if (!task) return;
  const total = (task.revisions || []).length + 1;

  if (total <= VERSION_TAB_LIMIT) {
    for (let v = 1; v <= total; v++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'modal-tab modal-tab-num';
      btn.dataset.tab = 'preview';
      btn.dataset.version = String(v);
      btn.textContent = v;
      if (v === total) {
        btn.title = 'เวอร์ชันล่าสุด';
      } else {
        const rev = task.revisions[v - 1];
        btn.title = 'v' + v + (rev && rev.timestamp ? ' · ' + fmtTimestamp(rev.timestamp) : '');
      }
      btn.addEventListener('click', () => setModalTab('preview', v));
      tabsEl.appendChild(btn);
    }
  } else {
    const sel = document.createElement('select');
    sel.id = 'modalVersionSelect';
    sel.className = 'modal-version-select';
    sel.dataset.tab = 'preview';
    sel.title = 'เลือกดูเวอร์ชัน';
    for (let v = total; v >= 1; v--) {
      const opt = document.createElement('option');
      opt.value = String(v);
      let label = 'v' + v;
      if (v === total) {
        label += ' · ล่าสุด';
      } else {
        const rev = task.revisions[v - 1];
        if (rev && rev.timestamp) label += ' · ' + fmtTimestamp(rev.timestamp);
      }
      opt.textContent = label;
      sel.appendChild(opt);
    }
    sel.addEventListener('change', () => setModalTab('preview', parseInt(sel.value, 10)));
    tabsEl.appendChild(sel);
  }

  const editBtn = document.createElement('button');
  editBtn.type = 'button';
  editBtn.className = 'modal-tab';
  editBtn.dataset.tab = 'edit';
  editBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>อัปเดต';
  editBtn.addEventListener('click', () => startUpdateBlank());
  tabsEl.appendChild(editBtn);
}

function renderPreviewFromForm() {
  if (!editingId) return;
  renderPreview({
    id: editingId,
    title: form.title.value.trim(),
    description: form.description.value.trim(),
    status: form.status.value,
    priority: form.priority.value,
    owner: getCheckedTeams(),
    start: form.start.value || '',
    due: form.due.value || '',
    url: form.url.value.trim(),
    notes: form.notes.value.trim(),
    images: editingImages.slice()
  });
}

function closeModal() {
  modal.classList.remove('open');
  editingId = null;
  editingTargetVersion = null;
}

// ----- Owner checkboxes -----
function populateOwnerCheckboxes(selected) {
  const wrap = document.getElementById('ownerCheckboxes');
  wrap.innerHTML = '';
  const selSet = new Set(Array.isArray(selected) ? selected : []);
  const extras = Array.from(selSet).filter(n => !TEAMS.includes(n));
  [...TEAMS, ...extras].forEach(name => {
    const lab = document.createElement('label');
    lab.className = 'team-checkbox';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.name = 'ownerTeam';
    cb.value = name;
    cb.checked = selSet.has(name);
    const sp = document.createElement('span');
    sp.textContent = name;
    lab.appendChild(cb);
    lab.appendChild(sp);
    wrap.appendChild(lab);
  });
}
function getCheckedTeams() {
  return Array.from(document.querySelectorAll('#ownerCheckboxes input[name="ownerTeam"]:checked'))
    .map(cb => cb.value);
}

// ============================================================
// Event wiring + init
// ============================================================

document.getElementById('addBtn').addEventListener('click', () => openModal());
document.querySelectorAll('.col-add').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openModal(null, btn.dataset.status);
  });
});
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('cancelBtn').addEventListener('click', closeModal);
document.getElementById('clearFormBtn').addEventListener('click', clearFormKeepTitle);

// Preview pane buttons
document.getElementById('previewCloseBtn').addEventListener('click', closeModal);
document.getElementById('previewEditBtn').addEventListener('click', () => {
  if (currentPreviewVersion === 'current') {
    startEditCurrent();
  } else {
    startEditRevision(parseInt(currentPreviewVersion, 10));
  }
});
document.getElementById('previewDeleteBtn').addEventListener('click', () => {
  if (!editingId) return;
  if (currentPreviewVersion === 'current') {
    deleteCurrentVersion();
  } else {
    deleteRevisionAt(parseInt(currentPreviewVersion, 10));
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const lb = document.getElementById('lightbox');
  if (lb.classList.contains('open')) { closeLightbox(); return; }
  if (modal.classList.contains('open')) closeModal();
});

// Image upload — file input, remove, zoom, drag & drop
const uploadArea = document.querySelector('.image-upload-area');
document.getElementById('imageInput').addEventListener('change', async (e) => {
  await addImageFiles(e.target.files);
  e.target.value = '';
});
['dragenter', 'dragover'].forEach(ev => {
  uploadArea.addEventListener(ev, (e) => {
    e.preventDefault(); e.stopPropagation();
    uploadArea.style.borderColor = 'var(--navy)';
    uploadArea.style.background = 'var(--ice)';
  });
});
['dragleave', 'drop'].forEach(ev => {
  uploadArea.addEventListener(ev, (e) => {
    e.preventDefault(); e.stopPropagation();
    uploadArea.style.borderColor = '';
    uploadArea.style.background = '';
  });
});
uploadArea.addEventListener('drop', async (e) => {
  const files = e.dataTransfer && e.dataTransfer.files;
  if (files && files.length) await addImageFiles(files);
});

document.getElementById('lightbox').addEventListener('click', closeLightbox);

// ----- Form submit (handles new / update / inplace / revision) -----
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const data = {
    title: form.title.value.trim(),
    description: form.description.value.trim(),
    status: form.status.value,
    priority: form.priority.value,
    owner: getCheckedTeams(),
    start: form.start.value || '',
    due: form.due.value || '',
    url: form.url.value.trim(),
    notes: form.notes.value.trim(),
    images: editingImages.slice()
  };
  if (!data.title) return;
  const editedRevisionIdx = editingTargetVersion;
  if (editingId) {
    const idx = tasks.findIndex(t => t.id === editingId);
    if (idx >= 0) {
      const old = tasks[idx];
      if (editedRevisionIdx === null) {
        // "Update" tab → snapshot old current, apply new as new current
        const snapshot = {
          timestamp: new Date().toISOString(),
          title: old.title || '',
          description: old.description || '',
          status: old.status || 'progress',
          priority: old.priority || 'med',
          owner: getTeams(old),
          start: old.start || '',
          due: old.due || '',
          url: old.url || '',
          notes: old.notes || '',
          images: Array.isArray(old.images) ? old.images.slice() : []
        };
        const existingRevisions = Array.isArray(old.revisions) ? old.revisions : [];
        tasks[idx] = Object.assign({}, old, data, {
          revisions: existingRevisions.concat([snapshot])
        });
        toast('อัปเดตแล้ว · v' + (existingRevisions.length + 2));
      } else if (editedRevisionIdx === 'inplace') {
        // "Edit current" footer button → overwrite current, no revision
        tasks[idx] = Object.assign({}, old, data);
        toast('แก้ไขแล้ว');
      } else {
        // Editing a specific revision → replace in place
        if (Array.isArray(old.revisions) && old.revisions[editedRevisionIdx]) {
          old.revisions[editedRevisionIdx] = Object.assign({}, old.revisions[editedRevisionIdx], data, {
            timestamp: new Date().toISOString()
          });
          toast('แก้ไข v' + (editedRevisionIdx + 1) + ' แล้ว');
        }
      }
    }
  } else {
    tasks.unshift(Object.assign({ id: uid(), revisions: [] }, data));
    toast('เพิ่มงานแล้ว');
  }
  editingTargetVersion = null;
  saveTasks();
  render();
  closeModal();
});

document.getElementById('deleteBtn').addEventListener('click', () => {
  if (!editingId) return;
  if (typeof editingTargetVersion === 'number') {
    deleteRevisionAt(editingTargetVersion);
  } else {
    deleteCurrentVersion();
  }
});

// ----- Drag and drop on columns -----
document.querySelectorAll('.col-body').forEach(col => {
  col.addEventListener('dragover', (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    col.parentElement.classList.add('drag-over');
  });
  col.addEventListener('dragleave', (e) => {
    if (!col.contains(e.relatedTarget)) {
      col.parentElement.classList.remove('drag-over');
    }
  });
  col.addEventListener('drop', (e) => {
    e.preventDefault();
    col.parentElement.classList.remove('drag-over');
    const id = e.dataTransfer.getData('text/plain');
    const newStatus = col.dataset.status;
    const t = tasks.find(x => x.id === id);
    if (t && t.status !== newStatus) {
      t.status = newStatus;
      saveTasks();
      render();
      toast('ย้ายไป "' + STATUS_LABEL[newStatus] + '" แล้ว');
    }
  });
});
document.addEventListener('dragend', () => {
  document.querySelectorAll('.column').forEach(c => c.classList.remove('drag-over'));
});

// ----- Search & filters -----
document.getElementById('searchInput').addEventListener('input', (e) => {
  searchQuery = e.target.value.trim();
  render();
});
document.querySelectorAll('#priorityFilters .chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('#priorityFilters .chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    activePriorityFilter = chip.dataset.priority;
    render();
  });
});

document.querySelectorAll('#viewToggle button').forEach(btn => {
  btn.addEventListener('click', () => setView(btn.dataset.view));
});
document.querySelectorAll('#timelineScaleToggle button').forEach(btn => {
  btn.addEventListener('click', () => {
    timelineScale = btn.dataset.scale;
    document.querySelectorAll('#timelineScaleToggle button').forEach(b => {
      b.classList.toggle('active', b.dataset.scale === timelineScale);
    });
    renderTimeline();
  });
});

document.getElementById('teamFilters').addEventListener('click', (e) => {
  const chip = e.target.closest('.team-chip');
  if (!chip) return;
  activeTeamFilter = chip.dataset.team;
  render();
});

// ----- Export / Import -----
document.getElementById('exportBtn').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify(tasks, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const date = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = 'tdnext-tasks-' + date + '.json';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Export เรียบร้อย');
});
document.getElementById('importBtn').addEventListener('click', () => {
  document.getElementById('importInput').click();
});
document.getElementById('importInput').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = (ev) => {
    try {
      const data = JSON.parse(ev.target.result);
      if (!Array.isArray(data)) throw new Error('format');
      const cleaned = data.filter(t => t && typeof t.title === 'string').map(t => ({
        id: t.id || uid(),
        title: String(t.title).slice(0, 200),
        description: String(t.description || '').slice(0, 1000),
        status: STATUSES.includes(t.status) ? t.status : 'progress',
        priority: ['high','med','low'].includes(t.priority) ? t.priority : 'med',
        owner: getTeams(t),
        start: typeof t.start === 'string' ? t.start : '',
        due: typeof t.due === 'string' ? t.due : '',
        url: typeof t.url === 'string' ? t.url.slice(0, 500) : '',
        notes: String(t.notes || '').slice(0, 1000),
        images: Array.isArray(t.images)
          ? t.images.filter(s => {
              if (typeof s === 'string' && s.startsWith('data:image/')) return true;
              if (s && typeof s === 'object' && (s.url || s.path || s.driveId || s.dataUrl)) return true;
              return false;
            }).slice(0, MAX_IMAGES)
          : [],
        revisions: Array.isArray(t.revisions) ? t.revisions : []
      }));
      if (!confirm('Import ' + cleaned.length + ' รายการ? (จะแทนที่ข้อมูลปัจจุบัน)')) {
        e.target.value = '';
        return;
      }
      tasks = cleaned;
      saveTasks();
      render();
      toast('Import เรียบร้อย');
    } catch (err) {
      toast('ไฟล์ไม่ถูกต้อง');
    }
    e.target.value = '';
  };
  reader.readAsText(file);
});

// ----- Init -----
initSupabase();

populateOwnerCheckboxes([]);
render();
