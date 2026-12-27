/**
 * Counter / till list shown on the login screen. Static for now; Module 9 (Settings + offline sync)
 * moves this into the `sync_devices` table so the owner can register tills.
 */
export const WORKSTATIONS = [
  { id: 'till-1', name: 'Till #1 • Main Counter' },
  { id: 'till-2', name: 'Till #2 • Parts Counter' },
  { id: 'back-office', name: 'Back Office • Owner / Manager' },
  { id: 'warehouse', name: 'Warehouse • Stock Receiving' },
];
export const WORKSTATION_IDS = WORKSTATIONS.map((w) => w.id);
