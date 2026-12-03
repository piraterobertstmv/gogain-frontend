import { findNameWithId } from '../tools/tools';

const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
const pct = (v: any) => `${Number(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`;

// Month and accumulated figures of one center (or "all")
export function CenterDatasTable({ value, name, data }: { value: any, name: any, data: any }) {
    const resultCls = (v: number) => (v >= 0 ? 'pt-pos' : 'pt-neg');
    return (
        <div className="pt-kpi" style={{ background: '#fff', border: '1px solid #ECE7E3' }}>
            <h3 style={{ marginBottom: 12 }}>{name === "all" ? "All" : findNameWithId(data, name, "center")}</h3>
            <table className="pt-metric-table">
                <thead>
                    <tr><th></th><th>Month</th><th>Accumulated</th></tr>
                </thead>
                <tbody>
                    <tr><td>Revenue</td><td>{euro.format(value.month.income)}</td><td>{euro.format(value.accumulated.income)}</td></tr>
                    <tr><td>Costs</td><td>{euro.format(value.month.costs)}</td><td>{euro.format(value.accumulated.costs)}</td></tr>
                    <tr>
                        <td>Result</td>
                        <td className={resultCls(value.month.profit)}>{euro.format(value.month.profit)}</td>
                        <td className={resultCls(value.accumulated.profit)}>{euro.format(value.accumulated.profit)}</td>
                    </tr>
                    <tr><td>Margin</td><td>{pct(value.month.margin)}</td><td>{pct(value.accumulated.margin)}</td></tr>
                </tbody>
            </table>
        </div>
    )
}
