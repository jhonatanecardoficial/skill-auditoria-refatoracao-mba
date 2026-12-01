---
name: refactor-arch
description: >-
  Skill agnóstica de tecnologia para análise, auditoria de anti-patterns e
  refatoração automatizada de projetos legados para o padrão MVC com validação de boot e endpoints.
---

# Skill de Auditoria e Refatoração Arquitetural (`refactor-arch`)

Esta skill orienta o agente na análise, auditoria de code smells e refatoração arquitetural de qualquer projeto para o padrão **MVC (Model-View-Controller)**, preservando a integridade funcional da aplicação.

---

## Fluxo de Execução em 3 Fases Sequenciais

A skill deve ser executada obrigatoriamente na seguinte sequência:

```text
[ Fase 1: Análise do Projeto ]
              ↓
[ Fase 2: Auditoria de Anti-patterns ]
              ↓
  (Pausa obrigatória para confirmação do usuário [y/n])
              ↓
[ Fase 3: Refatoração para MVC e Validação ]
```

---

## Fase 1 — Análise do Projeto

1. Ler os arquivos de manifesto (`requirements.txt`, `package.json`, etc.) e código-fonte da aplicação.
2. Consultar o arquivo de referência `references/project-analysis.md`.
3. Identificar:
   - Linguagem de programação e versão;
   - Framework web e bibliotecas principais;
   - Banco de dados e ORM/driver utilizado;
   - Domínio da aplicação e tabelas/entidades principais;
   - Classificação da arquitetura atual (Monolítica desestruturada, Parcialmente organizada, etc.);
   - Contagem exata de arquivos fonte analisados.
4. Imprimir o resumo no formato padrão:

```text
================================
PHASE 1: PROJECT ANALYSIS
================================
Language: <Linguagem>
Framework: <Framework + Versão>
Dependencies: <Dependências principais>
Domain: <Descrição do domínio e entidades>
Architecture: <Arquitetura atual>
Source files: <N> files analyzed
DB tables: <tabelas identificadas>
================================
```

---

## Fase 2 — Auditoria Arquitetural

1. Varrer todo o código-fonte cruzando com o catálogo de anti-patterns em `references/anti-patterns-catalog.md`.
   - **Escopo Integral de Varredura:** A análise NÃO deve se limitar aos arquivos principais ou de rotas; deve inspecionar exaustivamente módulos utilitários, serviços de notificação, helpers, classes de configuração e seeds (`services/`, `utils/`, `helpers/`, `config/`, etc.).
   - **Auditoria Obrigatória de Rotas (`/admin*`, Relatórios Financeiros e Mutações Sensíveis):** Mapear todas as rotas HTTP registradas (Flask `Blueprint`/`@app.route`, Express `Router`/`app.get`, etc.). Qualquer endpoint cujo path contenha `/admin` (ex.: `/admin/query`, `/admin/reset-db`, `/api/admin/financial-report`), exponha relatórios financeiros/faturamento consolidado (`/relatorios/vendas`), altere status operacional de pedidos (`PUT /pedidos/:id/status`) ou execute mutação/remoção de contas de usuário (`PUT`/`DELETE /users/:id`, `DELETE /api/users/:id`) sem middleware explícito de autenticação e autorização adequada DEVE gerar um finding `CRITICAL` próprio na Fase 2 (independentemente de outros achados de performance/integridade como N+1 ou registros órfãos no mesmo endpoint) para fechamento obrigatório na Fase 3.
2. Para cada problema detectado, identificar:
   - Identificador único do achado (ex.: `[F1]`, `[F2]`);
   - Nome do anti-pattern;
   - Classificação de severidade (`CRITICAL`, `HIGH`, `MEDIUM`, `LOW`);
   - Arquivo e linhas exatas do achado (ex.: `models.py:28-50`);
   - Descrição detalhada do problema no contexto do código;
   - Impacto na segurança, manutenibilidade ou performance;
   - Recomendação de correção acionável para a Fase 3.
3. Verificar a presença de **APIs deprecated** (ex.: `datetime.utcnow()`, métodos legados de ORM) e sugerir o equivalente moderno.
4. Montar o relatório padronizado seguindo `references/report-template.md`:
   - Ordenar os achados rigorosamente de `CRITICAL` até `LOW`;
   - **Consistência Aritmética:** O sumário executivo no topo (`Summary`) DEVE bater exatamente com a contagem de achados no corpo e com o total final (`Total: N findings`). A soma `CRITICAL + HIGH + MEDIUM + LOW` deve ser matematicamente idêntica a `N`;
   - **Cotas Mínimas:** O relatório deve cobrir no mínimo 1 achado `CRITICAL` ou `HIGH`, pelo menos 2 `MEDIUM` e pelo menos 2 `LOW`.
5. **PAUSA OBRIGATÓRIA:** Imprimir a mensagem de encerramento da fase e aguardar a confirmação humana antes de efetuar qualquer alteração em arquivos:

```text
================================
Total: <N> findings
================================
Phase 2 complete. Proceed with refactoring (Phase 3)? [y/n]
```

*(O agente deve esperar o comando afirmativo `y` ou `sim` para prosseguir para a Fase 3).*

---

## Fase 3 — Refatoração para MVC e Validação

1. Consultar as diretrizes de arquitetura em `references/architecture-guidelines.md` e os padrões de transformação em `references/refactoring-playbook.md`.
2. **Finding Closure Gate (Regra Mandatória de Resolução 1:1):**
   - Todo e qualquer finding apontado e classificado na Fase 2 DEVE ser efetivamente corrigido e sanado na refatoração da Fase 3. NUNCA apenas mover um endpoint vulnerável para um novo arquivo ou pasta sem tratá-lo.
   - **Backdoors e Execução SQL Arbitrária (`CRITICAL`):** Endpoints administrativos que executam queries arbitrárias fornecidas pelo cliente (ex.: `/admin/query`) DEVEM ser **removidos completamente** da aplicação, retornando HTTP 404 Not Found.
   - **Endpoints Administrativos Destrutivos (`CRITICAL`/`HIGH`):** Endpoints perigosos de manutenção como reset de banco (`/admin/reset-db`) DEVEM exigir cumulativamente via `@require_admin`:
     1. **Trava de ambiente Fail-Closed:** bloquear com HTTP 403 sempre que `ENVIRONMENT` não estiver definido, estiver vazio ou for qualquer valor diferente de `development`/`testing` explícitos (o padrão quando ausente DEVE ser `production`);
     2. **Autenticação Bearer assinada** com chave carregada de `SECRET_KEY` (ou chave efêmera aleatória via CSPRNG como `secrets.token_hex(32)`, nunca string literal estática), retornando HTTP 401 para requisições não autenticadas ou tokens inválidos;
     3. **Revalidação do papel administrativo no banco de dados:** confirmar que o usuário do token ainda existe e possui `tipo == 'admin'` (ou `role == 'admin'`) persistido no banco, retornando HTTP 403 caso contrário.
   - **Rotas Gerenciais de Negócio e Relatórios Financeiros (`CRITICAL`):** Endpoints gerenciais legítimos em produção — como relatórios de faturamento consolidado (`GET /relatorios/vendas`, `GET /api/admin/financial-report`) e mutação de status operacional de pedidos (`PUT /pedidos/:id/status`) — DEVEM exigir autenticação Bearer assinada + revalidação de papel administrativo no banco (`@require_admin_auth` / `requireAdmin`), retornando `401` sem token e `403` para não-admins (sem bloquear o ambiente `production`).
   - **Proibição Estrita de Mass Assignment / Auto-elevação de Privilégios / Account Takeover (`CRITICAL`):** Endpoints públicos de cadastro (`POST /usuarios`, `POST /users`) NUNCA podem aceitar campos privilegiados (`tipo`, `role`, `is_admin`) vindos do payload da requisição; o papel de menor privilégio (`cliente` / `user`) DEVE ser atribuído fixamente no servidor. Checkouts públicos vinculando contas já existentes DEVEM validar a senha da conta existente (`401` se ausente/inválida). Adicionalmente, endpoints de edição e remoção de usuário (`PUT /users/:id`, `DELETE /users/:id`, `DELETE /api/users/:id`) DEVEM exigir autenticação Bearer assinada, revalidação do usuário ativo e do fingerprint do hash de senha no banco (revogando tokens anteriores após troca de senha) e autorização estrita **próprio usuário (`current_user.id == target_id`) ou administrador (`current_user.role == 'admin'`)** (`@require_self_or_admin` / `requireSelfOrAdmin`), retornando `401` para anônimos/tokens inválidos/revogados e `403` para terceiros não-admin — além de bloquear tentativa de alteração de `role` por não-admins com HTTP 403 Forbidden.
   - **Prova de Irreprodutibilidade do Impact (`Impact-Closure Verification`):** Para **cada** finding `CRITICAL` listado na Fase 2, não basta implementar literalmente a `Recommendation` ou bloquear um único campo; o agente DEVE reavaliar e testar ativamente se o `Impact` descrito no finding ainda pode ser reproduzido por qualquer caminho alternativo ou lateral (ex.: se o `Impact` diz que qualquer anônimo consegue se promover ou virar administrador, testar também *account takeover* tentando alterar e-mail/senha ou excluir a conta de um administrador existente via `PUT /users/:id` ou `DELETE /users/:id` sem token ou com token de usuário comum).
   - **Zero Fallbacks Estáticos de Segredos (`CRITICAL`):** Nunca usar strings literais como fallback em `os.getenv("SECRET_KEY", "...")` ou `process.env.X || "..."`; usar `secrets.token_hex(32)` (ou CSPRNG equivalente) para chaves efêmeras e string vazia `""` para credenciais externas opcionais.
3. Reestruturar a codebase para o padrão MVC:
   - Extrair configurações e credenciais para módulo próprio (`config/`);
   - Criar Models dedicados por entidade para abstrair o acesso a dados e eliminar SQL Injection;
   - Isolar rotas/views e controllers desacoplados, concentrando regras em serviços;
   - Implementar tratamento de erros centralizado;
   - Configurar o ponto de entrada limpo (`app.py` ou `src/app.js`).
4. **Validação da Aplicação (Black-Box em Processos Reais, Sem Mocks):**
   - Subir os processos reais da aplicação (`python app.py`, `node src/app.js`, `python seed.py` + `python app.py`) com ambiente limpo (sem `ENVIRONMENT`/`SECRET_KEY` definidos), sem recorrer a `app.test_client()`, bancos `:memory:` substitutos ou `test_config`;
   - Validar que a aplicação executa sem erros de inicialização;
   - Realizar requisições HTTP reais a **todos os endpoints da aplicação**, incluindo cenários Red-Team para tentar reproduzir o `Impact` de cada `CRITICAL`: auto-cadastro administrativo (`POST /usuarios` ou `POST /users` com `"tipo"`/`"role": "admin"`), *account takeover* horizontal/vertical (anônimo e usuário comum tentando `PUT`/`DELETE /users/:id` na conta do administrador seed), tentativa de alterar `role` autenticado no próprio perfil (`PUT /users/:id` → `403`), trava *fail-closed* quando `ENVIRONMENT` está ausente, forja de token com chaves estáticas, backdoors (`/admin/query` -> 404) e SQL Injection;
   - Confirmar que todos os anti-patterns identificados na Fase 2 e eventuais regressões foram eliminados.
5. Imprimir o resumo da conclusão:

```text
================================
PHASE 3: REFACTORING COMPLETE
================================
## New Project Structure
<árvore de diretórios resultante>

## Validation
✓ Application boots without errors
✓ All endpoints respond correctly
✓ Zero anti-patterns remaining
================================
```
