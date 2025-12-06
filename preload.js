const { contextBridge, ipcRenderer } = require('electron');

// Expor API segura para o renderer
contextBridge.exposeInMainWorld('electronAPI', {
    // Controle da janela
    window: {
        minimize: () => ipcRenderer.invoke('window:minimize'),
        maximize: () => ipcRenderer.invoke('window:maximize'),
        close: () => ipcRenderer.invoke('window:close')
    },

    // Gerenciamento de contas
    accounts: {
        getAll: () => ipcRenderer.invoke('accounts:get'),
        save: (accounts) => ipcRenderer.invoke('accounts:save', accounts),
        add: (account) => ipcRenderer.invoke('accounts:add', account),
        remove: (accountId) => ipcRenderer.invoke('accounts:remove', accountId),
        update: (accountId, updates) => ipcRenderer.invoke('accounts:update', accountId, updates)
    },

    // Configurações
    settings: {
        get: () => ipcRenderer.invoke('settings:get'),
        save: (settings) => ipcRenderer.invoke('settings:save', settings)
    },

    // Logs
    logs: {
        getAll: () => ipcRenderer.invoke('logs:get'),
        add: (log) => ipcRenderer.invoke('logs:add', log),
        clear: () => ipcRenderer.invoke('logs:clear')
    },

    // Scripts de injeção
    inject: {
        getScript: (platform) => ipcRenderer.invoke('inject:getScript', platform)
    },

    // Utilitários
    app: {
        getUserDataPath: () => ipcRenderer.invoke('app:getUserDataPath')
    },

    // Sessão
    session: {
        clearCache: (partition) => ipcRenderer.invoke('session:clearCache', partition)
    },

    // Tradução (bridge para WebView)
    translate: (options) => ipcRenderer.invoke('translate', options),

    // Desktop notifications
    notification: {
        show: (options) => ipcRenderer.invoke('notification:show', options)
    },

    // License management
    license: {
        validate: (licenseKey) => ipcRenderer.invoke('license:validate', licenseKey),
        check: () => ipcRenderer.invoke('license:check'),
        getMac: () => ipcRenderer.invoke('license:getMac'),
        activated: () => ipcRenderer.invoke('license:activated'),
        onCheckResult: (callback) => {
            const handler = (event, data) => callback(data);
            ipcRenderer.on('license-check-result', handler);
            // Retornar função para remover listener se necessário
            return () => ipcRenderer.removeListener('license-check-result', handler);
        },
        onUpdate: (callback) => {
            const handler = (event, data) => callback(data);
            ipcRenderer.on('license-updated', handler);
            return () => ipcRenderer.removeListener('license-updated', handler);
        }
    },

    // Robot
    robot: {
        open: () => ipcRenderer.invoke('robot:open')
    }
});
