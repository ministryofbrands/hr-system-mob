// Minimal in-process pub/sub used to power real-time (SSE) notifications.
// Instant on a single long-lived `next start` process, but a write on one
// instance is invisible to a listener on another — see the poll fallback
// in app/api/notifications/stream/route.ts, which is what actually
// guarantees delivery on multi-instance/serverless deployments. This bus
// just makes the common same-instance case feel instant.

type Listener = (event: { type: string; data: unknown }) => void;

const globalForEvents = global as unknown as { _nexahrBus?: Map<string, Set<Listener>> };
const bus = globalForEvents._nexahrBus ?? new Map<string, Set<Listener>>();
globalForEvents._nexahrBus = bus;

export function subscribe(userId: string, listener: Listener) {
  if (!bus.has(userId)) bus.set(userId, new Set());
  bus.get(userId)!.add(listener);
  return () => {
    bus.get(userId)?.delete(listener);
  };
}

export function pushEvent(userId: string, event: { type: string; data: unknown }) {
  bus.get(userId)?.forEach((listener) => listener(event));
}

export function broadcastToUsers(userIds: string[], event: { type: string; data: unknown }) {
  for (const uid of userIds) {
    pushEvent(uid, event);
  }
}

export function broadcastAll(event: { type: string; data: unknown }) {
  bus.forEach((listeners) => {
    listeners.forEach((listener) => listener(event));
  });
}
