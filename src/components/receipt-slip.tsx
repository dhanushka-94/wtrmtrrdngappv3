import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { DEVELOPER_CREDIT, DEVELOPER_PHONE } from '@/components/developer-credit';
import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import { billIssuer, receiptCopy, type ReceiptLabel } from '@/lib/receipt-copy';
import { RECEIPT_PAPER_MM, type ReceiptSlipData } from '@/lib/receipt-slip';

/**
 * On-screen preview: same details/sections as the printed bill, sized to read on the phone
 * (not locked to physical 58mm). Print still uses the thermal HTML layout.
 */
export function ReceiptSlip({ slip }: { slip: ReceiptSlipData }) {
  const { width: screenWidth } = useWindowDimensions();
  const width = Math.min(screenWidth - 36, 420);
  const copy = receiptCopy;

  return (
    <View style={styles.wrap}>
      <Text style={styles.caption}>{RECEIPT_PAPER_MM}mm bill · same details as print</Text>
      <View
        accessibilityLabel={`${RECEIPT_PAPER_MM} millimetre water bill, amount due ${formatLkr(slip.amountDue ?? slip.total)}`}
        style={[styles.paper, { width }]}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.issuer}>{billIssuer.name}</Text>
          <Text style={styles.scheme}>{billIssuer.scheme}</Text>
          <Text style={styles.place}>{billIssuer.address}</Text>
          <Text style={styles.place}>
            {copy.projectHotline.en}: {billIssuer.hotline}
          </Text>
          <Trilingual center label={copy.waterBill} tight />
          {slip.billNumber ? (
            <Trilingual center label={{ ...copy.bill, en: `${copy.bill.en} ${slip.billNumber}` }} tight />
          ) : null}
          {!slip.billNumber && slip.offlineNote ? <Trilingual center label={copy.billAfterSync} tight /> : null}
          {slip.paymentReceiptNumber ? (
            <Trilingual
              center
              tight
              label={{ ...copy.paymentReceipt, en: `${copy.paymentReceipt.en} ${slip.paymentReceiptNumber}` }}
            />
          ) : null}
          <Text style={styles.date}>{formatDisplayDate(slip.readingDate)}</Text>
          {slip.issuedAt ? <Text style={styles.date}>{slip.issuedAt}</Text> : null}
        </View>

        <Section title={copy.sectionCustomer}>
          <Text style={styles.identityName}>{slip.customerName}</Text>
          <Text style={styles.identityLine}>{slip.connectionNumber}</Text>
          <Text style={styles.identityLine}>{slip.address}</Text>
          {slip.phone ? <Text style={styles.identityLine}>{slip.phone}</Text> : null}
          <Text style={styles.identityLine}>
            {copy.meterNumber.en}: {slip.meterNumber}
          </Text>
        </Section>

        <Section title={copy.sectionReadings}>
          <SlipRow label={copy.previous} value={formatReading(slip.previousReading)} />
          <SlipRow label={copy.newReading} value={formatReading(slip.currentReading)} />
          <SlipRow label={copy.usedUnits} value={formatReading(slip.usedUnits)} />
        </Section>

        <Section title={copy.sectionCharges}>
          <SlipRow label={copy.waterCharges} value={formatLkr(slip.waterCharges)} />
          <SlipRow label={copy.fixedCharge} value={formatLkr(slip.fixedCharge)} />
          <SlipRow label={copy.otherCharges} value={formatLkr(slip.otherCharges)} />
        </Section>

        <Section title={copy.sectionPayment} emphasize>
          {slip.outstanding != null ? (
            <SlipRow label={copy.outstanding} value={formatLkr(slip.outstanding)} />
          ) : null}
          <SlipRow label={copy.periodCharges} value={formatLkr(slip.periodCharges)} />
          <SlipRow label={copy.amountDue} value={formatLkr(slip.amountDue ?? slip.total)} strong />
          {slip.dueDate ? (
            <View style={styles.dueWrap}>
              <Trilingual center label={{ ...copy.due, en: `${copy.due.en} ${formatDisplayDate(slip.dueDate)}` }} tight />
            </View>
          ) : null}
        </Section>

        <Section title={copy.sectionNotices}>
          <Trilingual center label={copy.disconnectNotice} notice tight />
          <Trilingual center label={copy.saveWater} tight />
          {slip.offlineNote ? <Trilingual center label={copy.savedOnPhone} tight /> : null}
        </Section>

        {slip.readerName?.trim() || slip.readerPhone?.trim() ? (
          <Section title={copy.meterReader}>
            {slip.readerName?.trim() ? (
              <Text style={[styles.identityName, styles.centerText]}>{slip.readerName.trim()}</Text>
            ) : null}
            {slip.readerPhone?.trim() ? (
              <Text style={[styles.identityLine, styles.centerText]}>{slip.readerPhone.trim()}</Text>
            ) : null}
          </Section>
        ) : null}

        <View style={styles.footerBlock}>
          <Text style={styles.footerLine}>{copy.developedBy.en}</Text>
          <Text style={styles.footerLine}>{DEVELOPER_CREDIT}</Text>
          <Text style={styles.footerLine}>
            {copy.developerHotline.en}: {DEVELOPER_PHONE}
          </Text>
        </View>
      </View>
    </View>
  );
}

function Section({
  title,
  children,
  emphasize,
}: {
  title: ReceiptLabel;
  children: ReactNode;
  emphasize?: boolean;
}) {
  return (
    <View style={[styles.section, emphasize && styles.sectionEmphasize]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{bilingualText(title)}</Text>
      </View>
      <View style={styles.sectionBody}>{children}</View>
    </View>
  );
}

function Trilingual({
  label,
  center,
  strong,
  notice,
  tight,
}: {
  label: ReceiptLabel;
  center?: boolean;
  strong?: boolean;
  notice?: boolean;
  tight?: boolean;
}) {
  const stack = Boolean(label.ta && shouldStackBilingual(label));
  return (
    <View style={[center ? styles.centerBlock : styles.leftBlock, tight && styles.tightBlock]}>
      {stack ? (
        <>
          <Text
            style={[
              notice ? styles.notice : styles.english,
              center && styles.centerText,
              strong && styles.strong,
              tight && styles.tightText,
            ]}>
            {label.en}
          </Text>
          <Text style={[notice ? styles.notice : styles.secondary, center && styles.centerText, tight && styles.tightSecondary]}>
            {label.ta}
          </Text>
        </>
      ) : (
        <Text
          style={[
            notice ? styles.notice : styles.english,
            center && styles.centerText,
            strong && styles.strong,
            tight && styles.tightText,
          ]}>
          {bilingualText(label)}
        </Text>
      )}
    </View>
  );
}

function SlipRow({ label, value, strong }: { label: ReceiptLabel; value: string; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, styles.english, strong && styles.strong]}>{bilingualText(label)}</Text>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

function bilingualText(label: ReceiptLabel) {
  return label.ta ? `${label.en} · ${label.ta}` : label.en;
}

function shouldStackBilingual(label: ReceiptLabel) {
  return label.en.length > 42 || (label.ta?.length ?? 0) > 36;
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    alignSelf: 'stretch',
    marginBottom: 12,
  },
  caption: {
    color: '#5C6B73',
    fontSize: 11,
    fontWeight: '700',
    marginBottom: 6,
  },
  paper: {
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderColor: '#D5D5D5',
    borderWidth: 1,
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  headerBlock: {
    borderBottomColor: '#000000',
    borderBottomWidth: 2,
    paddingBottom: 8,
    marginBottom: 6,
  },
  section: {
    borderColor: '#000000',
    borderWidth: 1,
    marginBottom: 6,
  },
  sectionEmphasize: {
    borderWidth: 2,
  },
  sectionHead: {
    borderBottomColor: '#000000',
    borderBottomWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  sectionTitle: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
  sectionBody: {
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  issuer: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  scheme: {
    color: '#000000',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  place: {
    color: '#000000',
    fontSize: 12,
    marginBottom: 2,
    textAlign: 'center',
  },
  date: {
    color: '#000000',
    fontSize: 12,
    textAlign: 'center',
  },
  identityName: {
    color: '#000000',
    fontSize: 13,
    fontWeight: '700',
  },
  identityLine: {
    color: '#000000',
    fontSize: 12,
    marginTop: 2,
  },
  dueWrap: {
    marginTop: 4,
  },
  notice: {
    color: '#000000',
    fontSize: 11,
    lineHeight: 14,
    textAlign: 'center',
  },
  centerBlock: {
    marginTop: 1,
  },
  leftBlock: {
    marginTop: 1,
  },
  tightBlock: {
    marginTop: 0,
  },
  centerText: {
    textAlign: 'center',
  },
  tightText: {
    lineHeight: 15,
  },
  tightSecondary: {
    lineHeight: 14,
    marginTop: 0,
  },
  english: {
    color: '#000000',
    fontSize: 12,
    lineHeight: 15,
  },
  secondary: {
    color: '#000000',
    fontSize: 11,
    lineHeight: 13,
    marginTop: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'space-between',
    marginTop: 4,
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
    fontSize: 13,
    fontWeight: '700',
  },
  footerBlock: {
    borderTopColor: '#000000',
    borderTopWidth: 2,
    marginTop: 2,
    paddingTop: 6,
  },
  footerLine: {
    color: '#000000',
    fontSize: 11,
    textAlign: 'center',
  },
});
