import {
  MAX_EMERGENCY_CONTACTS,
  normalizeIranMobile,
  toLatinDigits,
  toPersianDigits,
  type Me,
} from '@ride/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { useApi } from '../AppContext';
import { errorFa } from '../errors';
import { useRouter } from 'expo-router';
import { colors, type } from '../theme';
import { BigButton, ErrorText, Field, Screen } from '../ui';

interface ContactDraft {
  name: string;
  phone: string;
}

const toLocal = (e164: string) => toPersianDigits(`0${e164.slice(3)}`);

export function ProfileScreen({ onboarding }: { onboarding: boolean }) {
  const api = useApi();
  const me = useQuery({ queryKey: ['me'], queryFn: () => api.me() });
  return me.data ? (
    <ProfileForm me={me.data} onboarding={onboarding} />
  ) : (
    <Screen title="پروفایل">{null}</Screen>
  );
}

function ProfileForm({ me, onboarding }: { me: Me; onboarding: boolean }) {
  const api = useApi();
  const qc = useQueryClient();
  const router = useRouter();
  const [name, setName] = useState(me.displayName ?? '');
  const [weight, setWeight] = useState(me.weightKg ? toPersianDigits(me.weightKg) : '');
  const [contacts, setContacts] = useState<ContactDraft[]>(
    me.emergencyContacts.length
      ? me.emergencyContacts.map((c) => ({ name: c.name, phone: toLocal(c.phoneE164) }))
      : [{ name: '', phone: '' }],
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const setContact = (i: number, patch: Partial<ContactDraft>) =>
    setContacts((cs) => cs.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const save = async () => {
    const errs: Record<string, string> = {};
    const w = Number(toLatinDigits(weight).replace('٫', '.'));
    if (!weight || !Number.isFinite(w) || w < 30 || w > 250)
      errs.weight = 'وزن را بین ۳۰ تا ۲۵۰ کیلوگرم وارد کن.';
    // keep the on-screen index so errors land under the right row; fully empty rows are ignored
    const normalized = contacts.flatMap((c, i) => {
      if (!c.name.trim() && !c.phone.trim()) return [];
      const phoneE164 = normalizeIranMobile(c.phone);
      if (!c.name.trim()) errs[`name${i}`] = 'نام را وارد کن.';
      if (!phoneE164) errs[`phone${i}`] = 'شماره موبایل معتبر نیست.';
      return [{ name: c.name.trim(), phoneE164: phoneE164 ?? '' }];
    });
    if (normalized.length === 0) errs.contacts = 'حداقل یک همراه اضطراری لازم است.';
    setErrors(errs);
    if (Object.keys(errs).length) return;

    setBusy(true);
    setError(null);
    try {
      const updated = await api.updateMe({
        displayName: name.trim() || null,
        weightKg: w,
        emergencyContacts: normalized,
      });
      qc.setQueryData(['me'], updated);
      if (onboarding) router.replace({ pathname: '/garage', params: { onboarding: '1' } });
      else router.back();
    } catch (e) {
      setError(errorFa(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={onboarding ? 'کمی درباره‌ی خودت' : 'پروفایل'} testID="profile-screen">
      <Field
        label="نام (اختیاری)"
        value={name}
        onChangeText={setName}
        maxLength={40}
        testID="name-input"
      />
      <Field
        label="وزن خودت با لباس موتورسواری (کیلوگرم)"
        value={weight}
        onChangeText={setWeight}
        keyboardType="numeric"
        error={errors.weight}
        testID="weight-input"
      />
      <Text style={[type.body, { color: colors.muted }]}>وزن برای تخمین مصرف بنزین لازم است.</Text>

      <Text style={type.title}>همراه‌های اضطراری</Text>
      <Text style={[type.body, { color: colors.muted }]}>
        دکمه‌ی «کمک» پیامک موقعیتت را برای این‌ها آماده می‌کند. فرستادنش با خودت است.
      </Text>
      <ErrorText>{errors.contacts}</ErrorText>
      {contacts.map((c, i) => (
        <View key={i} style={{ gap: 8 }}>
          <Field
            label={`نام همراه ${toPersianDigits(i + 1)}`}
            value={c.name}
            onChangeText={(v) => setContact(i, { name: v })}
            error={errors[`name${i}`]}
            testID={`contact-name-${i}`}
          />
          <Field
            label={`موبایل همراه ${toPersianDigits(i + 1)}`}
            value={c.phone}
            onChangeText={(v) => setContact(i, { phone: v })}
            keyboardType="phone-pad"
            error={errors[`phone${i}`]}
            testID={`contact-phone-${i}`}
          />
          {contacts.length > 1 && (
            <BigButton
              variant="secondary"
              label="حذف این همراه"
              onPress={() => setContacts((cs) => cs.filter((_, j) => j !== i))}
            />
          )}
        </View>
      ))}
      {contacts.length < MAX_EMERGENCY_CONTACTS && (
        <BigButton
          variant="secondary"
          label="افزودن همراه"
          onPress={() => setContacts((cs) => [...cs, { name: '', phone: '' }])}
          testID="add-contact"
        />
      )}
      <ErrorText>{error}</ErrorText>
      <BigButton
        label={busy ? 'در حال ذخیره…' : onboarding ? 'ادامه' : 'ذخیره'}
        onPress={busy ? () => {} : save}
        testID="profile-save"
      />
      {!onboarding && (
        <BigButton
          variant="secondary"
          label="حذف حساب"
          onPress={() => router.push('/delete-account')}
          testID="open-delete-account"
        />
      )}
    </Screen>
  );
}
