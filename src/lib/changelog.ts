export type ChangelogRelease = {
  version: string;
  date: string;
  notes: string[];
};

export const CHANGELOG: ChangelogRelease[] = [
  {
    version: '2.0.31',
    date: '2 Dec 2026',
    notes: [
      'Disconnected customers stay on the home list in red (they are no longer hidden under Missed readings) and show a Disconnected label on the customer screen.',
    ],
  },
  {
    version: '2.0.30',
    date: '2 Dec 2026',
    notes: [
      'Bill print and on-screen preview put short English and Tamil labels on one line (English · Tamil) to use less paper; long notices stay stacked.',
    ],
  },
  {
    version: '2.0.29',
    date: '1 Dec 2026',
    notes: [
      'Billing cycle is now the calendar month, the 1st to the end of each month.',
      'Customers with missed months are listed under Missed readings in the menu, not on the home list. Each customer shows every missed month since their last reading.',
      'A customer with missed months cannot get a new reading this month until the office fixes them and the route is downloaded again. The customer screen lists the missed months.',
      'Customers who have never been read can still be read for the first time.',
      'Home list is faster on phones with long routes.',
      'Divisions on the home list come from the server and update when the route is downloaded.',
      'Missed readings downloads the previous finished month from the server (for example the 265 not read in November). Those customers are listed for the reader and blocked from new readings; only the office web can add the missed ones.',
    ],
  },
  {
    version: '2.0.28',
    date: '27 Nov 2026',
    notes: [
      'Bills and test slips print directly to the saved Bluetooth printer on Android, without the system print window.',
      'Bluetooth permissions are declared so paired printers can be listed and used.',
      'Bill and print show English and Tamil labels. Sinhala is removed from the bill and print.',
      'Printed bill follows the on-screen preview: boxed sections, same order and wording.',
      'Previous readings list shows up to the last 12 readings with a Reprint button on each, including readings taken on other phones.',
    ],
  },
  {
    version: '2.0.27',
    date: '21 Nov 2026',
    notes: [
      'Bill header shows Dunsinane water project Hotline 076 76 96 404.',
      'Meter reader Sinhala label is මනු කියවන්නා.',
      'On-screen bill preview shows the same details as print, sized for reading on the phone.',
    ],
  },
  {
    version: '2.0.26',
    date: '21 Nov 2026',
    notes: [
      'Bill keeps Outstanding with a minus when wallet credit applies; remaining credit after this month’s bill shows as minus Amount due.',
      'Payment section order is Outstanding, This month Bill, then Amount due.',
      'Bill shows the meter reader name and contact number.',
    ],
  },
  {
    version: '2.0.25',
    date: '21 Nov 2026',
    notes: [
      'Bill shows Balance left / credit handling and meter reader name and contact on the slip.',
    ],
  },
  {
    version: '2.0.24',
    date: '20 Nov 2026',
    notes: [
      'Settings lets you select a paired Bluetooth printer, save it, and use it for bills and test prints.',
    ],
  },
  {
    version: '2.0.23',
    date: '18 Nov 2026',
    notes: [
      'Wallet credit shows under Outstanding as a minus amount on the customer screen and bill.',
      'Bill shows This month Bill, Outstanding, then Amount due (no Wallet applied line).',
      'Bill labels are English, Sinhala, and Tamil in a compact top/bottom layout.',
      'Bill footer shows developer Hotline 074 19 65 192; meter line is Meter Number.',
      'Bill preview and print separate Customer, Readings, Charges, Payment, and Notices in bordered sections.',
    ],
  },
  {
    version: '2.0.22',
    date: '16 Nov 2026',
    notes: [
      'Issuing a bill applies wallet credit to that bill and shows cash still due.',
      'Offline issues estimate the wallet deduction from the downloaded route; upload confirms it on the server.',
      'After issue or upload, the customer wallet balance on the phone is updated.',
    ],
  },
  {
    version: '2.0.21',
    date: '15 Nov 2026',
    notes: [
      'Home can filter today’s route by division from a dropdown.',
      'Meter reading is limited to 5 digits and opens the number pad.',
      'Reader and customer profile photos show when the API provides them.',
      'The side menu footer shows the developer credit.',
    ],
  },
  {
    version: '2.0.20',
    date: '14 Nov 2026',
    notes: [
      'Meter location sits at the bottom of customer detail, with Remove pin when a pin exists and a clear no-pin message when it does not.',
      'Fixed empty GPS fields wrongly showing as GPS pin available.',
    ],
  },
  {
    version: '2.0.19',
    date: '14 Nov 2026',
    notes: [
      'Customer detail can save, clear, and navigate to the meter GPS pin in Google Maps.',
      'Issue bill sends GPS when available so the meter pin is updated with the reading.',
    ],
  },
  {
    version: '2.0.18',
    date: '11 Nov 2026',
    notes: [
      'The bill shows This month Bill, then outstanding, then Total as month bill plus outstanding.',
      'Bill sections are separated with dividers, and customer type is no longer duplicated.',
    ],
  },
  {
    version: '2.0.17',
    date: '11 Nov 2026',
    notes: [
      'Launch splash shows Dunsinane Community Water Supply Unit client branding and olexto developer branding.',
    ],
  },
  {
    version: '2.0.16',
    date: '11 Nov 2026',
    notes: ['The menu item is Download route, matching what the action does.'],
  },
  {
    version: '2.0.15',
    date: '11 Nov 2026',
    notes: [
      'Customer detail shows the current outstanding balance, including overdue when there is any.',
      'The bill receipt shows the outstanding amount in English and Tamil.',
    ],
  },
  {
    version: '2.0.14',
    date: '25 Oct 2026',
    notes: [
      'The bill shows Dunsinane Community Water Supply Unit, Scheme A, and Pundaluoya.',
      'The bill warns, in Sinhala and Tamil, that the supply is disconnected if it is not paid within 14 days.',
      'The bill includes Save water and the hotline 0767696404.',
    ],
  },
  {
    version: '2.0.13',
    date: '25 Oct 2026',
    notes: ['Maintenance shows the developer credit.'],
  },
  {
    version: '2.0.12',
    date: '25 Oct 2026',
    notes: ['Scan is an icon, and the header bar uses a water wave.'],
  },
  {
    version: '2.0.11',
    date: '25 Oct 2026',
    notes: ['A superadmin sees every customer on today’s route. Meter readers still see only their assigned customers.'],
  },
  {
    version: '2.0.10',
    date: '25 Oct 2026',
    notes: ['The installed app stays open. Barcode scanning is included in the release build.'],
  },
  {
    version: '2.0.9',
    date: '25 Oct 2026',
    notes: [
      'When the office turns on maintenance, readings stay on hold and the phone shows that message. Sign-in still works.',
      'A bill shows wallet credit and the cash still due.',
      'Other charges no longer repeat the fixed charge.',
      'Scanning a meter QR asks the server, so a meter can open even when it is not on today’s route.',
    ],
  },
  {
    version: '2.0.8',
    date: '25 Oct 2026',
    notes: ['The opening screen uses the AquaBill mark, the estate name, and a short loading cue.'],
  },
  {
    version: '2.0.7',
    date: '25 Oct 2026',
    notes: [
      'Today’s route shows who is still pending and who is already read this month.',
      'Search can be cleared, and the header shows the connection without a second status above the reader name.',
      'The menu uses the AquaBill logo and lists the current app version.',
      'Settings lists printers paired with the phone, next to the test print.',
      'Receipts show the fixed charge, other charges, and the developer credit.',
    ],
  },
  {
    version: '2.0.0',
    date: '18 Oct 2026',
    notes: [
      'First release of AquaBill for Dunsinane Estate meter readers.',
      'Today’s route can be searched, and a meter QR code opens that customer.',
      'A new reading issues a 58mm bill in English and Tamil.',
      'Readings taken without internet stay on the phone until Upload readings is used.',
      'Update route downloads today’s customers again and keeps readings that are still on the phone.',
      'Update route and Upload readings check the internet first and show a message when it is unavailable.',
      'The last route update and the last reading upload are shown in the menu, with the time in 24-hour form and AM or PM.',
      'One reading is kept for each meter on a calendar day.',
      'The reader is signed out at midnight and signs in again the next day. Saved readings stay on the phone.',
      'Settings stores the phone printer. About shows the developer and the client, Dunsinane Estate.',
    ],
  },
];

export const APP_VERSION = CHANGELOG[0]?.version ?? '2.0.0';

export function versionLabel(version: string) {
  return `v${version}`;
}
