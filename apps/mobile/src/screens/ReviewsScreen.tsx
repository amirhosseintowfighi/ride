import { formatJalaliDate, t, type MyReview, type Review, type ReviewKind } from '@ride/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { radius, space } from '@ride/ui';
import { Image, View } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { Illustration } from '../design/art';
import { themed } from '../design/theme';
import { ratingFa } from '../trips/format';
import { BigButton, Card, EmptyState, ErrorText, Field, Note, Screen, Txt } from '../ui';
import { StarPicker, Stars } from '../ui/Stars';

interface Subject {
  kind: ReviewKind;
  id: string;
}

/** Rating and reviews of a route or a place, and the rider's own. Only approved ones are listed. */
export function ReviewsScreen({ name, ...subject }: Subject & { name: string }) {
  const api = useApi();
  const online = useSession((s) => s.status) === 'online';
  const { kind, id } = subject;
  const list = useQuery({
    queryKey: ['reviews', kind, id],
    queryFn: () => api.reviews(kind, id),
    enabled: online,
  });
  const mine = useQuery({
    queryKey: ['my-review', kind, id],
    queryFn: () => api.myReview(kind, id),
    enabled: online,
  });
  if (!online)
    return (
      <Screen title={name} testID="reviews-screen">
        <EmptyState art="offline">
          <Txt>دیدن و نوشتن نظر اینترنت می‌خواهد.</Txt>
        </EmptyState>
      </Screen>
    );
  const error = list.error ?? mine.error;
  return (
    <Screen title={name} testID="reviews-screen">
      {list.data && (
        <Txt as="h2" testID="reviews-rating">
          {ratingFa(list.data.rating)}
        </Txt>
      )}
      {(list.isPending || mine.isPending) && <Txt>{t('common.loading')}</Txt>}
      <ErrorText>{error ? errorFa(error) : null}</ErrorText>
      {mine.isSuccess && <MyReviewForm {...subject} mine={mine.data} />}
      {list.data?.items.length === 0 && (
        <Illustration name="noReviews" style={{ height: 160, alignSelf: 'center' }} />
      )}
      {list.data?.items.map((r) => (
        <ReviewItem key={r.id} review={r} />
      ))}
      {kind === 'places' && <AdSlot slot="place_detail" />}
    </Screen>
  );
}

const STATE_FA = {
  pending: () => 'نظرت ثبت شد. بعد از بررسی، بقیه هم آن را می‌بینند.',
  approved: () => 'نظرت تأیید شده و همه می‌بینند. اگر عوضش کنی، دوباره بررسی می‌شود.',
  rejected: (reason: string | null) => `نظرت تأیید نشد. دلیل: ${reason ?? 'گفته نشده'}`,
};

const NOTE = { pending: 'info', approved: 'success', rejected: 'danger' } as const;

function MyReviewForm({ kind, id, mine }: Subject & { mine: MyReview | null }) {
  const api = useApi();
  const qc = useQueryClient();
  const [stars, setStars] = useState(mine?.stars ?? 0);
  const [text, setText] = useState(mine?.text ?? '');
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const key = ['my-review', kind, id];

  const save = useMutation({
    mutationFn: async () => {
      setPhotoError(null);
      qc.setQueryData(key, await api.saveReview(kind, id, { stars, text: text.trim() || null }));
      if (!photo) return;
      try {
        qc.setQueryData(key, await api.saveReviewPhoto(kind, id, photo));
        setPhoto(null);
      } catch (e) {
        setPhotoError(`نظرت ثبت شد، ولی عکس نه. ${errorFa(e)}`);
      }
    },
    // an approved review that was changed is gone from the list until it is checked again
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reviews', kind, id] }),
  });
  const remove = useMutation({
    mutationFn: () => api.deleteReview(kind, id),
    onSuccess: () => {
      qc.setQueryData(key, null);
      setStars(0);
      setText('');
      setPhoto(null);
      return qc.invalidateQueries({ queryKey: ['reviews', kind, id] });
    },
  });
  const pick = async () => {
    setPhotoError(null);
    try {
      const picked = await File.pickFileAsync({ mimeTypes: ['image/*'] });
      if (!picked.canceled) setPhoto(picked.result);
    } catch {
      setPhotoError('عکس باز نشد. یکی دیگر انتخاب کن.');
    }
  };
  const s = useStyles();
  const busy = save.isPending || remove.isPending;
  const uri = photo?.uri ?? null;

  return (
    <View style={s.form}>
      {mine && (
        <Note kind={NOTE[mine.moderation]} alert testID="my-review-state">
          {STATE_FA[mine.moderation](mine.rejectReason)}
        </Note>
      )}
      <Txt>امتیاز تو</Txt>
      <StarPicker value={stars} onChange={setStars} />
      <Field
        label="نظرت (اختیاری)"
        value={text}
        onChangeText={setText}
        multiline
        maxLength={1000}
        testID="review-text"
      />
      {uri && (
        <Image
          source={{ uri }}
          style={s.photo}
          accessibilityLabel="عکس انتخاب‌شده"
          testID="picked-photo"
        />
      )}
      {!uri && mine?.photoUrl && <Txt tone="muted">این نظر یک عکس دارد.</Txt>}
      <BigButton
        label={uri || mine?.photoUrl ? 'عکس دیگر' : 'افزودن عکس (اختیاری)'}
        variant="secondary"
        onPress={() => void pick()}
        testID="review-photo"
      />
      <ErrorText>
        {photoError ??
          (save.isError ? errorFa(save.error) : remove.isError ? errorFa(remove.error) : null)}
      </ErrorText>
      <BigButton
        label={busy ? t('common.loading') : mine ? 'ثبت تغییر' : 'ثبت نظر'}
        disabled={stars === 0 || busy}
        onPress={() => save.mutate()}
        testID="review-save"
      />
      {mine && (
        <BigButton
          label="حذف نظر من"
          variant="secondary"
          disabled={busy}
          onPress={() => remove.mutate()}
          testID="review-delete"
        />
      )}
    </View>
  );
}

function ReviewItem({ review: r }: { review: Review }) {
  const s = useStyles();
  return (
    <Card testID="review">
      <Stars value={r.stars} />
      <Txt tone="muted">
        {/* a Latin name must not turn the line, or the date reads backwards */}
        {`\u200F\u2068${r.author ?? 'یک موتورسوار'}\u2069 · ${formatJalaliDate(new Date(r.createdAt))}`}
      </Txt>
      {r.text && <Txt>{r.text}</Txt>}
      {r.photoUrl && (
        <Image
          source={{ uri: getAppDeps().baseUrl + r.photoUrl }}
          accessibilityLabel="عکس نظر"
          style={s.photo}
        />
      )}
      {r.reply && (
        <View style={s.reply} testID="review-reply">
          <Txt tone="muted">پاسخ صاحب مکان</Txt>
          <Txt>{r.reply.text}</Txt>
        </View>
      )}
    </Card>
  );
}

const useStyles = themed((c) => ({
  form: { gap: space[2] },
  photo: {
    width: '100%',
    aspectRatio: 3 / 2,
    borderRadius: radius.control,
    backgroundColor: c.line,
  },
  reply: {
    gap: space[0],
    paddingStart: space[2],
    borderStartWidth: 3,
    borderColor: c.controlLine,
  },
}));
