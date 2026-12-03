import { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BankCategories, BankMovement, BankStatementInfo, deleteMovement, deleteStatement, fetchBankCategories, fetchBankMovements, updateMovementCategory } from '../../services/bank';
import { Segmented } from '../../components/ui';

// Chart colours (validated: colour-blind separation + contrast): income green, expense GoGain orange
const INCOME = '#2E8B57';
const EXPENSE = '#D95213';
const INK = '#2B2522';

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const euro0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const fmtDate = (v?: string | null) => (v ? dateFmt.format(new Date(v)) : '—');
const monthLabel = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', year: '2-digit', timeZone: 'UTC' });
const normalize = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const PAGE = 100;

type Period = 'all' | 'year' | '12m' | 'custom';
type Tab = 'all' | 'income' | 'expense';

function periodRange(period: Period, custom: { from: string, to: string }): { from?: string, to?: string } {
    const now = new Date();
    if (period === 'year') return { from: `${now.getFullYear()}-01-01`, to: `${now.getFullYear()}-12-31` };
    if (period === '12m') {
        const start = new Date(Date.UTC(now.getFullYear(), now.getMonth() - 11, 1));
        return { from: start.toISOString().slice(0, 10) };
    }
    if (period === 'custom') return { from: custom.from || undefined, to: custom.to || undefined };
    return {};
}

// Top categories for one direction, the rest folded into "Other"
function breakdown(list: BankMovement[], max = 8) {
    const totals = new Map<string, number>();
    list.forEach((m) => totals.set(m.category, (totals.get(m.category) || 0) + m.amount));
    const sorted = [...totals.entries()].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, max).map(([name, value]) => ({ name, value: Math.round(value * 100) / 100 }));
    const rest = sorted.slice(max).reduce((s, [, v]) => s + v, 0);
    if (rest > 0) top.push({ name: 'Other', value: Math.round(rest * 100) / 100 });
    return top;
}

function CategoryChart({ title, data, color, total }: { title: string, data: { name: string, value: number }[], color: string, total: number }) {
    return (
        <div className="pt-card" style={{ flex: 1, minWidth: 340 }}>
            <div className="pt-card-head"><h2>{title}</h2><span className="pt-muted pt-small">{euro0.format(total)}</span></div>
            {data.length === 0 ? <div className="pt-muted pt-small">Nothing in this period.</div> : (
                <ResponsiveContainer width="100%" height={Math.max(140, data.length * 34 + 20)}>
                    <BarChart data={data} layout="vertical" margin={{ top: 0, right: 90, bottom: 0, left: 0 }}>
                        <XAxis type="number" hide />
                        <YAxis type="category" dataKey="name" width={170} fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip formatter={(v: any) => [euro.format(Number(v)), 'Total']} cursor={{ fill: '#F7F4F2' }} />
                        <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} barSize={18}>
                            <LabelList dataKey="value" position="right" formatter={(v: any) => euro0.format(Number(v))} fontSize={11} fill={INK} stroke="none" />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            )}
        </div>
    );
}

// Cash Flow → Société Générale overview: figures, charts and the list of imported movements
export function SgOverview({ version, onImport }: { version: number, onImport: () => void }) {
    const [period, setPeriod] = useState<Period>('all');
    const [custom, setCustom] = useState({ from: '', to: '' });
    const [movements, setMovements] = useState<BankMovement[]>([]);
    const [statements, setStatements] = useState<BankStatementInfo[]>([]);
    const [categories, setCategories] = useState<BankCategories | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('all');
    const [query, setQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [page, setPage] = useState(0);
    const [reload, setReload] = useState(0);

    const range = periodRange(period, custom);
    useEffect(() => {
        let cancelled = false;
        setLoading(true);
        Promise.all([fetchBankMovements(range.from, range.to), categories ? Promise.resolve(categories) : fetchBankCategories()])
            .then(([data, cats]) => { if (cancelled) return; setMovements(data.movements); setStatements(data.statements); setCategories(cats); setError(null); })
            .catch((e) => { if (!cancelled) setError(e.message); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [range.from, range.to, version, reload]);

    useEffect(() => { setPage(0); }, [tab, query, categoryFilter, period, custom.from, custom.to]);

    const income = movements.filter((m) => m.direction === 'income');
    const expenses = movements.filter((m) => m.direction === 'expense');
    const sum = (l: BankMovement[]) => l.reduce((s, m) => s + m.amount, 0);
    const totalIncome = sum(income), totalExpense = sum(expenses);
    const lastStatement = [...statements].filter((s) => s.closingBalance !== undefined && s.closingBalance !== null)
        .sort((a, b) => String(b.periodEnd).localeCompare(String(a.periodEnd)))[0];

    const monthly = useMemo(() => {
        const map = new Map<string, { income: number, expense: number }>();
        movements.forEach((m) => {
            const k = m.date.slice(0, 7);
            const row = map.get(k) || { income: 0, expense: 0 };
            row[m.direction] += m.amount;
            map.set(k, row);
        });
        return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => ({
            month: monthLabel(k),
            Income: Math.round(v.income * 100) / 100,
            Expenses: Math.round(v.expense * 100) / 100,
            Net: Math.round((v.income - v.expense) * 100) / 100,
        }));
    }, [movements]);

    const rows = useMemo(() => {
        const q = normalize(query.trim());
        return movements
            .filter((m) => (tab === 'all' || m.direction === tab) && (!categoryFilter || m.category === categoryFilter) &&
                (!q || normalize(`${m.counterparty} ${m.description} ${m.category}`).includes(q)))
            .sort((a, b) => b.date.localeCompare(a.date));
    }, [movements, tab, query, categoryFilter]);
    const pageRows = rows.slice(page * PAGE, page * PAGE + PAGE);
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE));

    const categoryOptions = useMemo(() => [...new Set(movements.filter((m) => tab === 'all' || m.direction === tab).map((m) => m.category))].sort(), [movements, tab]);

    const changeCategory = async (m: BankMovement, category: string) => {
        setMovements((prev) => prev.map((x) => (x._id === m._id ? { ...x, category, categorySource: 'user' } : x)));
        try { await updateMovementCategory(m._id, category); } catch (e: any) { setError(e.message); setReload((r) => r + 1); }
    };
    const removeMovement = async (m: BankMovement) => {
        if (!window.confirm(`Delete "${m.counterparty}" (${euro.format(m.amount)}, ${fmtDate(m.date)})?`)) return;
        try { await deleteMovement(m._id); setMovements((prev) => prev.filter((x) => x._id !== m._id)); } catch (e: any) { setError(e.message); }
    };
    const undoImport = async (s: BankStatementInfo) => {
        if (!window.confirm(`Undo the import of ${s.fileName || 'this statement'} (${fmtDate(s.periodStart)} → ${fmtDate(s.periodEnd)})? Its ${s.linesImported ?? ''} movements will be deleted.`)) return;
        try { await deleteStatement(s._id); setReload((r) => r + 1); } catch (e: any) { setError(e.message); }
    };

    if (!loading && movements.length === 0 && period === 'all' && statements.length === 0) {
        return (
            <div className="pt-card pt-empty">
                <div style={{ fontSize: 17, fontWeight: 700, color: INK }}>No bank movements yet</div>
                <div style={{ marginTop: 6 }}>Import your first Société Générale statement to see income, expenses and charts here.</div>
                <button className="pt-btn pt-btn-primary" style={{ marginTop: 16 }} onClick={onImport}>Import statement</button>
            </div>
        );
    }

    return (
        <div className="pt-stack">
            {/* Filters: one row above the charts */}
            <div className="pt-toolbar" style={{ marginBottom: 0 }}>
                <Segmented
                    value={period}
                    onChange={setPeriod}
                    options={[{ value: 'all', label: 'All time' }, { value: 'year', label: 'This year' }, { value: '12m', label: 'Last 12 months' }, { value: 'custom', label: 'Custom' }]}
                    ariaLabel="Period"
                />
                {period === 'custom' && (
                    <>
                        <input className="pt-input" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="From" />
                        <span className="pt-muted">→</span>
                        <input className="pt-input" type="date" value={custom.to} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="To" />
                    </>
                )}
                {loading && <span className="pt-muted pt-small">Loading…</span>}
            </div>
            {error && <div className="pt-alert pt-alert-red">{error}</div>}

            <div className="pt-kpis">
                <div className="pt-kpi" style={{ background: '#fff', boxShadow: 'var(--pt-shadow)' }}><div className="pt-kpi-label">Income · {income.length}</div><div className="pt-kpi-value pt-pos">{euro.format(totalIncome)}</div></div>
                <div className="pt-kpi" style={{ background: '#fff', boxShadow: 'var(--pt-shadow)' }}><div className="pt-kpi-label">Expenses · {expenses.length}</div><div className="pt-kpi-value pt-neg">{euro.format(totalExpense)}</div></div>
                <div className="pt-kpi" style={{ background: '#fff', boxShadow: 'var(--pt-shadow)' }}><div className="pt-kpi-label">Net</div><div className={`pt-kpi-value ${totalIncome - totalExpense >= 0 ? 'pt-pos' : 'pt-neg'}`}>{euro.format(totalIncome - totalExpense)}</div></div>
                <div className="pt-kpi" style={{ background: '#fff', boxShadow: 'var(--pt-shadow)' }}>
                    <div className="pt-kpi-label">Account balance</div>
                    <div className="pt-kpi-value">{lastStatement ? euro.format(lastStatement.closingBalance as number) : '—'}</div>
                    {lastStatement && <div className="pt-kpi-sub">on {fmtDate(lastStatement.periodEnd)} (latest statement)</div>}
                </div>
            </div>

            <div className="pt-card">
                <div className="pt-card-head"><h2>Income vs expenses per month</h2><span className="pt-muted pt-small">Net = income − expenses</span></div>
                {monthly.length === 0 ? <div className="pt-muted pt-small">Nothing in this period.</div> : (
                    <ResponsiveContainer width="100%" height={320}>
                        <ComposedChart data={monthly} margin={{ top: 10, right: 16, bottom: 0, left: 8 }} barGap={2}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECE7E3" />
                            <XAxis dataKey="month" fontSize={12} tickLine={false} />
                            <YAxis tickFormatter={(v) => euro0.format(v)} fontSize={11} width={84} tickLine={false} axisLine={false} />
                            <Tooltip formatter={(v: any, name: any) => [euro.format(Number(v)), name]} cursor={{ fill: '#F7F4F2' }} />
                            <Legend iconType="circle" wrapperStyle={{ fontSize: 13 }} />
                            <Bar dataKey="Income" fill={INCOME} radius={[4, 4, 0, 0]} maxBarSize={44} />
                            <Bar dataKey="Expenses" fill={EXPENSE} radius={[4, 4, 0, 0]} maxBarSize={44} />
                            <Line dataKey="Net" stroke={INK} strokeWidth={2} dot={{ r: 4, fill: INK, stroke: '#fff', strokeWidth: 2 }} />
                        </ComposedChart>
                    </ResponsiveContainer>
                )}
            </div>

            <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                <CategoryChart title="Income by category" data={breakdown(income)} color={INCOME} total={totalIncome} />
                <CategoryChart title="Expenses by category" data={breakdown(expenses)} color={EXPENSE} total={totalExpense} />
            </div>

            {/* Movements list, like the Transactions page */}
            <div>
                <div className="pt-tabs" role="tablist" style={{ marginTop: 0 }}>
                    {([['all', 'All', movements.length], ['income', 'Income', income.length], ['expense', 'Expenses', expenses.length]] as [Tab, string, number][]).map(([id, label, n]) => (
                        <button key={id} role="tab" aria-selected={tab === id} className={`pt-tab${tab === id ? ' active' : ''}`} onClick={() => { setTab(id); setCategoryFilter(''); }}>
                            {label}<span className="pt-badge">{n}</span>
                        </button>
                    ))}
                </div>
                <div className="pt-toolbar">
                    <input className="pt-input" type="search" placeholder="Search counterparty or description…" value={query} onChange={(e) => setQuery(e.target.value)} style={{ minWidth: 280 }} aria-label="Search movements" />
                    <select className="pt-input" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Category filter">
                        <option value="">All categories</option>
                        {categoryOptions.map((c) => <option key={c} value={c}>{c}</option>)}
                    </select>
                    <span className="pt-muted pt-small" style={{ marginLeft: 'auto' }}>
                        {rows.length.toLocaleString('en-GB')} movement{rows.length === 1 ? '' : 's'} · <span className="pt-pos">+{euro.format(sum(rows.filter((r) => r.direction === 'income')))}</span> · <span className="pt-neg">−{euro.format(sum(rows.filter((r) => r.direction === 'expense')))}</span>
                    </span>
                </div>
                <div className="pt-table-card">
                    {pageCount > 1 && (
                        <div className="pt-pager">
                            <button className="btn btn-sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>‹ Previous</button>
                            <span>Page {page + 1} of {pageCount}</span>
                            <button className="btn btn-sm" disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}>Next ›</button>
                        </div>
                    )}
                    <table>
                        <thead>
                            <tr><th>Date</th><th>Counterparty</th><th>Category</th><th className="pt-num">Income</th><th className="pt-num">Expense</th><th style={{ width: 44 }}></th></tr>
                        </thead>
                        <tbody>
                            {pageRows.map((m) => (
                                <tr key={m._id}>
                                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(m.date)}</td>
                                    <td style={{ maxWidth: 460 }}>
                                        <div style={{ fontWeight: 600 }}>{m.counterparty}</div>
                                        <div className="pt-muted" style={{ fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={m.description}>{m.description}</div>
                                    </td>
                                    <td style={{ minWidth: 210 }}>
                                        <select className="pt-input" style={{ height: 34, padding: '4px 8px', width: '100%', borderColor: m.category === categories?.uncategorised ? '#F5C842' : undefined }} value={m.category} onChange={(e) => changeCategory(m, e.target.value)} aria-label="Category">
                                            {(categories ? [categories.uncategorised, ...categories[m.direction]] : [m.category]).map((c) => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </td>
                                    <td className="pt-num pt-pos">{m.direction === 'income' ? euro.format(m.amount) : ''}</td>
                                    <td className="pt-num pt-neg">{m.direction === 'expense' ? euro.format(m.amount) : ''}</td>
                                    <td><button className="pt-point-remove" title="Delete" aria-label="Delete movement" onClick={() => removeMovement(m)}>×</button></td>
                                </tr>
                            ))}
                            {pageRows.length === 0 && <tr><td colSpan={6} className="pt-muted" style={{ textAlign: 'center' }}>{loading ? 'Loading…' : 'No movements match.'}</td></tr>}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="pt-card">
                <div className="pt-card-head"><h2>Imported statements</h2><span className="pt-muted pt-small">{statements.length}</span></div>
                <div className="pt-table-card" style={{ boxShadow: 'none', border: '1px solid #ECE7E3' }}>
                    <table>
                        <thead><tr><th>Period</th><th>File</th><th className="pt-num">Closing balance</th><th className="pt-num">Movements</th><th>Imported</th><th></th></tr></thead>
                        <tbody>
                            {[...statements].sort((a, b) => String(b.periodStart).localeCompare(String(a.periodStart))).map((s) => (
                                <tr key={s._id}>
                                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(s.periodStart)} → {fmtDate(s.periodEnd)}</td>
                                    <td>{s.fileName || '—'}</td>
                                    <td className="pt-num">{s.closingBalance === undefined || s.closingBalance === null ? '—' : euro.format(s.closingBalance)}</td>
                                    <td className="pt-num">{s.linesImported ?? '—'}</td>
                                    <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(s.createdAt)}</td>
                                    <td><button className="pt-btn pt-btn-danger pt-btn-sm" onClick={() => undoImport(s)}>Undo import</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
