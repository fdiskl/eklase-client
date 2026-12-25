// POST /api/telegram: the bot's webhook. Answers /start (and any other message) with a button that opens the Mini App.
// `/start grades` (from t.me/<bot>?start=grades) opens that section. Secrets: TELEGRAM_BOT_TOKEN and
// TELEGRAM_WEBHOOK_SECRET; Telegram sends the latter in a header with every update, so nobody else can call this.

import { timingEqual } from "../_eklase";

interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
}

interface Update {
  message?: { chat: { id: number; type: string }; text?: string };
}

const SECTIONS = new Set(["diary", "grades", "tests", "attendance", "mail", "profile"]);

export const onRequestPost: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const { TELEGRAM_BOT_TOKEN: token, TELEGRAM_WEBHOOK_SECRET: secret } = env;
  const provided = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
  if (!token || !secret || !timingEqual(provided, secret)) return new Response("Forbidden", { status: 403 });

  const update = (await request.json().catch(() => ({}))) as Update;
  const msg = update.message;
  // Only private chats: the bot shouldn't chat in groups.
  if (!msg || msg.chat.type !== "private") return new Response("ok");

  const [cmd, arg] = (msg.text ?? "").trim().split(/\s+/);
  const section = cmd === "/start" && arg && SECTIONS.has(arg) ? `/${arg}` : "/";
  const url = new URL(section, request.url).toString();

  const send = fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: msg.chat.id,
      text: "Stundas, atzīmes, mājasdarbi un pasts no E-klases. Spied pogu, lai atvērtu.",
      reply_markup: { inline_keyboard: [[{ text: "Atvērt dienasgrāmatu", web_app: { url } }]] },
    }),
  }).catch(() => {});
  // Answer Telegram at once; the reply goes out in the background.
  waitUntil(send);
  return new Response("ok");
};
