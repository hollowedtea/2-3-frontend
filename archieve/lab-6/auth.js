const crypto = require('crypto');
const db = require('./db');
const { createProfile } = db;

const SESSION_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const MIN_PASSWORD_LENGTH = 8;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return salt + ':' + hash;
}

function verifyPassword(password, stored) {
  if (typeof stored !== 'string') return false;

  const [salt, hash] = stored.split(':');
  if (!salt || !hash) return false;

  const expected = Buffer.from(hash, 'hex');
  const test = Buffer.from(crypto.scryptSync(password, salt, 64).toString('hex'), 'hex');
  if (expected.length !== test.length) return false;

  return crypto.timingSafeEqual(expected, test);
}

function createToken() {
  return crypto.randomBytes(32).toString('hex');
}

function cleanupExpiredSessions() {
  const cutoff = Date.now() - SESSION_TTL_MS;
  db.prepare('DELETE FROM sessions WHERE last_used_at IS NULL OR last_used_at < ?').run(cutoff);
}

function createSession(userId) {
  const token = createToken();
  db.prepare('INSERT INTO sessions (token, user_id, last_used_at) VALUES (?, ?, ?)').run(token, userId, Date.now());
  return token;
}

function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    avatar: row.avatar || '',
    profile_id: row.profile_id || null,
    is_admin: Boolean(row.is_admin)
  };
}

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

function register(email, username, password) {
  const cleanEmail = normalizeEmail(email);
  const cleanUsername = String(username || '').trim();
  const cleanPassword = String(password || '');

  if (!cleanEmail || !cleanUsername || !cleanPassword) throw new Error('Missing fields');
  if (cleanPassword.length < MIN_PASSWORD_LENGTH) throw new Error('Password must be at least 8 characters');

  const existingEmail = db.prepare('SELECT id FROM users WHERE email = ?').get(cleanEmail);
  if (existingEmail) throw new Error('Email already registered');

  const existingUsername = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)').get(cleanUsername);
  if (existingUsername) throw new Error('Username already taken');

  const hash = hashPassword(cleanPassword);
  const profileId = createProfile(cleanUsername);
  const info = db.prepare('INSERT INTO users (email, username, password_hash, profile_id) VALUES (?, ?, ?, ?)')
    .run(cleanEmail, cleanUsername, hash, profileId);

  const token = createSession(info.lastInsertRowid);
  return {
    token,
    user: publicUser({ id: Number(info.lastInsertRowid), email: cleanEmail, username: cleanUsername, avatar: '', profile_id: profileId })
  };
}

function login(email, password) {
  const user = db.prepare(`
    SELECT u.*, COALESCE(p.is_admin, 0) AS is_admin
    FROM users u
    LEFT JOIN profiles p ON p.id = u.profile_id
    WHERE u.email = ?
  `).get(normalizeEmail(email));

  if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
    const error = new Error('Invalid credentials');
    error.status = 401;
    throw error;
  }

  const token = createSession(user.id);
  return { token, user: publicUser(user) };
}

function getUserByToken(token) {
  if (!token) return null;
  cleanupExpiredSessions();

  const row = db.prepare(`
    SELECT u.id, u.email, u.username, u.avatar, u.profile_id, COALESCE(p.is_admin, 0) AS is_admin
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    LEFT JOIN profiles p ON p.id = u.profile_id
    WHERE s.token = ?
  `).get(token);

  if (!row) return null;

  db.prepare('UPDATE sessions SET last_used_at = ? WHERE token = ?').run(Date.now(), token);
  return publicUser(row);
}

function logout(token) {
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

function updateProfile(userId, username, avatar) {
  const cleanUsername = String(username || '').trim();
  if (!cleanUsername) throw new Error('Username is required');

  const existing = db.prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?')
    .get(cleanUsername, userId);
  if (existing) throw new Error('Username already taken');

  db.prepare('UPDATE users SET username = ?, avatar = ? WHERE id = ?')
    .run(cleanUsername, String(avatar || ''), userId);

  const row = db.prepare(`
    SELECT u.id, u.email, u.username, u.avatar, u.profile_id, COALESCE(p.is_admin, 0) AS is_admin
    FROM users u
    LEFT JOIN profiles p ON p.id = u.profile_id
    WHERE u.id = ?
  `).get(userId);

  if (row.profile_id) db.prepare('UPDATE profiles SET name = ? WHERE id = ?').run(row.username, row.profile_id);
  return publicUser(row);
}

function changePassword(userId, currentPassword, newPassword) {
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(userId);
  if (!user || !verifyPassword(String(currentPassword || ''), user.password_hash)) {
    throw new Error('Current password is incorrect');
  }

  const cleanPassword = String(newPassword || '');
  if (cleanPassword.length < MIN_PASSWORD_LENGTH) throw new Error('New password must be at least 8 characters');

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(cleanPassword), userId);
  return { ok: true };
}

cleanupExpiredSessions();

module.exports = {
  register,
  login,
  getUserByToken,
  logout,
  updateProfile,
  changePassword
};
