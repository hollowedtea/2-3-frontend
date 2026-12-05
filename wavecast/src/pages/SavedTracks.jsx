import { Link, useNavigate } from 'react-router-dom';
import { useLibrary } from '../context/LibraryContext';
import { usePlayer } from '../context/PlayerContext';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/base/forms.css';

export default function SavedTracks() {
  const navigate = useNavigate();
  const library = useLibrary();
  const { playTrack, addToQueue, playQueue, playsById } = usePlayer();

  const playAll = () => playQueue(library.savedTracks);

  return (
    <>
      <section className="box hero">
        <div className="hero__title">Saved Tracks</div>
        <div className="hero__text">{library.savedTracks.length} {library.savedTracks.length === 1 ? 'track' : 'tracks'} in your library</div>
        <button type="button" className="play-saved__button track__buttons" onClick={playAll} disabled={!library.savedTracks.length}>PLAY ALL</button>
      </section>
      <div className="feed-label">Your Music</div>
      <div className="feed">
        {library.savedTracks.length === 0 && <div className="box"><div className="track__metrics">No saved tracks yet.</div></div>}
        {library.savedTracks.map((t) => (
          <article className="box track" key={t.id}>
            <div className="track__row">
              <Cover src={t.cover} className="track__cover" placeholder="Track Cover" />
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
                  <button type="button" className="track__buttons" onClick={() => playTrack(t)}>PLAY</button>
                  <button type="button" className="track__buttons" onClick={() => addToQueue(t)}>ADD TO QUEUE</button>
                  <button type="button" className="track__buttons" onClick={async () => { const r = await library.toggleSave(t); if (r === 'login') navigate('/login'); }}>REMOVE</button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
