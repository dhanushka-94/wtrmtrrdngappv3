import * as Print from 'expo-print';
import { Platform } from 'react-native';
import { sendDocumentToPrinter } from 'connected-printers';

import { DEVELOPER_CREDIT, DEVELOPER_PHONE } from '@/components/developer-credit';
import { buildReceiptDocument } from '@/lib/receipt-document';
import { billIssuer, receiptCopy, type ReceiptLabel } from '@/lib/receipt-copy';
import { loadPrinter, printerUrlForPrint } from '@/storage/printer';
import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import type { PriceLine } from '@/lib/tariff';

/** Pocket thermal paper. Printable layout is sized to this roll. */
export const RECEIPT_PAPER_MM = 58;

export type ReceiptSlipData = {
  preview: boolean;
  billNumber?: string;
  /** Payment receipt when wallet credit was applied on issue. */
  paymentReceiptNumber?: string;
  readingDate: string;
  issuedAt?: string;
  customerName: string;
  connectionNumber: string;
  address: string;
  phone?: string | null;
  meterNumber: string;
  customerType?: string;
  previousReading: number;
  currentReading: number;
  usedUnits: number;
  waterCharges: number;
  fixedCharge: number;
  otherCharges: number;
  /** Charges for this reading only (before outstanding). */
  periodCharges: number;
  total: number;
  amountDue?: number;
  /** Bills minus wallet; negative = credit shown with a minus. */
  outstanding?: number;
  dueDate?: string;
  lines: PriceLine[];
  readerName?: string;
  readerPhone?: string | null;
  offlineNote?: string;
};

export async function printReceipt58(slip: ReceiptSlipData) {
  const printer = await loadPrinter();
  // Android: send the bill straight to the saved Bluetooth printer.
  if (Platform.OS === 'android' && printer?.address) {
    await sendDocumentToPrinter(printer.address, buildReceiptDocument(slip));
    return true;
  }
  const size = receiptPageSize(slip);
  const printerUrl = printerUrlForPrint(printer);
  try {
    await Print.printAsync({
      html: buildReceiptHtml(slip),
      width: size.width,
      height: size.height,
      ...(printerUrl ? { printerUrl } : {}),
    });
    return true;
  } catch (error) {
    if (isPrintCancel(error)) return false;
    throw error;
  }
}

/** HTML for thermal print (58mm). On-screen preview uses ReceiptSlip with the same details. */
export function buildReceiptHtml(slip: ReceiptSlipData) {
  return receiptHtml(slip, receiptPageSize(slip).heightMm);
}

export function receiptPageSize(slip: ReceiptSlipData) {
  const wrapped = Math.ceil((slip.address.length + slip.customerName.length) / 22);
  const outstandingMm = slip.outstanding != null ? 12 : 0;
  const readerMm = slip.readerName || slip.readerPhone ? 14 : 0;
  // Shorter base height: bilingual labels share one line (English · Tamil).
  const heightMm = 250 + wrapped * 5 + outstandingMm + readerMm;
  return {
    width: mmToPrintPx(RECEIPT_PAPER_MM),
    height: mmToPrintPx(heightMm),
    heightMm,
  };
}

function mmToPrintPx(mm: number) {
  return Math.round((mm / 25.4) * 72);
}

function receiptHtml(slip: ReceiptSlipData, heightMm: number) {
  const copy = receiptCopy;
  const readingRows = [
    row(copy.previous, formatReading(slip.previousReading)),
    row(copy.newReading, formatReading(slip.currentReading)),
    row(copy.usedUnits, formatReading(slip.usedUnits)),
  ].join('');
  const chargeRows = [
    row(copy.waterCharges, formatLkr(slip.waterCharges)),
    row(copy.fixedCharge, formatLkr(slip.fixedCharge)),
    row(copy.otherCharges, formatLkr(slip.otherCharges)),
  ].join('');
  const totalRows = [
    ...(slip.outstanding != null ? [row(copy.outstanding, formatLkr(slip.outstanding))] : []),
    row(copy.periodCharges, formatLkr(slip.periodCharges)),
    row(copy.amountDue, formatLkr(slip.amountDue ?? slip.total), true),
  ].join('');

  const due = slip.dueDate
    ? `<div class="due">${trilingual({ ...copy.due, en: `${copy.due.en} ${formatDisplayDate(slip.dueDate)}` }, true)}</div>`
    : '';
  const bill = slip.billNumber
    ? trilingual({ ...copy.bill, en: `${copy.bill.en} ${slip.billNumber}` }, true)
    : slip.offlineNote
      ? trilingual(copy.billAfterSync, true)
      : '';
  const paymentReceipt = slip.paymentReceiptNumber
    ? trilingual({ ...copy.paymentReceipt, en: `${copy.paymentReceipt.en} ${slip.paymentReceiptNumber}` }, true)
    : '';
  const phone = slip.phone ? `<p class="id">${escapeHtml(slip.phone)}</p>` : '';
  const meter = `<p class="id">${escapeHtml(`${copy.meterNumber.en}: ${slip.meterNumber}`)}</p>`;
  const note = slip.offlineNote ? trilingual(copy.savedOnPhone, true) : '';
  const issued = slip.issuedAt ? `<p class="center date">${escapeHtml(slip.issuedAt)}</p>` : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${RECEIPT_PAPER_MM}mm ${heightMm}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: ${RECEIPT_PAPER_MM}mm; color: #000; background: #fff; }
    body { font-family: "Noto Sans Sinhala", "Nirmala UI", "Noto Sans Tamil", "Latha", sans-serif; font-size: 9px; }
    .page { width: ${RECEIPT_PAPER_MM}mm; padding: 2mm; }
    .center { text-align: center; margin: 0; }
    .issuer { font-size: 10px; font-weight: 700; }
    .scheme { font-weight: 600; }
    .date { font-size: 9px; margin-top: 1px; }
    .id { margin: 0; line-height: 1.25; }
    .name { font-weight: 700; margin: 0; }
    .notice { font-size: 8px; margin-top: 1px; line-height: 1.25; }
    .header {
      border-bottom: 2px solid #000;
      padding-bottom: 4px;
      margin-bottom: 4px;
    }
    .section {
      border: 1px solid #000;
      margin-bottom: 4px;
    }
    .section.pay { border-width: 2px; }
    .section-head {
      border-bottom: 1px solid #000;
      padding: 3px 4px;
      text-align: center;
    }
    .section-title { font-size: 9px; font-weight: 800; letter-spacing: 0.4px; }
    .section-alt { font-size: 8px; font-weight: 600; }
    .section-body { padding: 3px 4px 4px; }
    .due { margin-top: 3px; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 3px; margin-top: 2px; }
    .en { line-height: 1.2; }
    .ta { font-size: 8px; line-height: 1.15; }
    .bilingual { white-space: normal; }
    .sep { font-size: 8px; opacity: 0.7; }
    .right { text-align: right; white-space: nowrap; font-weight: 700; }
    .strong { font-size: 11px; font-weight: 700; }
    .footer {
      border-top: 2px solid #000;
      margin-top: 2px;
      padding-top: 4px;
      text-align: center;
      font-size: 8px;
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="header">
      <p class="center issuer">${escapeHtml(billIssuer.name)}</p>
      <p class="center scheme">${escapeHtml(billIssuer.scheme)}</p>
      <p class="center">${escapeHtml(billIssuer.address)}</p>
      <p class="center">${escapeHtml(`${copy.projectHotline.en}: ${billIssuer.hotline}`)}</p>
      ${trilingual(copy.waterBill, true)}
      ${bill}
      ${paymentReceipt}
      <p class="center date">${escapeHtml(formatDisplayDate(slip.readingDate))}</p>
      ${issued}
    </div>

    ${section(copy.sectionCustomer, `
      <p class="name">${escapeHtml(slip.customerName)}</p>
      <p class="id">${escapeHtml(slip.connectionNumber)}</p>
      <p class="id">${escapeHtml(slip.address)}</p>
      ${phone}
      ${meter}
    `)}

    ${section(copy.sectionReadings, readingRows)}
    ${section(copy.sectionCharges, chargeRows)}
    ${section(copy.sectionPayment, `${totalRows}${due}`, true)}
    ${section(
      copy.sectionNotices,
      `${trilingual(copy.disconnectNotice, true, true)}${trilingual(copy.saveWater, true)}${note}`,
    )}

    ${readerBlock(slip, copy)}

    <div class="footer">
      <p class="center">${escapeHtml(copy.developedBy.en)}</p>
      <p class="center">${escapeHtml(DEVELOPER_CREDIT)}</p>
      <p class="center">${escapeHtml(`${copy.developerHotline.en}: ${DEVELOPER_PHONE}`)}</p>
    </div>
  </div>
</body>
</html>`;
}

function readerBlock(slip: ReceiptSlipData, copy: typeof receiptCopy) {
  const name = slip.readerName?.trim();
  const phone = slip.readerPhone?.trim();
  if (!name && !phone) return '';
  const nameLine = name ? `<p class="center name">${escapeHtml(name)}</p>` : '';
  const phoneLine = phone ? `<p class="center id">${escapeHtml(phone)}</p>` : '';
  return section(copy.meterReader, `${nameLine}${phoneLine}`);
}

function section(title: ReceiptLabel, body: string, emphasize = false) {
  const klass = emphasize ? 'section pay' : 'section';
  return `<div class="${klass}">
    <div class="section-head">
      <span class="section-title bilingual">${bilingualHtml(title)}</span>
    </div>
    <div class="section-body">${body}</div>
  </div>`;
}

function trilingual(label: ReceiptLabel, center: boolean, notice = false) {
  const klass = [center ? 'center' : '', notice ? 'notice' : ''].filter(Boolean).join(' ');
  if (label.ta && shouldStackBilingual(label)) {
    return `<p class="${klass}"><span class="en">${escapeHtml(label.en)}</span><span class="ta">${escapeHtml(label.ta)}</span></p>`;
  }
  return `<p class="${klass}"><span class="en bilingual">${bilingualHtml(label)}</span></p>`;
}

function row(label: ReceiptLabel, value: string, strong = false) {
  const amount = escapeHtml(value);
  const klass = strong ? 'strong' : '';
  return `<div class="row ${klass}"><span class="bilingual">${bilingualHtml(label)}</span><span class="right">${amount}</span></div>`;
}

function bilingualHtml(label: ReceiptLabel) {
  if (!label.ta) return escapeHtml(label.en);
  return `${escapeHtml(label.en)} <span class="sep">·</span> <span class="ta">${escapeHtml(label.ta)}</span>`;
}

function shouldStackBilingual(label: ReceiptLabel) {
  return label.en.length > 42 || (label.ta?.length ?? 0) > 36;
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function isPrintCancel(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel|did not complete|dismiss/i.test(message);
}
