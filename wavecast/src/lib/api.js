const API_BASE = import.meta.env.VITE_API_URL ?? '';

function getToken() {
  return localStorage.getItem('wavecast_token');
}

async function request(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...options.headers };
  const token = getToken();

  if (token) headers.Authorization = 'Bearer ' + token;

  const res = await fetch(API_BASE + path, { ...options, headers });
  const data = await res.json().catch(() => ({}));

  if (!res.ok) throw new Error(data.error || 'Request failed');
  return data;
}

function json(method, path, payload) {
  return request(path, {
    method,
    body: payload === undefined ? undefined : JSON.stringify(payload)
  });
}

export const api = {
  // Auth
  register: (payload) => json('POST', '/api/register', payload),
  login: (payload) => json('POST', '/api/login', payload),
  logout: () => json('POST', '/api/logout'),
  me: () => request('/api/me'),

  // Tracks
  tracks: () => request('/api/tracks'),
  track: (id) => request('/api/tracks/' + id),
  deleteTrack: (id) => json('DELETE', '/api/tracks/' + id),
  registerPlay: (trackId, duration) => json('POST', '/api/tracks/' + trackId + '/play', { duration: duration || 0 }),
  search: (q, limit = 20) => request('/api/search?q=' + encodeURIComponent(q) + '&limit=' + limit),

  // Comments
  comments: (trackId) => request('/api/tracks/' + trackId + '/comments'),
  addComment: (trackId, body) => json('POST', '/api/tracks/' + trackId + '/comments', { body }),
  deleteComment: (id) => json('DELETE', '/api/comments/' + id),

  // Uploads
  upload: (payload) => json('POST', '/api/upload', payload),
  uploadImage: (data) => json('POST', '/api/images', { data }),

  // Profiles and account
  profiles: () => request('/api/profiles'),
  profile: (id) => request('/api/profiles/' + id),
  updateAccount: (payload) => json('PUT', '/api/account', payload),
  changePassword: (payload) => json('POST', '/api/account/password', payload),

  // Saved tracks
  savedTracks: () => request('/api/saved-tracks'),
  saveTrack: (trackId) => json('POST', '/api/saved-tracks', { trackId }),
  unsaveTrack: (trackId) => json('DELETE', '/api/saved-tracks?trackId=' + trackId),

  // Playlists
  playlists: () => request('/api/playlists'),
  getPlaylist: (id) => request('/api/playlists/' + id),
  createPlaylist: (payload) => json('POST', '/api/playlists', payload),
  updatePlaylist: (id, payload) => json('PUT', '/api/playlists/' + id, payload),
  deletePlaylist: (id) => json('DELETE', '/api/playlists/' + id),
  addToPlaylist: (id, trackId) => json('POST', '/api/playlists/' + id + '/tracks', { trackId }),
  removeFromPlaylist: (id, trackId) => json('DELETE', '/api/playlists/' + id + '/tracks?trackId=' + trackId)
};
