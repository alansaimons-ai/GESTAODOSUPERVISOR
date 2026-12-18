# Gestão Equipe — Planta Interna SP

Escala de plantão (J3 e sobreaviso), histórico de plantões e controle de férias da equipe de Planta Interna SP.

- **Frontend:** site estático (`index.html`, `app.js`, `styles.css`) publicado na Vercel.
- **Banco e login:** Supabase (Postgres + Auth). Esquema em `supabase/schema.sql`, dados iniciais em `supabase/seed.sql`.

## Perfis
| Perfil | Pode |
|---|---|
| Leitura | consultar tudo (padrão de toda conta nova) |
| Supervisor | editar escala e férias dos colaboradores da supervisão vinculada |
| Administrador | editar tudo, cadastros e gerenciar acessos |

Cadastro livre somente para e-mails `@vtal.com` (com confirmação por e-mail). O primeiro administrador é definido em `config.admin_inicial`.

Todas as alterações ficam em `audit_log` (quem, quando, valor anterior e novo).

## Configuração
1. Rodar `supabase/schema.sql` e depois `supabase/seed.sql` no SQL Editor do Supabase.
2. Preencher `config.js` com a URL do projeto e a chave `anon`.
3. Em Supabase → Authentication → URL Configuration, cadastrar a URL da Vercel como Site URL / Redirect URL.

## Envio automático no Telegram

Duas vezes por plantão — às 17h do penúltimo dia útil antes do fim de semana (quinta; quarta se a sexta for feriado) e às 06h do último dia útil (sexta; quinta se a sexta for feriado) — um robô no GitHub Actions entra na ferramenta, gera a imagem **Próximo fim de semana** e envia ao grupo do Telegram (foto + texto opcional).

Arquivos: `.github/workflows/telegram-fimdesemana.yml` (agenda) e `automacao/telegram-fimdesemana.mjs` (robô).
Opções (ligar/desligar, áreas, telefones, férias, texto, fundo escuro): **Configurações → Envio automático no Telegram** (admin).

Segredos (GitHub → Settings → Secrets and variables → Actions → New repository secret):

| Nome | O que é |
|---|---|
| `TELEGRAM_BOT_TOKEN` | token do bot criado no @BotFather |
| `TELEGRAM_CHAT_ID` | opcional: id do grupo (número negativo). Sem ele, o robô acha sozinho o grupo onde o bot foi adicionado e mostra o número no registro da execução |
| `GE_URL` | endereço da ferramenta na Vercel |
| `GE_EMAIL` / `GE_SENHA` | conta da ferramenta usada pelo robô (perfil Leitura basta) |

Teste: GitHub → Actions → "Telegram - plantão do fim de semana" → Run workflow (envia na hora, mesmo fora do dia).
