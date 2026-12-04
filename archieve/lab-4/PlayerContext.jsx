import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';
import { useLibrary } from './LibraryContext';

const PlayerContext = createContext(null);

function norm(track) {
  return { ...track, src: mediaUrl(track.src) };
}

// Recently played tracks are stored per user so guests never share history.
function recentKey(user) {
  return user ? 'wavecast_recent_' + user.id : null;
}

function loadRecent(user) {
  const key = recentKey(user);
  if (!key) return [];
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function PlayerProvider({ children }) {
  const { user } = useLibrary();
  const audioRef = useRef(null);
  const currentTrackRef = useRef(null);
  const [audioReady, setAudioReady] = useState(false);
  const setAudio = useCallback((node) => {
    audioRef.current = node;
    setAudioReady(!!node);
  }, []);
  const [tracks, setTracks] = useState([]);
  const [queue, setQueue] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState('0:00 / 0:00');
  const [volume, setVolume] = useState(1);
  const [recent, setRecent] = useState(() => loadRecent(null));
  const [playsById, setPlaysById] = useState({});
  currentTrackRef.current = currentTrack;

  useEffect(() => {
    fetch('http://localhost:4000/api/tracks')
      .then((r) => r.json())
      .then((d) => { if (d.tracks) setTracks(d.tracks.map(norm)); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;
    audio.src = currentTrack.src;
    const onTime = () => {
      if (audio.duration) {
        const pct = (audio.currentTime / audio.duration) * 100;
        const m = (s) => { const mm = Math.floor(s/60); const ss = Math.floor(s%60); return mm + ':' + (ss<10?'0':'') + ss; };
        setProgress(m(audio.currentTime) + ' / ' + m(audio.duration));
        const el = document.getElementById('playerProgress');
        if (el) el.style.setProperty('--progress', pct + '%');
      }
    };
    audio.addEventListener('timeupdate', onTime);
    return () => audio.removeEventListener('timeupdate', onTime);
  }, [currentTrack, audioReady]);

  useEffect(() => {
    setRecent(loadRecent(user));
  }, [user ? user.id : null]);

  useEffect(() => {
    const key = recentKey(user);
    if (key) localStorage.setItem(key, JSON.stringify(recent));
  }, [recent, user]);

  const recordPlay = (track) => {
    if (!track) return;

    if (user) {
      setRecent((list) => [track, ...list.filter((t) => t.src !== track.src)].slice(0, 10));
    }

    if (!track.id) return;

    // Report a play only once the track has a usable duration.
    const submit = (duration) => {
      if (currentTrackRef.current && currentTrackRef.current.id !== track.id) return;
      api.registerPlay(track.id, duration).then((data) => {
        if (typeof data.plays === 'number') {
          setPlaysById((map) => ({ ...map, [track.id]: data.plays }));
        }
      }).catch(() => {});
    };
    const audio = audioRef.current;
    if (audio && currentTrackRef.current === track && Number.isFinite(audio.duration) && audio.duration > 0) {
      submit(audio.duration);
    } else if (audio) {
      const onMeta = () => submit(Number.isFinite(audio.duration) ? audio.duration : 0);
      audio.addEventListener('loadedmetadata', onMeta, { once: true });
    } else {
      submit(0);
    }
  };

  const clearRecent = () => setRecent([]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing && currentTrack) {
      audio.play().catch(()=>{});
    } else {
      audio.pause();
    }
  }, [playing, currentTrack, audioReady]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
  }, [volume, audioReady]);

  const addToQueue = (track) => {
    setQueue((q) => [...q, norm(track)]);
  };

  const removeFromQueue = (i) => {
    setQueue((q) => q.filter((_, idx) => idx !== i));
  };

  const clearQueue = () => setQueue([]);

  const playTrack = (track) => {
    const nt = norm(track);
    setQueue((q) => (q.some((t) => t.src === nt.src) ? q : [...q, nt]));
    setCurrentTrack(nt);
    setPlaying(true);
    recordPlay(nt);
  };

  const advance = (dir) => {
    if (!queue.length) return;
    if (!currentTrack) {
      setCurrentTrack(queue[0]);
      setPlaying(true);
      recordPlay(queue[0]);
      return;
    }
    const idx = queue.findIndex((t) => t.src === currentTrack.src);
    if (idx === -1) return;
    const next = (idx + dir + queue.length) % queue.length;
    setCurrentTrack(queue[next]);
    setPlaying(true);
    recordPlay(queue[next]);
  };

  const playQueue = (list) => {
    const normalized = (list || []).map(norm);
    if (!normalized.length) return;
    setQueue(normalized);
    setCurrentTrack(normalized[0]);
    setPlaying(true);
    recordPlay(normalized[0]);
  };

  const toggle = () => {
    if (!currentTrack) {
      if (queue.length) { setCurrentTrack(queue[0]); setPlaying(true); recordPlay(queue[0]); }
      return;
    }
    setPlaying((p) => !p);
  };

  const next = () => advance(1);
  const prev = () => advance(-1);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const onEnd = () => next();
    audio.addEventListener('ended', onEnd);
    return () => audio.removeEventListener('ended', onEnd);
  });

  const seek = (e) => {
    const audio = audioRef.current;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = (e.clientX - rect.left) / rect.width;
    if (audio && audio.duration) audio.currentTime = Math.max(0, Math.min(1, ratio)) * audio.duration;
  };
  const onVolume = (e) => {
    const v = parseFloat(e.target.value);
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  };

  return (
    <PlayerContext.Provider value={{ tracks, queue, currentTrack, playing, progress, volume, recent, clearRecent, playsById, playTrack, addToQueue, playQueue, removeFromQueue, clearQueue, toggle, prev, next, seek, onVolume, audioRef, setAudio }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}
