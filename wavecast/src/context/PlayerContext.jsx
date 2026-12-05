import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';
import { useLibrary } from './LibraryContext';

const PlayerContext = createContext(null);

function norm(track) {
  return { ...track, src: mediaUrl(track.src) };
}

const VOLUME_KEY = 'wavecast_volume';

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const minutes = Math.floor(value / 60);
  const seconds = Math.floor(value % 60);
  return minutes + ':' + (seconds < 10 ? '0' : '') + seconds;
}

function normalizeVolume(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.min(1, Math.max(0, number));
}

function loadVolume() {
  try {
    const raw = localStorage.getItem(VOLUME_KEY);
    return raw === null ? 1 : normalizeVolume(raw);
  } catch {
    return 1;
  }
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
  const hasPlayedRef = useRef(false);
  const nextRef = useRef(null);
  const resumeAfterSeekRef = useRef(false);
  const [audioReady, setAudioReady] = useState(false);
  const setAudio = useCallback((node) => {
    audioRef.current = node;
    setAudioReady(!!node);
  }, []);
  const [tracks, setTracks] = useState([]);
  const [queue, setQueue] = useState([]);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState('0:00 / 0:00');
  const [volume, setVolume] = useState(loadVolume);
  const [recent, setRecent] = useState(() => loadRecent(null));
  const [playsById, setPlaysById] = useState({});
  currentTrackRef.current = currentTrack;

  useEffect(() => {
    fetch('/api/tracks')
      .then((r) => r.json())
      .then((d) => { if (d.tracks) setTracks(d.tracks.map(norm)); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !currentTrack) return;

    // A new src temporarily pauses the element; ignore that pause until real playback starts.
    hasPlayedRef.current = false;
    audio.src = currentTrack.src;

    const updateProgress = () => {
      const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      setProgress(formatTime(audio.currentTime) + ' / ' + formatTime(duration));
      const el = document.getElementById('playerProgress');
      if (el) {
        el.style.setProperty('--progress', duration ? (audio.currentTime / duration) * 100 + '%' : '0%');
        el.value = duration ? audio.currentTime / duration : 0;
      }
    };

    const onPlay = () => {
      hasPlayedRef.current = true;
      setPlaying(true);
      updateProgress();
    };
    const onPause = () => {
      if (!hasPlayedRef.current) return;
      setPlaying(false);
      updateProgress();
    };
    const onEnded = () => {
      hasPlayedRef.current = false;
      setPlaying(false);
      updateProgress();
      if (nextRef.current) nextRef.current();
    };
    const onError = () => {
      hasPlayedRef.current = false;
      setPlaying(false);
      setProgress('0:00 / 0:00');
      const el = document.getElementById('playerProgress');
      if (el) {
        el.style.setProperty('--progress', '0%');
        el.value = 0;
      }
    };

    const events = {
      play: onPlay,
      pause: onPause,
      ended: onEnded,
      error: onError,
      timeupdate: updateProgress,
      seeked: updateProgress,
      loadedmetadata: updateProgress,
      durationchange: updateProgress,
    };

    Object.entries(events).forEach(([name, handler]) => audio.addEventListener(name, handler));
    return () => Object.entries(events).forEach(([name, handler]) => audio.removeEventListener(name, handler));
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
      audio.play().catch(() => setPlaying(false));
    } else {
      audio.pause();
    }
  }, [playing, currentTrack, audioReady]);

  useEffect(() => {
    const audio = audioRef.current;
    if (audio) audio.volume = volume;
    try { localStorage.setItem(VOLUME_KEY, String(volume)); } catch {}
  }, [volume, audioReady]);

  const addToQueue = (track) => {
    setQueue((q) => [...q, norm(track)]);
  };

  const removeFromQueue = (i) => {
    setQueue((q) => q.filter((_, idx) => idx !== i));

    // Keep the marker pointing at the same position when an earlier item is removed.
    if (i < currentIndex) setCurrentIndex((idx) => idx - 1);
    if (i === currentIndex) {
      setCurrentIndex(-1);
      setCurrentTrack(null);
      setPlaying(false);
    }
  };

  const clearQueue = () => {
    setQueue([]);
    setCurrentIndex(-1);
    setCurrentTrack(null);
    setPlaying(false);
  };

  const playTrack = (track) => {
    const nt = norm(track);
    const existing = queue.findIndex((t) => t.src === nt.src);
    const index = existing >= 0 ? existing : queue.length;

    if (existing < 0) setQueue((q) => [...q, nt]);
    setCurrentTrack(nt);
    setCurrentIndex(index);
    setPlaying(true);
    recordPlay(nt);
  };

  const advance = (dir) => {
    if (!queue.length) return;
    const index = currentIndex >= 0 && currentIndex < queue.length
      ? (currentIndex + dir + queue.length) % queue.length
      : 0;

    setCurrentTrack(queue[index]);
    setCurrentIndex(index);
    setPlaying(true);
    recordPlay(queue[index]);
  };

  const playQueueIndex = (index) => {
    const track = queue[index];
    if (!track) return;
    setCurrentTrack(track);
    setCurrentIndex(index);
    setPlaying(true);
    recordPlay(track);
  };

  const playQueue = (list) => {
    const normalized = (list || []).map(norm);
    if (!normalized.length) return;
    setQueue(normalized);
    setCurrentTrack(normalized[0]);
    setCurrentIndex(0);
    setPlaying(true);
    recordPlay(normalized[0]);
  };

  const toggle = () => {
    if (!currentTrack) {
      if (queue.length) {
        setCurrentTrack(queue[0]);
        setCurrentIndex(0);
        setPlaying(true);
        recordPlay(queue[0]);
      }
      return;
    }
    setPlaying((p) => !p);
  };

  const next = () => advance(1);
  const prev = () => advance(-1);
  nextRef.current = next;

  // Pause while scrubbing, then resume at the chosen timestamp on release.
  const seekDown = () => {
    const audio = audioRef.current;
    if (!audio) return;
    resumeAfterSeekRef.current = !audio.paused;
    if (!audio.paused) audio.pause();
  };

  const seek = (e) => {
    const audio = audioRef.current;
    const ratio = Number(e.target.value);
    if (audio && audio.duration) audio.currentTime = Math.max(0, Math.min(1, ratio)) * audio.duration;
  };

  const seekUp = () => {
    const audio = audioRef.current;
    const shouldResume = resumeAfterSeekRef.current;
    resumeAfterSeekRef.current = false;
    if (audio && shouldResume) audio.play().catch(() => {});
  };
  const onVolume = (e) => {
    const v = normalizeVolume(e.target.value);
    setVolume(v);
    if (audioRef.current) audioRef.current.volume = v;
  };

  return (
    <PlayerContext.Provider value={{ tracks, queue, currentTrack, currentIndex, playing, progress, volume, recent, clearRecent, playsById, playTrack, addToQueue, playQueueIndex, playQueue, removeFromQueue, clearQueue, toggle, prev, next, seek, seekDown, seekUp, onVolume, audioRef, setAudio }}>
      {children}
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  return useContext(PlayerContext);
}
