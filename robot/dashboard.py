# dashboard.py - VERSÃO FINAL COM TODAS AS CORREÇÕES E FUNCIONALIDADES
# -*- coding: utf-8 -*-

import sys
import argparse
import threading
import asyncio
import queue
import os
import glob
from datetime import datetime
import json
import random

import firebase_admin
from firebase_admin import db

from PyQt6.QtWidgets import (
    QApplication, QMainWindow, QWidget, QHBoxLayout, QVBoxLayout, QPushButton,
    QLabel, QLineEdit, QFrame, QScrollArea, QProgressBar, QDialog,
    QMessageBox, QInputDialog, QTextEdit, QFormLayout, QSpinBox,
    QGraphicsDropShadowEffect, QTabWidget, QGridLayout,
    QMenu, QSplitter
)
from PyQt6.QtCore import (
    Qt, QObject, QThread, pyqtSignal, pyqtSlot, QPropertyAnimation, QEasingCurve,
    QTimer, pyqtProperty, QSequentialAnimationGroup, QUrl,
    QRectF, QSize
)
from PyQt6.QtGui import (
    QColor, QFont, QIcon, QPainter,
    QPixmap, QPainterPath, QDesktopServices
)
from PyQt6.QtSvg import QSvgRenderer

import backend
from backend import (
    DATA_DIR,
    NUMEROS_SUFFIX, ENVIADOS_SUFFIX, TEXTO_PREFIX,
    CONTAGEM_DIARIA_SUFFIX, LOG_SUFFIX, DEVICE_INFO_SUFFIX, API_INFO_SUFFIX,
    salvar_conteudo_arquivo, ler_conteudo_arquivo, ler_numeros_sessao, ler_contagem_diaria,
    get_session_filepath, log_session_activity, get_data_dir,
    ler_erros_sessao, ler_enviados_sessao
)

# ==============================================================================
# --- CONSTANTES DE ESTILO E CONFIGURAÇÃO ---
# ==============================================================================

COLOR_PRIMARY = "#6366F1"
COLOR_PRIMARY_HOVER = "#4F46E5"
COLOR_PRIMARY_LIGHT = "#EEF2FF"
COLOR_SECONDARY = "#8B5CF6"
COLOR_SUCCESS = "#10B981"
COLOR_DANGER = "#EF4444"
COLOR_DANGER_HOVER = "#DC2626"
COLOR_WARNING = "#F59E0B"
COLOR_BACKGROUND = "#F8FAFC"
COLOR_SURFACE = "#FFFFFF"
COLOR_SURFACE_DARK = "#1E293B"
COLOR_BORDER = "#E2E8F0"
COLOR_BORDER_LIGHT = "#F1F5F9"
COLOR_TEXT_PRIMARY = "#0F172A"
COLOR_TEXT_SECONDARY = "#475569"
COLOR_TEXT_MUTED = "#64748B"
COLOR_GRADIENT_BG = "qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #6366F1, stop:1 #8B5CF6)"
GRADIENT_PRIMARY = "qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #6366F1, stop:1 #8B5CF6)"
GRADIENT_DANGER = "qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #EF4444, stop:1 #F87171)"
GRADIENT_WARNING = "qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #F59E0B, stop:1 #FBBF24)"
GRADIENT_ACCENT = "qlineargradient(x1:0, y1:0, x2:1, y2:1, stop:0 #F43F5E, stop:1 #EC4899)"

STYLESHEET = f"""
QMainWindow, QDialog {{
    background: {COLOR_BACKGROUND};
    font-family: "Microsoft YaHei UI", "PingFang SC", sans-serif;
}}
QFrame#MainContent {{ background: {COLOR_BACKGROUND}; border: none; }}
QFrame#Sidebar {{ background: {COLOR_GRADIENT_BG}; border: none; }}
QWidget#scroll_widget {{ background: {COLOR_BACKGROUND}; }}
QFrame#SessionFrame {{
    background: {COLOR_SURFACE};
    border: 1px solid {COLOR_BORDER};
    border-radius: 16px;
}}
QFrame#EmptyStateFrame {{
    background: {COLOR_SURFACE};
    border: 2px dashed {COLOR_BORDER};
    border-radius: 20px;
}}
QLabel {{ color: {COLOR_TEXT_SECONDARY}; background: transparent; border: none; }}
QLineEdit, QSpinBox, QTextEdit {{
    background: {COLOR_SURFACE};
    border: 2px solid {COLOR_BORDER};
    border-radius: 10px;
    padding: 12px 16px;
    color: {COLOR_TEXT_PRIMARY};
}}
QLineEdit:focus, QSpinBox:focus, QTextEdit:focus {{
    border-color: {COLOR_PRIMARY};
}}
QProgressBar {{
    border: none;
    border-radius: 6px;
    background: {COLOR_BORDER_LIGHT};
    text-align: center;
    color: transparent;
    height: 8px;
}}
QProgressBar::chunk {{ background: {GRADIENT_PRIMARY}; border-radius: 6px; }}
QScrollArea {{ border: none; background: transparent; }}
QScrollBar:vertical {{ background: {COLOR_BORDER_LIGHT}; width: 12px; border-radius: 6px; margin: 0; }}
QScrollBar::handle:vertical {{ background: {COLOR_PRIMARY}; border-radius: 6px; min-height: 20px; }}
QMenu {{ background: {COLOR_SURFACE}; border: 1px solid {COLOR_BORDER}; border-radius: 12px; padding: 8px; }}
QMenu::item {{ 
    padding: 10px 18px; 
    border-radius: 8px; 
    margin: 2px; 
    color: {COLOR_TEXT_PRIMARY};
}}
QMenu::item:selected {{ background: {COLOR_PRIMARY_LIGHT}; color: {COLOR_PRIMARY}; }}
QSplitter::handle {{ background: {COLOR_BORDER}; width: 1px; }}

/* === DIALOG BUTTON STYLING (CRITICAL FIX) === */
QDialog QPushButton {{
    background-color: #E2E8F0; /* Grey background */
    color: #1E293B;            /* Slate-800 text */
    border: 1px solid #CBD5E1;
    border-radius: 6px;
    padding: 6px 15px;
    font-weight: 600;
    min-width: 60px;
}}
QDialog QPushButton:hover {{
    background-color: #CBD5E1; /* Slightly darker */
}}
QDialog QPushButton:pressed {{
    background-color: #94A3B8; /* Darker grey */
}}

/* Specific fix for MessageBox buttons which might be different */
QMessageBox QPushButton {{
    background-color: #E2E8F0;
    color: #1E293B;
    border: 1px solid #CBD5E1;
}}

/* Ensure the OK/Yes buttons (usually 'AcceptRole') stand out or default are good */
/* Note: We use grey for all to ensure visibility on white dialogs */
"""

STATUS_MAP = {
    "Idle": ("🟢 空闲", COLOR_SUCCESS), "Sending": ("🔵 发送中", COLOR_PRIMARY),
    "Pausing": ("🟡 暂停中", COLOR_WARNING), "Stopping...": ("🔴 正在停止...", COLOR_DANGER),
    "Login Failed": ("❌ 登录失败", COLOR_DANGER), "Restarting": ("🔄 正在重启", COLOR_WARNING),
    "Initializing": ("⚙️ 正在初始化", COLOR_TEXT_SECONDARY), "Stopped by user": ("⏹️ 用户已停止", COLOR_DANGER)
}

SVG_ICONS = {
    "support": f'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="{COLOR_PRIMARY}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"></path></svg>',
    "files": f'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="{COLOR_TEXT_PRIMARY}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline></svg>',
    "settings": f'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="{COLOR_TEXT_PRIMARY}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l-.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06-.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>',
    "remove": f'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="{COLOR_DANGER}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path><line x1="10" y1="11" x2="10" y2="17"></line><line x1="14" y1="11" x2="14" y2="17"></line></svg>',
    "search": f'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="{COLOR_TEXT_MUTED}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>',
    "menu": f'<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="{COLOR_TEXT_SECONDARY}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>'
}

# ==============================================================================
# --- FUNÇÕES UTILITÁRIAS DE UI ---
# ==============================================================================

def create_icon_from_svg(svg_data: str, size: int) -> QIcon:
    renderer = QSvgRenderer(svg_data.encode('utf-8'))
    pixmap = QPixmap(size, size)
    pixmap.fill(Qt.GlobalColor.transparent)
    painter = QPainter(pixmap)
    renderer.render(painter)
    painter.end()
    return QIcon(pixmap)

def create_shadow_effect(blur_radius=20, offset=(0, 4), color=QColor(0, 0, 0, 30)):
    shadow = QGraphicsDropShadowEffect()
    shadow.setBlurRadius(blur_radius)
    shadow.setOffset(offset[0], offset[1])
    shadow.setColor(color)
    return shadow

# ==============================================================================
# --- CLASSES DE WIDGETS PERSONALIZADOS ---
# ==============================================================================

class AnimatedLogoLabel(QLabel):
    def __init__(self, parent=None):
        super().__init__("千山之上", parent)
        self.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.setStyleSheet(f"""
            font-family: 'Microsoft YaHei UI', sans-serif;
            font-size: 28pt;
            font-weight: 900;
            color: white;
            letter-spacing: 1px;
        """)
        shadow = create_shadow_effect(blur_radius=10, offset=(0, 2), color=QColor(0,0,0,80))
        self.setGraphicsEffect(shadow)

class ModernButton(QPushButton):
    def __init__(self, text, style_type="primary", parent=None, icon=None):
        super().__init__(text, parent)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        if icon:
            self.setIcon(icon)
            self.setIconSize(QSize(16, 16))
        
        styles = {
            "primary": f"background: {GRADIENT_PRIMARY}; color: white; border: none;",
            "secondary": f"background: rgba(255, 255, 255, 0.9); color: {COLOR_TEXT_PRIMARY}; border: 1px solid rgba(255, 255, 255, 0.5);"
        }
        hover_styles = {
            "primary": f"background: {COLOR_PRIMARY_HOVER};",
            "secondary": "background: white;"
        }
        
        base_style = f"border-radius: 10px; padding: 12px 20px; font-weight: 700; font-size: 13px;"
        style = styles.get(style_type, styles["primary"])
        hover_style = hover_styles.get(style_type, "")

        self.setStyleSheet(f"""
            QPushButton {{ {style} {base_style} }} 
            QPushButton:hover {{ {hover_style} }} 
            QPushButton:disabled {{ background: {COLOR_BORDER}; color: {COLOR_TEXT_MUTED}; border: none; }}
        """)

# --- Estilo Genérico para Botões (Conserta botões brancos em diálogos) ---
STYLE_GENERIC_BUTTON = f"""
    QPushButton {{
        background-color: #E2E8F0;
        border: 1px solid #CBD5E1;
        border-radius: 6px;
        padding: 6px 12px;
        color: #0F172A;
        font-family: "Microsoft YaHei UI", sans-serif;
        font-size: 12px;
    }}
    QPushButton:hover {{
        background-color: #CBD5E1;
    }}
    QPushButton:pressed {{
        background-color: #94A3B8;
    }}
"""


class InfoCard(QFrame):
    def __init__(self, icon_char, title_text, value_text, tooltip="", parent=None):
        super().__init__(parent)
        self.setContentsMargins(0, 0, 0, 0)
        self.setMinimumHeight(75)
        if tooltip: self.setToolTip(tooltip)

        self.setStyleSheet(f"background: rgba(255,255,255,0.1); border-radius: 12px;")

        main_layout = QHBoxLayout(self)
        main_layout.setContentsMargins(14, 12, 14, 12)
        main_layout.setSpacing(12)
        
        icon_bg = QFrame()
        icon_bg.setFixedSize(42, 42)
        icon_bg.setStyleSheet(f"background: rgba(255,255,255,0.2); border-radius: 21px;")
        icon_layout = QVBoxLayout(icon_bg)
        icon_layout.setAlignment(Qt.AlignmentFlag.AlignCenter)
        
        self.icon_label = QLabel(icon_char)
        self.icon_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.icon_label.setStyleSheet("color: white; font-size: 18px; font-weight: bold; background: transparent;")
        icon_layout.addWidget(self.icon_label)
        
        text_layout = QVBoxLayout()
        text_layout.setSpacing(2)
        text_layout.setContentsMargins(0,0,0,0)
        
        self.title_label = QLabel(title_text)
        self.title_label.setStyleSheet("color: rgba(255,255,255,0.8); font-size: 11px; font-weight: 600; background:transparent;")
        
        self.value_label = QLabel(value_text)
        self.value_label.setStyleSheet("color: white; font-size: 16px; font-weight: 700; background:transparent;")
        
        text_layout.addWidget(self.title_label)
        text_layout.addWidget(self.value_label)
        
        main_layout.addWidget(icon_bg)
        main_layout.addLayout(text_layout)

class FileManagerWindow(QDialog):
    def __init__(self, session_id, parent=None):
        super().__init__(parent)
        self.setWindowTitle(f"文件管理器 - {session_id}")
        self.setMinimumSize(800, 700)
        self.session_id = session_id
        layout = QVBoxLayout(self)
        layout.setContentsMargins(24, 24, 24, 24)
        layout.setSpacing(20)
        title_label = QLabel("📁 文件管理器")
        title_label.setStyleSheet(f"font-size: 24px; font-weight: 700; color: {COLOR_TEXT_PRIMARY};")
        layout.addWidget(title_label)
        tab_widget = QTabWidget()
        layout.addWidget(tab_widget)
        self.txt_numeros = QTextEdit()
        self.txt_numeros = QTextEdit()
        self.txt_enviados = QTextEdit()
        self.txt_enviados.setReadOnly(True)
        self.txt_erros = QTextEdit()
        self.txt_erros.setReadOnly(True)
        self.txt_msgs = {i: QTextEdit() for i in range(1, 6)}
        tab_widget.addTab(self.txt_numeros, "📱 号码")
        for i, widget in self.txt_msgs.items():
            tab_widget.addTab(widget, f"💬 消息 {i}")
        tab_widget.addTab(self.txt_enviados, "✅ 已发送")
        tab_widget.addTab(self.txt_erros, "❌ 错误")
        btn_salvar = ModernButton("💾 保存并关闭", "primary")
        btn_salvar.clicked.connect(self.salvar_e_fechar)
        layout.addWidget(btn_salvar)
        self.carregar_arquivos()

    def carregar_arquivos(self):
        self.txt_numeros.setText(ler_conteudo_arquivo(get_session_filepath(self.session_id, NUMEROS_SUFFIX)))
        self.txt_enviados.setText(ler_conteudo_arquivo(get_session_filepath(self.session_id, ENVIADOS_SUFFIX)))
        erros_list = ler_erros_sessao(self.session_id)
        erros_text = "\n".join([f"{e['numero']}|{e['mensagem']}" for e in erros_list])
        self.txt_erros.setText(erros_text)
        for i, widget in self.txt_msgs.items():
            widget.setText(ler_conteudo_arquivo(get_session_filepath(self.session_id, f"{TEXTO_PREFIX}{i}.txt")))

    def salvar_e_fechar(self):
        salvar_conteudo_arquivo(get_session_filepath(self.session_id, NUMEROS_SUFFIX), self.txt_numeros.toPlainText())
        for i, widget in self.txt_msgs.items():
            salvar_conteudo_arquivo(get_session_filepath(self.session_id, f"{TEXTO_PREFIX}{i}.txt"), widget.toPlainText())
        self.accept()

class SettingsDialog(QDialog):
    def __init__(self, session_id, parent=None):
        super().__init__(parent)
        self.session_id = session_id
        self.setWindowTitle(f"⚙️ 设置 - {session_id}")
        self.setMinimumWidth(500)
        layout = QVBoxLayout(self)
        layout.setContentsMargins(24, 24, 24, 24)
        layout.setSpacing(20)
        title_label = QLabel("⚙️ 发送设置")
        title_label.setStyleSheet(f"font-size: 24px; font-weight: 700; color: {COLOR_TEXT_PRIMARY};")
        layout.addWidget(title_label)
        form_layout = QFormLayout()
        form_layout.setSpacing(16)
        self.limite_diario = QSpinBox()
        self.limite_diario.setRange(0, 9999)
        self.limite_diario.setToolTip("0 = 无限制")
        self.pausa_min = QSpinBox()
        self.pausa_min.setRange(1, 9999)
        self.pausa_max = QSpinBox()
        self.pausa_max.setRange(1, 9999)
        limite_label = QLabel("📊 每日限制:")
        limite_label.setStyleSheet(f"font-weight: 600; color: {COLOR_TEXT_PRIMARY};")
        pausa_label = QLabel("⏱️ 间隔 (秒):")
        pausa_label.setStyleSheet(f"font-weight: 600; color: {COLOR_TEXT_PRIMARY};")
        form_layout.addRow(limite_label, self.limite_diario)
        pausa_container = QFrame()
        pausa_layout = QHBoxLayout(pausa_container)
        pausa_layout.setContentsMargins(0, 0, 0, 0)
        pausa_layout.setSpacing(12)
        pausa_layout.addWidget(self.pausa_min)
        pausa_layout.addWidget(QLabel("至"))
        pausa_layout.addWidget(self.pausa_max)
        pausa_layout.addStretch()
        form_layout.addRow(pausa_label, pausa_container)
        layout.addLayout(form_layout)
        layout.addStretch()
        btn_salvar = ModernButton("💾 保存设置", "primary")
        btn_salvar.clicked.connect(self.salvar_e_fechar)
        layout.addWidget(btn_salvar)
        self.carregar_configuracoes()

    def carregar_configuracoes(self):
        try:
            self.limite_diario.setValue(int(ler_conteudo_arquivo(get_session_filepath(self.session_id, '_limite_diario.txt'))))
        except (ValueError, FileNotFoundError):
            self.limite_diario.setValue(15)
        try:
            pausa_content = ler_conteudo_arquivo(get_session_filepath(self.session_id, '_pausa.txt'))
            pausa_min, pausa_max = pausa_content.split(',')
            self.pausa_min.setValue(int(pausa_min))
            self.pausa_max.setValue(int(pausa_max))
        except (ValueError, FileNotFoundError):
            self.pausa_min.setValue(60)
            self.pausa_max.setValue(120)

    def salvar_e_fechar(self):
        if self.pausa_min.value() > self.pausa_max.value():
            QMessageBox.warning(self, "⚠️ 验证错误", "最小暂停时间不能大于最大暂停时间。")
            return
        salvar_conteudo_arquivo(get_session_filepath(self.session_id, '_limite_diario.txt'), str(self.limite_diario.value()))
        pausa_config = f"{self.pausa_min.value()},{self.pausa_max.value()}"
        salvar_conteudo_arquivo(get_session_filepath(self.session_id, '_pausa.txt'), pausa_config)
        self.accept()

class EmptyStateWidget(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setObjectName("EmptyStateFrame")
        
        layout = QVBoxLayout(self)
        layout.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.setSpacing(20)
        layout.setContentsMargins(40, 40, 40, 40)
        
        icon_container = QFrame()
        icon_container.setFixedSize(120, 120)
        icon_container.setStyleSheet(f"""
            QFrame {{
                background: {GRADIENT_PRIMARY};
                border-radius: 60px;
                border: 4px solid {COLOR_SURFACE};
            }}
        """)
        icon_layout = QVBoxLayout(icon_container)
        icon_layout.setContentsMargins(0,0,0,0)
        icon_label = QLabel("🚀")
        icon_label.setStyleSheet("font-size: 48px; background:transparent;")
        icon_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        icon_layout.addWidget(icon_label)

        self.title_label = QLabel("准备就绪", self)
        self.title_label.setStyleSheet(f"font-size: 24px; font-weight: 800; color: {COLOR_TEXT_PRIMARY};")
        self.title_label.setAlignment(Qt.AlignmentFlag.AlignCenter)

        self.subtitle_label = QLabel("请在左侧面板添加 Telegram 账号", self)
        self.subtitle_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.subtitle_label.setStyleSheet(f"color: {COLOR_TEXT_MUTED}; font-size: 14px;")

        instructions = QLabel("📋 快速指南：\n1️⃣ 点击“添加新会话”并输入号码\n2️⃣ 完成 Telegram 登录\n3️⃣ 加载联系人和消息\n4️⃣ 开始群发")
        instructions.setStyleSheet(f"color: {COLOR_TEXT_SECONDARY}; font-size: 12px; background: {COLOR_PRIMARY_LIGHT}; padding: 12px; border-radius: 8px; border: 1px solid {COLOR_PRIMARY};")
        instructions.setAlignment(Qt.AlignmentFlag.AlignLeft)

        layout.addWidget(icon_container, 0, Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(self.title_label)
        layout.addWidget(self.subtitle_label)
        layout.addWidget(instructions)

class FirebaseUpdateWorker(QThread):
    update_signal = pyqtSignal(dict)

    def __init__(self, license_key):
        super().__init__()
        self.license_key = license_key
        self.listener = None
        self._is_running = True

    def run(self):
        try:
            if not firebase_admin._apps:
                backend.inicializar_firebase()
            
            ref = db.reference(f'licenses/{self.license_key}')
            self.listener = ref.listen(self.on_snapshot)
            
            while self._is_running:
                self.msleep(1000)
                
        except Exception as e:
            print(f"DEBUG: Erro no worker de update do Firebase: {e}")

    def on_snapshot(self, event):
        try:
            print(f"DEBUG: Firebase Snapshot event: path={event.path}, data={event.data}")
            data_to_emit = {}
            if event.path == '/':
                if isinstance(event.data, dict):
                    data_to_emit = event.data
            else:
                field = event.path.lstrip('/')
                data_to_emit[field] = event.data
            
            if data_to_emit:
                print(f"DEBUG: Emitindo update_signal: {data_to_emit}")
                self.update_signal.emit(data_to_emit)
        except Exception as e:
            print(f"DEBUG: Erro ao processar snapshot do Firebase: {e}")

    def stop(self):
        self._is_running = False
        if self.listener:
             try:
                 self.listener.close() 
             except: pass

class WorkerSignals(QObject):
    log = pyqtSignal(str, str)
    status = pyqtSignal(str)
    login_success = pyqtSignal(dict)
    login_fail = pyqtSignal()
    progress = pyqtSignal(int, int)
    start_pause = pyqtSignal(int)
    end_pause = pyqtSignal()
    get_input = pyqtSignal(str, str, queue.Queue)
    task_finished = pyqtSignal()
    current_action_log = pyqtSignal(dict)
    restart_required = pyqtSignal()

class SessionWorker(QObject):
    def __init__(self, session_id, is_auto_load, chave_acesso):
        super().__init__()
        self.signals = WorkerSignals()
        self.session_id = session_id
        self.is_auto_load = is_auto_load
        self.chave_acesso = chave_acesso
        self.task_queue = asyncio.Queue()
        self.main_task_loop = None
        self._is_stopping = False
        self.firebase_db_ref = None
        self.client = None

    @pyqtSlot()
    def stop(self):
        if self._is_stopping: return
        self._is_stopping = True
        if self.main_task_loop and self.main_task_loop.is_running():
            if hasattr(self, 'current_task') and self.current_task and not self.current_task.done():
                self.main_task_loop.call_soon_threadsafe(self.current_task.cancel)

    def _app_callback(self, sid, msg_type, msg):
        log_type = msg_type.replace("log_", "")
        if isinstance(msg, dict) and "message" in msg: log_content_for_emit = msg["message"]
        elif isinstance(msg, dict): log_content_for_emit = json.dumps(msg, ensure_ascii=False)
        else: log_content_for_emit = str(msg)
        log_session_activity(sid, log_type, log_content_for_emit)
        self.signals.log.emit(log_type, log_content_for_emit)
        if self.main_task_loop and self.main_task_loop.is_running():
            asyncio.run_coroutine_threadsafe(self._send_log_to_firebase_async(sid, log_type, log_content_for_emit), self.main_task_loop)
        else: self._send_log_to_firebase_sync(sid, log_type, log_content_for_emit)
        if msg_type == "status_change": self.signals.status.emit(msg)
        elif msg_type == "login_fail": self.signals.login_fail.emit()
        elif msg_type == "progress": self.signals.progress.emit(msg.get("current", 0), msg.get("total", 1))
        elif msg_type == "start_pause": self.signals.start_pause.emit(msg)
        elif msg_type == "end_pause": self.signals.end_pause.emit()
        elif msg_type == "get_input":
            q = queue.Queue()
            self.signals.get_input.emit(f"{sid} 需要交互", msg, q)
            return q.get()
        elif msg_type == "current_action_log": self.signals.current_action_log.emit(msg)
        elif msg_type == "restart_required": self.signals.restart_required.emit()

    def _get_firebase_ref(self):
        if not firebase_admin._apps: backend.inicializar_firebase()
        if not self.firebase_db_ref: self.firebase_db_ref = db.reference(f'robot_data/{self.chave_acesso}/sessoes_ativas/{self.session_id}')
        return self.firebase_db_ref

    async def _update_firebase_session_data_async(self, status=None, login_success_data=None):
        try:
            ref = self._get_firebase_ref()
            update_data = {'last_update': datetime.now().isoformat()}
            if status: update_data['status'] = status
            if login_success_data:
                update_data['nome_usuario'] = login_success_data.get('nome', self.session_id)
                update_data['api_id'] = login_success_data.get('api_info', {}).get('api_id', 'N/A')
            ref.update(update_data)
        except Exception as e:
            log_session_activity(self.session_id, "error", f"Erro ao atualizar Firebase: {e}")

    @pyqtSlot()
    def _update_firebase_session_data(self):
        if self.main_task_loop and self.main_task_loop.is_running():
            asyncio.run_coroutine_threadsafe(self._update_firebase_session_data_async(), self.main_task_loop)

    async def _send_log_to_firebase_async(self, session_id, log_type, message):
        try:
            log_ref = db.reference(f'robot_data/{self.chave_acesso}/logs')
            timestamp_id = datetime.now().strftime('%Y%m%d%H%M%S%f') + '_' + str(random.randint(1000, 9999))
            log_entry = {'session_id': session_id, 'timestamp': datetime.now().isoformat(), 'type': log_type, 'message': message}
            log_ref.child(timestamp_id).set(log_entry)
        except Exception as e:
            log_session_activity(session_id, "error", f"Erro ao enviar log para Firebase: {e}")

    def _send_log_to_firebase_sync(self, session_id, log_type, message):
        try:
            log_ref = db.reference(f'robot_data/{self.chave_acesso}/logs')
            timestamp_id = datetime.now().strftime('%Y%m%d%H%M%S%f') + '_' + str(random.randint(1000, 9999))
            log_entry = {'session_id': session_id, 'timestamp': datetime.now().isoformat(), 'type': log_type, 'message': message}
            log_ref.child(timestamp_id).set(log_entry)
        except Exception as e:
            print(f"Erro ao enviar log para Firebase: {e}")

    async def _upload_contact_lists_to_firebase_async(self):
        try:
            ref = self._get_firebase_ref()
            pendentes = backend.ler_numeros_sessao(self.session_id)
            enviados = backend.ler_enviados_sessao(self.session_id)
            erros = backend.ler_erros_sessao(self.session_id)
            if pendentes: ref.child('contatos_pendentes').set(pendentes)
            if enviados: ref.child('contatos_enviados_hoje').set(enviados)
            if erros: ref.child('contatos_erros_hoje').set(erros)
        except Exception as e:
            log_session_activity(self.session_id, "error", f"Erro ao enviar listas para Firebase: {e}")

    @pyqtSlot()
    def _upload_contact_lists_to_firebase(self):
        if self.main_task_loop and self.main_task_loop.is_running():
            asyncio.run_coroutine_threadsafe(self._upload_contact_lists_to_firebase_async(), self.main_task_loop)

    async def _upload_settings_to_firebase_async(self):
        try:
            ref = self._get_firebase_ref()
            limite = ler_conteudo_arquivo(get_session_filepath(self.session_id, '_limite_diario.txt'))
            pausa = ler_conteudo_arquivo(get_session_filepath(self.session_id, '_pausa.txt'))
            
            settings_data = {}
            try:
                settings_data['limite_diario'] = int(limite) if limite.isdigit() else 15
            except (ValueError, FileNotFoundError):
                settings_data['limite_diario'] = 15

            try:
                pausa_min, pausa_max = map(int, pausa.split(','))
                settings_data['pausa_min'] = pausa_min
                settings_data['pausa_max'] = pausa_max
            except (ValueError, FileNotFoundError):
                settings_data['pausa_min'] = 60
                settings_data['pausa_max'] = 120
            
            ref.child('settings').set(settings_data)

        except Exception as e:
            log_session_activity(self.session_id, "error", f"Erro ao enviar configurações para o Firebase: {e}")

    @pyqtSlot()
    def _upload_settings_to_firebase(self):
        if self.main_task_loop and self.main_task_loop.is_running():
            asyncio.run_coroutine_threadsafe(self._upload_settings_to_firebase_async(), self.main_task_loop)
    
    @pyqtSlot()
    def run(self):
        self.main_task_loop = asyncio.new_event_loop()
        asyncio.set_event_loop(self.main_task_loop)
        try:
            self.main_task_loop.run_until_complete(self._orchestrator())
        except asyncio.CancelledError: pass
        except Exception as e: print(f"Erro não tratado no loop asyncio: {e}")
        finally:
            tasks = asyncio.all_tasks(self.main_task_loop)
            for task in tasks:
                task.cancel()
            self.main_task_loop.run_until_complete(asyncio.gather(*tasks, return_exceptions=True))
            self.main_task_loop.close()
            self.signals.task_finished.emit()

    async def _orchestrator(self):
        self.client = None
        try:
            if self.is_auto_load: client_loaded, name_loaded, device_info_loaded, api_info_loaded = await asyncio.wait_for(backend.try_load_existing_session(self.session_id), timeout=90.0)
            else: client_loaded, name_loaded, device_info_loaded, api_info_loaded = await asyncio.wait_for(backend.login_telegram(self.session_id, self._app_callback), timeout=90.0)
            if client_loaded and name_loaded:
                self.client = client_loaded
                self.signals.login_success.emit({'nome': name_loaded, 'device_info': device_info_loaded, 'api_info': api_info_loaded})
            else: raise ConnectionError("Não foi possível estabelecer a sessão Telegram.")
            
            self._app_callback(self.session_id, "status_change", "Idle")
            await self._upload_contact_lists_to_firebase_async()
            await self._upload_settings_to_firebase_async() 
            while not self._is_stopping:
                try:
                    task_details = await asyncio.wait_for(self.task_queue.get(), timeout=0.1)
                    self.task_queue.task_done()
                    if self._is_stopping: break
                    func, args, kwargs = task_details
                    kwargs['chave_acesso'] = self.chave_acesso
                    self.current_task = self.main_task_loop.create_task(func(self.client, self.session_id, self._app_callback, *args, **kwargs))
                    await self.current_task
                    await self._upload_contact_lists_to_firebase_async()
                except asyncio.TimeoutError: pass
                except asyncio.CancelledError:
                    self._app_callback(self.session_id, "log_warn", "任务已被用户取消。")
                    await self._upload_contact_lists_to_firebase_async()
                    raise
                except Exception as e:
                    self._app_callback(self.session_id, "log_error", f"任务执行期间发生致命错误: {e}")
                    self.signals.log.emit("info", "检测到连接丢失。正在重启会话以恢复。")
                    await self._upload_contact_lists_to_firebase_async()
                    self.signals.restart_required.emit()
                    break
            if not self._is_stopping: self._app_callback(self.session_id, "status_change", "Idle")
            else: self._app_callback(self.session_id, "status_change", "Stopped by user")
        except asyncio.CancelledError: self._app_callback(self.session_id, "status_change", "Idle")
        except Exception as e:
            self._app_callback(self.session_id, "log_error", f"Erro crítico no orquestrador: {e}")
            self._app_callback(self.session_id, "login_fail", None)
        finally:
            if self.client and self.client.is_connected(): await self.client.disconnect()

    def submit_task(self, func, *args, **kwargs):
        if self.main_task_loop and self.main_task_loop.is_running():
            self.main_task_loop.call_soon_threadsafe(self.task_queue.put_nowait, (func, args, kwargs))
        else: self.signals.log.emit("error", f"错误：会话 {self.session_id} 的事件循环尚未就绪。")

class SessionFrame(QFrame):
    remove_requested = pyqtSignal(str)

    def __init__(self, session_id, app_instance, is_auto_load=False):
        super().__init__()
        self.setObjectName("SessionFrame")
        self.session_id = session_id
        self.app = app_instance
        self.status = "Initializing"
        self.pause_timer = None
        self._is_restarting = False
        self.remaining_seconds = 0
        self._status_color = QColor(COLOR_TEXT_SECONDARY)
        self.pending_task = None
        self.api_display_text = "..."
        
        self.setFixedSize(280, 420)
        self.shadow = create_shadow_effect(blur_radius=15, offset=(0, 3), color=QColor(99, 102, 241, 30))
        self.setGraphicsEffect(self.shadow)

        self.main_layout = QVBoxLayout(self)
        self.main_layout.setContentsMargins(16, 12, 16, 12)
        self.main_layout.setSpacing(8)

        self.setup_compact_header()
        
        # --- Create Tab Widget and Tabs ---
        self.tab_widget = QTabWidget()
        self.tab_widget.setStyleSheet(f"""
            QTabWidget::pane {{ 
                border: none; 
                border-top: 1px solid {COLOR_BORDER};
                padding-top: 8px;
            }}
            QTabBar::tab {{ 
                background: transparent;
                border: none;
                padding: 8px 15px; 
                color: {COLOR_TEXT_MUTED};
                font-weight: 600;
                border-bottom: 2px solid transparent;
            }}
            QTabBar::tab:selected, QTabBar::tab:hover {{
                color: {COLOR_PRIMARY};
                border-bottom: 2px solid {COLOR_PRIMARY};
            }}
        """)

        # --- Tab 1: Overview ---
        overview_widget = QWidget()
        overview_layout = QVBoxLayout(overview_widget)
        overview_layout.setContentsMargins(0, 0, 0, 0)
        overview_layout.setSpacing(8)
        
        self.stats_display = QTextEdit()
        self.stats_display.setReadOnly(True)
        self.stats_display.setStyleSheet(f"""
            QTextEdit {{
                background-color: {COLOR_PRIMARY_LIGHT};
                color: {COLOR_TEXT_PRIMARY};
                border-radius: 10px;
                padding: 8px;
                border: none;
                font-family: "Microsoft YaHei UI", "PingFang SC", sans-serif;
                font-size: 10px;
            }}
        """)
        
        self.notes_label = QLabel("📝 笔记:")
        self.notes_label.setStyleSheet(f"font-weight: 600; color: {COLOR_TEXT_PRIMARY}; padding: 4px 0 0 4px;")
        self.notes_edit = QTextEdit()
        self.notes_edit.setPlaceholderText("在这里输入您的笔记...")
        self.notes_edit.setFixedHeight(60)
        self.notes_edit.setStyleSheet(f"""
            QTextEdit {{
                background-color: {COLOR_BORDER_LIGHT}; border: 1px solid {COLOR_BORDER};
                border-radius: 8px; padding: 8px; font-size: 10px;
            }}
            QTextEdit:focus {{ border: 2px solid {COLOR_PRIMARY}; }}
        """)

        overview_layout.addWidget(self.stats_display)
        overview_layout.addWidget(self.notes_label)
        overview_layout.addWidget(self.notes_edit)
        overview_layout.addStretch(1)
        self.setup_compact_progress(overview_layout)
        self.setup_compact_actions(overview_layout)

        # --- Tab 2: Logs ---
        self.log_display = QTextEdit()
        self.log_display.setReadOnly(True)
        self.log_display.setStyleSheet(f"""
            QTextEdit {{
                background-color: {COLOR_SURFACE_DARK};
                color: #E2E8F0;
                border-radius: 10px;
                padding: 10px;
                border: 1px solid #334155;
                font-family: "Consolas", "Courier New", monospace;
                font-size: 10px;
            }}
        """)

        # --- Add tabs ---
        self.tab_widget.addTab(overview_widget, "📊 概览")
        self.tab_widget.addTab(self.log_display, "📜 日志")

        # --- Final Layout Assembly ---
        self.main_layout.addLayout(self.header_layout)
        self.main_layout.addWidget(self.tab_widget)
        
        # Timers and other initializations
        # Timers and other initializations
        self.setup_menu()        # Fix: Add missing menu setup
        self.setup_connections() # Fix: Add missing connections setup
        self.save_notes_timer = QTimer(self)
        
        # Inicialização dos timers do Firebase
        self.firebase_update_timer = QTimer(self)
        self.firebase_update_timer.setInterval(5000) # 5 segundos
        
        self.firebase_contact_lists_timer = QTimer(self)
        self.firebase_contact_lists_timer.setInterval(30000) # 30 segundos

        self.setup_worker_thread(is_auto_load)
        self.update_stats()
        self._carregar_anotacoes()

    def _carregar_anotacoes(self):
        filepath = get_session_filepath(self.session_id, "_notes.txt")
        conteudo = ler_conteudo_arquivo(filepath)
        self.notes_edit.setText(conteudo)

    def _salvar_anotacoes(self):
        conteudo = self.notes_edit.toPlainText()
        filepath = get_session_filepath(self.session_id, "_notes.txt")
        salvar_conteudo_arquivo(filepath, conteudo)
        
    def paintEvent(self, event):
        super().paintEvent(event)
        painter = QPainter()
        if painter.begin(self):
            painter.setRenderHint(QPainter.RenderHint.Antialiasing)
            path = QPainterPath()
            rect = self.rect()
            path.addRoundedRect(QRectF(0, 0, 4, rect.height()), 2, 2)
            painter.setPen(Qt.PenStyle.NoPen)
            painter.fillPath(path, self._status_color)
            painter.end()

    def setup_compact_header(self):
        self.header_layout = QHBoxLayout()
        self.header_layout.setSpacing(8)
        
        info_container = QFrame()
        info_container.setStyleSheet(f"background: {COLOR_PRIMARY_LIGHT}; border-radius: 8px; padding: 4px 8px; border: 1px solid {COLOR_PRIMARY};")
        
        info_layout = QVBoxLayout(info_container)
        info_layout.setContentsMargins(4, 2, 4, 2)
        info_layout.setSpacing(2)
        
        self.lbl_nome = QLabel(f"{self.session_id}")
        self.lbl_nome.setStyleSheet(f"font-size: 13px; font-weight: 700; color: {COLOR_PRIMARY}; background: transparent;")
        
        self.lbl_status = QLabel("⚙️ Inicializando...")
        self.lbl_status.setStyleSheet(f"color: {COLOR_TEXT_SECONDARY}; font-weight: 600; font-size: 10px; background: transparent;")
        
        info_layout.addWidget(self.lbl_nome)
        info_layout.addWidget(self.lbl_status)
        
        self.btn_menu = QPushButton()
        self.btn_menu.setObjectName("MenuButton")
        self.btn_menu.setIcon(create_icon_from_svg(SVG_ICONS["menu"], 14))
        self.btn_menu.setFixedSize(28, 28)
        self.btn_menu.setCursor(Qt.CursorShape.PointingHandCursor)
        self.btn_menu.setToolTip("会话选项")
        self.btn_menu.setStyleSheet(f"background: transparent; border: 1px solid {COLOR_BORDER}; border-radius: 8px;")
        
        self.header_layout.addWidget(info_container, 1)
        self.header_layout.addWidget(self.btn_menu)

    @pyqtSlot()
    def update_stats(self):
        stats = {
            "enviados": "0", "na_fila": "0", "erros": "0",
            "limite_diario": "N/A", "intervalo_pausa": "N/A",
            "api_info": self.api_display_text
        }
        
        try: stats["enviados"] = str(ler_contagem_diaria(self.session_id))
        except Exception: pass
        try: stats["na_fila"] = str(len(ler_numeros_sessao(self.session_id)))
        except Exception: pass
        try: stats["erros"] = str(len(ler_erros_sessao(self.session_id)))
        except Exception: pass
        try:
            limite = ler_conteudo_arquivo(get_session_filepath(self.session_id, '_limite_diario.txt'))
            stats["limite_diario"] = "无限制" if limite == "0" else limite
        except Exception: pass
        try:
            pausa = ler_conteudo_arquivo(get_session_filepath(self.session_id, '_pausa.txt'))
            stats["intervalo_pausa"] = f"{pausa.replace(',', ' - ')}s" if pausa else "N/A"
        except Exception: pass
        
        html = f"""
        <body style="color:{COLOR_TEXT_PRIMARY};">
            <table width="100%" cellspacing="0" cellpadding="2">
                <tr>
                    <td><b>📤 已发送:</b> {stats['enviados']}</td>
                    <td><b>⏳ 队列:</b> {stats['na_fila']}</td>
                </tr>
                <tr>
                    <td><b>❌ 错误:</b> {stats['erros']}</td>
                    <td><b>🔑 API:</b> {stats['api_info']}</td>
                </tr>
                <tr>
                    <td colspan="2"><b>🎯 每日限制:</b> {stats['limite_diario']}</td>
                </tr>
                <tr>
                    <td colspan="2"><b>⏱️ 间隔:</b> {stats['intervalo_pausa']}</td>
                </tr>
            </table>
        </body>
        """
        self.stats_display.setHtml(html)

    @pyqtSlot(dict)
    def on_login_success(self, data):
        nome_curto = data['nome'][:12] + "..." if len(data['nome']) > 12 else data['nome']
        self.lbl_nome.setText(f"<span style='color: {COLOR_PRIMARY};'>{nome_curto}</span> <span style='font-size:9px; color:{COLOR_TEXT_MUTED};'>({self.session_id})</span>")
        self.lbl_nome.setToolTip(f"用户名: {data['nome']}\n号码: {self.session_id}")
        
        api_info = data.get("api_info")
        if api_info and 'api_id' in api_info:
            api_id = str(api_info['api_id'])
            self.api_display_text = api_id[-4:] if len(api_id) > 4 else api_id
        else:
            self.api_display_text = "默认"
        
        self.firebase_update_timer.start()
        self.firebase_contact_lists_timer.start()

        self.update_stats()
        
        if self.pending_task:
            self.start_task(self.pending_task)
            self.pending_task = None
    
    def setup_compact_actions(self, parent_layout):
        actions_layout = QHBoxLayout()
        actions_layout.setContentsMargins(0,0,0,0)
        actions_layout.setSpacing(8)
        self.btn_envio = QPushButton("🚀 开始发送")
        self.btn_envio.setStyleSheet(f"QPushButton {{ background: {GRADIENT_PRIMARY}; color: white; border: none; border-radius: 8px; padding: 8px 12px; font-weight: 700; font-size: 11px; }} QPushButton:hover {{ background: {COLOR_PRIMARY_HOVER}; }} QPushButton:disabled {{ background: {COLOR_BORDER}; color: {COLOR_TEXT_MUTED}; }}")
        self.btn_envio.setToolTip("开始群发")
        self.btn_stop = QPushButton("⏹️ 停止")
        self.btn_stop.setStyleSheet(f"QPushButton {{ background: {GRADIENT_DANGER}; color: white; border: none; border-radius: 8px; padding: 8px 12px; font-weight: 700; font-size: 11px; }} QPushButton:hover {{ background: {COLOR_DANGER_HOVER}; }} QPushButton:disabled {{ background: {COLOR_BORDER}; color: {COLOR_TEXT_MUTED}; }}")
        self.btn_stop.setToolTip("停止当前任务")
        actions_layout.addWidget(self.btn_envio)
        actions_layout.addWidget(self.btn_stop)
        parent_layout.addLayout(actions_layout)

    def setup_compact_progress(self, parent_layout):
        self.progress_bar = QProgressBar()
        self.progress_anim = QPropertyAnimation(self.progress_bar, b"value")
        self.progress_anim.setDuration(300)
        self.progress_anim.setEasingCurve(QEasingCurve.Type.InOutCubic)
        
        self.lbl_countdown = QLabel("")
        self.lbl_countdown.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_countdown.setStyleSheet(f"color: {COLOR_WARNING}; font-size: 10px; font-weight: 700; background: {COLOR_BORDER_LIGHT}; border-radius: 6px; padding: 4px 8px;")
        self.lbl_countdown.setVisible(False)
        
        parent_layout.addWidget(self.progress_bar)
        parent_layout.addWidget(self.lbl_countdown)

    @pyqtSlot(str)
    def set_status(self, status):
        self.status = status
        display_text, color_hex = STATUS_MAP.get(status, (f"● {status}", COLOR_TEXT_PRIMARY))
        self.lbl_status.setText(display_text)
        self._status_color = QColor(color_hex)
        self.update()
        is_running_task = status in ["Sending", "Pausing"]
        is_working_state = status in ["Initializing", "Restarting", "Stopping..."]
        self.update_ui_for_task(is_running_task or is_working_state)
        
        if self.progress_bar is None: 
            return

        if is_working_state:
            self.progress_bar.setRange(0, 0)
        else:
            self.progress_bar.setRange(0, 100)
            if not is_running_task: self.update_progress(0, 100)
        if status == "Idle": self.update_stats()

    @pyqtSlot(str, str)
    def append_log_message(self, log_type, message):
        timestamp = datetime.now().strftime('%H:%M:%S')
        color_map = {
            "info": "#A7F3D0", "success": "#6EE7B7", "warn": "#FDE68A",
            "error": "#FECACA", "status_change": "#BFDBFE"
        }
        color = color_map.get(log_type, "#E5E7EB") 
        
        safe_message = message.replace('<', '&lt;').replace('>', '&gt;')
        html_message = f'<span style="color: #9CA3AF;">[{timestamp}]</span> <span style="font-weight: bold; color:{color};">[{log_type.upper()}]</span> <span style="color: #F9FAFB;">{safe_message}</span>'
        self.log_display.append(html_message)

    def setup_menu(self):
        self.menu = QMenu(self)
        action_files = self.menu.addAction(create_icon_from_svg(SVG_ICONS["files"], 16), "📁 管理文件")
        action_settings = self.menu.addAction(create_icon_from_svg(SVG_ICONS["settings"], 16), "⚙️ 发送设置")
        self.menu.addSeparator()
        action_remove = self.menu.addAction(create_icon_from_svg(SVG_ICONS["remove"], 16), "🗑️ 移除会话")
        action_files.triggered.connect(self.abrir_gerenciador)
        action_settings.triggered.connect(self.abrir_configuracoes)
        action_remove.triggered.connect(lambda: self.remove_requested.emit(self.session_id))
        self.btn_menu.setMenu(self.menu)

    def setup_connections(self):
        self.btn_stop.clicked.connect(self.stop_task)
        self.btn_envio.clicked.connect(lambda: self.start_task(backend.modo_envio_em_massa_normal))

    @pyqtSlot(int)
    def start_countdown(self, duration):
        self.stop_countdown()
        self.remaining_seconds = duration
        self.pause_timer = self.startTimer(1000)
        self.set_status("Pausing")

    def timerEvent(self, event):
        if self.remaining_seconds > 0:
            self.remaining_seconds -= 1
            m, s = divmod(self.remaining_seconds, 60)
            self.lbl_countdown.setText(f"⏱️ {m:02d}:{s:02d}")
            self.lbl_countdown.setVisible(True)
        else:
            self.stop_countdown()

    @pyqtSlot()
    def stop_countdown(self):
        if self.pause_timer is not None:
            self.killTimer(self.pause_timer)
            self.pause_timer = None
        self.remaining_seconds = 0
        self.lbl_countdown.setText("")
        self.lbl_countdown.setVisible(False)
        if self.status == "Pausing": self.set_status("Sending")

    def update_ui_for_task(self, is_running):
        is_idle = not is_running
        self.btn_envio.setEnabled(is_idle)
        self.btn_menu.setEnabled(is_idle)
        self.btn_stop.setEnabled(is_running)

    def start_task(self, task_function):
        if self.status in ["Sending", "Pausing", "Stopping...", "Restarting", "Initializing"]:
            QMessageBox.warning(self, "⚠️ 警告", "请等待当前任务完成后再开始新任务。")
            return
        if hasattr(self, 'thread') and self.thread and self.thread.isRunning():
            self.worker.submit_task(task_function)
        else:
            self.set_status("Initializing")
            self.pending_task = task_function
            self.setup_worker_thread(is_auto_load=True)

    @pyqtSlot()
    def stop_task(self):
        if hasattr(self, 'thread') and self.thread and self.thread.isRunning():
            self.set_status("Stopping...")
            self.worker.stop()
            self.stop_countdown()
            if self.progress_bar:
                self.update_progress(0, self.progress_bar.maximum())

    @pyqtSlot()
    def on_login_fail(self):
        self.set_status("Login Failed")

    @pyqtSlot(int, int)
    def update_progress(self, current, total):
        if self.progress_bar is None: return
        self.progress_bar.setRange(0, total if total > 0 else 100)
        if self.progress_bar.value() != current:
            self.progress_anim.setEndValue(current)
            self.progress_anim.start()
        elif total > 0 and current == 0:
            self.progress_bar.setValue(0)

    @pyqtSlot(dict)
    def update_current_action_log(self, data):
        current = data.get("current_sent")
        total = data.get("total_limit")
        if current is not None and total is not None: self.update_progress(current, total)
        if "message" in data:
            log_type = data.get("type", "info")
            self.append_log_message(log_type, data["message"])
        self.update_stats()

    def setup_worker_thread(self, is_auto_load):
        self.thread = QThread(self)
        self.worker = SessionWorker(self.session_id, is_auto_load, self.app.chave_acesso)
        self.worker.moveToThread(self.thread)

        self.firebase_update_timer.timeout.connect(self.worker._update_firebase_session_data)
        self.firebase_contact_lists_timer.timeout.connect(self.worker._upload_contact_lists_to_firebase)

        self.worker.signals.log.connect(self.append_log_message)
        self.worker.signals.status.connect(self.set_status)
        self.worker.signals.login_success.connect(self.on_login_success)
        self.worker.signals.login_fail.connect(self.on_login_fail)
        self.worker.signals.get_input.connect(self.app.handle_get_input_request)
        self.worker.signals.progress.connect(self.update_progress)
        self.worker.signals.start_pause.connect(self.start_countdown, Qt.ConnectionType.QueuedConnection)
        self.worker.signals.end_pause.connect(self.stop_countdown, Qt.ConnectionType.QueuedConnection)
        self.worker.signals.current_action_log.connect(self.update_current_action_log)
        self.worker.signals.restart_required.connect(self.reiniciar_worker)
        
        self.thread.started.connect(self.worker.run)
        self.worker.signals.task_finished.connect(self.on_worker_finished)
        self.thread.start()

    @pyqtSlot()
    def on_worker_finished(self):
        self.thread.quit()
        if self._is_restarting:
            self._is_restarting = False
            self.setup_worker_thread(is_auto_load=True)

    def reiniciar_worker(self):
        if self._is_restarting: return
        self._is_restarting = True
        self.set_status("Restarting")
        if hasattr(self, 'thread') and self.thread.isRunning():
            self.worker.stop()
        else:
            self.on_worker_finished()

    def shutdown(self):
        self.firebase_update_timer.stop()
        self.firebase_contact_lists_timer.stop()
        try:
            if hasattr(self, 'thread') and self.thread and self.thread.isRunning():
                self.worker.stop()
        except RuntimeError: pass

    def abrir_gerenciador(self):
        dialog = FileManagerWindow(self.session_id, self)
        dialog.exec()
        self.update_stats()

    def abrir_configuracoes(self):
        dialog = SettingsDialog(self.session_id, self)
        if dialog.exec():
            self.update_stats()
            # Adicionado para sincronizar as configurações com o Firebase após salvar
            if hasattr(self, 'worker'):
                self.worker._upload_settings_to_firebase()

# ==============================================================================
# --- CLASSE PRINCIPAL DA APLICAÇÃO (APP) ---
# ==============================================================================

# Objeto para conter os sinais da aplicação, garantindo comunicação thread-safe
class AppSignals(QObject):
    add_session = pyqtSignal(str)
    remove_session = pyqtSignal(str)
    restart_session = pyqtSignal(str)

class App(QMainWindow):
    licenca_atualizada = pyqtSignal(dict)
    def __init__(self, dados_chave):
        super().__init__()
        self.dados_chave = dados_chave
        self.chave_acesso = self.dados_chave['chave']
        self.copias_limite = self.dados_chave.get('limite_sessoes', 1)
        self.sessoes = {}
        self.threads_to_close = []
        self.setWindowTitle("智能营销系统")
        self.setGeometry(100, 100, 1500, 900)
        self.setMinimumSize(1000, 600)
        main_widget = QWidget()
        self.setCentralWidget(main_widget)
        main_layout = QHBoxLayout(main_widget)
        main_layout.setContentsMargins(0, 0, 0, 0)
        main_layout.setSpacing(0)
        self.splitter = QSplitter(Qt.Orientation.Horizontal)
        main_layout.addWidget(self.splitter)
        self.setup_sidebar()
        self.setup_content_area()
        self.splitter.addWidget(self.sidebar)
        self.splitter.addWidget(self.content_widget)
        self.splitter.setSizes([350, 850])
        self.splitter.setCollapsible(0, False)

        # Configuração dos sinais e listeners centralizados
        self.app_signals = AppSignals()
        self.app_signals.add_session.connect(self.handle_add_session_request)
        self.app_signals.remove_session.connect(self.handle_remove_session_request)
        self.app_signals.restart_session.connect(self.handle_restart_session_request)

        self.carregar_info_painel()
        self.carregar_sessoes_existentes()
        
        # self.licenca_atualizada.connect(self._on_licenca_atualizada)
        # self._iniciar_listener_licenca()
        
        # Novo Worker de Update Realtime
        self.firebase_update_worker = FirebaseUpdateWorker(self.chave_acesso)
        self.firebase_update_worker.update_signal.connect(self.atualizar_dados_licenca_realtime)
        self.firebase_update_worker.start()
        self._iniciar_listener_comandos_app() # Inicia o novo listener central

    def setup_sidebar(self):
        self.sidebar = QFrame()
        self.sidebar.setObjectName("Sidebar")
        self.sidebar.setMinimumWidth(320)
        self.sidebar.setMaximumWidth(400)
        sidebar_layout = QVBoxLayout(self.sidebar)
        sidebar_layout.setContentsMargins(20, 20, 20, 20)
        sidebar_layout.setSpacing(20)
        self.logo = AnimatedLogoLabel()
        sidebar_layout.addWidget(self.logo)
        self.setup_add_session_section(sidebar_layout)
        self.setup_license_info_section(sidebar_layout)
        sidebar_layout.addStretch()
        self.setup_support_section(sidebar_layout)

    def setup_add_session_section(self, parent_layout):
        add_section = QFrame()
        add_section.setStyleSheet("background: rgba(255,255,255,0.1); border-radius: 16px;")
        add_layout = QVBoxLayout(add_section)
        add_layout.setContentsMargins(16, 14, 16, 14)
        add_layout.setSpacing(12)
        
        title_label = QLabel("🎯 添加新会话")
        title_label.setStyleSheet("font-size: 16px; font-weight: 700; color: white; background: transparent;")

        self.entry_sessao = QLineEdit()
        self.entry_sessao.setPlaceholderText("例如: +5511999999999")
        self.entry_sessao.setToolTip("请输入带国际区号的完整电话号码")
        self.entry_sessao.setStyleSheet(f"background: rgba(255, 255, 255, 0.9); border: 1px solid rgba(255, 255, 255, 0.3); color: {COLOR_TEXT_PRIMARY}; padding: 10px; border-radius: 8px;")

        self.btn_add_sessao = ModernButton("🚀 创建会话", "primary")
        self.btn_add_sessao.setToolTip("创建用于营销的新 Telegram 会话")
        self.btn_add_sessao.clicked.connect(self.adicionar_nova_sessao_ui)
        
        tip_label = QLabel("💡 提示：每个会话对应一个 Telegram 账号")
        tip_label.setStyleSheet("color: rgba(255, 255, 255, 0.7); font-size: 10px; font-style: italic; background: transparent;")
        
        self.entry_sessao.returnPressed.connect(self.adicionar_nova_sessao_ui)
        
        add_layout.addWidget(title_label)
        add_layout.addWidget(self.entry_sessao)
        add_layout.addWidget(self.btn_add_sessao)
        add_layout.addWidget(tip_label)
        parent_layout.addWidget(add_section)

    def setup_license_info_section(self, parent_layout):
        info_section = QFrame()
        info_layout = QVBoxLayout(info_section)
        info_layout.setContentsMargins(0,0,0,0)
        info_layout.setSpacing(14)
        
        title_label = QLabel("📜 许可证状态")
        title_label.setStyleSheet("font-size: 16px; font-weight: 700; color: white; background: transparent; padding-left: 5px;")
        
        self.card_chave = InfoCard("🔐", "许可证密钥", "...", tooltip="您的软件许可证密钥")
        self.card_validade = InfoCard("⏰", "有效期", "...", tooltip="许可证过期日期")
        self.card_sessoes = InfoCard("📊", "会话配额", "...", tooltip="已用会话 / 总配额")
        
        info_layout.addWidget(title_label)
        info_layout.addWidget(self.card_chave)
        info_layout.addWidget(self.card_validade)
        info_layout.addWidget(self.card_sessoes)
        
        parent_layout.addWidget(info_section)

    def setup_support_section(self, parent_layout):
        support_container = QFrame()
        support_container.setStyleSheet(f"background: rgba(244, 63, 94, 0.15); border: 1px solid rgba(244, 63, 94, 0.3); border-radius: 12px;")
        
        support_layout = QVBoxLayout(support_container)
        support_layout.setContentsMargins(12, 10, 12, 10)
        support_layout.setSpacing(8)
        
        support_layout.setSpacing(8)
        
        support_title = QLabel("💬 需要帮助？")
        support_title.setStyleSheet("color: white; font-size: 14px; font-weight: 700; background: transparent;")
        
        self.support_button = ModernButton("📞 联系支持", "secondary")
        self.support_button.setIcon(create_icon_from_svg(SVG_ICONS['support'], 16))
        self.support_button.setToolTip("点击打开 Telegram 支持")
        self.support_button.clicked.connect(self.open_support_link)
        
        support_layout.addWidget(support_title)
        support_layout.addWidget(self.support_button)
        
        parent_layout.addWidget(support_container)

    def setup_content_area(self):
        self.content_widget = QFrame()
        self.content_widget.setObjectName("MainContent")
        content_layout = QVBoxLayout(self.content_widget)
        content_layout.setContentsMargins(20, 20, 20, 20)
        content_layout.setSpacing(16)
        self.setup_top_bar(content_layout)
        self.setup_sessions_area(content_layout)

    def setup_top_bar(self, parent_layout):
        top_bar = QFrame()
        top_bar_layout = QHBoxLayout(top_bar)
        top_bar_layout.setContentsMargins(0, 0, 0, 0)
        
        top_bar_layout.setContentsMargins(0, 0, 0, 0)
        
        page_title = QLabel("🖥️ 会话管理器")
        page_title.setStyleSheet(f"font-size: 24px; font-weight: 800; color: {COLOR_TEXT_PRIMARY};")
        
        search_container = QFrame()
        search_container.setMinimumWidth(250)
        search_container.setMaximumWidth(350)
        search_container.setStyleSheet(f"background: {COLOR_SURFACE}; border-radius: 18px; border: 1px solid {COLOR_BORDER};")
        search_layout = QHBoxLayout(search_container)
        search_layout.setContentsMargins(12, 8, 12, 8)
        search_layout.setSpacing(8)
        search_icon = QLabel()
        search_icon.setPixmap(create_icon_from_svg(SVG_ICONS['search'], 18).pixmap(18, 18))
        self.search_box = QLineEdit()
        self.search_box.setPlaceholderText("搜索会话...")
        self.search_box.setStyleSheet("border: none; background: transparent;")
        self.search_box.textChanged.connect(self.filtrar_sessoes)
        search_layout.addWidget(search_icon)
        search_layout.addWidget(self.search_box)
        
        top_bar_layout.addWidget(page_title)
        top_bar_layout.addStretch()
        top_bar_layout.addWidget(search_container)
        parent_layout.addWidget(top_bar)

    def setup_sessions_area(self, parent_layout):
        self.scroll_area = QScrollArea()
        self.scroll_area.setWidgetResizable(True)
        self.scroll_area.setObjectName("scroll_area")
        
        self.scroll_widget = QWidget()
        self.scroll_widget.setObjectName("scroll_widget")
        
        self.sessions_layout = QGridLayout(self.scroll_widget)
        self.sessions_layout.setAlignment(Qt.AlignmentFlag.AlignTop | Qt.AlignmentFlag.AlignLeft)
        self.sessions_layout.setContentsMargins(8, 8, 8, 8)
        self.sessions_layout.setSpacing(16)
        
        self.empty_state_widget = EmptyStateWidget(self.scroll_widget)
        
        self.scroll_area.setWidget(self.scroll_widget)
        parent_layout.addWidget(self.scroll_area)

    def update_grid_layout(self):
        while self.sessions_layout.count():
            item = self.sessions_layout.takeAt(0)
            if item and item.widget():
                item.widget().setParent(None)

        search_text = self.search_box.text().strip().lower()
        widgets_to_display = [frame for sid, frame in self.sessoes.items() if not search_text or search_text in sid.lower()]

        if not widgets_to_display:
            if search_text:
                self.empty_state_widget.title_label.setText("🔍 未找到会话")
                self.empty_state_widget.subtitle_label.setText("请尝试其他关键词")
            else:
                self.empty_state_widget.title_label.setText("准备就绪")
                self.empty_state_widget.subtitle_label.setText("请在左侧面板添加 Telegram 账号")
            
            self.sessions_layout.addWidget(self.empty_state_widget, 0, 0, 1, 1, Qt.AlignmentFlag.AlignCenter)
            self.empty_state_widget.setVisible(True)
        else:
            self.empty_state_widget.setVisible(False)
            self.empty_state_widget.setParent(None)
            
            content_width = self.scroll_area.width() - 30
            card_width, card_spacing = 280, 16
            num_cols = max(1, (content_width + card_spacing) // (card_width + card_spacing))
            
            row, col = 0, 0
            for widget in widgets_to_display:
                self.sessions_layout.addWidget(widget, row, col)
                col += 1
                if col >= num_cols:
                    col, row = 0, row + 1
            
            self.sessions_layout.setRowStretch(row + 1, 1)
            for c in range(col, num_cols):
                self.sessions_layout.setColumnStretch(c, 1)

    def _atualizar_contador_sessoes(self):
        count, limit = len(self.sessoes), self.copias_limite
        self.card_sessoes.value_label.setText(f"<b>{count} / {limit}</b>")
        if count >= limit: color = COLOR_DANGER
        elif count > limit * 0.8: color = COLOR_WARNING
        else: color = COLOR_SUCCESS
        self.card_sessoes.value_label.setStyleSheet(f"color: {color}; font-size: 18px; font-weight: 700; background:transparent;")
        is_limit_reached = count >= limit
        self.btn_add_sessao.setEnabled(not is_limit_reached)
        self.entry_sessao.setEnabled(not is_limit_reached)
        self.entry_sessao.setPlaceholderText("已达到会话数量上限" if is_limit_reached else "例如：+5511987654321")

    def carregar_info_painel(self):
        self.copias_limite = self.dados_chave.get('limite_sessoes', 1)
        chave_display = f"**** **** {self.chave_acesso[-4:]}"
        self.card_chave.value_label.setText(f"<b>{chave_display}</b>")
        self.card_chave.setToolTip(self.chave_acesso)
        try:
            validade_calculada = self.dados_chave.get('validade_calculada')
            if validade_calculada == "Permanente":
                self.card_validade.value_label.setText("<b>永久</b>")
                self.card_validade.value_label.setStyleSheet(f"color: {COLOR_SUCCESS}; font-size: 18px; font-weight: 700; background:transparent;")
            elif validade_calculada:
                # Tenta formatar a data para DD/MM/YYYY
                try:
                    # Se estiver em formato YYYY-MM-DD
                    validade_dt = datetime.strptime(validade_calculada, '%Y-%m-%d').date()
                except ValueError:
                    try:
                         # Se já estiver em formato DD/MM/YYYY
                         validade_dt = datetime.strptime(validade_calculada, '%d/%m/%Y').date()
                    except ValueError:
                         validade_dt = None
                
                if validade_dt:
                    if datetime.now().date() > validade_dt:
                        self.card_validade.value_label.setText("<b>已过期</b>")
                        color = COLOR_DANGER
                    else:
                        # Exibe sempre DD/MM/YYYY
                        self.card_validade.value_label.setText(f"<b>{validade_dt.strftime('%d/%m/%Y')}</b>")
                        dias_restantes = (validade_dt - datetime.now().date()).days
                        if dias_restantes < 7: color = COLOR_DANGER
                        elif dias_restantes < 30: color = COLOR_WARNING
                        else: color = COLOR_SUCCESS
                    self.card_validade.value_label.setStyleSheet(f"color: {color}; font-size: 18px; font-weight: 700; background:transparent;")
                else: 
                     raise ValueError("Formato de data desconhecido")
            else: raise ValueError("Data de validade não encontrada.")
            
        except (ValueError, TypeError):
            self.card_validade.value_label.setText("<b>无效</b>")
            self.card_validade.value_label.setStyleSheet(f"color: {COLOR_DANGER}; font-size: 18px; font-weight: 700; background:transparent;")
        self._atualizar_contador_sessoes()
        
    @pyqtSlot(dict)
    def atualizar_dados_licenca_realtime(self, novos_dados):
        if not novos_dados: return
        print(f"DEBUG: atualizar_dados_licenca_realtime recebido: {novos_dados}")
        self.dados_chave.update(novos_dados)
        
        # Recalcula validade_calculada sempre que houver update (pois pode ter vindo 'validade' crua)
        validade_str = self.dados_chave.get('validade', '')
        if validade_str:
             self.dados_chave['validade_calculada'] = "Permanente" if str(validade_str).lower() == "permanente" else validade_str
             
        self.carregar_info_painel()

    def adicionar_nova_sessao_ui(self):
        sid = self.entry_sessao.text().strip()
        self._processar_adicionar_sessao(sid)
        self.entry_sessao.clear()

    @pyqtSlot(str)
    def handle_add_session_request(self, sid):
        print(f"DEBUG: Recebida solicitação remota para adicionar a sessão: {sid}")
        self._processar_adicionar_sessao(sid)
    
    @pyqtSlot(str)
    def handle_remove_session_request(self, sid):
        print(f"DEBUG: Recebida solicitação remota para remover a sessão: {sid}")
        self._processar_exclusao_sessao(sid)
        
    @pyqtSlot(str)
    def handle_restart_session_request(self, sid):
        print(f"DEBUG: Recebida solicitação remota para reiniciar a sessão: {sid}")
        if sid in self.sessoes:
            frame = self.sessoes[sid]
            frame.reiniciar_worker()

    def _processar_adicionar_sessao(self, sid):
        if not sid.startswith("+") or not sid[1:].isdigit():
            QMessageBox.critical(self, "❌ 输入无效", "电话号码必须是国际格式，例如：+5511987654321")
            return
        if sid in self.sessoes:
            QMessageBox.warning(self, "⚠️ 会话已存在", f"会话 '{sid}' 已在列表中。")
            return
        if len(self.sessoes) >= self.copias_limite:
            QMessageBox.critical(self, "❌ 达到上限", f"您已达到 {self.copias_limite} 个会话的上限。")
            return
        self.criar_frame_sessao(sid, is_auto_load=False)
        self.update_grid_layout()

    def carregar_sessoes_existentes(self):
        sessoes_encontradas = [os.path.basename(s_file).replace('.session', '') for s_file in glob.glob(os.path.join(DATA_DIR, '*.session')) if os.path.basename(s_file).replace('.session', '').startswith('+')]
        if not sessoes_encontradas:
            self.update_grid_layout()
            return
        if len(sessoes_encontradas) > self.copias_limite:
            QMessageBox.warning(self, "⚠️ 许可证限制", f"检测到 {len(sessoes_encontradas)} 个已保存的会话，但您的许可证仅允许 {self.copias_limite} 个。\n\n所有会话已加载，但您需要删除多余的会话才能添加新会话。")
        for sid in sessoes_encontradas:
            if sid not in self.sessoes:
                self.criar_frame_sessao(sid, is_auto_load=True)
        self.update_grid_layout()

    @pyqtSlot(str)
    def remover_sessao(self, sid):
        msg_box = QMessageBox(self)
        msg_box.setWindowTitle("🗑️ 移除会话")
        msg_box.setText(f"您确定要永久移除会话 <b>{sid}</b> 及其所有数据吗？\n\n此操作无法撤销，所有相关文件将被删除。")
        msg_box.setIcon(QMessageBox.Icon.Question)
        
        # Localized buttons
        btn_yes = msg_box.addButton("确定", QMessageBox.ButtonRole.YesRole)
        btn_no = msg_box.addButton("取消", QMessageBox.ButtonRole.NoRole)
        msg_box.setDefaultButton(btn_no)
        
        # Apply style to ensure visibility of buttons
        msg_box.setStyleSheet(f"""
            QMessageBox {{ background-color: {COLOR_BACKGROUND}; }}
            QLabel {{ color: {COLOR_TEXT_PRIMARY}; font-size: 13px; }}
            QPushButton {{
                background-color: #E2E8F0; color: #1E293B; border: 1px solid #CBD5E1;
                padding: 6px 15px; border-radius: 6px; min-width: 60px;
            }}
            QPushButton:hover {{ background-color: #CBD5E1; }}
        """)
        
        msg_box.exec()
        
        if msg_box.clickedButton() == btn_yes:
            self._processar_exclusao_sessao(sid)

    def _processar_exclusao_sessao(self, sid):
        frame_to_remove = self.sessoes.get(sid)
        if not frame_to_remove: return
        self.sessoes.pop(sid)
        self.update_grid_layout()
        self._atualizar_contador_sessoes()
        if hasattr(frame_to_remove, 'thread') and frame_to_remove.thread and frame_to_remove.thread.isRunning():
            frame_to_remove.thread.finished.connect(lambda: self._finalizar_remocao_sessao(sid, frame_to_remove))
            frame_to_remove.shutdown()
        else: self._finalizar_remocao_sessao(sid, frame_to_remove)

    def _finalizar_remocao_sessao(self, sid, frame):
        try:
            if not firebase_admin._apps: backend.inicializar_firebase()
            ref = db.reference(f'robot_data/{self.chave_acesso}/sessoes_ativas/{sid}')
            ref.delete()
        except Exception as e:
            print(f"Erro ao remover dados da sessão {sid} do Firebase: {e}")
        self._remover_arquivos_sessao_sync(sid)
        frame.deleteLater()
    
    def _remover_arquivos_sessao_sync(self, sid):
        suffixes_to_remove = [".session", ".session-journal", "_notes.txt", NUMEROS_SUFFIX, ENVIADOS_SUFFIX, CONTAGEM_DIARIA_SUFFIX, LOG_SUFFIX, DEVICE_INFO_SUFFIX, API_INFO_SUFFIX, '_limite_diario.txt', '_pausa.txt', '_erros.txt']
        for suffix in suffixes_to_remove:
            try:
                f_path = get_session_filepath(sid, suffix)
                if os.path.exists(f_path): os.remove(f_path)
            except OSError: pass
        for f_path in glob.glob(os.path.join(DATA_DIR, f"{sid}{TEXTO_PREFIX}*.txt")):
            try:
                if os.path.exists(f_path): os.remove(f_path)
            except OSError: pass

    @pyqtSlot()
    def on_thread_finished(self):
        sender_thread = self.sender()
        if sender_thread in self.threads_to_close:
            self.threads_to_close.remove(sender_thread)
        if not self.threads_to_close:
            QApplication.instance().quit()

    def open_support_link(self):
        QDesktopServices.openUrl(QUrl("https://t.me/qszs00001"))

    def criar_frame_sessao(self, sid, is_auto_load):
        frame = SessionFrame(sid, self, is_auto_load)
        frame.remove_requested.connect(self.remover_sessao)
        self.sessoes[sid] = frame
        self._atualizar_contador_sessoes()


    @pyqtSlot(str)
    def filtrar_sessoes(self, texto):
        self.update_grid_layout()

    @pyqtSlot(str, str, queue.Queue)
    def handle_get_input_request(self, title, message, q):
        # Customizing QInputDialog for Localization
        dialog = QInputDialog(self)
        dialog.setWindowTitle(title)
        dialog.setLabelText(message)
        dialog.setTextValue("")
        dialog.setOkButtonText("确定") # OK -> 确定
        dialog.setCancelButtonText("取消") # Cancel -> 取消
        
        # Apply strict styling
        dialog.setStyleSheet(f"""
            QDialog {{ background-color: {COLOR_BACKGROUND}; }}
            QLabel {{ color: {COLOR_TEXT_PRIMARY}; font-size: 14px; }}
            QLineEdit {{ 
                border: 2px solid {COLOR_PRIMARY}; 
                border-radius: 8px; 
                padding: 8px; 
                font-size: 14px;
                color: {COLOR_TEXT_PRIMARY};
            }}
            QPushButton {{
                background-color: #E2E8F0; color: #1E293B; border: 1px solid #CBD5E1;
                padding: 6px 15px; border-radius: 6px; min-width: 60px;
            }}
            QPushButton:hover {{ background-color: #CBD5E1; }}
        """)

        if dialog.exec():
            q.put(dialog.textValue())
        else:
            q.put(None)

    def _iniciar_listener_comandos_app(self):
        listener_thread = threading.Thread(target=self._escutar_comandos_app, daemon=True)
        listener_thread.start()

    def _escutar_comandos_app(self):
        try:
            if not firebase_admin._apps: backend.inicializar_firebase()
            commands_ref = db.reference(f'robot_data/{self.chave_acesso}/commands')
            commands_ref.listen(self._app_command_callback)
        except Exception as e:
            print(f"ERRO CRÍTICO no ouvinte de comandos da App: {e}")

    def _app_command_callback(self, event):
        if event.path == "/" or event.data is None: return
        command_id = event.path.strip("/")
        command_data = event.data
        if not command_data or not isinstance(command_data, dict): return
        
        action = command_data.get('action')
        command_ref = db.reference(f'robot_data/{self.chave_acesso}/commands/{command_id}')

        try:
            if action == 'add_session':
                new_sid = command_data.get('sessionIdToAdd')
                if new_sid: self.app_signals.add_session.emit(new_sid)
            
            elif action == 'remove_session':
                sid = command_data.get('sessionId')
                if sid: self.app_signals.remove_session.emit(sid)

            elif action == 'restart_session':
                sid = command_data.get('sessionId')
                if sid: self.app_signals.restart_session.emit(sid)
            
            command_ref.delete()
        except Exception as e:
            print(f"Erro ao processar/deletar comando {command_id}: {e}")

    def resizeEvent(self, event):
        super().resizeEvent(event)
        QTimer.singleShot(50, self.update_grid_layout)

    def closeEvent(self, event):
        reply = QMessageBox(self)
        reply.setWindowTitle("退出应用")
        reply.setText("确定要退出智能营销系统吗？\n\n所有正在进行的任务都将停止。")
        reply.setIcon(QMessageBox.Icon.Question)
        
        # Add localized buttons
        btn_yes = reply.addButton("确定", QMessageBox.ButtonRole.YesRole)
        btn_no = reply.addButton("取消", QMessageBox.ButtonRole.NoRole)
        reply.setDefaultButton(btn_no)
        
        reply.setStyleSheet(f"""
            QMessageBox {{ background-color: {COLOR_BACKGROUND}; }}
            QLabel {{ color: {COLOR_TEXT_PRIMARY}; font-size: 13px; }}
            QPushButton {{
                background-color: #E2E8F0; color: #1E293B; border: 1px solid #CBD5E1;
                padding: 6px 15px; border-radius: 6px; min-width: 60px;
            }}
            QPushButton:hover {{ background-color: #CBD5E1; }}
        """)
        
        reply.exec()
        
        if reply.clickedButton() == btn_yes:
            self.threads_to_close = [sf.thread for sf in self.sessoes.values() if hasattr(sf, 'thread') and sf.thread and sf.thread.isRunning()]
            if not self.threads_to_close:
                event.accept()
                return
            self.hide()
            event.ignore()
            for thread in self.threads_to_close: thread.finished.connect(self.on_thread_finished)
            for sf in self.sessoes.values():
                if hasattr(sf, 'shutdown'): sf.shutdown()
        else:
            event.ignore()


# ==============================================================================
# --- BLOCO DE EXECUÇÃO PRINCIPAL ---
# ==============================================================================

def obter_chave_licenca():
    data_dir = get_data_dir()
    caminho_licenca = os.path.join(data_dir, 'licenca.key')
    chave = ler_conteudo_arquivo(caminho_licenca)
    while not chave:
        dialog = QInputDialog()
        chave, ok = dialog.getText(None, "🔑 产品激活", "请输入您的许可证密钥：")
        if ok and chave:
            salvar_conteudo_arquivo(caminho_licenca, chave)
            return chave.strip()
        elif not ok:
            return None
    return chave

def main():
    # Parse command line arguments
    parser = argparse.ArgumentParser()
    parser.add_argument("--mac", help="Force MAC address for license validation")
    args, unknown = parser.parse_known_args()
    mac_forcado = args.mac

    try:
        app = QApplication(sys.argv)
        app.setStyleSheet(STYLESHEET)
        font = QFont("Microsoft YaHei UI", 9)
        app.setFont(font)
        while True:
            chave_usuario = obter_chave_licenca()
            if not chave_usuario:
                QMessageBox.warning(None, "❌ 激活已取消", "用户取消了产品激活。")
                sys.exit(0)
            try:
                valida, dados_ou_msg = backend.checar_licenca_e_ativar(chave_usuario, mac_forcado=mac_forcado)
            except Exception as e:
                QMessageBox.critical(None, "⚠️ 验证失败", f"验证许可证时发生意外错误: {e}")
                sys.exit(1)
            if valida:
                dados_chave_final = dados_ou_msg
                window = App(dados_chave=dados_chave_final)
                window.show()
                sys.exit(app.exec())
            else:
                msg_box = QMessageBox()
                msg_box.setIcon(QMessageBox.Icon.Critical)
                msg_box.setWindowTitle("❌ 许可证错误")
                msg_box.setText(f"许可证验证失败: {dados_ou_msg}")
                btn_tentar_novamente = msg_box.addButton("🔄 重试", QMessageBox.ButtonRole.AcceptRole)
                msg_box.addButton("🚪 退出", QMessageBox.ButtonRole.RejectRole)
                msg_box.exec()
                if msg_box.clickedButton() == btn_tentar_novamente:
                    caminho_licenca = os.path.join(get_data_dir(), 'licenca.key')
                    if os.path.exists(caminho_licenca):
                        try:
                            os.remove(caminho_licenca)
                        except OSError as e:
                            QMessageBox.critical(None, "❌ 错误", f"无法删除无效的许可证密钥: {e}")
                else:
                    sys.exit(0)
    except Exception as e:
        QMessageBox.critical(None, "💥 致命错误", f"程序遇到意外错误: {e}")
        sys.exit(1)

if __name__ == "__main__":
    if sys.platform == "win32":
        pass
    else:
        sys.argv.extend(["--no-sandbox", "--disable-dev-shm-usage"])
    main()