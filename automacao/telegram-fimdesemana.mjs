// Robô: entra na ferramenta, gera a imagem "Próximo fim de semana" e envia ao Telegram.
// Roda no GitHub Actions (ver .github/workflows/telegram-fimdesemana.yml).
// Variáveis (segredos do GitHub): GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
// FORCAR=1 envia mesmo fora do dia (para teste).
import { chromium } from 'playwright';

const { GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN, FORCAR, MODO } = process.env; // MODO: vespera (17h) | dia (06h)
let { TELEGRAM_CHAT_ID } = process.env;
for (const [k, v] of Object.entries({ GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN }))
  if (!v) { console.error(`Falta o segredo ${k} no GitHub (Settings > Secrets and variables > Actions).`); process.exit(1); }

// grupo virou "supergrupo" (acontece ao adicionar admins/membros): o Telegram troca o número; seguimos para o novo
const tg = async (metodo, form) => {
  let r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metodo}`, { method: 'POST', body: form });
  let j = await r.json();
  const novo = j.parameters && j.parameters.migrate_to_chat_id;
  if (!j.ok && novo) {
    console.log(`O grupo virou supergrupo. Número novo: ${novo} — atualize o segredo TELEGRAM_CHAT_ID com esse número.`);
    TELEGRAM_CHAT_ID = String(novo); form.set('chat_id', TELEGRAM_CHAT_ID);
    r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metodo}`, { method: 'POST', body: form }); j = await r.json();
  }
  if (!j.ok) throw new Error(`Telegram ${metodo}: ${j.description}`); return j;
};

// sem TELEGRAM_CHAT_ID: descobre sozinho o grupo onde o bot foi adicionado (vale por 24h após adicionar ou mandar mensagem no grupo)
if (!TELEGRAM_CHAT_ID) {
  const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getUpdates`).then(x => x.json());
  if (!r.ok) { console.error('Token do bot inválido:', r.description); process.exit(1); }
  const chats = new Map(), privados = new Map();
  for (const u of r.result) for (const m of [u.message, u.my_chat_member, u.channel_post, u.edited_message]) {
    const c = m && m.chat; if (!c) continue;
    if (c.type === 'group' || c.type === 'supergroup' || c.type === 'channel') chats.set(c.id, c.title); else if (c.type === 'private') privados.set(c.id, c.first_name || c.username);
  }
  if (!chats.size && privados.size === 1) { const [[id, nome]] = [...privados]; chats.set(id, `conversa privada com ${nome}`); console.log('Nenhum grupo encontrado — enviando na conversa privada com o bot (teste). Adicione o bot ao grupo para enviar lá.'); }
  if (chats.size !== 1) {
    console.error(chats.size ? `O bot está em ${chats.size} grupos: ${[...chats].map(([i, t]) => `${t} (${i})`).join(', ')}. Crie o segredo TELEGRAM_CHAT_ID com o número do grupo certo.`
      : 'Não achei o grupo. Adicione o bot ao grupo (ou mande uma mensagem no grupo) e rode de novo em até 24h.');
    process.exit(1);
  }
  [[TELEGRAM_CHAT_ID]] = [...chats];
  console.log(`Grupo encontrado: ${chats.get(TELEGRAM_CHAT_ID)} (${TELEGRAM_CHAT_ID}). Para não depender disso, crie o segredo TELEGRAM_CHAT_ID com esse número.`);
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ timezoneId: 'America/Sao_Paulo', locale: 'pt-BR', viewport: { width: 1400, height: 900 } });
const page = await ctx.newPage();
try {
  await page.goto(GE_URL, { waitUntil: 'networkidle' });
  if (await page.locator('#l_em').count()) {
    await page.fill('#l_em', GE_EMAIL); await page.fill('#l_pw', GE_SENHA);
    await page.click('#fLogin button[type=submit]');
  }
  await page.waitForFunction(() => typeof window.GE_bot === 'function' && document.querySelector('header.site'), null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(o => window.GE_bot(o), { forcar: FORCAR === '1' || FORCAR === 'true', modo: MODO === 'dia' ? 'dia' : 'vespera' });
  if (!r.enviar) { console.log('Nada a enviar:', r.motivo); process.exit(0); }
  const png = Buffer.from(r.png.split(',')[1], 'base64');
  // foto (aparece na conversa) + documento em alta resolução quando a imagem é muito alta
  const f = new FormData(); f.append('chat_id', TELEGRAM_CHAT_ID); f.append('caption', `📅 ${r.titulo} · Planta Interna SP${MODO === 'dia' ? '\n☀️ Bom dia! Escala do plantão deste fim de semana' : '\n📌 Escala do próximo plantão — confira suas folgas'}`);
  f.append('photo', new Blob([png], { type: 'image/png' }), r.nome);
  let erroImg = null;
  try { await tg('sendPhoto', f); }
  catch (e) {
    console.log('Foto não enviada:', e.message);
    try { const d = new FormData(); d.append('chat_id', TELEGRAM_CHAT_ID); d.append('caption', `📅 ${r.titulo}`); d.append('document', new Blob([png], { type: 'image/png' }), r.nome); await tg('sendDocument', d); }
    catch (e2) { erroImg = e2; }
  }
  const texto = (r.texto || `📅 ${r.titulo}`).replace(/\*/g, '').replace(/_/g, '');
  if (r.texto || erroImg) { const t = new FormData(); t.append('chat_id', TELEGRAM_CHAT_ID); t.append('text', texto.slice(0, 4000)); await tg('sendMessage', t); }
  if (erroImg) throw new Error(`a imagem não foi enviada (${erroImg.message}). No grupo, dê ao bot permissão para enviar fotos (ou torne-o administrador). O texto foi enviado.`);
  console.log('Enviado:', r.titulo);
} catch (e) { console.error('Falhou:', e.message); await page.screenshot({ path: 'erro.png', fullPage: true }).catch(() => {}); process.exit(1); }
finally { await browser.close(); }
