import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/pages/saved-tracks.css';
import '../styles/base/forms.css';

export default function SavedTracks() {
  const navigate = useNavigate();
  const library = useLibrary();
  const { playTrack, addToQueue, playsById } = usePlayer();
  const [selected, setSelected] = useState([]);
  const [playlistModal, setPlaylistModal] = useState(false);
  const [status, setStatus] = useState('');
  const selectedTracks = library.savedTracks.filter((t) => selected.includes(t.id));

  const toggle = (id) => {
    setSelected((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));
  };

  const queueSelected = () => {
    selectedTracks.forEach((track) => addToQueue(track));
    setSelected([]);
  };

  const addSelectedToPlaylist = async (playlist) => {
    try {
      for (const track of selectedTracks) {
        await library.addToPlaylist(playlist.id, track.id);
      }
      setPlaylistModal(false);
      setSelected([]);
      setStatus('Added to ' + playlist.name + '.');
    } catch (err) {
      setStatus(err.message);
    }
  };

  return (
    <>
      <section className="box hero">
        <div className="hero__title">Saved Tracks</div>
        <div className="hero__text">{library.savedTracks.length} {library.savedTracks.length === 1 ? 'track' : 'tracks'} in your library</div>
      </section>
      <div className="feed-label">Your Music</div>
      <section className="box selection-bar">
        <div className="row-head">
          <div className="track__metrics">Selection — {selected.length} selected</div>
          <div className="row-head-actions">
            <button type="button" className="track__buttons" onClick={() => setSelected(library.savedTracks.map((t) => t.id))} disabled={!library.savedTracks.length}>SELECT ALL</button>
            <button type="button" className="track__buttons" onClick={() => setSelected([])} disabled={!selected.length}>CLEAR</button>
            <button type="button" className="track__buttons" onClick={queueSelected} disabled={!selected.length}>ADD TO QUEUE</button>
            <button type="button" className="track__buttons" onClick={() => setPlaylistModal(true)} disabled={!selected.length}>ADD TO PLAYLIST</button>
          </div>
        </div>
        <p className="form-error" role="alert" hidden={!status}>{status}</p>
      </section>
      <div className="feed">
        {library.savedTracks.length === 0 && <div className="box"><div className="track__metrics">No saved tracks yet.</div></div>}
        {library.savedTracks.map((t) => (
          <article className="box track" key={t.id}>
            <div className="track__row">
              <Cover src={t.cover} className="track__cover" placeholder="Track Cover" />
              <div className="track__body">
                <div className="track__title-row">
                  <label className="selection-check">
                    <input type="checkbox" checked={selected.includes(t.id)} onChange={() => toggle(t.id)} aria-label={'Select ' + t.title} />
                  </label>
                  <Link to={'/track?id=' + t.id} className="track__name">{t.title}</Link>
                </div>
                {t.profile_id
                  ? <Link to={'/profile/' + t.profile_id} className="track__author">{t.artist}</Link>
                  : <div className="track__author">{t.artist}</div>}
                <Waveform src={t.src} />
                <div className="track__meta">
                  <div className="track__metrics">{t.genre || 'Genre'} &#x2022;</div>
                  <div className="track__metrics">{playsById[t.id] ?? t.plays ?? 0} plays &#x2022;</div>
                  <div className="track__metrics">{t.comment_count || 0} comments</div>
                  <button type="button" className="track__buttons" onClick={() => playTrack(t)}>PLAY</button>
                  <button type="button" className="track__buttons" onClick={() => addToQueue(t)}>ADD TO QUEUE</button>
                  <button type="button" className="track__buttons" onClick={async () => { const r = await library.toggleSave(t); if (r === 'login') navigate('/login'); }}>REMOVE</button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {playlistModal && (
        <div className="modal-backdrop" onClick={() => setPlaylistModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h2 className="box__title">Add to Playlist</h2>
              <button type="button" className="track__buttons" onClick={() => setPlaylistModal(false)}>CLOSE</button>
            </div>
            <div className="modal__list">
              {library.playlists.length === 0 && <div className="track__metrics">No playlists yet.</div>}
              {library.playlists.map((playlist) => (
                <button type="button" className="modal__item" key={playlist.id} onClick={() => addSelectedToPlaylist(playlist)}>
                  <span className="modal__item-title">{playlist.name}</span>
                  <span className="track__metrics">{playlist.track_count} tracks</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
