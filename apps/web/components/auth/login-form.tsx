'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { FieldError, RequiredMark } from '@/components/form-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiError, errorMessage } from '@/lib/api';
import { fieldMessage, requiredMessage } from '@/lib/form-errors';
import { useLogin } from '@/lib/queries';

type Field = 'email' | 'password';
const LABELS: Record<Field, string> = { email: 'Email', password: 'Password' };

// Required first, then format. The API checks the credentials themselves.
function validate(email: string, password: string): Partial<Record<Field, string>> {
  const errors: Partial<Record<Field, string>> = {};
  if (email.trim() === '') errors.email = requiredMessage('Email');
  else if (!/^\S+@\S+\.\S+$/.test(email.trim())) errors.email = 'Enter a valid email address';
  if (password === '') errors.password = requiredMessage('Password');
  return errors;
}

export function LoginForm({ redirectTo }: { redirectTo: string }) {
  const router = useRouter();
  const login = useLogin();
  const [values, setValues] = useState({ email: '', password: '' });
  const [clientErrors, setClientErrors] = useState<Partial<Record<Field, string>>>({});

  const apiFields = login.error instanceof ApiError ? login.error.fields : {};
  const errorFor = (name: Field) =>
    clientErrors[name] ?? (apiFields[name] && fieldMessage(LABELS[name], apiFields[name]));
  const formError =
    login.error && !apiFields.email && !apiFields.password && errorMessage(login.error);

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    const errors = validate(values.email, values.password);
    setClientErrors(errors);
    if (Object.keys(errors).length > 0) {
      login.reset();
      return;
    }
    login.mutate(
      { email: values.email.trim(), password: values.password },
      { onSuccess: () => router.replace(redirectTo) },
    );
  }

  function field(name: Field) {
    const error = errorFor(name);
    return {
      id: `login-${name}`,
      value: values[name],
      'aria-required': true,
      'aria-invalid': error ? true : undefined,
      'aria-describedby': error ? `login-${name}-error` : undefined,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        setValues((v) => ({ ...v, [name]: e.target.value }));
        setClientErrors((c) => ({ ...c, [name]: undefined }));
      },
    };
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-semibold">Log in</h1>
        <p className="text-sm text-muted-foreground">Enter your email and password to continue.</p>
      </div>
      <div className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="login-email">
            Email
            <RequiredMark />
          </Label>
          <Input {...field('email')} type="email" autoComplete="email" autoFocus />
          <FieldError id="login-email-error" message={errorFor('email')} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="login-password">
            Password
            <RequiredMark />
          </Label>
          <Input {...field('password')} type="password" autoComplete="current-password" />
          <FieldError id="login-password-error" message={errorFor('password')} />
        </div>
        {formError && (
          <p role="alert" className="text-sm text-destructive">
            {formError}
          </p>
        )}
      </div>
      <Button type="submit" className="w-full" disabled={login.isPending}>
        {login.isPending ? 'Logging in…' : 'Log in'}
      </Button>
    </form>
  );
}
