// Robô: entra na ferramenta, gera a imagem "Próximo fim de semana" e envia ao Telegram.
// Roda no GitHub Actions (ver .github/workflows/telegram-fimdesemana.yml).
// Variáveis (segredos do GitHub): GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID
// FORCAR=1 envia mesmo fora do dia (para teste).
import { chromium } from 'playwright';

const { GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, FORCAR } = process.env;
for (const [k, v] of Object.entries({ GE_URL, GE_EMAIL, GE_SENHA, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID }))
  if (!v) { console.error(`Falta o segredo ${k} no GitHub (Settings > Secrets and variables > Actions).`); process.exit(1); }

const tg = async (metodo, form) => {
  const r = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metodo}`, { method: 'POST', body: form });
  const j = await r.json(); if (!j.ok) throw new Error(`Telegram ${metodo}: ${j.description}`); return j;
};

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
  const r = await page.evaluate(o => window.GE_bot(o), { forcar: FORCAR === '1' || FORCAR === 'true' });
  if (!r.enviar) { console.log('Nada a enviar:', r.motivo); process.exit(0); }
  const png = Buffer.from(r.png.split(',')[1], 'base64');
  // foto (aparece na conversa) + documento em alta resolução quando a imagem é muito alta
  const f = new FormData(); f.append('chat_id', TELEGRAM_CHAT_ID); f.append('caption', `📅 ${r.titulo} · Planta Interna SP`);
  f.append('photo', new Blob([png], { type: 'image/png' }), r.nome);
  try { await tg('sendPhoto', f); }
  catch (e) { const d = new FormData(); d.append('chat_id', TELEGRAM_CHAT_ID); d.append('caption', `📅 ${r.titulo}`); d.append('document', new Blob([png], { type: 'image/png' }), r.nome); await tg('sendDocument', d); }
  if (r.texto) {
    const t = new FormData(); t.append('chat_id', TELEGRAM_CHAT_ID);
    t.append('text', r.texto.replace(/\*/g, '').replace(/_/g, '').slice(0, 4000)); await tg('sendMessage', t);
  }
  console.log('Enviado:', r.titulo);
} catch (e) { console.error('Falhou:', e.message); await page.screenshot({ path: 'erro.png', fullPage: true }).catch(() => {}); process.exit(1); }
finally { await browser.close(); }
