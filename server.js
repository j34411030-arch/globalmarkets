require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const fetch = require('node-fetch');
const nodemailer = require('nodemailer');
const { Server } = require('socket.io');
const http = require('http');
const { pool: db, initializeDatabase } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static('public'));

/* ---------- EMAIL ---------- */
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: parseInt(process.env.SMTP_PORT),
  secure: false,
  auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
});

async function sendEmail(to, subject, html) {
  try {
    await transporter.sendMail({ from: process.env.SMTP_FROM, to, subject, html });
    console.log('✓ Email sent to', to);
  } catch (e) { console.error('Email failed:', e.message); }
}

function depositEmail(user, dep, status) {
  const msg = status === 'approved'
    ? `Your deposit of <b>$${dep.amount}</b> via ${dep.method} has been <b style="color:#0ecb81">approved</b> and credited.`
    : `Your deposit of <b>$${dep.amount}</b> via ${dep.method} has been <b style="color:#ea3943">rejected</b>.`;
  return `<div style="font-family:Arial;max-width:520px;margin:0 auto;border-radius:12px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.08)">
    <div style="background:#f7d718;padding:24px;text-align:center"><div style="font-size:24px;font-weight:800;color:#00a651">▲ GlobalMarkets</div></div>
    <div style="padding:28px">
      <h2 style="color:#111">Deposit ${status === 'approved' ? 'Approved ✅' : 'Rejected ❌'}</h2>
      <p style="color:#555">Hello <b>${user.username}</b>,</p>
      <p style="color:#555">${msg}</p>
      <div style="background:#fafafa;border-radius:8px;padding:16px;margin:20px 0">
        <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span style="color:#888">Amount</span><b>$${dep.amount}</b></div>
        <div style="display:flex;justify-content:space-between;margin-bottom:8px"><span style="color:#888">Method</span><b>${dep.method}</b></div>
        <div style="display:flex;justify-content:space-between"><span style="color:#888">Date</span><b>${new Date(dep.created_at).toLocaleString()}</b></div>
      </div>
      <div style="text-align:center"><a href="${process.env.SITE_URL}/assets.html" style="background:#f7d718;color:#111;padding:12px 28px;border-radius:24px;text-decoration:none;font-weight:700">View Balance</a></div>
    </div></div>`;
}

/* ---------- AUTH ---------- */
const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { res.status(401).json({ error: 'Invalid token' }); }
};

const requireRole = (...roles) => async (req, res, next) => {
  try {
    const [rows] = await db.execute('SELECT role FROM users WHERE id = ?', [req.user.id]);
    if (!rows.length) return res.status(403).json({ error: 'User not found' });
    req.user.role = rows[0].role;
    if (!roles.includes(rows[0].role)) return res.status(403).json({ error: 'Forbidden' });
    next();
  } catch (e) { res.status(500).json({ error: e.message }); }
};

/* ---------- AUTH ROUTES ---------- */
app.post('/api/register', async (req, res) => {
  const { username, email, password } = req.body;
  const hash = await bcrypt.hash(password, 10);
  try {
    const [r] = await db.execute('INSERT INTO users (username,email,password) VALUES (?,?,?)', [username, email, hash]);
    const [[count]] = await db.execute('SELECT COUNT(*) c FROM users');
    const isMaster = process.env.MASTER_ADMIN_USERNAME && username === process.env.MASTER_ADMIN_USERNAME;
    const role = (count.c <= 1 || isMaster) ? 'master_admin' : 'user';
    await db.execute('UPDATE users SET role=? WHERE id=?', [role, r.insertId]);
    sendEmail(email, 'Welcome to GlobalMarkets!', `<div style="font-family:Arial;padding:20px"><h2 style="color:#00a651">Welcome, ${username}!</h2><p>Your account is ready.</p></div>`);
    res.json({ ok: true, id: r.insertId, role });
  } catch (e) { res.status(400).json({ error: 'User exists' }); }
});

app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  const [rows] = await db.execute('SELECT * FROM users WHERE username=? OR email=?', [username, username]);
  if (!rows.length) return res.status(400).json({ error: 'Not found' });
  const u = rows[0];
  if (!(await bcrypt.compare(password, u.password))) return res.status(400).json({ error: 'Bad password' });
  const token = jwt.sign({ id: u.id, username: u.username, role: u.role }, process.env.JWT_SECRET, { expiresIn: '7d' });
  res.json({ token, user: { id: u.id, username: u.username, role: u.role, balance: u.balance } });
});

app.get('/api/me', auth, async (req, res) => {
  const [rows] = await db.execute(
    'SELECT id,username,email,balance,frozen,equity,role,nxct_balance,always_profit,full_name,phone,country,id_type,id_full_name,id_number,identity_status FROM users WHERE id=?',
    [req.user.id]
  );
  res.json(rows[0]);
});

/* ---------- PROFILE ---------- */
app.post('/api/profile/personal', auth, async (req, res) => {
  try {
    const { full_name, phone, country } = req.body;
    await db.execute('UPDATE users SET full_name=?, phone=?, country=? WHERE id=?',
      [full_name || '', phone || '', country || '', req.user.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/profile/identity', auth, async (req, res) => {
  try {
    const { id_type, id_full_name, id_number } = req.body;
    if (!id_type || !id_full_name || !id_number) return res.status(400).json({ error: 'All fields required' });
    await db.execute('UPDATE users SET id_type=?, id_full_name=?, id_number=?, identity_status=? WHERE id=?',
      [id_type, id_full_name, id_number, 'pending', req.user.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/profile/password', auth, async (req, res) => {
  try {
    const { current, new: newPwd } = req.body;
    const [rows] = await db.execute('SELECT password FROM users WHERE id=?', [req.user.id]);
    if (!rows.length) return res.status(404).json({ error: 'User not found' });
    if (!(await bcrypt.compare(current, rows[0].password))) return res.status(400).json({ error: 'Current password incorrect' });
    const hash = await bcrypt.hash(newPwd, 10);
    await db.execute('UPDATE users SET password=? WHERE id=?', [hash, req.user.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/profile/trading-password', auth, async (req, res) => {
  try {
    const { current, new: newPwd } = req.body;
    const hash = await bcrypt.hash(newPwd, 10);
    await db.execute('UPDATE users SET trading_password=? WHERE id=?', [hash, req.user.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ---------- ADMIN ---------- */
app.get('/api/admin/stats', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    const [[users]] = await db.execute('SELECT COUNT(*) c FROM users');
    const [[deps]] = await db.execute('SELECT COUNT(*) c, COALESCE(SUM(CAST(amount AS DECIMAL(20,6))),0) s FROM deposits WHERE status="approved"');
    const [[pendDep]] = await db.execute('SELECT COUNT(*) c FROM deposits WHERE status="pending"');
    const [[ords]] = await db.execute('SELECT COUNT(*) c FROM orders');
    const [roles] = await db.execute('SELECT role, COUNT(*) c FROM users GROUP BY role');
    const [dailyUsers] = await db.execute(`SELECT DATE(created_at) d, COUNT(*) c FROM users WHERE created_at > DATE_SUB(NOW(), INTERVAL 30 DAY) GROUP BY DATE(created_at) ORDER BY d`);
    const [dailyDeps] = await db.execute(`SELECT DATE(created_at) d, COUNT(*) c, SUM(CAST(amount AS DECIMAL(20,6))) s FROM deposits WHERE status='approved' AND created_at > DATE_SUB(NOW(), INTERVAL 30 DAY) GROUP BY DATE(created_at) ORDER BY d`);
    const [topSymbols] = await db.execute(`SELECT symbol, COUNT(*) c FROM orders GROUP BY symbol ORDER BY c DESC LIMIT 8`);
    res.json({
      totalUsers: users.c, totalDeposits: deps.c, totalDepositVolume: Number(deps.s),
      pendingDeposits: pendDep.c, totalOrders: ords.c,
      roles: roles.map(r => ({ name: r.role, count: r.c })),
      dailyUsers, dailyDeps, topSymbols
    });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/users', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT id,username,email,balance,frozen,equity,role,nxct_balance,always_profit,full_name,identity_status,created_at FROM users ORDER BY id');
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/deposits', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    const [rows] = await db.execute(`SELECT d.*, u.username, u.email FROM deposits d JOIN users u ON u.id=d.user_id ORDER BY d.id DESC`);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/admin/orders', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    const [rows] = await db.execute(`SELECT o.*, u.username FROM orders o JOIN users u ON u.id=o.user_id ORDER BY o.id DESC`);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/users/:id/role', auth, requireRole('master_admin'), async (req, res) => {
  try {
    const { role } = req.body;
    if (!['master_admin', 'admin', 'co_admin', 'user'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    if (req.user.id === parseInt(req.params.id) && req.user.role === 'master_admin' && role !== 'master_admin')
      return res.status(400).json({ error: 'Cannot demote yourself' });
    await db.execute('UPDATE users SET role=? WHERE id=?', [role, req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/promote/:id', auth, requireRole('master_admin'), async (req, res) => {
  try {
    const { role } = req.body;
    if (!['master_admin', 'admin', 'co_admin', 'user'].includes(role)) return res.status(400).json({ error: 'Invalid role' });
    await db.execute('UPDATE users SET role=? WHERE id=?', [role, req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/users/:id/profit-toggle', auth, requireRole('master_admin'), async (req, res) => {
  try {
    const { always_profit } = req.body;
    await db.execute('UPDATE users SET always_profit=? WHERE id=?', [always_profit ? 1 : 0, req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/users/:id/nxct', auth, requireRole('master_admin'), async (req, res) => {
  try {
    const { nxct_balance } = req.body;
    await db.execute('UPDATE users SET nxct_balance=? WHERE id=?', [Number(nxct_balance) || 0, req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/admin/users/:id', auth, requireRole('master_admin'), async (req, res) => {
  try {
    if (parseInt(req.params.id) === req.user.id) return res.status(400).json({ error: 'Cannot delete yourself' });
    await db.execute('DELETE FROM users WHERE id=?', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.put('/api/admin/deposits/:id/status', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    const { status } = req.body;
    const [deps] = await db.execute('SELECT d.*, u.email, u.username FROM deposits d JOIN users u ON u.id=d.user_id WHERE d.id=?', [req.params.id]);
    if (!deps.length) return res.status(404).json({ error: 'Not found' });
    const dep = deps[0];
    const amountNum = Number(dep.amount);
    console.log(`Processing deposit ${dep.id}: amount=${amountNum}, status=${status}`);

    if (status === 'approved' && dep.status === 'pending') {
      await db.execute('UPDATE users SET balance = balance + ? WHERE id = ?', [amountNum, dep.user_id]);
      const [u] = await db.execute('SELECT balance,frozen,equity FROM users WHERE id=?', [dep.user_id]);
      const bal = Number(u[0].balance);
      await db.execute('INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
        [dep.user_id, 'System', 'Deposit', dep.method, amountNum, bal, bal]);
      console.log(`✅ User ${dep.user_id} credited $${amountNum}, new balance: $${bal}`);
    }
    await db.execute('UPDATE deposits SET status=? WHERE id=?', [status, req.params.id]);
    if (dep.email) sendEmail(dep.email, `Deposit ${status === 'approved' ? 'Approved ✅' : 'Rejected ❌'}`, depositEmail(dep, dep, status));
    res.json({ ok: true });
  } catch (e) { console.error('Approval error:', e); res.status(500).json({ error: e.message }); }
});

/* ---------- USER ROUTES ---------- */
app.post('/api/deposit', auth, async (req, res) => {
  try {
    const { method, amount, voucher_url } = req.body;
    if (!method || !amount) return res.status(400).json({ error: 'Method and amount required' });
    await db.execute('INSERT INTO deposits (user_id,method,amount,voucher_url,status) VALUES (?,?,?,?,?)',
      [req.user.id, method, amount, voucher_url || '', 'pending']);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/deposits', auth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM deposits WHERE user_id=? ORDER BY id DESC', [req.user.id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/withdraw', auth, async (req, res) => {
  try {
    const { method, amount, address } = req.body;
    if (!method || !amount || amount <= 0) return res.status(400).json({ error: 'Invalid request' });
    const [u] = await db.execute('SELECT balance FROM users WHERE id=?', [req.user.id]);
    if (Number(amount) > Number(u[0].balance)) return res.status(400).json({ error: 'Insufficient balance' });
    await db.execute('UPDATE users SET balance = balance - ? WHERE id = ?', [Number(amount), req.user.id]);
    await db.execute('INSERT INTO deposits (user_id,method,amount,voucher_url,status) VALUES (?,?,?,?,?)',
      [req.user.id, method + ' (Withdraw)', amount, address || '', 'pending']);
    const [u2] = await db.execute('SELECT balance,frozen,equity FROM users WHERE id=?', [req.user.id]);
    const bal = Number(u2[0].balance);
    await db.execute('INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'System', 'Withdraw', method, -Number(amount), bal, bal]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/withdraws', auth, async (req, res) => {
  try {
    const [rows] = await db.execute("SELECT * FROM deposits WHERE user_id=? AND method LIKE '%Withdraw%' ORDER BY id DESC", [req.user.id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/flow', auth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM flow_records WHERE user_id=? ORDER BY id DESC', [req.user.id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/order', auth, async (req, res) => {
  try {
    const { order_type, symbol, direction, price, quantity } = req.body;
    await db.execute('INSERT INTO orders (user_id,order_type,symbol,direction,price,quantity) VALUES (?,?,?,?,?,?)',
      [req.user.id, order_type, symbol, direction, price, quantity]);
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/orders', auth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC', [req.user.id]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ---------- TRADE COMPLETE (1% profit, admin controlled) ---------- */
app.post('/api/trade/complete', auth, async (req, res) => {
  try {
    const { symbol, direction, lots, profit } = req.body;
    const lotsNum = Number(lots), profitNum = Number(profit);
    const MARGIN_PER_LOT = 1010;
    const margin = lotsNum * MARGIN_PER_LOT;

    const [u] = await db.execute('SELECT balance, always_profit FROM users WHERE id=?', [req.user.id]);
    const currentBal = Number(u[0].balance);
    const alwaysProfit = u[0].always_profit === 1;

    if (currentBal < margin) return res.status(400).json({ error: 'Insufficient balance' });

    let actualProfit = profitNum;
    let won = true;
    if (!alwaysProfit) {
      won = Math.random() < 0.5;
      actualProfit = won ? profitNum : -margin;
    }

    const newBalance = currentBal + actualProfit;
    await db.execute('UPDATE users SET balance = ? WHERE id = ?', [newBalance, req.user.id]);
    await db.execute(
      'INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'System', won ? 'Trade Profit' : 'Trade Loss', symbol, actualProfit, newBalance, newBalance]
    );
    console.log(`✅ Trade ${won ? 'WIN' : 'LOSS'}: user ${req.user.id} ${won ? '+' : '-'}$${Math.abs(actualProfit).toFixed(2)} from ${lotsNum} lots of ${symbol}`);
    res.json({ ok: true, newBalance, profit: actualProfit, won });
  } catch (e) { console.error('Trade complete error:', e); res.status(500).json({ error: e.message }); }
});

/* ---------- OPTION: place bet (deducts stake) ---------- */
app.post('/api/option/place', auth, async (req, res) => {
  try {
    const { symbol, direction, bet, duration, payout } = req.body;
    const betNum = Number(bet), durNum = Number(duration), payNum = Number(payout);
    if (!symbol || !direction || betNum <= 0 || durNum <= 0)
      return res.status(400).json({ error: 'Invalid bet' });

    const [u] = await db.execute('SELECT balance FROM users WHERE id=?', [req.user.id]);
    const bal = Number(u[0].balance);
    if (betNum > bal) return res.status(400).json({ error: 'Insufficient balance' });

    const newBal = bal - betNum;
    await db.execute('UPDATE users SET balance = ? WHERE id = ?', [newBal, req.user.id]);
    await db.execute(
      'INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'System', 'Option Bet', symbol, -betNum, newBal, newBal]
    );

    const [r] = await db.execute(
      'INSERT INTO orders (user_id,order_type,symbol,direction,price,quantity,status) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'option', symbol, direction, betNum, durNum, 'open']
    );
    console.log(`✅ Option placed: user ${req.user.id} $${betNum} ${direction} ${symbol} ${durNum}s @${payNum}%`);
    res.json({ ok: true, orderId: r.insertId, balance: newBal });
  } catch (e) { console.error('Option place error:', e); res.status(500).json({ error: e.message }); }
});

/* ---------- OPTION: settle (returns stake + profit on win) ---------- */
app.post('/api/option/settle', auth, async (req, res) => {
  try {
    const { orderId, bet, payout } = req.body;
    const betNum = Number(bet), payNum = Number(payout);

    const [u] = await db.execute('SELECT balance, always_profit FROM users WHERE id=?', [req.user.id]);
    const bal = Number(u[0].balance);
    const alwaysProfit = u[0].always_profit === 1;

    // Respect admin control: if always_profit=0, 50/50 chance
    const won = alwaysProfit ? true : Math.random() < 0.5;
    const profit = won ? betNum * (payNum / 100) : 0;

    // ✅ On win: return stake + profit. On loss: return nothing (stake already deducted at place).
    const newBal = bal + (won ? betNum + profit : 0);

    await db.execute('UPDATE users SET balance = ? WHERE id = ?', [newBal, req.user.id]);
    await db.execute(
      'INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'System', won ? 'Option Payout' : 'Option Loss', req.body.symbol || '', won ? profit : -betNum, newBal, newBal]
    );
    await db.execute('UPDATE orders SET status=?, pnl=? WHERE id=?', ['closed', profit, orderId]);
    console.log(`✅ Option ${won ? 'WON' : 'LOST'}: user ${req.user.id} ${won ? '+$' + (betNum + profit) : '-$' + betNum} balance=$${newBal}`);
    res.json({ ok: true, win: won, profit, balance: newBal });
  } catch (e) { console.error('Option settle error:', e); res.status(500).json({ error: e.message }); }
});

/* ---------- NXCT ---------- */
app.get('/api/nxct/balance', auth, async (req, res) => {
  try {
    const [rows] = await db.execute('SELECT nxct_balance FROM users WHERE id=?', [req.user.id]);
    res.json({ nxct_balance: Number(rows[0].nxct_balance || 0) });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/nxct/buy', auth, async (req, res) => {
  try {
    const { amount } = req.body;
    const amt = Number(amount);
    if (!amt || amt <= 0) return res.status(400).json({ error: 'Invalid amount' });
    const [u] = await db.execute('SELECT balance, nxct_balance FROM users WHERE id=?', [req.user.id]);
    const usdBal = Number(u[0].balance);
    if (amt > usdBal) return res.status(400).json({ error: 'Insufficient USD balance' });
    const newUsd = usdBal - amt;
    const newNxct = Number(u[0].nxct_balance) + amt;
    await db.execute('UPDATE users SET balance=?, nxct_balance=? WHERE id=?', [newUsd, newNxct, req.user.id]);
    await db.execute(
      'INSERT INTO flow_records (user_id,asset_type,operation_type,symbol,amount,balance,available) VALUES (?,?,?,?,?,?,?)',
      [req.user.id, 'NXCT', 'Buy NXCT', 'NXCT', amt, newUsd, newUsd]
    );
    res.json({ ok: true, nxct_balance: newNxct, usd_balance: newUsd });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ---------- CHAT ---------- */
app.get('/api/chat', async (req, res) => {
  try {
    const since = req.query.since || '1970-01-01';
    const [rows] = await db.execute('SELECT * FROM chats WHERE created_at > ? ORDER BY id ASC LIMIT 200', [since]);
    res.json(rows);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.post('/api/chat', auth, async (req, res) => {
  try {
    const { message } = req.body;
    if (!message || !message.trim()) return res.status(400).json({ error: 'Empty' });
    const [r] = await db.execute('INSERT INTO chats (user_id,username,role,message,is_admin) VALUES (?,?,?,?,?)',
      [req.user.id, req.user.username, req.user.role, message.trim(), req.user.role !== 'user' ? 1 : 0]);
    io.emit('chat:message', { id: r.insertId, user_id: req.user.id, username: req.user.username, role: req.user.role, message: message.trim(), is_admin: req.user.role !== 'user' ? 1 : 0, created_at: new Date().toISOString() });
    res.json({ ok: true, id: r.insertId });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.delete('/api/chat/:id', auth, requireRole('master_admin', 'admin', 'co_admin'), async (req, res) => {
  try {
    await db.execute('DELETE FROM chats WHERE id=?', [req.params.id]);
    io.emit('chat:deleted', { id: parseInt(req.params.id) });
    res.json({ ok: true });
  } catch (e) { res.status(500).json({ error: e.message }); }
});

/* ---------- MARKET ---------- */
app.get('/api/market/crypto', async (req, res) => {
  try {
    const r = await fetch('https://api.binance.com/api/v3/ticker/24hr');
    const data = await r.json();
    const pairs = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT'];
    res.json(data.filter(d => pairs.includes(d.symbol)).map(d => ({
      symbol: d.symbol, price: +d.lastPrice, change: +d.priceChangePercent, high: +d.highPrice, low: +d.lowPrice, volume: +d.volume
    })));
  } catch { res.json([]); }
});

app.get('/api/market/forex', (req, res) => {
  res.json([
    { symbol: 'AUDJPY', price: 104.78, change: 0.55, volume: 5400 },
    { symbol: 'NZDJPY', price: 86.686, change: 0.46, volume: 3200 },
    { symbol: 'AUDCHF', price: 0.56186, change: 0.39, volume: 2100 },
    { symbol: 'EURUSD', price: 1.0701, change: 0.347, volume: 8500 },
    { symbol: 'AUDUSD', price: 0.6481, change: 0.325, volume: 5400 },
    { symbol: 'GBPUSD', price: 1.2634, change: -0.08, volume: 7200 },
    { symbol: 'NZDUSD', price: 0.53616, change: 0.311, volume: 3200 },
    { symbol: 'EURNZD', price: 1.99544, change: 0.18, volume: 2800 },
    { symbol: 'USDHKD', price: 7.83143, change: -0.04, volume: 2100 },
    { symbol: 'USDCAD', price: 1.4401, change: -0.19, volume: 6100 },
    { symbol: 'USDCHF', price: 0.86697, change: -0.164, volume: 4800 },
    { symbol: 'CADCHF', price: 0.60138, change: -0.14, volume: 1800 },
    { symbol: 'GBPAUD', price: 1.97242, change: -0.2, volume: 2400 },
  ]);
});

app.get('/api/market/metal', (req, res) => res.json([{ symbol: 'XAUUSD', price: 3659.20, change: 0.06, volume: 223540 }, { symbol: 'XAGUSD', price: 41.23, change: 0.12, volume: 98400 }]));
app.get('/api/market/stock', (req, res) => res.json([{ symbol: 'AAPL', price: 245.12, change: 0.34, volume: 54000000 }, { symbol: 'TSLA', price: 340.80, change: -0.52, volume: 82000000 }, { symbol: 'NVDA', price: 138.50, change: 1.20, volume: 120000000 }]));
app.get('/api/market/oil', (req, res) => res.json([{ symbol: 'WTI', price: 71.42, change: 0.85, volume: 450000 }, { symbol: 'BRENT', price: 74.10, change: -0.32, volume: 380000 }, { symbol: 'NATGAS', price: 2.85, change: 1.42, volume: 520000 }]));
app.get('/api/market/index', (req, res) => res.json([{ symbol: 'US500', price: 6052.3, change: 0.18 }, { symbol: 'NAS100', price: 21540, change: 0.42 }, { symbol: 'GER40', price: 19250, change: -0.11 }]));

/* ---------- WEBSOCKET ---------- */
io.use((socket, next) => {
  const token = socket.handshake.auth.token;
  if (!token) return next(new Error('Unauthorized'));
  try { socket.user = jwt.verify(token, process.env.JWT_SECRET); next(); }
  catch { next(new Error('Invalid token')); }
});
io.on('connection', (socket) => {
  console.log('🔌 Connected:', socket.user.username);
  socket.join('chat');
  socket.emit('welcome', { username: socket.user.username, role: socket.user.role });
  socket.on('chat:send', async (msg) => {
    if (!msg || !msg.trim()) return;
    const [r] = await db.execute('INSERT INTO chats (user_id,username,role,message,is_admin) VALUES (?,?,?,?,?)',
      [socket.user.id, socket.user.username, socket.user.role, msg.trim(), socket.user.role !== 'user' ? 1 : 0]);
    io.to('chat').emit('chat:message', { id: r.insertId, user_id: socket.user.id, username: socket.user.username, role: socket.user.role, message: msg.trim(), is_admin: socket.user.role !== 'user' ? 1 : 0, created_at: new Date().toISOString() });
  });
  socket.on('chat:delete', async (id) => {
    if (!['master_admin', 'admin', 'co_admin'].includes(socket.user.role)) return;
    await db.execute('DELETE FROM chats WHERE id=?', [id]);
    io.to('chat').emit('chat:deleted', { id });
  });
  socket.on('disconnect', () => console.log('❌ Disconnected:', socket.user.username));
});

/* ---------- START ---------- */
async function startServer() {
  await initializeDatabase();
  const PORT = process.env.PORT || 3000;
  server.listen(PORT, () => console.log('🚀 Server + WebSocket on', PORT));
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});