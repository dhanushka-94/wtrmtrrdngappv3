export const receiptCopy = {
  preview: { en: 'PREVIEW', ta: 'முன்னோட்டம்' },
  waterBill: { en: 'WATER BILL', ta: 'நீர் பில்' },
  bill: { en: 'Bill', ta: 'பில்' },
  billAfterSync: { en: 'Bill number after sync', ta: 'ஒத்திசைவின் பின் பில் எண்' },
  reading: { en: 'Reading', ta: 'வாசிப்பு' },
  previous: { en: 'Previous reading', ta: 'முந்தைய வாசிப்பு' },
  newReading: { en: 'New reading', ta: 'புதிய வாசிப்பு' },
  usedUnits: { en: 'Used units', ta: 'பயன்படுத்திய அலகுகள்' },
  waterCharges: { en: 'Water charges', ta: 'நீர் கட்டணம்' },
  fixedCharge: { en: 'Fixed charge', ta: 'நிலையான கட்டணம்' },
  otherCharges: { en: 'Other charges', ta: 'பிற கட்டணங்கள்' },
  total: { en: 'Total', ta: 'மொத்தம்' },
  due: { en: 'Due', ta: 'செலுத்த வேண்டிய தேதி' },
  thankYou: { en: 'Thank you', ta: 'நன்றி' },
  reader: { en: 'Reader', ta: 'வாசிப்பாளர்' },
  meter: { en: 'Meter', ta: 'மீட்டர்' },
  savedOnPhone: {
    en: 'Saved on this phone. Sent when online.',
    ta: 'இந்த தொலைபேசியில் சேமிக்கப்பட்டது. இணைப்பு வந்ததும் அனுப்பப்படும்.',
  },
} as const;

const customerTypes: Record<string, { en: string; ta: string }> = {
  residential: { en: 'Residential', ta: 'குடியிருப்பு' },
  commercial: { en: 'Commercial', ta: 'வணிக' },
  industrial: { en: 'Industrial', ta: 'தொழில்துறை' },
};

export function customerTypeCopy(value: string | undefined) {
  if (!value) return null;
  return customerTypes[value] ?? { en: value, ta: value };
}
