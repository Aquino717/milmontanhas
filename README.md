# Multi WebView Translator

Desktop application for real-time translation of WhatsApp and Telegram messages using Electron.js.

## ✨ Features

- **Multi-WebView**: Multiple isolated WhatsApp and Telegram accounts
- **Real-time Translation**: Portuguese ↔ Chinese translation
- **Translation Preview**: See translation before sending
- **Anti-loop Protection**: Never translates already translated messages
- **Glassmorphism UI**: Modern, elegant interface (white + purple theme)
- **External Backend**: All heavy processing runs on remote server
- **Session Persistence**: Sessions are saved locally
- **Low Storage**: Minimal footprint on your computer

## 🚀 Quick Start

### 1. Install Dependencies

```bash
npm install
cd server && npm install && cd ..
```

### 2. Configure API Key

Get a free API key from:
- [Google AI Studio](https://aistudio.google.com/) (Gemini)
- [DeepL API](https://www.deepl.com/pro-api)

### 3. Start Server

```bash
cd server
GEMINI_API_KEY=your_key npm start
```

### 4. Start App

```bash
npm start
```

## 📖 Documentation

- [Installation Guide](docs/INSTALL.md)
- [Deployment Guide](docs/DEPLOY.md)

## 🛠️ Tech Stack

- **Electron** - Desktop framework
- **Node.js + Express** - Backend server
- **Gemini Pro / DeepL** - Translation APIs
- **Pure HTML/CSS/JS** - Minimal frontend

## 📁 Project Structure

```
electron-app/
├── main.js              # Electron main process
├── preload.js           # Security bridge
├── src/                 # Frontend
│   ├── index.html
│   ├── styles/
│   ├── js/
│   └── inject/          # WebView injection scripts
├── server/              # Translation backend
└── docs/                # Documentation
```

## 🧹 Cleanup

Remove temporary files:

```bash
npm run clean
```

## 📝 License

MIT
