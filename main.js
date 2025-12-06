const { app, BrowserWindow, ipcMain, session, Notification, dialog } = require('electron');
const { autoUpdater } = require('electron-updater');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const licenseValidator = require('./license-validator');

// === AUTO UPDATE CONFIG ===
autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;

// Update events
autoUpdater.on('update-available', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update-available');
        dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'Found Updates',
            message: 'Nova atualização encontrada. Baixando em segundo plano...',
            buttons: ['OK']
        });
    }
});

autoUpdater.on('update-downloaded', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('update-downloaded');
        dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'Update Ready',
            message: 'Atualização baixada e pronta para instalar. O aplicativo será reiniciado.',
            buttons: ['Reiniciar Agora', 'Depois']
        }).then((result) => {
            if (result.response === 0) {
                autoUpdater.quitAndInstall(false, true);
            }
        });
    }
});

// IMPORTANT: Set App User Model ID for Windows notifications
if (process.platform === 'win32') {
    app.setAppUserModelId('千山之上');
}

// Configuração do diretório de dados
const userDataPath = app.getPath('userData');
const accountsFile = path.join(userDataPath, 'accounts.json');
const settingsFile = path.join(userDataPath, 'settings.json');
const logsFile = path.join(userDataPath, 'logs.json');

// Caminho específico para licença
// Caminho específico para licença (Global para todos os usuários)
let licenseDir;
if (process.platform === 'win32') {
    licenseDir = path.join(process.env.APPDATA, 'Conexao32');
} else if (process.platform === 'darwin') {
    licenseDir = path.join(process.env.HOME, 'Library', 'Application Support', 'Conexao32');
} else {
    licenseDir = path.join(process.env.HOME, '.config', 'Conexao32');
}

// Garante que o diretório exista
if (!fs.existsSync(licenseDir)) {
    try {
        fs.mkdirSync(licenseDir, { recursive: true });
    } catch (err) {
        console.error("Erro ao criar diretório de licença:", err);
    }
}

const licenseFile = path.join(licenseDir, 'licenca.key');

// Janela principal
let mainWindow;
let licenseWindow = null;

// Carregar dados persistentes
function loadJSON(filePath, defaultValue = {}) {
    try {
        if (fs.existsSync(filePath)) {
            return JSON.parse(fs.readFileSync(filePath, 'utf8'));
        }
    } catch (e) {
        console.error(`Erro ao carregar ${filePath}:`, e);
    }
    return defaultValue;
}

// Salvar dados persistentes
function saveJSON(filePath, data) {
    try {
        fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (e) {
        console.error(`Erro ao salvar ${filePath}:`, e);
        return false;
    }
}

// Verificar se há licença válida
async function checkLicense() {
    // Verificar se o diretório existe, se não, criar
    if (!fs.existsSync(licenseDir)) {
        try {
            fs.mkdirSync(licenseDir, { recursive: true });
        } catch (e) {
            console.error('Erro ao criar diretório de licença:', e);
            return { valid: false, needsActivation: true, reason: 'Erro ao acessar diretório de licença' };
        }
    }

    // Verificar se o arquivo existe
    if (!fs.existsSync(licenseFile)) {
        return { valid: false, needsActivation: true, reason: 'Arquivo de licença não encontrado' };
    }

    // Ler o arquivo de licença
    let licenseKey = null;
    try {
        const fileContent = fs.readFileSync(licenseFile, 'utf8').trim();

        // Tentar parsear como JSON primeiro
        try {
            const licenseData = JSON.parse(fileContent);
            licenseKey = licenseData.key || licenseData.licenseKey || licenseData;
        } catch {
            // Se não for JSON, tratar como string simples (a chave direta)
            licenseKey = fileContent;
        }
    } catch (e) {
        console.error('Erro ao ler arquivo de licença:', e);
        return { valid: false, needsActivation: true, reason: 'Erro ao ler arquivo de licença' };
    }

    if (!licenseKey || licenseKey.trim() === '') {
        return { valid: false, needsActivation: true, reason: 'Chave de licença vazia' };
    }

    const trimmedKey = licenseKey.trim();

    // Validar a licença
    const validation = await licenseValidator.validateLicense(trimmedKey);

    if (!validation.valid) {
        // Mensagens mais específicas baseadas no tipo de erro
        let errorMessage = validation.reason;

        if (validation.license) {
            // Se temos informações da licença, podemos dar mais detalhes
            if (validation.reason.includes('expirada') || validation.reason.includes('expirado') || validation.reason.includes('INATIVA')) {
                const expiryDate = validation.license.validade;
                if (expiryDate && expiryDate !== 'Permanente') {
                    try {
                        const date = new Date(expiryDate);
                        errorMessage = `⚠️ Licença Expirada\n\nEsta licença expirou em ${date.toLocaleDateString('pt-BR')}.\n\nEntre em contato com o administrador para renovar sua licença.`;
                    } catch (e) {
                        errorMessage = '⚠️ Licença Expirada\n\nEsta licença não está mais válida.\n\nEntre em contato com o administrador para renovar.';
                    }
                } else if (validation.license.status === 'INATIVA') {
                    errorMessage = '⚠️ Licença Inativa\n\nEsta licença foi desativada.\n\nEntre em contato com o administrador para reativar.';
                } else {
                    errorMessage = '⚠️ Licença Expirada\n\nEsta licença não está mais válida.\n\nEntre em contato com o administrador para renovar.';
                }
            } else if (validation.reason.includes('outro dispositivo') || validation.reason.includes('MAC') || validation.reason.includes('vinculada')) {
                // Já tem mensagem detalhada do validator, usar ela
                errorMessage = validation.reason;
            } else if (validation.reason.includes('inativa')) {
                errorMessage = '⚠️ Licença Inativa\n\nEsta licença foi desativada pelo administrador.\n\nEntre em contato para reativar sua licença.';
            } else if (validation.reason.includes('não encontrada')) {
                errorMessage = `❌ Licença Não Encontrada\n\nA chave "${trimmedKey}" não foi encontrada no sistema.\n\nVerifique se a chave está correta ou entre em contato com o administrador.`;
            }
        }

        return {
            valid: false,
            needsActivation: true,
            reason: errorMessage,
            license: validation.license,
            licenseKey: trimmedKey
        };
    }

    return { valid: true, license: validation.license, licenseKey: trimmedKey };
}

// Criar janela de ativação
function createLicenseWindow() {
    if (licenseWindow && !licenseWindow.isDestroyed()) {
        licenseWindow.focus();
        return;
    }

    const windowOptions = {
        width: 500,
        height: 600,
        resizable: false,
        frame: false,
        transparent: false,
        backgroundColor: '#0a0a0f',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js'),
            spellcheck: false
        },
        icon: path.join(__dirname, 'logobranca.jpg')
    };

    // Só definir parent se mainWindow existir e não estiver destruída
    if (mainWindow && !mainWindow.isDestroyed()) {
        windowOptions.modal = true;
        windowOptions.parent = mainWindow;
    }

    licenseWindow = new BrowserWindow(windowOptions);

    licenseWindow.loadFile(path.join(__dirname, 'src', 'license.html'));

    licenseWindow.on('closed', () => {
        licenseWindow = null;
    });

    // Quando a página estiver pronta, enviar resultado da verificação se houver
    licenseWindow.webContents.once('did-finish-load', () => {
        // A verificação será enviada após um pequeno delay no app.whenReady
    });

    // Prevenir fechamento sem licença válida (opcional)
    licenseWindow.on('close', (event) => {
        // Permitir fechar apenas se tiver licença válida
        // Se quiser forçar ativação, descomente as linhas abaixo:
        // const licenseData = loadJSON(licenseFile, null);
        // if (!licenseData || !licenseData.key) {
        //     event.preventDefault();
        // }
    });
}

// Criar janela principal
function createWindow() {
    mainWindow = new BrowserWindow({
        width: 1400,
        height: 900,
        minWidth: 1000,
        minHeight: 700,
        frame: false,
        transparent: false,
        backgroundColor: '#0a0a0f',
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            webviewTag: true,
            preload: path.join(__dirname, 'preload.js'),
            spellcheck: false
        },
        icon: path.join(__dirname, 'logobranca.jpg'),
        show: false // Não mostrar até verificar licença
    });

    mainWindow.loadFile(path.join(__dirname, 'src', 'index.html'));

    mainWindow.on('closed', () => {
        mainWindow = null;
    });

    if (process.argv.includes('--dev')) {
        mainWindow.webContents.openDevTools();
    }
}

// User Agent do Chrome para compatibilidade com WhatsApp/Telegram Web
const CHROME_USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

// Função para limpar cache automaticamente
function cleanupCache() {
    const partitionsPath = path.join(userDataPath, 'Partitions');
    if (!fs.existsSync(partitionsPath)) return;

    const cacheFolders = ['Cache', 'Code Cache', 'GPUCache', 'DawnCache'];
    try {
        const accounts = fs.readdirSync(partitionsPath);
        accounts.forEach(account => {
            const accountPath = path.join(partitionsPath, account);
            cacheFolders.forEach(folder => {
                const cachePath = path.join(accountPath, folder);
                if (fs.existsSync(cachePath)) {
                    try {
                        fs.rmSync(cachePath, { recursive: true, force: true });
                    } catch (e) { }
                }
            });
        });
    } catch (e) { }
}

// Listener da licença em tempo real
let stopLicenseListener = null;

function startLicenseListener(licenseKey) {
    if (stopLicenseListener) {
        stopLicenseListener();
        stopLicenseListener = null;
    }

    if (!licenseKey) return;

    console.log('Iniciando listener da licença para:', licenseKey);
    stopLicenseListener = licenseValidator.listenToLicenseChanges(licenseKey, async (changeData) => {
        console.log('Alteração na licença detectada:', changeData);

        // Revalidar licença completa
        const result = await checkLicense();

        // Notificar janela principal
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('license-updated', result);
        }

        // Se ficou inválida/expirada, bloquear
        if (!result.valid) {
            console.log('Licença expirou ou foi revogada em tempo real');
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.hide();
            }
            createLicenseWindow();
        }
    });
}

// Quando o app estiver pronto
app.whenReady().then(async () => {
    const ses = session.defaultSession;
    ses.setUserAgent(CHROME_USER_AGENT);

    // Allow notifications permission for native WhatsApp/Telegram notifications
    ses.setPermissionRequestHandler((webContents, permission, callback) => {
        const allowedPermissions = ['media', 'geolocation', 'clipboard-read', 'notifications'];
        callback(allowedPermissions.includes(permission));
    });

    // Interceptar criação de WebViews para configurar User Agent e bloquear novas janelas
    app.on('web-contents-created', (event, contents) => {
        if (contents.getType() === 'webview') {
            contents.setUserAgent(CHROME_USER_AGENT);

            // Prevent new windows from opening (from notification clicks, etc.)
            contents.setWindowOpenHandler(({ url }) => {
                // Load URL in the same webview instead of opening a new window
                contents.loadURL(url);
                return { action: 'deny' };
            });
        }
    });

    createWindow();

    // Verificar licença antes de mostrar a janela
    const licenseCheck = await checkLicense();

    // Check for updates shortly after launch
    if (app.isPackaged) {
        setTimeout(() => {
            autoUpdater.checkForUpdatesAndNotify();
        }, 3000);
    }

    if (!licenseCheck.valid) {
        // Mostrar janela de ativação com informações do erro
        createLicenseWindow();

        // Aguardar a janela carregar antes de enviar dados
        licenseWindow.webContents.once('did-finish-load', () => {
            if (licenseWindow && !licenseWindow.isDestroyed()) {
                licenseWindow.webContents.send('license-check-result', licenseCheck);
            }
        });

        // Não mostrar janela principal até ativar
    } else {
        // Licença válida - mostrar janela principal
        mainWindow.show();

        // Iniciar listener em tempo real
        if (licenseCheck.licenseKey) {
            startLicenseListener(licenseCheck.licenseKey);
        } else {
            // Tentar ler do arquivo se não veio no check (backward compat)
            try {
                if (fs.existsSync(licenseFile)) {
                    const content = fs.readFileSync(licenseFile, 'utf8').trim();
                    // Tentar extrair key se for JSON
                    try {
                        const data = JSON.parse(content);
                        startLicenseListener(data.key || data.licenseKey || data);
                    } catch {
                        startLicenseListener(content);
                    }
                }
            } catch (e) {
                console.error('Erro ao ler chave para listener:', e);
            }
        }

        // Verificação periódica de validade (a cada 30 minutos)
        setInterval(async () => {
            try {
                // Verificar se o arquivo ainda existe
                if (!fs.existsSync(licenseFile)) {
                    console.log('Arquivo de licença não encontrado');
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.hide();
                    }
                    createLicenseWindow();
                    return;
                }

                // Ler a chave do arquivo
                let licenseKey = null;
                try {
                    const fileContent = fs.readFileSync(licenseFile, 'utf8').trim();
                    try {
                        const licenseData = JSON.parse(fileContent);
                        licenseKey = licenseData.key || licenseData.licenseKey || licenseData;
                    } catch {
                        licenseKey = fileContent;
                    }
                } catch (e) {
                    console.error('Erro ao ler arquivo de licença:', e);
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.hide();
                    }
                    createLicenseWindow();
                    return;
                }

                if (licenseKey) {
                    const check = await licenseValidator.checkLicenseValidity(licenseKey);
                    if (!check.valid) {
                        // Licença expirada ou inválida - mostrar janela de ativação
                        console.log('Licença inválida detectada:', check.reason);
                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.hide();
                        }
                        createLicenseWindow();
                    }
                } else {
                    // Sem licença válida
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.hide();
                    }
                    createLicenseWindow();
                }
            } catch (error) {
                console.error('Erro na verificação periódica de licença:', error);
                // Em caso de erro de conexão, não bloquear o app imediatamente
                // Mas pode mostrar aviso após algumas tentativas falhadas
            }
        }, 30 * 60 * 1000); // 30 minutos
    }

    // Limpeza automática de cache
    setInterval(cleanupCache, 30 * 60 * 1000);
    setTimeout(cleanupCache, 5 * 60 * 1000);

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow();
        }
    });

    // Cleanup on quit
    app.on('will-quit', () => {
        if (stopLicenseListener) {
            stopLicenseListener();
        }
    });
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// ==================== IPC Handlers ====================

// Controle da janela
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
    if (mainWindow?.isMaximized()) {
        mainWindow.unmaximize();
    } else {
        mainWindow?.maximize();
    }
});
ipcMain.handle('window:close', () => mainWindow?.close());

// Gerenciamento de contas
ipcMain.handle('accounts:get', () => loadJSON(accountsFile, []));
ipcMain.handle('accounts:save', (_, accounts) => saveJSON(accountsFile, accounts));
ipcMain.handle('accounts:add', (_, account) => {
    const accounts = loadJSON(accountsFile, []);
    account.id = Date.now().toString();
    account.createdAt = new Date().toISOString();
    accounts.push(account);
    saveJSON(accountsFile, accounts);
    return account;
});
ipcMain.handle('accounts:remove', (_, accountId) => {
    let accounts = loadJSON(accountsFile, []);
    accounts = accounts.filter(a => a.id !== accountId);
    saveJSON(accountsFile, accounts);
    return true;
});
ipcMain.handle('accounts:update', (_, accountId, updates) => {
    const accounts = loadJSON(accountsFile, []);
    const index = accounts.findIndex(a => a.id === accountId);
    if (index !== -1) {
        accounts[index] = { ...accounts[index], ...updates };
        saveJSON(accountsFile, accounts);
        return accounts[index];
    }
    return null;
});

// Configurações
// Configurações
const HARDCODED_SETTINGS = {
    serverUrl: 'https://tradutormilmontanhas.squareweb.app',
    apiKey: '', // Chave fica no servidor
    translationProvider: 'gemini',
    theme: 'dark',
    autoTranslate: true,
    showPreview: true
};

ipcMain.handle('settings:get', () => {
    // Carregar preferências do usuário (apenas toggles se necessário, mas por enquanto forçando tudo)
    const userSettings = loadJSON(settingsFile, {});

    // Mesclar: Forçar URL e Provider, permitir usuário mudar apenas preferências locais se implementarmos UI para isso futuramente
    return {
        ...HARDCODED_SETTINGS,
        // Manter apenas preferências de UI se existirem no arquivo salvo
        autoTranslate: userSettings.autoTranslate !== undefined ? userSettings.autoTranslate : HARDCODED_SETTINGS.autoTranslate,
        showPreview: userSettings.showPreview !== undefined ? userSettings.showPreview : HARDCODED_SETTINGS.showPreview
    };
});
ipcMain.handle('settings:save', (_, settings) => saveJSON(settingsFile, settings));

// Logs
ipcMain.handle('logs:get', () => loadJSON(logsFile, []));
ipcMain.handle('logs:add', (_, log) => {
    const logs = loadJSON(logsFile, []);
    log.timestamp = new Date().toISOString();
    logs.unshift(log);
    if (logs.length > 500) logs.length = 500;
    saveJSON(logsFile, logs);
    return log;
});
ipcMain.handle('logs:clear', () => saveJSON(logsFile, []));

// Obter scripts de injeção
ipcMain.handle('inject:getScript', (_, platform) => {
    try {
        const scriptPath = path.join(__dirname, 'src', 'inject', `${platform}.js`);
        if (fs.existsSync(scriptPath)) {
            return fs.readFileSync(scriptPath, 'utf8');
        }
    } catch (e) {
        console.error(`Erro ao carregar script ${platform}:`, e);
    }
    return null;
});

// Obter caminho do userData
ipcMain.handle('app:getUserDataPath', () => userDataPath);

// Limpar cache de uma partição específica
ipcMain.handle('session:clearCache', async (_, partition) => {
    try {
        const ses = session.fromPartition(partition);
        await ses.clearCache();
        return true;
    } catch (e) {
        console.error('Erro ao limpar cache:', e);
        return false;
    }
});

// Tradução via servidor externo
ipcMain.handle('translate', async (_, { text, from, to, serverUrl, provider }) => {
    try {
        const response = await fetch(`${serverUrl}/translate`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text, from, to, provider })
        });

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();
        return { success: true, translated: data.translated };
    } catch (error) {
        console.error('Erro na tradução:', error.message);
        return { success: false, error: error.message };
    }
});

// Helper para obter MAC (mesma lógica do validator)
function getMacAddress() {
    const os = require('os');
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
                return iface.mac.replace(/:/g, '').toUpperCase();
            }
        }
    }
    return null;
}

// ==================== Robot Handler ====================
// Abrir o robô (dashboard.py)
ipcMain.handle('robot:open', async () => {
    try {
        // Determine path to robot executable
        let robotExe = path.join(__dirname, 'robot', 'dist', 'dashboard.exe');

        // Handle ASAR Unpacked path (Critical for execution in packaged app)
        if (app.isPackaged) {
            robotExe = robotExe.replace('app.asar', 'app.asar.unpacked');
        }

        const pythonScript = path.join(__dirname, 'robot', 'dashboard.py');
        const mac = getMacAddress();

        let executable;
        let args = [];

        if (fs.existsSync(robotExe)) {
            console.log('Iniciando robô (Executável):', robotExe);
            executable = robotExe;
            if (mac) {
                console.log('Passando MAC forçado para o robô:', mac);
                args.push('--mac', mac);
            }
        } else {
            console.log('Iniciando robô (Python Script):', pythonScript);
            executable = 'python';
            args.push(pythonScript);
            if (mac) {
                console.log('Passando MAC forçado para o robô:', mac);
                args.push('--mac', mac);
            }
        }

        const pythonProcess = spawn(executable, args, {
            cwd: path.dirname(executable), // Ensure CWD is correct for the executable
            stdio: 'inherit',
            windowsHide: false
        });

        pythonProcess.on('error', (err) => {
            console.error('Falha ao iniciar o robô:', err);
        });

        pythonProcess.on('close', (code) => {
            console.log(`Robô encerrado com código ${code}`);
        });

        return { success: true };
    } catch (e) {
        console.error('Erro ao abrir robô:', e);
        return { success: false, error: e.message };
    }
});

// ==================== License Handlers ====================

// Validar chave de licença
ipcMain.handle('license:validate', async (_, licenseKey) => {
    const validation = await licenseValidator.validateLicense(licenseKey);

    if (validation.valid) {
        // Garantir que o diretório existe
        if (!fs.existsSync(licenseDir)) {
            try {
                fs.mkdirSync(licenseDir, { recursive: true });
            } catch (e) {
                console.error('Erro ao criar diretório de licença:', e);
                return { valid: false, reason: 'Erro ao criar diretório de licença' };
            }
        }

        // Salvar licença válida no arquivo licenca.key
        try {
            // Salvar apenas a chave no arquivo (formato simples)
            fs.writeFileSync(licenseFile, licenseKey, 'utf8');

            // Iniciar listener em tempo real
            startLicenseListener(licenseKey);
        } catch (e) {
            console.error('Erro ao salvar licença:', e);
            return { valid: false, reason: 'Erro ao salvar arquivo de licença' };
        }

        // Obter informações do cliente
        const clientInfo = await licenseValidator.getClientInfo(licenseKey);

        return {
            valid: true,
            license: validation.license,
            client: clientInfo
        };
    }

    return validation;
});

// Verificar status da licença atual
ipcMain.handle('license:check', async () => {
    const result = await checkLicense();

    // Adicionar a chave da licença ao resultado se disponível
    if (!result.valid && result.licenseKey) {
        return result;
    }

    // Se válida, tentar ler a chave do arquivo
    if (result.valid) {
        try {
            if (fs.existsSync(licenseFile)) {
                const fileContent = fs.readFileSync(licenseFile, 'utf8').trim();
                try {
                    const licenseData = JSON.parse(fileContent);
                    result.licenseKey = licenseData.key || licenseData.licenseKey || licenseData;
                } catch {
                    result.licenseKey = fileContent;
                }
            }
        } catch (e) {
            console.error('Erro ao ler chave da licença:', e);
        }
    }

    return result;
});

// Obter MAC address
ipcMain.handle('license:getMac', () => {
    return licenseValidator.getMacAddress();
});

// Fechar janela de licença e mostrar principal
ipcMain.handle('license:activated', async () => {
    if (licenseWindow) {
        licenseWindow.close();
        licenseWindow = null;
    }

    // Verificar novamente antes de mostrar
    const licenseCheck = await checkLicense();
    if (licenseCheck.valid && mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
        mainWindow.focus();
    } else {
        // Se ainda não estiver válida, mostrar janela de ativação novamente
        createLicenseWindow();
    }
});
