import { COLLAB_ACTIONS } from '@open-pencil/collab'

import { stampAwareness } from './awareness'
import type { RelayPeer } from './connection'
import { updatesDocument, type Room, type RoomContent } from './room'

type Message = [Room, RoomContent | null, RelayPeer, string, string | null, Uint8Array]

/** Preserve per-room document order; presence and control messages need no disk round trip. */
export function createRoomMessageQueue(
  process: (...message: Message) => Promise<void>,
  failed: (error: unknown, room: Room) => void
) {
  const pending = new WeakMap<Room, Promise<void>>()
  return {
    handle(...message: Message) {
      const [room, , , namespace] = message
      const document = updatesDocument(namespace) || namespace === COLLAB_ACTIONS.syncStep1
      if (!document) {
        void process(...message).catch((error) => failed(error, room))
        return
      }
      const next = (pending.get(room) ?? Promise.resolve())
        .then(() => process(...message))
        .catch((error) => failed(error, room))
      pending.set(room, next)
    },
    drain: (room: Room) => pending.get(room) ?? Promise.resolve()
  }
}

/** Strip forged identities and remember which presence clients belong to this peer. */
export function peerAwareness(
  room: Room,
  peer: RelayPeer,
  payload: Uint8Array,
  remember: (peer: RelayPeer) => void
) {
  const stamped = stampAwareness(payload, peer.authorization, (clientId) =>
    [...room.peers.values()].some((other) => other !== peer && other.presenceClients.has(clientId))
  )
  const count = peer.presenceClients.size
  for (const clientId of stamped.claimed) peer.presenceClients.add(clientId)
  if (peer.presenceClients.size !== count) remember(peer)
  return stamped.update
}

/** Only the relay announces history/comments; a viewer sends presence and state requests. */
export function peerMaySend(peer: RelayPeer, namespace: string) {
  if (namespace === COLLAB_ACTIONS.versions || namespace === COLLAB_ACTIONS.comments) return false
  return (
    peer.authorization.permission !== 'view' ||
    namespace === COLLAB_ACTIONS.syncStep1 ||
    namespace === COLLAB_ACTIONS.awareness
  )
}
