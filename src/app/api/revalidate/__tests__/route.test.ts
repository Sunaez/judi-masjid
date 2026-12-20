/** @jest-environment node */
const verifyIdToken = jest.fn()
const revalidatePath = jest.fn()
const revalidateTag = jest.fn()

jest.mock('next/cache', () => ({ revalidatePath: (...args: unknown[]) => revalidatePath(...args), revalidateTag: (...args: unknown[]) => revalidateTag(...args) }))
jest.mock('@/lib/firebaseAdmin', () => {
  class FirebaseAdminConfigError extends Error {
    constructor(readonly code: string, message: string) { super(message) }
  }
  return {
    FirebaseAdminConfigError,
    getFirebaseAdminAuth: () => {
      if (process.env.TEST_ADMIN_MISSING) throw new FirebaseAdminConfigError('FIREBASE_ADMIN_MISSING', 'Firebase Admin SDK is not configured.')
      return { verifyIdToken }
    },
  }
})

import { POST } from '../route'

const request = (authorization?: string) =>
  new Request('http://localhost/api/revalidate', { method: 'POST', headers: authorization ? { authorization } : {} })

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    verifyIdToken.mockReset()
    revalidatePath.mockReset()
    revalidateTag.mockReset()
    delete process.env.TEST_ADMIN_MISSING
  })

  it('refuses a request without a token', async () => {
    const response = await POST(request())
    expect(response.status).toBe(401)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('refuses a token Firebase does not accept', async () => {
    verifyIdToken.mockRejectedValue(new Error('auth/argument-error'))
    const response = await POST(request('Bearer forged'))
    expect(response.status).toBe(401)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('regenerates every public page for a signed-in admin', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'admin-1' })
    const response = await POST(request('Bearer good-token'))
    expect(response.status).toBe(200)
    expect(verifyIdToken).toHaveBeenCalledWith('good-token')
    expect(revalidateTag).toHaveBeenCalledWith('prayer-times')
    expect(revalidateTag).toHaveBeenCalledWith('site-settings')
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('reports 503 when the Admin SDK is not configured', async () => {
    process.env.TEST_ADMIN_MISSING = '1'
    const response = await POST(request('Bearer good-token'))
    expect(response.status).toBe(503)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
