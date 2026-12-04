import { Link, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { api } from '../lib/api';
import { useLibrary } from '../context/LibraryContext';
import AsciiBackground from '../components/AsciiBackground';
import '../styles/pages/auth.css';
import '../styles/base/forms.css';

export default function Register() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const { refresh } = useLibrary();

  const submit = async (e) => {
    e.preventDefault();
    const form = e.target;

    if (form.password.value !== form.passwordconfirm.value) {
      setError("Passwords don't match");
      return;
    }

    try {
      const data = await api.register({
        email: form.email.value.trim(),
        password: form.password.value,
        username: form.username.value.trim()
      });

      localStorage.setItem('wavecast_token', data.token);
      localStorage.setItem('wavecast_user', JSON.stringify(data.user));
      localStorage.setItem('wavecast_logged_in', 'true');
      refresh();
      navigate('/');
    } catch (err) {
      setError(err.message || 'Registration failed.');
    }
  };

  return (
    <>
      <AsciiBackground />
      <div className="auth-page">
        <form method="post" className="form" autoComplete="off" onSubmit={submit}>
          <h2 className="form__title">Register to start listening.</h2>
          <input type="email" id="email" name="email" placeholder="Email" autoComplete="off" required />
          <input type="password" id="password" name="password" minLength="8" placeholder="Password" required />
          <input type="password" id="passwordconfirm" name="passwordconfirm" minLength="8" placeholder="Confirm Password" required />
          <input type="text" id="username" name="username" minLength="8" placeholder="User Name" required />
          <p className="form-error" role="alert" hidden={!error}>{error}</p>
          <div className="center"><button type="submit" className="track__buttons">SIGN UP</button></div>
          <div className="center"><p>Already have account?</p> <Link to="/login">Log In</Link></div>
        </form>
      </div>
    </>
  );
}
