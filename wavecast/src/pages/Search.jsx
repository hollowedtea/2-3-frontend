import { useState, useEffect, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { api } from '../lib/api';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/pages/search.css';

export default function Search() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const urlQuery = searchParams.get('q') || '';
  const { playTrack, addToQueue, playsById } = usePlayer();
  const { isSaved, toggleSave } = useLibrary();
  const [tracks, setTracks] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [searched, setSearched] = useState(false);
  const requestRef = useRef(0);

  const doSearch = (q) => {
    const term = (q || '').trim();
    const requestId = ++requestRef.current;

    if (!term) {
      setTracks([]); setProfiles([]); setPlaylists([]); setSearched(false);
      return;
    }

    api.search(term, 20)
      .then((data) => {
        if (requestRef.current !== requestId) return;
        setTracks(data.tracks || []);
        setProfiles(data.profiles || []);
        setPlaylists(data.playlists || []);
        setSearched(true);
      })
      .catch(() => {
        if (requestRef.current !== requestId) return;
        setTracks([]); setProfiles([]); setPlaylists([]); setSearched(true);
      });
  };

  useEffect(() => {
    doSearch(urlQuery);
  }, [urlQuery]);

  const total = tracks.length + profiles.length + playlists.length;

  return (
    <>
      <section className="box hero">
        <div className="hero__title">Search</div>
        <div className="hero__text">
          {urlQuery ? 'Results for "' + urlQuery + '" · ' + total + ' found' : 'Search artists, tracks and playlists from the header.'}
        </div>
      </section>

      <div className="feed-label">Tracks</div>
      <div className="feed">
        {!searched && <div className="search-empty">Type a search term in the header.</div>}
        {searched && tracks.length === 0 && <div className="search-empty">No tracks found.</div>}
        {tracks.map((t) => (
          <article className="box track" key={t.id}>
            <div className="track__row">
              <Cover src={t.cover} className="track__cover" placeholder="Track Cover" linkTo={'/track?id=' + t.id} />
              <div className="track__body">
                <Link to={'/track?id=' + t.id} className="track__name">{t.title}</Link>
                {t.profile_id
                  ? <Link to={'/profile/' + t.profile_id} className="track__author">{t.artist}</Link>
                  : <div className="track__author">{t.artist}</div>}
                <Waveform src={t.src} />
                <div className="track__meta">
                  <div className="track__metrics">{t.genre || 'Genre'} &#x2022;</div>
                  <div className="track__metrics">{playsById[t.id] ?? t.plays ?? 0} plays &#x2022;</div>
                  <div className="track__metrics">{t.comment_count || 0} comments</div>
                  <button type="button" className="track__buttons" onClick={async () => { const r = await toggleSave(t); if (r === 'login') navigate('/login'); }}>
                    {isSaved(t.id) ? 'SAVED' : 'SAVE'}
                  </button>
                  <button type="button" className="track__buttons" onClick={() => playTrack(t)}>PLAY</button>
                  <button type="button" className="track__buttons" onClick={() => addToQueue(t)}>ADD TO QUEUE</button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="feed-label feed-label--spaced">Profiles</div>
      <div className="feed">
        {searched && profiles.length === 0 && <div className="search-empty">No profiles found.</div>}
        {profiles.map((p) => (
          <article className="box track" key={'p' + p.id}>
            <div className="track__row">
              <Cover src={p.avatar} className="track__cover" placeholder="Avatar" linkTo={'/profile/' + p.id} />
              <div className="track__body">
                <Link to={'/profile/' + p.id} className="track__name">{p.name}</Link>
                <div className="track__author">Profile</div>
                <div className="track__meta">
                  <Link to={'/profile/' + p.id} className="track__buttons">VIEW PROFILE</Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      <div className="feed-label feed-label--spaced">Playlists</div>
      <div className="feed">
        {searched && playlists.length === 0 && <div className="search-empty">No playlists found.</div>}
        {playlists.map((p) => (
          <article className="box track" key={'l' + p.id}>
            <div className="track__row">
              <Cover src={p.cover} className="track__cover" placeholder="Playlist Cover" linkTo={'/playlist?id=' + p.id}/>
              <div className="track__body">
                <Link to={'/playlist?id=' + p.id} className="track__name">{p.name}</Link>
                <div className="track__author">By {p.owner}</div>
                <div className="track__metrics">{p.description || 'No description'}</div>
                <div className="track__meta">
                  <div className="track__metrics">{p.track_count} tracks</div>
                  <Link to={'/playlist?id=' + p.id} className="track__buttons">OPEN</Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
