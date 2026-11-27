import { Redirect, useFocusEffect } from 'expo-router';
import * as Print from 'expo-print';
import { useCallback, useState } from 'react';
import { PermissionsAndroid, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ErrorText, PrimaryButton, materialCard, readerColors } from '@/components/reader-ui';
import { RECEIPT_PAPER_MM } from '@/lib/receipt-slip';
import { useSession } from '@/state/session';
import { listConnectedPrinters, sendDocumentToPrinter, type ConnectedPrinter } from 'connected-printers';
import { buildTestDocument } from '@/lib/receipt-document';
import {
  clearPrinter,
  loadPrinter,
  printerMatchesSaved,
  printerUrlForPrint,
  savePrinter,
  type SavedPrinter,
} from '@/storage/printer';

export default function SettingsScreen() {
  const { status } = useSession();
  const insets = useSafeAreaInsets();
  const [printer, setPrinter] = useState<SavedPrinter | null>(null);
  const [picked, setPicked] = useState<SavedPrinter | null>(null);
  const [devices, setDevices] = useState<ConnectedPrinter[]>([]);
  const [printerNote, setPrinterNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const refreshPrinters = useCallback(async () => {
    const saved = await loadPrinter();
    setPrinter(saved);
    setPicked(saved);
    if (Platform.OS !== 'android') {
      setDevices(saved ? [{ name: saved.name, address: saved.url ?? saved.address ?? '', connected: true }] : []);
      return;
    }
    try {
      const permission = PermissionsAndroid.PERMISSIONS.BLUETOOTH_CONNECT;
      const already = await PermissionsAndroid.check(permission);
      const allowed = already || (await PermissionsAndroid.request(permission)) === PermissionsAndroid.RESULTS.GRANTED;
      if (!allowed) {
        setDevices([]);
        setPrinterNote('Allow Bluetooth access to see printers paired with this phone.');
        return;
      }
      setPrinterNote(null);
      setDevices(await listConnectedPrinters());
    } catch {
      setDevices([]);
      setPrinterNote('Could not read paired printers.');
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshPrinters();
    }, [refreshPrinters]),
  );

  function onPickDevice(device: ConnectedPrinter) {
    setError(null);
    setNote(null);
    setPicked({
      name: device.name,
      address: device.address,
      url: `bt://${device.address}`,
    });
  }

  async function onSavePrinter() {
    if (!picked) {
      setError('Select a printer from the list first.');
      return;
    }
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      await savePrinter(picked);
      setPrinter(picked);
      setNote(`Saved ${picked.name}. Bills and test prints will use this printer.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save this printer.');
    } finally {
      setBusy(false);
    }
  }

  async function onChooseAirPrint() {
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const selected = await Print.selectPrinterAsync();
      const next = { name: selected.name, url: selected.url };
      setPicked(next);
      await savePrinter(next);
      setPrinter(next);
      setNote(`Saved ${selected.name}. New bills will use this printer.`);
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
      const saved = (await loadPrinter()) ?? printer;
      if (Platform.OS === 'android' && saved?.address) {
        await sendDocumentToPrinter(saved.address, buildTestDocument(saved.name));
        setNote(`Test slip sent to ${saved.name}.`);
        return;
      }
      const printerUrl = printerUrlForPrint(saved);
      await Print.printAsync({
        html: testHtml(saved?.name),
        width: mmToPx(RECEIPT_PAPER_MM),
        height: mmToPx(48),
        ...(printerUrl ? { printerUrl } : {}),
      });
      setNote(
        saved
          ? Platform.OS === 'ios'
            ? `Sending test slip to ${saved.name}.`
            : `Print window open. Choose ${saved.name} (your saved printer).`
          : 'The phone print window is open. Choose the 58mm printer there.',
      );
    } catch (caught) {
      if (!isCancel(caught)) setError(caught instanceof Error ? caught.message : 'Could not open the printer.');
    } finally {
      setBusy(false);
    }
  }

  async function onForget() {
    await clearPrinter();
    setPrinter(null);
    setPicked(null);
    setNote('Saved printer cleared.');
    setError(null);
  }

  if (status !== 'signedIn') return <Redirect href="/login" />;

  const ios = Platform.OS === 'ios';
  const canSave = picked != null && !printerMatchesSaved(picked, printer);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}>
      <View style={[materialCard, styles.card]}>
        <Text style={styles.kicker}>Printer connection</Text>
        <Text style={styles.title}>{printer ? printer.name : 'No printer saved'}</Text>
        <Text style={styles.body}>
          Bills print on {RECEIPT_PAPER_MM}mm paper.
          {ios
            ? ' Choose an AirPrint printer, or pick one below, then save it for bills and test prints.'
            : ' Pair the 58mm printer in Bluetooth settings, select it below, then save. Bills and test prints will use the saved printer.'}
        </Text>
        <ErrorText message={error} />
        {note ? <Text style={styles.note}>{note}</Text> : null}

        <Text style={styles.listLabel}>Connected printers</Text>
        {devices.length === 0 ? (
          <Text style={styles.empty}>
            {printerNote ?? 'None connected. Pair the 58mm printer in the phone’s Bluetooth settings, then open Settings again.'}
          </Text>
        ) : (
          devices.map((device) => {
            const selected = printerMatchesSaved(device, picked);
            const saved = printerMatchesSaved(device, printer);
            return (
              <Pressable
                key={`${device.address}-${device.name}`}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => onPickDevice(device)}
                style={[styles.printerRow, selected && styles.printerRowSelected]}
              >
                <View style={[styles.dot, device.connected ? styles.dotOn : styles.dotOff]} />
                <View style={styles.printerCopy}>
                  <Text style={styles.printerName}>{device.name}</Text>
                  <Text style={styles.printerState}>
                    {device.connected ? 'Connected' : 'Paired'}
                    {saved ? ' · Saved' : selected ? ' · Selected' : ''}
                  </Text>
                </View>
                <Text style={[styles.pickMark, selected && styles.pickMarkOn]}>{selected ? '✓' : ''}</Text>
              </Pressable>
            );
          })
        )}

        <View style={styles.actions}>
          <PrimaryButton
            label={busy ? 'Saving…' : printer && !canSave ? 'Printer saved' : 'Save selected printer'}
            disabled={busy || !canSave}
            onPress={onSavePrinter}
          />
          {ios ? (
            <PrimaryButton
              label={busy ? 'Opening…' : 'Choose AirPrint printer'}
              disabled={busy}
              onPress={onChooseAirPrint}
            />
          ) : null}
          <PrimaryButton
            label={busy ? 'Opening…' : 'Print a test slip'}
            disabled={busy}
            onPress={onTestPrint}
          />
        </View>

        {printer ? (
          <Pressable accessibilityRole="button" onPress={onForget} style={styles.forgetButton}>
            <Text style={styles.forget}>Forget saved printer</Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

function testHtml(printerName?: string) {
  const line = printerName ? `<p style="text-align:center">Printer: ${escapeHtml(printerName)}</p>` : '';
  return `<!doctype html><html><body style="font-family:sans-serif;width:${RECEIPT_PAPER_MM}mm;margin:0">
    <p style="text-align:center;font-size:16px;font-weight:700">AQUABILL</p>
    <p style="text-align:center">Printer test</p>
    ${line}
    <p style="text-align:center">${RECEIPT_PAPER_MM}mm paper</p>
    <p style="text-align:center">AquaBill by olexto</p>
  </body></html>`;
}

function escapeHtml(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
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
  listLabel: {
    color: readerColors.text,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  empty: {
    color: readerColors.muted,
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 16,
  },
  printerRow: {
    alignItems: 'center',
    borderColor: readerColors.line,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  printerRowSelected: {
    backgroundColor: readerColors.primaryContainer,
    borderColor: readerColors.primary,
  },
  dot: {
    borderRadius: 5,
    height: 10,
    width: 10,
  },
  dotOn: {
    backgroundColor: readerColors.ok,
  },
  dotOff: {
    backgroundColor: readerColors.muted,
  },
  printerCopy: {
    flex: 1,
  },
  printerName: {
    color: readerColors.text,
    fontSize: 16,
    fontWeight: '500',
  },
  printerState: {
    color: readerColors.muted,
    fontSize: 13,
    marginTop: 1,
  },
  pickMark: {
    color: readerColors.primary,
    fontSize: 18,
    fontWeight: '700',
    minWidth: 20,
    textAlign: 'center',
  },
  pickMarkOn: {
    color: readerColors.primary,
  },
  actions: {
    gap: 10,
    marginTop: 8,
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
