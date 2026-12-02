'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useCallback, useEffect, useState } from 'react'

type OrganizerEvent = {
  id: number
  title: string
  status: 'draft' | 'active' | 'closed'
  billingStatus: 'unpaid' | 'paid' | 'refunded'
  expiresAt: string | null
  shareToken: string
  createdAt: string
}

type ApiResult<T> = {
  data?: T
  error?: unknown
}

function getApiErrorMessage(error: unknown, fallback: string) {
  if (typeof error === 'string') return error
  if (!error || typeof error !== 'object') return fallback

  const apiError = error as {
    message?: unknown
    details?: { errors?: Array<{ message?: unknown }> }
  }
  const detailMessage = apiError.details?.errors?.find(
    (detail) => typeof detail.message === 'string'
  )?.message
  if (typeof detailMessage === 'string') return detailMessage
  if (typeof apiError.message === 'string') return apiError.message
  return fallback
}

function formatStatus(status: OrganizerEvent['status']) {
  if (status === 'active') return 'Actif'
  if (status === 'closed') return 'Fermé'
  return 'Brouillon'
}

function formatExpiry(value: string | null) {
  if (!value) return '90 jours à partir du paiement'
  return `Jusqu’au ${new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'medium',
  }).format(new Date(value))}`
}

export function OrganizerDashboard({ locale }: { locale: string }) {
  const router = useRouter()
  const [events, setEvents] = useState<OrganizerEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)

  const loadEvents = useCallback(async () => {
    setError('')
    try {
      const response = await fetch('/api/organizer/events', {
        cache: 'no-store',
      })
      const body = (await response.json().catch(() => null)) as ApiResult<
        OrganizerEvent[]
      > | null

      if (response.status === 401) {
        router.push(`/${locale}/organizer/login`)
        return
      }
      if (!response.ok || !Array.isArray(body?.data)) {
        setError(
          getApiErrorMessage(body?.error, 'Impossible de charger vos événements.')
        )
        return
      }
      setEvents(body.data)
    } catch {
      setError('Le service événement est temporairement indisponible.')
    } finally {
      setLoading(false)
    }
  }, [locale, router])

  useEffect(() => {
    void Promise.resolve().then(loadEvents)
  }, [loadEvents])

  async function createEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPending(true)
    setError('')
    setNotice('')
    const form = event.currentTarget
    const formData = new FormData(form)
    try {
      const response = await fetch('/api/organizer/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: String(formData.get('title') || ''),
        }),
      })
      const body = (await response
        .json()
        .catch(() => null)) as ApiResult<OrganizerEvent> | null
      if (!response.ok || !body?.data) {
        setError(getApiErrorMessage(body?.error, 'La création a échoué.'))
        return
      }
      form.reset()
      setNotice(
        'Événement créé. Le paiement activera automatiquement sa galerie.'
      )
      await loadEvents()
    } catch {
      setError('Le service événement est temporairement indisponible.')
    } finally {
      setPending(false)
    }
  }

  async function updateEvent(event: OrganizerEvent, action: 'close') {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(`/api/organizer/events/${event.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const body = (await response
        .json()
        .catch(() => null)) as ApiResult<OrganizerEvent> | null
      if (!response.ok) {
        setError(getApiErrorMessage(body?.error, 'La modification a échoué.'))
        return
      }
      setNotice('Galerie fermée.')
      await loadEvents()
    } catch {
      setError('Le service événement est temporairement indisponible.')
    } finally {
      setPending(false)
    }
  }

  async function saveEvent(event: FormEvent<HTMLFormElement>, id: number) {
    event.preventDefault()
    setPending(true)
    setError('')
    setNotice('')
    const formData = new FormData(event.currentTarget)
    try {
      const response = await fetch(`/api/organizer/events/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: String(formData.get('title') || ''),
        }),
      })
      const body = (await response
        .json()
        .catch(() => null)) as ApiResult<OrganizerEvent> | null
      if (!response.ok) {
        setError(getApiErrorMessage(body?.error, 'La modification a échoué.'))
        return
      }
      setEditingId(null)
      setNotice('Événement mis à jour.')
      await loadEvents()
    } catch {
      setError('Le service événement est temporairement indisponible.')
    } finally {
      setPending(false)
    }
  }

  async function startCheckout(event: OrganizerEvent) {
    setPending(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(
        `/api/organizer/events/${event.id}/checkout`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ locale }),
        }
      )
      const body = (await response.json().catch(() => null)) as {
        url?: unknown
        error?: string
      } | null
      if (!response.ok || typeof body?.url !== 'string') {
        setError(body?.error || 'Impossible de préparer le paiement.')
        return
      }

      const checkoutUrl = new URL(body.url)
      if (
        checkoutUrl.protocol !== 'https:' ||
        checkoutUrl.hostname !== 'checkout.stripe.com'
      ) {
        throw new Error('Stripe Checkout returned an unexpected URL.')
      }
      window.location.assign(checkoutUrl.href)
    } catch (error) {
      console.error('Unable to start event checkout:', error)
      setError('Le paiement est temporairement indisponible.')
    } finally {
      setPending(false)
    }
  }

  async function logout() {
    setPending(true)
    try {
      await fetch('/api/organizer/auth/logout', { method: 'POST' })
      router.push(`/${locale}/organizer/login`)
    } catch {
      setError('La déconnexion a échoué. Réessaie.')
    } finally {
      setPending(false)
    }
  }

  async function copyShareLink(event: OrganizerEvent) {
    const url = `${window.location.origin}/${locale}/share/${event.shareToken}`
    try {
      await navigator.clipboard.writeText(url)
      setNotice('Lien de partage copié.')
    } catch {
      setNotice(url)
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 md:px-8 md:py-14">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            href={`/${locale}`}
            className="text-sm text-stone-600 underline-offset-4 hover:underline"
          >
            Retour au site
          </Link>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight text-stone-950 md:text-5xl">
            Mes événements
          </h1>
          <p className="mt-2 text-stone-600">
            Créez une galerie privée et partagez son lien avec vos invités.
          </p>
        </div>
        <button
          type="button"
          onClick={logout}
          disabled={pending}
          className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-60"
        >
          Déconnexion
        </button>
      </header>

      <section className="mt-9 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm md:p-8">
        <h2 className="text-2xl font-semibold text-stone-950">
          Créer un événement
        </h2>
        <form
          onSubmit={createEvent}
          className="mt-5 grid gap-4 md:grid-cols-[1fr_auto] md:items-end"
        >
          <label className="grid gap-2 text-sm font-medium text-stone-800">
            Nom de l’événement
            <input
              name="title"
              required
              maxLength={120}
              placeholder="Ex. Anniversaire de Camille"
              className="rounded-xl border border-stone-300 px-4 py-3"
            />
          </label>
          <button
            type="submit"
            disabled={pending}
            className="rounded-full bg-stone-900 px-5 py-3 font-semibold text-white hover:bg-stone-700 disabled:opacity-60"
          >
            Créer
          </button>
        </form>
      </section>

      {error && (
        <p
          role="alert"
          className="mt-5 rounded-xl bg-red-50 p-4 text-sm text-red-800"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="mt-5 rounded-xl bg-green-50 p-4 text-sm text-green-900"
        >
          {notice}
        </p>
      )}

      <section className="mt-9">
        <h2 className="text-2xl font-semibold text-stone-950">Vos galeries</h2>
        {loading ? (
          <p className="mt-5 text-stone-600">Chargement…</p>
        ) : events.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-stone-300 p-8 text-center text-stone-600">
            Aucun événement pour le moment. Créez votre première galerie
            ci-dessus.
          </p>
        ) : (
          <ul className="mt-5 grid gap-4">
            {events.map((event) => (
              <li
                key={event.id}
                className="rounded-3xl border border-stone-200 bg-white p-5 shadow-sm md:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="text-xl font-semibold text-stone-950">
                      {event.title}
                    </h3>
                    <p className="mt-1 text-sm text-stone-600">
                      {formatStatus(event.status)} ·{' '}
                      {formatExpiry(event.expiresAt)}
                    </p>
                  </div>
                  <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700">
                    {formatStatus(event.status)}
                  </span>
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {event.status !== 'closed' && (
                    <button
                      type="button"
                      onClick={() =>
                        setEditingId(editingId === event.id ? null : event.id)
                      }
                      className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100"
                    >
                      {editingId === event.id ? 'Annuler' : 'Modifier'}
                    </button>
                  )}
                  {event.status === 'draft' &&
                    event.billingStatus !== 'paid' && (
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => startCheckout(event)}
                        className="rounded-full bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-700 disabled:opacity-60"
                      >
                        Payer 29 € TTC
                      </button>
                    )}
                  {event.status === 'active' && (
                    <>
                      <Link
                        href={`/${locale}/share/${event.shareToken}`}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100"
                      >
                        Voir la galerie
                      </Link>
                      <button
                        type="button"
                        onClick={() => copyShareLink(event)}
                        className="rounded-full border border-stone-300 px-4 py-2 text-sm font-semibold text-stone-800 hover:bg-stone-100"
                      >
                        Copier le lien
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => updateEvent(event, 'close')}
                        className="rounded-full border border-red-200 px-4 py-2 text-sm font-semibold text-red-800 hover:bg-red-50 disabled:opacity-60"
                      >
                        Fermer la galerie
                      </button>
                    </>
                  )}
                  {event.status === 'closed' && (
                    <p className="text-sm text-stone-500">
                      Le lien invité n’est plus accessible.
                    </p>
                  )}
                </div>
                {editingId === event.id && (
                  <form
                    onSubmit={(formEvent) => saveEvent(formEvent, event.id)}
                    className="mt-5 grid gap-4 border-t border-stone-100 pt-5 md:grid-cols-[1fr_auto]"
                  >
                    <label className="grid gap-2 text-sm font-medium text-stone-800">
                      Nom de l’événement
                      <input
                        name="title"
                        required
                        maxLength={120}
                        defaultValue={event.title}
                        className="rounded-xl border border-stone-300 px-4 py-3"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={pending}
                      className="self-end rounded-full bg-stone-900 px-5 py-3 font-semibold text-white hover:bg-stone-700 disabled:opacity-60"
                    >
                      Enregistrer
                    </button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  )
}
