export type ReceiptLabel = { en: string; si: string; ta: string };

export const receiptCopy = {
  waterBill: { en: 'WATER BILL', si: 'ජල බිල්පත', ta: 'நீர் பில்' },
  sectionCustomer: { en: 'CUSTOMER', si: 'පාරිභෝගික', ta: 'வாடிக்கையாளர்' },
  sectionReadings: { en: 'READINGS', si: 'කියවීම්', ta: 'வாசிப்புகள்' },
  sectionCharges: { en: 'CHARGES', si: 'ගාස්තු', ta: 'கட்டணங்கள்' },
  sectionPayment: { en: 'PAYMENT', si: 'ගෙවීම', ta: 'கட்டணம்' },
  sectionNotices: { en: 'NOTICES', si: 'දැනුම්දීම්', ta: 'அறிவிப்புகள்' },
  bill: { en: 'Bill', si: 'බිල්පත', ta: 'பில்' },
  billAfterSync: {
    en: 'Bill number after sync',
    si: 'සමමුහුර්තයෙන් පසු බිල් අංකය',
    ta: 'ஒத்திசைவின் பின் பில் எண்',
  },
  paymentReceipt: {
    en: 'Payment receipt',
    si: 'ගෙවීම් රිසිට්පත',
    ta: 'பணம் செலுத்தல் ரசீது',
  },
  previous: { en: 'Previous reading', si: 'පෙර කියවීම', ta: 'முந்தைய வாசிப்பு' },
  newReading: { en: 'New reading', si: 'නව කියවීම', ta: 'புதிய வாசிப்பு' },
  usedUnits: { en: 'Used units', si: 'භාවිත ඒකක', ta: 'பயன்படுத்திய அலகுகள்' },
  waterCharges: { en: 'Water charges', si: 'ජල ගාස්තු', ta: 'நீர் கட்டணம்' },
  fixedCharge: { en: 'Fixed charge', si: 'ස්ථිර ගාස්තුව', ta: 'நிலையான கட்டணம்' },
  otherCharges: { en: 'Other charges', si: 'වෙනත් ගාස්තු', ta: 'பிற கட்டணங்கள்' },
  periodCharges: { en: 'This month Bill', si: 'මෙම මාසයේ බිල්පත', ta: 'இந்த மாத பில்' },
  outstanding: { en: 'Outstanding', si: 'හිඟ මුදල', ta: 'நிலுவைத் தொகை' },
  /** Wallet still left after outstanding is covered. */
  balanceLeft: { en: 'Balance left', si: 'ඉතිරි ශේෂය', ta: 'மீதித் தொகை' },
  total: { en: 'Total', si: 'මුළු එකතුව', ta: 'மொத்தம்' },
  amountDue: { en: 'Amount due', si: 'ගෙවිය යුතු මුදල', ta: 'செலுத்த வேண்டியது' },
  meterReader: { en: 'Meter reader', si: 'මනු කියවන්නා', ta: 'மீட்டர் வாசிப்பாளர்' },
  projectHotline: { en: 'Hotline', si: '', ta: '' },
  due: { en: 'Due', si: 'ගෙවිය යුතු දිනය', ta: 'செலுத்த வேண்டிய தேதி' },
  saveWater: { en: 'Save water', si: 'ජලය සුරකින්න', ta: 'நீரைச் சேமியுங்கள்' },
  disconnectNotice: {
    en: 'If payment is not made within 14 days, the water supply will be disconnected without notice.',
    si: 'දින 14 ක් ඇතුළත ගෙවීම නොකළහොත් දැනුම්දීමකින් තොරව ජල සැපයුම විසන්ධි කරනු ලැබේ.',
    ta: '14 நாட்களுக்குள் கட்டணம் செலுத்தப்படாவிட்டால், அறிவிப்பின்றி நீர் வழங்கல் துண்டிக்கப்படும்.',
  },
  /** English-only on the slip (no Sinhala/Tamil). */
  meterNumber: { en: 'Meter Number', si: '', ta: '' },
  savedOnPhone: {
    en: 'Saved on this phone. Sent when online.',
    si: 'මෙම දුරකථනයේ සුරකින ලදී. සම්බන්ධ වූ විට යවනු ලැබේ.',
    ta: 'இந்த தொலைபேசியில் சேமிக்கப்பட்டது. இணைப்பு வந்ததும் அனுப்பப்படும்.',
  },
  developedBy: { en: 'Developed by', si: '', ta: '' },
  developerHotline: { en: 'Hotline', si: '', ta: '' },
} as const satisfies Record<string, ReceiptLabel>;

export const billIssuer = {
  name: 'Dunsinane Community Water Supply Unit',
  scheme: '(Scheme – A)',
  address: 'Dunsinane Estate, Pundaluoya',
  /** Dunsinane water project hotline (field / customer contact). */
  hotline: '076 76 96 404',
} as const;
