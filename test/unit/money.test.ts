import { describe, expect, it } from 'vitest'
import { formatMinor, minorToDecimal, parseAmountToMinor } from '../../shared/money'

describe('parseAmountToMinor', () => {
  it.each([
    ['350', 35000],
    ['350.5', 35050],
    ['350.50', 35050],
    ['1,250.50', 125050],
    ['0.10', 10],
    ['0.01', 1],
    ['$ 99.99', 9999],
    ['1,000,000.00', 100000000],
  ])('parses %s exactly', (input, minor) => {
    expect(parseAmountToMinor(input, 'MXN')).toEqual({ ok: true, minor })
  })

  it('avoids floating-point rounding errors', () => {
    // 0.1 + 0.2 style traps and values that are inexact as binary floats
    expect(parseAmountToMinor('0.29', 'MXN')).toEqual({ ok: true, minor: 29 })
    expect(parseAmountToMinor('1.005', 'MXN').ok).toBe(false) // never silently rounds
    expect(parseAmountToMinor('19.99', 'MXN')).toEqual({ ok: true, minor: 1999 })
    expect(parseAmountToMinor('4.35', 'MXN')).toEqual({ ok: true, minor: 435 })
    expect(parseAmountToMinor('1.15', 'MXN')).toEqual({ ok: true, minor: 115 })
  })

  it.each(['', 'abc', '-5', '1.2.3', '12,34', '1,2345', '0', '0.00', '1e3', ' . '])('rejects %j', (input) => {
    expect(parseAmountToMinor(input, 'MXN').ok).toBe(false)
  })

  it('rejects amounts above the limit', () => {
    expect(parseAmountToMinor('1000000000.01', 'MXN').ok).toBe(false)
    expect(parseAmountToMinor('99999999999999999999', 'MXN').ok).toBe(false)
  })

  it('respects zero-decimal currencies', () => {
    expect(parseAmountToMinor('500', 'JPY')).toEqual({ ok: true, minor: 500 })
    expect(parseAmountToMinor('500.5', 'JPY').ok).toBe(false)
  })
})

describe('minorToDecimal / formatMinor', () => {
  it('round-trips exact digits', () => {
    expect(minorToDecimal(125050, 'MXN')).toBe('1250.50')
    expect(minorToDecimal(5, 'MXN')).toBe('0.05')
    expect(minorToDecimal(500, 'JPY')).toBe('500')
  })

  it('formats for display without float drift', () => {
    expect(formatMinor(125050, 'MXN')).toMatch(/1,250\.50/)
    expect(formatMinor(1999, 'MXN')).toMatch(/19\.99/)
  })
})
