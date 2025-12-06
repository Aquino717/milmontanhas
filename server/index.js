/**
 * Translation Server
 * Backend API for Multi WebView Translator
 * 
 * Supports:
 * - Gemini Pro 3 (Google AI)
 * - DeepL
 * - Tencent (placeholder)
 * - Baidu (placeholder)
 */

// Load environment variables from .env file
require('dotenv').config();

const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');
const { TranslationCache } = require('./cache');

// ==================== Configuration ====================
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY || '';
const DEEPL_API_KEY = process.env.DEEPL_API_KEY || '';

// ==================== App Setup ====================
const app = express();
const cache = new TranslationCache();

// Middleware
app.use(cors());
app.use(express.json({ limit: '1mb' }));

// Rate limiting
const limiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 100, // 100 requests per minute
    message: { error: 'Too many requests, please try again later' },
    standardHeaders: true,
    legacyHeaders: false
});
app.use('/translate', limiter);

// ==================== Routes ====================

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        cache: {
            size: cache.getStats().keys,
            hits: cache.getStats().hits,
            misses: cache.getStats().misses
        }
    });
});

// Translation endpoint
app.post('/translate', async (req, res) => {
    try {
        const { text, from, to, provider = 'gemini' } = req.body;

        // Validation
        if (!text || typeof text !== 'string') {
            return res.status(400).json({ error: 'Text is required' });
        }

        if (!from || !to) {
            return res.status(400).json({ error: 'Source and target languages are required' });
        }

        // Check cache
        const cacheKey = `${provider}:${from}:${to}:${text}`;
        const cached = cache.get(cacheKey);

        if (cached) {
            return res.json({
                translated: cached,
                cached: true,
                provider
            });
        }

        // Translate
        let translated;

        switch (provider.toLowerCase()) {
            case 'gemini':
                translated = await translateWithGemini(text, from, to);
                break;
            case 'deepl':
                translated = await translateWithDeepL(text, from, to);
                break;
            case 'tencent':
                translated = await translateWithTencent(text, from, to);
                break;
            case 'baidu':
                translated = await translateWithBaidu(text, from, to);
                break;
            default:
                return res.status(400).json({ error: `Unknown provider: ${provider}` });
        }

        if (!translated) {
            return res.status(500).json({ error: 'Translation failed' });
        }

        // Cache result
        cache.set(cacheKey, translated);

        res.json({
            translated,
            cached: false,
            provider
        });

    } catch (error) {
        console.error('Translation error:', error.message);
        res.status(500).json({ error: error.message });
    }
});

// Cache stats
app.get('/stats', (req, res) => {
    res.json(cache.getStats());
});

// Clear cache
app.post('/cache/clear', (req, res) => {
    cache.clear();
    res.json({ message: 'Cache cleared' });
});

// ==================== Translation Providers ====================

// Gemini Translation - tries multiple models
async function translateWithGemini(text, from, to) {
    const apiKey = GEMINI_API_KEY;

    if (!apiKey) {
        throw new Error('Gemini API key not configured');
    }

    const langNames = {
        'pt': 'Portuguese',
        'zh': 'Simplified Chinese',
        'en': 'English',
        'es': 'Spanish'
    };

    const fromLang = langNames[from] || from;
    const toLang = langNames[to] || to;

    const prompt = `Translate the following text from ${fromLang} to ${toLang}. Only return the translated text, nothing else.

Text: ${text}`;

    // Try different models - prioritizing FREE/CHEAP models
    // gemini-2.0-flash-lite and gemini-1.5-flash are FREE or very cheap
    // Avoid gemini-2.5-pro which is expensive
    const models = [
        'gemini-2.0-flash-lite',      // FREE - Fastest, cheapest
        'gemini-1.5-flash-8b',         // FREE - Good for simple tasks
        'gemini-1.5-flash',            // FREE - Good quality
        'gemini-2.0-flash-exp'         // Experimental, may have limits
    ];

    let lastError = null;

    for (const model of models) {
        try {
            console.log(`Trying model: ${model}`);

            const response = await fetch(
                `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{ text: prompt }]
                        }],
                        generationConfig: {
                            temperature: 0.1,
                            maxOutputTokens: 1024
                        }
                    })
                }
            );

            if (!response.ok) {
                const errorText = await response.text();
                console.log(`Model ${model} failed: ${response.status}`);
                lastError = new Error(`${model}: ${errorText}`);
                continue; // Try next model
            }

            const data = await response.json();
            const translated = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();

            if (!translated) {
                console.log(`Model ${model} returned empty`);
                continue;
            }

            console.log(`Translation success with ${model}`);
            return translated;
        } catch (error) {
            console.error(`Model ${model} error:`, error.message);
            lastError = error;
        }
    }

    throw lastError || new Error('All Gemini models failed');
}

// DeepL Translation
async function translateWithDeepL(text, from, to) {
    const apiKey = DEEPL_API_KEY;

    if (!apiKey) {
        throw new Error('DeepL API key not configured');
    }

    // Map language codes
    const langMap = {
        'pt': 'PT-BR',
        'zh': 'ZH',
        'en': 'EN',
        'es': 'ES'
    };

    const sourceLang = langMap[from] || from.toUpperCase();
    const targetLang = langMap[to] || to.toUpperCase();

    try {
        // Determine API URL based on key type (free or pro)
        const baseUrl = apiKey.endsWith(':fx')
            ? 'https://api-free.deepl.com/v2'
            : 'https://api.deepl.com/v2';

        const response = await fetch(`${baseUrl}/translate`, {
            method: 'POST',
            headers: {
                'Authorization': `DeepL-Auth-Key ${apiKey}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                text: [text],
                source_lang: sourceLang,
                target_lang: targetLang
            })
        });

        if (!response.ok) {
            const error = await response.text();
            throw new Error(`DeepL API error: ${error}`);
        }

        const data = await response.json();
        const translated = data.translations?.[0]?.text;

        if (!translated) {
            throw new Error('Empty response from DeepL');
        }

        return translated;
    } catch (error) {
        console.error('DeepL translation error:', error.message);
        throw error;
    }
}

// Tencent Translation (placeholder - requires SDK setup)
async function translateWithTencent(text, from, to) {
    // Note: Tencent requires their SDK and complex authentication
    // This is a placeholder that would need proper implementation
    throw new Error('Tencent translation not implemented. Please use Gemini or DeepL.');
}

// Baidu Translation (placeholder - requires SDK setup)
async function translateWithBaidu(text, from, to) {
    // Note: Baidu requires their SDK and complex authentication
    // This is a placeholder that would need proper implementation
    throw new Error('Baidu translation not implemented. Please use Gemini or DeepL.');
}

// ==================== Start Server ====================
app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║           Translation Server Started                      ║
╠══════════════════════════════════════════════════════════╣
║  URL:      http://localhost:${PORT}                         ║
║  Health:   http://localhost:${PORT}/health                  ║
║  Stats:    http://localhost:${PORT}/stats                   ║
╠══════════════════════════════════════════════════════════╣
║  Providers:                                               ║
║  - Gemini: ${GEMINI_API_KEY ? '✓ Configured' : '✗ Not configured'}                           ║
║  - DeepL:  ${DEEPL_API_KEY ? '✓ Configured' : '✗ Not configured'}                           ║
╚══════════════════════════════════════════════════════════╝
    `);
});

module.exports = app;
