import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { CounterpartyContact } from '../../../types';
import './app-contact-card';

const PRIMARY_CONTACT: CounterpartyContact = {
  id: 'card-cnt-1',
  fullName: 'Алексей Крылов',
  position: 'Директор департамента ИТ-платформ',
  department: 'Блок цифровых технологий',
  phone: '+7 (495) 950-10-00',
  additionalPhone: 'доб. 1420',
  email: 'a.krylov@severbank.ru',
  messenger: 'Telegram: @akrylov_sb',
  birthDate: '1983-04-18',
  comment: 'Куратор платформы CORE 3.0, подписывает акты приёмки этапов',
  isPrimary: true,
};

const SECONDARY_CONTACT: CounterpartyContact = {
  id: 'card-cnt-2',
  fullName: 'Ольга Семёнова',
  position: 'Руководитель направления ИБ',
  department: 'Департамент информационной безопасности',
  phone: '+7 (495) 950-10-45',
  email: 'o.semenova@severbank.ru',
  messenger: 'Telegram: @olga_infosec',
  birthDate: '1988-11-03',
};

export const meta: ComponentStoryMeta = {
  title: 'Common/ContactCard',
  component: 'app-contact-card',
  description:
    'Canonical contact person card: avatar with initials, name, primary badge, role line, communication channels (phones, email, messenger, birth date) and an optional comment. Copy-to-clipboard lives inside the card; set-primary / edit / delete are delegated to the consumer as events.',
  category: 'Common',
  propsDoc: {
    contact: 'CounterpartyContact record (null renders nothing)',
    editable: 'Enables set primary / edit / delete action buttons',
    compact: 'Compact surface and tighter padding used inside modal forms',
  },
  eventsDoc: {
    'set-primary': {
      detail: '{ contact: CounterpartyContact }',
      description: 'Fires when the Set Primary action button is clicked',
    },
    'edit-contact': {
      detail: '{ contact: CounterpartyContact }',
      description: 'Fires when the Edit action button is clicked',
    },
    'delete-contact': {
      detail: '{ contact: CounterpartyContact }',
      description: 'Fires when the Delete action button is clicked',
    },
  },
  typesDoc: [
    {
      name: 'CounterpartyContact',
      description: 'contact person record bound to the card via .contact',
      fields: {
        id: 'unique record id (required)',
        fullName: 'full name shown in the card heading (required)',
        position: 'job position, joined with department into the role line',
        department: 'organizational unit, joined with position into the role line',
        phone: 'primary phone, mono field',
        additionalPhone: 'extension or second phone, mono field',
        email: 'e-mail rendered as a mailto link',
        messenger: 'messenger handle (e.g. Telegram: @name)',
        birthDate: 'birth date in YYYY-MM-DD, localized on render',
        comment: 'free-text note shown under the dashed divider',
        isPrimary: 'primary contact: success badge and accent border; hides the Set Primary action',
      },
    },
  ],
  stories: [
    {
      name: 'Editable Card',
      description: 'Primary contact with copy, edit and delete actions',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-contact-card editable .contact="${PRIMARY_CONTACT}"></app-contact-card>
        </div>`,
    },
    {
      name: 'Read-only Card',
      description: 'Secondary contact without action buttons',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-contact-card .contact="${SECONDARY_CONTACT}"></app-contact-card>
        </div>`,
    },
    {
      name: 'Compact Card',
      description: 'Compact surface variant used inside the counterparty form modal',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-contact-card compact editable .contact="${SECONDARY_CONTACT}"></app-contact-card>
        </div>`,
    },
  ],
};

export default meta;
