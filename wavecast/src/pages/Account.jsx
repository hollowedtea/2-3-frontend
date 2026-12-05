import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import ImageUpload from '../components/ImageUpload';
import Cover from '../components/Cover';
import '../styles/components/queue.css';
import '../styles/pages/account.css';
import '../styles/base/forms.css';

function TrackLine({ track, onPlay, onQueue, action, onAction, playsById, showPlayQueue = true }) {
  return (
    <div className="account-track">
      <Cover src={track.cover} className="account-track__cover" />
      <div className="account-track__body">
        <Link className="account-track__title" to={'/track?id=' + track.id}>{track.title}</Link>
        {track.profile_id
          ? <Link className="track__author" to={'/profile/' + track.profile_id}>{track.artist}</Link>
          : <div className="track__author">{track.artist}</div>}
        <div className="track__metrics">{playsById[track.id] ?? track.plays ?? 0} plays · {track.comment_count || 0} comments</div>
      </div>
      {showPlayQueue && (
        <>
          <button type="button" className="track__buttons" onClick={() => onPlay(track)}>PLAY</button>
          <button type="button" className="track__buttons" onClick={() => onQueue(track)}>ADD TO QUEUE</button>
        </>
      )}
      {action && <button type="button" className="track__buttons" onClick={() => onAction(track)}>{action}</button>}
    </div>
  );
}

export default function Account() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = localStorage.getItem('wavecast_token');
  const library = useLibrary();
  const { user, setUser } = library;
  const { playTrack, addToQueue, playQueue, playsById } = usePlayer();
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [status, setStatus] = useState('');
  const [modal, setModal] = useState(null);
  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formCover, setFormCover] = useState('');
  const [modalStatus, setModalStatus] = useState('');
  const [activePlaylist, setActivePlaylist] = useState(null);
  const [playlistTracks, setPlaylistTracks] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerTracks, setPickerTracks] = useState([]);

  // Derive the picker list from the current playlist so it changes immediately.
  const availablePickerTracks = pickerTracks.filter(
    (track) => !playlistTracks.some((added) => added.id === track.id)
  );

  useEffect(() => {
    if (user) {
      setUsername(user.username);
      setAvatar(user.avatar || '');
    }
  }, [user]);

  useEffect(() => {
    const id = Number(searchParams.get('playlist'));
    if (!id || !library.playlists.length) return;
    api.getPlaylist(id).then((d) => {
      setActivePlaylist(d.playlist);
      setPlaylistTracks(d.tracks);
    }).catch(() => {});
  }, [searchParams, library.playlists]);

  const logout = async () => {
    try { await api.logout(); } catch {}
    localStorage.removeItem('wavecast_token');
    localStorage.removeItem('wavecast_user');
    localStorage.removeItem('wavecast_logged_in');
    library.refresh();
    navigate('/login');
  };

  const handleSave = async (track) => {
    const result = await library.toggleSave(track);
    if (result === 'login') navigate('/login');
  };

  const saveProfile = async (e) => {
    e.preventDefault();
    setStatus('');
    try {
      const data = await api.updateAccount({ username, avatar });
      localStorage.setItem('wavecast_user', JSON.stringify(data.user));
      setUser(data.user);
      setUsername(data.user.username);
      setStatus('Profile saved.');
    } catch (err) {
      setStatus(err.message);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setStatus('');
    if (newPassword !== confirmPassword) {
      setStatus("Passwords don't match");
      return;
    }
    try {
      await api.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus('Password changed.');
    } catch (err) {
      setStatus(err.message);
    }
  };

  const openCreate = () => {
    setFormName('');
    setFormDescription('');
    setFormCover('');
    setModalStatus('');
    setModal({ type: 'create' });
  };

  const openEdit = (playlist) => {
    setFormName(playlist.name);
    setFormDescription(playlist.description);
    setFormCover(playlist.cover || '');
    setModalStatus('');
    setModal({ type: 'edit', playlist });
  };

  const savePlaylist = async (e) => {
    e.preventDefault();
    if (!formName.trim()) { setModalStatus('Name is required.'); return; }
    try {
      if (modal.type === 'create') {
        const created = await library.createPlaylist({ name: formName, description: formDescription, cover: formCover });
        setActivePlaylist(created);
        setPlaylistTracks([]);
      } else {
        const updated = await library.updatePlaylist(modal.playlist.id, { name: formName, description: formDescription, cover: formCover });
        if (activePlaylist && activePlaylist.id === updated.id) setActivePlaylist(updated);
      }
      setModal(null);
    } catch (err) {
      setModalStatus(err.message);
    }
  };

  const removePlaylist = async (playlist) => {
    if (!window.confirm('Delete this playlist? This cannot be undone.')) return;

    try {
      await library.deletePlaylist(playlist.id);
      if (activePlaylist && activePlaylist.id === playlist.id) {
        setActivePlaylist(null);
        setPlaylistTracks([]);
      }
    } catch (err) {
      setStatus(err.message);
    }
  };

  const playPlaylist = async (playlist) => {
    try {
      const data = await api.getPlaylist(playlist.id);
      playQueue(data.tracks);
    } catch (err) {
      setStatus(err.message);
    }
  };

  const reloadActive = async (id) => {
    const data = await api.getPlaylist(id);
    setActivePlaylist(data.playlist);
    setPlaylistTracks(data.tracks);
  };

  const openPicker = async () => {
    if (!activePlaylist) return;
    try {
      const data = await api.savedTracks();
      setPickerTracks(data.tracks || []);
      setPickerOpen(true);
    } catch (err) {
      setStatus(err.message);
    }
  };

  const addTrack = async (track) => {
    try {
      await library.addToPlaylist(activePlaylist.id, track.id);
      await reloadActive(activePlaylist.id);
    } catch (err) {
      setStatus(err.message);
    }
  };

  const dropTrack = async (track) => {
    try {
      await library.removeFromPlaylist(activePlaylist.id, track.id);
      await reloadActive(activePlaylist.id);
    } catch (err) {
      setStatus(err.message);
    }
  };

  if (!token) {
    return (
      <section className="box notice">
        <div className="hero__title">Account</div>
        <div className="track__metrics">Log in to manage your library.</div>
        <button type="button" className="track__buttons" onClick={() => navigate('/login')}>LOG IN</button>
      </section>
    );
  }

  return (
    <>
      <section className="box hero">
        <div className="hero__title">Account</div>
        <div className="hero__text">Manage your profile, playlists and saved tracks.</div>
      </section>
      <div className="account-page">
        <section className="box account__section">
          <h2 className="box__title">Profile</h2>
          <div className="account__profile">
            {user && user.avatar ? <img className="account__avatar-image" src={mediaUrl(user.avatar)} alt="" /> : <div className="cover-placeholder account__avatar">AVATAR</div>}
            <div>
              <div className="account__name">{user ? user.username : 'Account'}</div>
              <div className="track__metrics">{user ? user.email : ''}</div>
            </div>
          </div>
          {user && <Link to="/profile" className="track__buttons account__public">VIEW PUBLIC PROFILE</Link>}
          <form className="account-form" onSubmit={saveProfile}>
            <label className="field"><span>Nickname</span><input type="text" value={username} onChange={(e) => setUsername(e.target.value)} required /></label>
            <ImageUpload label="Avatar" value={avatar} onChange={setAvatar} />
            <button type="submit" className="track__buttons">SAVE PROFILE</button>
          </form>
          <form className="account-form" onSubmit={savePassword}>
            <label className="field"><span>Current Password</span><input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required /></label>
            <label className="field"><span>New Password</span><input type="password" minLength="8" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required /></label>
            <label className="field"><span>Confirm New Password</span><input type="password" minLength="8" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></label>
            <button type="submit" className="track__buttons">CHANGE PASSWORD</button>
          </form>
          <p className="form-error" role="alert" hidden={!status}>{status}</p>
          <button type="button" className="track__buttons account__logout" onClick={logout}>LOGOUT</button>
        </section>

        <section className="box account__section">
          <div className="row-head">
            <h2 className="box__title">My Playlists</h2>
            <button type="button" className="track__buttons" onClick={openCreate}>NEW PLAYLIST</button>
          </div>
          {library.playlists.length === 0 && <div className="track__metrics">No playlists yet.</div>}
          {library.playlists.map((playlist) => (
            <div className="account-playlist" key={playlist.id}>
              <Cover src={playlist.cover} className="account-playlist__cover" />
              <button type="button" className="account-playlist__name" onClick={() => navigate('/playlist?id=' + playlist.id)}>
                <span className="account-playlist__title">{playlist.name}</span>
                <span className="track__metrics">{playlist.track_count} tracks</span>
              </button>
              <button type="button" className="track__buttons" onClick={() => playPlaylist(playlist)}>PLAY</button>
              <button type="button" className="track__buttons" onClick={() => reloadActive(playlist.id).catch((err) => setStatus(err.message))}>MANAGE</button>
              <button type="button" className="track__buttons" onClick={() => openEdit(playlist)}>EDIT</button>
              <button type="button" className="track__buttons" onClick={() => removePlaylist(playlist)}>DELETE</button>
            </div>
          ))}
          {activePlaylist && (
            <div className="account__panel">
              <div className="row-head">
                <h2 className="box__title">{activePlaylist.name}</h2>
                <div className="row-head-actions">
                  <button type="button" className="track__buttons" onClick={openPicker}>ADD SAVED TRACKS</button>
                  <button type="button" className="track__buttons" onClick={() => setActivePlaylist(null)}>CLOSE</button>
                </div>
              </div>
              {activePlaylist.description && <div className="track__metrics">{activePlaylist.description}</div>}
              {playlistTracks.length === 0 && <div className="track__metrics">No tracks yet.</div>}
              {playlistTracks.map((track) => (
                <TrackLine key={track.id} track={track} action="REMOVE" onAction={dropTrack} playsById={playsById} showPlayQueue={false} />
              ))}
            </div>
          )}
        </section>

        <section className="box account__section">
          <h2 className="box__title">Saved Tracks</h2>
          {library.savedTracks.length === 0 && <div className="track__metrics">No saved tracks yet.</div>}
          {library.savedTracks.map((track) => (
            <TrackLine key={track.id} track={track} onPlay={playTrack} onQueue={addToQueue} action="REMOVE" onAction={handleSave} playsById={playsById} />
          ))}
        </section>
      </div>

      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h2 className="box__title">{modal.type === 'create' ? 'New Playlist' : 'Edit Playlist'}</h2>
              <button type="button" className="track__buttons" onClick={() => setModal(null)}>CLOSE</button>
            </div>
            <form className="account-form" onSubmit={savePlaylist}>
              <label className="field"><span>Name</span><input type="text" value={formName} onChange={(e) => setFormName(e.target.value)} required /></label>
              <label className="field"><span>Description</span><input type="text" value={formDescription} onChange={(e) => setFormDescription(e.target.value)} /></label>
              <ImageUpload label="Playlist Cover" value={formCover} onChange={setFormCover} />
              <p className="form-error" role="alert" hidden={!modalStatus}>{modalStatus}</p>
              <button type="submit" className="track__buttons">{modal.type === 'create' ? 'CREATE' : 'SAVE'}</button>
            </form>
          </div>
        </div>
      )}

      {pickerOpen && (
        <div className="modal-backdrop" onClick={() => setPickerOpen(false)}>
          <div className="modal modal--queue" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h2 className="box__title">Select Saved Tracks</h2>
              <div className="row-head-actions">
                <button type="button" className="track__buttons" onClick={() => setPickerOpen(false)}>CLOSE</button>
              </div>
            </div>
            <div className="queue">
              {availablePickerTracks.length === 0 && (
                <div className="box">
                  <div className="track__metrics">No saved tracks left to add.</div>
                </div>
              )}
              {availablePickerTracks.map((track) => (
                <article className="box track" key={track.id}>
                  <div className="track__row">
                    <Cover src={track.cover} className="track__cover" placeholder="Track Cover" />
                    <div className="track__body">
                      <div className="queue__title-row">
                        <Link to={'/track?id=' + track.id} className="track__name" onClick={() => setPickerOpen(false)}>{track.title}</Link>
                      </div>
                      <div>
                        <div className="track__author">{track.artist}</div>
                        <div className="track__meta">
                          <div className="track__metrics">{track.genre || 'Genre'} &#x2022;</div>
                          <div className="track__metrics">{playsById[track.id] ?? track.plays ?? 0} plays &#x2022;</div>
                          <div className="track__metrics">{track.comment_count || 0} comments</div>
                          <button type="button" className="track__buttons" onClick={() => addTrack(track)}>ADD</button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
