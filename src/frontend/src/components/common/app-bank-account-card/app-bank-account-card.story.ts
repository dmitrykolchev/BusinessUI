import { html } from 'lit';
import { ComponentStoryMeta } from '../../../types/storybook';
import { BankRequisite } from '../../../types';
import './app-bank-account-card';

const DEFAULT_ACCOUNT: BankRequisite = {
  id: 'card-ba-1',
  bankName: 'Северный Банк',
  currency: 'RUB',
  accountNumber: '40802810500000012345',
  bik: '044472626',
  corrAccount: '30100810500000000626',
  bankAddress: '129090, Москва, ул. Талалихина, 27',
  comment: 'Основный расчётный счёт по договорам поставки',
  isDefault: true,
};

const SWIFT_ACCOUNT: BankRequisite = {
  id: 'card-ba-2',
  bankName: 'Bank of America',
  currency: 'USD',
  accountNumber: 'US5544001234567890123400',
  swift: 'BOFAUS3NXXX',
  iban: 'US5544001234567890123400',
};

export const meta: ComponentStoryMeta = {
  title: 'Common/BankAccountCard',
  component: 'app-bank-account-card',
  description:
    'Canonical bank requisites card: currency tag with per-currency color, bank name, default badge, requisites grid (account number, BIK, corr. account, SWIFT, IBAN, bank address) and an optional comment. Copy-to-clipboard lives inside the card; set default / edit / delete are delegated to the consumer as events.',
  category: 'Common',
  propsDoc: {
    account: 'BankRequisite record (null renders nothing)',
    editable: 'Enables set default / edit / delete action buttons',
    compact: 'Compact surface and tighter padding used inside modal forms',
  },
  eventsDoc: {
    'set-primary': {
      detail: '{ account: BankRequisite }',
      description: 'Fires when the Set Default action button is clicked',
    },
    'edit-account': {
      detail: '{ account: BankRequisite }',
      description: 'Fires when the Edit action button is clicked',
    },
    'delete-account': {
      detail: '{ account: BankRequisite }',
      description: 'Fires when the Delete action button is clicked',
    },
  },
  typesDoc: [
    {
      name: 'BankRequisite',
      description: 'bank account record bound to the card via .account',
      fields: {
        id: 'unique record id (required)',
        bankName: 'bank name shown in the card head (required)',
        currency: 'BankCurrency union RUB | USD | EUR | CNY | GBP | KZT | AED (required); drives the currency tag color',
        accountNumber: 'account number, primary mono field (required)',
        bik: 'BIK code, mono field',
        corrAccount: 'correspondent account, mono field',
        swift: 'SWIFT code, mono field',
        iban: 'IBAN, mono field',
        bankAddress: 'bank address, full-span text field',
        comment: 'free-text note shown under the dashed divider',
        isDefault: 'default account: success badge and accent border; hides the Set Default action',
      },
    },
  ],
  stories: [
    {
      name: 'Editable Card',
      description: 'Default account with copy, set default, edit and delete actions',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-bank-account-card editable .account="${DEFAULT_ACCOUNT}"></app-bank-account-card>
        </div>`,
    },
    {
      name: 'Read-only Card',
      description: 'Foreign-currency account without action buttons',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-bank-account-card .account="${SWIFT_ACCOUNT}"></app-bank-account-card>
        </div>`,
    },
    {
      name: 'Compact Card',
      description: 'Compact surface variant used inside the company and counterparty form modals',
      render: () =>
        html`<div style="max-width: 420px;">
          <app-bank-account-card compact editable .account="${SWIFT_ACCOUNT}"></app-bank-account-card>
        </div>`,
    },
  ],
};

export default meta;
