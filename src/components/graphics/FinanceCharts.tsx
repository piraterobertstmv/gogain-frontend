// Shared finance charts (Cash Flow, Société Générale), in the GoGain brand.
// Revenue / income = green, costs / expenses = GoGain orange (validated pair: colour-blind
// separation + contrast), net = brand black line. One € axis, legend for 2+ series, hover tooltips.
import { Bar, BarChart, CartesianGrid, ComposedChart, LabelList, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export const REVENUE_COLOR = '#2E8B57';
export const COST_COLOR = '#DA5214';
export const NET_COLOR = '#141414';
const GRID = '#E7E7E6';
const AXIS_TEXT = '#6B6B6A';

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const euro0 = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });

export interface FinanceRow { name: string; revenues: number; costs: number; netProfit: number }

// Revenue and cost bars side by side, with the net result as a line
export function FinanceComboChart({ data, height = 340, showNet = true, labels = { revenues: 'Revenue', costs: 'Costs', netProfit: 'Net' } }: {
    data: FinanceRow[]; height?: number; showNet?: boolean; labels?: { revenues: string, costs: string, netProfit: string };
}) {
    // Tilt the labels when they would not fit side by side (many periods or long center names)
    const longest = data.reduce((m, d) => Math.max(m, String(d.name).length), 0);
    const tilt = data.length > 12 || longest * data.length > 100;
    return (
        <ResponsiveContainer width="100%" height={tilt ? height + 50 : height}>
            <ComposedChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 8 }} barGap={2}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                <XAxis dataKey="name" fontSize={12} tickLine={false} stroke={AXIS_TEXT} interval={data.length > 24 ? 'preserveStartEnd' : 0} angle={tilt ? -35 : 0} textAnchor={tilt ? 'end' : 'middle'} height={tilt ? Math.min(150, 20 + longest * 5.6) : 30} />
                <YAxis tickFormatter={(v) => euro0.format(v)} fontSize={11} width={84} tickLine={false} axisLine={false} stroke={AXIS_TEXT} />
                <Tooltip formatter={(v: any, key: any) => [euro.format(Number(v)), (labels as any)[key] || key]} cursor={{ fill: '#F5F5F4' }} />
                <Legend iconType="circle" verticalAlign="top" align="right" wrapperStyle={{ fontSize: 13, paddingBottom: 8 }} formatter={(key: any) => (labels as any)[key] || key} />
                <Bar dataKey="revenues" fill={REVENUE_COLOR} radius={[4, 4, 0, 0]} maxBarSize={44} />
                <Bar dataKey="costs" fill={COST_COLOR} radius={[4, 4, 0, 0]} maxBarSize={44} />
                {showNet && <Line dataKey="netProfit" stroke={NET_COLOR} strokeWidth={2} dot={{ r: 4, fill: NET_COLOR, stroke: '#fff', strokeWidth: 2 }} />}
            </ComposedChart>
        </ResponsiveContainer>
    );
}

// Net result per period as a single line
export function NetLineChart({ data, height = 320 }: { data: { name: string, value: number }[], height?: number }) {
    return (
        <ResponsiveContainer width="100%" height={height}>
            <ComposedChart data={data} margin={{ top: 10, right: 16, bottom: 0, left: 8 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={GRID} />
                <XAxis dataKey="name" fontSize={12} tickLine={false} stroke={AXIS_TEXT} />
                <YAxis tickFormatter={(v) => euro0.format(v)} fontSize={11} width={84} tickLine={false} axisLine={false} stroke={AXIS_TEXT} />
                <Tooltip formatter={(v: any) => [euro.format(Number(v)), 'Net result']} />
                <Line dataKey="value" stroke={NET_COLOR} strokeWidth={2} dot={{ r: 4, fill: NET_COLOR, stroke: '#fff', strokeWidth: 2 }} />
            </ComposedChart>
        </ResponsiveContainer>
    );
}

// Ranked horizontal bars (largest first); everything after `max` is folded into "Other"
export function RankedBars({ data, color, max = 10 }: { data: { name: string, value: number }[], color: string, max?: number }) {
    const sorted = [...data].filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, max);
    const rest = sorted.slice(max).reduce((s, d) => s + d.value, 0);
    if (rest > 0) top.push({ name: 'Other', value: Math.round(rest * 100) / 100 });
    if (top.length === 0) return <div className="pt-muted pt-small">Nothing in this period.</div>;
    return (
        <ResponsiveContainer width="100%" height={Math.max(140, top.length * 34 + 20)}>
            <BarChart data={top} layout="vertical" margin={{ top: 0, right: 96, bottom: 0, left: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={190} fontSize={12} tickLine={false} axisLine={false} stroke={AXIS_TEXT} />
                <Tooltip formatter={(v: any) => [euro.format(Number(v)), 'Total']} cursor={{ fill: '#F5F5F4' }} />
                <Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} barSize={18}>
                    <LabelList dataKey="value" position="right" formatter={(v: any) => euro0.format(Number(v))} fontSize={11} fill={NET_COLOR} stroke="none" />
                </Bar>
            </BarChart>
        </ResponsiveContainer>
    );
}
