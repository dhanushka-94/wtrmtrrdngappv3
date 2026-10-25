export type ChangelogRelease = {
  version: string;
  date: string;
  notes: string[];
};

export const CHANGELOG: ChangelogRelease[] = [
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
