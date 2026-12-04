import UploadForm from '../components/UploadForm';
import AsciiBackground from '../components/AsciiBackground';
import '../styles/pages/auth.css';
import '../styles/base/forms.css';

export default function Upload() {
  return (
    <>
      <AsciiBackground />
      <div className="auth-page">
        <UploadForm className="form" heading="Upload Track" backLink />
      </div>
    </>
  );
}
