import { Redirect, useFocusEffect } from 'expo-router';
import * as Print from 'expo-print';
import { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorText, PrimaryButton, materialCard, readerColors } from '@/components/reader-ui';
import { RECEIPT_PAPER_MM } from '@/lib/receipt-slip';
import { useSession } from '@/state/session';
import { clearPrinter, loadPrinter, savePrinter, type SavedPrinter } from '@/storage/printer';

export default function SettingsScreen() {
  const { status } = useSession();
  const insets = useSafeAreaInsets();
  const [printer, setPrinter] = useState<SavedPrinter | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      loadPrinter().then(setPrinter);
    }, []),
  );

  async function onChoosePrinter() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const selected = await Print.selectPrinterAsync();
      const saved = { name: selected.name, url: selected.url };
      await savePrinter(saved);
      setPrinter(saved);
      setNote(`Connected to ${selected.name}. New bills will use this printer.`);
    } catch (caught) {
      if (!isCancel(caught)) setError(caught instanceof Error ? caught.message : 'Could not choose a printer.');
    } finally {
      setBusy(false);
    }
  }

  async function onTestPrint() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const saved = await loadPrinter();
      await Print.printAsync({
        html: testHtml(),
        width: mmToPx(RECEIPT_PAPER_MM),
        height: mmToPx(48),
        ...(saved?.url ? { printerUrl: saved.url } : {}),
      });
      setNote('The phone print window is open. Choose the 58mm printer there.');
    } catch (caught) {
      if (!isCancel(caught)) setError(caught instanceof Error ? caught.message : 'Could not open the printer.');
    } finally {
      setBusy(false);
    }
  }

  async function onForget() {
    await clearPrinter();
    setPrinter(null);
    setNote('Printer connection cleared.');
    setError(null);
  }

  if (status !== 'signedIn') return <Redirect href="/login" />;

  const ios = Platform.OS === 'ios';

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[materialCard, styles.card]}>
        <Text style={styles.kicker}>Printer connection</Text>
        <Text style={styles.title}>{printer ? printer.name : ios ? 'Not connected' : 'Phone print window'}</Text>
        <Text style={styles.body}>
          Bills print on {RECEIPT_PAPER_MM}mm paper in English and Tamil.
          {ios
            ? ' Choose the printer once, and AquaBill will keep that connection on this iPhone.'
            : ' This phone opens its print window when a bill is issued. Pick the 58mm printer there.'}
        </Text>
        <ErrorText message={error} />
        {note ? <Text style={styles.note}>{note}</Text> : null}
        {ios ? (
          <PrimaryButton label={busy ? 'Opening…' : printer ? 'Change printer' : 'Choose printer'} disabled={busy} onPress={onChoosePrinter} />
        ) : (
          <PrimaryButton label={busy ? 'Opening…' : 'Print a test slip'} disabled={busy} onPress={onTestPrint} />
        )}
        {printer ? (
          <Pressable accessibilityRole="button" onPress={onForget} style={styles.forgetButton}>
            <Text style={styles.forget}>Forget this printer</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

function testHtml() {
  return `<!doctype html><html><body style="font-family:sans-serif;width:${RECEIPT_PAPER_MM}mm;margin:0">
    <p style="text-align:center;font-size:16px;font-weight:700">AQUABILL</p>
    <p style="text-align:center">Printer test</p>
    <p style="text-align:center">${RECEIPT_PAPER_MM}mm paper</p>
    <p style="text-align:center">AquaBill by olexto</p>
  </body></html>`;
}

function mmToPx(mm: number) {
  return Math.round((mm / 25.4) * 72);
}

function isCancel(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancel|did not complete|dismiss/i.test(message);
}

const styles = StyleSheet.create({
  content: {
    padding: 16,
  },
  card: {
    padding: 16,
  },
  kicker: {
    color: readerColors.primary,
    fontSize: 12,
    fontWeight: '500',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  title: {
    color: readerColors.text,
    fontSize: 22,
    fontWeight: '400',
    marginTop: 8,
  },
  body: {
    color: readerColors.muted,
    fontSize: 16,
    lineHeight: 22,
    marginBottom: 16,
    marginTop: 8,
  },
  note: {
    color: readerColors.ok,
    fontWeight: '500',
    marginBottom: 12,
  },
  forgetButton: {
    alignItems: 'center',
    marginTop: 16,
    paddingVertical: 8,
  },
  forget: {
    color: readerColors.danger,
    fontWeight: '500',
  },
});
