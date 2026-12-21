import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AudioWorker, { type SinkContext, takeWholeSamples } from './audio-worker'
import { WorkerInCmd, WorkerOutCmd } from './types'
import { Resampler } from './wakeword/resampler'

/** A packet as the server sends it: stream id, sample rate, bit depth and channels, then the audio. */
function packet(bitDepth: number, data: number[]): ArrayBuffer {
  const header = new DataView(new ArrayBuffer(8))
  header.setUint8(0, 1)
  header.setUint8(1, 2)
  header.setInt32(2, 16000, true)
  header.setUint8(6, bitDepth)
  header.setUint8(7, 1)
  const bytes = new Uint8Array(8 + data.length)
  bytes.set(new Uint8Array(header.buffer), 0)
  bytes.set(data, 8)
  return bytes.buffer
}

/** The samples the sink of stream 1-2 has received so far. */
function received(worker: AudioWorker): number[] {
  const sinks = (worker as unknown as { sinkContextStorage: Map<string, SinkContext> }).sinkContextStorage
  return sinks.get('1-2')!.buffersCache.flatMap((samples) => Array.from(samples))
}

/** A worker whose audio runs at the packets' sample rate. */
function sinkWorker(): AudioWorker {
  const worker = new AudioWorker(() => {})
  ;(worker as unknown as { sampleRate: number }).sampleRate = 16000
  return worker
}

describe('AudioWorker sink', () => {
  it('keeps a sample split across packets for the next packet', () => {
    const worker = sinkWorker()
    // 0x4000 and 0xc000 as little-endian int16, the second one split after its first byte
    worker.handleSinkAudioBuffer(packet(16, [0x00, 0x40, 0x00]))
    worker.handleSinkAudioBuffer(packet(16, [0xc0]))
    expect(received(worker)).toEqual([0x4000 / 0x7fff, -0x4000 / 0x8000].map(Math.fround))
  })

  it('decodes a packet of a single audio byte', () => {
    const worker = sinkWorker()
    worker.handleSinkAudioBuffer(packet(16, [0x00]))
    worker.handleSinkAudioBuffer(packet(16, [0x40]))
    expect(received(worker)).toEqual([Math.fround(0x4000 / 0x7fff)])
  })

  it('passes whole samples through without copying them', () => {
    const data = new ArrayBuffer(4)
    expect(takeWholeSamples({ bitDepth: 16, buffersCache: [], streamEnded: false }, data)).toBe(data)
  })

  it('decodes 24-bit samples split across packets', () => {
    const worker = sinkWorker()
    worker.handleSinkAudioBuffer(packet(24, [0x00, 0x00]))
    worker.handleSinkAudioBuffer(packet(24, [0x40, 0x00, 0x00, 0xc0]))
    expect(received(worker)).toEqual([0x400000 / 0x7fffff, -0x400000 / 0x800000].map(Math.fround))
  })
})

/** One second of a 1 kHz tone at 48 kHz, in the 128 sample chunks of an audio worklet. */
function tone(): Float32Array[] {
  const samples = Float32Array.from({ length: 48000 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 1000 * i) / 48000))
  return Array.from({ length: samples.length / 128 }, (_, i) => samples.slice(i * 128, (i + 1) * 128))
}

/** The samples of int16 audio packets. */
function decode(packets: ArrayBuffer[]): number[] {
  return packets.flatMap((packet) => Array.from(new Int16Array(packet, 8), (sample) => (sample < 0 ? sample / 0x8000 : sample / 0x7fff)))
}

/** Records the sockets the worker opens, and lets a test open and close them as the server would. */
class FakeWebSocket {
  static opened: FakeWebSocket[] = []
  readonly CONNECTING = 0
  readonly OPEN = 1
  readonly CLOSING = 2
  readonly CLOSED = 3
  readyState = this.CONNECTING
  readonly sent: unknown[] = []
  private readonly listeners = new Map<string, (ev: unknown) => void>()

  constructor() {
    FakeWebSocket.opened.push(this)
  }

  addEventListener(type: string, listener: (ev: unknown) => void) {
    this.listeners.set(type, listener)
  }

  send(data: unknown) {
    this.sent.push(data)
  }

  close() {
    this.readyState = this.CLOSING
  }

  openFromServer() {
    this.readyState = this.OPEN
    this.listeners.get('open')?.({})
  }

  closeFromServer(code: number) {
    this.readyState = this.CLOSED
    this.listeners.get('close')?.({ code })
  }
}

describe('AudioWorker connection', () => {
  let messages: { cmd: WorkerOutCmd; replaced?: boolean }[]
  let worker: AudioWorker

  const command = async (cmd: WorkerInCmd) => worker.onMainThreadCommand({ origin: '', data: { cmd } } as MessageEvent)

  /** Sends the chunks through a new source port and returns the audio packets the socket got. */
  const stream = async (chunks: Float32Array[]) => {
    const port: { onmessage?: (ev: MessageEvent) => void; start(): void; close(): void } = { start() {}, close() {} }
    await worker.onMainThreadCommand({ origin: '', data: { cmd: WorkerInCmd.SOURCE_PORT, port } } as MessageEvent)
    chunks.forEach((chunk) => port.onmessage!({ data: chunk } as MessageEvent))
    return FakeWebSocket.opened[0].sent.splice(0).filter((data): data is ArrayBuffer => data instanceof ArrayBuffer)
  }

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('WebSocket', FakeWebSocket)
    FakeWebSocket.opened = []
    messages = []
    worker = new AudioWorker((message: { cmd: WorkerOutCmd; replaced?: boolean }) => messages.push(message))
    ;(worker as unknown as { reconnect: boolean }).reconnect = true
    worker.connectWebSocket()
    FakeWebSocket.opened[0].openFromServer()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reconnects after the connection drops', () => {
    FakeWebSocket.opened[0].closeFromServer(1006)
    vi.advanceTimersByTime(5000)
    expect(messages).toContainEqual({ cmd: WorkerOutCmd.OFFLINE, replaced: false })
    expect(FakeWebSocket.opened).toHaveLength(2)
  })

  it('stays offline when a newer connection with the same id replaced it', () => {
    FakeWebSocket.opened[0].closeFromServer(4000)
    vi.advanceTimersByTime(5000)
    expect(messages).toContainEqual({ cmd: WorkerOutCmd.OFFLINE, replaced: true })
    expect(FakeWebSocket.opened).toHaveLength(1)
  })

  it('sends 48 kHz microphone audio at 16 kHz', async () => {
    ;(worker as unknown as { sampleRate: number }).sampleRate = 48000
    const chunks = tone()
    const packets = await stream(chunks)

    expect(new Set(packets.map((packet) => new DataView(packet).getInt32(2, true)))).toEqual(new Set([16000]))
    const resampler = new Resampler(48000)
    const expected = chunks.flatMap((chunk) => Array.from(resampler.process(chunk)))
    const sent = decode(packets)
    expect(sent).toHaveLength(expected.length)
    // int16 is off by less than one step
    expect(Math.max(...sent.map((sample, i) => Math.abs(sample - expected[i])))).toBeLessThanOrEqual(1 / 0x7fff)
  })

  it('starts each stream with a new resampler', async () => {
    ;(worker as unknown as { sampleRate: number }).sampleRate = 48000
    const first = decode(await stream(tone()))
    expect(decode(await stream(tone()))).toEqual(first)
  })

  it('does not open a second connection while connected', async () => {
    await command(WorkerInCmd.RESUME)
    expect(FakeWebSocket.opened).toHaveLength(1)
  })

  it('ignores the close of a connection it gave up after a quick suspend and resume', async () => {
    await command(WorkerInCmd.SUSPEND)
    await command(WorkerInCmd.RESUME)
    expect(FakeWebSocket.opened).toHaveLength(2)
    FakeWebSocket.opened[1].openFromServer()

    FakeWebSocket.opened[0].closeFromServer(4000)
    vi.advanceTimersByTime(5000)
    expect(messages).toEqual([{ cmd: WorkerOutCmd.OFFLINE, replaced: false }])
    expect(FakeWebSocket.opened).toHaveLength(2)

    // the new connection is still the current one, so its drop reconnects
    FakeWebSocket.opened[1].closeFromServer(1006)
    vi.advanceTimersByTime(5000)
    expect(FakeWebSocket.opened).toHaveLength(3)
  })
})
