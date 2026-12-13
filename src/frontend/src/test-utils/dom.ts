import { vi } from 'vitest';
import type { LitElement } from 'lit';

let rafSeq = 0;
let rafCallbacks = new Map<number, FrameRequestCallback>();

export function installAnimationStub(): void {
  rafSeq = 0;
  rafCallbacks = new Map();
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback): number => {
    const id = ++rafSeq;
    rafCallbacks.set(id, cb);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    rafCallbacks.delete(id);
  });
}

export function flushAnimationFrames(maxRounds = 5): void {
  for (let round = 0; round < maxRounds && rafCallbacks.size > 0; round++) {
    const batch = Array.from(rafCallbacks.values());
    rafCallbacks.clear();
    for (const cb of batch) cb(performance.now());
  }
}

export function pendingAnimationFrames(): number {
  return rafCallbacks.size;
}

export async function settle(...elements: Array<LitElement | null | undefined>): Promise<void> {
  await Promise.resolve();
  for (const el of elements) {
    if (el) await el.updateComplete;
  }
  await Promise.resolve();
}

export function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }
  return active;
}

export function cleanupDom(): void {
  document.body.innerHTML = '';
  document.documentElement.classList.remove('has-open-portal');
}
