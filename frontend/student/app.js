/* ===== Student DApp ===== */
'use strict';

const API_BASE = 'http://localhost:3000/api';
const CHAIN_ID = '0x7a69'; // 31337
let walletAddress = null;
let chatHistory = [];

// ── DOM refs ──────────────────────────────────────────
const btnConnect      = document.getElementById('btn-connect');
const walletStatus    = document.getElementById('wallet-status');
const announcementsList = document.getElementById('announcements-list');
const chatMessages    = document.getElementById('chat-messages');
const chatForm        = document.getElementById('chat-form');
const chatInput       = document.getElementById('chat-input');
const btnSend         = document.getElementById('btn-send');
const dropZone        = document.getElementById('drop-zone');
const verifyInput     = document.getElementById('verify-file-input');
const verifyResult    = document.getElementById('verify-result');
const modalOverlay    = document.getElementById('modal-overlay');
const modalClose      = document.getElementById('modal-close');
const modalTitle      = document.getElementById('modal-title');
const modalBody       = document.getElementById('modal-body');
const modalActions    = document.getElementById('modal-actions');

// ── Toast ─────────────────────────────────────────────
function toast(message, type = 'info', duration = 4000) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  document.getElementById('toast-container').appendChild(el);
  setTimeout(() => el.remove(), duration);
}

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
      // chain not added yet — add Hardhat localhost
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
    walletStatus.textContent = walletAddress.slice(0, 6) + '…' + walletAddress.slice(-4);
    walletStatus.className = 'wallet-status connected';
    btnConnect.textContent = 'Connected';
    btnConnect.disabled = true;
    chatInput.disabled = false;
    btnSend.disabled = false;
    toast('Wallet connected!', 'success');
    loadAnnouncements();
  } catch (err) {
    toast('Connection failed: ' + (err.message || err), 'error');
  }
}

window.ethereum?.on('accountsChanged', (accounts) => {
  if (!accounts.length) {
    walletAddress = null;
    walletStatus.textContent = 'Not connected';
    walletStatus.className = 'wallet-status disconnected';
    btnConnect.textContent = 'Connect Wallet';
    btnConnect.disabled = false;
    chatInput.disabled = true;
    btnSend.disabled = true;
    announcementsList.innerHTML = '<p class="placeholder">Connect your wallet to view announcements.</p>';
  } else {
    walletAddress = accounts[0];
    walletStatus.textContent = walletAddress.slice(0, 6) + '…' + walletAddress.slice(-4);
    loadAnnouncements();
  }
});

// ── Auth headers ──────────────────────────────────────
async function buildAuthHeaders() {
  const nonce = String(Date.now());
  const message = `AcademicAssistant-auth:${nonce}`;
  const signature = await window.ethereum.request({
    method: 'personal_sign',
    params: [message, walletAddress],
  });
  return {
    'Content-Type': 'application/json',
    'x-wallet-address': walletAddress,
    'x-wallet-signature': signature,
    'x-wallet-nonce': nonce,
  };
}

async function authedFetch(url, options = {}) {
  const headers = await buildAuthHeaders();
  return fetch(url, { ...options, headers: { ...headers, ...(options.headers || {}) } });
}

// ── Announcements ─────────────────────────────────────
async function loadAnnouncements() {
  announcementsList.innerHTML = '<p class="placeholder">Loading…</p>';
  try {
    const res = await authedFetch(`${API_BASE}/announcements`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    renderAnnouncements(data.announcements || []);
  } catch (err) {
    announcementsList.innerHTML = '<p class="placeholder">Failed to load announcements.</p>';
    toast('Error loading announcements: ' + err.message, 'error');
  }
}

function renderAnnouncements(items) {
  if (!items.length) {
    announcementsList.innerHTML = '<p class="placeholder">No announcements yet.</p>';
    return;
  }
  announcementsList.innerHTML = '';
  items.forEach(ann => {
    const card = document.createElement('div');
    card.className = 'announcement-card' + (ann.acknowledged ? ' acknowledged' : '');
    card.innerHTML = `
      <div class="card-header">
        <span class="card-title">${escHtml(ann.title || `Announcement #${ann.id}`)}</span>
        <span class="badge badge-category">${escHtml(ann.category || '')}</span>
      </div>
      <div class="card-meta">
        <span>Group: <b>${escHtml(ann.targetGroup || 'all')}</b></span>
        <span>${formatTs(ann.timestamp)}</span>
        ${ann.acknowledged ? '<span class="badge badge-read">✓ Read</span>' : ''}
      </div>
    `;
    card.addEventListener('click', () => openAnnouncementModal(ann));
    announcementsList.appendChild(card);
  });
}

// ── Announcement modal ────────────────────────────────
async function openAnnouncementModal(ann) {
  modalTitle.textContent = ann.title || `Announcement #${ann.id}`;
  modalBody.innerHTML = `
    <div class="meta-row"><span class="meta-key">Category</span><span>${escHtml(ann.category || '—')}</span></div>
    <div class="meta-row"><span class="meta-key">Target Group</span><span>${escHtml(ann.targetGroup || 'all')}</span></div>
    <div class="meta-row"><span class="meta-key">Published</span><span>${formatTs(ann.timestamp)}</span></div>
    <div class="meta-row"><span class="meta-key">Publisher</span><span style="font-family:monospace;font-size:0.8rem">${escHtml(ann.publisher || '—')}</span></div>
    ${ann.content ? `<div class="meta-row" style="margin-top:12px">${escHtml(ann.content)}</div>` : ''}
    <div class="hash"><strong>Content hash:</strong><br/>${escHtml(ann.contentHash || '—')}</div>
  `;

  modalActions.innerHTML = '';
  if (!ann.acknowledged) {
    const btnAck = document.createElement('button');
    btnAck.className = 'btn btn-success';
    btnAck.textContent = 'Acknowledge (sign on-chain)';
    btnAck.addEventListener('click', () => acknowledgeAnnouncement(ann.id, btnAck));
    modalActions.appendChild(btnAck);
  } else {
    const span = document.createElement('span');
    span.style.cssText = 'font-size:0.85rem;color:var(--success);align-self:center';
    span.textContent = '✓ Already acknowledged';
    modalActions.appendChild(span);
  }

  const btnClose2 = document.createElement('button');
  btnClose2.className = 'btn btn-ghost';
  btnClose2.textContent = 'Close';
  btnClose2.addEventListener('click', closeModal);
  modalActions.appendChild(btnClose2);

  modalOverlay.classList.remove('hidden');
}

async function acknowledgeAnnouncement(announcementId, btn) {
  btn.disabled = true;
  btn.textContent = 'Waiting for signature…';
  try {
    const res = await authedFetch(`${API_BASE}/acknowledge/${announcementId}`, { method: 'POST' });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }
    const { to, data } = await res.json();
    const txHash = await window.ethereum.request({
      method: 'eth_sendTransaction',
      params: [{ from: walletAddress, to, data }],
    });
    toast(`Acknowledgment submitted! Tx: ${txHash.slice(0, 10)}…`, 'success', 6000);
    closeModal();
    loadAnnouncements();
  } catch (err) {
    toast('Acknowledgment failed: ' + (err.message || err), 'error');
    btn.disabled = false;
    btn.textContent = 'Acknowledge (sign on-chain)';
  }
}

function closeModal() {
  modalOverlay.classList.add('hidden');
  modalTitle.textContent = '';
  modalBody.innerHTML = '';
  modalActions.innerHTML = '';
}

modalClose.addEventListener('click', closeModal);
modalOverlay.addEventListener('click', (e) => { if (e.target === modalOverlay) closeModal(); });

// ── Chat ──────────────────────────────────────────────
chatForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const question = chatInput.value.trim();
  if (!question || !walletAddress) return;
  chatInput.value = '';
  appendMessage('user', question);
  chatHistory.push({ role: 'user', content: question });

  const thinking = appendMessage('assistant', 'Thinking…', 'thinking');
  btnSend.disabled = true;
  chatInput.disabled = true;

  try {
    const res = await authedFetch(`${API_BASE}/chat`, {
      method: 'POST',
      body: JSON.stringify({ question, history: chatHistory }),
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(errBody.error || `HTTP ${res.status}`);
    }
    const { answer } = await res.json();
    thinking.remove();
    const msg = appendMessage('assistant', answer);
    chatHistory.push({ role: 'assistant', content: answer });
    // keep history bounded
    if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
  } catch (err) {
    thinking.textContent = 'Error: ' + (err.message || err);
    thinking.classList.remove('thinking');
  } finally {
    btnSend.disabled = false;
    chatInput.disabled = false;
    chatInput.focus();
  }
});

function appendMessage(role, text, extra = '') {
  const el = document.createElement('div');
  el.className = `message ${role} ${extra}`.trim();
  el.textContent = text;
  chatMessages.appendChild(el);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return el;
}

// ── Document Verifier ─────────────────────────────────
dropZone.addEventListener('click', () => verifyInput.click());
dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') verifyInput.click(); });

dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('dragover'); });
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));
dropZone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('dragover');
  const file = e.dataTransfer.files[0];
  if (file) verifyFile(file);
});

verifyInput.addEventListener('change', () => {
  const file = verifyInput.files[0];
  if (file) verifyFile(file);
});

async function verifyFile(file) {
  verifyResult.hidden = true;
  verifyResult.className = 'verify-result';
  dropZone.querySelector('span').textContent = `Computing hash for: ${file.name}…`;

  try {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = '0x' + hashArray.map(b => b.toString(16).padStart(2, '0')).join('');

    // Try to find matching announcement or document across listed items
    // We delegate to GET /api/verify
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
        <div>SHA-256: <span style="font-family:monospace;font-size:0.75rem">${escHtml(hashHex)}</span></div>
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

  dropZone.querySelector('span').innerHTML = 'Drag &amp; drop a file here<br/>or click to select';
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

// Auto-connect if already authorized
if (window.ethereum) {
  window.ethereum.request({ method: 'eth_accounts' }).then(accounts => {
    if (accounts.length) {
      walletAddress = accounts[0];
      walletStatus.textContent = walletAddress.slice(0, 6) + '…' + walletAddress.slice(-4);
      walletStatus.className = 'wallet-status connected';
      btnConnect.textContent = 'Connected';
      btnConnect.disabled = true;
      chatInput.disabled = false;
      btnSend.disabled = false;
      loadAnnouncements();
    }
  });
}
