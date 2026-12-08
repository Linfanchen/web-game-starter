import type { RoomConnectionPort } from '@wgs/contracts';

export interface ColyseusAdapterOptions {
  readonly endpoint: string;
  readonly roomName: string;
  readonly options?: Record<string, unknown>;
}

/** Browser-side room connection. Server SDKs and secrets must never be imported here. */
export async function connectColyseusRoom(options: ColyseusAdapterOptions) {
  const { Client } = await import('colyseus.js');
  const client = new Client(options.endpoint);
  const room = await client.joinOrCreate(options.roomName, options.options);

  const connection: RoomConnectionPort & { readonly room: typeof room; readonly id: 'colyseus' } = {
    id: 'colyseus',
    room,
    sessionId: room.sessionId,
    leave(consented = true) {
      return room.leave(consented);
    },
  };
  return connection;
}
