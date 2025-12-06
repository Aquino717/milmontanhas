/**
 * Translation Cache
 * In-memory caching for translation results
 */

const NodeCache = require('node-cache');

class TranslationCache {
    constructor(options = {}) {
        this.cache = new NodeCache({
            stdTTL: options.ttl || 86400, // 24 hours default
            checkperiod: options.checkperiod || 600, // Check every 10 minutes
            useClones: false,
            maxKeys: options.maxKeys || 10000
        });

        this.stats = {
            hits: 0,
            misses: 0
        };
    }

    /**
     * Get translation from cache
     * @param {string} key - Cache key
     * @returns {string|null} - Cached translation or null
     */
    get(key) {
        const value = this.cache.get(key);

        if (value) {
            this.stats.hits++;
            return value;
        }

        this.stats.misses++;
        return null;
    }

    /**
     * Set translation in cache
     * @param {string} key - Cache key
     * @param {string} value - Translation to cache
     * @param {number} ttl - Optional TTL override
     */
    set(key, value, ttl = undefined) {
        if (ttl) {
            this.cache.set(key, value, ttl);
        } else {
            this.cache.set(key, value);
        }
    }

    /**
     * Delete a key from cache
     * @param {string} key - Cache key
     */
    delete(key) {
        this.cache.del(key);
    }

    /**
     * Clear all cache
     */
    clear() {
        this.cache.flushAll();
        this.stats.hits = 0;
        this.stats.misses = 0;
    }

    /**
     * Get cache statistics
     * @returns {Object} - Cache stats
     */
    getStats() {
        const cacheStats = this.cache.getStats();
        return {
            keys: cacheStats.keys,
            hits: this.stats.hits,
            misses: this.stats.misses,
            hitRate: this.stats.hits + this.stats.misses > 0
                ? (this.stats.hits / (this.stats.hits + this.stats.misses) * 100).toFixed(2) + '%'
                : '0%',
            ksize: cacheStats.ksize,
            vsize: cacheStats.vsize
        };
    }

    /**
     * Check if key exists
     * @param {string} key - Cache key
     * @returns {boolean}
     */
    has(key) {
        return this.cache.has(key);
    }

    /**
     * Get all keys
     * @returns {string[]}
     */
    keys() {
        return this.cache.keys();
    }
}

module.exports = { TranslationCache };
