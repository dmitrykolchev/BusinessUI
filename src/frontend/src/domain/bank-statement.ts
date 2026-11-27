import {
  BankCurrency,
  Company,
  Contract,
  Counterparty,
  Invoice,
  InvoicePayment,
  PaymentDirection,
} from '../types';

export type BankStatementFormat = '1c' | 'csv' | 'unknown';

export type ReconciliationMatchStatus =
  | 'exact_match'
  | 'probable_match'
  | 'partial_match'
  | 'duplicate'
  | 'unmatched';

export interface BankStatementLine {
  id: string;
  rowIndex: number;
  documentNumber: string;
  paymentDate: string; // YYYY-MM-DD
  amount: number;
  currency: BankCurrency;
  direction: PaymentDirection;
  payerName: string;
  payerInn: string;
  payerAccount: string;
  recipientName: string;
  recipientInn: string;
  recipientAccount: string;
  purpose: string;
  rawDirectionHint?: PaymentDirection;
}

export interface ReconciliationCandidate {
  line: BankStatementLine;
  selected: boolean;
  matchStatus: ReconciliationMatchStatus;
  confidence: number; // 0..100
  matchedInvoiceId?: string;
  matchedInvoiceNumber?: string;
  invoiceRemainingAmount: number;
  allocateAmount: number;
  companyBankAccountId?: string;
  duplicatePaymentId?: string;
  reasonTags: string[];
}

export interface BankStatementParseResult {
  format: BankStatementFormat;
  fileName?: string;
  accountNumber?: string;
  periodStart?: string;
  periodEnd?: string;
  lines: BankStatementLine[];
  errors: string[];
}

const VALID_CURRENCIES: readonly BankCurrency[] = ['RUB', 'USD', 'EUR', 'CNY', 'GBP', 'KZT', 'AED'];

function normalizeCurrency(raw?: string): BankCurrency {
  const up = (raw || 'RUB').trim().toUpperCase();
  if (up === 'RUR' || up === '810' || up === '643' || up === 'РУБ') return 'RUB';
  if (up === '840' || up === '$') return 'USD';
  if (up === '978' || up === '€') return 'EUR';
  if (VALID_CURRENCIES.includes(up as BankCurrency)) return up as BankCurrency;
  return 'RUB';
}

function normalizeAccountDigits(val?: string): string {
  return (val || '').replace(/\D+/g, '');
}

function normalizeInn(val?: string): string {
  return (val || '').replace(/\D+/g, '');
}

function normalizeDateIso(raw?: string): string {
  const s = (raw || '').trim();
  if (!s) return new Date().toISOString().slice(0, 10);
  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const dmy = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return s.slice(0, 10);
}

function parseAmountNumber(raw?: string): number {
  const cleaned = (raw || '')
    .replace(/[\s\u00a0]/g, '')
    .replace(',', '.')
    .replace(/[^\d.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? Math.abs(n) : 0;
}

export function decodeBankFileBuffer(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('windows-1251').decode(bytes);
    } catch {
      return new TextDecoder('utf-8').decode(bytes);
    }
  }
}

function parse1CClientBank(text: string): BankStatementParseResult {
  const rawLines = text.split(/\r?\n/);
  const lines: BankStatementLine[] = [];
  let accountNumber = '';
  let periodStart = '';
  let periodEnd = '';
  let defaultCurrency: BankCurrency = 'RUB';

  let currentDoc: Record<string, string> | null = null;
  let docIndex = 0;

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line) continue;

    if (line.startsWith('СекцияДокумент=')) {
      currentDoc = { docType: line.slice('СекцияДокумент='.length).trim() };
      continue;
    }

    if (line === 'КонецДокумента') {
      if (currentDoc) {
        docIndex += 1;
        const amount = parseAmountNumber(currentDoc['Сумма']);
        if (amount > 0) {
          const dateRaw =
            currentDoc['ДатаПоступило'] ||
            currentDoc['ДатаСписано'] ||
            currentDoc['Дата'] ||
            '';
          const directionHint: PaymentDirection | undefined = currentDoc['ДатаПоступило']
            ? 'incoming'
            : currentDoc['ДатаСписано']
              ? 'outgoing'
              : undefined;

          lines.push({
            id: `stmt-1c-${docIndex}`,
            rowIndex: docIndex,
            documentNumber: (currentDoc['Номер'] || `ПП-${docIndex}`).trim(),
            paymentDate: normalizeDateIso(dateRaw),
            amount,
            currency: normalizeCurrency(currentDoc['Валюта'] || defaultCurrency),
            direction: directionHint || 'incoming',
            rawDirectionHint: directionHint,
            payerName: (currentDoc['Плательщик1'] || currentDoc['Плательщик'] || '').trim(),
            payerInn: normalizeInn(currentDoc['ПлательщикИНН']),
            payerAccount: (
              currentDoc['ПлательщикРасчСчет'] ||
              currentDoc['ПлательщикСчет'] ||
              ''
            ).trim(),
            recipientName: (currentDoc['Получатель1'] || currentDoc['Получатель'] || '').trim(),
            recipientInn: normalizeInn(currentDoc['ПолучательИНН']),
            recipientAccount: (
              currentDoc['ПолучательРасчСчет'] ||
              currentDoc['ПолучательСчет'] ||
              ''
            ).trim(),
            purpose: (currentDoc['НазначениеПлатежа'] || '').trim(),
          });
        }
      }
      currentDoc = null;
      continue;
    }

    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();

    if (currentDoc) {
      currentDoc[key] = val;
    } else {
      if (key === 'РасчСчет' && !accountNumber) accountNumber = val;
      if (key === 'ДатаНачала') periodStart = normalizeDateIso(val);
      if (key === 'ДатаКонца') periodEnd = normalizeDateIso(val);
      if (key === 'Валюта') defaultCurrency = normalizeCurrency(val);
    }
  }

  return {
    format: '1c',
    accountNumber: accountNumber || undefined,
    periodStart: periodStart || undefined,
    periodEnd: periodEnd || undefined,
    lines,
    errors: lines.length === 0 ? ['empty_statement'] : [],
  };
}

function splitCsvRow(row: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < row.length; i++) {
    const ch = row[i];
    if (ch === '"') {
      if (inQuotes && row[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function detectDelimiter(headerLine: string): string {
  const counts = [';', ',', '\t'].map((d) => ({
    d,
    count: headerLine.split(d).length - 1,
  }));
  counts.sort((a, b) => b.count - a.count);
  return counts[0].count > 0 ? counts[0].d : ';';
}

function matchCsvHeaderKey(header: string): string {
  const h = header.trim().toLowerCase().replace(/["'«»]/g, '');
  if (/^(date|paymentdate|дата|дата\s*операции|дата\s*документа)$/.test(h)) return 'date';
  if (/^(doc|number|docnumber|documentnumber|номер|№|номер\s*документа|пп)$/.test(h)) return 'number';
  if (/^(amount|sum|сумма|сумма\s*операции)$/.test(h)) return 'amount';
  if (/^(credit|incoming|приход|поступление|кредит)$/.test(h)) return 'credit';
  if (/^(debit|outgoing|расход|списание|дебет)$/.test(h)) return 'debit';
  if (/^(currency|curr|валюта)$/.test(h)) return 'currency';
  if (/^(direction|type|направление|тип|вид)$/.test(h)) return 'direction';
  if (/^(payer|payername|плательщик|отправитель|контрагент)$/.test(h)) return 'payerName';
  if (/^(payerinn|инн\s*плательщика|инн)$/.test(h)) return 'payerInn';
  if (/^(payeraccount|счет\s*плательщика|р\/с\s*плательщика)$/.test(h)) return 'payerAccount';
  if (/^(recipient|recipientname|получатель)$/.test(h)) return 'recipientName';
  if (/^(recipientinn|инн\s*получателя)$/.test(h)) return 'recipientInn';
  if (/^(recipientaccount|счет\s*получателя|р\/с\s*получателя)$/.test(h)) return 'recipientAccount';
  if (/^(purpose|description|details|comment|назначение|назначение\s*платежа|описание)$/.test(h)) return 'purpose';
  return h;
}

function parseCsvBankStatement(text: string): BankStatementParseResult {
  const rows = text
    .split(/\r?\n/)
    .map((r) => r.trim())
    .filter(Boolean);

  if (rows.length < 2) {
    return { format: 'csv', lines: [], errors: ['empty_statement'] };
  }

  const delimiter = detectDelimiter(rows[0]);
  const headers = splitCsvRow(rows[0], delimiter).map(matchCsvHeaderKey);
  const lines: BankStatementLine[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cells = splitCsvRow(rows[i], delimiter);
    if (cells.length === 0 || cells.every((c) => !c)) continue;

    const record: Record<string, string> = {};
    headers.forEach((key, idx) => {
      record[key] = (cells[idx] || '').trim();
    });

    let amount = parseAmountNumber(record['amount']);
    let directionHint: PaymentDirection | undefined;

    if (record['credit'] && parseAmountNumber(record['credit']) > 0) {
      amount = parseAmountNumber(record['credit']);
      directionHint = 'incoming';
    } else if (record['debit'] && parseAmountNumber(record['debit']) > 0) {
      amount = parseAmountNumber(record['debit']);
      directionHint = 'outgoing';
    }

    if (record['direction']) {
      const dirRaw = record['direction'].toLowerCase();
      if (/(out|debit|расход|спис|исход)/.test(dirRaw)) directionHint = 'outgoing';
      else if (/(in|credit|приход|поступ|вход)/.test(dirRaw)) directionHint = 'incoming';
    }

    if (amount <= 0) continue;

    lines.push({
      id: `stmt-csv-${i}`,
      rowIndex: i,
      documentNumber: record['number'] || `CSV-${i}`,
      paymentDate: normalizeDateIso(record['date']),
      amount,
      currency: normalizeCurrency(record['currency']),
      direction: directionHint || 'incoming',
      rawDirectionHint: directionHint,
      payerName: record['payerName'] || '',
      payerInn: normalizeInn(record['payerInn']),
      payerAccount: record['payerAccount'] || '',
      recipientName: record['recipientName'] || '',
      recipientInn: normalizeInn(record['recipientInn']),
      recipientAccount: record['recipientAccount'] || '',
      purpose: record['purpose'] || '',
    });
  }

  return {
    format: 'csv',
    lines,
    errors: lines.length === 0 ? ['empty_statement'] : [],
  };
}

export function parseBankStatementText(
  rawText: string,
  fileName?: string
): BankStatementParseResult {
  const text = (rawText || '').trim();
  if (!text) {
    return { format: 'unknown', fileName, lines: [], errors: ['empty_statement'] };
  }

  if (text.includes('1CClientBankExchange') || text.includes('СекцияДокумент=')) {
    const res = parse1CClientBank(text);
    return { ...res, fileName };
  }

  const res = parseCsvBankStatement(text);
  return { ...res, fileName };
}

function getInvoicePaidAmountLocal(invoiceId: string, payments: InvoicePayment[]): number {
  let incoming = 0;
  let outgoing = 0;
  for (const p of payments) {
    if (p.invoiceId !== invoiceId) continue;
    if (p.direction === 'outgoing') outgoing += p.amount;
    else incoming += p.amount;
  }
  return Math.max(0, incoming - outgoing);
}

function findMatchingCompanyAccount(
  accountRaw: string,
  innRaw: string,
  companies: Company[]
): { companyId: string; bankAccountId?: string } | null {
  const acc = normalizeAccountDigits(accountRaw);
  const inn = normalizeInn(innRaw);

  for (const comp of companies) {
    if (acc) {
      const hitAcc = (comp.bankAccounts || []).find(
        (b) => normalizeAccountDigits(b.accountNumber) === acc
      );
      if (hitAcc) return { companyId: comp.id, bankAccountId: hitAcc.id };
    }
    if (inn && normalizeInn(comp.inn) === inn) {
      const defAcc = (comp.bankAccounts || []).find((b) => b.isDefault) || comp.bankAccounts?.[0];
      return { companyId: comp.id, bankAccountId: defAcc?.id };
    }
  }
  return null;
}

export function matchBankStatementLines(
  lines: BankStatementLine[],
  ctx: {
    invoices: Invoice[];
    payments: InvoicePayment[];
    companies: Company[];
    counterparties: Counterparty[];
    contracts: Contract[];
  }
): ReconciliationCandidate[] {
  const { invoices, payments, companies, counterparties, contracts } = ctx;
  const cpById = new Map(counterparties.map((c) => [c.id, c]));
  const ctrById = new Map(contracts.map((c) => [c.id, c]));

  return lines.map((line) => {
    const recipientComp = findMatchingCompanyAccount(
      line.recipientAccount,
      line.recipientInn,
      companies
    );
    const payerComp = findMatchingCompanyAccount(line.payerAccount, line.payerInn, companies);

    let resolvedDirection: PaymentDirection = line.rawDirectionHint || line.direction;
    if (!line.rawDirectionHint) {
      if (recipientComp && !payerComp) resolvedDirection = 'incoming';
      else if (payerComp && !recipientComp) resolvedDirection = 'outgoing';
    }
    const resolvedLine: BankStatementLine = { ...line, direction: resolvedDirection };

    const companyBankAccountId =
      resolvedDirection === 'incoming'
        ? recipientComp?.bankAccountId
        : payerComp?.bankAccountId;

    const dupPayment = payments.find(
      (p) =>
        p.paymentDate === line.paymentDate &&
        Math.abs(p.amount - line.amount) <= 0.05 &&
        ((p.documentNumber &&
          line.documentNumber &&
          p.documentNumber.trim().toLowerCase() === line.documentNumber.trim().toLowerCase()) ||
          normalizeAccountDigits(p.documentNumber) === normalizeAccountDigits(line.documentNumber))
    );

    const cpInn = resolvedDirection === 'incoming' ? line.payerInn : line.recipientInn;
    const cpNameNorm = (
      resolvedDirection === 'incoming' ? line.payerName : line.recipientName
    )
      .trim()
      .toLowerCase();
    const purposeNorm = line.purpose.toLowerCase();

    let bestInvoice: Invoice | undefined;
    let bestScore = -1;
    let bestTags: string[] = [];
    let bestRemaining = 0;

    for (const inv of invoices) {
      if (inv.status === 'cancelled') continue;
      const cp = cpById.get(inv.counterpartyId);
      const ctr = ctrById.get(inv.contractId);
      const paid = getInvoicePaidAmountLocal(inv.id, payments);
      const remaining = Math.max(0, inv.totalAmount - paid);

      let score = 0;
      const tags: string[] = [];

      const invNumNorm = inv.number.trim().toLowerCase();
      const invDigits = invNumNorm.replace(/^[a-zа-яё-]+/i, '');
      const matchedNumber =
        purposeNorm.includes(invNumNorm) ||
        (invDigits.length >= 4 && purposeNorm.includes(invDigits));
      if (matchedNumber) {
        score += 55;
        tags.push('invoice_number');
      }

      if (ctr && ctr.number && purposeNorm.includes(ctr.number.trim().toLowerCase())) {
        score += 15;
        tags.push('contract_number');
      }

      if (cpInn && cp && normalizeInn(cp.inn) === cpInn) {
        score += 25;
        tags.push('inn');
      } else if (
        cpNameNorm &&
        cp &&
        (cpNameNorm.includes(cp.name.toLowerCase()) ||
          cp.name.toLowerCase().includes(cpNameNorm) ||
          cpNameNorm.includes(cp.legalName.toLowerCase()))
      ) {
        score += 18;
        tags.push('counterparty');
      }

      if (inv.currency === line.currency) {
        score += 8;
      }

      const exactRemaining = remaining > 0 && Math.abs(line.amount - remaining) <= 0.05;
      const exactTotal = Math.abs(line.amount - inv.totalAmount) <= 0.05;
      if (exactRemaining) {
        score += 22;
        tags.push('exact_amount');
      } else if (exactTotal && remaining > 0) {
        score += 15;
        tags.push('exact_amount');
      } else if (remaining > 0 && line.amount < remaining) {
        score += 8;
        tags.push('partial_amount');
      }

      if (remaining > 0) {
        score += 5;
      }

      if (score > bestScore) {
        bestScore = score;
        bestInvoice = inv;
        bestTags = tags;
        bestRemaining = remaining;
      }
    }

    if (dupPayment) {
      const dupInv = invoices.find((i) => i.id === dupPayment.invoiceId);
      return {
        line: resolvedLine,
        selected: false,
        matchStatus: 'duplicate',
        confidence: 95,
        matchedInvoiceId: dupInv?.id,
        matchedInvoiceNumber: dupInv?.number,
        invoiceRemainingAmount: dupInv
          ? Math.max(0, dupInv.totalAmount - getInvoicePaidAmountLocal(dupInv.id, payments))
          : 0,
        allocateAmount: line.amount,
        companyBankAccountId: companyBankAccountId || dupPayment.companyBankAccountId,
        duplicatePaymentId: dupPayment.id,
        reasonTags: ['duplicate'],
      };
    }

    let matchStatus: ReconciliationMatchStatus = 'unmatched';
    if (bestInvoice && bestScore >= 35) {
      const isExact =
        bestTags.includes('invoice_number') &&
        (bestTags.includes('exact_amount') || Math.abs(line.amount - bestRemaining) <= 0.05);
      const isPartial =
        bestRemaining > 0 &&
        line.amount < bestRemaining - 0.05 &&
        (bestTags.includes('invoice_number') || bestTags.includes('inn'));

      if (isExact || (bestScore >= 75 && Math.abs(line.amount - bestRemaining) <= 0.05)) {
        matchStatus = 'exact_match';
      } else if (isPartial) {
        matchStatus = 'partial_match';
      } else {
        matchStatus = 'probable_match';
      }
    }

    const matchedInv = matchStatus === 'unmatched' ? undefined : bestInvoice;
    const defaultAlloc =
      matchedInv && bestRemaining > 0 ? Math.min(line.amount, bestRemaining) : line.amount;

    return {
      line: resolvedLine,
      selected: Boolean(matchedInv) && matchStatus !== 'unmatched',
      matchStatus,
      confidence: Math.min(100, Math.max(0, bestScore)),
      matchedInvoiceId: matchedInv?.id,
      matchedInvoiceNumber: matchedInv?.number,
      invoiceRemainingAmount: matchedInv ? bestRemaining : 0,
      allocateAmount: Number(defaultAlloc.toFixed(2)),
      companyBankAccountId,
      reasonTags: matchedInv ? bestTags : ['unmatched'],
    };
  });
}

export function buildSample1CStatement(
  invoices: Invoice[],
  companies: Company[],
  counterparties: Counterparty[],
  payments: InvoicePayment[]
): string {
  const openInvoices = invoices.filter(
    (inv) =>
      inv.status !== 'paid' &&
      inv.status !== 'cancelled' &&
      inv.currency === 'RUB'
  );
  const firstComp = companies[0];
  const compAcc = firstComp?.bankAccounts?.[0]?.accountNumber || '40702810438000129845';
  const compInn = firstComp?.inn || '7707083893';
  const compName = firstComp?.legalName || 'ООО «Проектные Технологии»';

  const inv1 = openInvoices[0] || invoices[0];
  const inv2 = openInvoices[1] || openInvoices[0] || invoices[1] || invoices[0];
  const cp1 = counterparties.find((c) => c.id === inv1?.counterpartyId) || counterparties[0];
  const cp2 = counterparties.find((c) => c.id === inv2?.counterpartyId) || counterparties[1] || cp1;

  const inv1Rem = inv1
    ? Math.max(10000, inv1.totalAmount - getInvoicePaidAmountLocal(inv1.id, payments))
    : 3200000;
  const inv2Rem = inv2
    ? Math.max(10000, inv2.totalAmount - getInvoicePaidAmountLocal(inv2.id, payments))
    : 120600;
  const partialAmt = Math.round(inv2Rem * 0.5);
  const existingPay = payments.find((p) => p.currency === 'RUB') || payments[0];

  const blocks = [
    '1CClientBankExchange',
    'ВерсияФормата=1.03',
    'Кодировка=UTF-8',
    'Отправитель=СберБизнес Онлайн',
    'ДатаНачала=01.11.2026',
    'ДатаКонца=26.11.2026',
    `РасчСчет=${compAcc}`,
    'Валюта=RUB',
    '',
    'СекцияДокумент=Платежное поручение',
    'Номер=841',
    'Дата=25.11.2026',
    `Сумма=${inv1Rem.toFixed(2)}`,
    `Плательщик1=${cp1?.legalName || 'ООО «СеверСталь Диджитал»'}`,
    `ПлательщикИНН=${cp1?.inn || '7704123456'}`,
    `ПлательщикРасчСчет=${cp1?.bankAccounts?.[0]?.accountNumber || '40702810900000451200'}`,
    `Получатель1=${compName}`,
    `ПолучательИНН=${compInn}`,
    `ПолучательРасчСчет=${compAcc}`,
    'ДатаПоступило=25.11.2026',
    `НазначениеПлатежа=Оплата по счету ${inv1?.number || 'СЧ-2026/002'} за проектные работы, без НДС`,
    'КонецДокумента',
    '',
    'СекцияДокумент=Платежное поручение',
    'Номер=842',
    'Дата=26.11.2026',
    `Сумма=${partialAmt.toFixed(2)}`,
    `Плательщик1=${cp2?.legalName || 'ООО «БалтЛогистик»'}`,
    `ПлательщикИНН=${cp2?.inn || '7810987654'}`,
    `ПлательщикРасчСчет=${cp2?.bankAccounts?.[0]?.accountNumber || '40702810255000018811'}`,
    `Получатель1=${compName}`,
    `ПолучательИНН=${compInn}`,
    `ПолучательРасчСчет=${compAcc}`,
    'ДатаПоступило=26.11.2026',
    `НазначениеПлатежа=Частичная оплата по счету ${inv2?.number || 'СЧ-2026/003'}`,
    'КонецДокумента',
  ];

  if (existingPay) {
    const dupCp = counterparties.find((c) => c.id === existingPay.counterpartyId) || cp1;
    const dupDate = existingPay.paymentDate.split('-').reverse().join('.');
    blocks.push(
      '',
      'СекцияДокумент=Платежное поручение',
      `Номер=${existingPay.documentNumber}`,
      `Дата=${dupDate}`,
      `Сумма=${existingPay.amount.toFixed(2)}`,
      `Плательщик1=${dupCp?.legalName || ''}`,
      `ПлательщикИНН=${dupCp?.inn || ''}`,
      `Получатель1=${compName}`,
      `ПолучательИНН=${compInn}`,
      `ПолучательРасчСчет=${compAcc}`,
      `ДатаПоступило=${dupDate}`,
      `НазначениеПлатежа=${existingPay.notes || 'Повторная строка выписки'}`,
      'КонецДокумента'
    );
  }

  blocks.push(
    '',
    'СекцияДокумент=Платежное поручение',
    'Номер=843',
    'Дата=26.11.2026',
    'Сумма=48500.00',
    'Плательщик1=ООО «Неизвестный Плательщик»',
    'ПлательщикИНН=7799001122',
    `Получатель1=${compName}`,
    `ПолучательИНН=${compInn}`,
    `ПолучательРасчСчет=${compAcc}`,
    'ДатаПоступило=26.11.2026',
    'НазначениеПлатежа=Оплата по акту сверки от 20.11.2026 без ссылки на счет',
    'КонецДокумента',
    '',
    'КонецФайла'
  );

  return blocks.join('\n');
}

export function buildSampleCsvStatement(
  invoices: Invoice[],
  companies: Company[],
  counterparties: Counterparty[],
  payments: InvoicePayment[]
): string {
  const openInvoices = invoices.filter(
    (inv) => inv.status !== 'paid' && inv.status !== 'cancelled'
  );
  const firstComp = companies[0];
  const compAcc = firstComp?.bankAccounts?.[0]?.accountNumber || '40702810438000129845';
  const compInn = firstComp?.inn || '7707083893';
  const compName = firstComp?.legalName || 'ООО «Проектные Технологии»';

  const header = 'Дата;Номер;Сумма;Валюта;Направление;Плательщик;ИНН плательщика;Счет плательщика;Получатель;ИНН получателя;Счет получателя;Назначение платежа';
  const rows: string[] = [header];

  openInvoices.slice(0, 2).forEach((inv, idx) => {
    const cp = counterparties.find((c) => c.id === inv.counterpartyId);
    const rem = Math.max(1000, inv.totalAmount - getInvoicePaidAmountLocal(inv.id, payments));
    const amt = idx === 1 ? Math.round(rem * 0.4) : rem;
    rows.push(
      [
        `2026-11-${25 + idx}`,
        `CSV-${910 + idx}`,
        amt.toFixed(2),
        inv.currency,
        'incoming',
        cp?.legalName || '',
        cp?.inn || '',
        cp?.bankAccounts?.[0]?.accountNumber || '',
        compName,
        compInn,
        compAcc,
        `Оплата по счету ${inv.number}`,
      ]
        .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
        .join(';')
    );
  });

  rows.push(
    [
      '2026-11-26',
      'CSV-915',
      '75000.00',
      'RUB',
      'incoming',
      'ИП Соколов А.В.',
      '500112233445',
      '40802810100000011223',
      compName,
      compInn,
      compAcc,
      'Авансовый платеж без указания номера счета',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(';')
  );

  return rows.join('\n');
}
