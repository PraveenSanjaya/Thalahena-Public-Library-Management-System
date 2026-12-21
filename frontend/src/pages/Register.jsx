import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link } from 'react-router-dom';
import authService from '../services/auth.service';
import { Library, Lock, User, Mail, AlertCircle, CheckCircle } from 'lucide-react';
import { motion } from 'framer-motion';

const Register = () => {
  const { register, handleSubmit, watch, formState: { errors } } = useForm();
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const password = watch('password');

  const onSubmit = async (data) => {
    setLoading(true);
    setError('');
    setSuccess('');
    try {
      const payload = {
        firstName: data.firstName.trim(),
        lastName: data.lastName.trim(),
        username: data.username.trim(),
        email: data.email.trim(),
        password: data.password,
      };
      const res = await authService.register(payload);
      setSuccess(res?.message || 'Registration successful! Redirecting to login...');
      setTimeout(() => {
        navigate('/login');
      }, 1500);
    } catch (err) {
      const respData = err?.response?.data;
      if (typeof respData === 'string') {
        setError(respData);
      } else if (respData?.message) {
        setError(respData.message);
      } else {
        setError('Registration failed. Please check your details and try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem 1rem', background: 'radial-gradient(circle at center, #1e1b4b 0%, #0f172a 100%)' }}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass"
        style={{ width: '100%', maxWidth: '540px', padding: '3rem' }}
      >
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div style={{ background: 'var(--primary)', width: '76px', height: '76px', borderRadius: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <Library size={40} color="white" />
          </div>
          <h1 style={{ fontSize: '2.25rem', fontWeight: 700, lineHeight: 1.2 }}>Create Your Account</h1>
          <p style={{ color: 'var(--text-muted)', marginTop: '0.6rem', fontSize: '1.1rem' }}>Register as a Thalahena Public Library member</p>
        </div>

        {error && (
          <div style={{ background: 'rgba(239, 68, 68, 0.1)', color: 'var(--danger)', padding: '0.875rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertCircle size={20} />
            <span style={{ fontSize: '1rem' }}>{error}</span>
          </div>
        )}

        {success && (
          <div style={{ background: 'rgba(16, 185, 129, 0.12)', color: 'var(--success)', padding: '0.875rem', borderRadius: '0.5rem', marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <CheckCircle size={20} />
            <span style={{ fontSize: '1rem' }}>{success}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <input
                {...register('firstName', { required: 'First name is required' })}
                type="text"
                placeholder="First Name"
                data-testid="register-firstname"
                style={{ padding: '0.95rem 1rem', fontSize: '1.05rem' }}
              />
              {errors.firstName && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.firstName.message}</p>}
            </div>

            <div>
              <input
                {...register('lastName', { required: 'Last name is required' })}
                type="text"
                placeholder="Last Name"
                data-testid="register-lastname"
                style={{ padding: '0.95rem 1rem', fontSize: '1.05rem' }}
              />
              {errors.lastName && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.lastName.message}</p>}
            </div>
          </div>

          <div style={{ position: 'relative' }}>
            <User style={{ position: 'absolute', left: '1.1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={22} />
            <input
              {...register('username', { required: 'Username is required', minLength: { value: 3, message: 'Username must be at least 3 characters' } })}
              type="text"
              placeholder="Username"
              data-testid="register-username"
              style={{ padding: '0.95rem 1rem 0.95rem 3.25rem', fontSize: '1.05rem' }}
            />
            {errors.username && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.username.message}</p>}
          </div>

          <div style={{ position: 'relative' }}>
            <Mail style={{ position: 'absolute', left: '1.1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={22} />
            <input
              {...register('email', {
                required: 'Email is required',
                pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Enter a valid email address' }
              })}
              type="email"
              placeholder="Email Address"
              data-testid="register-email"
              style={{ padding: '0.95rem 1rem 0.95rem 3.25rem', fontSize: '1.05rem' }}
            />
            {errors.email && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.email.message}</p>}
          </div>

          <div style={{ position: 'relative' }}>
            <Lock style={{ position: 'absolute', left: '1.1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={22} />
            <input
              {...register('password', {
                required: 'Password is required',
                minLength: { value: 6, message: 'Password must be at least 6 characters' }
              })}
              type="password"
              placeholder="Password (min 6 characters)"
              data-testid="register-password"
              style={{ padding: '0.95rem 1rem 0.95rem 3.25rem', fontSize: '1.05rem' }}
            />
            {errors.password && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.password.message}</p>}
          </div>

          <div style={{ position: 'relative' }}>
            <Lock style={{ position: 'absolute', left: '1.1rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} size={22} />
            <input
              {...register('confirmPassword', {
                required: 'Please confirm your password',
                validate: (value) => value === password || 'Passwords do not match'
              })}
              type="password"
              placeholder="Confirm Password"
              data-testid="register-confirm-password"
              style={{ padding: '0.95rem 1rem 0.95rem 3.25rem', fontSize: '1.05rem' }}
            />
            {errors.confirmPassword && <p style={{ color: 'var(--danger)', fontSize: '0.85rem', marginTop: '0.3rem' }}>{errors.confirmPassword.message}</p>}
          </div>

          <button type="submit" data-testid="register-submit" className="btn-primary" disabled={loading} style={{ marginTop: '0.5rem', padding: '1rem 1.5rem', fontSize: '1.15rem' }}>
            {loading ? 'Registering...' : 'Register'}
          </button>
        </form>

        <div style={{ marginTop: '2rem', textAlign: 'center' }}>
          <p style={{ color: 'var(--text-muted)', fontSize: '1.05rem' }}>
            Already have an account?{' '}
            <Link to="/login" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>
              Login
            </Link>
          </p>
        </div>
      </motion.div>
    </div>
  );
};

export default Register;
