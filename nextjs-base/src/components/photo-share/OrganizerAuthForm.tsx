'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'

type AuthMode = 'login' | 'register'

export function OrganizerAuthForm({ locale }: { locale: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<AuthMode>('login')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')

    const formData = new FormData(event.currentTarget)
    const payload = {
      username: String(formData.get('username') || ''),
      email: String(formData.get('email') || ''),
      password: String(formData.get('password') || ''),
    }

    try {
      const response = await fetch(`/api/organizer/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const body = (await response.json().catch(() => null)) as {
        error?: string
      } | null

      if (!response.ok) {
        setError(body?.error || 'Connexion impossible.')
        return
      }

      router.push(`/${locale}/organizer`)
    } catch {
      setError('Le service de compte est temporairement indisponible.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-md rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
      <Link
        href={`/${locale}`}
        className="text-sm text-stone-600 underline-offset-4 hover:underline"
      >
        Retour au site
      </Link>
      <h1 className="mt-6 text-3xl font-semibold text-stone-950">
        {mode === 'login' ? 'Espace organisateur' : 'Créer un compte'}
      </h1>
      <p className="mt-2 text-sm leading-6 text-stone-600">
        Gérez vos événements et partagez une galerie privée avec vos invités.
      </p>

      <form className="mt-7 space-y-4" onSubmit={submit}>
        {mode === 'register' && (
          <label className="grid gap-2 text-sm font-medium text-stone-800">
            Nom affiché
            <input
              name="username"
              autoComplete="nickname"
              minLength={3}
              maxLength={50}
              required
              className="rounded-xl border border-stone-300 px-4 py-3"
            />
          </label>
        )}
        <label className="grid gap-2 text-sm font-medium text-stone-800">
          Adresse e-mail
          <input
            name="email"
            type="email"
            autoComplete="email"
            maxLength={120}
            required
            className="rounded-xl border border-stone-300 px-4 py-3"
          />
        </label>
        <label className="grid gap-2 text-sm font-medium text-stone-800">
          Mot de passe
          <input
            name="password"
            type="password"
            autoComplete={
              mode === 'login' ? 'current-password' : 'new-password'
            }
            minLength={8}
            maxLength={128}
            required
            className="rounded-xl border border-stone-300 px-4 py-3"
          />
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-full bg-stone-900 px-5 py-3 font-semibold text-white transition hover:bg-stone-700 disabled:cursor-wait disabled:opacity-60"
        >
          {pending
            ? 'Patiente…'
            : mode === 'login'
              ? 'Se connecter'
              : 'Créer mon compte'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-stone-600">
        {mode === 'login' ? 'Pas encore de compte ?' : 'Déjà un compte ?'}{' '}
        <button
          type="button"
          onClick={() => {
            setMode(mode === 'login' ? 'register' : 'login')
            setError('')
          }}
          className="font-semibold text-stone-950 underline underline-offset-4"
        >
          {mode === 'login' ? 'Créer un compte' : 'Se connecter'}
        </button>
      </p>
    </section>
  )
}
