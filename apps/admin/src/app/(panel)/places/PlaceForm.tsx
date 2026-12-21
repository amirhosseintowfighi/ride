'use client';

import type { AdminPlace, PlaceCategory } from '@ride/shared';
import { useActionState } from 'react';
import { Alert, Button, Field, Input, Select } from '@/components/ui';
import type { FormState } from './actions';
import { FUEL_FA, PRICE_FA } from './fields';

interface Props {
  place?: AdminPlace;
  categories: PlaceCategory[];
  action: (state: FormState, form: FormData) => Promise<FormState>;
  deleteAction?: (state: FormState) => Promise<FormState>;
  readOnly: boolean;
}

export function PlaceForm({ place, categories, action, deleteAction, readOnly }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const [delState, delAction, deleting] = useActionState(
    deleteAction ?? (async (s: FormState) => s),
    {},
  );
  const err = (n: string) => state.fieldErrors?.[n];
  // defaults = last submitted values, else the saved place (React resets the form after an action)
  const v = state.values;
  const str = (x: string | number | null | undefined) =>
    x === null || x === undefined ? '' : String(x);
  const d = {
    name: str(v ? v.name : place?.name),
    nameEn: str(v ? v.nameEn : place?.nameEn),
    categoryKey: str(v ? v.categoryKey : place?.categoryKey) || 'fuel',
    priceRange: str(v ? v.priceRange : place?.priceRange),
    lat: str(v ? v.lat : place?.lat),
    lon: str(v ? v.lon : place?.lon),
    phone: str(v ? v.phone : place?.phone),
    openingHours: str(v ? v.openingHours : place?.openingHours),
    address: str(v ? v.address : place?.address),
    testedNote: str(v ? v.testedNote : place?.testedNote),
    fuelTypes: (v ? v.fuelTypes : place?.fuelTypes) ?? [],
    verified: v ? v.verified : (place?.verified ?? false),
    premium: v ? v.premium : (place?.premium ?? false),
  };

  return (
    <div className="space-y-6">
      {(state.error || delState.error) && <Alert>{state.error ?? delState.error}</Alert>}
      {state.ok && <Alert tone="info">{state.ok}</Alert>}
      {readOnly && <Alert tone="info">نقش شما فقط خواندن است.</Alert>}
      <form action={formAction} className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <fieldset disabled={readOnly || pending} className="contents">
          <Field label="نام" htmlFor="name" error={err('name')}>
            <Input id="name" name="name" defaultValue={d.name} required />
          </Field>
          <Field label="نام انگلیسی" htmlFor="nameEn" error={err('nameEn')}>
            <Input id="nameEn" name="nameEn" dir="ltr" defaultValue={d.nameEn} />
          </Field>
          <Field label="دسته" htmlFor="categoryKey" error={err('categoryKey')}>
            <Select id="categoryKey" name="categoryKey" defaultValue={d.categoryKey}>
              {categories.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.nameFa}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="محدوده‌ی قیمت" htmlFor="priceRange" error={err('priceRange')}>
            <Select id="priceRange" name="priceRange" defaultValue={d.priceRange}>
              <option value="">نامشخص</option>
              {[1, 2, 3, 4].map((n) => (
                <option key={n} value={n}>
                  {PRICE_FA[n]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="عرض جغرافیایی (lat)"
            htmlFor="lat"
            error={err('lat')}
            hint="مثلاً ۳۷٫۱۵۳ — داخل محدوده‌ی ایران"
          >
            <Input
              id="lat"
              name="lat"
              dir="ltr"
              inputMode="decimal"
              defaultValue={d.lat}
              required
            />
          </Field>
          <Field label="طول جغرافیایی (lon)" htmlFor="lon" error={err('lon')} hint="مثلاً ۴۸٫۹۸۷">
            <Input
              id="lon"
              name="lon"
              dir="ltr"
              inputMode="decimal"
              defaultValue={d.lon}
              required
            />
          </Field>
          <Field label="تلفن" htmlFor="phone" error={err('phone')}>
            <Input id="phone" name="phone" dir="ltr" defaultValue={d.phone} />
          </Field>
          <Field
            label="ساعت کاری (قالب OSM)"
            htmlFor="openingHours"
            error={err('openingHours')}
            hint="مثلاً Mo-Su 07:00-22:00 یا 24/7"
          >
            <Input id="openingHours" name="openingHours" dir="ltr" defaultValue={d.openingHours} />
          </Field>
          <div className="md:col-span-2">
            <Field label="نشانی" htmlFor="address" error={err('address')}>
              <Input id="address" name="address" defaultValue={d.address} />
            </Field>
          </div>
          <fieldset className="space-y-2 md:col-span-2">
            <legend className="text-sm font-medium">
              سوخت‌های موجود (فقط برای پمپ‌بنزین؛ فقط آنچه خودمان تأیید کرده‌ایم)
            </legend>
            <div className="flex flex-wrap gap-4">
              {Object.entries(FUEL_FA).map(([k, v]) => (
                <label key={k} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="fuelTypes"
                    value={k}
                    defaultChecked={d.fuelTypes.includes(k)}
                  />
                  {v}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="verified" defaultChecked={d.verified} />
            اطلاعات را بررسی کرده‌ایم (تأییدشده)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="premium" defaultChecked={d.premium} />
            پیشنهاد ویژه‌ی رکاب
          </label>
          <div className="md:col-span-2">
            <Field
              label="یادداشت تجربه‌ی خودمان (داخلی؛ برای پیشنهاد ویژه لازم است)"
              htmlFor="testedNote"
              error={err('testedNote')}
              hint="به موتورسوارها نشان داده نمی‌شود"
            >
              <textarea
                id="testedNote"
                name="testedNote"
                rows={3}
                defaultValue={d.testedNote}
                className="w-full rounded-md border border-zinc-300 bg-white p-3 text-sm"
              />
            </Field>
          </div>
          {!readOnly && (
            <div className="md:col-span-2">
              <Button type="submit">{place ? 'ذخیره‌ی تغییرات' : 'افزودن مکان'}</Button>
            </div>
          )}
        </fieldset>
      </form>
      {place && deleteAction && !readOnly && (
        <form action={delAction}>
          <Button variant="danger" type="submit" disabled={deleting}>
            حذف مکان
          </Button>
        </form>
      )}
    </div>
  );
}
