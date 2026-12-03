// API calls for Cash Flow → Société Générale (bank statements). Admin only on the server.
import { apiFetch } from './api';
import type { Statement, StatementLine } from './sgStatement';

export type CategorySource = 'rule' | 'memory' | 'ai' | 'user' | 'none' | 'migrated';

export interface BankCategories { income: string[]; expense: string[]; uncategorised: string; aiAvailable: boolean }

export interface PreparedLine { category: string; source: CategorySource; reason: string; duplicate: boolean }

export interface BankMovement {
    _id: string;
    date: string;
    valueDate?: string;
    description: string;
    counterparty: string;
    direction: 'income' | 'expense';
    amount: number;
    category: string;
    categorySource: CategorySource;
    accountNumber: string;
}

export interface BankStatementInfo {
    _id: string;
    periodStart?: string;
    periodEnd?: string;
    openingBalance?: number;
    closingBalance?: number;
    fileName?: string;
    linesImported?: number;
    createdAt?: string;
}

async function json<T>(response: Response, what: string): Promise<T> {
    if (!response.ok) {
        let message = `${what} failed (${response.status})`;
        try { const body = await response.json(); if (body?.message) message = body.message; } catch { /* not JSON */ }
        throw new Error(message);
    }
    return response.json();
}

const lineBody = (l: StatementLine) => ({
    date: l.date, valueDate: l.valueDate, direction: l.direction, amount: l.amount, description: l.description, counterparty: l.counterparty,
});

export async function fetchBankCategories(): Promise<BankCategories> {
    return json(await apiFetch('bank/categories'), 'Loading categories');
}

export async function prepareStatement(statement: Statement): Promise<{ lines: PreparedLine[], aiAvailable: boolean, aiUsed: boolean }> {
    return json(await apiFetch('bank/prepare', {
        method: 'POST',
        body: JSON.stringify({ accountNumber: statement.accountNumber, lines: statement.lines.map(lineBody) }),
    }), 'Preparing statement');
}

export async function importStatement(statement: Statement, fileName: string, lines: { line: StatementLine, category: string, source: CategorySource }[]): Promise<{ inserted: number, skipped: number }> {
    return json(await apiFetch('bank/import', {
        method: 'POST',
        body: JSON.stringify({
            statement: {
                bank: statement.bank,
                accountNumber: statement.accountNumber,
                periodStart: statement.periodStart,
                periodEnd: statement.periodEnd,
                openingBalance: statement.openingBalance,
                closingBalance: statement.closingBalance,
                totalDebit: statement.totalDebit,
                totalCredit: statement.totalCredit,
                fileName,
                linesInStatement: statement.lines.length,
            },
            lines: lines.map(({ line, category, source }) => ({ ...lineBody(line), category, categorySource: source })),
        }),
    }), 'Importing statement');
}

export async function fetchBankMovements(from?: string, to?: string): Promise<{ movements: BankMovement[], statements: BankStatementInfo[] }> {
    const q = new URLSearchParams();
    if (from) q.set('from', from);
    if (to) q.set('to', to);
    const qs = q.toString();
    return json(await apiFetch(`bank/movements${qs ? `?${qs}` : ''}`), 'Loading bank movements');
}

export async function updateMovementCategory(id: string, category: string): Promise<BankMovement> {
    const body = await json<{ movement: BankMovement }>(await apiFetch(`bank/movements/${id}`, { method: 'PATCH', body: JSON.stringify({ category }) }), 'Updating category');
    return body.movement;
}

export async function deleteMovement(id: string): Promise<void> {
    await json(await apiFetch(`bank/movements/${id}`, { method: 'DELETE' }), 'Deleting movement');
}

export async function deleteStatement(id: string): Promise<{ movementsDeleted: number }> {
    return json(await apiFetch(`bank/statements/${id}`, { method: 'DELETE' }), 'Deleting statement');
}
