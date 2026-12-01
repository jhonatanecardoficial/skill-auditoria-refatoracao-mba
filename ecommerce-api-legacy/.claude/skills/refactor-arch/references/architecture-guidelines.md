# Diretrizes do Padrão Arquitetural MVC Alvo

Este documento define as regras arquiteturais e responsabilidades de cada camada para a **Fase 3 (Refatoração para MVC)** da skill `refactor-arch`.

---

## 1. Princípios Fundamentais

- **Separação Estrita de Responsabilidades (SoC):** Cada camada possui um único propósito bem delimitado.
- **Isolamento de Configuração:** Nenhuma credencial ou configuração de ambiente deve residir hardcoded no código.
- **Tratamento Centralizado de Erros:** Erros e exceções não devem ser engolidos nem espalhados em blocos try/catch redundantes, mas sim normalizados em manipuladores globais.
- **Agnosticismo de Tecnologia:** Os mesmos princípios de divisão em camadas se aplicam a Python (Flask/FastAPI), Node.js (Express) ou qualquer outra stack web.

---

## 2. Camadas da Aplicação MVC

```text
src/
├── config/                  # Camada de Configuração (settings, variáveis de ambiente)
│   └── settings.py | .js
├── database/                # Conexão e inicialização com o banco de dados
│   └── connection.py | .js
├── models/                  # Camada Model: Definição de entidades, persistência e queries seguras
│   ├── <entidade>_model.py | .js
│   └── ...
├── controllers/             # Camada Controller: Orquestração do fluxo da requisição e validação
│   ├── <dominio>_controller.py | .js
│   └── ...
├── views/ ou routes/        # Camada View/Routes: Definição de rotas HTTP, verbos e mapeamento
│   ├── <dominio>_routes.py | .js
│   └── ...
├── services/ (opcional)     # Serviços de domínio para lógicas de negócio complexas ou integrações
├── middlewares/             # Middlewares globais (error handler, cors, logging)
└── app.py | app.js          # Composition Root: Instanciação e amarração da aplicação
```

---

## 3. Responsabilidades de Cada Camada

### 3.1 Camada Model (`models/`)
- Representar as entidades de negócio e o estado dos dados.
- Conter consultas seguras ao banco de dados com binds parametrizados (`?` ou ORM).
- Métodos de persistência (CRUD) específicos por domínio (ex.: `ProdutoModel`, `UsuarioModel`, `PedidoModel`).
- **NÃO DEVE:** Conhecer objetos HTTP (`request`, `response`, `jsonify`, `req`, `res`), nem orquestrar múltiplos canais externos.

### 3.2 Camada Controller (`controllers/`)
- Receber dados validados da requisição.
- Orquestrar as chamadas aos Models ou Services.
- Decidir qual código de status HTTP retornar (`200`, `201`, `400`, `401`, `403`, `404`, `500`).
- **NÃO DEVE:** Executar queries SQL diretas (`cursor.execute`, `db.run`, `SELECT ...`), conter concatenação de strings de banco ou acessar diretamente conexões de baixo nível (queries devem pertencer exclusivamente aos Models).
- **NÃO DEVE (Anti-Mass Assignment / BOLA / Account Takeover — OWASP API1:2023 & API3:2023):** Aceitar campos privilegiados (`tipo`, `role`, `is_admin`) oriundos do payload JSON em endpoints públicos de cadastro (`POST /usuarios`, `POST /users`), vincular checkouts públicos a contas já existentes sem validar a senha, nem permitir edição/remoção de contas (`PUT`/`DELETE /users/:id`, `DELETE /api/users/:id`) sem autenticação e autorização estrita do próprio usuário ou de um administrador (prevenindo troca de e-mail/senha de administradores existentes, exclusão indevida de contas e auto-promoção de privilégios).

### 3.3 Camada View / Routes (`views/` ou `routes/`)
- Mapear a URL e verbo HTTP (`GET`, `POST`, `PUT`, `DELETE`) para a função de Controller correspondente.
- Utilizar recursos nativos do framework (ex.: Flask `Blueprint`, Express `Router`).
- **NÃO DEVE:** Conter regras de negócio nem manipulação de banco de dados.

### 3.4 Camada de Configuração (`config/`)
- Centralizar a leitura de variáveis de ambiente (`SECRET_KEY`, `PORT`, `ENVIRONMENT`/`NODE_ENV`, credenciais).
- **Aplicar comportamento Fail-Closed por padrão:**
  - Quando `ENVIRONMENT` ou `NODE_ENV` não estiver definido ou vier vazio, o valor padrão obrigatório DEVE ser `"production"` (nunca `"development"`).
  - Quando `SECRET_KEY` não estiver definido, gerar chave efêmera aleatória via CSPRNG (`secrets.token_hex(32)`), **nunca** uma string literal estática no código-fonte.
  - Credenciais externas (`SMTP_PASSWORD`, `DB_PASS`, `PAYMENT_GATEWAY_KEY`) devem assumir string vazia `""` caso ausentes.

### 3.5 Middlewares e Error Handling (`middlewares/`)
- Centralizar o tratamento de exceções e respostas de erro uniformes em JSON sem expor stack traces.
- Gerenciar headers de CORS, autenticação ou logging compartilhado.
- Middlewares de proteção administrativa destrutiva (`@require_admin`) DEVEM aplicar cumulativamente: trava de ambiente *fail-closed* (`env in ('development', 'testing')`), validação criptográfica da assinatura do token Bearer e **revalidação do usuário e de seu papel administrativo no banco de dados**.
- Middlewares de proteção gerencial em produção (`@require_admin_auth` / `requireAdmin`) para rotas como relatórios financeiros (`GET /relatorios/vendas`, `GET /api/admin/financial-report`) e mutação de status operacional (`PUT /pedidos/:id/status`) DEVEM exigir validação criptográfica do token Bearer e **revalidação do papel administrativo no banco de dados** (sem bloquear o ambiente `production`).
- Middlewares de proteção de conta (`@require_self_or_admin` / `requireSelfOrAdmin`) para rotas de atualização/exclusão de usuários (`PUT`/`DELETE /users/:id`, `DELETE /api/users/:id`) DEVEM validar o token Bearer assinado, revalidar a existência, o status ativo (`active == True`) e o fingerprint do hash da senha no banco de dados (revogando tokens anteriores após alteração de senha), e restringir a operação ao **próprio usuário (`current_user.id == target_id`) ou administrador (`current_user.role == 'admin'`)** (retornando `401` se não autenticado/inválido/revogado e `403` para terceiros não-admin).

### 3.6 Composition Root (`app.py` / `app.js`)
- Criar a instância principal da aplicação (`app`).
- Registrar blueprints/routers e middlewares.
- Inicializar a conexão com o banco de dados sem executar scripts destrutivos automaticamente.
