import { useWindowDimensions, StyleSheet, Text, View } from 'react-native';

import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import { customerTypeCopy, receiptCopy } from '@/lib/receipt-copy';
import { RECEIPT_PAPER_MM, type ReceiptSlipData } from '@/lib/receipt-slip';
import type { PriceLine } from '@/lib/tariff';

const PAPER_DP = (RECEIPT_PAPER_MM / 25.4) * 160;

export function ReceiptSlip({ slip }: { slip: ReceiptSlipData }) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(PAPER_DP, screenWidth - 36);
  const copy = receiptCopy;
  const typeCopy = customerTypeCopy(slip.customerType);

  return (
    <View style={styles.wrap}>
      <Text style={styles.caption}>{RECEIPT_PAPER_MM}mm bill</Text>
      <View accessibilityLabel={`${RECEIPT_PAPER_MM} millimetre water bill, total ${formatLkr(slip.total)}`} style={[styles.paper, { width }]}>
        {slip.preview ? <Bilingual center en={copy.preview.en} ta={copy.preview.ta} strong /> : null}
        <Text style={styles.brand}>AQUABILL</Text>
        <Bilingual center en={copy.waterBill.en} ta={copy.waterBill.ta} />
        <Rule />
        {slip.billNumber ? <Bilingual center en={`${copy.bill.en} ${slip.billNumber}`} ta={copy.bill.ta} /> : null}
        {!slip.billNumber && slip.offlineNote ? <Bilingual center en={copy.billAfterSync.en} ta={copy.billAfterSync.ta} /> : null}
        <Bilingual center en={`${copy.reading.en} ${formatDisplayDate(slip.readingDate)}`} ta={copy.reading.ta} />
        {slip.issuedAt ? <Text style={styles.center}>{slip.issuedAt}</Text> : null}
        <Rule />
        <Text style={styles.left}>{slip.customerName}</Text>
        <Text style={styles.left}>{slip.connectionNumber}</Text>
        <Text style={styles.left}>{slip.address}</Text>
        {slip.phone ? <Text style={styles.left}>{slip.phone}</Text> : null}
        <Bilingual en={`${copy.meter.en} ${slip.meterNumber}`} ta={copy.meter.ta} />
        {typeCopy ? <Bilingual center en={typeCopy.en} ta={typeCopy.ta} /> : null}
        <Rule />
        <SlipRow en={copy.previous.en} ta={copy.previous.ta} value={formatReading(slip.previousReading)} />
        <SlipRow en={copy.newReading.en} ta={copy.newReading.ta} value={formatReading(slip.currentReading)} />
        <SlipRow en={copy.usedUnits.en} ta={copy.usedUnits.ta} value={formatReading(slip.usedUnits)} />
        {slip.lines.map((line) => (
          <SlipRow key={`${line.name}-${line.ratePerUnit}-${line.units}`} en={lineLabel(line)} ta="" value={formatLkr(lineAmount(line))} />
        ))}
        <SlipRow en={copy.waterCharges.en} ta={copy.waterCharges.ta} value={formatLkr(slip.waterCharges)} />
        <SlipRow en={copy.otherCharges.en} ta={copy.otherCharges.ta} value={formatLkr(slip.otherCharges)} />
        <SlipRow en={copy.total.en} ta={copy.total.ta} value={formatLkr(slip.total)} strong />
        <Rule />
        {slip.dueDate ? <Bilingual center en={`${copy.due.en} ${formatDisplayDate(slip.dueDate)}`} ta={copy.due.ta} /> : null}
        <Bilingual center en={copy.thankYou.en} ta={copy.thankYou.ta} />
        {slip.readerName ? <Bilingual center en={`${copy.reader.en} ${slip.readerName}`} ta={copy.reader.ta} /> : null}
        {slip.offlineNote ? <Bilingual center en={copy.savedOnPhone.en} ta={copy.savedOnPhone.ta} /> : null}
      </View>
    </View>
  );
}

function Rule() {
  return <Text style={styles.rule}>--------------------------------</Text>;
}

function Bilingual({ en, ta, center, strong }: { en: string; ta: string; center?: boolean; strong?: boolean }) {
  return (
    <View style={center ? styles.centerBlock : styles.leftBlock}>
      <Text style={[styles.english, center && styles.centerText, strong && styles.strong]}>{en}</Text>
      <Text style={[styles.tamil, center && styles.centerText]}>{ta}</Text>
    </View>
  );
}

function SlipRow({ en, ta, value, strong }: { en: string; ta: string; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowLabel}>
        <Text style={[styles.english, strong && styles.strong]}>{en}</Text>
        {ta ? <Text style={styles.tamil}>{ta}</Text> : null}
      </View>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

function lineLabel(line: PriceLine) {
  if (line.units > 0) return `${formatReading(line.units)} × ${formatReading(line.ratePerUnit)}`;
  return line.name;
}

function lineAmount(line: PriceLine) {
  return line.units > 0 ? line.charge : line.fixedCharge;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    marginBottom: 14,
  },
  caption: {
    color: '#5C6B73',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  paper: {
    backgroundColor: '#FFFFFF',
    borderColor: '#D5D5D5',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  brand: {
    color: '#000000',
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 1,
    textAlign: 'center',
  },
  centerBlock: {
    marginTop: 2,
  },
  leftBlock: {
    marginTop: 2,
  },
  centerText: {
    textAlign: 'center',
  },
  center: {
    color: '#000000',
    fontSize: 12,
    textAlign: 'center',
  },
  left: {
    color: '#000000',
    fontSize: 12,
    marginTop: 2,
  },
  english: {
    color: '#000000',
    fontSize: 12,
  },
  tamil: {
    color: '#000000',
    fontSize: 11,
    marginTop: 1,
  },
  rule: {
    color: '#000000',
    fontSize: 12,
    marginVertical: 6,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    marginTop: 6,
  },
  rowLabel: {
    flex: 1,
  },
  rowValue: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '700',
  },
  strong: {
    fontSize: 14,
    fontWeight: '700',
  },
});
