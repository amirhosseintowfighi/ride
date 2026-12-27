import { formatJalaliDate, t, type MyReview, type Review, type ReviewKind } from '@ride/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { AdSlot } from '../ads/AdSlot';
import { getAppDeps, useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useSession } from '../session/session';
import { colors, type } from '../theme';
import { ratingFa } from '../trips/format';
import { BigButton, ErrorText, Field, Screen } from '../ui';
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
        <Text style={type.body}>دیدن و نوشتن نظر اینترنت می‌خواهد.</Text>
      </Screen>
    );
  const error = list.error ?? mine.error;
  return (
    <Screen title={name} testID="reviews-screen">
      {list.data && (
        <Text style={type.body} testID="reviews-rating">
          {ratingFa(list.data.rating)}
        </Text>
      )}
      {(list.isPending || mine.isPending) && <Text style={type.body}>{t('common.loading')}</Text>}
      <ErrorText>{error ? errorFa(error) : null}</ErrorText>
      {mine.isSuccess && <MyReviewForm {...subject} mine={mine.data} />}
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
  const busy = save.isPending || remove.isPending;
  const uri = photo?.uri ?? null;

  return (
    <View style={styles.form}>
      {mine && (
        <Text
          style={[styles.state, mine.moderation === 'rejected' && styles.refused]}
          accessibilityRole="alert"
          testID="my-review-state"
        >
          {STATE_FA[mine.moderation](mine.rejectReason)}
        </Text>
      )}
      <Text style={type.body}>امتیاز تو</Text>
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
          style={styles.photo}
          accessibilityLabel="عکس انتخاب‌شده"
          testID="picked-photo"
        />
      )}
      {!uri && mine?.photoUrl && (
        <Text style={[type.body, styles.muted]}>این نظر یک عکس دارد.</Text>
      )}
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
  return (
    <View style={styles.review} testID="review">
      <Stars value={r.stars} />
      <Text style={[type.body, styles.muted]}>
        {/* a Latin name must not turn the line, or the date reads backwards */}
        {`\u200F\u2068${r.author ?? 'یک موتورسوار'}\u2069 · ${formatJalaliDate(new Date(r.createdAt))}`}
      </Text>
      {r.text && <Text style={type.body}>{r.text}</Text>}
      {r.photoUrl && (
        <Image
          source={{ uri: getAppDeps().baseUrl + r.photoUrl }}
          accessibilityLabel="عکس نظر"
          style={styles.photo}
        />
      )}
      {r.reply && (
        <View style={styles.reply} testID="review-reply">
          <Text style={[type.body, styles.muted]}>پاسخ صاحب مکان</Text>
          <Text style={type.body}>{r.reply.text}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  muted: { color: colors.muted },
  form: { gap: 12 },
  state: { ...type.body, padding: 12, borderRadius: 12, backgroundColor: '#FEF3C7' },
  refused: { backgroundColor: '#FEE2E2' },
  photo: { width: '100%', aspectRatio: 3 / 2, borderRadius: 12, backgroundColor: colors.border },
  reply: { gap: 4, paddingStart: 12, borderStartWidth: 4, borderColor: colors.border },
  review: { gap: 8, paddingTop: 16, borderTopWidth: 1, borderColor: colors.border },
});
