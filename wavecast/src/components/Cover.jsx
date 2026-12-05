import { Link } from 'react-router-dom';
import { mediaUrl } from '../lib/media';

export default function Cover({ src, className = '', placeholder = '', to = '', href = '', ariaLabel = '' }) {
  const content = src
    ? <img className={'cover-image ' + className} src={mediaUrl(src)} alt={ariaLabel} />
    : <div className={'cover-placeholder ' + className}>{placeholder}</div>;

  const target = to || href;
  if (!target) return content;

  return (
    <Link to={target} className="cover-link" aria-label={ariaLabel || undefined}>
      {content}
    </Link>
  );
}
