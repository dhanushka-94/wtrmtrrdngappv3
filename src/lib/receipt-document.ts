import type { PrintLine } from 'connected-printers';

import { DEVELOPER_CREDIT, DEVELOPER_PHONE } from '@/components/developer-credit';
import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import { billIssuer, receiptCopy, type ReceiptLabel } from '@/lib/receipt-copy';
import type { ReceiptSlipData } from '@/lib/receipt-slip';

/**
 * Lines for the direct Bluetooth print. Same sections, order and wording as the on-screen
 * preview (`ReceiptSlip`). The phone draws them as an image, so English and Tamil both print.
 * Short labels put English and Tamil on one line (`English · Tamil`) to save paper. Long notices
 * stay stacked. Sinhala is not included.
 */
export function buildReceiptDocument(slip: ReceiptSlipData): PrintLine[] {
  const copy = receiptCopy;
  const lines: PrintLine[] = [];

  // Header block
  lines.push(centred(billIssuer.name, { bold: true }));
  lines.push(centred(billIssuer.scheme, { bold: true }));
  lines.push(centred(billIssuer.address));
  lines.push(centred(`${copy.projectHotline.en}: ${billIssuer.hotline}`));
  lines.push(...labelled(copy.waterBill, { centred: true }));
  if (slip.billNumber) {
    lines.push(...labelled({ ...copy.bill, en: `${copy.bill.en} ${slip.billNumber}` }, { centred: true }));
  } else if (slip.offlineNote) {
    lines.push(...labelled(copy.billAfterSync, { centred: true }));
  }
  if (slip.paymentReceiptNumber) {
    lines.push(
      ...labelled({ ...copy.paymentReceipt, en: `${copy.paymentReceipt.en} ${slip.paymentReceiptNumber}` }, { centred: true }),
    );
  }
  lines.push(centred(formatDisplayDate(slip.readingDate)));
  if (slip.issuedAt) lines.push(centred(slip.issuedAt));
  lines.push({ rule: true, heavy: true });

  // Customer
  lines.push(
    ...section(copy.sectionCustomer, [
      { t: slip.customerName, b: true },
      { t: slip.connectionNumber },
      { t: slip.address },
      ...(slip.phone ? [{ t: slip.phone }] : []),
      { t: `${copy.meterNumber.en}: ${slip.meterNumber}` },
    ]),
  );

  // Readings
  lines.push(
    ...section(copy.sectionReadings, [
      ...pair(copy.previous, formatReading(slip.previousReading)),
      ...pair(copy.newReading, formatReading(slip.currentReading)),
      ...pair(copy.usedUnits, formatReading(slip.usedUnits)),
    ]),
  );

  // Charges
  lines.push(
    ...section(copy.sectionCharges, [
      ...pair(copy.waterCharges, formatLkr(slip.waterCharges)),
      ...pair(copy.fixedCharge, formatLkr(slip.fixedCharge)),
      ...pair(copy.otherCharges, formatLkr(slip.otherCharges)),
    ]),
  );

  // Payment (heavier border, like the preview)
  lines.push(
    ...section(
      copy.sectionPayment,
      [
        ...(slip.outstanding != null ? pair(copy.outstanding, formatLkr(slip.outstanding)) : []),
        ...pair(copy.periodCharges, formatLkr(slip.periodCharges)),
        ...pair(copy.amountDue, formatLkr(slip.amountDue ?? slip.total), { bold: true }),
        ...(slip.dueDate
          ? labelled({ ...copy.due, en: `${copy.due.en} ${formatDisplayDate(slip.dueDate)}` }, { centred: true })
          : []),
      ],
      { heavy: true },
    ),
  );

  // Notices
  lines.push(
    ...section(copy.sectionNotices, [
      ...labelled(copy.disconnectNotice, { centred: true, small: true }),
      ...labelled(copy.saveWater, { centred: true }),
      ...(slip.offlineNote ? labelled(copy.savedOnPhone, { centred: true }) : []),
    ]),
  );

  // Meter reader
  const readerName = slip.readerName?.trim();
  const readerPhone = slip.readerPhone?.trim();
  if (readerName || readerPhone) {
    lines.push(
      ...section(copy.meterReader, [
        ...(readerName ? [centred(readerName, { bold: true })] : []),
        ...(readerPhone ? [centred(readerPhone)] : []),
      ]),
    );
  }

  // Footer
  lines.push({ rule: true, heavy: true });
  lines.push(centred(copy.developedBy.en));
  lines.push(centred(DEVELOPER_CREDIT));
  lines.push(centred(`${copy.developerHotline.en}: ${DEVELOPER_PHONE}`));
  return lines;
}

/** Short test slip so the printer can be checked before a bill. */
export function buildTestDocument(printerName?: string): PrintLine[] {
  const lines: PrintLine[] = [centred('AQUABILL', { bold: true, big: true }), centred('Printer test')];
  if (printerName) lines.push(centred(`Printer: ${printerName}`));
  lines.push(centred('58mm paper'));
  lines.push(centred('Printed OK', { bold: true }));
  return lines;
}

function centred(text: string, options: { bold?: boolean; big?: boolean } = {}): PrintLine {
  return { t: text, a: 'c', ...(options.bold ? { b: true } : {}), ...(options.big ? { s: 'big' as const } : {}) };
}

/** Bordered section: centred title (English · Tamil), a divider, then the body. */
function section(title: ReceiptLabel, body: PrintLine[], options: { heavy?: boolean } = {}): PrintLine[] {
  return [
    { box: 'start', ...(options.heavy ? { heavy: true } : {}) },
    ...labelled(title, { centred: true, bold: true }),
    { hline: true },
    ...body,
    { box: 'end' },
  ];
}

/** Short bilingual label on one line. Long notices stay English then Tamil underneath. */
function labelled(label: ReceiptLabel, options: { centred?: boolean; bold?: boolean; small?: boolean } = {}): PrintLine[] {
  const align = options.centred ? { a: 'c' as const } : {};
  if (label.ta && shouldStackBilingual(label)) {
    return [
      {
        t: label.en,
        ...align,
        ...(options.bold ? { b: true } : {}),
        ...(options.small ? { s: 'small' as const } : {}),
      },
      { t: label.ta, s: 'small', ...align },
    ];
  }
  return [
    {
      t: bilingualInline(label),
      ...align,
      ...(options.bold ? { b: true } : {}),
      ...(options.small ? { s: 'small' as const } : {}),
    },
  ];
}

/** Label on the left and value on the right; English · Tamil on one line. */
function pair(label: ReceiptLabel, value: string, options: { bold?: boolean } = {}): PrintLine[] {
  return [{ t: bilingualInline(label), r: value, ...(options.bold ? { b: true } : {}) }];
}

function bilingualInline(label: ReceiptLabel) {
  return label.ta ? `${label.en} · ${label.ta}` : label.en;
}

/** Long sentences wrap badly side-by-side on 58mm, so keep them stacked. */
function shouldStackBilingual(label: ReceiptLabel) {
  return label.en.length > 42 || (label.ta?.length ?? 0) > 36;
}
