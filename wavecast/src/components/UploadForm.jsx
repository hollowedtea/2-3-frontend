import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read file.'));
    reader.readAsDataURL(file);
  });
}

export default function UploadForm({ className = 'account-form', heading, backLink }) {
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState('');
  const [tags, setTags] = useState('');
  const [file, setFile] = useState(null);
  const [cover, setCover] = useState(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setStatus('');

    if (!localStorage.getItem('wavecast_token')) {
      setStatus('You must be logged in to upload.');
      return;
    }

    if (!file) {
      setStatus('Select an audio file.');
      return;
    }

    setBusy(true);

    try {
      const [data, coverData] = await Promise.all([
        fileToDataUrl(file),
        cover ? fileToDataUrl(cover) : Promise.resolve(null)
      ]);
      const result = await api.upload({
        title: title.trim(),
        filename: file.name,
        data,
        genre: genre.trim(),
        tags: tags.trim(),
        cover: coverData
      });

      setTitle('');
      setGenre('');
      setTags('');
      setFile(null);
      setCover(null);
      e.target.reset();
      setStatus('Uploaded: ' + result.track.title);
    } catch (err) {
      setStatus(err.message || 'Upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={className} onSubmit={submit}>
      {heading && <h2 className="form__title">{heading}</h2>}
      <label className="field"><span>Title</span><input type="text" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required /></label>
      <label className="field"><span>Genre</span><input type="text" placeholder="Genre" value={genre} onChange={(e) => setGenre(e.target.value)} /></label>
      <label className="field"><span>Tags</span><input type="text" placeholder="Comma separated tags" value={tags} onChange={(e) => setTags(e.target.value)} /></label>
      <label className="field"><span>Audio (MP3 / WAV)</span><input type="file" accept=".mp3,.wav,audio/mpeg,audio/wav" onChange={(e) => setFile(e.target.files[0])} required /></label>
      <label className="field"><span>Cover (Optional)</span><input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setCover(e.target.files[0])} /></label>
      <p className="form-error" role="alert" hidden={!status}>{status}</p>
      <div className="center"><button type="submit" className="track__buttons" disabled={busy}>{busy ? 'UPLOADING...' : 'UPLOAD TRACK'}</button></div>
      {backLink && <div className="center"><Link to="/">Back to Home</Link></div>}
    </form>
  );
}
