/**
 * WhatsApp Web Translation v19 - Enhanced Edition
 * ✨ Loading animation + fade-in bubbles
 * 🔄 Auto retry (3 attempts)
 */

(function () {
    'use strict';

    // log removed

    if (window.__WHATSAPP_TRANSLATOR_INJECTED__) return;
    window.__WHATSAPP_TRANSLATOR_INJECTED__ = true;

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
        const cached = localStorage.getItem('translator_cache');
        if (cached) JSON.parse(cached).forEach(([k, v]) => state.cache.set(k, v));
    } catch (e) { }

    function saveCache() {
        try {
            localStorage.setItem('translator_cache', JSON.stringify(Array.from(state.cache.entries()).slice(-500)));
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
                    await new Promise(r => setTimeout(r, 1000 * attempt)); // Backoff: 1s, 2s, 3s
                }
            }
        }
        throw lastError;
    }

    function injectStyles() {
        const config = (window.__TRANSLATOR_CONFIG__ && window.__TRANSLATOR_CONFIG__.styles) || {};
        const bgColor = config.bgColor || '#1e3a8a';
        const fontSize = config.fontSize || 14;

        // Force remove existing style to update
        const existing = document.getElementById('ts');
        if (existing) existing.remove();

        const s = document.createElement('style');
        s.id = 'ts';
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
            
            /* Preview - Persistent, positioned above input */
            .${PREVIEW_CLASS} {
                position: fixed !important;
                bottom: 45px !important;
                left: 50% !important;
                transform: translateX(-50%) !important;
                background: linear-gradient(135deg, #1a1a2e 0%, #16162a 100%) !important;
                border: 1px solid rgba(168, 85, 247, 0.4) !important;
                border-radius: 12px !important;
                padding: 8px 16px !important;
                color: #e9d5ff !important;
                z-index: 999999 !important;
                box-shadow: 0 4px 20px rgba(0,0,0,0.3), 0 0 0 1px rgba(168,85,247,0.1) !important;
                font-size: 13px !important;
                line-height: 1.4 !important;
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
                backdrop-filter: blur(8px) !important;
                transition: all 0.2s ease !important;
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
            
            /* Add padding to messages container to prevent overlap */
            [data-testid="conversation-panel-messages"] {
                padding-bottom: 70px !important;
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

    function getInput() {
        return document.querySelector('[data-testid="conversation-compose-box-input"]') ||
            document.querySelector('footer div[contenteditable="true"]');
    }

    async function replaceText(input, newText) {
        input.focus();
        document.execCommand('selectAll', false, null);
        await navigator.clipboard.writeText(newText);

        const dt = new DataTransfer();
        dt.setData('text/plain', newText);
        input.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: dt }));
        input.dispatchEvent(new Event('input', { bubbles: true }));
    }

    async function sendTranslated() {
        if (state.sending) return;

        const input = getInput();
        if (!input) return;

        const text = input.innerText?.trim();
        if (!text || !isCN(text)) return;

        // Check if translation is enabled via config
        if (window.__TRANSLATOR_CONFIG__ && window.__TRANSLATOR_CONFIG__.autoTranslate === false) return;

        state.sending = true;
        showPreviewLoading();

        let translated;
        try {
            translated = await translateWithRetry(text, 'zh', 'pt');
        } catch (e) {
            hidePreview();
            state.sending = false;
            return;
        }

        if (!translated) { hidePreview(); state.sending = false; return; }

        await replaceText(input, translated);
        hidePreview();
        await new Promise(r => setTimeout(r, 100));

        state.readyToSend = true;

        input.dispatchEvent(new KeyboardEvent('keydown', {
            key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true
        }));

        state.sending = false;
    }

    function setupEvents() {
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' || e.shiftKey) return;

            if (state.readyToSend) {
                state.readyToSend = false;
                return;
            }

            if (state.sending) { e.preventDefault(); e.stopImmediatePropagation(); return; }

            const input = getInput();
            if (!input) return;
            if (document.activeElement !== input && !input.contains(document.activeElement)) return;

            const text = input.innerText?.trim();
            if (!text || !isCN(text)) return;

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

            const sendBtn = e.target.closest('[data-testid="send"]') || e.target.closest('span[data-icon="send"]');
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

        const p = document.createElement('div');
        p.className = `${PREVIEW_CLASS} empty`;
        p.innerHTML = `
            <span class="icon">🌐</span>
            <span class="label">翻译者</span>
            <span class="text">输入中文进行翻译</span>
        `;
        document.body.appendChild(p);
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
            textEl.textContent = 'Digite em chinês para traduzir';
        }
    }

    function showPreviewLoading() {
        createPersistentPreview();
        const p = state.currentPreview;
        if (p) {
            p.classList.remove('empty');
            p.classList.add('loading');
            const textEl = p.querySelector('.text');
            if (textEl) textEl.textContent = 'Traduzindo';
        }
    }

    function hidePreview() {
        // Don't remove, just reset to empty state
        const p = state.currentPreview;
        if (p) {
            p.classList.remove('loading');
            p.classList.add('empty');
            const textEl = p.querySelector('.text');
            if (textEl) textEl.textContent = 'Digite em chinês para traduzir';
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
        (el.querySelector('.copyable-text')?.parentElement || el).appendChild(b);
        return b;
    }

    async function processMsg(el) {
        if (el.hasAttribute(TRANSLATED_ATTR)) return;
        if (el.querySelector(`.${BUBBLE_CLASS}`)) return;

        const s = el.querySelector('span.selectable-text');
        const text = s?.innerText?.trim();
        if (!text || text.length < 2) return;

        el.setAttribute(TRANSLATED_ATTR, '1');

        if (isPT(text) && !isCN(text)) {
            const loadingBubble = addLoadingBubble(el);

            try {
                const t = await translateWithRetry(text, 'pt', 'zh');
                if (loadingBubble) loadingBubble.remove();
                if (t && t !== text) addBubble(el, t);
            } catch (e) {
                if (loadingBubble) {
                    loadingBubble.textContent = '⚠️ 翻译错误 (Tente novamente)';
                    loadingBubble.style.animation = 'none';
                    loadingBubble.style.color = '#fca5a5';
                    loadingBubble.title = 'Clique para tentar novamente';
                    loadingBubble.style.cursor = 'pointer';
                    // Do NOT remove error automatically so user can see it
                    loadingBubble.onclick = (e) => {
                        e.stopPropagation();
                        loadingBubble.remove();
                        el.removeAttribute(TRANSLATED_ATTR);
                        processMsg(el); // Retry
                    };
                }
            }
        }
    }

    function addBubble(el, t) {
        if (el.querySelector(`.${BUBBLE_CLASS}`)) return;
        const b = document.createElement('div');
        b.className = BUBBLE_CLASS;
        b.textContent = t;
        b.title = 'Clique para copiar';
        (el.querySelector('.copyable-text')?.parentElement || el).appendChild(b);
    }

    // === QUEUE PROCESSING ===
    const processedIds = new Set();
    let queue = [], processing = false;

    async function processQueue() {
        if (processing || queue.length === 0) return;
        processing = true;

        while (queue.length > 0) {
            const batch = queue.splice(0, 3); // Smaller batches for smoother loading
            await Promise.all(batch.map(el => processMsg(el)));
            if (queue.length > 0) await new Promise(r => setTimeout(r, 100));
        }

        processing = false;
    }

    // === GROUP DETECTION ===
    function isGroupChat() {
        const header = document.querySelector('#main header');
        if (!header) return false;

        // Simple heuristic: 
        // 1. Direct chats usually show "online", "last seen", "typing", or are empty
        // 2. Groups usually list participants (commas) or have specific group localized strings

        try {
            const infoText = header.innerText.toLowerCase();
            // Padrões comuns de chat privado (PT/CN/EN)
            const privateIndicators = [
                'online', 'visto', 'seen', 'digitando', 'typing',
                'gravando', 'recording', 'última vez', 'last seen'
            ];

            // Se encontrar indicador de privado, NÃO é grupo
            if (privateIndicators.some(i => infoText.includes(i))) return false;

            // Se tiver vírgulas no subtítulo (lista de nomes), é PROVAVELMENTE grupo
            if (infoText.includes(',')) return true;
        } catch (e) { }

        return false; // Default to private if unsure (less intrusive), or true (safer for cost)?
        // Given the user's specific complaint about high cost, let's be strict:
        // If we can't confirm it's private, treat as potential group or check message DOM?

        // Alternative: Check if incoming messages have a sender name
        const incomingMsg = document.querySelector('#main .message-in');
        if (incomingMsg) {
            // Groups show sender name in a different color/span inside the message container
            // This is a DOM-based check. If a message-in has more than just the bubble content (e.g. valid styling for sender), it's a group.
            // But checking Header is faster.
        }

        // Let's stick to the privateIndicators. If not private, assume group to be safe for "Alto Custo".
        return true;
    }

    function addToQueue(el) {
        const id = el.getAttribute('data-id') || el.querySelector('[data-id]')?.getAttribute('data-id');
        if (id && processedIds.has(id)) return;
        if (id) processedIds.add(id);

        if (!el.hasAttribute(TRANSLATED_ATTR) && !el.querySelector(`.${BUBBLE_CLASS}`)) {
            // COST SAVING: Skip incoming messages in Groups
            if (el.classList.contains('message-in')) {
                // We check basic private indicators first
                // If the user wants to force translate, they can click? (No click handler yet for untranslated)
                // Just skip adding to queue.
                if (isGroupChat()) return;
            }
            queue.push(el);
        }
    }

    function scanAllMessages() {
        const container = document.querySelector('#main [role="application"]') || document.querySelector('#main');
        if (!container) return;

        container.querySelectorAll('.message-in, .message-out').forEach(m => addToQueue(m));
        processQueue();
    }

    function startObserver() {
        const waitForMain = () => {
            const c = document.querySelector('#main');
            if (!c) { setTimeout(waitForMain, 500); return; }

            setTimeout(scanAllMessages, 500);

            const messageList = c.querySelector('[role="application"]') || c;

            new MutationObserver((mutations) => {
                let hasNewMessages = false;

                for (const mutation of mutations) {
                    for (const node of mutation.addedNodes) {
                        if (node.nodeType !== 1) continue;

                        if (node.classList?.contains('message-in') || node.classList?.contains('message-out')) {
                            addToQueue(node);
                            hasNewMessages = true;
                        }

                        node.querySelectorAll?.('.message-in, .message-out').forEach(m => {
                            addToQueue(m);
                            hasNewMessages = true;
                        });
                    }
                }

                if (hasNewMessages) processQueue();
            }).observe(messageList, { childList: true, subtree: true });

            messageList.addEventListener('scroll', () => setTimeout(scanAllMessages, 100), { passive: true });
        };

        waitForMain();

        new MutationObserver((mutations) => {
            for (const m of mutations) {
                for (const n of m.addedNodes) {
                    if (n.nodeType === 1 && (n.id === 'main' || n.querySelector?.('#main'))) {
                        processedIds.clear();
                        setTimeout(() => { startObserver(); scanAllMessages(); }, 500);
                        return;
                    }
                }
            }
        }).observe(document.body, { childList: true, subtree: true });
    }

    // === PROFILE EXTRACTION ===
    async function extractProfile() {
        // log removed

        const profile = {
            name: null,
            phone: null,
            avatar: null,
            status: 'logged_in'
        };

        // Helper to check if image is valid (not Meta AI, emoji, etc.)
        const isValidProfileImage = (src) => {
            if (!src) return false;
            // Exclude Meta AI, emoji, placeholder images
            const invalidPatterns = [
                'emoji',
                'data:image/gif',
                'data:image/svg',
                'static.whatsapp.net/rsrc',  // Meta AI and other static assets
                'blob:',  // Temporary blobs
                'wa.me',
                'meta-ai',
                'gradient',
                '1x1'
            ];
            return !invalidPatterns.some(pattern => src.toLowerCase().includes(pattern));
        };

        try {
            // Method 1: Get phone from localStorage (most reliable)
            try {
                const waData = localStorage.getItem('last-wid-md');
                if (waData) {
                    const parsed = JSON.parse(waData);
                    if (parsed && parsed.includes('@')) {
                        const phone = parsed.split('@')[0];
                        profile.phone = '+' + phone;
                        // log removed
                    }
                }
            } catch (e) { }

            // Method 2: Click on profile avatar to open profile panel (MOST RELIABLE)
            // This ensures we get the actual user profile, not Meta AI or other icons
            const profileBtn = document.querySelector('[data-testid="menu-bar-user-avatar"]') ||
                document.querySelector('header > div:first-child img')?.closest('div[role="button"]') ||
                document.querySelector('header > div:first-child > div:first-child');

            if (profileBtn) {
                // log removed
                profileBtn.click();
                await new Promise(r => setTimeout(r, 800));

                // Look in the opened profile panel
                const panel = document.querySelector('[data-testid="drawer-left"]') ||
                    document.querySelector('div[data-animate-drawer-left="true"]');

                if (panel) {
                    // log removed

                    // Find the profile image (usually the large one at the top)
                    const imgs = panel.querySelectorAll('img');
                    for (const img of imgs) {
                        if (img.src && isValidProfileImage(img.src)) {
                            // Check if this is a large image (profile photo, not icon)
                            const rect = img.getBoundingClientRect();
                            if (rect.width >= 40 && rect.height >= 40) {
                                profile.avatar = img.src;
                                // log removed
                                break;
                            }
                        }
                    }

                    // Close panel
                    await new Promise(r => setTimeout(r, 200));
                    const closeBtn = panel.querySelector('[data-testid="btn-closer-drawer"]') ||
                        panel.querySelector('header button') ||
                        panel.querySelector('span[data-icon="x"]')?.closest('div[role="button"]');
                    if (closeBtn) {
                        closeBtn.click();
                        // log removed
                    }
                }
            }

            // Method 3: If no avatar from panel, try header image (but filter carefully)
            if (!profile.avatar) {
                const headerImgs = document.querySelectorAll('header img');
                for (const img of headerImgs) {
                    if (isValidProfileImage(img.src)) {
                        // Must be in the leftmost section of the header (user profile area)
                        const parent = img.closest('div[role="button"]');
                        if (parent) {
                            const rect = parent.getBoundingClientRect();
                            // User profile is usually on the far left (x < 100)
                            if (rect.x < 150) {
                                profile.avatar = img.src;
                                // log removed
                                break;
                            }
                        }
                    }
                }
            }

        } catch (e) {
            // log removed
        }

        // log removed

        // Only send if we have phone or avatar
        if (profile.phone || profile.avatar) {
            console.log('__PROFILE_DATA__:' + JSON.stringify(profile));
        }

        return profile;
    }

    // Simple profile extraction that just gets phone and avatar
    async function simpleExtractProfile() {
        // log removed

        const profile = { phone: null, avatar: null };

        // Get phone from localStorage
        try {
            const waData = localStorage.getItem('last-wid-md');
            if (waData) {
                const parsed = JSON.parse(waData);
                if (parsed && parsed.includes('@')) {
                    profile.phone = '+' + parsed.split('@')[0];
                    // log removed
                }
            }
        } catch (e) { }

        // Get avatar - find first valid image in the profile area (top left)
        // Look for the user's profile picture button in the header
        const profileAreas = [
            document.querySelector('[data-testid="menu-bar-user-avatar"]'),
            document.querySelector('header > div:first-child'),
            document.querySelector('#side header')
        ].filter(Boolean);

        // log removed

        for (const area of profileAreas) {
            if (profile.avatar) break;

            const imgs = area.querySelectorAll('img');
            for (const img of imgs) {
                const src = img.src || '';

                // Skip invalid images (Meta AI, emoji, placeholders)
                if (!src ||
                    src.includes('static.whatsapp.net/rsrc') ||  // Meta AI / static assets
                    src.includes('emoji') ||
                    src.includes('data:image/gif') ||
                    src.includes('data:image/svg') ||
                    src.length < 50) {  // Too short = placeholder
                    continue;
                }

                // Check image size (profile pics are at least 30x30)
                const rect = img.getBoundingClientRect();
                if (rect.width >= 30 && rect.height >= 30) {
                    profile.avatar = src;
                    // log removed
                    break;
                }
            }
        }

        // Fallback: Check all header images
        if (!profile.avatar) {
            const headerImgs = document.querySelectorAll('header img');
            // log removed

            for (const img of headerImgs) {
                const src = img.src || '';

                if (!src ||
                    src.includes('static.whatsapp.net/rsrc') ||
                    src.includes('emoji') ||
                    src.includes('data:image') ||
                    src.length < 50) {
                    continue;
                }

                // Check position - must be on the left side (user's profile)
                const rect = img.getBoundingClientRect();
                if (rect.x < 200 && rect.width >= 30) {
                    profile.avatar = src;
                    // log removed
                    break;
                }
            }
        }

        // Send if we have data
        if (profile.phone || profile.avatar) {
            // log removed
            console.log('__PROFILE_DATA__:' + JSON.stringify(profile));
        } else {
            // log removed
        }

        return profile;
    }

    // Extract avatar from the profile drawer panel when it's open
    function extractFromDrawer() {
        const drawer = document.querySelector('[data-testid="drawer-left"]') ||
            document.querySelector('div[data-animate-drawer-left="true"]');

        if (!drawer) return null;

        // log removed

        // Find images in the drawer
        const imgs = drawer.querySelectorAll('img');
        // log removed

        for (const img of imgs) {
            const src = img.src || '';

            // Skip invalid
            if (!src ||
                src.includes('static.whatsapp.net/rsrc') ||
                src.includes('emoji') ||
                src.includes('data:image') ||
                src.length < 50) {
                continue;
            }

            // Check if it's a large profile image
            const rect = img.getBoundingClientRect();
            // log removed

            if (rect.width >= 50 && rect.height >= 50) {
                // log removed
                return src;
            }
        }

        return null;
    }

    // Send profile update with avatar from drawer
    function sendDrawerProfile() {
        const avatar = extractFromDrawer();
        if (avatar) {
            // Get phone too
            let phone = null;
            try {
                const waData = localStorage.getItem('last-wid-md');
                if (waData) {
                    const parsed = JSON.parse(waData);
                    if (parsed && parsed.includes('@')) {
                        phone = '+' + parsed.split('@')[0];
                    }
                }
            } catch (e) { }

            const profile = { phone, avatar };
            // log removed
            console.log('__PROFILE_DATA__:' + JSON.stringify(profile));
        }
    }

    // === ROBUST AUTO-CLICK PROFILE COLLECTION ===
    let profileCollected = false;

    async function autoCollectProfile() {
        if (profileCollected) {
            // log removed
            return;
        }

        // log removed

        const profile = { name: null, phone: null, avatar: null };

        // Step 1: Get phone from localStorage
        try {
            const waData = localStorage.getItem('last-wid-md');
            if (waData) {
                const parsed = JSON.parse(waData);
                if (parsed && parsed.includes('@')) {
                    // Clean phone - remove :XX suffix and @ suffix
                    let phone = parsed.split('@')[0];
                    phone = phone.split(':')[0];  // Remove :device_id
                    profile.phone = '+' + phone;
                    // log removed
                }
            }
        } catch (e) { }

        // Step 2: Find and click the profile icon specifically
        // log removed

        // Try specific selectors for the user's profile icon
        let profileIcon = document.querySelector('[data-testid="menu-bar-user-avatar"]') ||
            document.querySelector('header img[draggable="false"]') ||
            document.querySelector('#side header img');

        if (!profileIcon) {
            // Fallback: find header and click first image
            const header = document.querySelector('#side header') || document.querySelector('header');
            if (header) {
                profileIcon = header.querySelector('img');
            }
        }

        if (!profileIcon) {
            // log removed
            return;
        }

        // Get clickable parent and click
        const clickTarget = profileIcon.closest('[role="button"]') ||
            profileIcon.closest('div[tabindex]') ||
            profileIcon.parentElement;

        // log removed
        // log removed

        // Try clicking the icon directly, then the parent
        profileIcon.click();
        await new Promise(r => setTimeout(r, 500));
        clickTarget.click();

        // Wait for drawer to open
        await new Promise(r => setTimeout(r, 2000));

        // Debug: Check what exists in the DOM now
        // log removed
        // log removed
        // log removed
        // log removed
        // log removed

        // Look for any side panel that might have opened
        const sidePanels = document.querySelectorAll('#side > div');
        // log removed

        // Step 3: VERIFY drawer opened - try multiple methods
        let drawer = document.querySelector('[data-testid="drawer-left"]');

        // Method 1: Look for close button (x icon)
        if (!drawer) {
            const closeBtn = document.querySelector('span[data-icon="x"]');
            if (closeBtn) {
                // The drawer is the ancestor that contains both the close button and profile info
                drawer = closeBtn.closest('#side > div') || closeBtn.closest('div[style*="transform"]');
                // log removed
            }
        }

        // Method 2: Look for back button (appears in profile panel)
        if (!drawer) {
            const backBtn = document.querySelector('span[data-icon="back"]');
            if (backBtn) {
                drawer = backBtn.closest('#side > div') || backBtn.closest('div[style*="transform"]');
                // log removed
            }
        }

        // Method 3: Look for any panel with a large profile image
        if (!drawer) {
            const allImgs = document.querySelectorAll('#side img');
            for (const img of allImgs) {
                const rect = img.getBoundingClientRect();
                // Large image in the left side could be the profile panel
                if (rect.width >= 100 && rect.height >= 100 && rect.x < 400) {
                    drawer = img.closest('#side > div');
                    // log removed
                    break;
                }
            }
        }

        if (!drawer) {
            // log removed
            // Don't abort! Try to extract anyway from what's visible
            // Use #side as fallback container
            drawer = document.querySelector('#side');
        }

        if (drawer) {
            // log removed
        }

        // Wait for content to load
        await new Promise(r => setTimeout(r, 1000));

        // Step 4: Extract NAME - look in drawer or fall back to document
        const searchContainer = drawer || document;
        const allSpans = searchContainer.querySelectorAll('span[dir="auto"], span[title]');
        // log removed

        // Try to find name in profile section (look for spans near large images)
        for (const span of allSpans) {
            const text = span.textContent?.trim();
            if (!text || text.length < 2 || text.length > 50) continue;

            // Skip phone numbers and labels
            if (/^\+?\d[\d\s\-]+$/.test(text)) continue;
            if (/^[\d\s\-\(\)]+$/.test(text)) continue;
            if (['Perfil', 'Nome', 'Recado', 'Telefone', 'Status', 'Editar', 'Clique', 'aqui', 'Olá', 'WhatsApp', 'Pesquisar', 'Tudo', 'Grupos', 'Favoritas', 'Eu estou usando', 'Não lidas'].some(x => text.includes(x))) continue;

            // Check if this span is near a profile image (within the left side panel)
            const rect = span.getBoundingClientRect();
            if (rect.x < 400 && rect.y < 400) {
                profile.name = text;
                // log removed
                break;
            }
        }

        // Step 5: Find AVATAR - look for large images in left panel
        const allImgs = searchContainer.querySelectorAll('img');
        // log removed

        for (const img of allImgs) {
            const src = img.src;
            if (!src || src.length < 50) continue;

            const rect = img.getBoundingClientRect();

            // Skip small images and images on the right side
            if (rect.width < 40 || rect.x > 400) continue;

            // Log for debug
            // log removed

            // Skip only obvious non-profile images
            if (src.includes('emoji')) continue;
            if (src.includes('data:image/gif')) continue;
            if (src.includes('data:image/svg')) continue;
            if (src.includes('static.whatsapp.net/rsrc')) continue;

            // Profile picture - prefer larger images
            if (rect.width >= 40 && rect.height >= 40) {
                profile.avatar = src;
                // log removed
                break;
            }
        }

        // Step 6: Close drawer by pressing Escape
        await new Promise(r => setTimeout(r, 200));
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

        // Step 7: Send profile data
        // log removed
        // log removed

        if (profile.phone || profile.avatar || profile.name) {
            profileCollected = true;
            console.log('__PROFILE_DATA__:' + JSON.stringify(profile));
        }
    }

    function init() {
        // log removed
        injectStyles();
        setupEvents();
        startObserver();
        setupInput();
        new MutationObserver(() => setTimeout(setupInput, 300)).observe(document.body, { childList: true, subtree: true });
        setInterval(scanAllMessages, 3000);

        // Simple phone extraction - modal will handle name/photo
        let phoneSent = false;
        function extractPhone() {
            if (phoneSent) return;
            try {
                const waData = localStorage.getItem('last-wid-md');
            } catch (e) { }
        }

        setTimeout(extractPhone, 3000);
        setTimeout(extractPhone, 8000);

        // === NOTIFICATION BASED ON TITLE + SENDER DETECTION ===
        let lastUnreadCount = 0;
        let lastNotifiedTime = 0;
        let notifiedContacts = new Set();

        function getUnreadContactInfo() {
            // Find contact with unread messages and extract all info
            try {
                // Try multiple selectors for the chat sidebar
                const sidebar = document.querySelector('#pane-side') ||
                    document.querySelector('[data-testid="chat-list"]') ||
                    document.querySelector('[aria-label*="Chat list"]') ||
                    document;

                console.log('[WA DEBUG] Sidebar found:', sidebar.id || sidebar.className || 'document');

                // Find all elements that might be chat rows
                // WhatsApp uses complex nested divs, so we look for divs that contain both name and badge
                const allDivs = sidebar.querySelectorAll('div[role="row"], div[role="listitem"], div[aria-selected], div[tabindex="-1"]');
                console.log('[WA DEBUG] Found potential chat rows:', allDivs.length);

                // If no rows found, try broader selector
                const chatRows = allDivs.length > 0 ? allDivs : sidebar.querySelectorAll('div');

                for (const row of chatRows) {
                    // Skip very small divs (likely not chat rows)
                    const rect = row.getBoundingClientRect();
                    if (rect.height < 50 || rect.height > 120) continue;
                    if (rect.width < 200) continue;

                    // Look for unread badge - any span with just a number
                    const spans = row.querySelectorAll('span');
                    let hasUnreadBadge = false;
                    let contactName = null;
                    let preview = null;
                    let avatar = null;

                    for (const span of spans) {
                        const text = span.textContent?.trim();

                        // Check for unread badge (number 1-999)
                        if (/^\d{1,3}$/.test(text) && text !== '0') {
                            // Verify it looks like a badge (small, has background)
                            const spanRect = span.getBoundingClientRect();
                            if (spanRect.width < 35 && spanRect.height < 30) {
                                hasUnreadBadge = true;
                            }
                        }

                        // Get contact name from title attribute
                        if (!contactName && span.hasAttribute('title')) {
                            const title = span.getAttribute('title');
                            if (title && title.length > 1 && title.length < 60) {
                                // Skip time strings and common labels
                                if (!/^\d{1,2}:\d{2}/.test(title) &&
                                    !['Ontem', 'Silenciado', 'Typing', 'Online'].includes(title)) {
                                    contactName = title;
                                }
                            }
                        }
                    }

                    if (!hasUnreadBadge || !contactName) continue;
                    if (notifiedContacts.has(contactName.toLowerCase())) continue;

                    // Get avatar from img element
                    const img = row.querySelector('img');
                    if (img && img.src && !img.src.includes('emoji')) {
                        avatar = img.src;
                    }

                    // Get message preview - look for second span with dir="auto"
                    const autoSpans = row.querySelectorAll('span[dir="auto"]');
                    for (let i = 0; i < autoSpans.length; i++) {
                        const spanText = autoSpans[i].textContent?.trim();
                        if (spanText && spanText !== contactName &&
                            spanText.length > 3 && spanText.length < 80 &&
                            !/^\d{1,2}:\d{2}/.test(spanText)) {
                            preview = spanText;
                            break;
                        }
                    }

                    console.log('[WA] Found unread contact:', contactName, 'preview:', preview?.substring(0, 30), 'avatar:', avatar ? 'yes' : 'no');
                    return { name: contactName, preview: preview || 'Nova mensagem', avatar };
                }

                console.log('[WA] No unread contact found in', chatRows.length, 'elements');
            } catch (e) {
                console.log('[WA] getUnreadContactInfo error:', e);
            }
            return null;
        }

        function checkForNewMessages() {
            try {
                // Use title as the most reliable source
                const titleMatch = document.title.match(/\((\d+)\)/);
                const currentUnread = titleMatch ? parseInt(titleMatch[1], 10) : 0;

                // If unread count increased, send notification
                if (currentUnread > lastUnreadCount) {
                    const newMsgCount = currentUnread - lastUnreadCount;
                    console.log('[WA] New messages detected:', lastUnreadCount, '->', currentUnread);

                    // Always try to get contact info (DOM should exist even if not visible)
                    const contactInfo = getUnreadContactInfo();

                    // Use extracted info or fallback to generic
                    const sender = contactInfo?.name || 'WhatsApp';
                    const preview = contactInfo?.preview || `${newMsgCount} nova(s) mensagem(ns)`;
                    const avatar = contactInfo?.avatar || null;

                    console.log('[WA] Notification data - sender:', sender, 'preview:', preview.substring(0, 20));

                    // Mark as notified
                    if (contactInfo?.name) {
                        notifiedContacts.add(contactInfo.name.toLowerCase());
                        setTimeout(() => notifiedContacts.delete(contactInfo.name.toLowerCase()), 30000);
                    }

                    console.log('__NEW_MESSAGE__:' + JSON.stringify({
                        name: sender,
                        preview: preview,
                        avatar: avatar,
                        muted: false
                    }));
                }

                if (currentUnread !== lastUnreadCount) {
                    console.log('__UNREAD_COUNT__:' + JSON.stringify({ count: currentUnread }));
                }

                lastUnreadCount = currentUnread;
            } catch (e) {
                console.log('[WA] checkForNewMessages error:', e);
            }
        }

        // Check every 2 seconds
        setInterval(checkForNewMessages, 2000);
        setTimeout(checkForNewMessages, 3000);

        // Also observe title changes
        const titleObserver = new MutationObserver(() => checkForNewMessages());
        const titleEl = document.querySelector('title');
        if (titleEl) {
            titleObserver.observe(titleEl, { childList: true, characterData: true, subtree: true });
        }

        console.log('[WA TRANSLATOR] Notification system ready!');
    }

    (function wait() {
        const ready = document.querySelector('#main') || document.querySelector('#side');
        ready ? setTimeout(init, 2000) : setTimeout(wait, 500);
    })();
})();

