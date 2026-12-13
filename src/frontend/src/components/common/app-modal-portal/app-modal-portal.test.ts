import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { html } from 'lit';
import './app-modal-portal';
import { getModalPortal, portalManager, type PortalHandle } from './app-modal-portal';
import { cleanupDom, settle } from '../../../test-utils/dom';

function layers(): HTMLElement[] {
  const portal = document.querySelector('app-modal-portal');
  return Array.from(portal?.shadowRoot?.querySelectorAll<HTMLElement>('.portal-layer') ?? []);
}

describe('app-modal-portal', () => {
  beforeEach(() => {
    cleanupDom();
  });

  afterEach(() => {
    cleanupDom();
    vi.unstubAllGlobals();
  });

  it('mounts templates in stack order with modal/popup layers and updates them in place', async () => {
    const first = portalManager.mountTemplate({
      kind: 'modal',
      template: html`<p class="content">First</p>`,
    });
    const second = portalManager.mountTemplate({
      kind: 'popup',
      template: html`<p class="content">Second</p>`,
    });
    const portal = getModalPortal();
    await settle(portal);

    const stack = layers();
    expect(stack).toHaveLength(2);
    expect(stack[0].dataset.kind).toBe('modal');
    expect(stack[1].dataset.kind).toBe('popup');
    expect(stack[0].style.zIndex).toBe('9000');
    expect(stack[1].style.zIndex).toBe('9020');
    expect(portal.hasAttribute('active')).toBe(true);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(true);

    const shadowHost = stack[0].querySelector<HTMLElement>('.portal-shadow-host')!;
    expect(shadowHost.shadowRoot?.querySelector('.content')?.textContent).toBe('First');

    first.update(html`<p class="content">Updated</p>`);
    expect(shadowHost.shadowRoot?.querySelector('.content')?.textContent).toBe('Updated');

    second.close();
    first.close();
    expect(layers()).toHaveLength(0);
    expect(portal.hasAttribute('active')).toBe(false);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(false);
  });

  it('cascades is-inactive without dropping active state while any layer is active', async () => {
    const bottom = portalManager.mountTemplate({ kind: 'modal', template: html`<div>bottom</div>` });
    const top = portalManager.mountTemplate({ kind: 'popup', template: html`<div>top</div>` });
    await settle(getModalPortal());

    const [bottomEl, topEl] = layers();
    top.setActive(false);
    expect(topEl.classList.contains('is-inactive')).toBe(true);
    expect(bottomEl.classList.contains('is-inactive')).toBe(false);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(true);

    bottom.setActive(false);
    expect(bottomEl.classList.contains('is-inactive')).toBe(true);
    expect(getModalPortal().hasAttribute('active')).toBe(false);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(false);

    top.setActive(true);
    expect(topEl.classList.contains('is-inactive')).toBe(false);
    expect(bottomEl.classList.contains('is-inactive')).toBe(true);
    expect(document.documentElement.classList.contains('has-open-portal')).toBe(true);

    bottom.close();
    top.close();
  });

  it('closes only the top active layer on Escape, skipping inactive layers and code-editor origins', async () => {
    const closed: string[] = [];
    let topHandle: PortalHandle;
    const bottom = portalManager.mountTemplate({
      kind: 'modal',
      template: html`<div>bottom</div>`,
      onClose: () => {
        closed.push('bottom');
        bottom.close();
      },
    });
    topHandle = portalManager.mountTemplate({
      kind: 'popup',
      template: html`<div>top</div>`,
      onClose: () => {
        closed.push('top');
        topHandle.close();
      },
    });
    await settle(getModalPortal());

    const pressEscape = (target: EventTarget = window) => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true });
      target.dispatchEvent(event);
      return event;
    };

    topHandle.setActive(false);
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(closed).toEqual(['bottom']);
    expect(layers()).toHaveLength(1);

    topHandle.setActive(true);
    expect(pressEscape().defaultPrevented).toBe(true);
    expect(closed).toEqual(['bottom', 'top']);
    expect(layers()).toHaveLength(0);

    expect(pressEscape().defaultPrevented).toBe(false);

    const editorWidgets = document.createElement('div');
    editorWidgets.setAttribute('data-code-editor-widgets', '');
    const editorButton = document.createElement('button');
    editorWidgets.appendChild(editorButton);
    document.body.appendChild(editorWidgets);
    const guarded = portalManager.mountTemplate({ kind: 'popup', template: html`<div>guarded</div>`, onClose: () => closed.push('guarded') });
    await settle(getModalPortal());

    pressEscape(editorButton);
    expect(closed).toEqual(['bottom', 'top']);
    guarded.close();
  });

  it('closes on backdrop pointerdown only for the active layer with closeOnBackdrop', async () => {
    const onBottomClose = vi.fn();
    const onTopClose = vi.fn();
    const bottom = portalManager.mountTemplate({
      kind: 'modal',
      template: html`<div>bottom</div>`,
      closeOnBackdrop: true,
      onClose: onBottomClose,
    });
    const top = portalManager.mountTemplate({
      kind: 'popup',
      template: html`<div>top</div>`,
      closeOnBackdrop: true,
      onClose: onTopClose,
    });
    await settle(getModalPortal());

    const [bottomEl, topEl] = layers();
    top.setActive(false);
    bottomEl.querySelector('.portal-backdrop')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    topEl.querySelector('.portal-backdrop')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
    expect(onBottomClose).toHaveBeenCalledTimes(1);
    expect(onTopClose).not.toHaveBeenCalled();

    bottom.close();
    top.close();
  });

  it('mounts light-DOM and shadow-DOM elements and unmounts them cleanly', async () => {
    const lightEl = document.createElement('section');
    lightEl.textContent = 'light content';
    document.body.appendChild(lightEl);

    const lightHandle = portalManager.mountElement({ kind: 'modal', element: lightEl });
    const portal = getModalPortal();
    await settle(portal);

    expect(lightEl.parentNode).toBe(portal);
    expect(lightEl.getAttribute('slot')).toBe(`slot-${lightHandle.id}`);
    expect(portal.shadowRoot?.querySelector(`slot[name="slot-${lightHandle.id}"]`)).not.toBeNull();

    lightHandle.close();
    expect(lightEl.hasAttribute('slot')).toBe(false);
    expect(lightEl.parentNode).toBeNull();
    expect(layers()).toHaveLength(0);

    const shadowOrigin = document.createElement('div');
    const originShadow = shadowOrigin.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = '.inner { color: red; }';
    const nested = document.createElement('article');
    nested.className = 'inner';
    nested.textContent = 'shadow content';
    originShadow.append(style, nested);
    document.body.appendChild(shadowOrigin);

    const shadowHandle = portalManager.mountElement({ kind: 'popup', element: nested });
    await settle(portal);

    const host = layers()[0].querySelector<HTMLElement>('.portal-shadow-host')!;
    expect(nested.parentNode).toBe(host.shadowRoot);
    expect(host.shadowRoot?.querySelector('style')?.textContent).toContain('.inner');

    shadowHandle.close();
    expect(nested.parentNode).toBeNull();
    expect(layers()).toHaveLength(0);
  });

  it('removes the window keydown listener when the portal disconnects', async () => {
    const onClose = vi.fn();
    const handle = portalManager.mountTemplate({ kind: 'modal', template: html`<div>x</div>`, onClose });
    await settle(getModalPortal());

    cleanupDom();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(onClose).not.toHaveBeenCalled();
    handle.close();
  });
});
