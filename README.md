# GlobalMarkets Trading Platform

Full-stack trading platform with auto database initialization, admin panel, live chat, email notifications, and real-time market data.

## Features
- 🚀 Auto database initialization — tables created automatically on first run
- 📊 Live market data (Binance crypto, Frankfurter forex) with fallback
- 💹 Candlestick charts (TradingView Lightweight Charts)
- 💰 Deposit system with voucher upload
- 🛡️ Admin panel with role management (master_admin, admin, co_admin, user)
- ✉️ Email notifications on deposit approval/rejection
- 💬 Real-time WebSocket chat
- 📈 Admin dashboard with Chart.js analytics
- 🎯 Header dropdowns matching original design

## Deploy to Railway

1. Create GitHub repo and push this code
2. Create Railway project → New Project → Deploy from GitHub
3. Add MySQL plugin in Railway dashboard
4. Add environment variables in Railway (see .env)
5. **That's it!** Database tables are created automatically on first run.
6. First registered user becomes master_admin automatically.

## Local Development

```bash
npm install
# Configure .env with your MySQL credentials
node server.js
# Open http://localhost:3000
# Database tables are created automatically!
