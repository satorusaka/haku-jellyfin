// The smallest WebSocket server that can stand in for Jellyfin's: text both ways, one client.
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { Duplex } from 'node:stream'

export async function startSocket() {
  const received: { MessageType: string; Data?: unknown }[] = []
  const paths: { path: string; authorization?: string }[] = []
  let client: Duplex | undefined
  const server = createServer()
  server.on('upgrade', (request, socket) => {
    client = socket
    paths.push({ path: request.url!, authorization: request.headers.authorization })
    const accept = createHash('sha1').update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`)
    let held = Buffer.alloc(0)
    socket.on('error', () => {})
    socket.on('data', (chunk: Buffer) => {
      held = Buffer.concat([held, chunk])
      // Every message the module sends is under 126 bytes, and masked.
      while (held.length >= 2 && held.length >= 6 + (held[1]! & 127)) {
        const length = held[1]! & 127
        const [opcode, mask, body] = [held[0]! & 15, held.subarray(2, 6), held.subarray(6, 6 + length)]
        if (opcode === 1) received.push(JSON.parse(body.map((byte, index) => byte ^ mask[index % 4]!).toString()))
        held = held.subarray(6 + length)
      }
    })
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  return {
    port: (server.address() as AddressInfo).port, received, paths,
    send(message: object) {
      const body = Buffer.from(JSON.stringify(message))
      client!.write(Buffer.concat([Buffer.from([0x81, 126, body.length >> 8, body.length & 255]), body]))
    },
    async [Symbol.asyncDispose]() {
      client?.destroy()
      server.close()
      await once(server, 'close')
    },
  }
}
