/** Form field metadata for the motorcycle catalog (labels in Persian, units explicit). */
export const NUMBER_FIELDS = [
  { name: 'yearFrom', label: 'از سال (میلادی)', step: '1' },
  { name: 'yearTo', label: 'تا سال (خالی = هنوز تولید می‌شود)', step: '1', optional: true },
  { name: 'tankL', label: 'حجم باک (لیتر)', step: '0.1' },
  {
    name: 'reserveFraction',
    label: 'آستانه‌ی هشدار ذخیره (کسر از باک)',
    step: '0.01',
    hint: 'پیش‌فرض ۰٫۱۵ = ۱۵٪',
  },
  { name: 'massKg', label: 'وزن موتور (کیلوگرم)', step: '0.1' },
  { name: 'cdA', label: 'CdA با سوار (متر مربع)', step: '0.01' },
  { name: 'crrAsphalt', label: 'ضریب مقاومت غلتشی — آسفالت', step: '0.001' },
  { name: 'crrUnpaved', label: 'ضریب مقاومت غلتشی — خاکی', step: '0.001' },
  { name: 'etaEngine', label: 'بازده مؤثر موتور', step: '0.01' },
  {
    name: 'etaDrivetrain',
    label: 'بازده انتقال قدرت',
    step: '0.01',
    hint: 'زنجیر ≈ ۰٫۹۰، گاردان ≈ ۰٫۸۸',
  },
  { name: 'auxPowerW', label: 'توان مصرفی جانبی (وات)', step: '1' },
  { name: 'idleLph', label: 'مصرف درجا (لیتر در ساعت)', step: '0.05' },
] as const;

export const CATEGORY_FA = {
  adventure: 'ماجراجویی (ADV)',
  'dual-sport': 'دوکاره',
  touring: 'تورینگ',
  standard: 'استاندارد',
  other: 'سایر',
} as const;
