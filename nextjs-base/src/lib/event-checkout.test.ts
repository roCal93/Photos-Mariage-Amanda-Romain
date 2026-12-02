import { describe, expect, it } from 'vitest'
import {
  EVENT_PRICE_CENTS,
  EVENT_PRICE_CURRENCY,
  isPaidEventCheckoutSession,
} from './event-checkout'

const paidSession = {
  mode: 'payment',
  payment_status: 'paid',
  amount_total: EVENT_PRICE_CENTS,
  currency: EVENT_PRICE_CURRENCY,
}

describe('isPaidEventCheckoutSession', () => {
  it('accepts a paid one-time checkout for the configured price', () => {
    expect(isPaidEventCheckoutSession(paidSession)).toBe(true)
  })

  it.each([
    ['subscription mode', { mode: 'subscription' }],
    ['unpaid session', { payment_status: 'unpaid' }],
    ['incorrect total', { amount_total: EVENT_PRICE_CENTS - 1 }],
    ['incorrect currency', { currency: 'usd' }],
  ])('rejects a session with %s', (_description, override) => {
    expect(isPaidEventCheckoutSession({ ...paidSession, ...override })).toBe(
      false
    )
  })
})
