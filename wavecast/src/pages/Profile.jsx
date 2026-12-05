import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/pages/profile.css';

export default function Profile() {
  const { id } = useParams();
  const { user } = useLibrary();
  const { playTrack, addToQueue, playsById } = usePlayer();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const profileId = id || (user && user.profile_id);

  useEffect(() => {
    if (!profileId) { setData(null); setError(''); return; }

    setData(null);
    setError('');
    api.profile(profileId)
      .then((result) => setData(result))
      .catch((err) => setError(err.message));
  }, [profileId]);

  if (!profileId) {
    if (localStorage.getItem('wavecast_token') && !user) {
      return <section className="box"><div className="track__metrics">Loading...</div></section>;
    }
    return (
      <section className="box notice">
        <div className="hero__title">Profile</div>
        <div className="track__metrics">Log in to view your profile.</div>
        <Link to="/login" className="track__buttons">LOG IN</Link>
      </section>
    );
  }

  if (error) {
    return (
      <section className="box notice">
        <div className="hero__title">Profile</div>
        <div className="track__metrics">{error}</div>
        <Link to="/search" className="track__buttons">BROWSE TRACKS</Link>
      </section>
    );
  }
  if (!data) return <section className="box"><div className="track__metrics">Loading...</div></section>;

  const { profile, tracks, playlists } = data;
  const avatar = profile.avatar
    ? <img className="profile__avatar" src={mediaUrl(profile.avatar)} alt="" />
    : <div className="cover-placeholder profile__avatar">AVATAR</div>;

  return (
    <>
      <section className="box hero profile__hero">
        {avatar}
        <div>
          <div className="hero__title">{profile.name}</div>
          <div className="hero__text">{tracks.length} tracks uploaded · {playlists.length} playlists</div>
        </div>
      </section>
      <div className="feed-label profile__label">Playlists by {profile.name}</div>
      <div className="feed">
        {playlists.length === 0 && <div className="box"><div className="track__metrics">No playlists yet.</div></div>}
        {playlists.map((playlist) => (
          <article className="box track" key={playlist.id}>
            <div className="track__row">
              <Cover src={playlist.cover} className="track__cover" placeholder="Playlist Cover" linkTo={'/playlist?id=' + playlist.id} />
              <div className="track__body">
                <Link className="track__name" to={'/playlist?id=' + playlist.id}>{playlist.name}</Link>
                <div className="track__author">By {playlist.owner}</div>
                <div className="track__metrics">{playlist.description || 'No description'}</div>
                <div className="track__meta">
                  <div className="track__metrics">{playlist.track_count} tracks</div>
                  <Link to={'/playlist?id=' + playlist.id} className="track__buttons">OPEN</Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="feed-label profile__label">Tracks by {profile.name}</div>
      <div className="feed">
        {tracks.length === 0 && <div className="box"><div className="track__metrics">No tracks uploaded yet.</div></div>}
        {tracks.map((t) => (
          <article className="box track" key={t.id}>
            <div className="track__row">
              <Cover src={t.cover} className="track__cover" placeholder="Track Cover" linkTo={'/track?id=' + t.id}/>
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
