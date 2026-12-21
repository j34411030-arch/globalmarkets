-- NO "CREATE DATABASE" or "USE" statements!
-- The pool already connects to the correct database via DB_NAME env var.

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) UNIQUE NOT NULL,
  email VARCHAR(100) UNIQUE NOT NULL,
  password VARCHAR(255) NOT NULL,
  role ENUM('master_admin','admin','co_admin','user') DEFAULT 'user',
  balance DECIMAL(20,6) DEFAULT 0,
  frozen DECIMAL(20,6) DEFAULT 0,
  equity DECIMAL(20,6) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS flow_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  asset_type VARCHAR(20) DEFAULT 'System',
  operation_type VARCHAR(20) NOT NULL,
  symbol VARCHAR(20) DEFAULT '',
  amount DECIMAL(20,6) DEFAULT 0,
  balance DECIMAL(20,6) DEFAULT 0,
  available DECIMAL(20,6) DEFAULT 0,
  frozen DECIMAL(20,6) DEFAULT 0,
  equity DECIMAL(20,6) DEFAULT 0,
  used_margin DECIMAL(20,6) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS deposits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  method VARCHAR(50) NOT NULL,
  amount DECIMAL(20,6) NOT NULL,
  voucher_url TEXT,
  status ENUM('pending','approved','rejected') DEFAULT 'pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  order_type ENUM('contract','option') NOT NULL,
  symbol VARCHAR(20) NOT NULL,
  direction ENUM('long','short','buy','sell') NOT NULL,
  price DECIMAL(20,6),
  quantity DECIMAL(20,6),
  status ENUM('open','closed','cancelled') DEFAULT 'open',
  pnl DECIMAL(20,6) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chats (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  username VARCHAR(50),
  role VARCHAR(20) DEFAULT 'user',
  message TEXT NOT NULL,
  is_admin TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);