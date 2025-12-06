/**
 * Renderer.js - UI Logic
 * Handles navigation, modals, toasts, and general UI interactions
 */

// ==================== State ====================
const state = {
    currentTab: 'accounts',
    settings: null,
    logs: []
};

// ==================== DOM Elements ====================
const elements = {
    // Navigation
    navItems: document.querySelectorAll('.nav-item'),
    panels: document.querySelectorAll('.panel'),

    // Window controls
    btnMinimize: document.getElementById('btn-minimize'),
    btnMaximize: document.getElementById('btn-maximize'),
    btnClose: document.getElementById('btn-close'),

    // Settings
    serverUrl: document.getElementById('server-url'),
    apiKey: document.getElementById('api-key'),
    toggleApiKey: document.getElementById('toggle-api-key'),
    translationProvider: document.getElementById('translation-provider'),
    autoTranslate: document.getElementById('auto-translate'),
    showPreview: document.getElementById('show-preview'),
    btnSaveSettings: document.getElementById('btn-save-settings'),
    btnTestConnection: document.getElementById('btn-test-connection'),

    // Logs
    logsContainer: document.getElementById('logs-container'),
    btnClearLogs: document.getElementById('btn-clear-logs'),
    emptyLogs: document.getElementById('empty-logs'),

    // Modal
    modalOverlay: document.getElementById('modal-overlay'),
    modalTitle: document.getElementById('modal-title'),
    modalBody: document.getElementById('modal-body'),
    modalClose: document.getElementById('modal-close'),
    modalCancel: document.getElementById('modal-cancel'),
    modalConfirm: document.getElementById('modal-confirm'),

    // Toast
    toastContainer: document.getElementById('toast-container')
};

// ==================== Initialization ====================
document.addEventListener('DOMContentLoaded', async () => {
    initWindowControls();
    initNavigation();
    initNotes();
    initModal();
    initLicenseListener();
    await loadSettings();
    await loadLicenseInfo();

    // Atualizar informações da licença periodicamente (a cada 5 minutos)
    setInterval(loadLicenseInfo, 5 * 60 * 1000);
});

// ==================== Window Controls ====================
function initWindowControls() {
    elements.btnMinimize.addEventListener('click', () => {
        window.electronAPI.window.minimize();
    });

    elements.btnMaximize.addEventListener('click', () => {
        window.electronAPI.window.maximize();
    });

    elements.btnClose.addEventListener('click', () => {
        window.electronAPI.window.close();
    });
}

// ==================== Navigation ====================
function initNavigation() {
    elements.navItems.forEach(item => {
        item.addEventListener('click', async () => {
            const tab = item.dataset.tab;

            if (tab === 'robot') {
                try {
                    showToast('info', '正在启动', '正在打开自动化机器人...');
                    const result = await window.electronAPI.robot.open();
                    if (!result.success) {
                        showToast('error', '错误', '打开机器人失败: ' + result.error);
                    }
                } catch (e) {
                    console.error('Erro no botão robô:', e);
                    showToast('error', '错误', '与机器人通信失败');
                }
                return; // Não muda de aba
            }

            switchTab(tab);
        });
    });
}

function switchTab(tabName) {
    // Update nav items
    elements.navItems.forEach(item => {
        item.classList.toggle('active', item.dataset.tab === tabName);
    });

    // Update panels
    elements.panels.forEach(panel => {
        const panelId = panel.id.replace('panel-', '');
        panel.classList.toggle('active', panelId === tabName);
    });

    // Hide webview container when viewing panels
    const webviewContainer = document.getElementById('webview-container');
    if (webviewContainer) {
        webviewContainer.classList.remove('active');
    }

    state.currentTab = tabName;
}

// ==================== Notes ====================
function initNotes() {
    const notesTextarea = document.getElementById('user-notes');
    const saveBtn = document.getElementById('btn-save-notes');
    const statusEl = document.getElementById('notes-status');

    if (!notesTextarea) return;

    // Load saved notes
    const savedNotes = localStorage.getItem('user_notes');
    if (savedNotes) {
        notesTextarea.value = savedNotes;
    }

    // Auto-save logic
    let timeout;
    notesTextarea.addEventListener('input', () => {
        statusEl.classList.remove('visible');
        clearTimeout(timeout);
        timeout = setTimeout(() => {
            localStorage.setItem('user_notes', notesTextarea.value);
            statusEl.textContent = '自动保存';
            statusEl.classList.add('visible');
            setTimeout(() => statusEl.classList.remove('visible'), 2000);
        }, 1000);
    });

    // Manual save
    if (saveBtn) {
        saveBtn.addEventListener('click', () => {
            localStorage.setItem('user_notes', notesTextarea.value);
            showToast('success', '已保存', '笔记已成功保存');
        });
    }
}

// Settings functions removed (hardcoded)
async function loadSettings() {
    // Only load internal state if needed, UI is gone
    state.settings = await window.electronAPI.settings.get();
}

async function saveSettings() {
    // Hardcoded
}



async function testConnection() {
    const serverUrl = elements.serverUrl.value.trim();

    if (!serverUrl) {
        showToast('error', 'Erro', 'Digite a URL do servidor');
        return;
    }

    elements.btnTestConnection.disabled = true;
    elements.btnTestConnection.innerHTML = `
        <svg class="spinner" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M21 12a9 9 0 11-6.219-8.56"/>
        </svg>
        Testando...
    `;

    try {
        const response = await fetch(`${serverUrl}/health`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json'
            },
            timeout: 5000
        });

        if (response.ok) {
            showToast('success', '已连接!', '服务器运行正常');
        } else {
            showToast('error', '错误', `服务器返回状态 ${response.status}`);
        }
    } catch (error) {
        showToast('error', '连接失败', '无法连接到服务器');
    } finally {
        elements.btnTestConnection.disabled = false;
        elements.btnTestConnection.innerHTML = `
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                <polyline points="22 4 12 14.01 9 11.01"/>
            </svg>
            Testar Conexão
        `;
    }
}

// ==================== Logs ====================
async function loadLogs() {
    try {
        state.logs = await window.electronAPI.logs.getAll();
        renderLogs();
    } catch (error) {
        console.error('Erro ao carregar logs:', error);
    }
}

// ==================== License Info ====================
function updateLicenseUI(licenseCheck) {
    try {
        const keyEl = document.getElementById('license-display-key');
        const statusTextEl = document.getElementById('license-display-status');
        const statusBadgeEl = document.getElementById('license-status-badge');
        const validityEl = document.getElementById('license-display-validity');
        const limitEl = document.getElementById('license-display-limit');

        if (licenseCheck.valid && licenseCheck.license) {
            const license = licenseCheck.license;
            const licenseKey = licenseCheck.licenseKey || '-';

            // Exibir chave
            if (keyEl) keyEl.textContent = licenseKey;

            // Exibir status
            const status = license.status || 'ATIVA';
            if (statusTextEl) statusTextEl.textContent = status === 'ATIVA' ? '已激活' : '未激活';

            // Atualizar estado global
            state.license = license;

            // Verificar alertas e avisos
            checkLicenseWarnings(license);

            if (statusBadgeEl) {
                if (status === 'ATIVA') {
                    statusBadgeEl.classList.remove('inactive');
                } else {
                    statusBadgeEl.classList.add('inactive');
                }
            }

            // Exibir validade
            if (validityEl) {
                if (license.validade === 'Permanente') {
                    validityEl.textContent = '永久有效';
                } else if (license.validade) {
                    try {
                        const parts = license.validade.split('-');
                        if (parts.length === 3) {
                            const year = parseInt(parts[0]);
                            const month = parseInt(parts[1]) - 1;
                            const day = parseInt(parts[2]);
                            const date = new Date(year, month, day);
                            validityEl.textContent = date.toLocaleDateString('zh-CN');
                        } else {
                            const date = new Date(license.validade);
                            validityEl.textContent = date.toLocaleDateString('zh-CN', { timeZone: 'UTC' });
                        }
                    } catch (e) {
                        validityEl.textContent = license.validade;
                    }
                } else {
                    validityEl.textContent = '-';
                }
            }

            // Exibir limite
            if (limitEl) {
                limitEl.textContent = `${license.limite_sessoes || 1} 账户`;
            }

            // Exibir MAC
            const macEl = document.getElementById('license-display-mac');
            if (macEl) {
                macEl.textContent = license.mac_autorizado || license.mac || license.hardware_id || '-';
            }
        } else {
            // Inválida
            if (keyEl) keyEl.textContent = licenseCheck.licenseKey || '-';
            if (statusTextEl) statusTextEl.textContent = 'INATIVA';
            if (statusBadgeEl) statusBadgeEl.classList.add('inactive');
            if (validityEl) validityEl.textContent = '-';
            if (limitEl) limitEl.textContent = '-';
            const macEl = document.getElementById('license-display-mac');
            if (macEl) macEl.textContent = '-';
        }
    } catch (error) {
        console.error('Erro ao atualizar UI da licença:', error);
    }
}

async function loadLicenseInfo() {
    try {
        const licenseCheck = await window.electronAPI.license.check();
        updateLicenseUI(licenseCheck);
    } catch (error) {
        console.error('Erro ao carregar informações da licença:', error);
    }
}

// Inicializar listener de updates
function initLicenseListener() {
    if (window.electronAPI.license.onUpdate) {
        window.electronAPI.license.onUpdate((data) => {
            console.log('Update de licença recebido no renderer:', data);
            updateLicenseUI(data);
        });
    }
}

// Helper to parse date (YYYY-MM-DD or DD/MM/YYYY)
function parseLicenseDate(dateStr) {
    if (!dateStr) return null;

    // Try YYYY-MM-DD
    if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
        return new Date(dateStr);
    }

    // Try DD/MM/YYYY
    const brMatch = dateStr.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (brMatch) {
        // Javascript Date(year, monthIndex, day)
        return new Date(brMatch[3], brMatch[2] - 1, brMatch[1]);
    }

    return new Date(dateStr);
}

function checkLicenseWarnings(license) {
    const accountTab = document.querySelector('[data-tab="account"]');
    if (!accountTab) return;

    let warning = false;

    // 1. Check Expiration (7 days)
    if (license && license.validade) {
        const validUntil = parseLicenseDate(license.validade);
        if (validUntil && !isNaN(validUntil.getTime())) {
            const now = new Date();
            // Reset hours for fair comparison
            validUntil.setHours(23, 59, 59, 999);
            now.setHours(0, 0, 0, 0);

            const diffTime = validUntil - now;
            const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

            console.log(`Checking expiration: Validade=${license.validade}, Parsed=${validUntil.toDateString()}, Diff=${diffDays} days`);

            if (diffDays <= 7) warning = true;
        }
    }

    // 2. Check Account Limit (90%)
    const currentAccounts = (typeof accountsState !== 'undefined' && accountsState.accounts) ? accountsState.accounts.length : 0;
    const limit = (license && license.limite_sessoes) ? license.limite_sessoes : 1;

    console.log(`Checking limits: Current=${currentAccounts}, Limit=${limit}, Warning Threshold=${limit * 0.9}`);

    if (currentAccounts >= limit * 0.9) warning = true;

    if (warning) {
        accountTab.classList.add('warning-pulse');
        // Force redraw helper
        accountTab.style.animation = 'none';
        accountTab.offsetHeight; /* trigger reflow */
        accountTab.style.animation = null;
    } else {
        accountTab.classList.remove('warning-pulse');
    }
}

// Expose functions for other modules
window.rendererState = state;
window.checkLicenseWarnings = checkLicenseWarnings;

function renderLogs() {
    const container = elements.logsContainer;

    if (state.logs.length === 0) {
        elements.emptyLogs.style.display = 'flex';
        return;
    }

    elements.emptyLogs.style.display = 'none';

    // Clear existing logs (except empty state)
    Array.from(container.children).forEach(child => {
        if (child.id !== 'empty-logs') {
            child.remove();
        }
    });

    // Add logs
    state.logs.forEach(log => {
        const logEl = createLogElement(log);
        container.insertBefore(logEl, elements.emptyLogs);
    });
}

function createLogElement(log) {
    const div = document.createElement('div');
    div.className = 'log-item';

    const time = new Date(log.timestamp).toLocaleTimeString('pt-BR');
    const iconClass = log.direction === 'incoming' ? 'incoming' : 'outgoing';
    const iconSvg = log.direction === 'incoming'
        ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="22 12 16 12"/><path d="M22 6l-4 6 4 6"/><path d="M2 12h10"/></svg>'
        : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="2 12 8 12"/><path d="M2 6l4 6-4 6"/><path d="M12 12h10"/></svg>';

    div.innerHTML = `
        <div class="log-icon ${iconClass}">
            ${iconSvg}
        </div>
        <div class="log-content">
            <div class="log-header">
                <span class="log-platform ${log.platform}">${log.platform}</span>
                <span class="log-time">${time}</span>
            </div>
            <div class="log-text">
                <span class="original">${escapeHtml(log.original)}</span>
                <span class="arrow">→</span>
                <span class="translated">${escapeHtml(log.translated)}</span>
            </div>
        </div>
    `;

    return div;
}

async function addLog(log) {
    try {
        const savedLog = await window.electronAPI.logs.add(log);
        state.logs.unshift(savedLog);
        // UI Removed
    } catch (error) {
        console.error('Erro ao adicionar log:', error);
    }
}

async function clearLogs() {
    showModal({
        title: '清除日志',
        body: '<p>您确定要清除所有日志吗？</p>',
        onConfirm: async () => {
            try {
                await window.electronAPI.logs.clear();
                state.logs = [];
                renderLogs();
                showToast('success', '已清理!', '日志已成功清除');
            } catch (error) {
                console.error('Erro ao limpar logs:', error);
                showToast('error', '错误', '无法清除日志');
            }
        }
    });
}

// ==================== Modal ====================
let modalCallback = null;

function initModal() {
    elements.modalClose.addEventListener('click', hideModal);
    elements.modalCancel.addEventListener('click', hideModal);
    elements.modalConfirm.addEventListener('click', () => {
        if (modalCallback) {
            modalCallback();
        }
        hideModal();
    });

    elements.modalOverlay.addEventListener('click', (e) => {
        if (e.target === elements.modalOverlay) {
            hideModal();
        }
    });
}

function showModal({ title, body, confirmText = 'Confirmar', onConfirm, onShow }) {
    console.log('showModal called with title:', title);
    console.log('Modal elements:', {
        modalTitle: elements.modalTitle,
        modalBody: elements.modalBody,
        modalConfirm: elements.modalConfirm,
        modalOverlay: elements.modalOverlay
    });

    if (!elements.modalTitle || !elements.modalBody || !elements.modalOverlay) {
        console.error('Modal elements not found!');
        return;
    }

    elements.modalTitle.textContent = title;
    elements.modalBody.innerHTML = body;
    elements.modalConfirm.textContent = confirmText;
    modalCallback = onConfirm;
    elements.modalOverlay.classList.add('active');
    console.log('Modal overlay class after add:', elements.modalOverlay.className);

    // Call onShow callback after modal is rendered
    if (onShow) {
        setTimeout(onShow, 50);
    }
}

function hideModal() {
    elements.modalOverlay.classList.remove('active');
    modalCallback = null;
}

// ==================== Toast ====================
function showToast(type, title, message, duration = 4000) {
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const iconSvg = {
        success: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="20 6 9 17 4 12"/></svg>',
        error: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>',
        info: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>'
    };

    toast.innerHTML = `
        <div class="toast-icon">${iconSvg[type]}</div>
        <div class="toast-content">
            <div class="toast-title">${title}</div>
            <div class="toast-message">${message}</div>
        </div>
    `;

    elements.toastContainer.appendChild(toast);

    setTimeout(() => {
        toast.style.animation = 'slideIn var(--transition-normal) ease reverse';
        setTimeout(() => toast.remove(), 250);
    }, duration);
}

// ==================== Utilities ====================
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ==================== Exports ====================
window.showToast = showToast;
window.showModal = showModal;
window.hideModal = hideModal;
window.addLog = addLog;
window.switchTab = switchTab;
window.getSettings = () => state.settings;
