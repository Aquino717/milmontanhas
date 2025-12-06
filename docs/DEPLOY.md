# 🚀 Deploy do Servidor de Tradução

Este guia explica como hospedar o servidor de tradução em diferentes plataformas.

---

## SquareCloud (Recomendado)

### Vantagens
- Plano gratuito disponível
- Fácil configuração
- Suporte a Node.js
- Auto-restart

### Passo a Passo

1. **Criar Conta**
   - Acesse [squarecloud.app](https://squarecloud.app)
   - Crie uma conta gratuita

2. **Preparar o Servidor**
   ```bash
   cd server
   npm install
   ```

3. **Criar Arquivo ZIP**
   
   Comprima a pasta `server/` contendo:
   - `index.js`
   - `cache.js`
   - `package.json`
   - `squarecloud.app`
   - `node_modules/` (opcional, será instalado automaticamente)

4. **Upload**
   - No painel SquareCloud, clique em "Add App"
   - Selecione o arquivo ZIP
   - Aguarde o deploy

5. **Configurar Variáveis de Ambiente**
   - No painel da aplicação, vá em "Variables"
   - Adicione:
     ```
     GEMINI_API_KEY=sua_chave
     DEEPL_API_KEY=sua_chave
     ```

6. **Obter URL**
   - A URL será algo como: `https://seu-app.squarecloud.app`
   - Use esta URL nas configurações do Electron

---

## Fly.io

### Vantagens
- Plano gratuito generoso
- Deploy via CLI
- Ótima performance

### Passo a Passo

1. **Instalar CLI**
   ```powershell
   iwr https://fly.io/install.ps1 -useb | iex
   ```

2. **Login**
   ```bash
   fly auth login
   ```

3. **Criar Aplicação**
   ```bash
   cd server
   fly launch
   ```

4. **Configurar Variáveis**
   ```bash
   fly secrets set GEMINI_API_KEY=sua_chave
   fly secrets set DEEPL_API_KEY=sua_chave
   ```

5. **Deploy**
   ```bash
   fly deploy
   ```

6. **Obter URL**
   ```bash
   fly status
   ```
   URL: `https://seu-app.fly.dev`

---

## Vercel (Serverless)

### Nota
Vercel funciona com funções serverless. Requer adaptação do código.

### Passo a Passo

1. **Instalar Vercel CLI**
   ```bash
   npm i -g vercel
   ```

2. **Criar `vercel.json`**
   ```json
   {
     "version": 2,
     "builds": [
       {
         "src": "index.js",
         "use": "@vercel/node"
       }
     ],
     "routes": [
       {
         "src": "/(.*)",
         "dest": "/index.js"
       }
     ]
   }
   ```

3. **Deploy**
   ```bash
   cd server
   vercel
   ```

4. **Configurar Variáveis**
   - No dashboard Vercel: Settings → Environment Variables
   - Adicione suas API keys

---

## Railway

### Vantagens
- Interface simples
- Suporte a Node.js nativo
- Plano gratuito com $5 de crédito/mês

### Passo a Passo

1. **Criar Conta**
   - Acesse [railway.app](https://railway.app)

2. **Novo Projeto**
   - Clique em "New Project"
   - Selecione "Deploy from GitHub" ou "Empty Project"

3. **Se usando GitHub**
   - Conecte seu repositório
   - Configure root directory como `/server`

4. **Se upload manual**
   - Use Railway CLI:
     ```bash
     npm i -g @railway/cli
     railway login
     railway init
     railway up
     ```

5. **Variáveis de Ambiente**
   - No painel: Variables tab
   - Adicione suas API keys

---

## Render

### Passo a Passo

1. **Criar Conta**
   - Acesse [render.com](https://render.com)

2. **Novo Web Service**
   - Dashboard → New → Web Service

3. **Configurar**
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `node index.js`
   - Root Directory: `server`

4. **Variáveis de Ambiente**
   - Na aba "Environment"
   - Adicione suas API keys

---

## VPS Próprio (DigitalOcean, AWS, etc.)

### Com PM2

1. **Instalar Node.js**
   ```bash
   curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
   sudo apt-get install -y nodejs
   ```

2. **Instalar PM2**
   ```bash
   npm install -g pm2
   ```

3. **Upload do Servidor**
   ```bash
   scp -r server/ user@seu-servidor:/opt/translation-server/
   ```

4. **Iniciar**
   ```bash
   cd /opt/translation-server
   npm install
   GEMINI_API_KEY=sua_chave pm2 start index.js --name translation
   pm2 save
   pm2 startup
   ```

5. **Nginx Reverse Proxy (Opcional)**
   ```nginx
   server {
       listen 80;
       server_name seu-dominio.com;
       
       location / {
           proxy_pass http://localhost:3000;
           proxy_http_version 1.1;
           proxy_set_header Upgrade $http_upgrade;
           proxy_set_header Connection 'upgrade';
           proxy_set_header Host $host;
           proxy_cache_bypass $http_upgrade;
       }
   }
   ```

---

## 🔒 Segurança

### Recomendações

1. **Use HTTPS**
   - Todas as plataformas acima fornecem HTTPS gratuito
   - Para VPS, use Certbot: `sudo certbot --nginx`

2. **Rate Limiting**
   - Já implementado no servidor (100 req/min)
   - Ajuste conforme necessário

3. **API Key no Electron**
   - A API key é salva localmente no computador do usuário
   - Não é exposta publicamente

4. **CORS**
   - O servidor aceita requisições de qualquer origem
   - Para produção, considere restringir

---

## 📊 Monitoramento

### SquareCloud
- Dashboard integrado com logs e métricas

### Fly.io
```bash
fly logs
fly status
```

### PM2
```bash
pm2 monit
pm2 logs translation
```

---

## 💡 Dicas

1. **Cache**
   - O servidor cacheia traduções por 24h
   - Reduz custos de API significativamente

2. **Limites**
   - Gemini: 60 req/min (gratuito)
   - DeepL: 500k caracteres/mês (gratuito)

3. **Fallback**
   - Considere configurar múltiplos provedores
   - Se um falhar, use outro

4. **Logs**
   - Monitore `/health` regularmente
   - Verifique `/stats` para hit rate do cache
