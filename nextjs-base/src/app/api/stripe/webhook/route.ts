import { NextRequest, NextResponse } from 'next/server'
import Stripe from 'stripe'
import { isPaidEventCheckoutSession } from '@/lib/event-checkout'
import { requestEventService } from '@/lib/event-service'
import { getStripeClient } from '@/lib/stripe'

export async function POST(request: NextRequest) {
  const signature = request.headers.get('stripe-signature')
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  if (!signature) {
    return NextResponse.json(
      { error: 'Signature webhook manquante.' },
      { status: 400 }
    )
  }
  if (!webhookSecret || !process.env.STRIPE_SECRET_KEY) {
    console.error('Stripe webhook secrets are not configured.')
    return NextResponse.json(
      { error: 'Configuration webhook indisponible.' },
      { status: 500 }
    )
  }

  const rawBody = await request.text()
  let event: Stripe.Event
  try {
    event = getStripeClient().webhooks.constructEvent(
      rawBody,
      signature,
      webhookSecret
    )
  } catch (error) {
    console.error('Stripe webhook signature verification failed:', error)
    return NextResponse.json({ error: 'Signature invalide.' }, { status: 400 })
  }

  if (
    event.type !== 'checkout.session.completed' &&
    event.type !== 'checkout.session.async_payment_succeeded'
  ) {
    return NextResponse.json({ received: true })
  }

  const session = event.data.object as Stripe.Checkout.Session
  if (!isPaidEventCheckoutSession(session)) {
    console.warn('Ignoring an unpaid or unexpected Stripe Checkout session.', {
      eventId: event.id,
      sessionId: session.id,
      paymentStatus: session.payment_status,
      mode: session.mode,
      amountTotal: session.amount_total,
      currency: session.currency,
    })
    return NextResponse.json({ received: true })
  }

  const eventId = Number(session.metadata?.eventId)
  const ownerId = Number(session.metadata?.ownerId)
  if (
    !Number.isSafeInteger(eventId) ||
    eventId < 1 ||
    !Number.isSafeInteger(ownerId) ||
    ownerId < 1 ||
    session.client_reference_id !== String(eventId)
  ) {
    console.error('Stripe Checkout session metadata is invalid.', {
      eventId: event.id,
      sessionId: session.id,
    })
    return NextResponse.json(
      { error: 'Métadonnées de paiement invalides.' },
      { status: 400 }
    )
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : (session.payment_intent?.id ?? null)
  try {
    const response = await requestEventService('/events/payment/fulfill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        eventId,
        ownerId,
        sessionId: session.id,
        paymentIntentId,
      }),
    })
    if (!response.ok) {
      const details = await response.text()
      console.error('Event payment fulfillment failed:', {
        eventId,
        sessionId: session.id,
        status: response.status,
        details,
      })
      return NextResponse.json(
        { error: 'Confirmation du paiement indisponible.' },
        { status: 502 }
      )
    }

    const result = (await response.json()) as {
      data?: { fulfilled?: boolean }
    }
    if (!result.data?.fulfilled) {
      console.warn('Stripe payment was not applied to the event.', {
        eventId,
        sessionId: session.id,
      })
    }
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Unable to reach event payment fulfillment service:', error)
    return NextResponse.json(
      { error: 'Confirmation du paiement temporairement indisponible.' },
      { status: 502 }
    )
  }
}
