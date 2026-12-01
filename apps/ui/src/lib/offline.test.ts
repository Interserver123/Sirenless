import { describe, expect, it } from 'vitest'
import { isNetworkError } from './net'

describe('isNetworkError', () => {
  it('treats fetch/network failures as retryable', () => {
    expect(isNetworkError('TypeError: Failed to fetch')).toBe(true)
    expect(isNetworkError('NetworkError when attempting to fetch resource.')).toBe(true)
    expect(isNetworkError('Load failed')).toBe(true)
  })
  it('surfaces real server rejections', () => {
    expect(isNetworkError('Task requires 48 focus minutes, has 0')).toBe(false)
    expect(isNetworkError('new row violates row-level security policy')).toBe(false)
  })
})
