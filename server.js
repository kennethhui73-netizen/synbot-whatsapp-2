const express = require('express');
const axios = require('axios');
const app = express();
app.use(express.json());

const VERIFY_TOKEN = 'synapses_verify_2026';
const WA_PHONE_NUMBER_ID = process.env.WA_PHONE_NUMBER_ID;
const WA_ACCESS_TOKEN = process.env.WA_ACCESS_TOKEN;
const GROQ_KEYS = (process.env.GROQ_KEYS || '').split(',').filter(Boolean);
let groqKeyIndex = 0;

function getGroqKey() {
  const key = GROQ_KEYS[groqKeyIndex % GROQ_KEYS.length];
  groqKeyIndex++;
  return key;
}

async function askGroq(userMessage) {
  const key = getGroqKey();
  const res = await axios.post('https://api.groq.com/openai/v1/chat/completions', {
    model: 'llama-3.3-70b-versatile',
    messages: [
      { role: 'system', content: 'You are Synbot, a helpful AI assistant for Synapses — a platform for creators and builders. Be concise and friendly.' },
      { role: 'user', content: userMessage }
    ],
    max_tokens: 500
  }, {
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  });
  return res.data.choices[0].message.content;
}

async function sendWhatsApp(to, message) {
  await axios.post(`https://graph.facebook.com/v18.0/${WA_PHONE_NUMBER_ID}/messages`, {
    messaging_product: 'whatsapp',
    to,
    type: 'text',
    text: { body: message }
  }, {
    headers: { Authorization: `Bearer ${WA_ACCESS_TOKEN}`, 'Content-Type': 'application/json' }
  });
}

// Webhook verification
app.get('/webhook', (req, res) => {
  if (req.query['hub.verify_token'] === VERIFY_TOKEN) {
    res.send(req.query['hub.challenge']);
  } else {
    res.sendStatus(403);
  }
});

// Incoming messages
app.post('/webhook', async (req, res) => {
  res.sendStatus(200);
  try {
    const entry = req.body.entry?.[0]?.changes?.[0]?.value;
    const msg = entry?.messages?.[0];
    if (!msg || msg.type !== 'text') return;
    const from = msg.from;
    const text = msg.text.body;
    const reply = await askGroq(text);
    await sendWhatsApp(from, reply);
  } catch (e) {
    console.error(e.message);
  }
});

app.get('/', (req, res) => res.send('Synbot is running'));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Synbot running on port ${PORT}`));
