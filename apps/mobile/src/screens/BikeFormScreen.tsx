import { formatNumberFa, type MotorcycleModel, type UserMotorcycle } from '@ride/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { space } from '@ride/ui';
import { View } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useRouter } from 'expo-router';
import { BigButton, Choice, ErrorText, Field, Screen, Stepper, ToggleRow, Txt } from '../ui';

export function BikeFormScreen({ bikeId }: { bikeId?: string }) {
  const api = useApi();
  const models = useQuery({ queryKey: ['models'], queryFn: () => api.models() });
  const bikes = useQuery({ queryKey: ['bikes'], queryFn: () => api.bikes(), enabled: !!bikeId });
  const bike = bikeId ? bikes.data?.find((b) => b.id === bikeId) : undefined;
  if (!models.data || (bikeId && !bike)) {
    return (
      <Screen title="موتور">
        {models.isError ? <ErrorText>{errorFa(models.error)}</ErrorText> : <Txt>یک لحظه…</Txt>}
      </Screen>
    );
  }
  return <BikeForm models={models.data} bike={bike} />;
}

function BikeForm({ models, bike }: { models: MotorcycleModel[]; bike?: UserMotorcycle }) {
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const [modelId, setModelId] = useState<string | null>(bike?.modelId ?? null);
  const [nickname, setNickname] = useState(bike?.nickname ?? '');
  const [luggage, setLuggage] = useState(bike?.luggageKg ?? 0);
  const [customTank, setCustomTank] = useState(bike?.tankOverrideL != null);
  const model = models.find((m) => m.id === modelId);
  const [tank, setTank] = useState(bike?.tankOverrideL ?? model?.tankL ?? 20);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (!modelId) return setError('مدل موتور را انتخاب کن.');
    setBusy(true);
    setError(null);
    const payload = {
      nickname: nickname.trim() || null,
      luggageKg: luggage,
      tankOverrideL: customTank ? tank : null,
    };
    try {
      if (bike) await api.updateBike(bike.id, payload);
      else await api.addBike({ modelId, odometerKm: null, ...payload });
      await qc.invalidateQueries({ queryKey: ['bikes'] });
      router.back();
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!bike) return;
    try {
      await api.deleteBike(bike.id);
      await qc.invalidateQueries({ queryKey: ['bikes'] });
      router.back();
    } catch (e) {
      setError(errorFa(e));
    }
  };

  return (
    <Screen title={bike ? 'ویرایش موتور' : 'افزودن موتور'} testID="bike-form">
      {!bike ? (
        <View style={{ gap: space[1] }}>
          <Txt>مدل موتور</Txt>
          {models.map((m) => (
            <Choice
              key={m.id}
              testID={`model-${m.id}`}
              radio
              on={m.id === modelId}
              label={`${m.make} ${m.model}`}
              onPress={() => {
                setModelId(m.id);
                if (!customTank) setTank(m.tankL);
              }}
            >
              <Txt style={LTR}>
                {m.make} {m.model}
              </Txt>
              <Txt tone="muted">باک {formatNumberFa(m.tankL, { fractionDigits: 1 })} لیتر</Txt>
            </Choice>
          ))}
        </View>
      ) : (
        <Txt as="h2" style={LTR}>
          {bike.model.make} {bike.model.model}
        </Txt>
      )}

      <Field
        label="اسم موتور (اختیاری)"
        value={nickname}
        onChangeText={setNickname}
        maxLength={40}
        testID="nickname-input"
      />
      <Stepper
        label="وزن بار"
        value={luggage}
        onChange={setLuggage}
        step={5}
        min={0}
        max={150}
        format={(v) => `${formatNumberFa(v)} کیلوگرم`}
      />

      <ToggleRow
        label="باک غیر استاندارد دارم"
        value={customTank}
        onChange={setCustomTank}
        testID="custom-tank"
      />
      {customTank && (
        <Stepper
          label="حجم باک"
          value={tank}
          onChange={setTank}
          step={0.5}
          min={3}
          max={60}
          format={(v) => `${formatNumberFa(v, { fractionDigits: 1 })} لیتر`}
        />
      )}

      <ErrorText>{error}</ErrorText>
      <BigButton
        label={busy ? 'در حال ذخیره…' : 'ذخیره'}
        onPress={busy ? () => {} : save}
        testID="bike-save"
      />
      {bike && (
        <BigButton variant="secondary" label="حذف از گاراژ" onPress={remove} testID="bike-delete" />
      )}
    </Screen>
  );
}

/** «BMW R 1250 GS» stays in one piece, at the right edge */
const LTR = { writingDirection: 'ltr', textAlign: 'right' } as const;
