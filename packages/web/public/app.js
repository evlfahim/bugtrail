const state = { records: [], owners: [], statuses: [], selectedId: null, filters: { q: '', status: '', owner: '' } };

const $ = id => document.getElementById(id);

async function fetchRecords() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set('q', state.filters.q);
  if (state.filters.status) params.set('status', state.filters.status);
  if (state.filters.owner) params.set('owner', state.filters.owner);
  const res = await fetch('/api/records?' + params.toString());
  const data = await res.json();
  state.records = data.records;
  state.owners = data.owners;
  state.statuses = data.statuses;
  populateFilters();
  renderList();
}

function populateFilters() {
  const s = $('statusFilter');
  const cur = s.value;
  s.innerHTML = '<option value="">All statuses</option>' + ['open','reproducing','fixed','wontfix'].map(x => `<option value="${x}">${x}</option>`).join('');
  s.value = cur;
  const o = $('ownerFilter');
  const curO = o.value;
  o.innerHTML = '<option value="">All owners</option>' + state.owners.map(x => `<option value="${escapeAttr(x)}">${escapeHtml(x)}</option>`).join('');
  o.value = curO;
}

function renderList() {
  const list = $('list');
  if (state.records.length === 0) { list.innerHTML = '<div class="empty">No records match.</div>'; return; }
  list.innerHTML = state.records.map(r => `
    <div class="card ${r.id === state.selectedId ? 'active' : ''}" data-id="${r.id}">
      <h3>${escapeHtml(r.title)}</h3>
      <div class="meta">
        <span class="badge ${r.status}">${r.status}</span>
        <span>${escapeHtml(r.test.name)}</span>
        ${r.owner ? `<span>👤 ${escapeHtml(r.owner.name)}</span>` : ''}
      </div>
    </div>`).join('');
  list.querySelectorAll('.card').forEach(c => c.addEventListener('click', () => selectRecord(c.dataset.id)));
}

async function selectRecord(id) {
  state.selectedId = id;
  renderList();
  const res = await fetch('/api/records/' + encodeURIComponent(id));
  if (!res.ok) { $('detail').hidden = true; return; }
  const r = await res.json();
  renderDetail(r);
}

function renderDetail(r) {
  const d = $('detail');
  d.hidden = false;
  d.innerHTML = `
    <h2>${escapeHtml(r.title)}</h2>
    <div class="meta"><span class="badge ${r.status}">${r.status}</span><span>${r.id}</span></div>
    <dl>
      <dt>Test</dt><dd>${escapeHtml(r.test.name)}${r.test.file ? ` <span class="code">${escapeHtml(r.test.file)}</span>` : ''}</dd>
      <dt>Command</dt><dd><span class="code">${escapeHtml(r.test.command ?? r.repro?.command ?? '-')}</span></dd>
      ${r.issue ? `<dt>Issue</dt><dd>${escapeHtml(r.issue.id)}${r.issue.url ? ` <a href="${escapeAttr(r.issue.url)}" target="_blank" rel="noopener">${escapeHtml(r.issue.url)}</a>` : ''}</dd>` : ''}
      ${r.commit ? `<dt>Commit</dt><dd><span class="code">${escapeHtml(r.commit.hash.slice(0,7))}</span> ${escapeHtml(r.commit.message ?? '')}</dd>` : ''}
      ${r.owner ? `<dt>Owner</dt><dd>${escapeHtml(r.owner.name)}${r.owner.email ? ` &lt;${escapeHtml(r.owner.email)}&gt;` : ''}</dd>` : ''}
      ${r.repro ? `<dt>Repro</dt><dd><span class="code">${escapeHtml(r.repro.command)}</span></dd>
        <dt>Result</dt><dd>${r.repro.lastResult ? `<span class="badge ${r.repro.lastResult === 'pass' ? 'fixed' : 'open'}">${r.repro.lastResult}</span> ${escapeHtml(r.repro.lastRunAt ?? '')}` : '<span class="meta">not run yet</span>'}</dd>` : ''}
      ${r.tags?.length ? `<dt>Tags</dt><dd>${r.tags.map(t => `<span class="tag">${escapeHtml(t)}</span>`).join(' ')}</dd>` : ''}
      <dt>Created</dt><dd>${escapeHtml(r.createdAt)}</dd>
      <dt>Updated</dt><dd>${escapeHtml(r.updatedAt)}</dd>
    </dl>
    ${r.repro?.lastOutput ? `<h3>Last output</h3><pre class="code output">${escapeHtml(r.repro.lastOutput)}</pre>` : ''}
    <div class="actions">
      <button class="primary" id="runRepro">▶ Run repro</button>
      <button class="ghost" id="copyRepro">Copy repro command</button>
      <select id="statusSelect">
        ${['open','reproducing','fixed','wontfix'].map(s => `<option value="${s}" ${s === r.status ? 'selected' : ''}>${s}</option>`).join('')}
      </select>
    </div>
    <div id="reproResult"></div>
  `;
  $('runRepro').addEventListener('click', () => runRepro(r.id));
  $('copyRepro').addEventListener('click', () => copyRepro(r));
  $('statusSelect').addEventListener('change', e => setStatus(r.id, e.target.value));
}

async function runRepro(id) {
  const out = $('reproResult');
  out.innerHTML = '<p class="meta">Running repro…</p>';
  try {
    const res = await fetch('/api/records/' + encodeURIComponent(id) + '/repro', { method: 'POST' });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'repro failed');
    out.innerHTML = `<p>Result: <strong>${data.result.passed ? 'PASS' : 'FAIL'}</strong> (exit ${data.result.exitCode}, ${data.result.durationMs}ms)</p><pre class="code output">${escapeHtml(data.result.output.slice(0, 2000))}</pre>`;
    await fetchRecords();
    await selectRecord(id);
  } catch (e) {
    out.innerHTML = `<p style="color:var(--open)">${escapeHtml(e.message)}</p>`;
  }
}

async function copyRepro(r) {
  const cmd = r.repro?.command ?? r.test.command ?? '';
  try { await navigator.clipboard.writeText(cmd); flash('Copied!'); }
  catch { flash(cmd); }
}

function flash(msg) {
  const out = $('reproResult');
  if (out) out.innerHTML = `<p class="meta">${escapeHtml(msg)}</p>`;
}

async function setStatus(id, status) {
  await fetch('/api/records/' + encodeURIComponent(id) + '/status', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status })
  });
  await fetchRecords();
  await selectRecord(id);
}

function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(s) { return escapeHtml(s); }

$('q').addEventListener('input', e => { state.filters.q = e.target.value; fetchRecords(); });
$('statusFilter').addEventListener('change', e => { state.filters.status = e.target.value; fetchRecords(); });
$('ownerFilter').addEventListener('change', e => { state.filters.owner = e.target.value; fetchRecords(); });

fetchRecords();
