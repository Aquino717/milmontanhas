/**
 * Telegram Web Translation v2 - Enhanced Edition
 * ✨ Loading animation + fade-in bubbles
 * 🔄 Auto retry (3 attempts)
 * 🔗 Same architecture as WhatsApp translator
 */

(function () {
    'use strict';

    if (window.__TELEGRAM_TRANSLATOR_INJECTED__) return;
    window.__TELEGRAM_TRANSLATOR_INJECTED__ = true;

    const BUBBLE_CLASS = 'translator-bubble';
    const LOADING_CLASS = 'translator-loading';
    const PREVIEW_CLASS = 'translator-preview';
    const TRANSLATED_ATTR = 'data-translated';

    const state = {
        currentPreview: null,
        cache: new Map(),
        pending: new Map(),
        reqId: 0,
        sending: false,
        readyToSend: false
    };

    // Load cache
    try {
        const cached = localStorage.getItem('tg_translator_cache');
        if (cached) JSON.parse(cached).forEach(([k, v]) => state.cache.set(k, v));
    } catch (e) { }

    function saveCache() {
        try {
            localStorage.setItem('tg_translator_cache', JSON.stringify(Array.from(state.cache.entries()).slice(-500)));
        } catch (e) { }
    }

    window.__handleTranslationResponse__ = function (r) {
        const p = state.pending.get(r.id);
        if (p) {
            p[r.success ? 'resolve' : 'reject'](r.success ? r.translated : new Error(r.error));
            state.pending.delete(r.id);
        }
    };

    // === TRANSLATE WITH RETRY ===
    async function translateWithRetry(text, from, to, maxRetries = 3) {
        const key = `${from}:${to}:${text}`;
        if (state.cache.has(key)) return state.cache.get(key);

        let lastError;
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                const result = await new Promise((res, rej) => {
                    const id = ++state.reqId;
                    state.pending.set(id, { resolve: res, reject: rej });
                    console.log('__TRANSLATE_REQUEST__:' + JSON.stringify({ id, text, from, to }));
                    setTimeout(() => {
                        if (state.pending.has(id)) {
                            state.pending.delete(id);
                            rej(new Error('Timeout'));
                        }
                    }, 30000);
                });

                state.cache.set(key, result);
                saveCache();
                return result;
            } catch (e) {
                lastError = e;
                if (attempt < maxRetries) {
                    await new Promise(r => setTimeout(r, 1000 * attempt));
                }
            }
        }
        throw lastError;
    }

    function injectStyles() {
        const config = (window.__TRANSLATOR_CONFIG__ && window.__TRANSLATOR_CONFIG__.styles) || {};
        const bgColor = config.bgColor || '#1e3a8a';
        const fontSize = config.fontSize || 14;

        const existing = document.getElementById('tg-ts');
        if (existing) existing.remove();

        const s = document.createElement('style');
        s.id = 'tg-ts';
        s.textContent = `
            /* Loading animation */
            @keyframes pulse {
                0%, 100% { opacity: 0.4; }
                50% { opacity: 1; }
            }
            @keyframes fadeIn {
                from { opacity: 0; transform: translateY(-5px); }
                to { opacity: 1; transform: translateY(0); }
            }
            @keyframes dots {
                0%, 20% { content: '.'; }
                40% { content: '..'; }
                60%, 100% { content: '...'; }
            }
            
            /* Loading placeholder */
            .${LOADING_CLASS} {
                background: rgba(168,85,247,0.1) !important;
                border-left: 3px solid #a855f7 !important;
                border-radius: 4px !important;
                padding: 4px 8px !important;
                margin-top: 4px !important;
                font-size: 12px !important;
                color: #a78bfa !important;
                display: inline-block !important;
                animation: pulse 1.5s ease-in-out infinite !important;
            }
            .${LOADING_CLASS}::before { content: '🌐 ' !important; font-size: 10px !important; }
            .${LOADING_CLASS}::after { 
                content: '...'; 
                animation: dots 1.5s steps(1) infinite !important; 
            }
            
            /* Translation bubble with fade-in */
            .${BUBBLE_CLASS} {
                background: ${bgColor} !important;
                border: 1px solid rgba(255,255,255,0.2) !important;
                border-radius: 6px !important;
                padding: 6px 10px !important;
                margin-top: 6px !important;
                font-size: ${fontSize}px !important;
                color: #ffffff !important;
                display: inline-block !important;
                animation: fadeIn 0.3s ease-out !important;
                cursor: pointer !important;
                transition: transform 0.2s, box-shadow 0.2s !important;
                box-shadow: 0 2px 4px rgba(0,0,0,0.2) !important;
                line-height: 1.4 !important;
                font-weight: 500 !important;
            }
            .${BUBBLE_CLASS}:hover {
                transform: translateY(-1px) !important;
                box-shadow: 0 4px 8px rgba(0,0,0,0.3) !important;
                filter: brightness(1.2) !important;
            }
            .${BUBBLE_CLASS}::before { content: ' ' !important; font-size: 10px !important; }
            
            /* Override specialized classes if they exist */
            .${BUBBLE_CLASS}.chinese {
                background: ${bgColor} !important;
                color: #ffffff !important;
                border-color: rgba(255,255,255,0.2) !important;
            }
            
            /* Preview - Positioned inside chat container above input */
            .${PREVIEW_CLASS} {
                position: absolute !important;
                bottom: 60px !important;
                left: 30% !important;
                transform: translateX(-50%) !important;
                background: linear-gradient(135deg, #1a1a2e 0%, #16162a 100%) !important;
                border: 1px solid rgba(168, 85, 247, 0.4) !important;
                border-radius: 12px !important;
                padding: 8px 16px !important;
                color: #e9d5ff !important;
                z-index: 999 !important;
                box-shadow: 0 4px 20px rgba(0,0,0,0.3), 0 0 0 1px rgba(168,85,247,0.1) !important;
                font-size: 13px !important;
                line-height: 1.4 !important;
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
                backdrop-filter: blur(8px) !important;
                transition: all 0.2s ease !important;
                pointer-events: auto !important;
            }
            .${PREVIEW_CLASS}:hover {
                border-color: rgba(168, 85, 247, 0.6) !important;
                box-shadow: 0 6px 24px rgba(0,0,0,0.4), 0 0 0 1px rgba(168,85,247,0.2) !important;
            }
            .${PREVIEW_CLASS} .icon {
                font-size: 14px !important;
                opacity: 0.9 !important;
            }
            .${PREVIEW_CLASS} .label {
                color: #a78bfa !important;
                font-size: 10px !important;
                text-transform: uppercase !important;
                letter-spacing: 0.5px !important;
                font-weight: 600 !important;
            }
            .${PREVIEW_CLASS} .text {
                color: #e9d5ff !important;
                max-width: 400px !important;
                overflow: hidden !important;
                text-overflow: ellipsis !important;
                white-space: nowrap !important;
            }
            .${PREVIEW_CLASS}.empty .text {
                color: #6b7280 !important;
                font-style: italic !important;
            }
            .${PREVIEW_CLASS}.loading .text {
                color: #a78bfa !important;
            }
            .${PREVIEW_CLASS}.loading .text::after {
                content: '...';
                animation: dots 1s steps(3) infinite !important;
            }
            
            /* Add padding to bubbles container to prevent overlap */
            .bubbles {
                padding-bottom: 50px !important;
            }
            .bubbles-inner {
                padding-bottom: 50px !important;
            }
        `;
        document.head.appendChild(s);
    }

    // Exposed for dynamic updates
    window.updateTranslatorStyles = injectStyles;

    const isCN = t => /[\u4e00-\u9fff]/.test(t);

    // Strip emojis for better text detection
    const stripEmojis = t => t.replace(/[\u{1F300}-\u{1F9FF}]|[\u{2600}-\u{26FF}]|[\u{2700}-\u{27BF}]|[\u{1F600}-\u{1F64F}]|[\u{1F680}-\u{1F6FF}]|[\u{1F1E0}-\u{1F1FF}]|[\u{2300}-\u{23FF}]|[\u{2B50}]|[\u{200D}]|[\u{FE0F}]|❤️|💕|😊|🙂|👍|🔥|✨|💖|💗|💙|💚|💛|🧡|💜|🖤|🤍|💯|🎉|🎊/gu, '').trim();

    const isPT = t => {
        const clean = stripEmojis(t);
        if (!clean || clean.length < 2) return false;
        // Detect any Latin alphabet text (not Chinese)
        return /[a-zA-ZàáâãéêíóôõúçÀÁÂÃÉÊÍÓÔÕÚÇ]/.test(clean) && !isCN(clean);
    };

    // === TELEGRAM SELECTORS ===
    function getInput() {
        return document.querySelector('.input-message-input') ||
            document.querySelector('[contenteditable="true"].input-field-input');
    }

    async function replaceText(input, newText) {
        input.focus();

        // Clear current content
        input.innerHTML = '';

        // Insert new text
        const textNode = document.createTextNode(newText);
        input.appendChild(textNode);

        // Dispatch events
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    async function sendTranslated() {
        if (state.sending) return;

        const input = getInput();
        if (!input) {
            console.log('[TG] Input not found');
            return;
        }

        const text = input.innerText?.trim();
        if (!text || !isCN(text)) {
            console.log('[TG] No Chinese text to translate');
            return;
        }

        // Check if translation is enabled via config
        if (window.__TRANSLATOR_CONFIG__ && window.__TRANSLATOR_CONFIG__.autoTranslate === false) return;

        state.sending = true;
        console.log('[TG] Translating:', text);

        let translated;
        try {
            translated = await translateWithRetry(text, 'zh', 'pt');
            console.log('[TG] Translated to:', translated);
        } catch (e) {
            console.error('[TG] Translation error:', e);
            state.sending = false;
            return;
        }

        if (!translated) {
            console.log('[TG] No translation result');
            state.sending = false;
            return;
        }

        // Replace text in input
        input.focus();
        input.innerHTML = '';
        input.textContent = translated;
        input.dispatchEvent(new Event('input', { bubbles: true }));

        await new Promise(r => setTimeout(r, 200));

        // Find and click send button
        const sendBtn = document.querySelector('.btn-send') ||
            document.querySelector('.send-button') ||
            document.querySelector('button[class*="send"]') ||
            document.querySelector('.btn-icon.send');

        console.log('[TG] Send button:', sendBtn);

        if (sendBtn) {
            sendBtn.click();
        } else {
            // Try to simulate Enter on the input
            const enterEvent = new KeyboardEvent('keydown', {
                key: 'Enter',
                code: 'Enter',
                keyCode: 13,
                which: 13,
                bubbles: true,
                cancelable: false
            });
            input.dispatchEvent(enterEvent);
        }

        state.sending = false;
        state.readyToSend = false;
    }

    function setupEvents() {
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;

            // Skip if we just sent a message
            if (state.readyToSend) {
                state.readyToSend = false;
                return;
            }

            // Skip if already sending
            if (state.sending) {
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }

            const input = getInput();
            if (!input) return;

            // Check if we're focused on the input
            const activeEl = document.activeElement;
            const isInputFocused = activeEl === input ||
                input.contains(activeEl) ||
                activeEl?.closest?.('.input-message-input');

            if (!isInputFocused) return;

            const text = input.innerText?.trim();
            if (!text || !isCN(text)) return;

            console.log('[TG] Enter pressed with Chinese text');
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            sendTranslated();
        }, true);

        document.addEventListener('click', (e) => {
            // Copy bubble text on click
            if (e.target.classList?.contains(BUBBLE_CLASS)) {
                navigator.clipboard.writeText(e.target.textContent);
                const original = e.target.textContent;
                e.target.textContent = '✓ Copiado!';
                setTimeout(() => { e.target.textContent = original; }, 1500);
                return;
            }

            const sendBtn = e.target.closest('.btn-send') || e.target.closest('[class*="send"]');
            if (!sendBtn) return;

            const input = getInput();
            if (!input) return;

            const text = input.innerText?.trim();
            if (!text || !isCN(text)) return;

            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();

            sendTranslated();
        }, true);
    }

    // === PERSISTENT PREVIEW ===
    function createPersistentPreview() {
        if (state.currentPreview && document.body.contains(state.currentPreview)) return;

        // Find the chat input container to insert preview relative to it
        const chatContainer = document.querySelector('.chat-input') ||
            document.querySelector('.composer') ||
            document.querySelector('.rows-wrapper') ||
            document.querySelector('#column-center .bubbles-group');

        const insertTarget = chatContainer || document.body;

        // Make sure parent has relative positioning
        if (insertTarget !== document.body && getComputedStyle(insertTarget).position === 'static') {
            insertTarget.style.position = 'relative';
        }

        const p = document.createElement('div');
        p.className = `${PREVIEW_CLASS} empty`;
        p.innerHTML = `
            <span class="icon">🌐</span>
            <span class="label">翻译者</span>
            <span class="text">输入中文进行翻译</span>
        `;

        insertTarget.appendChild(p);
        state.currentPreview = p;
    }

    async function updatePreview() {
        const input = getInput();
        if (!input) return;

        createPersistentPreview();
        const p = state.currentPreview;
        if (!p) return;

        const text = input.innerText?.trim();
        const textEl = p.querySelector('.text');

        if (text && isCN(text)) {
            p.classList.remove('empty');
            p.classList.add('loading');
            textEl.textContent = 'Traduzindo';

            try {
                const t = await translateWithRetry(text, 'zh', 'pt');
                p.classList.remove('loading');
                textEl.textContent = t || 'Erro na tradução';
            } catch (e) {
                p.classList.remove('loading');
                textEl.textContent = 'Erro na tradução';
            }
        } else {
            p.classList.remove('loading');
            p.classList.add('empty');
            textEl.textContent = text ? 'Digite em chinês para traduzir' : 'Digite em chinês para traduzir';
        }
    }

    function setupInput() {
        const input = getInput();
        if (!input || input.hasAttribute('data-t')) return;
        input.setAttribute('data-t', '1');

        // Create persistent preview
        createPersistentPreview();

        let d = null;
        input.addEventListener('input', () => { clearTimeout(d); d = setTimeout(updatePreview, 300); });
        input.addEventListener('paste', () => setTimeout(updatePreview, 100));
        input.addEventListener('focus', () => createPersistentPreview());
    }

    // === MESSAGE BUBBLE PROCESSING ===
    function addLoadingBubble(el) {
        if (el.querySelector(`.${LOADING_CLASS}`) || el.querySelector(`.${BUBBLE_CLASS}`)) return null;
        const b = document.createElement('div');
        b.className = LOADING_CLASS;
        b.textContent = 'Traduzindo';

        // Find message content container in Telegram
        const container = el.querySelector('.message') ||
            el.querySelector('.text-content') ||
            el.querySelector('.bubble-content') ||
            el;
        container.appendChild(b);
        return b;
    }

    // Process incoming messages (PT -> ZH)
    async function processIncomingMsg(el) {
        if (el.hasAttribute(TRANSLATED_ATTR)) return;
        if (el.querySelector(`.${BUBBLE_CLASS}`)) return;

        const s = el.querySelector('.message') ||
            el.querySelector('.text-content') ||
            el.querySelector('.text');
        const text = s?.innerText?.trim();
        if (!text || text.length < 2) return;

        el.setAttribute(TRANSLATED_ATTR, '1');

        if (isPT(text) && !isCN(text)) {
            const loadingBubble = addLoadingBubble(el);

            try {
                const t = await translateWithRetry(text, 'pt', 'zh');
                if (loadingBubble) loadingBubble.remove();
                if (t && t !== text) addBubble(el, t, 'chinese');
            } catch (e) {
                if (loadingBubble) {
                    loadingBubble.textContent = '⚠️ 翻译错误 (Tente novamente)';
                    loadingBubble.style.animation = 'none';
                    loadingBubble.style.color = '#fca5a5';
                    loadingBubble.title = 'Clique para tentar novamente';
                    loadingBubble.style.cursor = 'pointer';
                    loadingBubble.onclick = (e) => {
                        e.stopPropagation();
                        loadingBubble.remove();
                        el.removeAttribute(TRANSLATED_ATTR);
                        processIncomingMsg(el);
                    };
                }
            }
        }
    }

    // Process outgoing messages (show original ZH for PT sent)
    async function processOutgoingMsg(el) {
        if (el.hasAttribute(TRANSLATED_ATTR)) return;
        if (el.querySelector(`.${BUBBLE_CLASS}`)) return;

        const s = el.querySelector('.message') ||
            el.querySelector('.text-content') ||
            el.querySelector('.text');
        const text = s?.innerText?.trim();
        if (!text || text.length < 2) return;

        el.setAttribute(TRANSLATED_ATTR, '1');

        // For outgoing PT messages, show the ZH translation
        if (isPT(text) && !isCN(text)) {
            const loadingBubble = addLoadingBubble(el);

            try {
                const t = await translateWithRetry(text, 'pt', 'zh');
                if (loadingBubble) loadingBubble.remove();
                if (t && t !== text) addBubble(el, t, 'chinese');
            } catch (e) {
                if (loadingBubble) loadingBubble.remove();
            }
        }
    }

    function addBubble(el, t, extraClass = '') {
        if (el.querySelector(`.${BUBBLE_CLASS}`)) return;
        const b = document.createElement('div');
        b.className = `${BUBBLE_CLASS} ${extraClass}`;
        b.textContent = t;
        b.title = 'Clique para copiar';

        const container = el.querySelector('.message') ||
            el.querySelector('.text-content') ||
            el.querySelector('.bubble-content') ||
            el;
        container.appendChild(b);
    }

    // === QUEUE PROCESSING ===
    const processedIds = new Set();
    let queue = [], processing = false;

    async function processQueue() {
        if (processing || queue.length === 0) return;
        processing = true;

        while (queue.length > 0) {
            const batch = queue.splice(0, 3);
            await Promise.all(batch.map(item => {
                if (item.type === 'outgoing') {
                    return processOutgoingMsg(item.el);
                } else {
                    return processIncomingMsg(item.el);
                }
            }));
            if (queue.length > 0) await new Promise(r => setTimeout(r, 100));
        }

        processing = false;
    }

    // === GROUP DETECTION (REMOVED - USER REQUIRED TRANSLATION) ===

    function addToQueue(el, type = 'incoming') {
        const id = el.getAttribute('data-mid') || el.getAttribute('data-message-id') ||
            el.querySelector('[data-mid]')?.getAttribute('data-mid');
        const queueId = `${type}-${id || Math.random()}`;
        if (id && processedIds.has(queueId)) return;
        if (id) processedIds.add(queueId);

        if (!el.hasAttribute(TRANSLATED_ATTR) && !el.querySelector(`.${BUBBLE_CLASS}`)) {
            queue.push({ el, type });
        }
    }

    // Auto-clean queue occasionally to prevent memory leaks
    setInterval(() => {
        if (queue.length > 500) {
            queue = queue.slice(-200); // Keep only recent 200
        }
    }, 30000);

    function scanAllMessages() {
        // Process incoming messages (PT -> ZH)
        const incomingSelectors = '.bubble.is-in, .message.is-incoming';
        document.querySelectorAll(incomingSelectors).forEach(m => addToQueue(m, 'incoming'));

        // Process outgoing messages too (show ZH translation for what was sent in PT)
        const outgoingSelectors = '.bubble:not(.is-in):not(.is-date), .message:not(.is-incoming):not(.is-date)';
        document.querySelectorAll(outgoingSelectors).forEach(m => addToQueue(m, 'outgoing'));

        processQueue();
    }

    function startObserver() {
        const waitForChat = () => {
            const c = document.querySelector('.bubbles') ||
                document.querySelector('.messages-container') ||
                document.querySelector('#column-center');
            if (!c) { setTimeout(waitForChat, 500); return; }

            setTimeout(scanAllMessages, 500);

            new MutationObserver((mutations) => {
                let hasNewMessages = false;

                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== 1) continue;

                        // Check for incoming message bubbles
                        if (node.classList?.contains('bubble') && node.classList?.contains('is-in')) {
                            addToQueue(node, 'incoming');
                            hasNewMessages = true;
                        }

                        // Check for outgoing message bubbles
                        if (node.classList?.contains('bubble') && !node.classList?.contains('is-in') && !node.classList?.contains('is-date')) {
                            addToQueue(node, 'outgoing');
                            hasNewMessages = true;
                        }

                        // Check children for incoming
                        node.querySelectorAll?.('.bubble.is-in').forEach(m => {
                            addToQueue(m, 'incoming');
                            hasNewMessages = true;
                        });

                        // Check children for outgoing
                        node.querySelectorAll?.('.bubble:not(.is-in):not(.is-date)').forEach(m => {
                            addToQueue(m, 'outgoing');
                            hasNewMessages = true;
                        });
                    }
                }

                if (hasNewMessages) processQueue();
            }).observe(c, { childList: true, subtree: true });

            c.addEventListener('scroll', () => setTimeout(scanAllMessages, 100), { passive: true });
        };

        waitForChat();

        // Watch for chat changes
        new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const n of m.addedNodes) {
                    if (n.nodeType === 1 && (n.classList?.contains('bubbles') || n.querySelector?.('.bubbles'))) {
                        processedIds.clear();
                        setTimeout(() => { startObserver(); scanAllMessages(); }, 500);
                        return;
                    }
                }
            }
        }).observe(document.body, { childList: true, subtree: true });
    }

    // === PROFILE EXTRACTION FOR TELEGRAM ===
    async function extractProfile() {
        const profile = {
            name: null,
            phone: null,
            avatar: null,
            status: 'logged_in'
        };

        try {
            // Profile avatar - more selectors
            const sidebarAvatar = document.querySelector('.sidebar-header .Avatar img') ||
                document.querySelector('.LeftColumn .Avatar img') ||
                document.querySelector('.avatar-container img') ||
                document.querySelector('#left-column .Avatar img');

            if (sidebarAvatar && sidebarAvatar.src) {
                profile.avatar = sidebarAvatar.src;
            }

            // Get name
            const nameEl = document.querySelector('.sidebar-header .fullName') ||
                document.querySelector('.LeftColumn .fullName') ||
                document.querySelector('#left-column .info h3');

            if (nameEl) {
                profile.name = nameEl.textContent.trim();
            }

            // Get phone from various locations
            const phoneEl = document.querySelector('.phone-number') ||
                document.querySelector('.sidebar-header .subtitle') ||
                document.querySelector('.profile-info .phone');

            if (phoneEl) {
                const text = phoneEl.textContent.trim();
                if (/^\+?\d[\d\s\-()]{6,}$/.test(text.replace(/\s/g, ''))) {
                    profile.phone = text;
                }
            }

        } catch (e) {
            console.error('[TG] Profile extraction error:', e);
        }

        if (profile.phone || profile.avatar || profile.name) {
            console.log('__PROFILE_DATA__:' + JSON.stringify(profile));
        }

        return profile;
    }

    // === INITIALIZATION ===
    function init() {
        console.log('[TELEGRAM TRANSLATOR] Initializing v2...');
        injectStyles();
        setupEvents();

        const waitInput = setInterval(() => {
            setupInput();
            if (getInput()) clearInterval(waitInput);
        }, 500);

        startObserver();

        // Profile is now provided by user during account creation
        // No automatic collection needed

        let lastUnreadCount = 0;
        let lastNotifiedChats = new Set();

        function extractUnreadCount() {
            try {
                const titleMatch = document.title.match(/\((\d+)\)|Telegram \((\d+)\)/);
                let titleCount = titleMatch ? parseInt(titleMatch[1] || titleMatch[2], 10) : 0;

                const badges = document.querySelectorAll('.Badge, .unread-count, [class*="Badge"]');
                let badgeCount = 0;

                badges.forEach(badge => {
                    const text = badge.textContent?.trim();
                    const num = parseInt(text, 10);
                    if (!isNaN(num) && num > 0) {
                        badgeCount += num;
                    }
                });

                const totalUnread = Math.max(titleCount, badgeCount);

                if (totalUnread !== lastUnreadCount) {
                    console.log('__UNREAD_COUNT__:' + JSON.stringify({ count: totalUnread }));
                    if (totalUnread > lastUnreadCount) {
                        scanForNewMessages();
                    }
                    lastUnreadCount = totalUnread;
                }
            } catch (e) { }
        }

        function scanForNewMessages() {
            try {
                const chatItems = document.querySelectorAll('[class*="ChatListItem"], [class*="ListItem"], .chatlist-chat');

                chatItems.forEach(chatItem => {
                    const unreadBadge = chatItem.querySelector('.Badge, .unread-count, [class*="Badge"]');
                    if (!unreadBadge) return;


                    const badgeText = unreadBadge.textContent?.trim();
                    if (!badgeText || badgeText === '0') return;

                    const nameEl = chatItem.querySelector('[class*="title"], .peer-title, h3');
                    const name = nameEl?.textContent?.trim() || 'Contato';

                    const chatId = name.toLowerCase().replace(/\s+/g, '_');
                    if (lastNotifiedChats.has(chatId)) return;

                    const isMuted = !!chatItem.querySelector('[class*="muted"], .muted-icon');

                    if (!isMuted) {
                        const previewEl = chatItem.querySelector('[class*="subtitle"], .last-message');
                        const preview = previewEl?.textContent?.trim()?.substring(0, 50) || '';

                        console.log('__NEW_MESSAGE__:' + JSON.stringify({
                            name: name,
                            preview: preview,
                            muted: false
                        }));

                        lastNotifiedChats.add(chatId);
                        setTimeout(() => { lastNotifiedChats.delete(chatId); }, 30000);
                    }
                });
            } catch (e) { }
        }

        setInterval(extractUnreadCount, 3000);
        setTimeout(extractUnreadCount, 2000);

        const titleObserver = new MutationObserver(() => { extractUnreadCount(); });
        const titleEl = document.querySelector('title');
        if (titleEl) {
            titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
        }

        setTimeout(scanForNewMessages, 5000);
        console.log('[TELEGRAM TRANSLATOR] Ready!');
    }

    if (document.readyState === 'complete') {
        setTimeout(init, 1000);
    } else {
        window.addEventListener('load', () => setTimeout(init, 1000));
    }
})();
