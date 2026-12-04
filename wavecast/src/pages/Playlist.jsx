import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { usePlayer } from '../context/PlayerContext';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/pages/playlist.css';

export default function Playlist() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const id = searchParams.get('id');
  const { playTrack, addToQueue, playQueue, playsById } = usePlayer();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) { setError('No playlist selected.'); return; }

    setData(null);
    setError('');
    api.getPlaylist(id)
      .then((result) => setData(result))
      .catch((err) => setError(err.message));
  }, [id]);

  if (error) {
    return (
      <section className="box notice">
        <div className="hero__title">Playlist</div>
        <div className="track__metrics">{error}</div>
        <button type="button" className="track__buttons" onClick={() => navigate('/account')}>MY PLAYLISTS</button>
      </section>
    );
  }
  if (!data) return <section className="box"><div className="track__metrics">Loading...</div></section>;

  const { playlist, tracks } = data;

  return (
    <>
      <section className="box pl-hero">
        <Cover src={playlist.cover} className="pl-hero__cover" placeholder="Playlist Cover" />
        <div className="pl-hero__info">
          <div className="hero__title">{playlist.name}</div>
          <div className="hero__text">{playlist.description || 'No description'}</div>
          <div className="track__metrics">{playlist.track_count} tracks</div>
          <div className="pl-hero__actions">
            <button type="button" className="track__buttons" onClick={() => playQueue(tracks)} disabled={!tracks.length}>PLAY ALL</button>
            <button type="button" className="track__buttons" onClick={() => tracks.forEach((t) => addToQueue(t))} disabled={!tracks.length}>ADD ALL TO QUEUE</button>
            <button type="button" className="track__buttons" onClick={() => navigate('/account?playlist=' + id)}>MANAGE</button>
          </div>
        </div>
      </section>
      <div className="feed-label">Tracks</div>
      <div className="feed">
        {tracks.length === 0 && <div className="box"><div className="track__metrics">No tracks yet.</div></div>}
        {tracks.map((t) => (
          <article className="box track" key={t.id}>
            <div className="track__row">
              <Cover src={t.cover} className="track__cover" placeholder="Track Cover" />
              <div className="track__body">
                <Link to={'/track?id=' + t.id} className="track__name">{t.title}</Link>
                <div className="track__author">{t.artist}</div>
                <Waveform src={t.src} />
                <div className="track__meta">
                  <div className="track__metrics">{t.genre || 'Genre'} &#x2022;</div>
                  <div className="track__metrics">{playsById[t.id] ?? t.plays ?? 0} plays &#x2022;</div>
                  <div className="track__metrics">{t.comment_count || 0} comments</div>
                  <button type="button" className="track__buttons" onClick={() => playTrack(t)}>PLAY</button>
                  <button type="button" className="track__buttons" onClick={() => addToQueue(t)}>ADD TO QUEUE</button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
