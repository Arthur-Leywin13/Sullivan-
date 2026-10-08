// 📂 reaction.js — Réagis 👍 à un média (y compris à vue unique) pour le récupérer
// discrètement dans tes propres messages personnels. Remplace l'ancienne commande .vv.

const { downloadContentFromMessage } = require("@whiskeysockets/baileys");
const store = require("./store");

async function streamToBuffer(stream) {
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return Buffer.concat(chunks);
}

// Trouve le média peu importe l'imbrication (ViewOnce, Ephemeral, etc.)
function extractMediaMessage(msg) {
  if (!msg) return null;
  if (msg.imageMessage || msg.videoMessage || msg.audioMessage) return msg;
  return (
    extractMediaMessage(msg.message) ||
    extractMediaMessage(msg.viewOnceMessage?.message) ||
    extractMediaMessage(msg.viewOnceMessageV2?.message) ||
    extractMediaMessage(msg.viewOnceMessageV2Extension?.message) ||
    extractMediaMessage(msg.ephemeralMessage?.message) ||
    null
  );
}

// `item` = un élément de l'événement Baileys "messages.reaction.update" :
// { key: <clé du message visé>, reaction: { text, key, senderTimestampMs } }
async function handleReactionDownload(sock, item) {
  try {
    const emoji = item?.reaction?.text;
    if (emoji !== "👍") return; // uniquement le pouce levé

    const remoteJid = item.key?.remoteJid;
    const messageId = item.key?.id;
    if (!remoteJid || !messageId) return;

    const targetMessage = store.get(remoteJid, messageId);
    if (!targetMessage) return; // message trop ancien / jamais vu passer

    const inner = extractMediaMessage(targetMessage);
    const media = inner?.imageMessage || inner?.videoMessage || inner?.audioMessage;
    if (!media) return; // pas un média

    let type = "image";
    if (inner.videoMessage) type = "video";
    if (inner.audioMessage) type = "audio";

    const stream = await downloadContentFromMessage(media, type);
    const buffer = await streamToBuffer(stream);

    const payload = { [type]: buffer };
    if (media.caption) payload.caption = media.caption;
    if (type === "audio") {
      payload.mimetype = media.mimetype || "audio/mp4";
      payload.ptt = Boolean(media.ptt);
    }

    // Envoi discret dans les messages personnels du compte connecté (aucune confirmation dans le chat)
    const myJid = sock.user?.id ? sock.user.id.split(":")[0] + "@s.whatsapp.net" : remoteJid;
    await sock.sendMessage(myJid, payload);
  } catch (err) {
    console.error("[Reaction Download] Erreur :", err.message || err);
  }
}

module.exports = { handleReactionDownload, extractMediaMessage };
