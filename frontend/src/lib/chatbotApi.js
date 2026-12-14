// Klien untuk chatbot service Python (chatbot/chatbot_api.py), BUKAN backend Express.
// Alamat diatur lewat VITE_CHATBOT_URL. Kalau kosong, ask() mengembalikan null
// dan komponen memakai keyword matcher statis di src/lib/chatbot.js.
import { config } from './config';

export async function ask(text, sessionId, { signal } = {}) {
  if (!config.chatbotUrl) return null;
  const res = await fetch(`${config.chatbotUrl}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ message: text, session_id: sessionId || undefined }),
    signal,
  });
  if (!res.ok) throw new Error(`Chatbot gagal (${res.status}).`);
  const data = await res.json();
  return { sessionId: data.session_id, jawaban: data.jawaban };
}
