import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './app-modal';
import type { AppModal } from './app-modal';
import { cleanupDom, flushAnimationFrames, installAnimationStub, settle } from '../../../test-utils/dom';

describe('app-modal', () => {
  beforeEach(() => {
    cleanupDom();
    vi.useFakeTimers();
    installAnimationStub();
  });

  afterEach(() => {
    cleanupDom();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  function createModalInHost(): { host: HTMLDivElement; modal: AppModal } {
    const host = document.createElement('div');
    host.innerHTML = '<span id="before"></span><app-modal caption="Edit record"><p>Body</p></app-modal><span id="after"></span>';
    document.body.appendChild(host);
    return { host, modal: host.querySelector('app-modal') as AppModal };
  }

  function portalLayers(): HTMLElement[] {
    const portal = document.querySelector('app-modal-portal');
    return Array.from(portal?.shadowRoot?.querySelectorAll<HTMLElement>('.portal-layer') ?? []);
  }

  async function openModal(modal: AppModal): Promise<void> {
    modal.open = true;
    await settle(modal);
    flushAnimationFrames();
    await settle(modal);
  }

  it('keeps the modal in place while closed and moves it to the portal with .is-open on open', async () => {
    const { host, modal } = createModalInHost();
    await settle(modal);

    expect(modal.parentNode).toBe(host);
    expect(modal.shadowRoot?.querySelector('.modal-backdrop')?.classList.contains('is-open')).toBe(false);

    await openModal(modal);

    expect(host.childNodes).toHaveLength(3);
    expect(host.childNodes[1].nodeType).toBe(Node.COMMENT_NODE);
    expect(host.childNodes[1].textContent).toBe('app-modal-anchor');
    expect(modal.parentNode).toBe(document.querySelector('app-modal-portal'));
    expect(modal.getAttribute('slot')).toMatch(/^slot-portal-/);
    expect(portalLayers()).toHaveLength(1);
    expect(modal.shadowRoot?.querySelector('.modal-backdrop')?.classList.contains('is-open')).toBe(true);
    expect(modal.shadowRoot?.querySelector('.modal-title')?.textContent?.trim()).toBe('Edit record');
  });

  it('plays the close transition before scheduleRestoreFromPortal returns the element to its anchor', async () => {
    const { host, modal } = createModalInHost();
    await openModal(modal);

    modal.open = false;
    await settle(modal);

    expect(modal.shadowRoot?.querySelector('.modal-backdrop')?.classList.contains('is-open')).toBe(false);
    expect(modal.parentNode).toBe(document.querySelector('app-modal-portal'));
    expect(modal.getAttribute('slot')).toMatch(/^slot-portal-/);
    expect(portalLayers()[0].classList.contains('is-inactive')).toBe(true);
    expect(document.querySelector('app-modal-portal')?.hasAttribute('active')).toBe(false);

    vi.advanceTimersByTime(179);
    expect(modal.parentNode).toBe(document.querySelector('app-modal-portal'));
    expect(modal.getAttribute('slot')).toMatch(/^slot-portal-/);

    vi.advanceTimersByTime(1);
    await settle(modal);

    expect(portalLayers()).toHaveLength(0);
    expect(modal.parentNode).toBe(host);
    expect(Array.from(host.children).map((el) => el.id)).toEqual(['before', '', 'after']);
    expect(Array.from(host.childNodes).some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false);
  });

  it('cancels a pending restore when reopened during the close animation', async () => {
    const { host, modal } = createModalInHost();
    await openModal(modal);

    modal.open = false;
    await settle(modal);
    vi.advanceTimersByTime(50);

    await openModal(modal);
    vi.advanceTimersByTime(300);
    await settle(modal);

    expect(portalLayers()).toHaveLength(1);
    expect(portalLayers()[0].classList.contains('is-inactive')).toBe(false);
    expect(modal.parentNode).toBe(document.querySelector('app-modal-portal'));
    expect(modal.getAttribute('slot')).toMatch(/^slot-portal-/);
    expect(modal.shadowRoot?.querySelector('.modal-backdrop')?.classList.contains('is-open')).toBe(true);

    modal.open = false;
    await settle(modal);
    vi.advanceTimersByTime(180);
    expect(modal.parentNode).toBe(host);
    expect(portalLayers()).toHaveLength(0);
  });

  it('emits close and restores to the original slot when dismissed via Escape or the close button', async () => {
    const { host, modal } = createModalInHost();
    const onClose = vi.fn();
    modal.addEventListener('close', onClose);
    await openModal(modal);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle(modal);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(modal.open).toBe(false);
    vi.advanceTimersByTime(180);
    expect(modal.parentNode).toBe(host);

    await openModal(modal);
    modal.shadowRoot?.querySelector<HTMLElement>('.close-btn')?.click();
    await settle(modal);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(modal.open).toBe(false);
    vi.advanceTimersByTime(180);
    expect(modal.parentNode).toBe(host);
    expect(portalLayers()).toHaveLength(0);
  });

  it('cleans up the portal layer and anchor comment when disconnected while open', async () => {
    const { host, modal } = createModalInHost();
    await openModal(modal);

    modal.remove();
    await settle(modal);

    expect(portalLayers()).toHaveLength(0);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(false);
    expect(Array.from(host.childNodes).some((node) => node.nodeType === Node.COMMENT_NODE)).toBe(false);
  });
});
