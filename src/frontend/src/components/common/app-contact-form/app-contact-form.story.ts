import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { CounterpartyContact } from '../../../types';
import './app-contact-form';

const EDIT_CONTACT: CounterpartyContact = {
  id: 'form-cnt-1',
  fullName: 'Ирина Волкова',
  position: 'Директор по закупкам',
  department: 'Отдел закупок',
  phone: '+7 495 123-45-67',
  additionalPhone: '+7 903 765-43-21',
  email: 'i.volkova@counterparty.ru',
  messenger: 'tg: @ivolkova',
  birthDate: '1981-06-14',
  comment: 'Основное лицо для согласования договоров',
  isPrimary: true,
};

export const meta: ComponentStoryMeta = {
  title: 'Common/ContactForm',
  component: 'app-contact-form',
  description:
    'Canonical contact person editor form. Bound to a CounterpartyContact via .contact (null = create mode); validation and field state live inside, the saved record is delegated through contact-save, cancellation through contact-cancel. Collection semantics stay with the parent.',
  category: 'Common',
  propsDoc: {
    contact: 'CounterpartyContact record being edited (null renders the empty create form)',
    compact: 'Tighter padding used inside modal forms',
    defaultNew: 'Initial state of the Primary checkbox in create mode',
  },
  eventsDoc: {
    'contact-save': {
      detail: '{ contact: CounterpartyContact }',
      description: 'Fires on Save with the validated record (id generated in create mode)',
    },
    'contact-cancel': {
      detail: 'none',
      description: 'Fires on Cancel; closing the editor panel is the parent\'s decision',
    },
  },
  typesDoc: [
    {
      name: 'CounterpartyContact',
      description: 'contact person record bound to the form via .contact and emitted by contact-save',
      fields: {
        id: 'unique record id (required; generated in create mode)',
        fullName: 'full name (required, validated on save)',
        position: 'role / position string',
        department: 'department string',
        phone: 'primary phone',
        additionalPhone: 'additional phone',
        email: 'email (type=email input)',
        messenger: 'messenger handle',
        birthDate: 'birth date, YYYY-MM-DD (type=date input)',
        comment: 'free-text note',
        isPrimary: 'primary contact checkbox; merging into the contacts array is the parent\'s job',
      },
    },
  ],
  stories: [
    {
      name: 'Create Form',
      description: 'Empty form for a new contact person (contact = null)',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-contact-form defaultNew></app-contact-form>
        </div>`,
    },
    {
      name: 'Edit Form',
      description: 'Form seeded from an existing CounterpartyContact record',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-contact-form .contact="${EDIT_CONTACT}"></app-contact-form>
        </div>`,
    },
    {
      name: 'Compact Form',
      description: 'Compact variant used inside the counterparty form modal',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-contact-form compact .contact="${EDIT_CONTACT}"></app-contact-form>
        </div>`,
    },
  ],
};

export default meta;
