const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const auth = require('./auth');
const db = require('./db');
const { createProfile } = db;

const PORT = process.env.PORT || 10000;
const PUBLIC = process.env.PUBLIC_DIR || '/db/public';
const STATIC = process.env.STATIC_DIR || path.join(__dirname, 'public');
const MAX_BODY_BYTES = 50e6;
const MAX_PLAY_SECONDS = 3600;

const MIME = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.json': 'application/json',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain'
};

const TRACK_SELECT = `
  SELECT t.*, p.name AS artist,
    (SELECT COUNT(*) FROM comments c WHERE c.track_id = t.id) AS comment_count
  FROM tracks t
  LEFT JOIN profiles p ON p.id = t.profile_id
`;

function getToken(req) {
  return (req.headers.authorization || '').replace('Bearer ', '');
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';

    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > MAX_BODY_BYTES) {
        req.destroy();
        reject(new Error('Request body too large'));
      }
    });

    req.on('end', () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch (error) {
        reject(error);
      }
    });

    req.on('error', reject);
  });
}

function send(res, status, payload) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');

  if (status === 204) {
    res.end();
    return;
  }

  res.end(JSON.stringify(payload));
}

// Look for a file in the uploads tree first, then in the built frontend tree.
// Returns null when the path is missing or escapes both roots.
function resolveStaticPath(urlPath) {
  for (const root of [PUBLIC, STATIC]) {
    const filePath = path.join(root, urlPath);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) continue;
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) return filePath;
  }
  return null;
}

function serveStatic(req, res) {
  let urlPath;

  try {
    urlPath = decodeURIComponent(req.url.split('?')[0]);
  } catch {
    res.statusCode = 400;
    res.end('Bad request');
    return true;
  }

  const filePath = resolveStaticPath(urlPath);
  if (!filePath) return false;

  const ext = path.extname(filePath).toLowerCase();
  const size = fs.statSync(filePath).size;

  res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Accept-Ranges', 'bytes');

  // Honour single byte ranges so media can be seeked in every browser.
  const match = req.headers.range && /^bytes=(\d*)-(\d*)$/.exec(req.headers.range.trim());

  if (!match || (!match[1] && !match[2])) {
    res.setHeader('Content-Length', size);
    fs.createReadStream(filePath).pipe(res);
    return true;
  }

  let start, end;
  if (!match[1]) {
    // Suffix range: the last N bytes.
    start = Math.max(0, size - Number(match[2]));
    end = size - 1;
  } else {
    start = Number(match[1]);
    end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  }

  if (start > end || start >= size) {
    res.statusCode = 416;
    res.setHeader('Content-Range', 'bytes */' + size);
    res.end();
    return true;
  }

  res.statusCode = 206;
  res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  res.setHeader('Content-Length', end - start + 1);
  fs.createReadStream(filePath, { start, end }).pipe(res);
  return true;
}

function requireUser(req, res) {
  const user = auth.getUserByToken(getToken(req));
  if (!user) {
    send(res, 401, { error: 'Unauthorized' });
    return null;
  }
  return user;
}

function requireAdmin(req, res) {
  const user = requireUser(req, res);
  if (!user) return null;

  if (!user.is_admin) {
    send(res, 403, { error: 'Admin access required' });
    return null;
  }

  return user;
}

function removePublicFile(folder, name) {
  if (!name) return;

  const base = path.join(PUBLIC, folder);
  const target = path.join(base, name);
  if (!target.startsWith(base + path.sep)) return;

  try {
    fs.unlinkSync(target);
  } catch {}
}

function trackRow(row) {
  return {
    id: row.id,
    title: row.title,
    artist: row.artist || 'Unknown',
    profile_id: row.profile_id,
    genre: row.genre || '',
    tags: row.tags || '',
    plays: row.plays || 0,
    duration: row.duration || 0,
    comment_count: row.comment_count || 0,
    cover: row.cover ? '/covers/' + encodeURIComponent(row.cover) : null,
    src: '/music/' + encodeURIComponent(row.filename)
  };
}

function playlistRow(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    cover: row.cover || '',
    track_count: row.track_count || 0
  };
}

function getOwnedPlaylist(userId, id) {
  const row = db.prepare('SELECT * FROM playlists WHERE id = ? AND user_id = ?').get(id, userId);
  if (!row) {
    const error = new Error('Playlist not found');
    error.status = 404;
    throw error;
  }
  return row;
}

function playlistWithCount(id) {
  return db.prepare(`
    SELECT pl.id, pl.name, pl.description, pl.cover,
      (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = pl.id) AS track_count
    FROM playlists pl
    WHERE pl.id = ?
  `).get(id);
}

function commentRow(row) {
  return {
    id: row.id,
    track_id: row.track_id,
    user_id: row.user_id,
    author: row.author || 'Unknown',
    author_avatar: row.author_avatar || '',
    author_profile_id: row.author_profile_id || null,
    body: row.body,
    created_at: row.created_at
  };
}

function getComment(id) {
  return db.prepare(`
    SELECT c.id, c.track_id, c.user_id, c.body, c.created_at,
      u.username AS author, u.avatar AS author_avatar, u.profile_id AS author_profile_id
    FROM comments c
    JOIN users u ON u.id = c.user_id
    WHERE c.id = ?
  `).get(id);
}

function extractBase64(value, allowed) {
  const match = String(value || '').match(/^data:([^;,]+);base64,(.+)$/);
  if (!match) return null;

  const mime = match[1];
  if (allowed && !allowed.includes(mime)) throw new Error('Unsupported file type');

  return { mime, data: Buffer.from(match[2], 'base64') };
}

function storeImage(value) {
  const image = extractBase64(value, ['image/png', 'image/jpeg', 'image/webp']);
  if (!image) throw new Error('Invalid image data');

  const ext = image.mime === 'image/png' ? '.png' : image.mime === 'image/webp' ? '.webp' : '.jpg';
  const name = Date.now() + '_' + crypto.randomBytes(6).toString('hex') + ext;

  fs.mkdirSync(path.join(PUBLIC, 'images'), { recursive: true });
  fs.writeFileSync(path.join(PUBLIC, 'images', name), image.data);
  return '/images/' + name;
}

function desyncBuffer(buffer) {
  const bytes = [];
  let index = 0;

  while (index < buffer.length) {
    const byte = buffer[index];

    if (byte === 255 && index + 1 < buffer.length && buffer[index + 1] === 0) {
      index += 2;
      continue;
    }

    bytes.push(byte);
    index += 1;
  }

  return Buffer.from(bytes);
}

function syncsafeValue(buffer, offset) {
  return (
    ((buffer[offset] & 0x7f) << 21) |
    ((buffer[offset + 1] & 0x7f) << 14) |
    ((buffer[offset + 2] & 0x7f) << 7) |
    (buffer[offset + 3] & 0x7f)
  );
}

function plausibleFrame(buffer, offset, end) {
  return offset + 4 <= end && /^[A-Z0-9]{4}$/.test(buffer.toString('latin1', offset, offset + 4));
}

function extractMp3Cover(audio) {
  const raw = audio && audio.data;
  if (!raw || raw.length < 10 || raw.toString('ascii', 0, 3) !== 'ID3') return null;

  const buffer = (raw[5] & 128) !== 0 ? desyncBuffer(raw) : raw;
  const isV24 = buffer[4] >= 4;
  const tagSize = isV24 ? buffer.readUInt32BE(6) : syncsafeValue(buffer, 6);
  const end = Math.min(buffer.length, 10 + tagSize);

  let apicStart = -1;
  let apicEnd = -1;
  let offset = 10;

  while (offset + 10 <= end) {
    const id = buffer.toString('latin1', offset, offset + 4);
    if (!plausibleFrame(buffer, offset, end)) break;

    const candidates = isV24
      ? [buffer.readUInt32BE(offset + 4), syncsafeValue(buffer, offset + 4)]
      : [syncsafeValue(buffer, offset + 4), buffer.readUInt32BE(offset + 4)];

    let size = -1;
    for (const candidate of candidates) {
      const next = offset + 10 + candidate;
      if (candidate > 0 && next <= end && (next === end || plausibleFrame(buffer, next, end))) {
        size = candidate;
        break;
      }
    }

    if (size < 0) break;

    if (id === 'APIC' || id === 'PIC') {
      apicStart = offset + 10;
      apicEnd = Math.min(end, apicStart + size);
      break;
    }

    offset = offset + 10 + size;
  }

  if (apicStart < 0) {
    const found = buffer.indexOf('APIC', 10);
    if (found < 10 || found >= end) return null;

    apicStart = found + 10;
    apicEnd = Math.min(end, apicStart + Math.max(syncsafeValue(buffer, found + 4), buffer.readUInt32BE(found + 4)));
  }

  const body = buffer.subarray(apicStart, apicEnd);
  if (body.length < 8) return null;

  const head = body.subarray(0, Math.min(100, body.length)).toString('latin1').toUpperCase();
  const mimeKey = head.includes('PNG') ? 'image/png' : (head.includes('JPEG') || head.includes('JPG')) ? 'image/jpeg' : null;
  if (!mimeKey) return null;

  const marker = mimeKey === 'image/png'
    ? Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    : Buffer.from([0xff, 0xd8, 0xff]);
  const start = body.indexOf(marker);
  if (start < 0) return null;

  let imageEnd = body.length;

  if (start >= 4) {
    for (const candidate of [syncsafeValue(body, start - 4), body.readUInt32BE(start - 4)]) {
      if (candidate > 100 && start + candidate <= body.length) {
        imageEnd = start + candidate;
        break;
      }
    }
  }

  const data = body.subarray(start, imageEnd);
  if (data.length < 8) return null;

  return { mime: mimeKey, data };
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    send(res, 204, {});
    return;
  }

  const url = req.url.split('?')[0];
  const params = new URL(req.url, 'http://localhost').searchParams;

  if (req.method === 'GET' && !url.startsWith('/api/')) {
    if (serveStatic(req, res)) return;
  }

  try {
    // Authentication
    if (req.method === 'POST' && url === '/api/register') {
      const body = await parseBody(req);
      send(res, 201, auth.register(body.email, body.username, body.password));
      return;
    }

    if (req.method === 'POST' && url === '/api/login') {
      const body = await parseBody(req);
      send(res, 200, auth.login(body.email, body.password));
      return;
    }

    if (req.method === 'POST' && url === '/api/logout') {
      auth.logout(getToken(req));
      send(res, 200, { ok: true });
      return;
    }

    if (req.method === 'GET' && url === '/api/me') {
      const user = requireUser(req, res);
      if (!user) return;

      send(res, 200, { user });
      return;
    }

    // Tracks
    if (req.method === 'GET' && url === '/api/tracks') {
      const rows = db.prepare(`${TRACK_SELECT} ORDER BY t.id DESC`).all();
      send(res, 200, { tracks: rows.map(trackRow) });
      return;
    }

    const trackMatch = req.method === 'GET' && url.match(/^\/api\/tracks\/(\d+)$/);
    if (trackMatch) {
      const row = db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(trackMatch[1]);
      if (!row) {
        send(res, 404, { error: 'Track not found' });
        return;
      }

      send(res, 200, { track: trackRow(row) });
      return;
    }

    const playMatch = req.method === 'POST' && url.match(/^\/api\/tracks\/(\d+)\/play$/);
    if (playMatch) {
      const track = db.prepare('SELECT id, duration FROM tracks WHERE id = ?').get(playMatch[1]);
      if (!track) {
        send(res, 404, { error: 'Track not found' });
        return;
      }

      const body = await parseBody(req);
      const reported = Number(body.duration);
      const duration = Number.isFinite(reported) && reported > 0
        ? Math.min(reported, MAX_PLAY_SECONDS)
        : (Number(track.duration) || 0);

      if (duration && !track.duration) {
        db.prepare('UPDATE tracks SET duration = ? WHERE id = ?').run(duration, track.id);
      }

      const user = auth.getUserByToken(getToken(req));
      let counted = false;
      let retryAfter = 0;

      if (user) {
        const history = db.prepare('SELECT last_counted_at FROM play_history WHERE user_id = ? AND track_id = ?')
          .get(user.id, track.id);
        const now = Date.now();

        if (history && duration > 0 && now - history.last_counted_at < duration * 1000) {
          retryAfter = Math.ceil((duration * 1000 - (now - history.last_counted_at)) / 1000);
        } else {
          counted = true;
        }

        if (counted) {
          db.prepare(`
            INSERT INTO play_history (user_id, track_id, last_counted_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id, track_id) DO UPDATE SET last_counted_at = excluded.last_counted_at
          `).run(user.id, track.id, now);
        }
      }

      if (counted) {
        db.prepare('UPDATE tracks SET plays = COALESCE(plays, 0) + 1 WHERE id = ?').run(track.id);
      }

      const plays = db.prepare('SELECT plays FROM tracks WHERE id = ?').get(track.id).plays;
      send(res, 200, { plays, counted, retry_after: retryAfter });
      return;
    }

    // Deleting a track removes its files and all dependent rows.
    const trackDeleteMatch = req.method === 'DELETE' && url.match(/^\/api\/tracks\/(\d+)$/);
    if (trackDeleteMatch) {
      const user = requireAdmin(req, res);
      if (!user) return;

      const track = db.prepare('SELECT id, filename, cover FROM tracks WHERE id = ?').get(trackDeleteMatch[1]);
      if (!track) {
        send(res, 404, { error: 'Track not found' });
        return;
      }

      db.prepare('DELETE FROM comments WHERE track_id = ?').run(track.id);
      db.prepare('DELETE FROM saved_tracks WHERE track_id = ?').run(track.id);
      db.prepare('DELETE FROM playlist_tracks WHERE track_id = ?').run(track.id);
      db.prepare('DELETE FROM play_history WHERE track_id = ?').run(track.id);
      db.prepare('DELETE FROM tracks WHERE id = ?').run(track.id);

      removePublicFile('music', track.filename);
      removePublicFile('covers', track.cover);
      send(res, 200, { ok: true, id: track.id });
      return;
    }

    // Comments
    const commentsMatch = url.match(/^\/api\/tracks\/(\d+)\/comments$/);
    if (commentsMatch) {
      const trackId = Number(commentsMatch[1]);

      if (req.method === 'GET') {
        const track = db.prepare('SELECT id FROM tracks WHERE id = ?').get(trackId);
        if (!track) {
          send(res, 404, { error: 'Track not found' });
          return;
        }

        const rows = db.prepare(`
          SELECT c.id, c.track_id, c.user_id, c.body, c.created_at,
            u.username AS author, u.avatar AS author_avatar, u.profile_id AS author_profile_id
          FROM comments c
          JOIN users u ON u.id = c.user_id
          WHERE c.track_id = ?
          ORDER BY c.id DESC
          LIMIT 200
        `).all(trackId);

        send(res, 200, { comments: rows.map(commentRow) });
        return;
      }

      if (req.method === 'POST') {
        const user = requireUser(req, res);
        if (!user) return;

        const body = await parseBody(req);
        const text = String(body.body || '').trim();

        if (!text) {
          send(res, 400, { error: 'Comment cannot be empty' });
          return;
        }

        if (text.length > 2000) {
          send(res, 400, { error: 'Comment is too long' });
          return;
        }

        const track = db.prepare('SELECT id FROM tracks WHERE id = ?').get(trackId);
        if (!track) {
          send(res, 404, { error: 'Track not found' });
          return;
        }

        const info = db.prepare('INSERT INTO comments (track_id, user_id, body) VALUES (?, ?, ?)')
          .run(trackId, user.id, text);
        send(res, 201, { comment: commentRow(getComment(info.lastInsertRowid)) });
        return;
      }
    }

    const commentDeleteMatch = req.method === 'DELETE' && url.match(/^\/api\/comments\/(\d+)$/);
    if (commentDeleteMatch) {
      const user = requireUser(req, res);
      if (!user) return;

      const commentId = Number(commentDeleteMatch[1]);
      const comment = getComment(commentId);

      if (!comment) {
        send(res, 404, { error: 'Comment not found' });
        return;
      }

      if (comment.user_id !== user.id) {
        send(res, 403, { error: 'Not your comment' });
        return;
      }

      db.prepare('DELETE FROM comments WHERE id = ?').run(commentId);
      send(res, 200, { ok: true });
      return;
    }

    // Search across tracks, profiles and playlists.
    if (req.method === 'GET' && url === '/api/search') {
      const query = (params.get('q') || '').trim();
      const limit = Math.max(1, Math.min(parseInt(params.get('limit') || '20', 10) || 20, 100));
      const terms = query.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 10);

      if (!terms.length) {
        send(res, 200, { tracks: [], profiles: [], playlists: [] });
        return;
      }

      const values = [];
      const buildWhere = (fields) => terms.map((raw) => {
        const term = '% ' + raw.replace(/[\\%_]/g, '\\$&') + ' %';
        const parts = fields.map((field) => {
          values.push(term);
          return "LOWER(' ' || COALESCE(" + field + ", '') || ' ') LIKE ? ESCAPE '\\'";
        });
        return '(' + parts.join(' OR ') + ')';
      }).join(' AND ');

      const trackWhere = buildWhere(['t.title', 'p.name', 't.genre', 't.tags']);
      const trackRows = db.prepare(`
        ${TRACK_SELECT}
        WHERE ${trackWhere}
        ORDER BY t.id DESC
        LIMIT ?
      `).all(...values, limit);

      values.length = 0;
      const profileWhere = buildWhere(['p.name', 'u.username']);
      const profileRows = db.prepare(`
        SELECT p.id, p.name, MAX(u.avatar) AS avatar
        FROM profiles p
        LEFT JOIN users u ON u.profile_id = p.id
        WHERE ${profileWhere}
        GROUP BY p.id
        ORDER BY p.id DESC
        LIMIT ?
      `).all(...values, limit);

      values.length = 0;
      const playlistWhere = buildWhere(['pl.name', 'pl.description', 'u.username']);
      const playlistRows = db.prepare(`
        SELECT pl.id, pl.name, pl.description, pl.cover, u.username AS owner,
          (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = pl.id) AS track_count
        FROM playlists pl
        JOIN users u ON u.id = pl.user_id
        WHERE ${playlistWhere}
        ORDER BY pl.id DESC
        LIMIT ?
      `).all(...values, limit);

      send(res, 200, {
        tracks: trackRows.map(trackRow),
        profiles: profileRows.map((row) => ({ id: row.id, name: row.name, avatar: row.avatar || '' })),
        playlists: playlistRows.map((row) => ({
          id: row.id,
          name: row.name,
          description: row.description || '',
          cover: row.cover || '',
          owner: row.owner,
          track_count: row.track_count || 0
        }))
      });
      return;
    }

    // Uploads
    if (req.method === 'POST' && url === '/api/upload') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      const { title, filename, data, genre, tags, cover } = body;

      if (!title || !filename || !data) {
        send(res, 400, { error: 'Missing fields' });
        return;
      }

      const audio = extractBase64(data, ['audio/mpeg', 'audio/wav', 'audio/mp3', 'audio/x-wav']);
      if (!audio) {
        send(res, 400, { error: 'Invalid audio data' });
        return;
      }

      const image = cover ? extractBase64(cover, ['image/png', 'image/jpeg', 'image/webp']) : null;
      if (cover && !image) {
        send(res, 400, { error: 'Invalid cover data' });
        return;
      }

      const safeName = Date.now() + '_' + String(filename).replace(/[^a-zA-Z0-9._-]/g, '_');
      fs.mkdirSync(path.join(PUBLIC, 'music'), { recursive: true });
      fs.writeFileSync(path.join(PUBLIC, 'music', safeName), audio.data);

      let coverName = null;
      if (image) {
        const ext = image.mime === 'image/png' ? '.png' : image.mime === 'image/webp' ? '.webp' : '.jpg';
        coverName = Date.now() + '_' + safeName.replace(/\.[^.]+$/, '') + '-cover' + ext;
        fs.mkdirSync(path.join(PUBLIC, 'covers'), { recursive: true });
        fs.writeFileSync(path.join(PUBLIC, 'covers', coverName), image.data);
      } else {
        const embedded = extractMp3Cover(audio);
        if (embedded) {
          const ext = embedded.mime === 'image/png' ? '.png' : '.jpg';
          coverName = Date.now() + '_' + safeName.replace(/\.[^.]+$/, '') + '-cover' + ext;
          fs.mkdirSync(path.join(PUBLIC, 'covers'), { recursive: true });
          fs.writeFileSync(path.join(PUBLIC, 'covers', coverName), embedded.data);
        }
      }

      const artistName = user.username;
      let profileId = user.profile_id;

      if (!profileId) {
        profileId = createProfile(artistName);
        db.prepare('UPDATE users SET profile_id = ? WHERE id = ?').run(profileId, user.id);
      }

      const info = db.prepare(`
        INSERT INTO tracks (title, artist, profile_id, filename, genre, tags, cover)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(title, artistName, profileId, safeName, genre || '', tags || '', coverName);

      const row = db.prepare(`${TRACK_SELECT} WHERE t.id = ?`).get(info.lastInsertRowid);
      send(res, 201, { track: trackRow(row) });
      return;
    }

    if (req.method === 'POST' && url === '/api/images') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      send(res, 201, { url: storeImage(body.data) });
      return;
    }

    // Public profiles
    if (req.method === 'GET' && url === '/api/profiles') {
      const rows = db.prepare(`
        SELECT p.id, p.name, MAX(u.avatar) AS avatar
        FROM profiles p
        LEFT JOIN users u ON u.profile_id = p.id
        GROUP BY p.id
        ORDER BY p.id
      `).all();

      send(res, 200, {
        profiles: rows.map((row) => ({ id: row.id, name: row.name, avatar: row.avatar || '' }))
      });
      return;
    }

    const profileMatch = req.method === 'GET' && url.match(/^\/api\/profiles\/(\d+)$/);
    if (profileMatch) {
      const profileId = profileMatch[1];
      const row = db.prepare(`
        SELECT p.id, p.name, MAX(u.avatar) AS avatar
        FROM profiles p
        LEFT JOIN users u ON u.profile_id = p.id
        WHERE p.id = ?
        GROUP BY p.id
      `).get(profileId);

      if (!row) {
        send(res, 404, { error: 'Profile not found' });
        return;
      }

      const tracks = db.prepare(`${TRACK_SELECT} WHERE t.profile_id = ? ORDER BY t.id DESC`).all(profileId);
      const playlistRows = db.prepare(`
        SELECT pl.id, pl.name, pl.description, pl.cover, u.username AS owner,
          (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = pl.id) AS track_count
        FROM playlists pl
        JOIN users u ON u.id = pl.user_id
        WHERE u.profile_id = ?
        ORDER BY pl.id DESC
        LIMIT 50
      `).all(profileId);

      send(res, 200, {
        profile: { id: row.id, name: row.name, avatar: row.avatar || '' },
        tracks: tracks.map(trackRow),
        playlists: playlistRows.map((item) => ({
          id: item.id,
          name: item.name,
          description: item.description || '',
          cover: item.cover || '',
          owner: item.owner,
          track_count: item.track_count || 0
        }))
      });
      return;
    }

    // Account and library
    if (req.method === 'PUT' && url === '/api/account') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      const avatar = body.avatar === undefined
        ? user.avatar
        : (String(body.avatar).startsWith('data:') ? storeImage(body.avatar) : (body.avatar || ''));

      send(res, 200, {
        user: auth.updateProfile(
          user.id,
          body.username !== undefined ? body.username : user.username,
          avatar
        )
      });
      return;
    }

    if (req.method === 'POST' && url === '/api/account/password') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      send(res, 200, auth.changePassword(user.id, body.currentPassword, body.newPassword));
      return;
    }

    if (req.method === 'GET' && url === '/api/saved-tracks') {
      const user = requireUser(req, res);
      if (!user) return;

      const rows = db.prepare(`
        ${TRACK_SELECT}
        JOIN saved_tracks s ON s.track_id = t.id
        WHERE s.user_id = ?
        ORDER BY s.rowid DESC
      `).all(user.id);

      send(res, 200, { tracks: rows.map(trackRow) });
      return;
    }

    if (req.method === 'POST' && url === '/api/saved-tracks') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      const trackId = Number(body.trackId);

      if (!trackId) {
        send(res, 400, { error: 'Missing trackId' });
        return;
      }

      db.prepare('INSERT OR IGNORE INTO saved_tracks (user_id, track_id) VALUES (?, ?)').run(user.id, trackId);
      send(res, 200, { ok: true, saved: true, trackId });
      return;
    }

    if (req.method === 'DELETE' && url === '/api/saved-tracks') {
      const user = requireUser(req, res);
      if (!user) return;

      const trackId = Number(params.get('trackId'));
      db.prepare('DELETE FROM saved_tracks WHERE user_id = ? AND track_id = ?').run(user.id, trackId);
      send(res, 200, { ok: true, saved: false, trackId });
      return;
    }

    // Playlists
    if (req.method === 'GET' && url === '/api/playlists') {
      const user = requireUser(req, res);
      if (!user) return;

      const rows = db.prepare(`
        SELECT pl.id, pl.name, pl.description, pl.cover,
          (SELECT COUNT(*) FROM playlist_tracks pt WHERE pt.playlist_id = pl.id) AS track_count
        FROM playlists pl
        WHERE pl.user_id = ?
        ORDER BY pl.id DESC
      `).all(user.id);

      send(res, 200, { playlists: rows.map(playlistRow) });
      return;
    }

    if (req.method === 'POST' && url === '/api/playlists') {
      const user = requireUser(req, res);
      if (!user) return;

      const body = await parseBody(req);
      const name = String(body.name || '').trim();

      if (!name) {
        send(res, 400, { error: 'Name is required' });
        return;
      }

      const info = db.prepare('INSERT INTO playlists (user_id, name, description, cover) VALUES (?, ?, ?, ?)')
        .run(user.id, name, body.description || '', body.cover || '');
      send(res, 201, { playlist: playlistRow(playlistWithCount(info.lastInsertRowid)) });
      return;
    }

    const playlistTracksMatch = url.match(/^\/api\/playlists\/(\d+)\/tracks$/);
    if (playlistTracksMatch) {
      const user = requireUser(req, res);
      if (!user) return;

      const playlistId = Number(playlistTracksMatch[1]);
      getOwnedPlaylist(user.id, playlistId);

      if (req.method === 'POST') {
        const body = await parseBody(req);
        const trackId = Number(body.trackId);

        if (!trackId) {
          send(res, 400, { error: 'Missing trackId' });
          return;
        }

        db.prepare('INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id) VALUES (?, ?)').run(playlistId, trackId);
        send(res, 200, { ok: true, playlist: playlistRow(playlistWithCount(playlistId)) });
        return;
      }

      if (req.method === 'DELETE') {
        const trackId = Number(params.get('trackId'));
        db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?').run(playlistId, trackId);
        send(res, 200, { ok: true, playlist: playlistRow(playlistWithCount(playlistId)) });
        return;
      }
    }

    const playlistMatch = url.match(/^\/api\/playlists\/(\d+)$/);
    if (playlistMatch) {
      const playlistId = Number(playlistMatch[1]);

      if (req.method === 'GET') {
        const playlist = db.prepare('SELECT * FROM playlists WHERE id = ?').get(playlistId);
        if (!playlist) {
          const error = new Error('Playlist not found');
          error.status = 404;
          throw error;
        }

        const rows = db.prepare(`
          ${TRACK_SELECT}
          JOIN playlist_tracks pt ON pt.track_id = t.id
          WHERE pt.playlist_id = ?
          ORDER BY pt.rowid ASC
        `).all(playlistId);

        send(res, 200, {
          playlist: playlistRow(playlistWithCount(playlistId)),
          tracks: rows.map(trackRow)
        });
        return;
      }

      const user = requireUser(req, res);
      if (!user) return;
      getOwnedPlaylist(user.id, playlistId);

      if (req.method === 'PUT') {
        const body = await parseBody(req);
        const name = body.name !== undefined ? String(body.name).trim() : null;

        if (body.name !== undefined && !name) {
          send(res, 400, { error: 'Name is required' });
          return;
        }

        if (name) db.prepare('UPDATE playlists SET name = ? WHERE id = ?').run(name, playlistId);
        if (body.description !== undefined) {
          db.prepare('UPDATE playlists SET description = ? WHERE id = ?').run(body.description || '', playlistId);
        }
        if (body.cover !== undefined) {
          db.prepare('UPDATE playlists SET cover = ? WHERE id = ?').run(body.cover || '', playlistId);
        }

        send(res, 200, { playlist: playlistRow(playlistWithCount(playlistId)) });
        return;
      }

      if (req.method === 'DELETE') {
        db.prepare('DELETE FROM playlist_tracks WHERE playlist_id = ?').run(playlistId);
        db.prepare('DELETE FROM playlists WHERE id = ?').run(playlistId);
        send(res, 200, { ok: true });
        return;
      }
    }

    // Serve the built frontend for any other GET request (SPA fallback).
    if (req.method === 'GET' && !url.startsWith('/api/')) {
      const indexPath = path.join(STATIC, 'index.html');
      if (fs.existsSync(indexPath) && fs.statSync(indexPath).isFile()) {
        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.end(fs.readFileSync(indexPath));
        return;
      }
    }

    send(res, 404, { error: 'Not found' });
  } catch (error) {
    send(res, error.status || 400, { error: error.message });
  }
});

server.listen(PORT, () => {
  console.log('Backend running at http://localhost:' + PORT);
});
