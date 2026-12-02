import { describe, expect, it } from 'vitest'
import { isValidShareToken } from './event-service'

describe('isValidShareToken', () => {
  it('accepts 32-byte base64url tokens', () => {
    expect(isValidShareToken('a'.repeat(43))).toBe(true)
  })

  it('rejects short or non-base64url tokens', () => {
    expect(isValidShareToken('short')).toBe(false)
    expect(isValidShareToken(`${'a'.repeat(42)}=`)).toBe(false)
    expect(isValidShareToken('a'.repeat(44))).toBe(false)
  })
})
