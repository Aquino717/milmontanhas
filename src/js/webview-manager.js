/**
 * WebView Manager - Handles WebView creation and script injection
 * Each account gets its own isolated WebView with persistent session
 */

// ==================== State ====================
const webviewManager = {
    webviews: new Map(), // accountId -> webview element
    scripts: {
        whatsapp: null,
        telegram: null
    }
};

// User Agent do Chrome para compatibilidade
const CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// ==================== Initialization ====================
document.addEventListener('DOMContentLoaded', async () => {
    await loadInjectionScripts();
});

// ==================== Load Injection Scripts ====================
async function loadInjectionScripts() {
    try {
        webviewManager.scripts.whatsapp = await window.electronAPI.inject.getScript('whatsapp');
        webviewManager.scripts.telegram = await window.electronAPI.inject.getScript('telegram');
    } catch (error) {
        console.error('Erro ao carregar scripts de injeção:', error);
    }
}

// ==================== WebView Operations ====================
function openWebView(account) {
    const container = document.getElementById('webview-container');

    // Check if webview already exists
    if (webviewManager.webviews.has(account.id)) {
        // Just show it
        showWebView(account.id);
        return;
    }

    // Create new webview wrapper
    const wrapper = document.createElement('div');
    wrapper.className = 'webview-wrapper';
    wrapper.id = `webview-wrapper-${account.id}`;

    // Add Close Button (Persistent 'X')
    const closeBtn = document.createElement('button');
    closeBtn.className = 'webview-close-btn';
    closeBtn.innerHTML = `
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
        </svg>
    `;
    closeBtn.title = '最小化 (保持连接)';
    closeBtn.onclick = () => {
        closeWebView(account.id); // This will now hide instead of remove
    };
    wrapper.appendChild(closeBtn);

    // Create webview with isolated partition for session persistence
    const webview = document.createElement('webview');
    webview.id = `webview-${account.id}`;
    webview.partition = `persist:account-${account.id}`;
    webview.allowpopups = true;

    // Set Chrome User Agent for compatibility
    webview.useragent = CHROME_USER_AGENT;

    // Set preload to block notifications and configure webview
    webview.setAttribute('nodeintegration', 'false');
    webview.setAttribute('webpreferences', 'contextIsolation=no, javascript=yes');

    // Set URL based on platform
    if (account.platform === 'whatsapp') {
        webview.src = 'https://web.whatsapp.com';
    } else {
        webview.src = 'https://web.telegram.org/k/';
    }

    wrapper.appendChild(webview);
    container.appendChild(wrapper);

    // Store reference
    webviewManager.webviews.set(account.id, {
        wrapper,
        webview,
        account,
        injected: false
    });

    // Setup event listeners
    setupWebViewEvents(account.id);

    // Show this webview
    showWebView(account.id);
}

function showWebView(accountId) {
    // Hide all webviews
    document.querySelectorAll('.webview-wrapper').forEach(w => {
        w.classList.remove('active');
    });

    // Show selected
    const data = webviewManager.webviews.get(accountId);
    if (data) {
        data.wrapper.classList.add('active');
    }
}

function closeWebView(accountId) {
    const data = webviewManager.webviews.get(accountId);
    if (!data) return;

    // Just hide the wrapper, DO NOT remove it to keep session alive
    data.wrapper.classList.remove('active');

    // Also remove active class from container if no other webviews are active
    // But actually we usually switch back to accounts tab
    const container = document.getElementById('webview-container');
    container.classList.remove('active');

    // Reset active account in accountsState (needs to be done via window global or event)
    if (window.closeAccountTab) {
        // This function in accounts.js handles the state update
        // We override it to NOT call us back recursively if we are just hiding
    }

    // Dispatch event to let accounts.js know we closed/hidden
    window.dispatchEvent(new CustomEvent('webview-hidden', { detail: { accountId } }));
}

// ==================== WebView Events ====================
function setupWebViewEvents(accountId) {
    const data = webviewManager.webviews.get(accountId);
    if (!data) return;

    const { webview, account } = data;

    // When page loads
    webview.addEventListener('did-finish-load', () => {
        console.log(`[WEBVIEW] Page loaded for ${account.id}`);
        injectTranslationScript(accountId);
    });

    // Handle navigation
    webview.addEventListener('did-navigate', () => {
        console.log(`[WEBVIEW] Navigation for ${account.id}`);
        data.injected = false;
        injectTranslationScript(accountId);
    });

    webview.addEventListener('did-navigate-in-page', () => {
        // Re-inject on SPA navigation
        console.log(`[WEBVIEW] SPA navigation for ${account.id}`);
        setTimeout(() => injectTranslationScript(accountId), 1000);
    });

    // Handle console messages from webview
    webview.addEventListener('console-message', async (e) => {
        // Log all messages for debugging
        if (e.message.startsWith('[') || e.message.startsWith('__')) {
            console.log(`[WEBVIEW ${account.id}]`, e.message.substring(0, 100));
        }

        // Handle translation requests from WebView
        if (e.message.startsWith('__TRANSLATE_REQUEST__:')) {
            const requestData = JSON.parse(e.message.replace('__TRANSLATE_REQUEST__:', ''));
            await handleTranslateRequest(accountId, requestData);
        }
        // Handle profile data extraction
        else if (e.message.startsWith('__PROFILE_DATA__:')) {
            console.log(`[WEBVIEW] Profile data received for ${account.id}`);
            const profileData = JSON.parse(e.message.replace('__PROFILE_DATA__:', ''));
            await handleProfileData(accountId, profileData);
        }
        // Handle unread count updates
        else if (e.message.startsWith('__UNREAD_COUNT__:')) {
            const unreadData = JSON.parse(e.message.replace('__UNREAD_COUNT__:', ''));
            handleUnreadCount(accountId, unreadData.count);
        }
        // Handle new message notifications
        else if (e.message.startsWith('__NEW_MESSAGE__:')) {
            console.log('[NOTIFICATION] __NEW_MESSAGE__ received:', e.message);
            const msgData = JSON.parse(e.message.replace('__NEW_MESSAGE__:', ''));
            console.log('[NOTIFICATION] Parsed data:', msgData);
            handleNewMessage(accountId, msgData, account.platform);
        }
        // Handle regular translator messages
        else if (e.message.startsWith('[TRANSLATOR]') || e.message.startsWith('[PROFILE]')) {
            console.log(`[WEBVIEW ${account.id}]`, e.message);
        }
    });

    // Handle IPC from webview
    webview.addEventListener('ipc-message', (e) => {
        if (e.channel === 'translation-log') {
            const log = e.args[0];
            log.platform = account.platform;
            window.addLog(log);
        }
    });

    // Handle errors
    webview.addEventListener('did-fail-load', (e) => {
        if (e.errorCode !== -3) { // Ignore aborted loads
            console.error('WebView load failed:', e.errorDescription);
            window.showToast('error', 'Erro ao carregar', e.errorDescription);
        }
    });
}

// ==================== Handle Translation Requests ====================
async function handleTranslateRequest(accountId, requestData) {
    const data = webviewManager.webviews.get(accountId);
    if (!data) return;

    const { webview } = data;
    const settings = window.getSettings() || {};

    try {
        // Make translation request via Electron IPC
        const result = await window.electronAPI.translate({
            text: requestData.text,
            from: requestData.from,
            to: requestData.to,
            serverUrl: settings.serverUrl || 'http://localhost:3000',
            provider: settings.translationProvider || 'gemini'
        });

        // Send result back to WebView
        const responseScript = `
            window.__handleTranslationResponse__(${JSON.stringify({
            id: requestData.id,
            success: result.success,
            translated: result.translated,
            error: result.error
        })});
        `;

        await webview.executeJavaScript(responseScript);
    } catch (error) {
        console.error('Translation request failed:', error);

        const errorScript = `
            window.__handleTranslationResponse__(${JSON.stringify({
            id: requestData.id,
            success: false,
            error: error.message
        })});
        `;

        await webview.executeJavaScript(errorScript);
    }
}

// ==================== Handle Profile Data ====================
async function handleProfileData(accountId, profileData) {
    // log removed

    const data = webviewManager.webviews.get(accountId);
    if (!data) return;

    const { account } = data;

    // Check if we need to show manual entry modal
    if (profileData.needsManualEntry && !account.profileName) {
        // Show modal for manual entry
        showProfileEntryModal(accountId, profileData.phone);
    }

    // Update account with profile data
    const updates = {};

    // Only update phone if we have one
    if (profileData.phone) {
        updates.profilePhone = profileData.phone;
    }

    // Only update name if provided (from modal)
    if (profileData.name) {
        updates.profileName = profileData.name;
    }

    // Only update avatar if we have one
    if (profileData.avatar) {
        updates.profileAvatar = profileData.avatar;
    }

    updates.lastSeen = new Date().toISOString();
    updates.status = profileData.status || 'online';

    // Save to persistent storage
    if (updates.profilePhone || updates.profileAvatar || updates.profileName) {
        try {
            await window.electronAPI.accounts.update(accountId, updates);

            // Update local account reference
            Object.assign(account, updates);

            // Update UI (tab and account card)
            updateAccountUI(accountId, account);

            // log removed
        } catch (error) {
            console.error('Failed to update account:', error);
        }
    }
}

// ==================== Handle Unread Count ====================
function handleUnreadCount(accountId, count) {
    // Update the badge in the UI
    if (typeof window.updateUnreadCount === 'function') {
        window.updateUnreadCount(accountId, count);
    }
}

// ==================== Handle New Message Notifications ====================
// Native WhatsApp/Telegram notifications are used - no custom handling needed
function handleNewMessage(accountId, msgData, platform) {
    // Using native platform notifications - this function is kept for compatibility
    // but doesn't need to do anything since WhatsApp/Telegram handle their own notifications
    console.log('[NOTIFICATION] Native notification from', platform, '-', msgData.name);
}

// ==================== Beautiful In-App Notifications ====================
function showInAppNotification({ platform, platformIcon, accountName, contactName, preview, accountId }) {
    // Create notification container if doesn't exist
    let container = document.getElementById('notification-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'notification-container';
        container.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            z-index: 100000;
            display: flex;
            flex-direction: column-reverse;
            gap: 10px;
            max-height: 80vh;
            overflow: hidden;
            pointer-events: none;
        `;
        document.body.appendChild(container);
    }

    // Create notification element
    const notification = document.createElement('div');
    notification.className = `in-app-notification ${platform}`;
    notification.style.cssText = `
        background: ${platform === 'whatsapp' ? 'linear-gradient(135deg, #1a3a2a 0%, #0d1f15 100%)' : 'linear-gradient(135deg, #1a2a3a 0%, #0d151f 100%)'};
        border: 1px solid ${platform === 'whatsapp' ? '#25d366' : '#0088cc'};
        border-radius: 16px;
        padding: 16px;
        min-width: 320px;
        max-width: 400px;
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 0 20px ${platform === 'whatsapp' ? 'rgba(37, 211, 102, 0.2)' : 'rgba(0, 136, 204, 0.2)'};
        pointer-events: auto;
        cursor: pointer;
        transform: translateX(120%);
        opacity: 0;
        transition: all 0.4s cubic-bezier(0.68, -0.55, 0.265, 1.55);
        backdrop-filter: blur(10px);
    `;

    notification.innerHTML = `
        <div style="display: flex; align-items: flex-start; gap: 12px;">
            <div style="
                width: 48px;
                height: 48px;
                border-radius: 50%;
                background: ${platform === 'whatsapp' ? 'linear-gradient(135deg, #25d366, #128c7e)' : 'linear-gradient(135deg, #0088cc, #0066aa)'};
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 24px;
                flex-shrink: 0;
                box-shadow: 0 4px 12px ${platform === 'whatsapp' ? 'rgba(37, 211, 102, 0.4)' : 'rgba(0, 136, 204, 0.4)'};
            ">${platformIcon}</div>
            <div style="flex: 1; min-width: 0;">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                    <span style="
                        font-weight: 600;
                        color: #fff;
                        font-size: 14px;
                        white-space: nowrap;
                        overflow: hidden;
                        text-overflow: ellipsis;
                    ">${contactName}</span>
                    <span style="
                        font-size: 11px;
                        color: ${platform === 'whatsapp' ? '#25d366' : '#0088cc'};
                        background: ${platform === 'whatsapp' ? 'rgba(37, 211, 102, 0.15)' : 'rgba(0, 136, 204, 0.15)'};
                        padding: 2px 8px;
                        border-radius: 10px;
                        font-weight: 500;
                    ">${accountName}</span>
                </div>
                <p style="
                    margin: 0;
                    color: rgba(255, 255, 255, 0.7);
                    font-size: 13px;
                    line-height: 1.4;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    white-space: nowrap;
                ">${preview}</p>
            </div>
            <button onclick="this.parentElement.parentElement.remove()" style="
                background: none;
                border: none;
                color: rgba(255, 255, 255, 0.5);
                cursor: pointer;
                font-size: 18px;
                padding: 0;
                margin: -4px -4px 0 0;
                line-height: 1;
                transition: color 0.2s;
            " onmouseover="this.style.color='#fff'" onmouseout="this.style.color='rgba(255, 255, 255, 0.5)'">×</button>
        </div>
        <div style="
            margin-top: 10px;
            height: 3px;
            background: rgba(255, 255, 255, 0.1);
            border-radius: 2px;
            overflow: hidden;
        ">
            <div class="progress-bar" style="
                height: 100%;
                background: ${platform === 'whatsapp' ? 'linear-gradient(90deg, #25d366, #128c7e)' : 'linear-gradient(90deg, #0088cc, #0066aa)'};
                width: 100%;
                animation: shrink 5s linear forwards;
            "></div>
        </div>
    `;

    // Add click handler to open account
    notification.addEventListener('click', (e) => {
        if (e.target.tagName !== 'BUTTON') {
            if (typeof window.openAccount === 'function') {
                window.openAccount(accountId);
            }
            notification.remove();
        }
    });

    container.appendChild(notification);

    // Trigger animation
    requestAnimationFrame(() => {
        notification.style.transform = 'translateX(0)';
        notification.style.opacity = '1';
    });

    // Auto remove after 5 seconds
    setTimeout(() => {
        notification.style.transform = 'translateX(120%)';
        notification.style.opacity = '0';
        setTimeout(() => notification.remove(), 400);
    }, 5000);
}

// Add CSS animation for progress bar
if (!document.getElementById('notification-styles')) {
    const style = document.createElement('style');
    style.id = 'notification-styles';
    style.textContent = `
        @keyframes shrink {
            from { width: 100%; }
            to { width: 0%; }
        }
        
        .in-app-notification:hover .progress-bar {
            animation-play-state: paused;
        }
        
        .in-app-notification:hover {
            transform: translateX(0) scale(1.02) !important;
            box-shadow: 0 12px 40px rgba(0, 0, 0, 0.5), 0 0 30px var(--notification-glow, rgba(37, 211, 102, 0.3));
        }
        
        .in-app-notification.whatsapp {
            --notification-glow: rgba(37, 211, 102, 0.3);
        }
        
        .in-app-notification.telegram {
            --notification-glow: rgba(0, 136, 204, 0.3);
        }
    `;
    document.head.appendChild(style);
}

// ==================== Profile Entry Modal ====================
function showProfileEntryModal(accountId, phone) {
    // Check if modal already exists
    if (document.getElementById('profile-entry-modal')) return;

    const modal = document.createElement('div');
    modal.id = 'profile-entry-modal';
    modal.innerHTML = `
        <div class="profile-modal-backdrop"></div>
        <div class="profile-modal-content">
            <div class="profile-modal-header">
                <span class="profile-modal-icon">📱</span>
                <h2>Conta conectada com sucesso!</h2>
            </div>
            <p class="profile-modal-phone">${phone || 'Número não detectado'}</p>
            <div class="profile-modal-form">
                <label for="profile-name-input">Nome da conta (opcional):</label>
                <input type="text" id="profile-name-input" placeholder="Ex: Meu WhatsApp Pessoal">
                
                <label for="profile-avatar-input">Foto de perfil (opcional):</label>
                <div class="profile-avatar-upload">
                    <input type="file" id="profile-avatar-input" accept="image/*" style="display:none;">
                    <button type="button" class="btn-upload" onclick="document.getElementById('profile-avatar-input').click()">
                        📷 Escolher imagem
                    </button>
                    <span id="avatar-filename">Nenhum arquivo selecionado</span>
                </div>
                <div id="avatar-preview" class="avatar-preview" style="display:none;"></div>
            </div>
            <div class="profile-modal-actions">
                <button type="button" class="btn-save" id="btn-save-profile">✓ Salvar</button>
                <button type="button" class="btn-skip" id="btn-skip-profile">Pular</button>
            </div>
        </div>
    `;

    document.body.appendChild(modal);

    // Handle file selection
    const fileInput = document.getElementById('profile-avatar-input');
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (file) {
            document.getElementById('avatar-filename').textContent = file.name;
            const reader = new FileReader();
            reader.onload = (e) => {
                const previewEl = document.getElementById('avatar-preview');
                previewEl.innerHTML = `<img src="${e.target.result}" alt="Preview">`;
                previewEl.style.display = 'block';
                previewEl.dataset.imageData = e.target.result;
            };
            reader.readAsDataURL(file);
        }
    });

    // Handle save
    document.getElementById('btn-save-profile').addEventListener('click', async () => {
        const name = document.getElementById('profile-name-input').value.trim();
        const previewEl = document.getElementById('avatar-preview');
        const avatar = previewEl.dataset.imageData || null;

        await saveProfileData(accountId, { name, avatar, phone });
        closeProfileModal();
    });

    // Handle skip
    document.getElementById('btn-skip-profile').addEventListener('click', async () => {
        await saveProfileData(accountId, { name: null, avatar: null, phone });
        closeProfileModal();
    });
}

async function saveProfileData(accountId, data) {
    const updates = { lastSeen: new Date().toISOString(), status: 'online' };

    if (data.phone) updates.profilePhone = data.phone;
    if (data.name) updates.profileName = data.name;
    if (data.avatar) updates.profileAvatar = data.avatar;

    try {
        await window.electronAPI.accounts.update(accountId, updates);

        const webviewData = webviewManager.webviews.get(accountId);
        if (webviewData) {
            Object.assign(webviewData.account, updates);
            updateAccountUI(accountId, webviewData.account);
        }

        // log removed
    } catch (error) {
        console.error('Failed to save profile:', error);
    }
}

function closeProfileModal() {
    const modal = document.getElementById('profile-entry-modal');
    if (modal) {
        modal.remove();
    }
}

// ==================== Update Account UI ====================
function updateAccountUI(accountId, account) {
    // Update tab
    const tab = document.querySelector(`[data-account-id="${accountId}"]`);
    if (tab) {
        const tabContent = tab.querySelector('.tab-content');
        if (tabContent) {
            // Update avatar if available
            const avatarEl = tabContent.querySelector('.tab-avatar');
            if (avatarEl && account.profileAvatar) {
                avatarEl.innerHTML = `<img src="${account.profileAvatar}" alt="avatar" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
            }

            // Update name
            const nameEl = tabContent.querySelector('.tab-name');
            if (nameEl) {
                nameEl.textContent = account.profileName || account.name || 'WhatsApp';
            }

            // Update phone (add if not exists)
            let phoneEl = tabContent.querySelector('.tab-phone');
            if (account.profilePhone) {
                if (!phoneEl) {
                    phoneEl = document.createElement('span');
                    phoneEl.className = 'tab-phone';
                    phoneEl.style.cssText = 'font-size:10px;color:#888;display:block;';
                    tabContent.appendChild(phoneEl);
                }
                phoneEl.textContent = account.profilePhone;
            }
        }
    }

    // Update account card if visible (use data-id attribute)
    const card = document.querySelector(`.account-card[data-id="${accountId}"]`);
    if (card) {
        // Update avatar
        const avatarEl = card.querySelector('.account-card-icon');
        if (avatarEl && account.profileAvatar) {
            avatarEl.style.backgroundImage = `url(${account.profileAvatar})`;
            avatarEl.style.backgroundSize = 'cover';
            avatarEl.style.backgroundPosition = 'center';
            // Clear any SVG inside
            avatarEl.innerHTML = '';
        }

        // Update name
        const nameEl = card.querySelector('.account-name');
        if (nameEl) {
            nameEl.textContent = account.profileName || account.name || 'WhatsApp';
        }

        // Update phone
        const phoneEl = card.querySelector('.account-phone');
        if (phoneEl && account.profilePhone) {
            phoneEl.textContent = account.profilePhone;
        }

        // log removed
    }

    // Dispatch custom event for other components
    window.dispatchEvent(new CustomEvent('accountUpdated', {
        detail: { accountId, account }
    }));
}

// ==================== Script Injection ====================
async function injectTranslationScript(accountId) {
    const data = webviewManager.webviews.get(accountId);
    if (!data || data.injected) return;

    const { webview, account } = data;

    // Check if translation is enabled for this account
    if (account.translationEnabled === false) {
        return;
    }

    // Get the appropriate script
    const script = webviewManager.scripts[account.platform];
    if (!script) {
        console.error(`Script não encontrado para ${account.platform}`);
        return;
    }

    // Get settings
    const settings = window.getSettings() || {};

    // Prepare config script
    const configScript = `
        window.__TRANSLATOR_CONFIG__ = {
            serverUrl: '${settings.serverUrl || 'http://localhost:3000'}',
            apiKey: '${settings.apiKey || ''}',
            provider: '${settings.translationProvider || 'gemini'}',
            autoTranslate: ${settings.autoTranslate !== false},
            showPreview: ${settings.showPreview !== false},
            platform: '${account.platform}',
            accountId: '${account.id}',
            useIPC: true,
            styles: ${JSON.stringify(account.visStyle || { bgColor: '#1e3a8a', fontSize: 14 })}
        };
    `;

    try {
        // Inject config first
        await webview.executeJavaScript(configScript);

        // Then inject the translation script
        await webview.executeJavaScript(script);

        data.injected = true;
        console.log(`Script injetado para ${account.platform} (${account.id})`);
    } catch (error) {
        console.error('Erro ao injetar script:', error);
        // Retry after a delay
        setTimeout(() => {
            data.injected = false;
            injectTranslationScript(accountId);
        }, 2000);
    }
}

// ==================== Handle Messages ====================
function handleTranslatorMessage(accountId, message) {
    // Parse translator messages
    const match = message.match(/\[TRANSLATOR\] (\w+): (.+)/);
    if (!match) return;

    const [, type, content] = match;
    const data = webviewManager.webviews.get(accountId);

    switch (type) {
        case 'LOG':
            try {
                const log = JSON.parse(content);
                log.platform = data?.account?.platform || 'unknown';
                window.addLog(log);
            } catch (e) {
                // Ignore parse errors
            }
            break;

        case 'ERROR':
            console.error(`[${data?.account?.platform}] Error:`, content);
            break;

        case 'INFO':
            console.log(`[${data?.account?.platform}] Info:`, content);
            break;
    }
}

// ==================== Settings Update ====================
window.addEventListener('settings-updated', async (e) => {
    const settings = e.detail;

    // Re-inject scripts with new settings
    for (const [accountId, data] of webviewManager.webviews) {
        data.injected = false;
        await injectTranslationScript(accountId);
    }
});

// ==================== Account Updates Listener ====================
window.addEventListener('accountUpdated', async (e) => {
    const { accountId, account } = e.detail;
    const data = webviewManager.webviews.get(accountId);

    if (data) {
        // Update local reference
        Object.assign(data.account, account);

        // If translation setting changed, update config
        // Re-inject config to update state
        const settings = window.getSettings() || {};
        const configScript = `
            if (window.__TRANSLATOR_CONFIG__) {
                window.__TRANSLATOR_CONFIG__.autoTranslate = ${account.translationEnabled !== false};
                window.__TRANSLATOR_CONFIG__.styles = ${JSON.stringify(account.visStyle || { bgColor: '#1e3a8a', fontSize: 14 })};
                
                // Trigger style update if function exists
                if (window.updateTranslatorStyles) {
                    window.updateTranslatorStyles();
                }

                console.log('Translator config updated:', window.__TRANSLATOR_CONFIG__);
            }
        `;
        try {
            await data.webview.executeJavaScript(configScript);
        } catch (err) { console.error('Failed to update webview config', err); }

        // If enabled and not injected, inject now
        if (account.translationEnabled !== false && !data.injected) {
            await injectTranslationScript(accountId);
        }
    }
});

// ==================== Exports ====================
window.openWebView = openWebView;
window.closeWebView = closeWebView;
window.getWebViews = () => webviewManager.webviews;

// ==================== Global Actions ====================
window.minimizeAllWebViews = function() {
    console.log('[WebView] Minimizing all webviews');
    webviewManager.webviews.forEach((data, accountId) => {
        closeWebView(accountId);
    });
};

window.emergencyDisconnectAll = function() {
    console.warn('[WebView] EMERGENCY DISCONNECT - Destroying all webviews');
    webviewManager.webviews.forEach((data, accountId) => {
        try {
            // Remove from DOM
            if (data.wrapper) {
                // Remove the wrapper physically from DOM
                data.wrapper.remove();
            }
        } catch (e) {
            console.error('Error destroying webview:', e);
        }
    });
    // Clear the internal map tracking active sessions
    webviewManager.webviews.clear();
    
    // Update container visibility
    const container = document.getElementById('webview-container');
    if (container) {
        container.classList.remove('active');
    }

    // Reset any active tab styling
    document.querySelectorAll('.account-tab.active').forEach(tab => tab.classList.remove('active'));
    
    // Notify user
    if (window.showToast) {
        window.showToast('error', '紧急停止 (Emergency Stop)', '所有连接已断开以保护IP (All connections terminated locally)');
    }
};

