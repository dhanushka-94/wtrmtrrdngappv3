const MESSAGE = 'The meter reader app is in maintenance. Try again later.';

type Listener = (active: boolean) => void;

let active = false;
const listeners = new Set<Listener>();

export function maintenanceMessage() {
  return MESSAGE;
}

export function isMaintenanceActive() {
  return active;
}

export function setMaintenance(next: boolean) {
  if (active === next) return;
  active = next;
  for (const listener of listeners) listener(active);
}

export function subscribeMaintenance(listener: Listener) {
  listener(active);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function noteMaintenanceResponse(
  status: number,
  payload: { message?: string; mobile_app_maintenance?: boolean; data?: { mobile_app_maintenance?: boolean } } | null,
) {
  if (status !== 503 || !payload) return;
  const flagged =
    payload.mobile_app_maintenance === true ||
    payload.data?.mobile_app_maintenance === true ||
    /maintenance/i.test(payload.message ?? '');
  if (flagged) setMaintenance(true);
}
