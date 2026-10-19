import * as Print from 'expo-print';

import { customerTypeCopy, receiptCopy } from '@/lib/receipt-copy';
import { loadPrinter } from '@/storage/printer';
import { formatDisplayDate, formatLkr, formatReading } from '@/lib/format';
import type { PriceLine } from '@/lib/tariff';

/** Pocket thermal paper. Printable layout is sized to this roll. */
export const RECEIPT_PAPER_MM = 58;

export type ReceiptSlipData = {
  preview: boolean;
  billNumber?: string;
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
  otherCharges: number;
  total: number;
  dueDate?: string;
  lines: PriceLine[];
  readerName?: string;
  offlineNote?: string;
};

export async function printReceipt58(slip: ReceiptSlipData) {
  const size = pageSize(slip);
  const printer = await loadPrinter();
  try {
    await Print.printAsync({
      html: receiptHtml(slip, size.heightMm),
      width: size.width,
      height: size.height,
      ...(printer?.url ? { printerUrl: printer.url } : {}),
    });
    return true;
  } catch (error) {
    if (isPrintCancel(error)) return false;
    throw error;
  }
}

function pageSize(slip: ReceiptSlipData) {
  const wrapped = Math.ceil((slip.address.length + slip.customerName.length) / 22);
  const heightMm = 188 + wrapped * 6 + slip.lines.length * 10;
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
  const rows = [
    row(copy.previous.en, copy.previous.ta, formatReading(slip.previousReading)),
    row(copy.newReading.en, copy.newReading.ta, formatReading(slip.currentReading)),
    row(copy.usedUnits.en, copy.usedUnits.ta, formatReading(slip.usedUnits)),
    ...slip.lines.map((line) => row(lineLabel(line), '', formatLkr(lineAmount(line)))),
    row(copy.waterCharges.en, copy.waterCharges.ta, formatLkr(slip.waterCharges)),
    row(copy.otherCharges.en, copy.otherCharges.ta, formatLkr(slip.otherCharges)),
    row(copy.total.en, copy.total.ta, formatLkr(slip.total), true),
  ].join('');

  const due = slip.dueDate
    ? `<p class="center">${escapeHtml(copy.due.en)} ${escapeHtml(formatDisplayDate(slip.dueDate))}<span class="ta">${escapeHtml(copy.due.ta)}</span></p>`
    : '';
  const bill = slip.billNumber
    ? `<p class="center">${escapeHtml(copy.bill.en)} ${escapeHtml(slip.billNumber)}<span class="ta">${escapeHtml(copy.bill.ta)}</span></p>`
    : slip.offlineNote
      ? `<p class="center">${escapeHtml(copy.billAfterSync.en)}<span class="ta">${escapeHtml(copy.billAfterSync.ta)}</span></p>`
      : '';
  const phone = slip.phone ? `<p>${escapeHtml(slip.phone)}</p>` : '';
  const typeCopy = customerTypeCopy(slip.customerType);
  const type = typeCopy ? `<p class="center">${escapeHtml(typeCopy.en)}<span class="ta">${escapeHtml(typeCopy.ta)}</span></p>` : '';
  const reader = slip.readerName
    ? `<p class="center">${escapeHtml(copy.reader.en)} ${escapeHtml(slip.readerName)}<span class="ta">${escapeHtml(copy.reader.ta)}</span></p>`
    : '';
  const note = slip.offlineNote
    ? `<p class="center">${escapeHtml(copy.savedOnPhone.en)}<span class="ta">${escapeHtml(copy.savedOnPhone.ta)}</span></p>`
    : '';
  const issued = slip.issuedAt ? `<p class="center">${escapeHtml(slip.issuedAt)}</p>` : '';
  const banner = slip.preview
    ? `<p class="center banner">${escapeHtml(copy.preview.en)}<span class="ta">${escapeHtml(copy.preview.ta)}</span></p>`
    : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    @page { size: ${RECEIPT_PAPER_MM}mm ${heightMm}mm; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: ${RECEIPT_PAPER_MM}mm; color: #000; background: #fff; }
    body { font-family: "Noto Sans Tamil", "Nirmala UI", "Latha", sans-serif; font-size: 10px; }
    .page { width: ${RECEIPT_PAPER_MM}mm; padding: 3mm; }
    .center { text-align: center; margin: 1px 0; }
    .brand { font-size: 14px; font-weight: 700; letter-spacing: 1px; }
    .banner { font-weight: 700; }
    .rule { border-top: 1px dashed #000; margin: 6px 0; }
    .row { display: flex; justify-content: space-between; align-items: flex-start; gap: 4px; margin-top: 4px; }
    .en { display: block; }
    .ta { display: block; font-size: 9px; }
    .right { text-align: right; white-space: nowrap; }
    .strong { font-size: 12px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="page">
    ${banner}
    <p class="center brand">AQUABILL</p>
    <p class="center">${escapeHtml(copy.waterBill.en)}<span class="ta">${escapeHtml(copy.waterBill.ta)}</span></p>
    <div class="rule"></div>
    ${bill}
    <p class="center">${escapeHtml(copy.reading.en)} ${escapeHtml(formatDisplayDate(slip.readingDate))}<span class="ta">${escapeHtml(copy.reading.ta)}</span></p>
    ${issued}
    <div class="rule"></div>
    <p>${escapeHtml(slip.customerName)}</p>
    <p>${escapeHtml(slip.connectionNumber)}</p>
    <p>${escapeHtml(slip.address)}</p>
    ${phone}
    <p>${escapeHtml(copy.meter.en)} ${escapeHtml(slip.meterNumber)}<span class="ta">${escapeHtml(copy.meter.ta)}</span></p>
    ${type}
    <div class="rule"></div>
    ${rows}
    <div class="rule"></div>
    ${due}
    <p class="center">${escapeHtml(copy.thankYou.en)}<span class="ta">${escapeHtml(copy.thankYou.ta)}</span></p>
    ${reader}
    ${note}
  </div>
</body>
</html>`;
}

function row(en: string, ta: string, value: string, strong = false) {
  const label = `<span class="en">${escapeHtml(en)}</span>${ta ? `<span class="ta">${escapeHtml(ta)}</span>` : ''}`;
  const amount = escapeHtml(value);
  const klass = strong ? 'strong' : '';
  return `<div class="row ${klass}"><span>${label}</span><span class="right">${amount}</span></div>`;
}

function lineLabel(line: PriceLine) {
  if (line.units > 0) return `${formatReading(line.units)} x ${formatReading(line.ratePerUnit)}`;
  return line.name;
}

function lineAmount(line: PriceLine) {
  return line.units > 0 ? line.charge : line.fixedCharge;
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
