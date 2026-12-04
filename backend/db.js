const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'data.db'));

// Core schema. Tables are created only when they do not already exist.
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    username TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar TEXT,
    profile_id INTEGER,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    last_used_at INTEGER,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    is_admin INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS tracks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    artist TEXT,
    profile_id INTEGER,
    filename TEXT NOT NULL,
    genre TEXT,
    tags TEXT,
    cover TEXT,
    plays INTEGER DEFAULT 0,
    duration REAL DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (profile_id) REFERENCES profiles(id)
  );

  CREATE TABLE IF NOT EXISTS saved_tracks (
    user_id INTEGER NOT NULL,
    track_id INTEGER NOT NULL,
    PRIMARY KEY (user_id, track_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (track_id) REFERENCES tracks(id)
  );

  CREATE TABLE IF NOT EXISTS playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    cover TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS playlist_tracks (
    playlist_id INTEGER NOT NULL,
    track_id INTEGER NOT NULL,
    PRIMARY KEY (playlist_id, track_id),
    FOREIGN KEY (playlist_id) REFERENCES playlists(id),
    FOREIGN KEY (track_id) REFERENCES tracks(id)
  );

  CREATE TABLE IF NOT EXISTS play_history (
    user_id INTEGER NOT NULL,
    track_id INTEGER NOT NULL,
    last_counted_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, track_id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    FOREIGN KEY (track_id) REFERENCES tracks(id)
  );

  CREATE TABLE IF NOT EXISTS comments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    track_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (track_id) REFERENCES tracks(id),
    FOREIGN KEY (user_id) REFERENCES users(id)
  );
`);

// Add columns introduced after the original schema. Existing databases keep
// their data; repeated ALTER statements are ignored once the column exists.
function addColumn(table, definition) {
  try {
    db.exec('ALTER TABLE ' + table + ' ADD COLUMN ' + definition);
  } catch (error) {
    if (!String(error.message).includes('duplicate column name')) throw error;
  }
}

addColumn('tracks', 'profile_id INTEGER');
addColumn('tracks', 'genre TEXT');
addColumn('tracks', 'tags TEXT');
addColumn('tracks', 'cover TEXT');
addColumn('tracks', 'plays INTEGER DEFAULT 0');
addColumn('tracks', 'duration REAL DEFAULT 0');
addColumn('users', 'avatar TEXT');
addColumn('users', 'profile_id INTEGER');
addColumn('sessions', 'last_used_at INTEGER');
addColumn('profiles', 'is_admin INTEGER NOT NULL DEFAULT 0');

db.exec(`
  UPDATE sessions
  SET last_used_at = CAST(strftime('%s', created_at) AS INTEGER) * 1000
  WHERE last_used_at IS NULL
`);

function createProfile(name) {
  const cleanName = String(name || '').trim();
  const info = db.prepare('INSERT INTO profiles (name) VALUES (?)').run(cleanName);
  return info.lastInsertRowid;
}

// Profiles are owned by a single user. New users always get a fresh profile so
// an existing profile (and its admin flag) can never be inherited by name.
for (const user of db.prepare('SELECT id, username FROM users WHERE profile_id IS NULL').all()) {
  if (!user.username) continue;

  const profileId = createProfile(user.username);
  db.prepare('UPDATE users SET profile_id = ? WHERE id = ?').run(profileId, user.id);
}

// Repair legacy data where several users point at the same profile. The oldest
// user keeps the profile; later users receive their own non-admin profile.
const sharedProfiles = db.prepare(`
  SELECT profile_id
  FROM users
  WHERE profile_id IS NOT NULL
  GROUP BY profile_id
  HAVING COUNT(*) > 1
`).all();

for (const { profile_id: profileId } of sharedProfiles) {
  const users = db.prepare('SELECT id, username FROM users WHERE profile_id = ? ORDER BY id').all(profileId);

  for (const user of users.slice(1)) {
    const freshProfileId = createProfile(user.username);
    db.prepare('UPDATE users SET profile_id = ? WHERE id = ?').run(freshProfileId, user.id);
  }
}

module.exports = db;
module.exports.createProfile = createProfile;
