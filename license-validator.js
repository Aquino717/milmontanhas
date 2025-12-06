/**
 * License Validator - Sistema de Verificação de Licenças
 * Integração com Firebase Realtime Database
 * 
 * IMPORTANTE: Configure as regras de segurança no Firebase Console:
 * 
 * {
 *   "rules": {
 *     "licenses": {
 *       ".read": true,
 *       "$licenseKey": {
 *         ".write": false,
 *         "mac_autorizado": {
 *           ".write": true
 *         }
 *       }
 *     },
 *     "users": {
 *       ".read": true
 *     }
 *   }
 * }
 * 
 * Isso permite:
 * - Leitura de todas as licenças e usuários
 * - Atualização apenas do campo mac_autorizado das licenças
 * - Bloqueia outras escritas para segurança
 */

const https = require('https');
const os = require('os');

// Configuração do Firebase (mesma do painel admin)
const FIREBASE_CONFIG = {
    databaseURL: 'https://milmotanhas-default-rtdb.firebaseio.com',
    apiKey: 'AIzaSyCyftJ8xOm_eeXSpwU2eerHRGufbPaiTFo'
};

/**
 * Obtém o MAC address da máquina
 */
function getMacAddress() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
        for (const iface of interfaces[name]) {
            // Ignora endereços internos e não-MAC
            if (!iface.internal && iface.mac && iface.mac !== '00:00:00:00:00:00') {
                return iface.mac.replace(/:/g, '').toUpperCase();
            }
        }
    }
    return null;
}

// Cache do token de autenticação
let authToken = null;
let tokenExpiry = null;

/**
 * Obtém token de autenticação anônima do Firebase
 * Usa a API REST do Firebase Authentication
 */
async function getAuthToken() {
    // Se já temos um token válido, retornar
    if (authToken && tokenExpiry && Date.now() < tokenExpiry) {
        return authToken;
    }

    return new Promise((resolve, reject) => {
        // Firebase Authentication REST API - Sign in anônimo
        const url = `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${FIREBASE_CONFIG.apiKey}`;
        const urlObj = new URL(url);

        const options = {
            hostname: urlObj.hostname,
            path: urlObj.pathname + urlObj.search,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            }
        };

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', (chunk) => { body += chunk; });
            res.on('end', () => {
                try {
                    const parsed = JSON.parse(body);
                    if (res.statusCode >= 200 && res.statusCode < 300) {
                        authToken = parsed.idToken;
                        // Token expira em 1 hora, renovar 5 minutos antes
                        tokenExpiry = Date.now() + (55 * 60 * 1000);
                        resolve(authToken);
                    } else {
                        // Se der erro, tentar sem autenticação (pode funcionar se as regras permitirem)
                        console.warn('Erro ao obter token de autenticação:', parsed.error?.message || body);
                        resolve(null); // Tentar sem token
                    }
                } catch (e) {
                    console.warn('Erro ao parsear resposta de autenticação:', e.message);
                    resolve(null); // Tentar sem token
                }
            });
        });

        req.on('error', (error) => {
            console.warn('Erro na requisição de autenticação:', error.message);
            resolve(null); // Tentar sem token em caso de erro de rede
        });

        // Para autenticação anônima, não precisa enviar dados
        req.write(JSON.stringify({ returnSecureToken: true }));
        req.end();
    });
}

/**
 * Faz requisição ao Firebase Realtime Database
 * Usa autenticação anônima para acessar os dados
 */
async function firebaseRequest(path, method = 'GET', data = null) {
    try {
        // Tentar obter token de autenticação
        let token = null;
        try {
            token = await getAuthToken();
        } catch (e) {
            console.warn('Não foi possível obter token de autenticação, tentando sem token:', e.message);
        }

        return new Promise((resolve, reject) => {
            // Firebase Realtime Database REST API
            let url = `${FIREBASE_CONFIG.databaseURL}/${path}.json`;

            // Adicionar token de autenticação se disponível
            if (token) {
                url += `?auth=${token}`;
            }

            const urlObj = new URL(url);

            const options = {
                hostname: urlObj.hostname,
                path: urlObj.pathname + urlObj.search,
                method: method,
                headers: {
                    'Content-Type': 'application/json'
                }
            };

            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', (chunk) => { body += chunk; });
                res.on('end', () => {
                    try {
                        const parsed = body ? JSON.parse(body) : null;
                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(parsed);
                        } else {
                            // Firebase pode retornar null para recursos não encontrados
                            if (res.statusCode === 404 || parsed === null) {
                                resolve(null);
                            } else if (res.statusCode === 401) {
                                // Token inválido ou expirado, limpar cache e tentar novamente
                                authToken = null;
                                tokenExpiry = null;
                                reject(new Error(`HTTP 401: Permission denied. Verifique as regras de segurança do Firebase.`));
                            } else {
                                reject(new Error(`HTTP ${res.statusCode}: ${parsed?.error || body}`));
                            }
                        }
                    } catch (e) {
                        // Se não conseguir fazer parse mas status é 200, pode ser string vazia
                        if (res.statusCode === 200 && !body) {
                            resolve(null);
                        } else {
                            reject(new Error(`Parse error: ${e.message}`));
                        }
                    }
                });
            });

            req.on('error', reject);

            if (data && (method === 'PUT' || method === 'PATCH' || method === 'POST')) {
                req.write(JSON.stringify(data));
            }

            req.end();
        });
    } catch (error) {
        throw error;
    }
}

/**
 * Calcula o status da licença
 */
function calculateLicenseStatus(license) {
    if (!license) return { valid: false, reason: 'Licença não encontrada' };

    if (license.status === 'INATIVA') {
        return { valid: false, reason: 'Licença inativa' };
    }

    if (license.validade === 'Permanente') {
        return { valid: true, reason: 'Licença permanente' };
    }

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let expiryDate;
    try {
        expiryDate = new Date(license.validade);
        expiryDate.setHours(0, 0, 0, 0);
    } catch (e) {
        return { valid: false, reason: 'Data de validade inválida' };
    }

    if (expiryDate < today) {
        return { valid: false, reason: 'Licença expirada' };
    }

    return { valid: true, reason: 'Licença válida' };
}

/**
 * Valida uma chave de licença
 */
async function validateLicense(licenseKey) {
    try {
        // Buscar licença no Firebase
        const license = await firebaseRequest(`licenses/${licenseKey}`);

        if (!license) {
            return {
                valid: false,
                reason: 'Chave de licença não encontrada',
                license: null
            };
        }

        // Verificar status
        const status = calculateLicenseStatus(license);

        if (!status.valid) {
            return {
                valid: false,
                reason: status.reason,
                license: license
            };
        }

        // Verificar MAC address - OBRIGATÓRIO que o MAC autorizado condiza com a máquina
        const macAddress = getMacAddress();

        if (!macAddress) {
            return {
                valid: false,
                reason: 'Não foi possível obter o endereço MAC da máquina',
                license: license
            };
        }

        if (license.mac_autorizado) {
            // Se já tem MAC autorizado, DEVE ser o mesmo da máquina atual
            if (license.mac_autorizado !== macAddress) {
                return {
                    valid: false,
                    reason: `Esta licença está vinculada a outro dispositivo.\n\nMAC Autorizado: ${license.mac_autorizado}\nMAC Atual: ${macAddress}\n\nEntre em contato com o administrador para transferir a licença para este dispositivo.`,
                    license: license
                };
            }
        } else {
            // Primeira vez usando - tentar autorizar este MAC automaticamente
            // Nota: Isso requer permissão de escrita no Firebase
            // Configure as regras de segurança no Firebase Console para permitir atualização de mac_autorizado
            try {
                // Usar PUT para atualizar apenas o campo mac_autorizado
                const currentLicense = await firebaseRequest(`licenses/${licenseKey}`);
                if (currentLicense) {
                    await firebaseRequest(`licenses/${licenseKey}`, 'PUT', {
                        ...currentLicense,
                        mac_autorizado: macAddress
                    });
                    // Atualizar o objeto license local
                    license.mac_autorizado = macAddress;
                }
            } catch (e) {
                console.error('Erro ao autorizar MAC:', e);
                // Se não conseguir salvar automaticamente, ainda permite usar
                // mas o admin deve autorizar manualmente pelo painel
                // Para maior segurança, você pode descomentar a linha abaixo para bloquear:
                // return { valid: false, reason: 'MAC não autorizado. Entre em contato com o administrador.', license: license };
            }
        }

        return {
            valid: true,
            reason: 'Licença válida',
            license: {
                ...license,
                mac_autorizado: macAddress
            }
        };
    } catch (error) {
        console.error('Erro ao validar licença:', error);
        return {
            valid: false,
            reason: `Erro ao conectar com o servidor: ${error.message}`,
            license: null
        };
    }
}

/**
 * Verifica se a licença ainda está válida (verificação periódica)
 */
async function checkLicenseValidity(licenseKey) {
    try {
        const license = await firebaseRequest(`licenses/${licenseKey}`);
        return calculateLicenseStatus(license);
    } catch (error) {
        console.error('Erro ao verificar validade:', error);
        return { valid: false, reason: 'Erro ao verificar validade' };
    }
}

/**
 * Obtém informações do cliente associado à licença
 */
async function getClientInfo(licenseKey) {
    try {
        const license = await firebaseRequest(`licenses/${licenseKey}`);
        if (!license || !license.ownerId) {
            return null;
        }

        const client = await firebaseRequest(`users/${license.ownerId}`);
        return client;
    } catch (error) {
        console.error('Erro ao obter informações do cliente:', error);
        return null;
    }
}

/**
 * Escuta alterações na licença em tempo real (Streaming)
 */
function listenToLicenseChanges(licenseKey, callback) {
    let req = null;
    let retryTimer = null;
    let aborter = new AbortController();

    const connect = async () => {
        try {
            // Tentar obter token
            let token = null;
            try {
                token = await getAuthToken();
            } catch (e) {
                console.warn('Erro ao obter token para streaming:', e.message);
            }

            let url = `${FIREBASE_CONFIG.databaseURL}/licenses/${licenseKey}.json`;
            if (token) url += `?auth=${token}`;

            const urlObj = new URL(url);

            const options = {
                hostname: urlObj.hostname,
                path: urlObj.pathname + urlObj.search,
                headers: {
                    'Accept': 'text/event-stream'
                },
                signal: aborter.signal
            };

            req = https.request(options, (res) => {
                res.on('data', (chunk) => {
                    const parts = chunk.toString().split('\n');
                    for (const part of parts) {
                        if (part.startsWith('data: ')) {
                            try {
                                const dataStr = part.substring(6).trim();
                                if (!dataStr) continue;

                                const data = JSON.parse(dataStr);
                                // Firebase envia 'put' ou 'patch' events
                                // data.path é o caminho relativo alterado
                                // data.data é o novo valor

                                // Se recebermos dados, notificar
                                if (data) {
                                    callback(data);
                                }
                            } catch (e) {
                                // Ignorar erros de parse parciais
                            }
                        } else if (part.startsWith('event: keep-alive')) {
                            // Heartbeat, ignorar
                        } else if (part.startsWith('event: cancel')) {
                            // Cancelamento (ex: permissão negada)
                            console.warn('Stream cancelado pelo servidor');
                            res.destroy(); // Vai acionar 'close' e reconectar
                        }
                    }
                });

                res.on('end', () => {
                    // Conexão fechada, reconectar
                    if (!aborter.signal.aborted) {
                        retryTimer = setTimeout(connect, 5000);
                    }
                });

                res.on('error', (err) => {
                    if (!aborter.signal.aborted) {
                        console.warn('Erro no stream:', err.message);
                        retryTimer = setTimeout(connect, 5000);
                    }
                });
            });

            req.on('error', (err) => {
                if (!aborter.signal.aborted) {
                    // console.warn('Erro na requisição stream:', err.message);
                    retryTimer = setTimeout(connect, 5000);
                }
            });

            req.end();

        } catch (error) {
            console.error('Erro ao iniciar stream:', error);
            if (!aborter.signal.aborted) {
                retryTimer = setTimeout(connect, 10000);
            }
        }
    };

    connect();

    // Retornar função para parar de escutar
    return () => {
        aborter.abort();
        if (req) {
            try { req.destroy(); } catch (e) { }
        }
        if (retryTimer) clearTimeout(retryTimer);
    };
}

module.exports = {
    validateLicense,
    checkLicenseValidity,
    getClientInfo,
    getMacAddress,
    listenToLicenseChanges
};
