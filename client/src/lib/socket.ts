import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '../../../shared/protocol';

export type AppSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/**
 * Same-origin connection (the page and the socket come from the same server).
 * Socket.IO reconnects by itself forever; the delays below keep retries quick on a flaky venue Wi-Fi
 * without hammering the server.
 */
export function createSocket(): AppSocket {
  return io({
    reconnection: true,
    reconnectionDelay: 500,
    reconnectionDelayMax: 4000,
    timeout: 8000,
  });
}

/** Emit with an ack, but give up after `ms` instead of waiting forever on a dead connection. */
export function emitWithTimeout<T>(
  socket: AppSocket,
  ms: number,
  send: (s: AppSocket, ack: (res: T) => void) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    send(socket, (res) => {
      clearTimeout(timer);
      resolve(res);
    });
  });
}
