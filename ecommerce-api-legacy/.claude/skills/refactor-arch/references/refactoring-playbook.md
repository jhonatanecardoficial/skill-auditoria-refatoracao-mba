# Playbook de Refatoração Arquitetural e Transformações

Este documento orienta a **Fase 3 (Refatoração)** da skill `refactor-arch`, fornecendo padrões concretos de transformação com exemplos de código **Antes / Depois** cobrindo Python e Node.js.

---

## Padrão 1: Eliminação de SQL Injection (Consultas Parametrizadas)

### Antes (Python / SQLite Inseguro):
```python
# Inseguro: vulnerável a injeção SQL via concatenação
cursor.execute("SELECT * FROM produtos WHERE id = " + str(id))
cursor.execute("INSERT INTO usuarios (nome, email) VALUES ('" + nome + "', '" + email + "')")
```

### Depois (Python / Parametrizado):
```python
# Seguro: utiliza placeholders e tupla de parâmetros
cursor.execute("SELECT * FROM produtos WHERE id = ?", (id,))
cursor.execute("INSERT INTO usuarios (nome, email) VALUES (?, ?)", (nome, email))
```

---

## Padrão 2: Decomposição de God Class / God Module em Camadas MVC

### Antes (Node.js / Monólito em `AppManager.js`):
```javascript
// AppManager.js centralizando conexão, tabelas, rotas e regras
class AppManager {
  initDb() { this.db.run("CREATE TABLE ..."); }
  setupRoutes(app) {
    app.post('/api/checkout', (req, res) => {
      this.db.get("SELECT ...", (err, course) => {
        this.db.run("INSERT ...", (err) => { res.send("OK"); });
      });
    });
  }
}
```

### Depois (Node.js / MVC Separado):
```javascript
// models/course.model.js
class CourseModel {
  static async findById(db, id) {
    return new Promise((resolve, reject) => {
      db.get("SELECT * FROM courses WHERE id = ? AND active = 1", [id], (err, row) => err ? reject(err) : resolve(row));
    });
  }
}

// controllers/checkout.controller.js
class CheckoutController {
  constructor(checkoutService) { this.service = checkoutService; }
  async handle(req, res, next) {
    try {
      const result = await this.service.execute(req.body);
      return res.status(200).json(result);
    } catch (err) { next(err); }
  }
}

// routes/checkout.routes.js
const router = express.Router();
router.post('/checkout', (req, res, next) => checkoutController.handle(req, res, next));
```

---

## Padrão 3: Externalização de Configurações e Segredos (Fail-Closed e Zero Fallbacks Estáticos)

Nunca utilize strings literais como fallback de `SECRET_KEY`, senhas ou chaves de API (`os.getenv("SECRET_KEY", "dev-...")`): como o código reside no repositório, um fallback estático público permite que qualquer atacante faça **forja offline de tokens administrativos** sem conhecer nenhuma senha. Da mesma forma, variáveis de ambiente (`ENVIRONMENT`/`NODE_ENV`) DEVEM falhar de forma fechada (**Fail-Closed**), assumindo `"production"` quando ausentes ou vazias.

### Antes (Hardcoded no arquivo de aplicação ou fallback estático/fail-open):
```python
# app.py / settings.py (INSEGURO)
app.config["SECRET_KEY"] = os.getenv("SECRET_KEY", "dev-fallback-key-only")  # Permite forja de token!
ENVIRONMENT = os.getenv("ENVIRONMENT", "development")  # Fail-open!
```

### Depois (Isolado em `config/settings.py` com CSPRNG efêmero e Fail-Closed):
```python
# config/settings.py
import os
import secrets

class Config:
    SECRET_KEY = (os.getenv("SECRET_KEY") or "").strip() or secrets.token_hex(32)
    DEBUG = (os.getenv("FLASK_DEBUG") or "False").strip().lower() in ("true", "1")
    DATABASE_PATH = (os.getenv("DATABASE_PATH") or "loja.db").strip()
    ENVIRONMENT = (os.getenv("ENVIRONMENT") or "production").strip().lower()
    SMTP_USER = os.getenv("SMTP_USER", "")
    SMTP_PASSWORD = os.getenv("SMTP_PASSWORD", "")

# app.py
from config.settings import Config
app.config.from_object(Config)
```

```javascript
// Node.js equivalente: src/config/config.js (Fail-Closed e sem segredos estáticos)
const config = {
  port: parseInt(process.env.PORT || "3000", 10),
  dbPath: process.env.DB_PATH || ":memory:",
  dbUser: process.env.DB_USER || "",
  dbPass: process.env.DB_PASS || "",
  paymentGatewayKey: process.env.PAYMENT_GATEWAY_KEY || "",
  smtpUser: process.env.SMTP_USER || "",
  nodeEnv: (process.env.NODE_ENV || "production").trim().toLowerCase()
};
```

---

## Padrão 4: Criptografia Forte e Proteção de Dados Sensíveis

### Antes (Inseguro: MD5 sem salt e vazamento de senha no retorno):
```python
# models.py
def set_password(self, pwd):
    self.password = hashlib.md5(pwd.encode()).hexdigest()

def to_dict(self):
    return {'id': self.id, 'name': self.name, 'password': self.password}
```

### Depois (Seguro: Werkzeug / bcrypt e omissão de credencial):
```python
# models.py
from werkzeug.security import generate_password_hash, check_password_hash

def set_password(self, pwd):
    self.password = generate_password_hash(pwd)

def check_password(self, pwd):
    return check_password_hash(self.password, pwd)

def to_dict(self):
    # Nunca retorna a senha ou seu hash
    return {'id': self.id, 'name': self.name, 'email': self.email, 'role': self.role}
```

---

## Padrão 5: Desacoplamento de Regras de Negócio dos Controllers

### Antes (Lógica de pedido e notificações no controller):
```python
# controllers.py
def criar_pedido():
    # Loop de cálculo, alteração de estoque e prints manuais de SMS/Email
    for item in itens: ...
    print("ENVIANDO EMAIL...")
    print("ENVIANDO SMS...")
```

### Depois (Serviço de Domínio orquestrado):
```python
# services/pedido_service.py
class PedidoService:
    def __init__(self, pedido_repo, produto_repo, notification_service):
        self.pedido_repo = pedido_repo
        self.produto_repo = produto_repo
        self.notifier = notification_service

    def criar_pedido(self, usuario_id, itens):
        # Validação de regras e estoque
        total = self.calcular_total(itens)
        pedido = self.pedido_repo.salvar(usuario_id, itens, total)
        self.notifier.notificar_criacao(pedido)
        return pedido
```

---

## Padrão 6: Eliminação de Callback Hell (Promises / Async Await)

### Antes (Node.js Callback Pyramid):
```javascript
// AppManager.js
db.get(query1, [p1], (err, res1) => {
  db.get(query2, [p2], (err, res2) => {
    db.run(query3, [p3], function(err) {
      db.run(query4, [p4], function(err) {
        res.send("OK");
      });
    });
  });
});
```

### Depois (Promisificação limpa com Async/Await):
```javascript
// services/checkout.service.js
async function processCheckout(payload) {
  const course = await dbGet(query1, [payload.c_id]);
  const user = await dbGet(query2, [payload.eml]);
  const enrollmentId = await dbRun(query3, [user.id, course.id]);
  await dbRun(query4, [enrollmentId, course.price]);
  return { success: true, enrollmentId };
}
```

---

## Padrão 7: Resolução do Anti-Pattern N+1 Query

### Antes (Execução de query por item em loop):
```python
# models.py
pedidos = cursor.execute("SELECT * FROM pedidos").fetchall()
for p in pedidos:
    # N queries adicionais disparadas
    itens = cursor.execute("SELECT * FROM itens_pedido WHERE pedido_id = ?", (p['id'],)).fetchall()
```

### Depois (JOIN único com agregação):
```python
# models.py
cursor.execute("""
    SELECT p.id, p.total, p.status, ip.produto_id, pr.nome as produto_nome, ip.quantidade, ip.preco_unitario
    FROM pedidos p
    LEFT JOIN itens_pedido ip ON ip.pedido_id = p.id
    LEFT JOIN produtos pr ON pr.id = ip.produto_id
""")
rows = cursor.fetchall()
# Agrupamento estruturado em memória O(N)
```

---

## Padrão 8: Modernização de APIs Deprecated

### Caso A: `datetime.utcnow()` no Python 3.12+
```python
# Antes (Deprecated):
from datetime import datetime
created_at = datetime.utcnow()

# Depois (Canônico e compatível):
from datetime import datetime, timezone
created_at = datetime.now(timezone.utc)
```

### Caso B: `Model.query.get(id)` no SQLAlchemy 2.0+
```python
# Antes (Padrão legado SQLAlchemy 1.x):
user = User.query.get(user_id)

# Depois (Padrão SQLAlchemy 2.0 com session):
user = db.session.get(User, user_id)
```

---

## Padrão 9: Tratamento Centralizado de Erros e Remoção de Bare Except

### Antes (Bare except silencioso):
```python
try:
    process_data()
except:
    return jsonify({'error': 'Erro interno'}), 500
```

### Depois (Middleware global e exceções tipadas):
```python
# middlewares/error_handler.py
def register_error_handlers(app):
    @app.errorhandler(ValueError)
    def handle_validation_error(exc):
        return jsonify({'error': str(exc), 'status': 'fail'}), 400

    @app.errorhandler(Exception)
    def handle_generic_error(exc):
        app.logger.error(f"Erro inesperado: {exc}")
        return jsonify({'error': 'Erro interno do servidor', 'status': 'error'}), 500
```

---

## Padrão 10: Substituição de Magic Numbers e Nomes Crípticos

### Antes:
```javascript
let u = req.body.usr;
let cc = req.body.card;
if (cc.startsWith("4")) { ... }
```

### Depois:
```javascript
const { userName, cardNumber } = req.body;
const VISA_PREFIX = "4";
const isPaymentApproved = cardNumber.startsWith(VISA_PREFIX);
```

---

## Padrão 11: Remoção de Backdoors SQL, Proteção de Endpoints Administrativos, Anti-Mass Assignment e Trava Fail-Closed

### Caso A: Remoção Definitiva de Backdoors de Execução SQL Arbitrária
Endpoints como `/admin/query` que recebem e executam SQL arbitrário fornecido pelo cliente são backdoors inaceitáveis e devem ser **completamente removidos** da aplicação, respondendo HTTP 404.

```python
# ANTES (Vulnerável - Execução arbitrária de SQL):
@admin_bp.route("/admin/query", methods=["POST"])
def executar_query():
    sql = request.json.get("sql")
    cursor.execute(sql)
    return jsonify({"resultado": cursor.fetchall()})

# DEPOIS (Seguro - Rota eliminada da aplicação):
# A rota /admin/query é removida por completo da tabela de rotas.
# Qualquer requisição para /admin/query recebe automaticamente HTTP 404 Not Found.
```

### Caso B: Proteção Estrita de Endpoints Administrativos Destrutivos (Com Revalidação no Banco e Zero SQL no Controller)
Operações como `/admin/reset-db` devem exigir cumulativamente: trava *fail-closed* de ambiente, autenticação Bearer assinada, **revalidação do usuário e do papel (`tipo == "admin"`) diretamente no banco de dados**, e delegação da escrita SQL para a camada Model (`AdminModel`).

```python
# models/admin.py (Persistência isolada no Model - Zero SQL no Controller)
class AdminModel:
    @staticmethod
    def reset_database() -> None:
        db = get_db()
        cursor = db.cursor()
        try:
            cursor.execute("DELETE FROM itens_pedido")
            cursor.execute("DELETE FROM pedidos")
            cursor.execute("DELETE FROM produtos")
            cursor.execute("DELETE FROM usuarios")
            db.commit()
        except Exception:
            db.rollback()
            raise

# middlewares/auth_middleware.py
from functools import wraps
from flask import request, jsonify, current_app
from src.models.usuario import UsuarioModel

ALLOWED_RESET_ENVIRONMENTS = ("development", "testing")

def require_admin(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        # 1. Trava de ambiente Fail-Closed (bloqueia se ausente, vazio ou 'production')
        env = str(current_app.config.get("ENVIRONMENT", "")).strip().lower()
        if env not in ALLOWED_RESET_ENVIRONMENTS:
            return jsonify({"erro": "Operação não permitida neste ambiente", "sucesso": False}), 403

        # 2. Validação criptográfica do token Bearer
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"erro": "Token de autenticação não fornecido", "sucesso": False}), 401

        token = auth_header.split(" ", 1)[1].strip()
        user_data = verify_auth_token(token)
        if not user_data:
            return jsonify({"erro": "Token inválido ou expirado", "sucesso": False}), 401

        # 3. Revalidação do usuário e papel administrativo no banco de dados
        user_id = user_data.get("id")
        db_user = UsuarioModel.get_por_id(user_id) if user_id is not None else None
        if user_data.get("tipo") != "admin" or not db_user or db_user.get("tipo") != "admin":
            return jsonify({"erro": "Acesso restrito a administradores", "sucesso": False}), 403

        return f(*args, **kwargs)
    return decorated

# routes/admin_routes.py
@admin_bp.route("/admin/reset-db", methods=["POST"])
@require_admin
def reset_database_route():
    return admin_controller.reset_database()

# Para rotas gerenciais de negócio válidas em produção (ex.: GET /relatorios/vendas, PUT /pedidos/<id>/status),
# usar @require_admin_auth (Bearer assinado + revalidação de tipo == "admin" no DB, sem bloquear 'production'):
def require_admin_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"erro": "Token de autenticação não fornecido", "sucesso": False}), 401
        user_data = verify_auth_token(auth_header.split(" ", 1)[1].strip())
        if not user_data:
            return jsonify({"erro": "Token inválido ou expirado", "sucesso": False}), 401
        db_user = UsuarioModel.get_por_id(user_data.get("id")) if user_data.get("id") is not None else None
        if user_data.get("tipo") != "admin" or not db_user or db_user.get("tipo") != "admin":
            return jsonify({"erro": "Acesso restrito a administradores", "sucesso": False}), 403
        return f(*args, **kwargs)
    return decorated
```

### Caso C: Proibição Estrita de Mass Assignment, Auto-elevação de Privilégio e Account Takeover (`@require_self_or_admin`)
O papel de administrador (`admin`) **NUNCA** pode ser aceito a partir do payload JSON de endpoints públicos de criação (`POST /usuarios`, `POST /users`). Além disso, **nunca deixe rotas de edição ou exclusão de usuário (`PUT /users/:id`, `DELETE /users/:id`) sem autenticação**: bloquear apenas o campo `role` sem exigir token do próprio usuário ou de um administrador permite que qualquer anônimo troque o e-mail ou a senha de um administrador existente (*Account Takeover*) e faça login como admin.

```python
# ANTES (VULNERÁVEL - Mass Assignment + PUT/DELETE sem autenticação):
def criar_usuario():
    dados = request.get_json(silent=True) or {}
    tipo = str(dados.get("tipo", "cliente")).strip()  # BRECHA CRÍTICA!
    novo_id = UsuarioModel.criar(nome, email, senha, tipo)

@user_bp.route("/users/<int:user_id>", methods=["PUT"])
def update_user_inseguro(user_id: int):
    # Mesmo bloqueando 'role', qualquer anônimo altera email/senha do admin (id=1)!
    ...

# DEPOIS (SEGURO - Papel fixo no cadastro + @require_self_or_admin em PUT/DELETE):
def criar_usuario():
    dados = request.get_json(silent=True) or {}
    # Campo 'tipo'/'role' do payload público é completamente ignorado
    novo_id = UsuarioModel.criar(nome, email, senha, tipo="cliente")

# middlewares/auth_middleware.py
def require_self_or_admin(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get("Authorization", "")
        if not auth_header.startswith("Bearer "):
            return jsonify({"error": "Token de autenticação não fornecido"}), 401
        token = auth_header.split(" ", 1)[1].strip()
        user_data = verify_auth_token(token)
        if not user_data:
            return jsonify({"error": "Token inválido ou expirado"}), 401
        db_user = db.session.get(User, user_data.get("id")) if user_data.get("id") is not None else None
        if not db_user:
            return jsonify({"error": "Token inválido ou usuário inexistente"}), 401
        if not db_user.active:
            return jsonify({"error": "Usuário inativo"}), 403
        # Revoga imediatamente tokens emitidos antes de alteração de senha
        if not hmac.compare_digest(str(user_data.get("pwd_fp", "")), _password_fingerprint(db_user.password)):
            return jsonify({"error": "Token revogado após alteração de credenciais"}), 401
        target_user_id = kwargs.get("user_id")
        if db_user.role != "admin" and db_user.id != target_user_id:
            return jsonify({"error": "Acesso negado: requer permissão do próprio usuário ou de um administrador"}), 403
        g.current_user = db_user
        return f(*args, **kwargs)
    return decorated

# routes/user_routes.py
@user_bp.route("/users/<int:user_id>", methods=["PUT"])
@require_self_or_admin
def update_user(user_id: int):
    payload = request.get_json(silent=True) or {}
    data, status = UserController.update_user(user_id, payload, actor=g.current_user)
    return jsonify(data), status

@user_bp.route("/users/<int:user_id>", methods=["DELETE"])
@require_self_or_admin
def delete_user(user_id: int):
    data, status = UserController.delete_user(user_id, actor=g.current_user)
    return jsonify(data), status

# controllers/user_controller.py (em update_user após autenticação):
if "role" in data and data["role"] != user.role and actor.role != "admin":
    return {"error": "Alteração de papel não permitida para este usuário"}, 403
if "active" in data:
    if not isinstance(data["active"], bool):
        return {"error": "Campo active deve ser booleano"}, 400
    if data["active"] != bool(user.active) and actor.role != "admin":
        return {"error": "Alteração de status de conta restrita a administradores"}, 403
```

> **Checklist de Verificação de Impact (`Impact-Closure Verification`):**
> Após refatorar, confirme na prática que:
> 1. Anônimo tentando `PUT /users/<admin_id>` ou `DELETE /users/<admin_id>` recebe `401`.
> 2. Usuário comum autenticado tentando `PUT`/`DELETE` na conta de outro usuário (ou do admin) recebe `403`.
> 3. Usuário comum tentando alterar o próprio `role` (ou `active`) autenticado recebe `403`.
> 4. O `Impact` original de cada finding `CRITICAL` não se reproduz por nenhum caminho alternativo.

### Caso D: Trava de Ambiente Fail-Closed (Bloqueio Quando `ENVIRONMENT` Não Estiver Definido)
Quando `ENVIRONMENT` (ou `NODE_ENV`) não estiver definido na máquina ou container, a aplicação DEVE assumir modo restritivo (`"production"`) para impedir exposição acidental de operações administrativas em deploys reais.

```python
# ANTES (VULNERÁVEL - Fail-Open):
environment = os.getenv("ENVIRONMENT", "development")  # Abre rotas admin sem config!

# DEPOIS (SEGURO - Fail-Closed):
environment = (os.getenv("ENVIRONMENT") or "production").strip().lower()
# Somente libera se ENVIRONMENT for explicitamente "development" ou "testing".
```

### Caso E: Proteção de Rotas Administrativas (`/admin/*`) em Node.js / Express (`requireAdmin` + Bearer HMAC + Revalidação no Banco)
Qualquer rota administrativa identificada pelo prefixo `/admin` (como `GET /api/admin/financial-report`) deve exigir middleware `requireAdmin` verificando assinatura HMAC-SHA256 em tempo constante (`crypto.timingSafeEqual`) e revalidando o papel administrativo no SQLite:

```javascript
// ANTES (VULNERÁVEL - Dados financeiros e de alunos expostos publicamente):
router.get('/admin/financial-report', getFinancialReport);

// DEPOIS (SEGURO - Middleware requireAdmin com token HMAC-SHA256 e revalidação no DB):
// middlewares/authMiddleware.js
async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'Token de autenticação não fornecido' });
    }
    const token = authHeader.slice(7).trim();
    const userData = verifyAuthToken(token); // valida HMAC-SHA256 e expiração com timingSafeEqual
    if (!userData) {
      return res.status(401).json({ error: 'Token inválido ou expirado' });
    }
    const dbUser = await UserModel.findById(userData.id);
    if (!dbUser || userData.role !== 'admin' || dbUser.role !== 'admin') {
      return res.status(403).json({ error: 'Acesso restrito a administradores' });
    }
    req.user = dbUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

// routes/report.routes.js e routes/user.routes.js
router.get('/admin/financial-report', requireAdmin, getFinancialReport);

// Para rotas de mutação/exclusão de contas de usuário (DELETE /api/users/:id),
// exigir requireSelfOrAdmin (mesma validação HMAC + DB, autorizando apenas próprio id ou admin):
async function requireSelfOrAdmin(req, res, next) {
  try {
    // ... valida Bearer HMAC-SHA256 e carrega dbUser ...
    const targetId = Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'ID de usuário inválido' });
    }
    if (dbUser.role !== 'admin' && Number(dbUser.id) !== targetId) {
      return res.status(403).json({ error: 'Acesso negado: requer permissão do próprio usuário ou de um administrador' });
    }
    req.user = dbUser;
    return next();
  } catch (err) {
    return next(err);
  }
}

router.delete('/users/:id', requireSelfOrAdmin, deleteUser);
```

---

## Padrão 12: Extração de Fat Routes e Migração Integral para MVC em Projetos Parcialmente Organizados

Projetos que já possuem separação inicial de pastas (ex.: rotas em Blueprints) frequentemente sofrem de **Fat Routes**, onde validações, queries diretas de ORM (`db.session`) e regras de negócio continuam misturadas dentro das funções de rota.

### Antes (Fat Route acoplada ao ORM e sem camada de Controller/Config):
```python
# routes/task_routes.py
@task_bp.route('/tasks', methods=['POST'])
def create_task():
    data = request.get_json()
    if not data or not data.get('title'):
        return jsonify({'error': 'Title is required'}), 400
    task = Task(title=data['title'], description=data.get('description'))
    db.session.add(task)
    db.session.commit()
    return jsonify(task.to_dict()), 201
```

### Depois (Padrão MVC completo com Controller desacoplado):
```python
# controllers/task_controller.py
class TaskController:
    @staticmethod
    def create_task(data):
        if not data or not data.get('title'):
            return {'error': 'Title is required'}, 400
        task = Task(
            title=data['title'].strip(),
            description=data.get('description', '').strip()
        )
        db.session.add(task)
        db.session.commit()
        return task.to_dict(), 201

# routes/task_routes.py
@task_bp.route('/tasks', methods=['POST'])
def create_task_route():
    result, status = TaskController.create_task(request.get_json() or {})
    return jsonify(result), status
```
