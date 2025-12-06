/**
 * Cleanup Script
 * Removes temporary files and caches to free up disk space
 */

const fs = require('fs');
const path = require('path');

// Directories to clean
const DIRS_TO_CLEAN = [
    '.webpack',
    '.vite',
    '.cache',
    'dist',
    '.parcel-cache',
    '.turbo',
    'out'
];

// Files to clean
const FILES_TO_CLEAN = [
    '*.log',
    'npm-debug.log*',
    'yarn-debug.log*',
    'yarn-error.log*'
];

// Root directory
const ROOT = process.cwd();

console.log('\n🧹 Starting cleanup...\n');

let totalCleaned = 0;

// Clean directories
DIRS_TO_CLEAN.forEach(dir => {
    const fullPath = path.join(ROOT, dir);

    if (fs.existsSync(fullPath)) {
        try {
            fs.rmSync(fullPath, { recursive: true, force: true });
            console.log(`  ✓ Removed: ${dir}`);
            totalCleaned++;
        } catch (error) {
            console.log(`  ✗ Failed to remove: ${dir} (${error.message})`);
        }
    }
});

// Clean server directories
const serverDirs = ['server/node_modules', 'server/dist'];
serverDirs.forEach(dir => {
    const fullPath = path.join(ROOT, dir);

    if (fs.existsSync(fullPath)) {
        try {
            fs.rmSync(fullPath, { recursive: true, force: true });
            console.log(`  ✓ Removed: ${dir}`);
            totalCleaned++;
        } catch (error) {
            console.log(`  ✗ Failed to remove: ${dir} (${error.message})`);
        }
    }
});

// Clean log files
function cleanFiles(dir, pattern) {
    if (!fs.existsSync(dir)) return;

    const files = fs.readdirSync(dir);
    const regex = new RegExp(pattern.replace('*', '.*'));

    files.forEach(file => {
        if (regex.test(file)) {
            const fullPath = path.join(dir, file);
            try {
                fs.unlinkSync(fullPath);
                console.log(`  ✓ Removed: ${file}`);
                totalCleaned++;
            } catch (error) {
                console.log(`  ✗ Failed to remove: ${file}`);
            }
        }
    });
}

FILES_TO_CLEAN.forEach(pattern => {
    cleanFiles(ROOT, pattern);
});

// Clean WhatsApp/Electron cache partitions
const appDataPath = process.env.APPDATA || (process.platform === 'darwin' ? process.env.HOME + '/Library/Application Support' : process.env.HOME + '/.config');
const appCachePath = path.join(appDataPath, 'multi-webview-translator', 'Partitions');

if (fs.existsSync(appCachePath)) {
    console.log('\n📱 Cleaning WhatsApp cache folders...');
    const accounts = fs.readdirSync(appCachePath);
    let cacheCleaned = 0;

    accounts.forEach(account => {
        const accountPath = path.join(appCachePath, account);
        const cacheFolders = ['Cache', 'Code Cache', 'GPUCache', 'DawnCache'];

        cacheFolders.forEach(cacheFolder => {
            const cachePath = path.join(accountPath, cacheFolder);
            if (fs.existsSync(cachePath)) {
                try {
                    fs.rmSync(cachePath, { recursive: true, force: true });
                    console.log(`  ✓ Cleared: ${account}/${cacheFolder}`);
                    cacheCleaned++;
                } catch (e) {
                    // Ignore errors
                }
            }
        });
    });

    if (cacheCleaned > 0) {
        console.log(`  📦 Cleared ${cacheCleaned} cache folders`);
    }
}

// Summary
console.log(`\n✨ Cleanup complete! Removed ${totalCleaned} items.\n`);

// Show current disk usage of node_modules
const nodeModulesPath = path.join(ROOT, 'node_modules');
if (fs.existsSync(nodeModulesPath)) {
    try {
        const stats = getDirSize(nodeModulesPath);
        console.log(`📦 node_modules size: ${formatBytes(stats)}`);
        console.log('   (Run "npm prune --production" to reduce further)\n');
    } catch (e) {
        // Ignore
    }
}

// Utility functions
function getDirSize(dirPath) {
    let size = 0;
    const files = fs.readdirSync(dirPath);

    for (const file of files) {
        const filePath = path.join(dirPath, file);
        const stat = fs.statSync(filePath);

        if (stat.isDirectory()) {
            size += getDirSize(filePath);
        } else {
            size += stat.size;
        }
    }

    return size;
}

function formatBytes(bytes) {
    if (bytes === 0) return '0 Bytes';

    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));

    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
