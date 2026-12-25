import { describe, expect, it } from 'vitest'
import { paperSizeFits } from './paper.js'

describe('paperSizeFits', () => {
  it('takes a 3:4 photo at the size the client makes', () => {
    expect(paperSizeFits(1659, 2212)).toBe(true)
  })
  it('refuses a long edge or an area over the limit, and nonsense', () => {
    expect(paperSizeFits(600, 2577)).toBe(false)
    expect(paperSizeFits(2576, 2576)).toBe(false)
    expect(paperSizeFits(0, 100)).toBe(false)
  })
})
