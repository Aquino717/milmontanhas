/**
 * Accounts.js - Account Management
 * Handles creating, updating, and deleting WhatsApp and Telegram accounts
 */

// ==================== State ====================
const accountsState = {
    accounts: [],
    activeAccountId: null
};

// ==================== DOM Elements ====================
const accountElements = {
    grid: document.getElementById('accounts-grid'),
    emptyState: document.getElementById('empty-accounts'),
    tabsContainer: document.getElementById('tabs-container'),
    platformCards: document.querySelectorAll('.platform-card')
};

// ==================== Initialization ====================
document.addEventListener('DOMContentLoaded', async () => {
    await loadAccounts();
    initPlatformCards();

    // Quick add button
    document.getElementById('btn-add-account-quick')?.addEventListener('click', () => {
        window.switchTab('add-account');
    });

    // Empty state add button
    document.getElementById('btn-add-account-empty')?.addEventListener('click', () => {
        window.switchTab('add-account');
    });

    // Search filter
    const searchInput = document.getElementById('account-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            renderQuickAccess(e.target.value);
        });
    }

    // Global Actions (Minimize & Emergency Stop)
    document.getElementById('btn-minimize-all')?.addEventListener('click', () => {
        if (window.minimizeAllWebViews) {
            window.minimizeAllWebViews();
            window.showToast('info', 'UI', '所有窗口已最小化 (All windows minimized)');
        }
    });

    document.getElementById('btn-emergency-stop')?.addEventListener('click', () => {
        if (confirm('【紧急停止】\n是否立即断开所有会话？\n这将在本地销毁所有 Webview 以停止网络活动。\n\nAre you sure you want to disconnect ALL sessions immediately?')) {
            if (window.emergencyDisconnectAll) {
                window.emergencyDisconnectAll();
            }
        }
    });
});



// IP Check
checkNetworkIP();
document.getElementById('btn-refresh-ip')?.addEventListener('click', () => {
    checkNetworkIP();
});

async function checkNetworkIP() {
    const display = document.getElementById('ip-display-text');
    if (!display) return;

    display.innerHTML = 'IP: <span class="loading-dots">正在检测</span>';
    display.style.color = '#666';

    const updateDisplay = (ip, countryCode, countryName) => {
        const isBR = countryCode === 'BR';
        const isCN = countryCode === 'CN';

        let flag = '🌐';
        if (isBR) flag = '🇧🇷';
        if (isCN) flag = '🇨🇳';

        // Localization for display
        let locationName = countryName;
        if (isBR) locationName = '巴西 (Brazil)';
        if (isCN) locationName = '中国 (China)';

        const statusText = isBR ? 'Seguro (Safe)' : `${locationName} (VPN)`;
        const color = isBR ? '#16a34a' : '#ea580c'; // Green for BR, Orange for others

        display.innerHTML = `IP: ${ip} <span style="color:${color}; font-weight:bold; margin-left: 8px;">[${flag} ${statusText}]</span>`;
    };

    try {
        // Primary API: ipapi.co
        const response = await fetch('https://ipapi.co/json/');
        if (!response.ok) throw new Error('ipapi.co failed');
        const data = await response.json();
        updateDisplay(data.ip, data.country_code, data.country_name);
    } catch (error) {
        console.warn('Primary IP API failed, trying fallback:', error);
        // Secondary API: ip-api.com
        try {
            const res2 = await fetch('http://ip-api.com/json/');
            if (!res2.ok) throw new Error('ip-api.com failed');
            const data2 = await res2.json();
            updateDisplay(data2.query, data2.countryCode, data2.country);
        } catch (e2) {
            console.warn('Secondary IP API failed, trying third option:', e2);
            // Third Option: ipinfo.io
            try {
                const res3 = await fetch('https://ipinfo.io/json');
                if (!res3.ok) throw new Error('ipinfo.io failed');
                const data3 = await res3.json();
                updateDisplay(data3.ip, data3.country, 'Unknown');
            } catch (e3) {
                // Final Fallback: Simple IP
                try {
                    const res4 = await fetch('https://api.ipify.org?format=json');
                    const data4 = await res4.json();
                    display.innerHTML = `IP: ${data4.ip} <span style="color:#f59e0b;">(Location Unknown)</span>`;
                } catch (e4) {
                    display.innerHTML = 'IP: <span style="color:#ef4444;">检测失败 (Offline)</span>';
                }
            }
        }
    }
}

// ==================== Load Accounts ====================
async function loadAccounts() {
    try {
        accountsState.accounts = await window.electronAPI.accounts.getAll();
        renderAccounts();
        renderQuickAccess();
    } catch (error) {
        console.error('Erro ao carregar contas:', error);
        window.showToast('error', '错误', '无法加载账户');
    }
}

// ==================== Render Accounts by Platform ====================
function renderQuickAccess(filter = '') {
    const whatsappContainer = document.getElementById('whatsapp-accounts');
    const telegramContainer = document.getElementById('telegram-accounts');
    const whatsappCount = document.getElementById('whatsapp-count');
    const telegramCount = document.getElementById('telegram-count');
    const whatsappSection = document.getElementById('whatsapp-section');
    const telegramSection = document.getElementById('telegram-section');

    if (!whatsappContainer || !telegramContainer) return;

    whatsappContainer.innerHTML = '';
    telegramContainer.innerHTML = '';

    const searchTerm = filter.toLowerCase().trim();

    const filteredAccounts = accountsState.accounts.filter(a => {
        const name = (a.profileName || a.name || '').toLowerCase();
        const phone = (a.profilePhone || '').toLowerCase();
        return name.includes(searchTerm) || phone.includes(searchTerm);
    });

    const whatsappAccounts = filteredAccounts.filter(a => a.platform === 'whatsapp');
    const telegramAccounts = filteredAccounts.filter(a => a.platform === 'telegram');

    // Update counts (show total even if filtered? No, show filtered count usually, or total. user preference. Let's show filtered count)
    if (whatsappCount) whatsappCount.textContent = whatsappAccounts.length;
    if (telegramCount) telegramCount.textContent = telegramAccounts.length;

    // Show/Hide sections if empty filter results
    // If searchTerm is active, we might want to hide sections with 0 results to reduce clutter
    if (whatsappSection) whatsappSection.style.display = whatsappAccounts.length > 0 || !searchTerm ? 'block' : 'none';
    if (telegramSection) telegramSection.style.display = telegramAccounts.length > 0 || !searchTerm ? 'block' : 'none';

    // Render WhatsApp accounts
    whatsappAccounts.forEach(account => {
        whatsappContainer.appendChild(createAccountCard(account));
    });

    // Render Telegram accounts
    telegramAccounts.forEach(account => {
        telegramContainer.appendChild(createAccountCard(account));
    });
}

function createAccountCard(account) {
    const card = document.createElement('div');
    card.className = 'account-card-mini';
    card.dataset.id = String(account.id);

    const platformIcon = account.platform === 'whatsapp'
        ? `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z"/></svg>`
        : `<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>`;

    const displayName = account.profileName || account.name;
    const displayPhone = account.profilePhone || '';
    const unreadCount = account.unreadCount || 0;

    const avatarHtml = account.profileAvatar
        ? `<img src="${account.profileAvatar}" alt="">`
        : platformIcon;

    card.innerHTML = `
        <div class="card-avatar">
            ${avatarHtml}
            <span class="notification-badge ${unreadCount === 0 ? 'hidden' : ''}" data-account-id="${account.id}">${unreadCount}</span>
        </div>
        <div class="card-info">
            <div class="card-name">${escapeHtml(displayName)}</div>
            <div class="card-phone">${escapeHtml(displayPhone)}</div>
        </div>
        <div class="card-actions">
            <button class="card-action-btn open" title="打开">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
                    <polyline points="15 3 21 3 21 9"/>
                    <line x1="10" y1="14" x2="21" y2="3"/>
                </svg>
            </button>
            <button class="card-action-btn settings" title="设置">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="3"/>
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
            </button>
            <button class="card-action-btn delete" title="删除">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="3 6 5 6 21 6"/>
                    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
            </button>
        </div>
    `;

    // Click to open
    card.addEventListener('click', (e) => {
        if (!e.target.closest('.card-action-btn')) {
            openAccount(account.id);
        }
    });

    // Open button
    const openBtn = card.querySelector('.card-action-btn.open');
    if (openBtn) {
        openBtn.onclick = (e) => {
            e.stopPropagation();
            openAccount(account.id);
        };
    }

    // Delete button
    const deleteBtn = card.querySelector('.card-action-btn.delete');
    if (deleteBtn) {
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            deleteAccount(account.id);
        };
    }

    // Settings button
    const settingsBtn = card.querySelector('.card-action-btn.settings');
    if (settingsBtn) {
        settingsBtn.onclick = (e) => {
            e.stopPropagation();
            showAccountSettings(account.id);
        };
    }

    return card;
}

// Update unread count for an account
function updateUnreadCount(accountId, count) {
    const badge = document.querySelector(`.notification-badge[data-account-id="${accountId}"]`);
    if (badge) {
        badge.textContent = count;
        badge.classList.toggle('hidden', count === 0);
    }

    // Update account state
    const account = accountsState.accounts.find(a => String(a.id) === String(accountId));
    if (account) {
        account.unreadCount = count;
    }
}

// Make it globally accessible
window.updateUnreadCount = updateUnreadCount;

// ==================== Render Accounts ====================
function renderAccounts() {
    const emptyEl = document.getElementById('empty-accounts');
    const accountsSections = document.getElementById('accounts-sections');

    if (accountsState.accounts.length === 0) {
        if (emptyEl) emptyEl.style.display = 'flex';
        if (accountsSections) accountsSections.style.display = 'none';
    } else {
        if (emptyEl) emptyEl.style.display = 'none';
        if (accountsSections) accountsSections.style.display = 'flex';
    }

    renderQuickAccess();

    // Check for limit warnings
    if (window.checkLicenseWarnings && window.rendererState && window.rendererState.license) {
        window.checkLicenseWarnings(window.rendererState.license);
    }
}

// ==================== Platform Cards ====================
function initPlatformCards() {
    accountElements.platformCards.forEach(card => {
        card.addEventListener('click', () => {
            const platform = card.dataset.platform;
            addNewAccount(platform);
        });
    });
}

// ==================== Account Actions ====================
async function addNewAccount(platform) {
    // Check License Limit
    const license = window.rendererState?.license;
    const currentCount = accountsState.accounts.length;

    // Default to 1 if license not loaded (safety)
    const limit = license?.limite_sessoes || 1;

    if (currentCount >= limit) {
        window.showToast('error', '达到上限', `您的许可证仅允许 ${limit} 个账户。请升级您的套餐。`);
        return;
    }

    const platformName = platform === 'whatsapp' ? 'WhatsApp' : 'Telegram';
    const platformColor = platform === 'whatsapp' ? '#25D366' : '#0088cc';

    window.showModal({
        title: `新账户 ${platformName}`,
        body: `
            <div style="display:flex;flex-direction:column;gap:20px;">
                <div style="text-align:center;padding:20px 0;">
                    <div id="new-account-avatar-preview" style="
                        width:80px;height:80px;margin:0 auto;border-radius:50%;
                        background:var(--bg-glass);display:flex;align-items:center;
                        justify-content:center;border:2px dashed ${platformColor};
                        cursor:pointer;overflow:hidden;
                    ">
                        <span style="font-size:32px;">📷</span>
                    </div>
                    <p style="color:var(--text-muted);font-size:12px;margin-top:8px;">点击添加照片 (可选)</p>
                    <input type="file" id="new-account-avatar-input" accept="image/*" style="display:none;">
                </div>
                
                <div class="form-group" style="margin-bottom:0;">
                    <label style="color:var(--text-secondary);font-size:13px;margin-bottom:6px;display:block;">
                        电话号码 <span style="color:#ef4444;">*</span>
                    </label>
                    <input type="tel" id="new-account-phone" placeholder="+55 11 99999-9999" 
                        style="width:100%;padding:12px 16px;background:var(--bg-card);border:1px solid var(--border-color);
                        border-radius:8px;color:var(--text-primary);font-size:15px;outline:none;">
                </div>
                
                <div class="form-group" style="margin-bottom:0;">
                    <label style="color:var(--text-secondary);font-size:13px;margin-bottom:6px;display:block;">
                        账户名称 <span style="color:#ef4444;">*</span>
                    </label>
                    <input type="text" id="new-account-name" placeholder="例如: 工作, 个人..."
                        style="width:100%;padding:12px 16px;background:var(--bg-card);border:1px solid var(--border-color);
                        border-radius:8px;color:var(--text-primary);font-size:15px;outline:none;">
                </div>
            </div>
        `,
        confirmText: '连接',
        onShow: () => {
            const avatarPreview = document.getElementById('new-account-avatar-preview');
            const avatarInput = document.getElementById('new-account-avatar-input');

            avatarPreview?.addEventListener('click', () => avatarInput?.click());

            avatarInput?.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        avatarPreview.innerHTML = `<img src="${ev.target.result}" style="width:100%;height:100%;object-fit:cover;">`;
                        avatarPreview.dataset.avatar = ev.target.result;
                    };
                    reader.readAsDataURL(file);
                }
            });

            // Focus phone input
            setTimeout(() => document.getElementById('new-account-phone')?.focus(), 100);
        },
        onConfirm: async () => {
            const phone = document.getElementById('new-account-phone').value.trim();
            const name = document.getElementById('new-account-name').value.trim();
            const avatarPreview = document.getElementById('new-account-avatar-preview');
            const avatar = avatarPreview?.dataset?.avatar || null;

            if (!phone) {
                window.showToast('error', '错误', '请输入电话号码');
                return;
            }

            if (!name) {
                window.showToast('error', '错误', '请输入账户名称');
                return;
            }

            try {
                const account = await window.electronAPI.accounts.add({
                    platform,
                    name: name,
                    profileName: name,
                    profilePhone: phone,
                    profileAvatar: avatar,
                    translationEnabled: true
                });

                accountsState.accounts.push(account);
                renderAccounts();
                renderQuickAccess();

                // Open the new account to scan QR
                openAccount(account.id);

                window.showToast('success', '账户已创建', '请扫描二维码进行连接');
            } catch (error) {
                console.error('Erro ao adicionar conta:', error);
                window.showToast('error', '错误', '无法添加账户');
            }
        }
    });
}

function openAccount(accountId) {
    const account = accountsState.accounts.find(a => String(a.id) === String(accountId));
    if (!account) return;

    accountsState.activeAccountId = accountId;

    // Show webview
    window.openWebView(account);

    // Switch to accounts panel to hide it
    const webviewContainer = document.getElementById('webview-container');
    webviewContainer.classList.add('active');
}

function closeAccountTab(accountId) {
    window.closeWebView(accountId);

    if (accountsState.activeAccountId === accountId) {
        accountsState.activeAccountId = null;
        const webviewContainer = document.getElementById('webview-container');
        webviewContainer.classList.remove('active');
    }
}

async function deleteAccount(accountId) {
    const account = accountsState.accounts.find(a => String(a.id) === String(accountId));
    if (!account) {
        console.error('Account not found for deletion:', accountId);
        return;
    }

    window.showModal({
        title: '删除账户',
        body: `<p>您确定要删除 "<strong>${escapeHtml(account.name)}</strong>" 账户吗？</p><p style="color: var(--text-muted); margin-top: 8px;">会话将被终止，此数据将被彻底删除。</p>`,
        confirmText: '删除',
        onConfirm: async () => {
            try {
                // Close webview first
                window.closeWebView(accountId);

                // Remove from backend
                await window.electronAPI.accounts.remove(accountId);

                // Update state
                accountsState.accounts = accountsState.accounts.filter(a => String(a.id) !== String(accountId));

                if (accountsState.activeAccountId === accountId) {
                    accountsState.activeAccountId = null;
                }

                renderAccounts();

                window.showToast('success', '已删除!', '账户已成功删除');
            } catch (error) {
                console.error('Erro ao remover conta:', error);
                window.showToast('error', '错误', '无法删除账户');
            }
        }
    });
}

function showAccountSettings(accountId) {
    const account = accountsState.accounts.find(a => String(a.id) === String(accountId));
    if (!account) {
        console.error('Account not found for settings:', accountId);
        return;
    }

    const translationChecked = account.translationEnabled !== false ? 'checked' : '';
    const currentAvatar = account.profileAvatar || '';
    const avatarPreview = currentAvatar
        ? `<img src="${currentAvatar}" alt="Avatar" style="width:60px;height:60px;border-radius:50%;object-fit:cover;border:2px solid var(--primary);">`
        : `<div style="width:60px;height:60px;border-radius:50%;background:var(--bg-glass);display:flex;align-items:center;justify-content:center;border:2px dashed var(--border-color);color:var(--text-muted);">📷</div>`;

    window.showModal({
        title: `设置 - ${account.profileName || account.name}`,
        body: `
            <div class="form-group">
                <label>个人头像</label>
                <div style="display:flex;align-items:center;gap:16px;margin-top:8px;">
                    <div id="settings-avatar-preview">${avatarPreview}</div>
                    <div>
                        <input type="file" id="settings-avatar-input" accept="image/*" style="display:none;">
                        <button type="button" class="btn btn-secondary" onclick="document.getElementById('settings-avatar-input').click()" style="padding:8px 16px;font-size:13px;">
                            📷 更换照片
                        </button>
                        ${currentAvatar ? '<button type="button" id="btn-remove-avatar" class="btn btn-secondary" style="padding:8px 16px;font-size:13px;margin-left:8px;">🗑️ 删除</button>' : ''}
                    </div>
                </div>
            </div>
            <div class="form-group" style="margin-top:20px;">
                <label for="account-name">账户名称</label>
                <input type="text" id="account-name" class="form-input" value="${escapeHtml(account.profileName || account.name)}">
            </div>
            <div class="form-group" style="margin-top: 16px;">
                <label class="toggle-label">
                    <input type="checkbox" id="account-translation" ${translationChecked}>
                    <span class="toggle-switch"></span>
                    自动翻译
                </label>
            </div>
            <div style="border-top:1px solid var(--border-color);margin:20px 0;padding-top:20px;">
                <h4 style="margin-bottom:12px;font-size:14px;color:var(--text-primary);">翻译气泡设置 (Configurações do Balão)</h4>
                
                <div class="form-group" style="margin-bottom:12px;">
                    <label style="font-size:12px;margin-bottom:4px;">背景颜色 (Cor de Fundo)</label>
                    <div style="display:flex;gap:10px;align-items:center;">
                        <input type="color" id="bubble-color" value="${account.visStyle?.bgColor || '#1e3a8a'}" style="width:40px;height:40px;padding:0;border:none;border-radius:4px;cursor:pointer;">
                        <span style="font-size:12px;color:var(--text-muted);">点击选择颜色</span>
                    </div>
                </div>

                <div class="form-group">
                    <label style="font-size:12px;margin-bottom:4px;">字体大小 (Tamanho da Fonte) px</label>
                    <input type="number" id="bubble-font-size" value="${account.visStyle?.fontSize || 14}" min="10" max="30" style="width:80px;padding:8px;background:var(--bg-card);border:1px solid var(--border-color);border-radius:4px;color:var(--text-primary);">
                </div>
            </div>
        `,
        confirmText: '保存',
        onConfirm: async () => {
            const name = document.getElementById('account-name').value.trim();
            const translationEnabled = document.getElementById('account-translation').checked;
            const bubbleColor = document.getElementById('bubble-color').value;
            const bubbleFontSize = parseInt(document.getElementById('bubble-font-size').value) || 14;

            const avatarPreviewEl = document.getElementById('settings-avatar-preview');
            const newAvatar = avatarPreviewEl.dataset.newAvatar || null;
            const removeAvatar = avatarPreviewEl.dataset.removeAvatar === 'true';

            try {
                const updates = {
                    name: name || account.name,
                    profileName: name || null,
                    translationEnabled,
                    visStyle: {
                        bgColor: bubbleColor,
                        fontSize: bubbleFontSize
                    }
                };

                if (newAvatar) {
                    updates.profileAvatar = newAvatar;
                } else if (removeAvatar) {
                    updates.profileAvatar = null;
                }

                const updated = await window.electronAPI.accounts.update(accountId, updates);

                // Update local state
                const index = accountsState.accounts.findIndex(a => String(a.id) === String(accountId));
                if (index !== -1 && updated) {
                    accountsState.accounts[index] = updated;
                    renderAccounts();
                }

                // Dispatch event for webview-manager
                window.dispatchEvent(new CustomEvent('accountUpdated', {
                    detail: { accountId, account: updated }
                }));

                window.showToast('success', '已保存!', '设置已更新');
            } catch (error) {
                window.showToast('error', '错误', '无法保存设置');
            }
        },
        onShow: () => {
            // Handle file selection
            const fileInput = document.getElementById('settings-avatar-input');
            const previewEl = document.getElementById('settings-avatar-preview');

            fileInput?.addEventListener('change', (e) => {
                const file = e.target.files[0];
                if (file) {
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        previewEl.innerHTML = `<img src="${e.target.result}" alt="Avatar" style="width:60px;height:60px;border-radius:50%;object-fit:cover;border:2px solid var(--primary);">`;
                        previewEl.dataset.newAvatar = e.target.result;
                        previewEl.dataset.removeAvatar = 'false';
                    };
                    reader.readAsDataURL(file);
                }
            });

            // Handle remove button
            const removeBtn = document.getElementById('btn-remove-avatar');
            removeBtn?.addEventListener('click', () => {
                previewEl.innerHTML = `<div style="width:60px;height:60px;border-radius:50%;background:var(--bg-glass);display:flex;align-items:center;justify-content:center;border:2px dashed var(--border-color);color:var(--text-muted);">📷</div>`;
                previewEl.dataset.removeAvatar = 'true';
                previewEl.dataset.newAvatar = '';
            });
        }
    });
}

// ==================== Utilities ====================
function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// ==================== Exports ====================
window.loadAccounts = loadAccounts;
window.getAccounts = () => accountsState.accounts;
window.getActiveAccountId = () => accountsState.activeAccountId;
window.openAccount = openAccount;
