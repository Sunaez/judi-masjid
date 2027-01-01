import type { User } from 'firebase/auth';
import { readFileSync } from 'fs';
import { ADMIN_UIDS } from '../adminUids';

const getDocFromServer = jest.fn();
jest.mock('firebase/firestore', () => ({
  doc: (_db: unknown, ...path: string[]) => path.join('/'),
  getDocFromServer: (ref: unknown) => getDocFromServer(ref),
}));
jest.mock('../firebase', () => ({ db: {} }));

const user = (uid: string) => ({ uid }) as User;

describe('ensureAdminAccess', () => {
  let ensureAdminAccess: typeof import('../adminClient').ensureAdminAccess;

  beforeEach(async () => {
    jest.resetModules();
    getDocFromServer.mockReset();
    ({ ensureAdminAccess } = await import('../adminClient'));
  });

  it('allows an account on the admin list, and asks only once', async () => {
    getDocFromServer.mockResolvedValue({ exists: () => true });
    await ensureAdminAccess(user('admin-1'));
    await ensureAdminAccess(user('admin-1'));
    expect(getDocFromServer).toHaveBeenCalledTimes(1);
    expect(getDocFromServer).toHaveBeenCalledWith('admins/admin-1');
  });

  it('allows an account named in the code without asking', async () => {
    await ensureAdminAccess(user(ADMIN_UIDS[0]));
    expect(getDocFromServer).not.toHaveBeenCalled();
  });

  it('refuses a signed-in account that is not on the list, and says what to add', async () => {
    getDocFromServer.mockResolvedValue({ exists: () => false });
    const refusal = ensureAdminAccess(user('stranger-1'));
    await expect(refusal).rejects.toMatchObject({ code: 'ADMIN_NOT_LISTED' });
    await expect(refusal).rejects.toMatchObject({ help: expect.arrayContaining([expect.stringContaining('stranger-1')]) });
  });

  it('checks again for another account', async () => {
    getDocFromServer.mockResolvedValueOnce({ exists: () => true }).mockResolvedValueOnce({ exists: () => false });
    await ensureAdminAccess(user('admin-1'));
    await expect(ensureAdminAccess(user('stranger-1'))).rejects.toMatchObject({ code: 'ADMIN_NOT_LISTED' });
  });

  it('does not call an account a stranger when the list could not be read', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    getDocFromServer.mockRejectedValue(new Error('offline'));
    await expect(ensureAdminAccess(user('admin-1'))).rejects.toMatchObject({ code: 'ADMIN_CHECK_FAILED' });
  });

  it('refuses when nobody is signed in, without asking', async () => {
    await expect(ensureAdminAccess(null)).rejects.toMatchObject({ code: 'ADMIN_AUTH_REQUIRED' });
    expect(getDocFromServer).not.toHaveBeenCalled();
  });
});

it.each(['firestore.rules', 'storage.rules'])('%s names the same admins as the code', file => {
  const list = /request\.auth\.uid in \[(.*?)\]/.exec(readFileSync(file, 'utf8'))?.[1] ?? '';
  expect([...list.matchAll(/'([^']+)'/g)].map(match => match[1])).toEqual(ADMIN_UIDS);
});
