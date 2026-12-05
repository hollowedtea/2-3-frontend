import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';
import { pickHomeDescription, getDayPeriod } from '../lib/homeMessages';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';

const GREETINGS = ['Hello', 'Hola', 'Bonjour', 'Ciao', 'Ni hao', 'Konnichiwa', 'Shalom', 'Pryvit'];
const GREETING = GREETINGS[Math.floor(Math.random() * GREETINGS.length)];

export default function Home() {
  const navigate = useNavigate();
  const { playTrack, addToQueue, recent, clearRecent, playsById } = usePlayer();
  const { isSaved, toggleSave, user } = useLibrary();
  const [tracks, setTracks] = useState([]);
  const [recommendedArtist, setRecommendedArtist] = useState(null);
  const [description, setDescription] = useState(() => pickHomeDescription());

  // Rotate the hero message when the local time moves to another period.
  useEffect(() => {
    let period = getDayPeriod();

    const timer = setInterval(() => {
      const next = getDayPeriod();
      if (next !== period) {
        period = next;
        setDescription(pickHomeDescription());
      }
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Fetch tracks and profiles in parallel, then pick a random profile as the recommended artist.
    Promise.all([api.tracks(), api.profiles()])
      .then(([tracksRes, profilesRes]) => {
        if (!tracksRes || !tracksRes.tracks || !profilesRes || !profilesRes.profiles || profilesRes.profiles.length === 0) {
          setTracks(tracksRes?.tracks || []);
          return;
        }
        setTracks(tracksRes.tracks);
        // Pick a random profile from all available profiles.
        const randomProfile = profilesRes.profiles[Math.floor(Math.random() * profilesRes.profiles.length)];
        setRecommendedArtist({
          id: randomProfile.id,
          name: randomProfile.name,
          avatar: randomProfile.avatar || '',
        });
      })
      .catch(() => {
        setTracks([]);
      });
  }, []);

  return (
    <>
      <section className="box hero">
        <div className="hero__title">{GREETING}, {user?.username || 'guest'}</div>
        <div className="hero__text">{description}</div>
      </section>
      <div className="feed-label">Recently Added</div>
      <div className="columns">
        <div className="feed">
          {tracks.map((t, i) => (
            <article className="box track" key={t.id || i}>
              <div className="track__row">
                <Cover src={t.cover} className="track__cover" placeholder="" linkTo={'/track?id=' + t.id}/>
                <div className="track__body">
                  <Link to={'/track?id=' + t.id} className="track__name">{t.title}</Link>
                  {t.profile_id
                    ? <Link to={'/profile/' + t.profile_id} className="track__author">{t.artist}</Link>
                    : <div className="track__author">{t.artist}</div>}
                  <Waveform src={t.src} />
                  <div className="track__meta">
                    <div className="track__metrics">{t.genre || 'GENRE'} &#x2022;</div>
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
        <aside className="right">
          <section className="box">
            <div className="box__title">Recommended Artist</div>
            {recommendedArtist ? (
              <>
                <Link to={'/profile/' + recommendedArtist.id} className="hero__artist">
                  {recommendedArtist.name}
                </Link>
                {recommendedArtist.avatar ? (
                  <Cover
                    className="artist__image"
                    src={mediaUrl(recommendedArtist.avatar)}
                    alt={recommendedArtist.name}
                    linkTo={'/profile/' + recommendedArtist.id}
                  />
                ) : (
                  <div className="cover-placeholder artist__image"></div>
                )}
              </>
            ) : (
              <div className="hero__artist"></div>
            )}
          </section>
          <section className="box">
            <div className="row-head">
              <div className="box__title">Recently Played</div>
              {recent.length > 0 && <button type="button" className="link" onClick={clearRecent}>Clear</button>}
            </div>
            {recent.length === 0 && <div className="track__metrics">Nothing played yet...</div>}
            {recent.slice(0, 3).map((t) => (
              <div className="recent" key={t.src}>
                <Cover src={t.cover} className="recent__cover" placeholder="" />
                <Link to={'/track?id=' + t.id} className="recent__name">{t.title}</Link>
                <button type="button" className="link recent__btn" aria-label={'Play ' + t.title} onClick={() => playTrack(t)}>▶</button>
              </div>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
