import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import Cover from '../components/Cover';
import Waveform from '../components/Waveform';
import '../styles/pages/track.css';
import { usePlayer } from '../context/PlayerContext';
import { useLibrary } from '../context/LibraryContext';

export default function Track() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { playTrack, addToQueue, playsById } = usePlayer();
  const { toggleSave, isSaved, user } = useLibrary();
  const id = searchParams.get('id');
  const [track, setTrack] = useState(null);
  const [more, setMore] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentStatus, setCommentStatus] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [deleteStatus, setDeleteStatus] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) { setError('No track selected.'); return; }

    setError('');
    api.track(id).then((data) => {
      setTrack(data.track);
      setMore([]);
      api.comments(id).then((result) => setComments(result.comments || [])).catch(() => setComments([]));

      if (data.track.profile_id) {
        api.profile(data.track.profile_id).then((p) => {
          setMore((p.tracks || []).filter((t) => t.id !== data.track.id).slice(0, 5));
        }).catch(() => setMore([]));
      }
    }).catch((err) => setError(err.message));
  }, [id]);

  const handleSave = async () => {
    const result = await toggleSave(track);
    if (result === 'login') navigate('/login');
  };

  const deleteTrack = async () => {
    if (!window.confirm('Delete this track? This cannot be undone.')) return;
    setDeleteStatus('');
    setDeleteBusy(true);
    try {
      await api.deleteTrack(track.id);
      navigate(track.profile_id ? '/profile/' + track.profile_id : '/');
    } catch (err) {
      setDeleteStatus(err.message);
      setDeleteBusy(false);
    }
  };

  const submitComment = async (e) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    setCommentStatus('');
    setCommentBusy(true);
    try {
      const data = await api.addComment(id, text);
      setComments((list) => [data.comment, ...list]);
      setCommentText('');
      setTrack((t) => ({ ...t, comment_count: (t.comment_count || 0) + 1 }));
    } catch (err) {
      setCommentStatus(err.message || 'Could not post comment.');
    } finally {
      setCommentBusy(false);
    }
  };

  const deleteComment = async (commentId) => {
    try {
      await api.deleteComment(commentId);
      setComments((list) => list.filter((c) => c.id !== commentId));
      setTrack((t) => ({ ...t, comment_count: Math.max(0, (t.comment_count || 0) - 1) }));
    } catch (err) {
      setCommentStatus(err.message);
    }
  };

  const formatDate = (value) => {
    const date = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString();
  };

  if (error) {
    return (
      <section className="box notice">
        <div className="hero__title">Track</div>
        <div className="track__metrics">{error}</div>
        <Link to="/search" className="track__buttons">BROWSE TRACKS</Link>
      </section>
    );
  }
  if (!track) return <section className="box"><div className="track__metrics">Loading...</div></section>;

  const cover = <Cover src={track.cover} className="tp-hero__cover" placeholder="Track Cover" />;
  const artist = track.profile_id
    ? <Link to={'/profile/' + track.profile_id} className="track__author">{track.artist}</Link>
    : <div className="track__author">{track.artist}</div>;
  const tagList = track.tags ? track.tags.split(',').map((tag) => tag.trim()).filter(Boolean) : [];

  return (
    <>
      <section className="box tp-hero">
        {cover}
        <div className="tp-hero__info">
          <div className="hero__title tp-hero__title">{track.title}</div>
          {artist}
          <div className="tp-hero__stats">
            <div className="track__metrics">{track.genre || 'Genre'} &#x2022;</div>
            <div className="track__metrics">{playsById[track.id] ?? track.plays ?? 0} plays &#x2022;</div>
            <div className="track__metrics">{track.comment_count || 0} comments</div>
          </div>
          {tagList.length > 0 && (
            <div className="tp-hero__tags">
              {tagList.map((tag, i) => <span className="track__metrics" key={i}>#{tag}</span>)}
            </div>
          )}
          <Waveform src={track.src} />
          <div className="tp-hero__actions">
            <button type="button" className="track__buttons" onClick={() => playTrack(track)}>PLAY</button>
            <button type="button" className="track__buttons" onClick={() => addToQueue(track)}>ADD TO QUEUE</button>
            <button type="button" className="track__buttons" onClick={handleSave}>{isSaved(track.id) ? 'SAVED' : 'SAVE'}</button>
            {user && user.is_admin && (
              <button type="button" className="track__buttons" onClick={deleteTrack} disabled={deleteBusy}>DELETE</button>
            )}
          </div>
          <p className="form-error" role="alert" hidden={!deleteStatus}>{deleteStatus}</p>
        </div>
      </section>
      <div className="columns">
        <div className="tp-main">
          <section className="box">
            <h2 className="box__title">About This Track</h2>
            <div className="track__metrics">{track.genre || 'No genre'} · Uploaded by {track.artist}</div>
            {track.profile_id && <Link to={'/profile/' + track.profile_id} className="track__buttons">VIEW UPLOADER PROFILE</Link>}
          </section>
          <section className="box">
            <h2 className="box__title">Comments</h2>
            {localStorage.getItem('wavecast_token') ? (
              <form className="cform" onSubmit={submitComment}>
                <Cover
                  src={user?.avatar}
                  className="comment__photo"
                  placeholder={(user?.username || '?').slice(0, 1).toUpperCase()}
                />
                <textarea rows="3" maxLength="2000" placeholder="Write a comment" aria-label="Write a comment" value={commentText} onChange={(e) => setCommentText(e.target.value)} required />
                <button type="submit" className="track__buttons" disabled={commentBusy}>Post comment</button>
              </form>
            ) : (
              <div className="track__metrics">Log in to comment. <Link to="/login" className="track__buttons">Log In</Link></div>
            )}
            <p className="form-error" role="alert" hidden={!commentStatus}>{commentStatus}</p>
            {comments.length === 0 && <div className="track__metrics">No comments yet.</div>}
            {comments.map((comment) => (
              <div className="comment" key={comment.id}>
                <Cover
                  src={comment.author_avatar}
                  className="comment__photo"
                  placeholder={comment.author.slice(0, 1).toUpperCase()}
                />
                <div className="comment__body">
                  <div className="comment__head">
                    {comment.author_profile_id
                      ? <Link to={'/profile/' + comment.author_profile_id} className="comment__author">{comment.author}</Link>
                      : <div className="comment__author">{comment.author}</div>}
                    <div className="track__metrics">{formatDate(comment.created_at)}</div>
                  </div>
                  <div className="comment__text">{comment.body}</div>
                  {user && user.id === comment.user_id && (
                    <div className="comment__actions">
                      <button type="button" className="track__buttons" onClick={() => deleteComment(comment.id)}>DELETE</button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </section>
        </div>
        <aside className="right">
          <section className="box">
            <h2 className="box__title">More From {track.artist}</h2>
            {more.length === 0 && <div className="track__metrics">No other tracks.</div>}
            {more.map((t) => (
              <Link className="recent" key={t.id} to={'/track?id=' + t.id}>
                <Cover src={t.cover} className="recent__cover" placeholder="C" />
                <div className="recent__name">{t.title}</div>
              </Link>
            ))}
          </section>
        </aside>
      </div>
    </>
  );
}
