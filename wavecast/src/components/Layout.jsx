import { Link, Outlet, NavLink, useNavigate } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { mediaUrl } from '../lib/media';
import Cover from './Cover';
import AsciiBackground from './AsciiBackground';
import '../styles/style.css';
import '../styles/components/queue.css';
import '../styles/components/player.css';
import '../styles/components/header.css';

const SPINNER = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export default function Layout() {
  const navigate = useNavigate();
  const player = usePlayer();
  const library = useLibrary();
  const { currentTrack, currentIndex, playing, progress, volume, queue, playQueueIndex, removeFromQueue, clearQueue, toggle, prev, next, seek, seekDown, seekUp, onVolume, setAudio, playsById } = player;
  const [queueOpen, setQueueOpen] = useState(false);
  const [headerQuery, setHeaderQuery] = useState('');
  const [spin, setSpin] = useState(0);
  const [volumeOpen, setVolumeOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const volumeRef = useRef(null);
  const { user } = library;

  // Close the volume popover when the user clicks elsewhere.
  useEffect(() => {
    const close = (e) => {
      if (volumeRef.current && !volumeRef.current.contains(e.target)) setVolumeOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  // Animate the play button glyph while audio is playing.
  useEffect(() => {
    if (!playing) { setSpin(0); return; }
    const timer = setInterval(() => setSpin((i) => (i + 1) % SPINNER.length), 80);
    return () => clearInterval(timer);
  }, [playing]);

  const loggedIn = !!user;
  const layoutClass = [
    'layout',
    sidebarHidden ? 'layout--sidebar-hidden' : '',
    currentTrack ? '' : 'layout--no-player',
  ].filter(Boolean).join(' ');

  const logout = async () => {
    const token = localStorage.getItem('wavecast_token');
    try { await fetch('/api/logout', { method: 'POST', headers: { Authorization: 'Bearer ' + token } }); } catch {}
    localStorage.removeItem('wavecast_token');
    localStorage.removeItem('wavecast_user');
    localStorage.removeItem('wavecast_logged_in');
    library.refresh();
    window.location.href = '/login';
  };

  return (
    <>
      <AsciiBackground />
      <div className={layoutClass}>
      <aside className="sidebar">
        <NavLink to="/" className="sidebar__brand">
          <img className="logo" src="/logo.svg" alt="Wavecast logo" />
          <div className="brand-name">Wavecast</div>
        </NavLink>
        <div className="sidebar__list">
          <NavLink to="/saved-tracks" className="pl-item">
              <Cover className="pl-cover" />
              <div className="pl-text">
                <div className="pl-text__name">Saved Tracks</div>
                <div className="pl-text__meta">{library.savedTracks.length} tracks</div>
              </div>
          </NavLink>
          <div className="sidebar__title">My Playlists</div>
          {library.playlists.length === 0 && <div className="sidebar__empty">No playlists</div>}
          {library.playlists.map((playlist) => (
            <NavLink key={playlist.id} to={'/playlist?id=' + playlist.id} className="pl-item">
              <Cover src={playlist.cover} className="pl-cover" />
              <div className="pl-text">
                <div className="pl-text__name">{playlist.name}</div>
                <div className="pl-text__meta">{playlist.track_count} tracks</div>
              </div>
            </NavLink>
          ))}
        </div>
      </aside>

      <header className="header">
        <button
          type="button"
          className="header__sidebar-toggle"
          onClick={() => setSidebarHidden((hidden) => !hidden)}
          aria-label={sidebarHidden ? 'Show sidebar' : 'Hide sidebar'}
          aria-expanded={!sidebarHidden}
          title={sidebarHidden ? 'Show sidebar' : 'Hide sidebar'}
          style={{fontWeight: "bold"}}
        >
          {sidebarHidden ? ">" : "<"} 
        </button>
        <form className="search" role="search" onSubmit={(e) => { e.preventDefault(); navigate('/search?q=' + encodeURIComponent(headerQuery.trim())); }}>
          <input type="search" value={headerQuery} onChange={(e) => setHeaderQuery(e.target.value)} placeholder="Search artists, tracks and playlists" aria-label="Search artists, tracks and playlists" />
        </form>
        <div className="header__user">
          {loggedIn && user.avatar && <Cover src={mediaUrl(user.avatar)} className="photo" linkTo="/account"/>}
          {loggedIn ? (
            <NavLink to="/account" className="header__account">{user.username ? user.username : 'Account'}</NavLink>
          ) : (
            <div/>
          )}
          {loggedIn ? (
            <button type="button" className="header__logout" onClick={logout}>Logout</button>
          ) : (
            <NavLink to="/login" className="header__login">Login</NavLink>
          )}
          {loggedIn && <NavLink to="/upload" className="header__upload">Upload</NavLink>}
        </div>
      </header>

      <main className="main">
        <Outlet />
      </main>

      <audio ref={setAudio} preload="none" />
      {currentTrack && (
      <footer className="player">
        <Cover src={currentTrack.cover} className="player__cover" />
        <div className="player__now">{currentTrack.title}</div>
        <button type="button" className="player__back" onClick={prev} aria-label="Back">≪</button>
        <button type="button" className="player__play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? SPINNER[spin] : '▶'}</button>
        <button type="button" className="player__forward" onClick={next} aria-label="Forward">≫</button>
        <div className="volume" ref={volumeRef}>
          <button type="button" className="volume__button" onClick={() => setVolumeOpen((v) => !v)} aria-label="Volume">♪</button>
          {volumeOpen && (
            <div className="volume__popover">
              <input className="volume__slider" type="range" min="0" max="1" step="0.01" value={volume} onChange={onVolume} aria-label="Volume level" />
            </div>
          )}
        </div>
        <input
          className="player__progress"
          id="playerProgress"
          type="range"
          min="0"
          max="1"
          step="0.001"
          defaultValue="0"
          onInput={seek}
          onPointerDown={seekDown}
          onPointerUp={seekUp}
          onPointerCancel={seekUp}
          aria-label="Seek"
        />
        <a className="player__progress-text">{progress}</a>
        <button type="button" className="player__queue" onClick={() => setQueueOpen(true)} aria-label="Queue">≡</button>
      </footer>
      )}
      {queueOpen && (
        <div className="modal-backdrop" onClick={() => setQueueOpen(false)}>
          <div className="modal modal--queue" onClick={(e) => e.stopPropagation()}>
            <div className="modal__head">
              <h2 className="box__title">Queue</h2>
              <div className="row-head-actions">
                {queue.length > 0 && <button type="button" className="track__buttons" onClick={clearQueue}>Clear queue</button>}
                <button type="button" className="track__buttons" onClick={() => setQueueOpen(false)}>Close</button>
              </div>
            </div>
            <div className="queue">
              {queue.length === 0 && <div className="box"><div className="track__metrics">Your queue is empty.</div></div>}
              {queue.map((tr, i) => (
                <article
                  className={'box track' + (i === currentIndex ? ' track--current' : '')}
                  key={i}
                  aria-current={i === currentIndex ? 'true' : undefined}
                >
                  <div className="track__row">
                    <Cover src={tr.cover} className="track__cover" placeholder="Track Cover" />
                    <div className="track__body">
                      <div className="queue__title-row">
                        <span className={'queue__index'}>
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <Link to={'/track?id=' + tr.id} className="track__name" onClick={() => setQueueOpen(false)}>{tr.title}</Link>
                        {i === currentIndex && <span className="queue__now-playing">Now Playing</span>}
                      </div>
                      <div>
                        <div className="track__author">{tr.artist}</div>
                        <div className="track__meta">
                          <div className="track__metrics">{tr.genre || 'Genre'} &#x2022;</div>
                          <div className="track__metrics">{playsById[tr.id] ?? tr.plays ?? 0} plays &#x2022;</div>
                          <div className="track__metrics">{tr.comment_count || 0} comments</div>
                            <button type="button" className="track__buttons" onClick={() => { playQueueIndex(i); setQueueOpen(false); }}>PLAY</button>
                            <button type="button" className="track__buttons" onClick={() => removeFromQueue(i)}>REMOVE</button>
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
      </div>
    </>
  );
}
