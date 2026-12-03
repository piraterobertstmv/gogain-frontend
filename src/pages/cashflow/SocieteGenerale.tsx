import { useMemo, useRef, useState } from 'react';
import '../../styles/theme.css';
import { readSgStatement, Statement, StatementLine } from '../../services/sgStatement';
import { BankCategories, CategorySource, fetchBankCategories, importStatement, prepareStatement } from '../../services/bank';
import { PageHeader, Segmented } from '../../components/ui';
import { SgOverview } from './SgOverview';

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtDate = (iso: string | null) => (iso ? dateFmt.format(new Date(`${iso}T00:00:00Z`)) : '—');
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
// Same idea as the server's counterpartyKey: "MACSF-ASSU" / "Macsf assu" -> "macsf assu"
const partyKey = (s: string) => normalize(s).replace(/[^a-z0-9]+/g, ' ').replace(/\b(m|mme|mlle|monsieur|madame|mr|ou)\b/g, ' ').replace(/\s+/g, ' ').trim();

const SOURCE_BADGE: Record<CategorySource, { label: string, cls: string }> = {
    memory: { label: 'Remembered', cls: 'pt-badge-green' },
    rule: { label: 'Rule', cls: '' },
    ai: { label: 'AI', cls: 'pt-badge-orange' },
    user: { label: 'You', cls: 'pt-badge-green' },
    none: { label: 'To choose', cls: 'pt-badge-amber' },
    migrated: { label: 'Migrated', cls: '' },
};

interface Row { line: StatementLine; category: string; source: CategorySource; reason: string; duplicate: boolean; include: boolean }

type Filter = 'all' | 'income' | 'expense' | 'todo';
type Phase = 'empty' | 'reading' | 'review' | 'importing' | 'done';

// Cash Flow → "Société Générale": import bank statements (read → categorise → review → import)
export function SocieteGenerale() {
    const inputRef = useRef<HTMLInputElement>(null);
    const [phase, setPhase] = useState<Phase>('empty');
    const [fileName, setFileName] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [statement, setStatement] = useState<Statement | null>(null);
    const [categories, setCategories] = useState<BankCategories | null>(null);
    const [rows, setRows] = useState<Row[]>([]);
    const [aiInfo, setAiInfo] = useState<{ available: boolean, used: boolean }>({ available: false, used: false });
    const [result, setResult] = useState<{ inserted: number, skipped: number } | null>(null);
    const [filter, setFilter] = useState<Filter>('all');
    const [query, setQuery] = useState('');
    const [drag, setDrag] = useState(false);
    const [version, setVersion] = useState(0); // bumped after an import so the overview reloads

    const reset = () => { setPhase('empty'); setStatement(null); setRows([]); setResult(null); setError(null); setFilter('all'); setQuery(''); };

    const read = async (file: File | undefined) => {
        if (!file) return;
        if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
            setError('Please choose a PDF bank statement.');
            return;
        }
        reset();
        setPhase('reading');
        setFileName(file.name);
        try {
            const parsed = await readSgStatement(file);
            setStatement(parsed);
            // Suggested categories (remembered choices → rules → AI) and duplicate check
            const [cats, prepared] = await Promise.all([fetchBankCategories(), prepareStatement(parsed)]);
            setCategories(cats);
            setAiInfo({ available: prepared.aiAvailable, used: prepared.aiUsed });
            setRows(parsed.lines.map((line, i) => ({
                line,
                category: prepared.lines[i]?.category || cats.uncategorised,
                source: prepared.lines[i]?.source || 'none',
                reason: prepared.lines[i]?.reason || '',
                duplicate: !!prepared.lines[i]?.duplicate,
                include: !prepared.lines[i]?.duplicate,
            })));
            setPhase('review');
        } catch (e: any) {
            setError(`Could not read this statement: ${e?.message || e}`);
            setPhase(statement ? 'review' : 'empty');
        } finally {
            if (inputRef.current) inputRef.current.value = '';
        }
    };

    // Changing a category applies it to every line of the same counterparty and direction
    const setCategory = (index: number, category: string) => {
        const target = rows[index];
        const key = partyKey(target.line.counterparty);
        setRows((prev) => prev.map((r, i) => (
            i === index || (key && partyKey(r.line.counterparty) === key && r.line.direction === target.line.direction)
                ? { ...r, category, source: 'user', reason: '' }
                : r
        )));
    };
    const setInclude = (index: number, include: boolean) => setRows((prev) => prev.map((r, i) => (i === index ? { ...r, include } : r)));

    const doImport = async () => {
        if (!statement) return;
        setPhase('importing');
        setError(null);
        try {
            const chosen = rows.filter((r) => r.include).map((r) => ({ line: r.line, category: r.category, source: r.source }));
            setResult(await importStatement(statement, fileName, chosen));
            setPhase('done');
        } catch (e: any) {
            setError(e?.message || 'Import failed');
            setPhase('review');
        }
    };

    const visible = useMemo(() => {
        const q = normalize(query.trim());
        return rows.map((r, i) => ({ r, i })).filter(({ r }) =>
            (filter === 'all' || (filter === 'todo' ? r.category === categories?.uncategorised : r.line.direction === filter)) &&
            (!q || normalize(`${r.line.counterparty} ${r.line.description} ${r.category}`).includes(q)));
    }, [rows, filter, query, categories]);

    const included = rows.filter((r) => r.include);
    const sum = (list: Row[], dir: 'income' | 'expense') => list.filter((r) => r.line.direction === dir).reduce((s, r) => s + r.line.amount, 0);
    const todo = rows.filter((r) => r.category === categories?.uncategorised).length;
    const duplicates = rows.filter((r) => r.duplicate).length;
    const income = rows.filter((r) => r.line.direction === 'income');
    const expenses = rows.filter((r) => r.line.direction === 'expense');

    return (
        <div className="pt" style={{ minHeight: 'auto', padding: '8px 3vw 40px', background: 'transparent' }}>
            <PageHeader
                title="Société Générale"
                subtitle="Bank account income and expenses, imported from your monthly statements"
                actions={<button className="pt-btn pt-btn-primary" onClick={() => inputRef.current?.click()} disabled={phase === 'reading' || phase === 'importing'}>{phase === 'reading' ? 'Reading…' : 'Import statement'}</button>}
            />
            <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => read(e.target.files?.[0])} />

            {error && <div className="pt-alert pt-alert-red">{error}</div>}

            {phase === 'empty' && <SgOverview version={version} onImport={() => inputRef.current?.click()} />}

            {phase === 'reading' && (
                <div
                    className={`pt-card pt-drop${drag ? ' drag' : ''}`}
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files?.[0]); }}
                    role="button"
                    tabIndex={0}
                    style={{ padding: 40 }}
                >
                    <svg width="38" height="38" viewBox="0 0 24 24" fill="none" stroke="#DA5214" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></svg>
                    <div style={{ fontWeight: 700, marginTop: 10, fontSize: 16 }}>{phase === 'reading' ? `Reading and categorising ${fileName}…` : 'Drop a Société Générale statement here or click to choose'}</div>
                    <div className="pt-muted pt-small" style={{ marginTop: 4 }}>PDF "Relevé de compte" · Débit = expense, Crédit = income · nothing is saved until you click Import</div>
                </div>
            )}

            {phase === 'done' && result && (
                <div className="pt-card" style={{ textAlign: 'center', padding: 36 }}>
                    <div style={{ fontSize: 36 }}>✓</div>
                    <h2 style={{ marginBottom: 6 }}>{result.inserted} operation{result.inserted === 1 ? '' : 's'} imported</h2>
                    <div className="pt-muted">
                        {fileName}{result.skipped > 0 ? ` · ${result.skipped} already imported before (skipped)` : ''}. Your category choices are remembered for the next statements.
                    </div>
                    <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 18 }}>
                        <button className="pt-btn pt-btn-primary" onClick={() => { reset(); setVersion((v) => v + 1); }}>View movements & charts</button>
                        <button className="pt-btn pt-btn-ghost" onClick={() => { reset(); setVersion((v) => v + 1); inputRef.current?.click(); }}>Import another statement</button>
                    </div>
                </div>
            )}

            {statement && (phase === 'review' || phase === 'importing') && (
                <div className="pt-stack">
                    <div className="pt-card">
                        <div className="pt-card-head">
                            <div>
                                <h2>{statement.bank} · {fmtDate(statement.periodStart)} → {fmtDate(statement.periodEnd)}</h2>
                                <div className="pt-muted pt-small">Account {statement.accountNumber || '—'} · {fileName}</div>
                            </div>
                            <button className="pt-btn pt-btn-ghost" onClick={reset} disabled={phase === 'importing'}>Cancel</button>
                        </div>

                        <div className="pt-kpis">
                            <div className="pt-kpi"><div className="pt-kpi-label">Opening balance</div><div className="pt-kpi-value">{statement.openingBalance === null ? '—' : euro.format(statement.openingBalance)}</div></div>
                            <div className="pt-kpi"><div className="pt-kpi-label">Income · {income.length}</div><div className="pt-kpi-value pt-pos">{euro.format(sum(rows, 'income'))}</div></div>
                            <div className="pt-kpi"><div className="pt-kpi-label">Expenses · {expenses.length}</div><div className="pt-kpi-value pt-neg">{euro.format(sum(rows, 'expense'))}</div></div>
                            <div className="pt-kpi"><div className="pt-kpi-label">Closing balance</div><div className="pt-kpi-value">{statement.closingBalance === null ? '—' : euro.format(statement.closingBalance)}</div></div>
                        </div>

                        <div className={`pt-alert ${statement.allChecksOk ? '' : 'pt-alert-red'}`} style={statement.allChecksOk ? { background: '#E9F7EF', color: '#1F7A45', border: '1px solid #C9EBD6', marginTop: 16, marginBottom: 0 } : { marginTop: 16, marginBottom: 0 }}>
                            <div style={{ width: '100%' }}>
                                <b>{statement.allChecksOk ? '✓ Totals match the statement — every operation was read correctly' : '⚠ The totals do not match the statement — please check before importing'}</b>
                                <div style={{ display: 'flex', gap: 22, flexWrap: 'wrap', marginTop: 6, fontSize: 13 }}>
                                    {statement.checks.map((c) => (
                                        <span key={c.label}>{c.ok ? '✓' : '✗'} {c.label}: statement {c.expected === null ? '—' : euro.format(c.expected)} · read {euro.format(c.actual)}</span>
                                    ))}
                                </div>
                            </div>
                        </div>
                        {duplicates > 0 && (
                            <div className="pt-alert pt-alert-amber" style={{ marginTop: 10, marginBottom: 0 }}>
                                {duplicates === rows.length ? 'This statement was already imported. ' : `${duplicates} operation${duplicates === 1 ? ' was' : 's were'} already imported before. `}
                                They are unticked and will be skipped.
                            </div>
                        )}
                        {!aiInfo.available && todo > 0 && (
                            <div className="pt-alert pt-alert-amber" style={{ marginTop: 10, marginBottom: 0 }}>
                                AI suggestions are not set up on the server yet (OPENAI_API_KEY), so {todo} line{todo === 1 ? '' : 's'} need a category from you.
                            </div>
                        )}
                        {statement.warnings.map((w) => <div key={w} className="pt-alert pt-alert-amber" style={{ marginTop: 10, marginBottom: 0 }}>{w}</div>)}
                    </div>

                    <div>
                        <div className="pt-toolbar">
                            <Segmented
                                value={filter}
                                onChange={setFilter}
                                options={[
                                    { value: 'all', label: `All · ${rows.length}` },
                                    { value: 'income', label: `Income · ${income.length}` },
                                    { value: 'expense', label: `Expenses · ${expenses.length}` },
                                    { value: 'todo', label: `To categorise · ${todo}` },
                                ]}
                            />
                            <input className="pt-input" type="search" placeholder="Search operations or categories…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 260 }} aria-label="Search operations" />
                            <span className="pt-muted pt-small" style={{ marginLeft: 'auto' }}>Changing a category updates every line of the same counterparty</span>
                        </div>
                        <div className="pt-table-card">
                            <table>
                                <thead>
                                    <tr>
                                        <th style={{ width: 36 }}>
                                            <input type="checkbox" aria-label="Include all" checked={rows.length > 0 && rows.every((r) => r.include || r.duplicate)} onChange={(e) => setRows((prev) => prev.map((r) => ({ ...r, include: e.target.checked && !r.duplicate })))} />
                                        </th>
                                        <th>Date</th><th>Counterparty</th><th>Category</th><th className="pt-num">Income</th><th className="pt-num">Expense</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {visible.map(({ r, i }) => {
                                        const options = categories ? [categories.uncategorised, ...categories[r.line.direction]] : [r.category];
                                        const badge = SOURCE_BADGE[r.source];
                                        return (
                                            <tr key={i} style={{ opacity: r.include ? 1 : 0.5 }}>
                                                <td><input type="checkbox" aria-label="Include" checked={r.include} onChange={(e) => setInclude(i, e.target.checked)} /></td>
                                                <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.line.date)}</td>
                                                <td style={{ maxWidth: 420 }}>
                                                    <div style={{ fontWeight: 600 }}>{r.line.counterparty}{r.duplicate && <span className="pt-badge" style={{ marginLeft: 8 }}>Already imported</span>}</div>
                                                    <div className="pt-muted" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={r.line.description}>{r.line.description}</div>
                                                </td>
                                                <td style={{ minWidth: 240 }}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                                        <select className="pt-input" style={{ height: 34, padding: '4px 8px', flex: 1, borderColor: r.category === categories?.uncategorised ? '#F5C842' : undefined }} value={r.category} onChange={(e) => setCategory(i, e.target.value)} aria-label="Category">
                                                            {options.map((c) => <option key={c} value={c}>{c}</option>)}
                                                        </select>
                                                        <span className={`pt-badge ${badge.cls}`} title={r.reason || undefined}>{badge.label}</span>
                                                    </div>
                                                    {r.source === 'ai' && r.reason && <div className="pt-muted" style={{ fontSize: 11, marginTop: 3 }}>{r.reason}</div>}
                                                </td>
                                                <td className="pt-num pt-pos">{r.line.direction === 'income' ? euro.format(r.line.amount) : ''}</td>
                                                <td className="pt-num pt-neg">{r.line.direction === 'expense' ? euro.format(r.line.amount) : ''}</td>
                                            </tr>
                                        );
                                    })}
                                    {visible.length === 0 && <tr><td colSpan={6} className="pt-muted" style={{ textAlign: 'center' }}>No operations match.</td></tr>}
                                </tbody>
                            </table>
                        </div>

                        <div className="pt-card" style={{ position: 'sticky', bottom: 12, marginTop: 14, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap', padding: '14px 20px' }}>
                            <span><b>{included.length}</b> of {rows.length} operations selected</span>
                            <span className="pt-pos" style={{ fontWeight: 700 }}>+ {euro.format(sum(included, 'income'))}</span>
                            <span className="pt-neg" style={{ fontWeight: 700 }}>− {euro.format(sum(included, 'expense'))}</span>
                            {todo > 0 && <span className="pt-badge pt-badge-amber">{todo} still uncategorised</span>}
                            <button className="pt-btn pt-btn-primary" style={{ marginLeft: 'auto' }} disabled={included.length === 0 || phase === 'importing'} onClick={doImport}>
                                {phase === 'importing' ? 'Importing…' : `Import ${included.length} operation${included.length === 1 ? '' : 's'}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
