// Envio manual para o Telegram (botão "Enviar no Telegram" da ferramenta).
// A imagem é gerada no navegador; aqui só conferimos quem pediu e repassamos ao bot.
// Variáveis na Vercel (Settings > Environment Variables): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://aftspsywoeeolwkqylsc.supabase.co';
const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || 'sb_publishable_AQCX6j20i093NAd0d-9Xbw_ozGupIL2';

module.exports = async (req, res) => {
  const fim = (c, j) => res.status(c).json(j);
  if (req.method !== 'POST') return fim(405, { erro: 'use POST' });
  // tolera erros comuns ao colar: espaços, quebra de linha, aspas, prefixo "bot" ou o link inteiro
  const TELEGRAM_BOT_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || '').trim().replace(/^["']|["']$/g, '').replace(/^.*\/bot/, '').replace(/^bot(?=\d)/, '').replace(/\s+/g, '');
  const TELEGRAM_CHAT_ID = String(process.env.TELEGRAM_CHAT_ID || '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, '');
  if (TELEGRAM_BOT_TOKEN && !/^\d{6,}:[\w-]{30,}$/.test(TELEGRAM_BOT_TOKEN)) {
    const dica = /^-?\d+$/.test(TELEGRAM_BOT_TOKEN) ? 'o valor parece ser o número do grupo, não o token (as duas variáveis podem estar trocadas)'
      : !TELEGRAM_BOT_TOKEN.includes(':') ? 'falta o “:” — o token tem o formato 123456789:AAH… (número, dois-pontos, ~35 letras)'
      : `o valor tem ${TELEGRAM_BOT_TOKEN.length} caracteres; o token costuma ter 45 a 47 — parece cortado ou com algo a mais`;
    return fim(500, { erro: `TELEGRAM_BOT_TOKEN na Vercel não está no formato de token: ${dica}.` });
  }
  if (!TELEGRAM_BOT_TOKEN || !TELEGRAM_CHAT_ID) return fim(500, { erro: 'Faltam TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID nas variáveis de ambiente da Vercel.' });

  // quem está pedindo: precisa estar logado e ser administrador ou supervisor
  const jwt = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  if (!jwt) return fim(401, { erro: 'faça login na ferramenta' });
  const h = { apikey: SUPABASE_ANON, Authorization: `Bearer ${jwt}` };
  const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: h }).then(r => r.ok ? r.json() : null).catch(() => null);
  if (!u || !u.id) return fim(401, { erro: 'sessão expirada — entre de novo na ferramenta' });
  const p = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${u.id}&select=role,nome,email`, { headers: h }).then(r => r.json()).catch(() => []);
  const perfil = Array.isArray(p) && p[0];
  if (!perfil || !['admin', 'supervisor'].includes(perfil.role)) return fim(403, { erro: 'somente administrador ou supervisor pode enviar' });

  const { imagem, texto, titulo, nome } = req.body || {};
  if (!imagem || !/^data:image\/(png|jpeg);base64,/.test(imagem)) return fim(400, { erro: 'imagem ausente' });
  const tipo = imagem.slice(5, imagem.indexOf(';'));
  const buf = Buffer.from(imagem.split(',')[1], 'base64');
  let chat = String(TELEGRAM_CHAT_ID);
  const quem = perfil.nome || perfil.email || u.email;

  const tg = async (metodo, montar) => {
    let j = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metodo}`, { method: 'POST', body: montar(chat) }).then(r => r.json());
    if (!j.ok && j.parameters && j.parameters.migrate_to_chat_id) { chat = String(j.parameters.migrate_to_chat_id); j = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${metodo}`, { method: 'POST', body: montar(chat) }).then(r => r.json()); }
    if (!j.ok) throw new Error(j.error_code === 404 ? 'token do bot inválido — confira a variável TELEGRAM_BOT_TOKEN na Vercel (só o token, ex.: 123456789:AAH...)' : j.error_code === 401 ? 'token do bot recusado (foi trocado no BotFather?)' : j.description); return j;
  };
  const legenda = `📅 ${titulo || 'Escala'} · Planta Interna SP\n🔄 Atualização enviada por ${quem}`;
  try {
    try {
      await tg('sendPhoto', c => { const f = new FormData(); f.append('chat_id', c); f.append('caption', legenda); f.append('photo', new Blob([buf], { type: tipo }), nome || 'escala.png'); return f; });
    } catch (e) {
      await tg('sendDocument', c => { const f = new FormData(); f.append('chat_id', c); f.append('caption', legenda); f.append('document', new Blob([buf], { type: tipo }), nome || 'escala.png'); return f; });
    }
    if (texto) await tg('sendMessage', c => { const f = new FormData(); f.append('chat_id', c); f.append('text', String(texto).replace(/[*_]/g, '').slice(0, 4000)); return f; });
    const info = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getChat?chat_id=${encodeURIComponent(chat)}`).then(r => r.json()).catch(() => ({}));
    const c = info.result || {};
    const destino = c.title || [c.first_name, c.last_name].filter(Boolean).join(' ') || c.username || chat;
    const bot = await fetch(`https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/getMe`).then(r => r.json()).catch(() => ({}));
    return fim(200, { ok: true, destino, tipo: c.type || '', chat, bot: bot.result ? '@' + bot.result.username : '', chat_mudou: chat !== String(TELEGRAM_CHAT_ID) ? chat : null });
  } catch (e) { return fim(502, { erro: 'Telegram: ' + e.message }); }
};
