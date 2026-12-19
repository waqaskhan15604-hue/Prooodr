module.exports = async (req, res) => {
  if (req.method !== "POST" && req.method !== "GET") {
    return res.status(405).json({ success: false, error: "Use GET or POST" });
  }
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return res.status(400).json({
      success: false,
      error: "Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in Vercel Environment Variables."
    });
  }
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: "ArbScope Pro V2: Telegram connection test successful."
      })
    });
    const data = await response.json();
    return res.status(response.ok && data.ok ? 200 : 502).json({
      success: Boolean(response.ok && data.ok),
      description: data.description || "Telegram response received"
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message });
  }
};