# backend.py (versão final com gerenciamento de API 100% via Firebase)
# -*- coding: utf-8 -*-

print("DEBUG: backend.py está sendo carregado.")
from telethon.sync import TelegramClient
from telethon.sessions import StringSession
from telethon.errors import (
    SessionPasswordNeededError, ChatWriteForbiddenError, FloodWaitError,
    PeerFloodError, UserDeactivatedBanError, PhoneNumberBannedError,
    UserPrivacyRestrictedError, UserNotMutualContactError, PhoneCodeInvalidError,
    ApiIdInvalidError
)
from telethon.tl.functions.contacts import ImportContactsRequest
from telethon.tl.types import InputPhoneContact
from telethon.tl import functions, types
import sys
import subprocess
import re
import time
import os
import uuid
import random
import threading
from datetime import datetime
import json
import asyncio
import re
import glob

# ==================== NOVA INTEGRAÇÃO COM FIREBASE ====================
import firebase_admin
from firebase_admin import credentials, db
# --------------------------------------------------------------------

# ==================== CATÁLOGO DE CHAVES API (FALLBACK) ====================
# A lista estática agora está vazia. O robô depende 100% do Firebase.
API_CATALOG_STATIC = []

# Variável global para armazenar o catálogo carregado do Firebase
API_CATALOG = []
# ----------------------------------------------------------------

# --- Funções de Diretório e Arquivos ---
print("DEBUG: Definindo funções de diretório e arquivos.")
def get_data_dir():
    app_name = "Conexao32"
    try:
        if sys.platform == "win32": base_path = os.getenv('APPDATA', os.path.expanduser("~"))
        elif sys.platform == "darwin": base_path = os.path.expanduser('~/Library/Application Support')
        else: base_path = os.getenv('XDG_CONFIG_HOME', os.path.expanduser('~/.config'))
        app_data_path = os.path.join(base_path, app_name)
        os.makedirs(app_data_path, exist_ok=True)
        return app_data_path
    except Exception:
        local_fallback_path = os.path.abspath(app_name)
        os.makedirs(local_fallback_path, exist_ok=True)
        return local_fallback_path
DATA_DIR = get_data_dir()

def resource_path(relative_path):
    try:
        # PyInstaller cria um diretório temporário e armazena o caminho em _MEIPASS
        base_path = sys._MEIPASS
    except Exception:
        # Se não estiver empacotado, use o diretório do script atual
        base_path = os.path.abspath(os.path.dirname(__file__))
    return os.path.join(base_path, relative_path)

NUMEROS_SUFFIX = '_numeros.txt'; ENVIADOS_SUFFIX = '_enviados.txt'; TEXTO_PREFIX = '_texto_'
CONTAGEM_DIARIA_SUFFIX = '_contagem_diaria.json'; LOG_SUFFIX = '_log.txt'
DEVICE_INFO_SUFFIX = '_device_info.json'; API_INFO_SUFFIX = '_api_info.json'
ERROS_SUFFIX = '_erros.txt'

def get_session_filepath(session_id, suffix):
    return os.path.join(DATA_DIR, f"{session_id}{suffix}")

def log_session_activity(session_id, message_type, message_content):
    log_file_path = get_session_filepath(session_id, LOG_SUFFIX)
    timestamp = datetime.now().strftime('%Y-%m-%d %H:%M:%S')
    prefix = ""
    if message_type == "info": prefix = "信息: "
    elif message_type == "warn": prefix = "警告: "
    elif message_type == "error": prefix = "错误: "
    with open(log_file_path, 'a', encoding='utf-8') as f:
        f.write(f"[{timestamp}] {prefix}{message_content}\n")

def get_machine_id():
    try:
        # Tenta pegar o MAC usando o comando getmac (Windows)
        output = subprocess.check_output("getmac", shell=True).decode('cp850', errors='ignore')
        # Procura por padrão de MAC XX-XX-XX-XX-XX-XX
        match = re.search(r'([0-9A-F]{2}-[0-9A-F]{2}-[0-9A-F]{2}-[0-9A-F]{2}-[0-9A-F]{2}-[0-9A-F]{2})', output, re.IGNORECASE)
        if match:
            # Retorna apenas os caracteres, sem hífens, em maiúsculo
            return match.group(1).replace('-', '').upper()
    except Exception as e:
        print(f"Erro ao usar getmac: {e}")
    
    # Fallback para o método original
    mac_hex = f'{uuid.getnode():012X}'
    return mac_hex

def ler_conteudo_arquivo(caminho_arquivo):
    if not os.path.exists(caminho_arquivo): return ""
    try:
        with open(caminho_arquivo, 'r', encoding='utf-8') as f: return f.read().strip()
    except Exception: return ""

def salvar_conteudo_arquivo(caminho_arquivo, conteudo):
    try:
        with open(caminho_arquivo, 'w', encoding='utf-8') as f: f.write(conteudo)
        return True
    except Exception as e: print(f"保存文件 {caminho_arquivo} 时出错: {e}"); return False

# ==================== FUNÇÕES DE LICENÇA E API COM FIREBASE ====================
print("DEBUG: Definindo funções de licença Firebase e API.")

def carregar_catalogo_api():
    """
    Carrega o catálogo de APIs do Firebase.
    """
    global API_CATALOG
    firebase_keys = []
    try:
        if firebase_admin._apps:
            ref = db.reference('api_catalog')
            firebase_catalog = ref.get()
            if firebase_catalog and isinstance(firebase_catalog, dict):
                firebase_keys = [{"api_id": int(v['api_id']), "api_hash": v['api_hash']} for k, v in firebase_catalog.items() if 'api_id' in v and 'api_hash' in v]
                print(f"DEBUG: Carregados {len(firebase_keys)} chaves de API do Firebase.")
            else:
                print("DEBUG: Nenhum catálogo de API encontrado no Firebase. Verifique o painel de administração.")
        else:
            print("DEBUG: Firebase ainda não inicializado, pulando carregamento de chaves de API.")
    except Exception as e:
        print(f"DEBUG: Erro ao carregar catálogo de API do Firebase: {e}.")

    API_CATALOG = firebase_keys

def inicializar_firebase():
    """Inicializa o app do Firebase e carrega o catálogo de API."""
    print("DEBUG: inicializar_firebase() chamada.")
    if not firebase_admin._apps:
        try:
            # ############################################################### #
            # --- AJUSTE CRÍTICO DE CONEXÃO ---
            # A função `resource_path` agora garante que o arquivo
            # `serviceAccountKey.json` seja encontrado, não importa como
            # o script é executado.
            # ############################################################### #
            cred_path = resource_path("serviceAccountKey.json")
            print(f"DEBUG: Tentando carregar credenciais de: {cred_path}")
            if not os.path.exists(cred_path):
                raise FileNotFoundError(f"Arquivo de credenciais 'serviceAccountKey.json' não encontrado. Certifique-se de que ele está na mesma pasta que o backend.py.")
            
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred, {
                'databaseURL': 'https://milmotanhas-default-rtdb.firebaseio.com'
            })
            print("DEBUG: Firebase inicializado com sucesso!")
        except Exception as e:
            print(f"DEBUG: Erro ao inicializar Firebase: {e}")
            raise ConnectionError(f"Não foi possível conectar ao servidor de licenças. Verifique o arquivo 'serviceAccountKey.json' e a sua conexão com a internet.\nDetalhe: {e}")
    
    # Sempre carrega/atualiza o catálogo de API após a inicialização
    carregar_catalogo_api()


def checar_licenca_e_ativar(chave_licenca, mac_forcado=None):
    print(f"DEBUG: checar_licenca_e_ativar() chamada para chave: {chave_licenca} (MAC forçado: {mac_forcado})")
    try:
        inicializar_firebase()
    except Exception as e:
        print(f"DEBUG: Erro inicializar_firebase() dentro de checar_licenca_e_ativar: {e}")
        return False, str(e)

    if not chave_licenca:
        return False, "A chave de licença não foi fornecida."

    ref = db.reference(f'licenses/{chave_licenca}')
    dados_licenca_firebase = ref.get()

    if not dados_licenca_firebase:
        return False, f"A chave de licença '{chave_licenca}' é inválida ou não foi encontrada."

    if dados_licenca_firebase.get("status") == "INATIVA":
        return False, "Esta licença está desativada. Entre em contato com o suporte."

    validade_str = dados_licenca_firebase.get("validade", "")
    if validade_str.lower() != "permanente":
        try:
            data_validade = datetime.strptime(validade_str, '%Y-%m-%d').date()
            if datetime.now().date() > data_validade:
                return False, f"Sua licença expirou em {data_validade.strftime('%d/%m/%Y')}."
        except (ValueError, TypeError):
            return False, "O formato da data de validade da licença é inválido. Contate o suporte."


    if mac_forcado:
        # Limpa o MAC forçado para garantir formato apenas HEX (sem : ou -)
        current_machine_id = re.sub(r'[^0-9A-F]', '', mac_forcado.upper())
        print(f"DEBUG: Usando MAC forçado pelo Dashboard: {current_machine_id}")
    else:
        current_machine_id = get_machine_id()
    
    authorized_id = dados_licenca_firebase.get("mac_autorizado", "").strip()
    
    # Normaliza o ID autorizado para comparação (remove : e -, converte para maiúsculo)
    authorized_id_normalized = re.sub(r'[^0-9A-F]', '', authorized_id.upper())

    if not authorized_id:
        try:
            ref.update({'mac_autorizado': current_machine_id, 'limite_sessoes': 1}) # Adiciona limite padrão se não houver
            dados_licenca_firebase['mac_autorizado'] = current_machine_id
        except Exception as e:
            return False, f"Falha ao ativar a licença nesta máquina. Verifique a conexão com a internet. Erro: {e}"
    elif authorized_id_normalized != current_machine_id:
        return False, (f"Esta licença está em uso em outra máquina.\n"
                      f"MAC Autorizado: ...{authorized_id[-6:]}\n"
                      f"MAC Atual: ...{current_machine_id[-6:]}")

    dados_licenca_firebase['validade_calculada'] = "Permanente" if validade_str.lower() == "permanente" else validade_str
    dados_licenca_firebase['chave'] = chave_licenca
    if 'limite_sessoes' not in dados_licenca_firebase:
        dados_licenca_firebase['limite_sessoes'] = 1 # Garante que o limite exista

    return True, dados_licenca_firebase
# --------------------------------------------------------------------

print("DEBUG: Definindo funções de contagem e arquivos de sessão.")
def ler_contagem_diaria(session_id):
    caminho_contagem = get_session_filepath(session_id, CONTAGEM_DIARIA_SUFFIX); hoje_str = datetime.now().strftime('%Y-%m-%d')
    if not os.path.exists(caminho_contagem): return 0
    try:
        with open(caminho_contagem, 'r', encoding='utf-8') as f: dados = json.load(f)
        if dados.get("data") != hoje_str: return 0
        return dados.get("contagem", 0)
    except: return 0

def salvar_contagem_diaria(session_id, contagem):
    caminho_contagem = get_session_filepath(session_id, CONTAGEM_DIARIA_SUFFIX); hoje_str = datetime.now().strftime('%Y-%m-%d')
    dados = {"data": hoje_str, "contagem": contagem}; salvar_conteudo_arquivo(caminho_contagem, json.dumps(dados, indent=4))

def ler_textos_sessao(session_id):
    textos = []
    for i in range(1, 6):
        caminho = get_session_filepath(session_id, f"{TEXTO_PREFIX}{i}.txt"); conteudo = ler_conteudo_arquivo(caminho)
        if conteudo: textos.append(conteudo)
    if not textos: raise FileNotFoundError(f"未找到会话 {session_id} 的消息文件。")
    return textos

def ler_enviados_sessao(session_id):
    caminho_enviados = get_session_filepath(session_id, ENVIADOS_SUFFIX); conteudo = ler_conteudo_arquivo(caminho_enviados)
    return [l.strip() for l in conteudo.splitlines() if l.strip()]

def ler_erros_sessao(session_id):
    caminho_erros = get_session_filepath(session_id, ERROS_SUFFIX)
    conteudo = ler_conteudo_arquivo(caminho_erros)
    erros = []
    for line in conteudo.splitlines():
        line = line.strip()
        if line:
            parts = line.split('|', 1)
            numero = parts[0]
            mensagem = parts[1] if len(parts) > 1 else "Erro desconhecido"
            erros.append({"numero": numero, "mensagem": mensagem})
    return erros

def ler_numeros_sessao(session_id):
    caminho_numeros = get_session_filepath(session_id, NUMEROS_SUFFIX); conteudo = ler_conteudo_arquivo(caminho_numeros)
    enviados = set(ler_enviados_sessao(session_id))
    erros_numeros = {e["numero"] for e in ler_erros_sessao(session_id)} 
    
    return [l.strip().replace('+', '') for l in conteudo.splitlines() if l.strip() and l.strip().replace('+', '').isdigit() and l.strip().replace('+', '') not in enviados and l.strip().replace('+', '') not in erros_numeros]

def salvar_erro_sessao(session_id, numero, mensagem_erro=""):
    caminho_erros = get_session_filepath(session_id, ERROS_SUFFIX)
    try:
        with open(caminho_erros, 'a', encoding='utf-8') as f: f.write(f'{numero}|{mensagem_erro}\n')
    except Exception as e: print(f"Erro ao salvar erro para {numero}: {e}")

def remover_numero_do_arquivo_sessao(session_id, numero):
    caminho_numeros = get_session_filepath(session_id, NUMEROS_SUFFIX); lines = []
    try:
        with open(caminho_numeros, 'r', encoding='utf-8') as f: lines = f.readlines()
    except FileNotFoundError: pass
    lines_filtered = [line for line in lines if line.strip().replace('+', '') != numero]
    with open(caminho_numeros, 'w', encoding='utf-8') as f: f.writelines(lines_filtered)

def salvar_enviado_sessao(session_id, numero):
    caminho_enviados = get_session_filepath(session_id, ENVIADOS_SUFFIX)
    try:
        with open(caminho_enviados, 'a', encoding='utf-8') as f: f.write(f'{numero}\n')
    except: pass

print("DEBUG: Definindo funções de conexão e login do Telegram.")
async def _create_client_connection(session_id):
    print(f"DEBUG: _create_client_connection() para {session_id}")
    session_file = os.path.join(DATA_DIR, session_id + ".session")
    api_info_path = get_session_filepath(session_id, API_INFO_SUFFIX)
    api_info = None
    
    if not API_CATALOG:
        carregar_catalogo_api()

    if os.path.exists(api_info_path):
        try:
            api_info = json.loads(ler_conteudo_arquivo(api_info_path))
            if not any(d.get('api_id') == api_info.get('api_id') for d in API_CATALOG):
                log_session_activity(session_id, "warn", f"A chave de API salva {api_info.get('api_id')} não está mais no catálogo. Selecionando uma nova.")
                api_info = None; os.remove(api_info_path)
        except (json.JSONDecodeError, TypeError, KeyError): api_info = None
    
    if not api_info:
        if not API_CATALOG: raise ValueError("O catálogo de API está vazio! Adicione chaves no painel de administração antes de iniciar o robô.")
        used_api_ids = set()
        for api_file in glob.glob(os.path.join(DATA_DIR, f"*{API_INFO_SUFFIX}")):
            try:
                data = json.loads(ler_conteudo_arquivo(api_file))
                if 'api_id' in data: used_api_ids.add(data['api_id'])
            except (json.JSONDecodeError, TypeError, KeyError): continue
        
        available_keys = [key for key in API_CATALOG if key.get('api_id') not in used_api_ids]
        if available_keys:
            api_info = random.choice(available_keys)
            log_session_activity(session_id, "info", f"Chave de API não utilizada encontrada. Selecionada: {api_info['api_id']}")
        else:
            api_info = random.choice(API_CATALOG)
            log_session_activity(session_id, "warn", f"Todas as chaves de API estão em uso. Reutilizando aleatoriamente: {api_info['api_id']}")
        
        salvar_conteudo_arquivo(api_info_path, json.dumps(api_info))
    
    client = TelegramClient(session_file, int(api_info['api_id']), api_info['api_hash'])
    return client, None, api_info

async def login_telegram(session_id, update_callback):
    print(f"DEBUG: login_telegram() para {session_id}")
    client, device_info, api_info = await _create_client_connection(session_id)
    try:
        update_callback(session_id, "log_info", f"正在连接会话 '{session_id}'...")
        log_session_activity(session_id, "info", f"正在连接会话 '{session_id}'...")
        await client.connect()
        if await client.is_user_authorized():
            me = await client.get_me()
            update_callback(session_id, "log_info", f"会话 '{me.first_name if me else session_id}' 已授权。")
            log_session_activity(session_id, "info", f"会话 '{me.first_name if me else session_id}' 已授权。")
            return client, me.first_name if me else session_id, device_info, api_info
        update_callback(session_id, "log_info", f"会话 '{session_id}' 需要验证。")
        log_session_activity(session_id, "info", f"会话 '{session_id}' 需要验证。")
        await client.send_code_request(session_id)
        code = update_callback(session_id, "get_input", "请输入 Telegram 收到的验证码：")
        if not code: raise Exception("用户取消登录。")
        try:
            await client.sign_in(phone=session_id, code=code)
            log_session_activity(session_id, "info", "验证码已输入，正在尝试登录。")
        except SessionPasswordNeededError:
            pwd = update_callback(session_id, "get_input", "此账号启用了两步验证。请输入密码：")
            if not pwd: raise Exception("用户取消登录。")
            await client.sign_in(password=pwd)
            log_session_activity(session_id, "info", "两步验证密码已输入。")
        me = await client.get_me()
        update_callback(session_id, "log_info", f"登录成功：'{me.first_name if me else session_id}'。")
        log_session_activity(session_id, "info", f"登录成功：'{me.first_name if me else session_id}'。")
        return client, me.first_name if me else session_id, device_info, api_info
    except (PhoneNumberBannedError, UserDeactivatedBanError) as e:
        update_callback(session_id, "log_error", f"登录失败：账号 {session_id} 被封禁。 ({type(e).__name__})")
        log_session_activity(session_id, "error", f"登录失败：账号 {session_id} 被封禁 ({type(e).__name__})。")
    except Exception as e:
        update_callback(session_id, "log_error", f"登录失败：{e}")
        log_session_activity(session_id, "error", f"登录失败：{e}")
    if client.is_connected(): await client.disconnect()
    return None, None, None, None

async def try_load_existing_session(session_id):
    print(f"DEBUG: try_load_existing_session() para {session_id}")
    max_retries = 3
    retry_delay = 5
    session_file = os.path.join(DATA_DIR, session_id + ".session")
    if not os.path.exists(session_file):
        return None, None, None, None

    for attempt in range(max_retries):
        try:
            client, device_info, api_info = await _create_client_connection(session_id)
            await asyncio.wait_for(client.connect(), timeout=20.0)
            if await client.is_user_authorized():
                me = await client.get_me()
                log_session_activity(session_id, "info", f"Sessão existente '{me.first_name}' carregada com sucesso na tentativa {attempt + 1}.")
                return client, me.first_name if me and me.first_name else session_id, device_info, api_info
            else:
                log_session_activity(session_id, "error", "Falha no carregamento: Sessão não autorizada.")
                await client.disconnect()
                return None, None, None, None
        except Exception as e:
            log_session_activity(session_id, "warn", f"Falha na tentativa {attempt + 1}/{max_retries} de carregar sessão: {e}")
            if 'client' in locals() and client.is_connected():
                await client.disconnect()
            if attempt < max_retries - 1:
                log_session_activity(session_id, "info", f"Aguardando {retry_delay} segundos para tentar novamente...")
                await asyncio.sleep(retry_delay)
            else:
                log_session_activity(session_id, "error", "Falha ao carregar sessão existente após várias tentativas.")
    return None, None, None, None

print("DEBUG: Definindo funções de ciclo de envio.")
async def executar_ciclo_envio(client, session_id, numeros_a_processar, limite_envios_ciclo, textos, update_callback, chave_acesso=None):
    total_envios_ciclo = 0
    total_falhas_ciclo = 0
    max_a_processar_neste_ciclo = min(limite_envios_ciclo, len(numeros_a_processar))
    update_callback(session_id, "log_info", f"开始发送循环，处理最多 {max_a_processar_neste_ciclo} 个联系人。")
    log_session_activity(session_id, "info", f"开始发送循环，处理最多 {max_a_processar_neste_ciclo} 个联系人。")

    for idx, num in enumerate(numeros_a_processar[:max_a_processar_neste_ciclo]):
        update_callback(session_id, "current_action_log", {
            "message": f"正在处理联系人：+{num}",
            "current_sent": total_envios_ciclo,
            "total_limit": max_a_processar_neste_ciclo,
            "pending": len(numeros_a_processar) - (idx + 1),
            "errors": total_falhas_ciclo
        })
        log_session_activity(session_id, "info", f"正在处理联系人：+{num}")
        contato_adicionado = None
        try:
            log_session_activity(session_id, "info", f"尝试将 +{num} 添加到联系人...")
            contact_to_add = InputPhoneContact(client_id=random.randrange(-2**63, 2**63 -1), phone='+' + num, first_name=str(uuid.uuid4().hex[:6]), last_name='')
            result = await client(ImportContactsRequest([contact_to_add]))
            
            if not result.users or not result.users[0]:
                update_callback(session_id, "log_warn", f"未找到联系人 +{num}。从列表中移除。")
                log_session_activity(session_id, "warn", f"未找到联系人 +{num}。")
                salvar_erro_sessao(session_id, num, "Contato não encontrado")
                remover_numero_do_arquivo_sessao(session_id, num)
                total_falhas_ciclo += 1
                continue
            
            contato_adicionado = result.users[0]
            log_session_activity(session_id, "info", f"已添加临时联系人 +{num} (ID: {contato_adicionado.id})。")
            await asyncio.sleep(random.randint(15, 30))
            texto_selecionado = random.choice(textos)
            update_callback(session_id, "log_info", f"正在向 +{num} 发送随机消息...")
            log_session_activity(session_id, "info", f"正在向 +{num} 发送随机消息...")
            
            await client.send_message(contato_adicionado, texto_selecionado)
            
            total_envios_ciclo += 1
            envios_feitos_hoje_atuais = ler_contagem_diaria(session_id) + 1
            salvar_contagem_diaria(session_id, envios_feitos_hoje_atuais)

            update_callback(session_id, "progress", {"current": total_envios_ciclo, "total": max_a_processar_neste_ciclo})
            update_callback(session_id, "current_action_log", {
                "message": f"成功！消息已发送至 +{num}。",
                "type": "success",
                "current_sent": total_envios_ciclo,
                "total_limit": max_a_processar_neste_ciclo,
                "pending": len(numeros_a_processar) - (idx + 1),
                "errors": total_falhas_ciclo
            })
            salvar_enviado_sessao(session_id, num)
            remover_numero_do_arquivo_sessao(session_id, num)
            log_session_activity(session_id, "info", f"消息成功发送至 +{num}。")
            
            if total_envios_ciclo < max_a_processar_neste_ciclo:
                pausa_min, pausa_max = 60, 120
                try:
                    pausa_config = ler_conteudo_arquivo(get_session_filepath(session_id, '_pausa.txt'))
                    if pausa_config:
                        p_min, p_max = map(int, pausa_config.split(','))
                        pausa_min, pausa_max = p_min, p_max
                except (ValueError, FileNotFoundError): pass
                actual_pause_duration = random.randint(pausa_min, pausa_max)
                update_callback(session_id, "start_pause", actual_pause_duration)
                update_callback(session_id, "log_info", f"暂停 {actual_pause_duration} 秒...")
                log_session_activity(session_id, "info", f"已暂停 {actual_pause_duration} 秒。")
                await asyncio.sleep(actual_pause_duration)
                update_callback(session_id, "end_pause", None)
        except (UserPrivacyRestrictedError, UserNotMutualContactError) as e:
            update_callback(session_id, "log_warn", f"失败：+{num} 有隐私限制。移除。")
            log_session_activity(session_id, "warn", f"失败：+{num} 有隐私限制。 ({type(e).__name__})")
            salvar_erro_sessao(session_id, num, f"隐私: {type(e).__name__}")
            remover_numero_do_arquivo_sessao(session_id, num)
            salvar_enviado_sessao(session_id, num)
            total_falhas_ciclo += 1
            continue
        except (FloodWaitError, PeerFloodError) as e:
            wait_time = getattr(e, 'seconds', 'N/A')
            update_callback(session_id, "log_error", f"Flood 错误：{e}。任务已中断。请等待 {wait_time} 秒。")
            log_session_activity(session_id, "error", f"Flood 错误：{e}。任务已中断。请等待 {wait_time} 秒。")
            salvar_erro_sessao(session_id, num, f"Flood/Peer Flood: {e}")
            raise
        except asyncio.CancelledError:
            update_callback(session_id, "log_warn", "操作已由用户取消。")
            log_session_activity(session_id, "warn", "操作已由用户取消。")
            raise
        except Exception as e:
            update_callback(session_id, "log_error", f"Erro: Falha inesperada ao enviar para +{num}: {e}")
            log_session_activity(session_id, "error", f"Falha inesperada ao enviar para +{num}: {e}")
            salvar_erro_sessao(session_id, num, f"Erro inesperado: {e}")
            total_falhas_ciclo += 1
            raise
        finally:
            if contato_adicionado: pass

    return total_envios_ciclo, total_falhas_ciclo

async def modo_envio_em_massa_normal(client, session_id, update_callback, chave_acesso=None):
    print(f"DEBUG: modo_envio_em_massa_normal() para {session_id}")
    update_callback(session_id, "status_change", "Sending")
    log_session_activity(session_id, "info", "进入群发模式。")
    update_callback(session_id, "log_info", "--- 开始群发模式 ---")
    try:
        limite_diario_usuario = 999
        try:
            config_limite = ler_conteudo_arquivo(get_session_filepath(session_id, '_limite_diario.txt'))
            if config_limite.isdigit(): limite_diario_usuario = int(config_limite)
        except (ValueError, FileNotFoundError): pass
        
        envios_feitos_hoje = ler_contagem_diaria(session_id)
        limite_restante_hoje = float('inf') if limite_diario_usuario == 0 else limite_diario_usuario - envios_feitos_hoje
        limite_str = '无限制' if limite_diario_usuario == 0 else str(limite_diario_usuario)
        update_callback(session_id, "log_info", f"每日限制设置为：{limite_str}")
        update_callback(session_id, "log_info", f"今日剩余：{'无限制' if limite_restante_hoje == float('inf') else int(limite_restante_hoje)}")
        log_session_activity(session_id, "info", f"每日限制：{limite_str}。剩余：{limite_restante_hoje}")
        
        if limite_diario_usuario > 0 and limite_restante_hoje <= 0:
            update_callback(session_id, "current_action_log", {"message": f"已达到每日 {limite_diario_usuario} 条发送限制。", "type": "warn"})
            log_session_activity(session_id, "warn", f"已达到每日 {limite_diario_usuario} 条发送限制。")
            return
        
        textos = ler_textos_sessao(session_id)
        numeros_filtrados = ler_numeros_sessao(session_id) 
        
        update_callback(session_id, "log_info", f"已加载 {len(textos)} 条消息和 {len(numeros_filtrados)} 个排队联系人。")
        if not numeros_filtrados:
            update_callback(session_id, "current_action_log", {"message": "没有新号码可发送。", "type": "warn"})
            log_session_activity(session_id, "warn", "没有新号码可发送。")
            return
            
        enviados, falhas = await executar_ciclo_envio(client, session_id, numeros_filtrados, int(limite_restante_hoje), textos, update_callback, chave_acesso)
        
        update_callback(session_id, "current_action_log", {
            "message": f"循环结束。已发送：{enviados}。失败：{falhas}。",
            "type": "success",
            "current_sent": enviados,
            "total_limit": limite_restante_hoje,
            "pending": len(ler_numeros_sessao(session_id)),
            "errors": len(ler_erros_sessao(session_id))
        })
        log_session_activity(session_id, "info", f"循环结束。已发送：{enviados}。失败：{falhas}。")
    except Exception as e:
        update_callback(session_id, "log_error", f"群发错误：{e}")
        log_session_activity(session_id, "error", f"群发错误：{e}")