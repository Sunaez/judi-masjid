/** @jest-environment node */
const verifyIdToken = jest.fn()
const getAdmin = jest.fn()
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
    getFirebaseAdminFirestore: () => ({ doc: (path: string) => ({ get: () => getAdmin(path) }) }),
  }
})

import { ADMIN_UIDS } from '@/lib/adminUids'
import { POST } from '../route'

const request = (authorization?: string) =>
  new Request('http://localhost/api/revalidate', { method: 'POST', headers: authorization ? { authorization } : {} })

describe('POST /api/revalidate', () => {
  beforeEach(() => {
    verifyIdToken.mockReset()
    getAdmin.mockReset()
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

  it('refuses a signed-in account that is not an admin', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'stranger-1' })
    getAdmin.mockResolvedValue({ exists: false })
    const response = await POST(request('Bearer good-token'))
    expect(response.status).toBe(403)
    expect(getAdmin).toHaveBeenCalledWith('admins/stranger-1')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('allows an admin named in the code without reading the list', async () => {
    verifyIdToken.mockResolvedValue({ uid: ADMIN_UIDS[0] })
    expect((await POST(request('Bearer good-token'))).status).toBe(200)
    expect(getAdmin).not.toHaveBeenCalled()
  })

  it('refuses when the admin list cannot be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {})
    verifyIdToken.mockResolvedValue({ uid: 'admin-1' })
    getAdmin.mockRejectedValue(new Error('unavailable'))
    const response = await POST(request('Bearer good-token'))
    expect(response.status).toBe(503)
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('regenerates every public page for an admin', async () => {
    verifyIdToken.mockResolvedValue({ uid: 'admin-1' })
    getAdmin.mockResolvedValue({ exists: true })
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
