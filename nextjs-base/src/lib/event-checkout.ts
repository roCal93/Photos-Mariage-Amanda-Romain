import type Stripe from 'stripe'

export const EVENT_PRICE_CENTS = 2900
export const EVENT_PRICE_CURRENCY = 'eur'

type EventCheckoutSession = Pick<
  Stripe.Checkout.Session,
  'mode' | 'payment_status' | 'amount_total' | 'currency'
>

export function isPaidEventCheckoutSession(session: EventCheckoutSession) {
  return (
    session.mode === 'payment' &&
    session.payment_status === 'paid' &&
    session.amount_total === EVENT_PRICE_CENTS &&
    session.currency === EVENT_PRICE_CURRENCY
  )
}
