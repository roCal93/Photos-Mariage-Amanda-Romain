import { NextRequest, NextResponse } from 'next/server'
import { enforcePublicApiOrigin } from '@/lib/public-api-security'
import {
  getOrganizerJwt,
  requestStrapiOrganizer,
} from '@/lib/organizer-session'
import { locales } from '@/lib/locales'
import { requestEventService } from '@/lib/event-service'
import { getStripeClient } from '@/lib/stripe'
import { EVENT_PRICE_CENTS, EVENT_PRICE_CURRENCY } from '@/lib/event-checkout'

type OrganizerEvent = {
  id: number
  status: 'draft' | 'active' | 'closed'
  billingStatus: 'unpaid' | 'paid' | 'refunded'
  stripeCheckoutSessionId?: string | null
  updatedAt: string
}

function getOrganizerId(jwt: string) {
  try {
    const payload = JSON.parse(
      Buffer.from(jwt.split('.')[1] || '', 'base64url').toString('utf8')
    ) as { id?: unknown }
    return typeof payload.id === 'number' && Number.isSafeInteger(payload.id)
      ? payload.id
      : null
  } catch {
    return null
  }
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const originError = enforcePublicApiOrigin(request)
  if (originError) return originError

  const jwt = await getOrganizerJwt()
  if (!jwt) {
    return NextResponse.json({ error: 'Connexion requise.' }, { status: 401 })
  }

  const ownerId = getOrganizerId(jwt)
  if (!ownerId) {
    return NextResponse.json(
      { error: 'Session organisateur invalide.' },
      { status: 401 }
    )
  }

  const { id } = await context.params
  if (!/^[1-9]\d*$/.test(id)) {
    return NextResponse.json(
      { error: 'Événement introuvable.' },
      { status: 404 }
    )
  }

  let locale: string
  try {
    const body = (await request.json()) as { locale?: unknown }
    locale =
      typeof body?.locale === 'string' &&
      (locales as readonly string[]).includes(body.locale)
        ? body.locale
        : 'fr'
  } catch {
    return NextResponse.json({ error: 'Données invalides.' }, { status: 400 })
  }

  try {
    const eventResponse = await requestStrapiOrganizer(`/api/events/${id}`, jwt)
    const eventPayload = (await eventResponse.json()) as {
      data?: OrganizerEvent
    }
    const event = eventPayload.data
    if (!eventResponse.ok || !event || event.id !== Number(id)) {
      return NextResponse.json(
        { error: 'Événement introuvable.' },
        { status: eventResponse.status === 401 ? 401 : 404 }
      )
    }
    if (event.status === 'closed' || event.billingStatus === 'paid') {
      return NextResponse.json(
        { error: 'Cet événement ne peut pas être payé.' },
        { status: 409 }
      )
    }

    const stripe = getStripeClient()
    if (event.stripeCheckoutSessionId) {
      const currentSession = await stripe.checkout.sessions.retrieve(
        event.stripeCheckoutSessionId
      )
      if (currentSession.status === 'open' && currentSession.url) {
        return NextResponse.json({ url: currentSession.url })
      }
      if (currentSession.status === 'complete') {
        return NextResponse.json(
          { error: 'Le paiement est en cours de confirmation.' },
          { status: 409 }
        )
      }
    }

    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
    if (!siteUrl) {
      throw new Error('NEXT_PUBLIC_SITE_URL must be configured.')
    }
    const baseUrl = new URL(siteUrl).origin
    const session = await stripe.checkout.sessions.create(
      {
        mode: 'payment',
        automatic_tax: { enabled: true },
        billing_address_collection: 'required',
        client_reference_id: String(event.id),
        metadata: {
          eventId: String(event.id),
          ownerId: String(ownerId),
        },
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: EVENT_PRICE_CURRENCY,
              unit_amount: EVENT_PRICE_CENTS,
              tax_behavior: 'inclusive',
              product_data: {
                name: 'Galerie photo événement',
                description: 'Accès de 90 jours à compter du paiement confirmé',
              },
            },
          },
        ],
        success_url: `${baseUrl}/${locale}/organizer?payment=success`,
        cancel_url: `${baseUrl}/${locale}/organizer?payment=cancelled`,
      },
      {
        idempotencyKey: `event-${event.id}-checkout-${Date.parse(event.updatedAt)}`,
      }
    )

    if (!session.url) {
      throw new Error('Stripe Checkout did not return a hosted URL.')
    }

    const saveResponse = await requestEventService(
      `/events/${event.id}/checkout-session`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId,
          sessionId: session.id,
          expectedSessionId: event.stripeCheckoutSessionId ?? null,
        }),
      }
    )
    if (!saveResponse.ok) {
      console.error(
        'Unable to associate Stripe Checkout session with event:',
        await saveResponse.text()
      )
      return NextResponse.json(
        { error: 'Impossible de préparer le paiement. Réessayez.' },
        { status: 502 }
      )
    }

    return NextResponse.json({ url: session.url })
  } catch (error) {
    console.error('Unable to create Stripe Checkout session:', error)
    return NextResponse.json(
      { error: 'Le paiement est temporairement indisponible.' },
      { status: 502 }
    )
  }
}
