import { formatNumberFa } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useRouter } from 'expo-router';
import { colors, touch, type } from '../theme';
import { BigButton, ErrorText, Screen } from '../ui';

export function GarageScreen({ onboarding }: { onboarding: boolean }) {
  const api = useApi();
  const router = useRouter();
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes() });

  return (
    <Screen title="گاراژ من" testID="garage-screen">
      {bikes.isError && <ErrorText>{errorFa(bikes.error)}</ErrorText>}
      {bikes.data?.length === 0 && (
        <Text style={[type.body, { color: colors.muted }]}>
          هنوز موتوری اضافه نکرده‌ای. برای برنامه‌ریزی بنزین، موتورت را اضافه کن.
        </Text>
      )}
      {bikes.data?.map((b) => (
        <Pressable
          key={b.id}
          accessibilityRole="button"
          accessibilityLabel={`${b.model.make} ${b.model.model}`}
          style={styles.card}
          onPress={() => router.push({ pathname: '/garage/[id]', params: { id: b.id } })}
        >
          <Text style={type.title}>{b.nickname ?? `${b.model.make} ${b.model.model}`}</Text>
          <Text style={[type.body, { color: colors.muted }]}>
            باک {formatNumberFa(b.tankL, { fractionDigits: 1 })} لیتر
            {b.tankOverrideL !== null ? ' (غیر استاندارد)' : ''} · بار {formatNumberFa(b.luggageKg)}{' '}
            کیلوگرم · {b.calibration.calibrated ? 'کالیبره شده' : 'کالیبره نشده'}
          </Text>
        </Pressable>
      ))}
      <BigButton
        label="افزودن موتور"
        onPress={() => router.push('/garage/new')}
        testID="add-bike"
      />
      {onboarding && (
        <BigButton
          variant="secondary"
          label={bikes.data?.length ? 'تمام' : 'بعداً'}
          onPress={() => router.dismissTo('/')}
          testID="garage-done"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: {
    minHeight: touch.primary,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    gap: 4,
  },
});
