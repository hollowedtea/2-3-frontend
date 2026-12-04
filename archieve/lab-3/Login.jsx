import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../lib/api';
import { useLibrary } from '../context/LibraryContext';
import AsciiBackground from '../components/AsciiBackground';
import '../styles/pages/auth.css';
import '../styles/base/forms.css';

export default function Login() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { refresh } = useLibrary();

  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;

    try {
      const data = await api.login({ email: form.email.value.trim(), password: form.password.value });
      localStorage.setItem('wavecast_token', data.token);
      localStorage.setItem('wavecast_user', JSON.stringify(data.user));
      localStorage.setItem('wavecast_logged_in', 'true');
      refresh();
      navigate('/');
    } catch (err) {
      setError(err.message || 'Login failed.');
    }
  };

  return (
    <>
      <AsciiBackground />
      <div className="auth-page">
        <form method="post" className="form" autoComplete="off" onSubmit={submit}>
          <h2 className="form__title">Welcome once again!</h2>
          <input type="email" id="email" name="email" placeholder="Email" autoComplete="off" required />
          <input type="password" id="password" name="password" minLength="8" placeholder="Password" required />
          <p className="form-error" role="alert" hidden={!error}>{error}</p>
          <div className="center"><button type="submit" className="track__buttons">LOG IN</button></div>
          <div className="center"><p>No account yet?</p> <Link to="/register">Sign Up</Link></div>
        </form>
      </div>
    </>
  );
}
