/* ===== Professor Dashboard DApp ===== */
'use strict';

const API_BASE = 'http://localhost:3000/api';
const CHAIN_ID = '0x7a69'; // 31337
let walletAddress = null;
let announcements = [];

// ── DOM refs ──────────────────────────────────────────
const btnConnect   = document.getElementById('btn-connect');
const walletStatus = document.getElementById('wallet-status');
const tabs         = document.querySelectorAll('.tab');
const tabContents  = document.querySelectorAll('.tab-content');

// Announcements tab
const formAnnounce  = document.getElementById('form-announce');
const annTitle      = document.getElementById('ann-title');
const annContent    = document.getElementById('ann-content');
const annCategory   = document.getElementById('ann-category');
const annGroup      = document.getElementById('ann-group');
const btnPublish    = document.getElementById('btn-publish');
const ackSelect     = document.getElementById('ack-select');
const btnRefreshAck = document.getElementById('btn-refresh-ack');
const ackStats      = document.getElementById('ack-stats');
const ackCount      = document.getElementById('ack-count');
const ackTableWrap  = document.getElementById('ack-table-wrap');

// Documents tab
const docDrop       = document.getElementById('doc-drop');
const docFileInput  = document.getElementById('doc-file-input');
const docFilename   = document.getElementById('doc-filename');
const docGroup      = document.getElementById('doc-group');
const btnUpload     = document.getElementById('btn-upload');
const formDocument  = document.getElementById('form-document');
const verifyDrop    = document.getElementById('verify-drop');
const verifyInput   = document.getElementById('verify-file-input');
const verifyResult  = document.getElementById('verify-result');

// History tab
const btnLoadHistory   = document.getElementById('btn-load-history');
const historyTableWrap = document.getElementById('history-table-wrap');

// ── Toast ─────────────────────────────────────────────
function toast(message, type = 'info', duration = 4000) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), duration);
}

// ── Tab switching ─────────────────────────────────────
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    tabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(c => c.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
  });
});

// ── MetaMask helpers ──────────────────────────────────
async function ensureNetwork() {
  const chainId = await window.ethereum.request({ method: 'eth_chainId' });
  if (chainId !== CHAIN_ID) {
    try {
      await window.ethereum.request({
        method: 'wallet_switchEthereumChain',
        params: [{ chainId: CHAIN_ID }],
      });
    } catch (err) {
      if (err.code === 4902) {
        await window.ethereum.request({
          method: 'wallet_addEthereumChain',
          params: [{
            chainId: CHAIN_ID,
            chainName: 'Hardhat Localhost',
            rpcUrls: ['http://127.0.0.1:8545'],
            nativeCurrency: { name: 'ETH', symbol: 'ETH', decimals: 18 },
          }],
        });
      } else {
        throw err;
      }
    }
  }
}

async function connectWallet() {
  if (!window.ethereum) {
    toast('MetaMask not detected. Please install it.', 'error');
    return;
  }
  try {
    await ensureNetwork();
    const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
    walletAddress = accounts[0];
    onConnected();
    toast('Wallet connected!', 'success');
    loadAnnouncements();
  } catch (err) {
    toast('Connection failed: ' + (err.message || err), 'error');
  }
}

function onConnected() {
  walletStatus.textContent = walletAddress.slice(0, 6) + '…' + walletAddress.slice(-4);
  walletStatus.className = 'wallet-status connected';
  btnConnect.textContent = 'Connected';
  btnConnect.disabled = true;
  btnPublish.disabled = false;
  btnUpload.disabled = false;
  btnRefreshAck.disabled = false;
  btnLoadHistory.disabled = false;
}

window.ethereum?.on('accountsChanged', (accounts) => {
  if (!accounts.length) {
    walletAddress = null;
    walletStatus.textContent = 'Not connected';
    walletStatus.className = 'wallet-status disconnected';
    btnConnect.textContent = 'Connect Wallet';
    btnConnect.disabled = false;
    btnPublish.disabled = true;
    btnUpload.disabled = true;
    btnRefreshAck.disabled = true;
    btnLoadHistory.disabled = true;
  } else {
    walletAddress = accounts[0];
    onConnected();
    loadAnnouncements();
  }
});

// ── Auth helpers ──────────────────────────────────────
async function buildAuthHeaders() {
  const nonce = String(Date.now());
  const message = `AcademicAssistant-auth:${nonce}`;
  const signature = await window.ethereum.request({
    method: 'personal_sign',
    params: [message, walletAddress],
  });
  return {
    'x-wallet-address':   walletAddress,
    'x-wallet-signature': signature,
    'x-wallet-nonce':     nonce,
  };
}

async function authedFetch(url, options = {}) {
  const authHeaders = await buildAuthHeaders();
  return fetch(url, {
    ...options,
    headers: { ...authHeaders, ...(options.headers || {}) },
  });
}

// ── Load announcements ────────────────────────────────
async function loadAnnouncements() {
  try {
    const res = await authedFetch(`${API_BASE}/announcements`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    announcements = data.announcements || [];
    populateAckSelect();
  } catch (err) {
    toast('Failed to load announcements: ' + err.message, 'error');
  }
}

function populateAckSelect() {
  ackSelect.innerHTML = '<option value="">— Select an announcement —</option>';
  announcements.forEach(ann => {
    const opt = document.createElement('option');
    opt.value = ann.id;
    opt.textContent = `#${ann.id} — ${ann.title || ann.category || 'Announcement'}`;
    ackSelect.appendChild(opt);
  });
  ackSelect.disabled = !announcements.length;
}

// ── Publish announcement ──────────────────────────────
formAnnounce.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!walletAddress) return;
  btnPublish.disabled = true;
  btnPublish.textContent = 'Publishing…';

  const payload = {
    title:       annTitle.value.trim(),
    content:     annContent.value.trim(),
    category:    annCategory.value.trim(),
    targetGroup: annGroup.value.trim(),
  };

  try {
    const res = await authedFetch(`${API_BASE}/announcements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    toast(`Announcement #${data.id} published! Tx: ${String(data.txHash || '').slice(0, 10)}…`, 'success', 6000);
    formAnnounce.reset();
    loadAnnouncements();
  } catch (err) {
    toast('Publish failed: ' + (err.message || err), 'error');
  } finally {
    btnPublish.disabled = false;
    btnPublish.textContent = 'Publish on Blockchain';
  }
});

// ── Acknowledgment tracker ────────────────────────────
ackSelect.addEventListener('change', loadAckStatus);
btnRefreshAck.addEventListener('click', loadAckStatus);

async function loadAckStatus() {
  const id = ackSelect.value;
  if (!id) {
    ackStats.classList.add('hidden');
    ackTableWrap.innerHTML = '<p class="placeholder">Select an announcement to view acknowledgments.</p>';
    return;
  }
  ackTableWrap.innerHTML = '<p class="placeholder">Loading…</p>';
  try {
    const res = await authedFetch(`${API_BASE}/acknowledge/${id}/status`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderAckTable(data);
  } catch (err) {
    ackTableWrap.innerHTML = '<p class="placeholder">Failed to load acknowledgments.</p>';
    toast('Ack status error: ' + err.message, 'error');
  }
}

function renderAckTable(data) {
  const list = data.acknowledgments || [];
  ackStats.classList.remove('hidden');
  ackCount.textContent = list.filter(a => a.acknowledged).length;

  if (!list.length) {
    ackTableWrap.innerHTML = '<p class="placeholder">No student data available.</p>';
    return;
  }

  const rows = list.map(a => `
    <tr>
      <td class="mono">${escHtml(a.address ? a.address.slice(0, 8) + '…' + a.address.slice(-6) : '—')}</td>
      <td>${escHtml(a.group || '—')}</td>
      <td><span class="badge ${a.acknowledged ? 'badge-yes' : 'badge-no'}">${a.acknowledged ? '✓ Yes' : '✗ No'}</span></td>
      <td>${a.timestamp ? formatTs(a.timestamp) : '—'}</td>
    </tr>
  `).join('');

  ackTableWrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>Student Address</th>
          <th>Group</th>
          <th>Acknowledged</th>
          <th>Timestamp</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

// ── Document upload ───────────────────────────────────
let selectedFile = null;

docDrop.addEventListener('click', () => docFileInput.click());
docDrop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') docFileInput.click(); });
docDrop.addEventListener('dragover', (e) => { e.preventDefault(); docDrop.classList.add('dragover'); });
docDrop.addEventListener('dragleave', () => docDrop.classList.remove('dragover'));
docDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  docDrop.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) setDocFile(file);
});
docFileInput.addEventListener('change', () => {
  if (docFileInput.files[0]) setDocFile(docFileInput.files[0]);
});

function setDocFile(file) {
  selectedFile = file;
  docFilename.textContent = `Selected: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`;
  docDrop.querySelector('span').textContent = file.name;
}

formDocument.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!walletAddress || !selectedFile) return;
  btnUpload.disabled = true;
  btnUpload.textContent = 'Uploading…';

  try {
    const authHeaders = await buildAuthHeaders();
    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('targetGroup', docGroup.value.trim());

    const res = await fetch(`${API_BASE}/document`, {
      method: 'POST',
      headers: authHeaders, // no Content-Type — browser sets multipart boundary
      body: formData,
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }
    const data = await res.json();
    toast(`Document #${data.id} registered! Hash: ${String(data.fileHash || '').slice(0, 12)}…`, 'success', 6000);
    formDocument.reset();
    selectedFile = null;
    docFilename.textContent = '';
    docDrop.querySelector('span').textContent = 'Drop a file or click to select';
  } catch (err) {
    toast('Upload failed: ' + (err.message || err), 'error');
  } finally {
    btnUpload.disabled = false;
    btnUpload.textContent = 'Register on Blockchain';
  }
});

// ── Verify document ───────────────────────────────────
verifyDrop.addEventListener('click', () => verifyInput.click());
verifyDrop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') verifyInput.click(); });
verifyDrop.addEventListener('dragover', (e) => { e.preventDefault(); verifyDrop.classList.add('dragover'); });
verifyDrop.addEventListener('dragleave', () => verifyDrop.classList.remove('dragover'));
verifyDrop.addEventListener('drop', (e) => {
  e.preventDefault();
  verifyDrop.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) verifyFile(file);
});
verifyInput.addEventListener('change', () => {
  if (verifyInput.files[0]) verifyFile(verifyInput.files[0]);
});

async function verifyFile(file) {
  verifyResult.hidden = true;
  verifyResult.className = 'verify-result';
  verifyDrop.querySelector('span').textContent = `Hashing ${file.name}…`;



  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    const res = await fetch(`${API_BASE}/verify?hash=${encodeURIComponent(hashHex)}`);
    const result = await res.json();

    verifyResult.hidden = false;
    if (result.found) {
      verifyResult.classList.add('valid');
      verifyResult.innerHTML = `
        <div class="label" style="color:var(--success)">✓ Document verified on-chain</div>
        <div>Type: ${escHtml(result.type || 'document')}</div>
        <div>ID: ${escHtml(String(result.id || '—'))}</div>
        <div>Registered: ${formatTs(result.timestamp)}</div>
        <div style="font-family:monospace;font-size:0.75rem;margin-top:6px">${escHtml(hashHex)}</div>
      `;
    } else {
      verifyResult.classList.add('invalid');
      verifyResult.innerHTML = `
        <div class="label" style="color:var(--danger)">✗ Not found on-chain</div>
        <div>This file has no matching blockchain record.</div>
        <div style="margin-top:6px;font-family:monospace;font-size:0.75rem">${escHtml(hashHex)}</div>
      `;
    }
  } catch (err) {
    verifyResult.hidden = false;
    verifyResult.innerHTML = `<div class="label" style="color:var(--danger)">Error: ${escHtml(err.message)}</div>`;
  }
  verifyDrop.querySelector('span').textContent = 'Drop a file here or click to verify';
}

// ── On-chain history ──────────────────────────────────
btnLoadHistory.addEventListener('click', loadHistory);

async function loadHistory() {
  historyTableWrap.innerHTML = '<p class="placeholder">Loading from chain…</p>';
  try {
    const res = await authedFetch(`${API_BASE}/announcements?all=true`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderHistoryTable(data.announcements || []);
  } catch (err) {
    historyTableWrap.innerHTML = '<p class="placeholder">Failed to load history.</p>';
    toast('History error: ' + err.message, 'error');
  }
}

function renderHistoryTable(items) {
  if (!items.length) {
    historyTableWrap.innerHTML = '<p class="placeholder">No on-chain events found.</p>';
    return;
  }
  const rows = items.map(ann => `
    <tr>
      <td>${escHtml(String(ann.id || '—'))}</td>
      <td>${escHtml(ann.title || '—')}</td>
      <td><span class="badge badge-cat">${escHtml(ann.category || '—')}</span></td>
      <td>${escHtml(ann.targetGroup || 'all')}</td>
      <td class="mono">${ann.publisher ? ann.publisher.slice(0, 8) + '…' + ann.publisher.slice(-6) : '—'}</td>
      <td>${formatTs(ann.timestamp)}</td>
    </tr>
  `).join('');

  historyTableWrap.innerHTML = `
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Title / Content Hash</th>
          <th>Category</th>
          <th>Group</th>
          <th>Publisher</th>
          <th>Timestamp</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

// ── Helpers ───────────────────────────────────────────
function escHtml(str) {
  if (str === undefined || str === null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTs(ts) {
  if (!ts) return '—';
  const d = new Date(typeof ts === 'number' && ts < 1e12 ? ts * 1000 : Number(ts));
  return isNaN(d) ? '—' : d.toLocaleString();
}

// ── Boot ──────────────────────────────────────────────
btnConnect.addEventListener('click', connectWallet);

if (window.ethereum) {
  window.ethereum.request({ method: 'eth_accounts' }).then(accounts => {
    if (accounts.length) {
      walletAddress = accounts[0];
      onConnected();
      loadAnnouncements();
    }
  });
}
