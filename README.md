# ArbScope Pro V2

Scanner-only spot arbitrage dashboard for Vercel.

## Deploy
1. Upload the contents of this folder to the root of a new GitHub repository.
2. Import that repository into Vercel.
3. Framework Preset: Other. Root Directory: `./`.
4. Leave Build Command and Output Directory empty; deploy.
5. Optional Vercel Environment Variables:
   - `MIN_SPREAD_BPS` (default 100)
   - `QUOTE_BUDGET` (default 100 USDT)
   - `TAKER_FEE_PCT` (default 0.1 per side, percent)
   - `MAX_RESULTS` (default 30)
   - `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`

## Notes
The scanner uses public ticker endpoints and checks order books for a limited set of candidate opportunities. Public API availability and rate limits can vary. Displayed spreads/profit are estimates, not guaranteed executable profits. The estimate does not include withdrawal/network costs, transfer delays, account-specific fee tiers, minimum order rules, or balance availability. Funds must already be present on both exchanges to act on an opportunity. This project does not place orders or withdraw funds.
