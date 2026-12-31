import { formatNumberFa } from '@ride/shared';
import { useQuery } from '@tanstack/react-query';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useRouter } from 'expo-router';
import { BigButton, EmptyState, ErrorText, LinkCard, Screen, Txt } from '../ui';

export function GarageScreen({ onboarding }: { onboarding: boolean }) {
  const api = useApi();
  const router = useRouter();
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes() });

  return (
    <Screen title="گاراژ من" testID="garage-screen">
      {bikes.isError && <ErrorText>{errorFa(bikes.error)}</ErrorText>}
      {bikes.data?.length === 0 && (
        <EmptyState art="ride">
          <Txt tone="muted">
            هنوز موتوری اضافه نکرده‌ای. برای برنامه‌ریزی بنزین، موتورت را اضافه کن.
          </Txt>
        </EmptyState>
      )}
      {bikes.data?.map((b) => (
        <LinkCard
          key={b.id}
          label={`${b.model.make} ${b.model.model}`}
          onPress={() => router.push({ pathname: '/garage/[id]', params: { id: b.id } })}
        >
          <Txt as="h2">{b.nickname ?? `${b.model.make} ${b.model.model}`}</Txt>
          <Txt tone="muted">
            باک {formatNumberFa(b.tankL, { fractionDigits: 1 })} لیتر
            {b.tankOverrideL !== null ? ' (غیر استاندارد)' : ''} · بار {formatNumberFa(b.luggageKg)}{' '}
            کیلوگرم · {b.calibration.calibrated ? 'کالیبره شده' : 'کالیبره نشده'}
          </Txt>
        </LinkCard>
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
