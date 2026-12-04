import { mediaUrl } from '../lib/media';

export default function Cover({ src, className = '', placeholder = '' }) {
  if (!src) return <div className={'cover-placeholder ' + className}>{placeholder}</div>;
  return <img className={'cover-image ' + className} src={mediaUrl(src)} alt="" />;
}
