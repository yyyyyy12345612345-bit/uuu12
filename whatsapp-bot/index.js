const express = require('express');
const crypto = require('crypto');
const { makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');
const fs = require('fs');
const path = require('path');

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const SESSION_DIR = './baileys_session';
const QR_FILE = './qr_code.png';
const PHONE_RE = /^\d{7,15}$/;
let sock = null;
let isConnected = false;
let reconnecting = false;

function requireBotApiKey(req, res, next) {
  const expected = (process.env.WHATSAPP_BOT_API_KEY || '').trim();
  if (!expected) {
    return res.status(503).json({ error: 'WHATSAPP_BOT_API_KEY is not configured' });
  }
  const authHeader = typeof req.headers['authorization'] === 'string' ? req.headers['authorization'] : '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const provided = (typeof req.headers['x-api-key'] === 'string' ? req.headers['x-api-key'].trim() : '') || bearer;
  if (!provided) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  return next();
}

function cleanSession() {
  isConnected = false;
  if (fs.existsSync(SESSION_DIR)) {
    fs.rmSync(SESSION_DIR, { recursive: true, force: true });
    console.log('[Bot] 🧹 Session cleared');
  }
  if (fs.existsSync(QR_FILE)) fs.unlinkSync(QR_FILE);
}

async function startBot() {
  if (reconnecting) return;
  reconnecting = true;

  try {
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);

    sock = makeWASocket({
      auth: state,
      logger: pino({ level: 'silent' }),
      printQRInTerminal: false,
      browser: ['Chrome (Linux)', '', ''],
    });

    sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
      if (qr) {
        isConnected = false;
        try {
          const qrBuffer = await QRCode.toBuffer(qr, { width: 400, margin: 2 });
          const tmpQr = `${QR_FILE}.tmp`;
          fs.writeFileSync(tmpQr, qrBuffer);
          fs.renameSync(tmpQr, QR_FILE);
          console.log(`[Bot] ✅ Fresh QR saved (${qrBuffer.length} bytes)`);
        } catch (e) {
          console.log('[Bot] QR save error:', e.message);
        }
      }

      if (connection === 'open') {
        console.log('[Bot] ✅ WhatsApp connected!');
        isConnected = true;
        if (fs.existsSync(QR_FILE)) {
          fs.unlinkSync(QR_FILE);
          console.log('[Bot] 🗑️ QR removed (logged in)');
        }
      }

      if (connection === 'close') {
        isConnected = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const errMsg = lastDisconnect?.error?.message || lastDisconnect?.error?.toString() || 'unknown';
        console.log(`[Bot] ❌ Disconnected: status=${statusCode}, msg=${errMsg.substring(0, 80)}`);

        const isAuthError =
          statusCode === DisconnectReason.loggedOut ||
          statusCode === 401 ||
          statusCode === 403 ||
          statusCode === 405;

        if (isAuthError) {
          console.log('[Bot] 🔴 Auth error, clearing session for fresh QR...');
          cleanSession();
        }

        reconnecting = false;
        setTimeout(startBot, 5000);
      }
    });

    sock.ev.on('creds.update', saveCreds);
  } catch (e) {
    isConnected = false;
    console.log('[Bot] startBot error:', e.message);
    reconnecting = false;
    setTimeout(startBot, 10000);
  }
}

async function sendMessage(phoneNumber, text) {
  if (!sock || !isConnected) throw new Error('Bot not connected');
  const jid = `${phoneNumber}@s.whatsapp.net`;
  await sock.sendMessage(jid, { text });
  return true;
}

app.get('/', (req, res) => {
  res.send('<h3>🚀 بوت واتساب القرآن (baileys) يعمل</h3>');
});

app.get('/show-qr', requireBotApiKey, (req, res) => {
  if (fs.existsSync(QR_FILE)) {
    res.sendFile(path.resolve(QR_FILE));
  } else {
    res.status(404).send('<h3>لا يوجد QR حالياً. استخدم POST /generate-qr لتوليد جديد.</h3>');
  }
});

app.get('/generate-qr', (req, res) => {
  res.setHeader('Allow', 'POST');
  return res.status(405).json({ error: 'Method Not Allowed. Use POST /generate-qr' });
});

app.post('/generate-qr', requireBotApiKey, (req, res) => {
  cleanSession();
  if (sock) {
    try { sock.end(new Error('Manual QR regeneration')); } catch {}
    sock = null;
  }
  reconnecting = false;
  setTimeout(startBot, 1000);
  res.json({ status: 'generating_qr', message: 'جاري توليد QR، افتح /show-qr بعد 15 ثانية' });
});

app.post('/send-otp', requireBotApiKey, async (req, res) => {
  try {
    if (!isConnected || !sock) {
      return res.status(503).json({ success: false, error: 'WhatsApp bot is not connected' });
    }
    const rawPhone = req.body?.phone_number;
    const otpCode = req.body?.otp_code;
    const reason = req.body?.reason;

    const phone = String(rawPhone ?? '').trim();
    if (!phone || !otpCode) {
      return res.status(400).json({ error: 'Missing fields' });
    }
    if (!PHONE_RE.test(phone)) {
      return res.status(400).json({ error: 'Invalid phone_number: must be 7 to 15 digits only' });
    }

    const text = `🔐 رمز التحقق: *${String(otpCode).trim()}*\n${reason || 'التحقق من الحساب'}\n\n⚠️ رمز لمرة واحدة - لا تشاركه.`;
    await sendMessage(phone, text);
    res.json({ success: true, message: 'تم إرسال الكود' });
  } catch (e) {
    console.error('[Bot] Send error:', e);
    res.status(500).json({ success: false, error: e.message });
  }
});

// ── Start ──
const PORT = process.env.PORT || 7860;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`[Bot] HTTP server on :${PORT}`);
});

console.log('[Bot] Starting WhatsApp bot...');
startBot();
