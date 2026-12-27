import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { getAppDeps } from '../src/AppContext';
import { ApiError } from '../src/api/client';
import { useSession } from '../src/session/session';
import { memoryCache, fakeApi, ONBOARDED, renderApp } from '../test/helpers';

const open = (over: Parameters<typeof fakeApi>[0] = {}, opts: object = {}) => {
  const api = fakeApi({
    me: jest.fn(async () => ONBOARDED),
    deleteAccount: jest.fn(async () => {}),
    ...over,
  });
  return renderApp(api, {
    url: '/delete-account',
    status: 'online',
    me: ONBOARDED,
    ...opts,
  }).then((r) => ({ ...r, api: api as typeof api & { deleteAccount: jest.Mock } }));
};
const press = async (id: string) => fireEvent.press(await screen.findByTestId(id));

let alert: jest.SpyInstance;
beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
});
afterEach(() => alert.mockRestore());

describe('deleting the account', () => {
  it('is reached from the profile, but not while signing up', async () => {
    const r = await renderApp(fakeApi({ me: jest.fn(async () => ONBOARDED) }), {
      url: '/profile',
      status: 'online',
      me: ONBOARDED,
    });
    await press('open-delete-account');
    await waitFor(() => expect(r.getPathname()).toBe('/delete-account'));
  });

  it('is not offered in onboarding', async () => {
    await renderApp(fakeApi(), {
      url: '/profile?onboarding=1',
      status: 'online',
      me: ONBOARDED,
    });
    expect(await screen.findByTestId('profile-save')).toBeTruthy();
    expect(screen.queryByTestId('open-delete-account')).toBeNull();
  });

  it('asks twice, and the first button turns into the way back', async () => {
    const { api } = await open();
    await press('delete-account');
    expect(api.deleteAccount).not.toHaveBeenCalled();
    // a second tap on the same spot, with gloves on, must not delete anything
    await press('keep-account');
    expect(screen.queryByTestId('delete-account-now')).toBeNull();
    expect(api.deleteAccount).not.toHaveBeenCalled();
  });

  it('deletes, wipes the phone and ends at sign-in', async () => {
    const saved = { me: ONBOARDED, bikes: [] };
    const clear = jest.fn();
    const { api, getPathname, queryClient, rides } = await open(
      {},
      { deps: { cache: memoryCache(saved as never) } },
    );
    jest.spyOn(rides, 'clear').mockImplementation(clear);
    await press('delete-account');
    await press('delete-account-now');
    await waitFor(() => expect(getPathname()).toBe('/sign-in'));
    expect(api.deleteAccount).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalled();
    expect(saved).toEqual({ me: null, bikes: null });
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    expect(alert).toHaveBeenCalledWith('حسابت پاک شد', expect.any(String), [{ text: 'باشه' }]);
  });

  it('keeps everything on the phone when the server refuses', async () => {
    const { rides, getPathname } = await open({
      deleteAccount: jest.fn(async () => {
        throw new ApiError(409, 'staff_account');
      }),
    });
    const clear = jest.spyOn(rides, 'clear');
    await press('delete-account');
    await press('delete-account-now');
    expect(await screen.findByText(/مدیر/)).toBeTruthy();
    expect(clear).not.toHaveBeenCalled();
    expect(getPathname()).toBe('/delete-account');
  });

  it.each([
    ['rejected', '/sign-in', 1],
    ['ok', '/delete-account', 0],
    ['unreachable', '/delete-account', 0],
  ])('no answer to the deletion, then refresh says %s', async (refresh, path, wiped) => {
    const { rides, getPathname } = await open({
      refresh: async () => refresh,
      deleteAccount: jest.fn(async () => {
        throw new ApiError(0, 'network');
      }),
    });
    const clear = jest.spyOn(rides, 'clear');
    await press('delete-account');
    await press('delete-account-now');
    await waitFor(() => expect(getPathname()).toBe(path));
    if (!wiped) expect(await screen.findByTestId('delete-error')).toBeTruthy();
    expect(clear).toHaveBeenCalledTimes(wiped);
  });

  it('needs a connection', async () => {
    await open();
    await act(async () => useSession.setState({ status: 'offline' }));
    expect(screen.queryByTestId('delete-account')).toBeNull();
    expect(screen.getByTestId('delete-needs-connection')).toBeTruthy();
  });

  it('not in the middle of a recorded ride', async () => {
    await open();
    await act(async () => getAppDeps().recorder.setState({ active: { id: 'x' } as never }));
    expect(screen.queryByTestId('delete-account')).toBeNull();
    expect(screen.getByTestId('delete-needs-finish')).toBeTruthy();
  });
});
