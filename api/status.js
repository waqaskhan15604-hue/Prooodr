const EXCHANGES = {
  Binance: "https://api.binance.com/api/v3/ticker/bookTicker",
  MEXC: "https://api.mexc.com/api/v3/ticker/bookTicker",
  Bitget: "https://api.bitget.com/api/v2/spot/market/tickers"
};

const timeoutFetch = async (url, ms = 10000) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const r = await fetch(url, {
      signal: controller.signal,
      headers: { "Accept": "application/json", "User-Agent": "ArbScope-Pro/2.0" }
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
};

function normalize(exchange, payload) {
  let rows = [];
  if (exchange === "Binance" || exchange === "MEXC") {
    if (!Array.isArray(payload)) throw new Error("Unexpected ticker response");
    rows = payload.map(x => ({
      symbol: String(x.symbol || ""),
      bid: Number(x.bidPrice),
      ask: Number(x.askPrice)
    }));
  } else {
    if (payload.code !== "00000" || !Array.isArray(payload.data)) {
      throw new Error(payload.msg || "Unexpected Bitget response");
    }
    rows = payload.data.map(x => ({
      symbol: String(x.symbol || ""),
      bid: Number(x.bidPr),
      ask: Number(x.askPr)
    }));
  }
  return rows.filter(x =>
    x.symbol.endsWith("USDT") &&
    Number.isFinite(x.bid) && x.bid > 0 &&
    Number.isFinite(x.ask) && x.ask > 0
  );
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Use GET" });

  const started = Date.now();
  const requestedMin = Number(req.query?.min);
  const minBps = Math.max(0, Number.isFinite(requestedMin) && requestedMin > 0 ? requestedMin : (process.env.MIN_SPREAD_BPS || 100));
  const budget = Math.max(1, Number(process.env.QUOTE_BUDGET || 100));
  const feePct = Math.max(0, Number(process.env.TAKER_FEE_PCT || 0.1));
  const maxResults = Math.min(50, Math.max(5, Number(process.env.MAX_RESULTS || 30)));

  try {
    const names = Object.keys(EXCHANGES);
    const settled = await Promise.allSettled(
      names.map(async name => {
        const payload = await timeoutFetch(EXCHANGES[name]);
        return [name, normalize(name, payload)];
      })
    );

    const markets = {};
    const exchangeErrors = {};
    settled.forEach((item, i) => {
      if (item.status === "fulfilled") markets[item.value[0]] = item.value[1];
      else exchangeErrors[names[i]] = String(item.reason?.message || item.reason);
    });

    const available = Object.keys(markets);
    if (available.length < 2) {
      return res.status(200).json({
        success: false,
        error: "Fewer than two exchanges returned market data.",
        exchangeErrors,
        exchangesOnline: available,
        updatedAt: new Date().toISOString()
      });
    }

    const maps = {};
    for (const name of available) {
      maps[name] = new Map(markets[name].map(x => [x.symbol, x]));
    }

    const symbols = [...new Set(available.flatMap(name => markets[name].map(x => x.symbol)))];
    const opportunities = [];

    for (const symbol of symbols) {
      const quotes = available
        .map(name => ({ name, ...(maps[name].get(symbol) || {}) }))
        .filter(x => x.bid && x.ask);
      if (quotes.length < 2) continue;

      let buy = null, sell = null;
      for (const q of quotes) {
        if (!buy || q.ask < buy.ask) buy = q;
        if (!sell || q.bid > sell.bid) sell = q;
      }
      if (!buy || !sell || buy.name === sell.name || sell.bid <= buy.ask) continue;

      const grossBps = ((sell.bid - buy.ask) / buy.ask) * 10000;
      const netBps = grossBps - (feePct * 2 * 100);
      if (netBps < minBps) continue;

      opportunities.push({
        symbol: symbol.replace(/USDT$/, "/USDT"),
        buyExchange: buy.name,
        sellExchange: sell.name,
        buyPrice: buy.ask,
        sellPrice: sell.bid,
        grossSpreadBps: Number(grossBps.toFixed(2)),
        netSpreadBps: Number(netBps.toFixed(2)),
        estimatedProfitUSDT: Number((budget * netBps / 10000).toFixed(4)),
        orderBookCheck: "Top-of-book ticker; verify depth before trading"
      });
    }

    opportunities.sort((a, b) => b.netSpreadBps - a.netSpreadBps);
    return res.status(200).json({
      success: true,
      scanner: "ArbScope Pro V2",
      exchangesOnline: available,
      exchangeErrors,
      scannedMarkets: symbols.length,
      minimumNetSpreadBps: minBps,
      feePercentPerSide: feePct,
      quoteBudgetUSDT: budget,
      opportunities: opportunities.slice(0, maxResults),
      elapsedMs: Date.now() - started,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || "Unknown scanner error",
      updatedAt: new Date().toISOString()
    });
  }
};