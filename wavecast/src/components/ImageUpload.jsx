import { useState } from 'react';
import { api } from '../lib/api';
import { mediaUrl } from '../lib/media';

export default function ImageUpload({ value, onChange, label = 'Image' }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const src = mediaUrl(value);

  const handle = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      setError('');
      try {
        const result = await api.uploadImage(reader.result);
        onChange(result.url);
      } catch (err) {
        setError(err.message || 'Image upload failed.');
      } finally {
        setBusy(false);
      }
    };
    reader.onerror = () => setError('Could not read image.');
    reader.readAsDataURL(file);
  };

  return (
    <div className="image-upload">
      <span>{label}</span>
      <div className="image-upload__row">
        {src ? <img className="image-upload__preview" src={src} alt="" /> : <div className="cover-placeholder image-upload__empty">No image</div>}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handle} disabled={busy} aria-label={label} />
        {value && <button type="button" className="track__buttons" onClick={() => onChange('')} disabled={busy}>REMOVE</button>}
      </div>
      {busy && <div className="track__metrics">Uploading image...</div>}
      {error && <div className="form-error" role="alert">{error}</div>}
    </div>
  );
}
