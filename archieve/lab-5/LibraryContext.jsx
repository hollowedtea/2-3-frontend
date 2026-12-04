import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { api } from '../lib/api';

const LibraryContext = createContext(null);

export function LibraryProvider({ children }) {
  const [user, setUser] = useState(null);
  const [savedTracks, setSavedTracks] = useState([]);
  const [playlists, setPlaylists] = useState([]);

  // Reload the signed-in user's profile, saved tracks and playlists.
  const refresh = useCallback(async () => {
    if (!localStorage.getItem('wavecast_token')) {
      setUser(null);
      setSavedTracks([]);
      setPlaylists([]);
      return;
    }
    try {
      const [me, saved, list] = await Promise.all([api.me(), api.savedTracks(), api.playlists()]);
      setUser(me.user);
      setSavedTracks(saved.tracks || []);
      setPlaylists(list.playlists || []);
    } catch {
      setUser(null);
      setSavedTracks([]);
      setPlaylists([]);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const isSaved = (id) => savedTracks.some((t) => t.id === id);

  const toggleSave = async (track) => {
    if (!localStorage.getItem('wavecast_token')) return 'login';
    const existing = savedTracks.some((t) => t.id === track.id);
    try {
      if (existing) {
        await api.unsaveTrack(track.id);
        setSavedTracks((list) => list.filter((t) => t.id !== track.id));
        return 'unsaved';
      }
      await api.saveTrack(track.id);
      setSavedTracks((list) => [track, ...list]);
      return 'saved';
    } catch {
      return 'error';
    }
  };

  const createPlaylist = async (payload) => {
    const data = await api.createPlaylist(payload);
    setPlaylists((list) => [data.playlist, ...list]);
    return data.playlist;
  };

  const updatePlaylist = async (id, payload) => {
    const data = await api.updatePlaylist(id, payload);
    setPlaylists((list) => list.map((p) => (p.id === id ? data.playlist : p)));
    return data.playlist;
  };

  const deletePlaylist = async (id) => {
    await api.deletePlaylist(id);
    setPlaylists((list) => list.filter((p) => p.id !== id));
  };

  const addToPlaylist = async (id, trackId) => {
    const data = await api.addToPlaylist(id, trackId);
    setPlaylists((list) => list.map((p) => (p.id === id ? data.playlist : p)));
    return data.playlist;
  };

  const removeFromPlaylist = async (id, trackId) => {
    const data = await api.removeFromPlaylist(id, trackId);
    setPlaylists((list) => list.map((p) => (p.id === id ? data.playlist : p)));
    return data.playlist;
  };

  return (
    <LibraryContext.Provider value={{ user, setUser, savedTracks, playlists, refresh, isSaved, toggleSave, createPlaylist, updatePlaylist, deletePlaylist, addToPlaylist, removeFromPlaylist }}>
      {children}
    </LibraryContext.Provider>
  );
}

export function useLibrary() {
  return useContext(LibraryContext);
}
