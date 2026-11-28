import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { BankRequisite } from '../../../types';
import './app-bank-account-form';

const EDIT_ACCOUNT: BankRequisite = {
  id: 'form-ba-1',
  bankName: 'Северный Банк',
  currency: 'RUB',
  accountNumber: '40802810500000012345',
  bik: '044472626',
  corrAccount: '30100810500000000626',
  bankAddress: '129090, Москва, ул. Талалихина, 27',
  comment: 'Основный расчётный счёт по договорам поставки',
  isDefault: true,
};

export const meta: ComponentStoryMeta = {
  title: 'Common/BankAccountForm',
  component: 'app-bank-account-form',
  description:
    'Canonical bank requisites editor form. Bound to a BankRequisite via .account (null = create mode); validation and field state live inside, the saved record is delegated through account-save, cancellation through account-cancel. Collection semantics stay with the parent.',
  category: 'Common',
  propsDoc: {
    account: 'BankRequisite record being edited (null renders the empty create form)',
    compact: 'Tighter padding used inside modal forms',
    defaultNew: 'Initial state of the Default checkbox in create mode',
  },
  eventsDoc: {
    'account-save': {
      detail: '{ account: BankRequisite }',
      description: 'Fires on Save with the validated record (id generated in create mode)',
    },
    'account-cancel': {
      detail: 'none',
      description: 'Fires on Cancel; closing the editor panel is the parent\'s decision',
    },
  },
  typesDoc: [
    {
      name: 'BankRequisite',
      description: 'bank account record bound to the form via .account and emitted by account-save',
      fields: {
        id: 'unique record id (required; generated in create mode)',
        bankName: 'bank name (required, validated on save)',
        currency: 'BankCurrency union RUB | USD | EUR | CNY | GBP | KZT | AED (required); select with full currency names',
        accountNumber: 'account number (required, validated on save)',
        bik: 'BIK code',
        corrAccount: 'correspondent account',
        swift: 'SWIFT code',
        iban: 'IBAN',
        bankAddress: 'bank address',
        comment: 'free-text note',
        isDefault: 'default account checkbox; merging into the accounts array is the parent\'s job',
      },
    },
  ],
  stories: [
    {
      name: 'Create Form',
      description: 'Empty form for a new bank account (account = null)',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-bank-account-form defaultNew></app-bank-account-form>
        </div>`,
    },
    {
      name: 'Edit Form',
      description: 'Form seeded from an existing BankRequisite record',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-bank-account-form .account="${EDIT_ACCOUNT}"></app-bank-account-form>
        </div>`,
    },
    {
      name: 'Compact Form',
      description: 'Compact variant used inside the company and counterparty form modals',
      render: () =>
        html`<div style="max-width: 640px;">
          <app-bank-account-form compact .account="${EDIT_ACCOUNT}"></app-bank-account-form>
        </div>`,
    },
  ],
};

export default meta;
