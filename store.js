// 📂 store.js — Cache mémoire minimal des messages récents.
//
// Baileys ne fournit plus de "store" intégré (sock.store n'existe pas par défaut dans les
// versions récentes). Comme la réaction 👍 ne contient que la clé du message visé (jid + id),
// il faut avoir gardé ce message quelque part pour pouvoir le retélécharger. On garde donc
// les N derniers messages de chaque discussion, en mémoire (perdu au redémarrage — normal
// pour ce type de fonctionnalité).

const MAX_PER_CHAT = 200;
const cache = new Map(); // jid -> Map(id -> message content)

function save(msg) {
  if (!msg?.key?.remoteJid || !msg.key.id || !msg.message) return;
  const jid = msg.key.remoteJid;
  if (!cache.has(jid)) cache.set(jid, new Map());
  const chatMap = cache.get(jid);
  chatMap.set(msg.key.id, msg.message);
  if (chatMap.size > MAX_PER_CHAT) {
    chatMap.delete(chatMap.keys().next().value); // supprime le plus ancien
  }
}

function get(jid, id) {
  return cache.get(jid)?.get(id) || null;
}

module.exports = { save, get };
