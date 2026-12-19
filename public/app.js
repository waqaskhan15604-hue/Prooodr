const $ = id => document.getElementById(id);
let latest = [];
let timer = null;

function money(n) {
  if (!Number.isFinite(Number(n))) return "—";
  return Number(n).toLocaleString(undefined,{maximumSignificantDigits:9});
}
function setMessage(message, error=false) {
  $("message").textContent = message;
  $("message").className = error ? "message error" : "message";
}
function render(data) {
  latest = data.opportunities || [];
  $("count").textContent = latest.length;
  $("markets").textContent = data.scannedMarkets ?? "—";
  $("best").textContent = latest.length ? `${latest[0].netSpreadBps.toFixed(2)} bps` : "0.00 bps";
  $("rows").innerHTML = latest.length ? latest.map(x => `<tr>
    <td class="coin">${x.symbol}</td><td class="buy">${x.buyExchange}</td><td class="sell">${x.sellExchange}</td>
    <td>${money(x.buyPrice)}</td><td>${money(x.sellPrice)}</td>
    <td class="spread">${x.netSpreadBps.toFixed(2)}</td><td>${money(x.estimatedProfitUSDT)} USDT</td>
  </tr>`).join("") : `<tr><td colspan="7" class="empty">No opportunities above your filter. Try a lower threshold or scan again.</td></tr>`;
  const online = data.exchangesOnline || [];
  $("exchanges").innerHTML = ["Binance","MEXC","Bitget"].map(n =>
    `<span class="${online.includes(n) ? "online" : "offline"}">${n} · ${online.includes(n) ? "online" : "offline"}</span>`
  ).join("");
  $("dot").style.background = online.length >= 2 ? "#55df9b" : "#ff7185";
  $("connection").textContent = online.length >= 2 ? `${online.length} EXCHANGES ONLINE` : "PARTIAL CONNECTION";
  $("updated").textContent = `Updated ${new Date(data.updatedAt || Date.now()).toLocaleTimeString()} · ${data.elapsedMs ?? "—"} ms`;
}
async function scan() {
  $("scan").disabled = true;
  setMessage("Connecting to public exchange market-data APIs…");
  try {
    const r = await fetch(`/api/status?min=${encodeURIComponent($("minimum").value)}&t=${Date.now()}`, {cache:"no-store"});
    const data = await r.json();
    if (!r.ok || !data.success) {
      const details = data.exchangeErrors ? Object.entries(data.exchangeErrors).map(([k,v])=>`${k}: ${v}`).join(" | ") : "";
      throw new Error([data.error || `HTTP ${r.status}`, details].filter(Boolean).join(" — "));
    }
    render(data);
    const errs = Object.entries(data.exchangeErrors || {}).map(([k,v])=>`${k}: ${v}`).join(" | ");
    setMessage(errs ? `Scan completed with a partial exchange error: ${errs}` : `Scan completed. ${data.exchangesOnline.join(", ")} connected. Prices are indicative top-of-book quotes.`);
  } catch(e) {
    $("dot").style.background = "#ff7185";
    $("connection").textContent = "CONNECTION ERROR";
    setMessage(`${e.message}. Check Vercel → Deployments → Runtime Logs if this continues.`, true);
  } finally { $("scan").disabled = false; }
}
$("scan").addEventListener("click", scan);
$("minimum").addEventListener("change", scan);
$("refresh").addEventListener("change", () => {
  if (timer) clearInterval(timer);
  timer = null;
  const ms = Number($("refresh").value);
  if (ms) timer = setInterval(scan, ms);
});
$("csv").addEventListener("click", () => {
  if (!latest.length) return setMessage("There are no results to export yet.");
  const cols = ["symbol","buyExchange","sellExchange","buyPrice","sellPrice","grossSpreadBps","netSpreadBps","estimatedProfitUSDT"];
  const csv = [cols.join(","), ...latest.map(row => cols.map(k => JSON.stringify(row[k] ?? "")).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv],{type:"text/csv"}));
  a.download = "arbscope-opportunities.csv"; a.click(); URL.revokeObjectURL(a.href);
});
$("telegram").addEventListener("click", async () => {
  $("tgmsg").textContent = "Testing…";
  try {
    const r = await fetch("/api/telegram-test",{method:"POST"});
    const d = await r.json();
    $("tgmsg").textContent = d.success ? "Telegram test sent." : (d.error || d.description || "Telegram test failed.");
  } catch(e) { $("tgmsg").textContent = e.message; }
});
scan();