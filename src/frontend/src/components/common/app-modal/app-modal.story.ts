import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import './app-modal';
import '../app-button/app-button';
import { iconAlertTriangle, iconTrash } from '../icons';

/** Story helper: switch the active tab panel inside the closest modal. */
function switchTab(e: Event) {
  const btn = e.currentTarget as HTMLElement;
  const modal = btn.closest('app-modal') as HTMLElement | null;
  if (!modal) return;
  const tab = btn.dataset.tab || '';
  modal.querySelectorAll<HTMLElement>('.tab-panel').forEach((p) => {
    p.hidden = p.dataset.panel !== tab;
  });
}

export const meta: ComponentStoryMeta = {
  title: 'Overlays/Modal',
  component: 'app-modal',
  description:
    'Customizable modal dialog with backdrop blur, customizable sizes, header, and footer actions. The title slot replaces the header caption, the default slot is the modal body, and the footer slot hosts footer buttons.',
  category: 'Overlays',
  slotsDoc: {
    title: 'Custom header content replacing the title text',
    '(default)': 'Modal body content',
    footer: 'Footer area (buttons)',
  },
  childrenDoc: {
    'app-form-grid': 'Form field grid rendered in the modal body',
    'app-button': 'Footer action button placed in the footer slot',
    'app-input': 'Text field child of the modal body',
    'app-select': 'Dropdown select child of the modal body',
    'app-textarea': 'Multiline text field child of the modal body',
  },
  propsDoc: {
    open: 'Opens the modal (rendered through the portal)',
    caption: 'Header caption (custom property — not the HTML title attribute, which would leak native tooltips to every child)',
    size: 'Modal width preset: sm / md / lg',
    hideClose: 'Hides the header close (×) button',
    headerIcon: 'Icon descriptor rendered before the title',
    '--modal-min-width': 'Minimum card width at which the content stays usable (default auto)',
    '--modal-min-height': 'Minimum card height at which work is possible — modals with switchable content set it to the tallest tab, so switching never shrinks the card (default auto)',
    '--modal-height': 'Optimal fixed card height (default auto = content-sized); stable-size modals publish min + height + max together',
    '--modal-max-height': 'Cap beyond which growing the card is pointless — content scrolls inside the body (default 90vh)',
  },
  eventsDoc: {
    close: {
      detail: '—',
      description: 'Fires when the modal is dismissed (backdrop, Esc, close button)',
    },
  },
  stories: [
    {
      name: 'Interactive Demo',
      description: 'Modal trigger and content layout preview',
      render: () => html`
        <div>
          <app-button
            variant="primary"
            @click="${(e: Event) => {
              const modal = (e.target as HTMLElement).nextElementSibling as any;
              if (modal) modal.open = true;
            }}"
          >
            Открыть модальное окно
          </app-button>

          <app-modal caption="Подтверждение действия" size="sm">
            <p style="color: var(--text-secondary, #94a3b8); margin: 0; line-height: 1.5;">
              Это демонстрационное модальное окно с затемнением фона, поддержкой закрытия по клавише Esc и слотами для действий.
            </p>
            <div slot="footer">
              <app-button
                variant="ghost"
                @click="${(e: Event) => {
                  const modal = (e.target as HTMLElement).closest('app-modal') as any;
                  if (modal) modal.open = false;
                }}"
              >
                Отмена
              </app-button>
              <app-button
                variant="primary"
                @click="${(e: Event) => {
                  const modal = (e.target as HTMLElement).closest('app-modal') as any;
                  if (modal) modal.open = false;
                }}"
              >
                Понятно
              </app-button>
            </div>
          </app-modal>
        </div>
      `,
    },
    {
      name: 'Header Icon',
      description: 'Modal header with icon before the title (headerIcon property)',
      render: () => html`
        <div>
          <app-button
            variant="danger"
            @click="${(e: Event) => {
              const modal = (e.target as HTMLElement).nextElementSibling as any;
              if (modal) modal.open = true;
            }}"
          >
            Удалить запись
          </app-button>

          <app-modal size="sm" caption="Удаление задачи" .headerIcon="${iconTrash(18)}">
            <p style="color: var(--text-secondary, #94a3b8); margin: 0; line-height: 1.5;">
              Иконка заголовка задаётся свойством headerIcon и отображается перед текстом title.
            </p>
            <div slot="footer">
              <app-button variant="ghost" @click="${(e: Event) => { const m = (e.target as HTMLElement).closest('app-modal') as any; if (m) m.open = false; }}">Отмена</app-button>
              <app-button variant="danger" @click="${(e: Event) => { const m = (e.target as HTMLElement).closest('app-modal') as any; if (m) m.open = false; }}">Удалить</app-button>
            </div>
          </app-modal>
        </div>
      `,
    },
    {
      name: 'Stable Size for Switchable Content',
      description:
        'Modals with tabs / switchable views publish --modal-min-height (the minimum height at which work is possible — the tallest tab), --modal-height (the optimal fixed height) and --modal-max-height (the cap beyond which growing is pointless): switching tabs swaps content inside the stable card, nothing resizes',
      render: () => html`
        <app-modal
          open
          caption="Tabbed modal"
          size="md"
          style="--modal-min-height: 320px; --modal-height: 360px; --modal-max-height: 70vh;"
        >
          <div style="display: flex; gap: 0.5rem;">
            <app-button variant="primary" size="sm" data-tab="details" @click="${switchTab}">Details</app-button>
            <app-button variant="ghost" size="sm" data-tab="history" @click="${switchTab}">History</app-button>
            <app-button variant="ghost" size="sm" data-tab="files" @click="${switchTab}">Files</app-button>
          </div>
          <div class="tab-panel" data-panel="details">
            <p style="margin: 0; line-height: 1.55;">
              Details tab is the tallest view: the card height is fixed by --modal-height, so opening
              History or Files never shrinks the modal. The body scrolls inside the stable region.
            </p>
            <p style="margin: 0; line-height: 1.55;">
              The min/max hooks clamp the card: content below --modal-min-height keeps the card at the
              minimum usable size, content above --modal-max-height scrolls instead of growing the card.
            </p>
          </div>
          <div class="tab-panel" data-panel="history" hidden>
            <p style="margin: 0; line-height: 1.55;">Short History tab — the card stays the same size.</p>
          </div>
          <div class="tab-panel" data-panel="files" hidden>
            <p style="margin: 0; line-height: 1.55;">Files tab: two lines only, no resize.</p>
          </div>
        </app-modal>
      `,
    },
  ],
};

export default meta;
