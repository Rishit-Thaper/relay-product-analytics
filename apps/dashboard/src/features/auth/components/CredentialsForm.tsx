'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import FormIssue from '@/shared/components/FormIssue';
import type { AuthMode } from '../hooks/use-session';
import { credentialsSchema } from '../schemas/auth';
import type { Credentials } from '../schemas/auth';

export default function CredentialsForm({ mode, onSubmit, onToggle, error }: {
  mode: AuthMode; onSubmit: (values: Credentials) => Promise<void>; onToggle: () => void; error: string;
}) {
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Credentials>({
    resolver: zodResolver(credentialsSchema), mode: 'onBlur', defaultValues: { email: '', password: '' },
  });

  return <form onSubmit={handleSubmit(onSubmit)} className="dialog-form" noValidate>
    <label>Email<input type="email" autoComplete="email" {...register('email')} /></label>
    <FormIssue message={errors.email?.message} />
    <label>Password<input type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
      {...register('password')} /></label>
    <FormIssue message={errors.password?.message} />
    {mode === 'register' && <p>Use at least 12 characters.</p>}
    {error && <p className="notice error" role="alert">{error}</p>}
    <button className="button button-primary" disabled={isSubmitting}>
      {isSubmitting ? 'Working…' : mode === 'register' ? 'Create account' : 'Sign in'}
    </button>
    <button type="button" className="text-button" disabled={isSubmitting} onClick={onToggle}>
      {mode === 'register' ? 'Already have an account? Sign in' : 'Need an account? Create one'}
    </button>
  </form>;
}
