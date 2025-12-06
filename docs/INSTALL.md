# 📦 Multi WebView Translator - Guia de Instalação

## Pré-requisitos

- **Node.js** 18+ (recomendado: 20 LTS)
- **npm** ou **yarn**
- **API Key** do Gemini Pro ou DeepL

## Instalação Rápida

### 1. Clonar/Baixar o Projeto

```bash
cd c:\Users\carlo\Desktop\electron-app
```

### 2. Instalar Dependências do Electron

```bash
npm install
```

### 3. Instalar Dependências do Servidor

```bash
cd server
npm install
cd ..
```

### 4. Configurar API Keys

Escolha um método:

#### Opção A: Arquivo .env (Servidor Local)
Crie um arquivo `server/.env`:
```env
GEMINI_API_KEY=sua_chave_aqui
DEEPL_API_KEY=sua_chave_aqui
PORT=3000
```

#### Opção B: Variáveis de Ambiente (Windows)
```powershell
$env:GEMINI_API_KEY="sua_chave_aqui"
$env:DEEPL_API_KEY="sua_chave_aqui"
```

### 5. Iniciar o Servidor de Tradução

```bash
cd server
npm start
```

O servidor iniciará em `http://localhost:3000`

### 6. Iniciar o Aplicativo Electron

Em outro terminal:
```bash
npm start
```

## 🔑 Obtendo API Keys

### Gemini Pro (Google AI)

1. Acesse [Google AI Studio](https://aistudio.google.com/)
2. Faça login com sua conta Google
3. Clique em "Get API Key"
4. Crie uma nova chave ou use uma existente
5. Copie a chave (começa com `AI...`)

### DeepL

1. Acesse [DeepL API](https://www.deepl.com/pro-api)
2. Crie uma conta (plano Free disponível)
3. Vá em "Account" → "API Keys"
4. Copie sua chave (termina com `:fx` se for gratuita)

## ⚙️ Configuração no App

1. Abra o aplicativo
2. Clique em "Config" na sidebar
3. Preencha:
   - **URL do Servidor**: `http://localhost:3000` (ou URL do servidor hospedado)
   - **API Key**: Sua chave Gemini ou DeepL
   - **Provedor**: Selecione Gemini ou DeepL
4. Clique em "Salvar Configurações"
5. Teste a conexão clicando em "Testar Conexão"

## 🚀 Uso

### Adicionar Conta

1. Clique em "Adicionar" na sidebar
2. Escolha WhatsApp ou Telegram
3. Escaneie o QR Code ou faça login
4. A tradução será ativada automaticamente

### Recursos

- **Mensagens Recebidas (PT)**: Exibe balão com tradução em chinês
- **Mensagens Enviadas (ZH)**: Preview da tradução antes de enviar
- **Enter**: Envia a mensagem traduzida para português

## 🧹 Manutenção

### Limpar Caches
```bash
npm run clean
```

### Build para Produção
```bash
npm run build
```

## 📁 Estrutura de Arquivos

```
electron-app/
├── main.js              # Processo principal Electron
├── preload.js           # Bridge de segurança
├── package.json         # Dependências do Electron
├── src/
│   ├── index.html       # Interface principal
│   ├── styles/
│   │   └── main.css     # Estilos glassmorphism
│   ├── js/
│   │   ├── renderer.js  # Lógica da UI
│   │   ├── accounts.js  # Gerenciamento de contas
│   │   └── webview-manager.js
│   └── inject/
│       ├── whatsapp.js  # Script injetado no WhatsApp
│       └── telegram.js  # Script injetado no Telegram
├── server/
│   ├── index.js         # Servidor Express
│   ├── cache.js         # Sistema de cache
│   ├── package.json     # Dependências do servidor
│   └── squarecloud.app  # Config SquareCloud
├── scripts/
│   └── clean.js         # Script de limpeza
└── docs/
    ├── INSTALL.md       # Este arquivo
    └── DEPLOY.md        # Guia de deploy
```

## ❓ Solução de Problemas

### "Cannot connect to server"
- Verifique se o servidor está rodando
- Confirme a URL nas configurações
- Verifique firewall/antivírus

### "Translation failed"
- Verifique sua API key
- Confirme o provedor selecionado
- Verifique limites de uso da API

### WebView não carrega
- Verifique conexão com internet
- Limpe o cache da sessão
- Remova e adicione a conta novamente

## 📞 Suporte

Para problemas ou sugestões, abra uma issue no repositório.
