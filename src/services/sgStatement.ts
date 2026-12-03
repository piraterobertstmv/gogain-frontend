// Société Générale bank statement reader ("RELEVÉ DE COMPTE").
//
// The statement is a text PDF with a fixed table: Date | Valeur | Nature de l'opération | Débit | Crédit.
// PDF.js gives the position of every piece of text, so each amount is assigned to Débit (expense) or
// Crédit (income) from its horizontal position — no guessing. The statement's own totals
// (TOTAUX DES MOUVEMENTS, SOLDE PRÉCÉDENT, NOUVEAU SOLDE) are then used to prove the reading is complete.

export interface TextItem { str: string; x: number; y: number; w: number }

export interface StatementLine {
    date: string;          // YYYY-MM-DD (operation date)
    valueDate: string;     // YYYY-MM-DD
    description: string;   // all lines of "Nature de l'opération", joined with " · "
    counterparty: string;  // who paid / who was paid (best effort)
    direction: 'income' | 'expense';
    amount: number;        // positive, in euros
    page: number;
}

export interface StatementCheck {
    label: string;
    expected: number | null;   // what the statement says
    actual: number;            // what we read
    ok: boolean;
}

export interface Statement {
    bank: string;
    accountNumber: string;
    periodStart: string | null;  // YYYY-MM-DD
    periodEnd: string | null;
    openingBalance: number | null;
    closingBalance: number | null;
    totalDebit: number | null;
    totalCredit: number | null;
    lines: StatementLine[];
    checks: StatementCheck[];
    allChecksOk: boolean;
    warnings: string[];
}

const DATE_RE = /^(\d{2})\/(\d{2})\/(\d{4})$/;
const AMOUNT_RE = /^([+-])?\s*(\d{1,3}(?:\.\d{3})*|\d+),(\d{2})$/;

const toIsoDate = (s: string): string | null => {
    const m = DATE_RE.exec(s.trim());
    return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
};

// "1.526,73" -> 1526.73 ; "+ 786,09" -> 786.09 ; "- 12,00" -> -12
export function parseFrenchAmount(s: string): number | null {
    const m = AMOUNT_RE.exec(s.trim());
    if (!m) return null;
    const value = Number(m[2].replace(/\./g, '')) + Number(m[3]) / 100;
    return m[1] === '-' ? -value : value;
}

const cents = (n: number) => Math.round(n * 100);
const fromCents = (c: number) => c / 100;

function groupRows(items: TextItem[]): TextItem[][] {
    const sorted = [...items].sort((a, b) => b.y - a.y || a.x - b.x);
    const rows: TextItem[][] = [];
    for (const item of sorted) {
        const row = rows[rows.length - 1];
        if (row && Math.abs(row[0].y - item.y) <= 2) row.push(item);
        else rows.push([item]);
    }
    return rows.map((r) => r.sort((a, b) => a.x - b.x));
}

// Who the money came from / went to, from the description lines
export function extractCounterparty(lines: string[]): string {
    const first = lines[0] || '';
    const clean = (s: string) => s.replace(/\s*ID:.*$/i, '').replace(/[\s-]+$/, '').replace(/\s{2,}/g, ' ').trim();
    // Tax office operations (seizures, related fees)
    const taxLine = lines.find((l) => /SERVICE IMPOTS/i.test(l));
    if (taxLine && /SAISIE|SATD|BLOCAGE/i.test(lines.join(' '))) return clean(taxLine);
    for (const line of lines.slice(1)) {
        let m = /^POUR CPTE DE\s*:\s*(.+)$/i.exec(line);
        if (m) return clean(m[1]);
        m = /^(?:DE|POUR)\s*:\s*(.+)$/i.exec(line);
        if (m) return clean(m[1]);
    }
    let m = /^CARTE X\d+\s+(?:REMBT\s+)?\d{2}\/\d{2}\s+(.+)$/i.exec(first);
    if (m) return clean(m[1]);
    if (/^REMISE CB/i.test(first)) return 'Card terminal (REMISE CB)';
    if (/^REMISE CHEQUE/i.test(first)) return 'Cheque deposit';
    if (/^ECHEANCE PRET/i.test(first)) return 'Société Générale (loan)';
    if (/^(FRAIS|CIONS|INT DEBITEURS|COTIS|ABONNEMENT|REGULARISATION)/i.test(first)) return 'Société Générale (bank)';
    m = /^(.+?)\s+\d{6,}\S*$/.exec(first); // strip trailing reference numbers
    return clean(m ? m[1] : first);
}

// Core parser, independent of PDF.js (pages = text items with positions, y grows upwards)
export function parseStatementPages(pages: TextItem[][]): Statement {
    const warnings: string[] = [];
    const allText = pages.flat().map((i) => i.str).join(' ');
    const bank = /soci[ée]t[ée] g[ée]n[ée]rale/i.test(allText) ? 'Société Générale' : 'Unknown bank';
    if (bank !== 'Société Générale') warnings.push('This does not look like a Société Générale statement.');

    const accountNumber = (/n°\s*(\d{5}\s\d{5}\s\d{11}\s\d{2})/.exec(allText) || [])[1] || '';
    const period = /du (\d{2}\/\d{2}\/\d{4}) au (\d{2}\/\d{2}\/\d{4})/.exec(allText);

    let openingBalance: number | null = null;
    let closingBalance: number | null = null;
    let totalDebit: number | null = null;
    let totalCredit: number | null = null;
    const lines: StatementLine[] = [];
    let current: (Omit<StatementLine, 'description' | 'counterparty' | 'direction' | 'amount'> & { text: string[], debit: number | null, credit: number | null }) | null = null;

    const flush = () => {
        if (!current) return;
        const { text, debit, credit, ...rest } = current;
        if (debit === null && credit === null) {
            warnings.push(`No amount found for the operation of ${rest.date}: "${text[0] || ''}"`);
        } else {
            if (debit !== null && credit !== null) warnings.push(`Operation of ${rest.date} has both a debit and a credit: "${text[0] || ''}"`);
            const isIncome = credit !== null && debit === null;
            lines.push({
                ...rest,
                description: text.join(' · '),
                counterparty: extractCounterparty(text),
                direction: isIncome ? 'income' : 'expense',
                amount: (isIncome ? credit : debit) as number,
            });
        }
        current = null;
    };

    pages.forEach((items, pageIndex) => {
        const debitHead = items.find((i) => i.str.trim() === 'Débit');
        const creditHead = items.find((i) => i.str.trim() === 'Crédit');
        if (!debitHead || !creditHead) return; // page without the operations table
        // Amounts are right-aligned: right edge left of the split = Débit, right of it = Crédit
        const split = (debitHead.x + debitHead.w + creditHead.x) / 2;
        const amountMinX = debitHead.x - 60;
        const descMaxX = amountMinX;
        const footer = items.find((i) => /^suite\s*>>>/i.test(i.str.trim()));
        const bottomY = footer ? footer.y + 2 : -Infinity;

        const tableItems = items.filter((i) => i.str.trim() && i.y < debitHead.y - 2 && i.y > bottomY);
        let ended = false;
        for (const row of groupRows(tableItems)) {
            if (ended) break;
            const rowText = row.map((i) => i.str).join(' ');
            const amounts = row
                .filter((i) => i.x >= amountMinX && parseFrenchAmount(i.str) !== null)
                .map((i) => ({ value: parseFrenchAmount(i.str) as number, isDebit: i.x + i.w < split }));

            if (/SOLDE PR[ÉE]C[ÉE]DENT/i.test(rowText)) {
                const a = amounts[0];
                if (a) openingBalance = a.isDebit ? -Math.abs(a.value) : a.value;
                continue;
            }
            if (/TOTAUX DES MOUVEMENTS/i.test(rowText)) {
                flush();
                totalDebit = amounts.find((a) => a.isDebit)?.value ?? null;
                totalCredit = amounts.find((a) => !a.isDebit)?.value ?? null;
                continue;
            }
            if (/NOUVEAU SOLDE/i.test(rowText)) {
                flush();
                const a = amounts[0];
                if (a) closingBalance = a.value; // printed with its sign ("+ 786,09")
                ended = true;
                continue;
            }

            const first = row[0];
            const date = first && first.x < debitHead.x / 4 ? toIsoDate(first.str) : null;
            if (date) {
                flush();
                const valueItem = row.find((i, idx) => idx > 0 && toIsoDate(i.str) && i.x < descMaxX / 3);
                current = { date, valueDate: (valueItem && toIsoDate(valueItem.str)) || date, page: pageIndex + 1, text: [], debit: null, credit: null };
            }
            if (!current) continue;

            const desc = row
                .filter((i) => i.x >= (debitHead.x / 4.5) && i.x < descMaxX && !(date && toIsoDate(i.str)))
                .map((i) => i.str.trim())
                .join(' ')
                .replace(/\s{2,}/g, ' ')
                .trim();
            if (desc) current.text.push(desc);
            for (const a of amounts) {
                if (a.isDebit) current.debit = (current.debit ?? 0) + a.value;
                else current.credit = (current.credit ?? 0) + a.value;
            }
        }
    });
    flush();

    // Self-checks against the statement's own figures
    const sumDebit = fromCents(lines.filter((l) => l.direction === 'expense').reduce((s, l) => s + cents(l.amount), 0));
    const sumCredit = fromCents(lines.filter((l) => l.direction === 'income').reduce((s, l) => s + cents(l.amount), 0));
    const checks: StatementCheck[] = [
        { label: 'Total expenses (Débit)', expected: totalDebit, actual: sumDebit, ok: totalDebit !== null && cents(totalDebit) === cents(sumDebit) },
        { label: 'Total income (Crédit)', expected: totalCredit, actual: sumCredit, ok: totalCredit !== null && cents(totalCredit) === cents(sumCredit) },
    ];
    if (openingBalance !== null) {
        const computed = fromCents(cents(openingBalance) + cents(sumCredit) - cents(sumDebit));
        checks.push({ label: 'Closing balance', expected: closingBalance, actual: computed, ok: closingBalance !== null && cents(closingBalance) === cents(computed) });
    }
    if (lines.length === 0) warnings.push('No operations were found in this file.');

    return {
        bank,
        accountNumber,
        periodStart: period ? toIsoDate(period[1]) : null,
        periodEnd: period ? toIsoDate(period[2]) : null,
        openingBalance,
        closingBalance,
        totalDebit,
        totalCredit,
        lines,
        checks,
        allChecksOk: checks.every((c) => c.ok) && lines.length > 0,
        warnings,
    };
}

// Browser entry point: read a PDF File with PDF.js (loaded on demand) and parse it
export async function readSgStatement(file: File): Promise<Statement> {
    const pdfjs = await import('pdfjs-dist');
    const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const pages: TextItem[][] = [];
    for (let n = 1; n <= doc.numPages; n++) {
        const content = await (await doc.getPage(n)).getTextContent();
        pages.push(content.items
            .filter((it: any) => typeof it.str === 'string')
            .map((it: any) => ({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0 })));
    }
    return parseStatementPages(pages);
}
