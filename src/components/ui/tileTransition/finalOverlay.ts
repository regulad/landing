// The main thread's handle on the final overlay: a <canvas> over the page whose drawing
// finalOverlay.worker.ts does through an OffscreenCanvas. It's prepared hidden, then uncovered in
// one frame over the sleight overlay, which it matches pixel for pixel (tileGrid.ts).

import type { Viewport } from "./tileGrid";

export type ToWorker =
  | { type: "init"; canvas: OffscreenCanvas }
  /** Draws `page` (a capture of the viewport) as tiles at rest, answered once it's drawn. */
  | { type: "prepare"; id: number; page: ImageBitmap; viewport: Viewport }
  /** Turns the tiles away, answered once they're gone. */
  | { type: "play"; id: number }
  | { type: "hide" };

export type FromWorker =
  | { type: "ready"; maxTextureSize: number }
  | { type: "done"; id: number }
  | { type: "failed"; message: string };

/** Everything above the 1-minute mark is a renderer that stopped answering. */
const REQUEST_TIMEOUT_MS = 60_000;

export class FinalOverlay {
  static supported(): boolean {
    return typeof OffscreenCanvas !== "undefined" && "transferControlToOffscreen" in HTMLCanvasElement.prototype;
  }

  /** Resolves to the largest texture the renderer takes, in pixels per side. */
  readonly ready: Promise<number>;

  private readonly canvas: HTMLCanvasElement;
  private readonly worker: Worker;
  private nextId = 0;
  private readonly pending = new Map<number, { resolve: () => void; reject: (error: Error) => void }>();
  private failure: Error | null = null;
  private failReady: (error: Error) => void = () => {};

  constructor(container: HTMLElement) {
    this.canvas = document.createElement("canvas");
    this.canvas.className = "absolute left-0 top-0 block";
    this.canvas.hidden = true;
    this.canvas.setAttribute("aria-hidden", "true");
    container.append(this.canvas);
    const offscreen = this.canvas.transferControlToOffscreen();

    this.worker = new Worker(new URL("./finalOverlay.worker.ts", import.meta.url), { type: "module" });
    let resolveReady: (maxTextureSize: number) => void = () => {};
    this.ready = new Promise((resolve, reject) => {
      resolveReady = resolve;
      this.failReady = reject;
    });
    // A renderer that fails before anyone waits on it isn't an unhandled rejection.
    this.ready.catch(() => {});
    this.worker.onmessage = ({ data: message }: MessageEvent<FromWorker>) => {
      switch (message.type) {
        case "ready":
          resolveReady(message.maxTextureSize);
          break;
        case "done":
          this.pending.get(message.id)?.resolve();
          this.pending.delete(message.id);
          break;
        case "failed":
          this.fail(new Error(`final overlay: ${message.message}`));
          break;
      }
    };
    this.worker.onerror = (event) => this.fail(new Error(`final overlay: ${event.message}`));
    this.post({ type: "init", canvas: offscreen }, [offscreen]);
  }

  /** The error that broke the renderer, after which this overlay should be replaced. */
  get failed(): Error | null {
    return this.failure;
  }

  /** Draws `page`, a capture of `viewport`, into the hidden canvas, resolving once it's drawn. */
  async prepare(page: ImageBitmap, viewport: Viewport): Promise<void> {
    const { width, height } = viewport;
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    await this.request({ type: "prepare", id: this.nextId, page, viewport }, [page]);
  }

  /** Shows the prepared tiles, in one frame. */
  uncover(): void {
    this.canvas.hidden = false;
  }

  /** Turns the tiles away, resolving once they're gone and the canvas is hidden again. */
  async play(): Promise<void> {
    try {
      await this.request({ type: "play", id: this.nextId });
    } finally {
      this.canvas.hidden = true;
    }
  }

  hide(): void {
    this.canvas.hidden = true;
    if (!this.failure) this.post({ type: "hide" });
  }

  dispose(): void {
    this.worker.terminate();
    this.canvas.remove();
    this.fail(new Error("final overlay disposed"));
  }

  private post(message: ToWorker, transfer: Transferable[] = []): void {
    this.worker.postMessage(message, transfer);
  }

  private request(message: ToWorker & { id: number }, transfer: Transferable[] = []): Promise<void> {
    if (this.failure) return Promise.reject(this.failure);
    const { id } = message;
    this.nextId++;
    return new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => this.fail(new Error(`final overlay didn't answer ${message.type}`)), REQUEST_TIMEOUT_MS);
      this.pending.set(id, {
        resolve: () => {
          clearTimeout(timeout);
          resolve();
        },
        reject: (error) => {
          clearTimeout(timeout);
          reject(error);
        },
      });
      this.post(message, transfer);
    });
  }

  private fail(error: Error): void {
    this.failure ??= error;
    this.canvas.hidden = true;
    this.failReady(this.failure);
    for (const { reject } of this.pending.values()) reject(this.failure);
    this.pending.clear();
  }
}
