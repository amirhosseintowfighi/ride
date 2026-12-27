import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { File } from 'expo-file-system';
import { ApiError } from '../src/api/client';
import { useDraft } from '../src/trips/draft';
import { fakeApi, ONBOARDED, renderApp } from '../test/helpers';
import { fakeRoute, ROUTE_ID } from '../test/routes';

const online = { status: 'online' as const, me: ONBOARDED };
const text = (id: string) => screen.getByTestId(id);
const mine = {
  id: '00000000-0000-4000-8000-00000000d001',
  stars: 4,
  text: 'خوب بود',
  photoUrl: null,
  createdAt: '2026-12-20T10:00:00.000Z',
  moderation: 'pending' as const,
  rejectReason: null,
};
const reviewsUrl = `/reviews/routes/${ROUTE_ID}?name=${encodeURIComponent('جاده‌ی آزمون')}`;

beforeEach(() => act(() => useDraft.getState().reset()));

describe('curated routes', () => {
  it('lists the routes with distance, difficulty and rating, and opens one', async () => {
    const rated = fakeRoute({ rating: { avg: 4.5, count: 12 }, difficultyOverride: 7.5 });
    const api = fakeApi({
      curatedRoutes: jest.fn(async () => [rated]),
      curatedRoute: jest.fn(async () => rated),
    });
    const r = await renderApp(api, { ...online, url: '/routes' });
    const row = await screen.findByTestId(`route-${ROUTE_ID}`);
    expect(row).toHaveTextContent(/جاده‌ی آزمون/);
    expect(row).toHaveTextContent(/۳۲ کیلومتر/);
    expect(row).toHaveTextContent(/سختی ۷٫۵/);
    expect(row).toHaveTextContent(/۴٫۵ از ۵/);
    await fireEvent.press(row);
    await waitFor(() => expect(r.getPathname()).toBe(`/routes/${ROUTE_ID}`));
  });

  it('offline: says that the list needs internet', async () => {
    const api = fakeApi({ curatedRoutes: jest.fn() });
    await renderApp(api, { status: 'offline', me: ONBOARDED, url: '/routes' });
    expect(await screen.findByText(/اینترنت می‌خواهد/)).toBeTruthy();
    expect(api.curatedRoutes).not.toHaveBeenCalled();
  });

  it('shows photo, map, heights and what the difficulty is made of', async () => {
    await renderApp(fakeApi({ curatedRoute: jest.fn(async () => fakeRoute()) }), {
      ...online,
      url: `/routes/${ROUTE_ID}`,
    });
    expect((await screen.findByLabelText('پیچ اول')).props.source).toEqual({
      uri: expect.stringMatching(/^http:\/\/api\/media\/route-photos\/.*\/medium$/),
    });
    expect(text('route-line')).toBeTruthy();
    expect(text('route-distance')).toHaveTextContent('۳۲ کیلومتر');
    expect(text('route-difficulty')).toHaveTextContent('۴ از ۱۰');
    expect(text('route-difficulty-note')).toHaveTextContent(/حساب شده/);
    expect(text('factor-unpaved')).toHaveTextContent(/نامشخص/);
    expect(text('route-heights')).toHaveTextContent(/۹۳۱ متر/);
    expect(text('route-seed-note')).toHaveTextContent(/OpenStreetMap/);
    expect(text('route-rating')).toHaveTextContent(/هنوز امتیازی ندارد/);
  });

  it('a difficulty set by hand is shown with the computed one; unknown heights are said', async () => {
    const route = fakeRoute({
      source: 'admin',
      difficultyOverride: 8,
      elevGainM: null,
      maxAltitudeM: null,
    });
    await renderApp(fakeApi({ curatedRoute: jest.fn(async () => route) }), {
      ...online,
      url: `/routes/${ROUTE_ID}`,
    });
    expect(await screen.findByTestId('route-difficulty')).toHaveTextContent('۸ از ۱۰');
    expect(text('route-difficulty-note')).toHaveTextContent(/محاسبه‌ی خودکار: ۴/);
    expect(text('route-heights')).toHaveTextContent(/نمی‌دانیم/);
    expect(screen.queryByTestId('route-seed-note')).toBeNull();
  });

  it('«این مسیر را برو» fills the planner with points of the route and its name', async () => {
    const r = await renderApp(fakeApi({ curatedRoute: jest.fn(async () => fakeRoute()) }), {
      ...online,
      url: `/routes/${ROUTE_ID}`,
    });
    await fireEvent.press(await screen.findByTestId('ride-route'));
    await waitFor(() => expect(r.getPathname()).toBe('/plan'));
    const { points, title } = useDraft.getState();
    expect(points).toHaveLength(10);
    expect(points[0]).toMatchObject({ lat: 37, lon: 49 });
    expect(points.at(-1)).toMatchObject({ lat: 37, lon: 49.29 });
    expect(title).toBe('جاده‌ی آزمون');
    // ten unnamed points are one line until the rider wants to change them
    expect(text('route-points')).toHaveTextContent(/۱۰ نقطه/);
    expect(screen.queryByTestId('remove-point-0')).toBeNull();
    await fireEvent.press(text('edit-points'));
    expect(text('remove-point-9')).toBeTruthy();
    await act(() => useDraft.getState().setPoints(points.slice(1)));
    expect(useDraft.getState().title).toBeNull(); // no longer that route
  });
});

describe('reviews', () => {
  const show = async (over = {}) => {
    const api = fakeApi({
      reviews: jest.fn(async () => ({ rating: null, items: [] })),
      myReview: jest.fn(async () => null),
      saveReview: jest.fn(async () => mine),
      saveReviewPhoto: jest.fn(async () => mine),
      deleteReview: jest.fn(async () => {}),
      ...over,
    });
    const r = await renderApp(api, { ...online, url: reviewsUrl });
    return { api, ...r };
  };

  it('needs stars, sends the review, and says that it waits for a check', async () => {
    const { api } = await show();
    expect(await screen.findByText('جاده‌ی آزمون')).toBeTruthy();
    expect((await screen.findByTestId('review-save')).props.accessibilityState).toMatchObject({
      disabled: true,
    });
    await fireEvent.press(text('star-4'));
    await fireEvent.changeText(screen.getByLabelText('نظرت (اختیاری)'), ' خوب بود ');
    await fireEvent.press(text('review-save'));
    expect(await screen.findByTestId('my-review-state')).toHaveTextContent(/بعد از بررسی/);
    expect(api.saveReview).toHaveBeenCalledWith('routes', ROUTE_ID, { stars: 4, text: 'خوب بود' });
    expect(api.saveReviewPhoto).not.toHaveBeenCalled();
    expect(text('reviews-rating')).toHaveTextContent(/هنوز امتیازی ندارد/);
  });

  it('shows approved reviews of others, without a name when there is none', async () => {
    const item = { ...mine, author: 'سارا', photoUrl: '/media/reviews/x', reply: null };
    const reply = { text: 'ممنون از نظرت' };
    await show({
      reviews: jest.fn(async () => ({
        rating: { avg: 4, count: 2 },
        items: [
          item,
          { ...item, id: `${mine.id.slice(0, -1)}2`, author: null, photoUrl: null, reply },
        ],
      })),
    });
    expect(await screen.findByTestId('reviews-rating')).toHaveTextContent(/۴ از ۵ · ۲ نظر/);
    expect(screen.getAllByTestId('review')).toHaveLength(2);
    expect(screen.getAllByTestId('review')[1]).toHaveTextContent(/یک موتورسوار/);
    expect(screen.getAllByTestId('review-reply')).toHaveLength(1);
    expect(text('review-reply')).toHaveTextContent('پاسخ صاحب مکانممنون از نظرت');
    expect(screen.getByLabelText('عکس نظر').props.source).toEqual({
      uri: 'http://api/media/reviews/x',
    });
  });

  it('a refused review shows the reason and can be changed or deleted', async () => {
    const { api } = await show({
      myReview: jest.fn(async () => ({
        ...mine,
        moderation: 'rejected',
        rejectReason: 'تبلیغ است',
      })),
    });
    expect(await screen.findByTestId('my-review-state')).toHaveTextContent(/تبلیغ است/);
    expect(screen.getByLabelText('نظرت (اختیاری)').props.value).toBe('خوب بود');
    expect(text('star-4').props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(text('review-delete'));
    await waitFor(() => expect(api.deleteReview).toHaveBeenCalledWith('routes', ROUTE_ID));
    await waitFor(() => expect(screen.queryByTestId('my-review-state')).toBeNull());
  });

  it('sends the picked photo after the review; a photo that fails is said', async () => {
    const file = { name: 'a.jpg', uri: 'file:///a.jpg' };
    const pick = jest
      .spyOn(File, 'pickFileAsync')
      .mockResolvedValue({ canceled: false, result: file } as never);
    const { api } = await show({
      saveReviewPhoto: jest.fn(async () => Promise.reject(new ApiError(413, 'photo_too_large'))),
    });
    await fireEvent.press(await screen.findByTestId('star-5'));
    await fireEvent.press(text('review-photo'));
    await waitFor(() => expect(text('picked-photo').props.source).toEqual({ uri: file.uri }));
    await fireEvent.press(text('review-save'));
    expect(await screen.findByText(/نظرت ثبت شد، ولی عکس نه/)).toBeTruthy();
    expect(api.saveReviewPhoto).toHaveBeenCalledWith('routes', ROUTE_ID, file);
    pick.mockRestore();
  });

  it('offline: reading and writing reviews needs internet', async () => {
    await renderApp(fakeApi(), { status: 'offline', me: ONBOARDED, url: reviewsUrl });
    expect(await screen.findByText(/اینترنت می‌خواهد/)).toBeTruthy();
    expect(screen.queryByTestId('review-save')).toBeNull();
  });
});
