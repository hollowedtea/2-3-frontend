import { Link } from 'react-router-dom';
import { mediaUrl } from '../lib/media';

export default function Cover({ src, className = '', placeholder = '', linkTo = '', ariaLabel = '' }) {
  return src
    ? <Link to={linkTo}><img className={'cover-image ' + className} src={mediaUrl(src)} alt={ariaLabel} /></Link>
    : <Link to={linkTo}><div className={'cover-placeholder ' + className}>{placeholder}</div></Link>;
}
