// ── STATE ──
let collections = JSON.parse(localStorage.getItem('api_collections') || '[]');
let rawResponse = '';
let rawHeaders  = {};
let currentAuthType = 'none';
let currentBodyType = 'json';

// ── INIT ──
document.addEventListener('DOMContentLoaded', () => {
  addHeaderRow('Content-Type', 'application/json');
  addHeaderRow('Accept', 'application/json');
  addParamRow();
  renderCollections();
  updateHeadersCount();
});

// ── TABS ──
function switchTab(panel, name, btn) {
  const prefix = panel === 'req' ? 'req-' : 'res-';
  document.querySelectorAll(`[id^="${prefix}"]`).forEach(el => {
    el.classList.remove('active');
    const tb = el.closest('.panel')?.querySelector(`.tab-btn[onclick*="'${name}'"]`);
  });
  // deactivate all tab buttons in same group
  btn.closest('.panel-tabs, .response-tabs').querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const target = document.getElementById(`${prefix}${name}`);
  if (target) target.classList.add('active');
}

// ── METHOD COLOR ──
function updateMethodColor() {
  const sel = document.getElementById('method-select');
  const colors = { GET:'#3dd68c', POST:'#4f8ef7', PUT:'#f5a623', DELETE:'#f7614f', PATCH:'#b06ef5', HEAD:'#38c9d8', OPTIONS:'#8b92a9' };
  sel.style.color = colors[sel.value] || '#e8ecf4';
}
updateMethodColor();
document.getElementById('method-select').addEventListener('change', updateMethodColor);

// ── HEADER ROWS ──
function addHeaderRow(key='', val='') {
  const tbody = document.getElementById('headers-body');
  const tr = document.createElement('tr');
  tr.className = 'kv-row';
  tr.innerHTML = `
    <td><input type="checkbox" class="kv-checkbox" checked title="Enable"></td>
    <td><input class="kv-input" placeholder="Header name" value="${escHtml(key)}" oninput="updateHeadersCount()"></td>
    <td><input class="kv-input" placeholder="Value" value="${escHtml(val)}"></td>
    <td><button class="kv-del" onclick="this.closest('tr').remove();updateHeadersCount()">✕</button></td>`;
  tbody.appendChild(tr);
  updateHeadersCount();
}

function updateHeadersCount() {
  const rows = document.querySelectorAll('#headers-body .kv-row');
  let count = 0;
  rows.forEach(r => {
    const k = r.querySelectorAll('input')[1]?.value.trim();
    if (k) count++;
  });
  document.getElementById('headers-count').textContent = count;
}

// ── PARAM ROWS ──
function addParamRow(key='', val='') {
  const tbody = document.getElementById('params-body');
  const tr = document.createElement('tr');
  tr.className = 'kv-row';
  tr.innerHTML = `
    <td><input type="checkbox" class="kv-checkbox" checked title="Enable"></td>
    <td><input class="kv-input" placeholder="Key" value="${escHtml(key)}" oninput="updateParamsCount()"></td>
    <td><input class="kv-input" placeholder="Value" value="${escHtml(val)}" oninput="updateParamsCount()"></td>
    <td><button class="kv-del" onclick="this.closest('tr').remove();updateParamsCount()">✕</button></td>`;
  tbody.appendChild(tr);
}

function updateParamsCount() {
  const rows = document.querySelectorAll('#params-body .kv-row');
  let count = 0;
  rows.forEach(r => {
    const k = r.querySelectorAll('input')[1]?.value.trim();
    if (k) count++;
  });
  document.getElementById('params-count').textContent = count;
}

// ── BODY TYPE ──
function setBodyType(type, btn) {
  currentBodyType = type;
  btn.closest('.body-type-row').querySelectorAll('.body-type-btn:not(:last-child)').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  const placeholders = {
    json: '{\n  "key": "value"\n}',
    text: 'Plain text body...',
    xml:  '<?xml version="1.0"?>\n<root>\n  <item>value</item>\n</root>',
    form: 'key1=value1&key2=value2'
  };
  document.getElementById('body-editor').placeholder = placeholders[type] || '';
}

// ── FORMAT BODY ──
function formatBody() {
  const ta = document.getElementById('body-editor');
  try {
    const parsed = JSON.parse(ta.value);
    ta.value = JSON.stringify(parsed, null, 2);
    showToast('JSON formatted', false);
  } catch(e) {
    showToast('Invalid JSON', true);
  }
}

// ── AUTH TYPE ──
function setAuthType(type, btn) {
  currentAuthType = type;
  btn.closest('.body-type-row').querySelectorAll('.body-type-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('auth-bearer').style.display = type === 'bearer' ? 'flex' : 'none';
  document.getElementById('auth-basic').style.display  = type === 'basic'  ? 'flex' : 'none';
  document.getElementById('auth-none').style.display   = type === 'none'   ? 'flex' : 'none';
}

// ── COLLECT HEADERS ──
function collectHeaders() {
  const headers = {};
  document.querySelectorAll('#headers-body .kv-row').forEach(row => {
    const [chk, key, val] = row.querySelectorAll('input');
    if (chk.checked && key.value.trim()) {
      headers[key.value.trim()] = val.value.trim();
    }
  });
  // Auth
  if (currentAuthType === 'bearer') {
    const t = document.getElementById('bearer-token').value.trim();
    if (t) headers['Authorization'] = `Bearer ${t}`;
  } else if (currentAuthType === 'basic') {
    const u = document.getElementById('basic-user').value;
    const p = document.getElementById('basic-pass').value;
    headers['Authorization'] = 'Basic ' + btoa(`${u}:${p}`);
  }
  return headers;
}

// ── COLLECT PARAMS ──
function collectParams() {
  const params = [];
  document.querySelectorAll('#params-body .kv-row').forEach(row => {
    const [chk, key, val] = row.querySelectorAll('input');
    if (chk.checked && key.value.trim()) {
      params.push([key.value.trim(), val.value.trim()]);
    }
  });
  return params;
}

// ── SEND REQUEST ──
async function sendRequest() {
  let url = document.getElementById('url-input').value.trim();
  if (!url) { showToast('Please enter a URL', true); return; }
  if (!url.startsWith('http')) url = 'https://' + url;

  // Append params
  const params = collectParams();
  if (params.length) {
    const u = new URL(url);
    params.forEach(([k,v]) => u.searchParams.set(k,v));
    url = u.toString();
  }

  const method  = document.getElementById('method-select').value;
  const headers = collectHeaders();
  const bodyTxt = document.getElementById('body-editor').value.trim();

  const options = { method, headers };
  if (!['GET','HEAD','OPTIONS'].includes(method) && bodyTxt) {
    options.body = bodyTxt;
  }

  // Show loading
  setLoading(true);

  const start = performance.now();
  try {
    const res = await fetch(url, options);
    const elapsed = Math.round(performance.now() - start);
    const text    = await res.text();
    const size    = new Blob([text]).size;

    rawResponse = text;

    // Collect response headers
    rawHeaders = {};
    res.headers.forEach((val, key) => { rawHeaders[key] = val; });

    showResponse(res.status, res.statusText, elapsed, size, text);
  } catch(e) {
    const elapsed = Math.round(performance.now() - start);
    rawResponse = e.message;
    showError(e.message, elapsed);
  }
  setLoading(false);
}

function setLoading(on) {
  const btn = document.getElementById('send-btn');
  document.getElementById('empty-state').style.display   = 'none';
  document.getElementById('loading-state').style.display = on ? 'flex' : 'none';
  if (on) {
    document.getElementById('json-viewer').style.display   = 'none';
    document.getElementById('raw-view').style.display      = 'none';
  }
  btn.classList.toggle('loading', on);
  document.getElementById('send-label').textContent = on ? 'Sending…' : 'Send';
  document.getElementById('send-icon').textContent  = on ? '⏳' : '▶';
  btn.disabled = on;
}

function showResponse(status, statusText, elapsed, sizeBytes, text) {
  // Status badge
  const badge = document.getElementById('status-badge');
  badge.textContent = `${status} ${statusText}`;
  badge.className = 'status-badge';
  if (status < 300) badge.classList.add('status-2xx');
  else if (status < 400) badge.classList.add('status-3xx');
  else if (status < 500) badge.classList.add('status-4xx');
  else badge.classList.add('status-5xx');
  badge.style.display = 'inline-block';

  // Time & Size
  document.getElementById('time-badge').textContent = `${elapsed}ms`;
  document.getElementById('time-badge').style.display = 'inline';
  const kb = sizeBytes > 1024 ? (sizeBytes/1024).toFixed(1)+'KB' : sizeBytes+'B';
  document.getElementById('size-badge').textContent = kb;
  document.getElementById('size-badge').style.display = 'inline';
  document.getElementById('copy-res-btn').style.display = 'inline-block';

  // Pretty JSON
  const viewer = document.getElementById('json-viewer');
  try {
    const parsed = JSON.parse(text);
    viewer.innerHTML = syntaxHighlight(JSON.stringify(parsed, null, 2));
  } catch {
    viewer.innerHTML = escHtml(text);
  }
  viewer.style.display = 'block';

  // Raw
  document.getElementById('raw-view').textContent = text;
  document.getElementById('raw-view').style.display = 'block';

  // Response headers
  const rhv = document.getElementById('res-headers-view');
  rhv.innerHTML = '';
  Object.entries(rawHeaders).forEach(([k,v]) => {
    const row = document.createElement('div');
    row.className = 'res-header-row';
    row.innerHTML = `<span class="res-header-key">${escHtml(k)}</span><span class="res-header-val">${escHtml(v)}</span>`;
    rhv.appendChild(row);
  });
}

function showError(msg, elapsed) {
  document.getElementById('status-badge').textContent = 'Error';
  document.getElementById('status-badge').className = 'status-badge status-5xx';
  document.getElementById('status-badge').style.display = 'inline-block';
  document.getElementById('time-badge').textContent = `${elapsed}ms`;
  document.getElementById('time-badge').style.display = 'inline';
  document.getElementById('size-badge').style.display = 'none';
  document.getElementById('copy-res-btn').style.display = 'inline-block';

  const viewer = document.getElementById('json-viewer');
  viewer.innerHTML = `<span style="color:var(--red)">⚠ ${escHtml(msg)}\n\nThis may be a CORS issue. Try a public API or ensure the server allows browser requests.</span>`;
  viewer.style.display = 'block';
  document.getElementById('raw-view').textContent = msg;
  document.getElementById('raw-view').style.display = 'block';
}

// ── SYNTAX HIGHLIGHT ──
function syntaxHighlight(json) {
  return json.replace(/("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?|[{}\[\],:])/g, m => {
    let cls = 'json-num';
    if (/^"/.test(m)) {
      cls = /:$/.test(m) ? 'json-key' : 'json-str';
    } else if (/true|false/.test(m)) {
      cls = 'json-bool';
    } else if (/null/.test(m)) {
      cls = 'json-null';
    } else if (/[{}\[\],:]/.test(m)) {
      cls = 'json-punct';
    }
    return `<span class="${cls}">${escHtml(m)}</span>`;
  });
}

// ── COPY RESPONSE ──
function copyResponse() {
  navigator.clipboard.writeText(rawResponse).then(() => showToast('Response copied!', false));
}

// ── SAVE COLLECTION ──
function openSaveModal() {
  const url = document.getElementById('url-input').value.trim();
  if (!url) { showToast('Enter a URL first', true); return; }
  const method = document.getElementById('method-select').value;
  document.getElementById('save-name').value = `${method} ${url.split('/').pop() || 'Request'}`;
  document.getElementById('save-modal').classList.add('open');
  setTimeout(() => document.getElementById('save-name').select(), 50);
}
function closeSaveModal() {
  document.getElementById('save-modal').classList.remove('open');
}
function saveRequest() {
  const name = document.getElementById('save-name').value.trim();
  if (!name) { showToast('Enter a name', true); return; }
  const item = {
    id: Date.now(),
    name,
    method: document.getElementById('method-select').value,
    url:    document.getElementById('url-input').value.trim(),
    headers: collectHeaders(),
    body:   document.getElementById('body-editor').value,
    params: collectParams()
  };
  collections.unshift(item);
  localStorage.setItem('api_collections', JSON.stringify(collections));
  renderCollections();
  closeSaveModal();
  showToast(`"${name}" saved!`, false);
}

function deleteCollection(id, e) {
  e.stopPropagation();
  collections = collections.filter(c => c.id !== id);
  localStorage.setItem('api_collections', JSON.stringify(collections));
  renderCollections();
  showToast('Request deleted', false);
}

function loadCollection(item) {
  document.getElementById('method-select').value = item.method;
  document.getElementById('url-input').value     = item.url;
  document.getElementById('body-editor').value   = item.body || '';
  updateMethodColor();
  // Load headers
  document.getElementById('headers-body').innerHTML = '';
  Object.entries(item.headers || {}).forEach(([k,v]) => addHeaderRow(k,v));
  updateHeadersCount();
  // Load params
  document.getElementById('params-body').innerHTML = '';
  (item.params || []).forEach(([k,v]) => addParamRow(k,v));
  updateParamsCount();
  showToast(`"${item.name}" loaded`, false);
}

function renderCollections() {
  const list = document.getElementById('collection-list');
  const empty = document.getElementById('collection-empty');
  if (!collections.length) {
    list.innerHTML = '';
    list.appendChild(empty);
    empty.style.display = 'block';
    return;
  }
  empty.style.display = 'none';
  list.innerHTML = '';
  collections.forEach(item => {
    const div = document.createElement('div');
    div.className = 'collection-item';
    const urlShort = item.url.replace(/^https?:\/\//, '').substring(0, 35);
    div.innerHTML = `
      <div class="collection-item-header">
        <span class="method-badge method-${item.method}">${item.method}</span>
        <span class="collection-item-name">${escHtml(item.name)}</span>
        <button class="item-delete" onclick="deleteCollection(${item.id}, event)" title="Delete">✕</button>
      </div>
      <div class="collection-item-url">${escHtml(urlShort)}</div>`;
    div.addEventListener('click', () => loadCollection(item));
    list.appendChild(div);
  });
}

// ── UTILITIES ──
function escHtml(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function showToast(msg, isError) {
  const t  = document.getElementById('toast');
  const d  = document.getElementById('toast-dot');
  const m  = document.getElementById('toast-msg');
  d.className = 'toast-dot' + (isError ? ' error' : '');
  m.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2500);
}

function clearAll() {
  document.getElementById('url-input').value = '';
  document.getElementById('body-editor').value = '';
  document.getElementById('headers-body').innerHTML = '';
  document.getElementById('params-body').innerHTML = '';
  addHeaderRow('Content-Type','application/json');
  addHeaderRow('Accept','application/json');
  addParamRow();
  document.getElementById('status-badge').style.display = 'none';
  document.getElementById('time-badge').style.display   = 'none';
  document.getElementById('size-badge').style.display   = 'none';
  document.getElementById('copy-res-btn').style.display = 'none';
  document.getElementById('json-viewer').style.display  = 'none';
  document.getElementById('raw-view').style.display     = 'none';
  document.getElementById('empty-state').style.display  = 'flex';
  document.getElementById('loading-state').style.display= 'none';
  rawResponse = '';
  updateHeadersCount();
  updateParamsCount();
  showToast('Cleared', false);
}

function loadExample() {
  document.getElementById('method-select').value = 'GET';
  document.getElementById('url-input').value = 'https://jsonplaceholder.typicode.com/posts/1';
  updateMethodColor();
  showToast('Example loaded — hit Send!', false);
}

// Close modal on overlay click
document.getElementById('save-modal').addEventListener('click', function(e) {
  if (e.target === this) closeSaveModal();
});

// Enter on save modal
document.getElementById('save-name').addEventListener('keydown', e => {
  if (e.key === 'Enter') saveRequest();
});
