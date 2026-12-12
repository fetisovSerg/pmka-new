// netlify/functions/send-lead.js

export const handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  try {
    const { name, phone, message, "cf-turnstile-response": turnstileToken } = JSON.parse(event.body);

    if (!name || !phone) {
      return { statusCode: 400, body: JSON.stringify({ error: "Имя и телефон обязательны" }) };
    }

    // 1. ПРОВЕРКА CLOUDFLARE TURNSTILE (Защита от спама)
    const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET_KEY;
    if (!TURNSTILE_SECRET) {
      console.error("Не задан TURNSTILE_SECRET_KEY");
      return { statusCode: 500, body: JSON.stringify({ error: "Сервер не настроен (Turnstile)" }) };
    }

    const verifyResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: `secret=${TURNSTILE_SECRET}&response=${turnstileToken}`,
    });

    const verifyResult = await verifyResponse.json();
    if (!verifyResult.success) {
      console.warn("Проверка Turnstile не пройдена (возможный спам)");
      return { statusCode: 403, body: JSON.stringify({ error: "Проверка на робота не пройдена" }) };
    }

    // 2. ОТПРАВКА В TELEGRAM
    const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
    const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

    if (!TELEGRAM_TOKEN || !TELEGRAM_CHAT_ID) {
      console.error("Не заданы переменные для Telegram");
      return { statusCode: 500, body: JSON.stringify({ error: "Сервер не настроен (Telegram)" }) };
    }

    const text = `🔔 **Новая заявка с сайта ПМКА**\n\n👤 **Имя:** ${name}\n📞 **Телефон:** ${phone}\n💬 **Ситуация:** ${message || "не указана"}`;

    const tgResponse = await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: text,
        parse_mode: "Markdown"
      })
    });

    if (!tgResponse.ok) {
      const err = await tgResponse.text();
      console.error("Ошибка Telegram API:", err);
      return { statusCode: 502, body: JSON.stringify({ error: "Не удалось отправить сообщение" }) };
    }

    return { statusCode: 200, body: JSON.stringify({ success: true, message: "Заявка отправлена" }) };

  } catch (error) {
    console.error("Ошибка серверной функции:", error);
    return { statusCode: 500, body: JSON.stringify({ error: "Внутренняя ошибка сервера" }) };
  }
};