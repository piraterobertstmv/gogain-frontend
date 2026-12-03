import { CenterDatasTable } from './CenterDatasTable'
import { findNameWithId } from '../tools/tools';
import { useMemo } from 'react';
import { TopClients } from './TopClients';
import { netAmount } from '../tools/finance';
import goGain from '../assets/Logo.png';

// Totals per center from the server (GET /reports/aggregate, grouped by center):
// `allTimeEntries` = everything, `monthEntries` = current month. Both include revenues and
// costs from both collections, excluding taxes.
function createDataToView(data: any, allTimeEntries: any[], monthEntries: any[]) {
    let dataToView: any = {
        all: { month: { income: 0, costs: 0, profit: 0, margin: 0 }, accumulated: { income: 0, costs: 0, profit: 0, margin: 0 }}
    }

    const totals = new Map<string, { incomeMonth: number, costsMonth: number, incomeAll: number, costsAll: number }>()
    const add = (entries: any[], incomeKey: 'incomeAll' | 'incomeMonth', costsKey: 'costsAll' | 'costsMonth') => {
        entries.forEach((entry: any) => {
            const t = totals.get(entry.center) ?? { incomeMonth: 0, costsMonth: 0, incomeAll: 0, costsAll: 0 }
            if (entry.typeOfTransaction === "revenue") t[incomeKey] += netAmount(entry)
            else t[costsKey] += netAmount(entry)
            totals.set(entry.center, t)
        })
    }
    add(allTimeEntries, 'incomeAll', 'costsAll')
    add(monthEntries, 'incomeMonth', 'costsMonth')

    for (let i = 0; i < data.center.length; i++) {
        const t = totals.get(data.center[i]._id) ?? { incomeMonth: 0, costsMonth: 0, incomeAll: 0, costsAll: 0 }
        const incomePerMonth = t.incomeMonth
        const costsPerMonth = t.costsMonth
        const incomeAccumul = t.incomeAll
        const costsAccumul = t.costsAll

        dataToView[data.center[i]._id] = {
            month: { 
                income: parseFloat((incomePerMonth).toFixed(2)), 
                costs: parseFloat((costsPerMonth).toFixed(2)), 
                profit: parseFloat((incomePerMonth - costsPerMonth).toFixed(2)), 
                margin: incomePerMonth == 0 ? "0" : parseFloat((((incomePerMonth - costsPerMonth) / incomePerMonth) * 100).toFixed(2))
            }, 
            accumulated: { 
                income: parseFloat((incomeAccumul).toFixed(2)), 
                costs: parseFloat((costsAccumul).toFixed(2)), 
                profit: parseFloat((incomeAccumul - costsAccumul).toFixed(2)), 
                margin: incomeAccumul == 0 ? "0" : parseFloat((((incomeAccumul - costsAccumul) / incomeAccumul) * 100).toFixed(2))
            } 
        }
    }

    let incomeAll = 0
    let costsAll = 0
    let incomeAllMonth = 0
    let costsAllMonth = 0

    Object.entries(dataToView).forEach(([_, value]: any) => {
        incomeAll += value.accumulated.income
        costsAll += value.accumulated.costs
        incomeAllMonth += value.month.income
        costsAllMonth += value.month.costs
    })

    dataToView.all = { 
        month: { 
            income: parseFloat((incomeAllMonth).toFixed(2)), 
            costs: parseFloat((costsAllMonth).toFixed(2)), 
            profit: parseFloat((incomeAllMonth - costsAllMonth).toFixed(2)), 
            margin: incomeAllMonth == 0 ? "0" : parseFloat((((incomeAllMonth - costsAllMonth) / incomeAllMonth) * 100).toFixed(2))
        },
        accumulated: { 
            income: parseFloat((incomeAll).toFixed(2)), 
            costs: parseFloat((costsAll).toFixed(2)), 
            profit: parseFloat((incomeAll - costsAll).toFixed(2)), 
            margin: incomeAll == 0 ? "0" : parseFloat((((incomeAll - costsAll) / incomeAll) * 100).toFixed(2))
        }}

    return dataToView
}

export function CenterDatasView({ data, allTimeEntries, monthEntries } : { data: any, allTimeEntries: any[], monthEntries: any[] }) {
    const dataToView: any = useMemo(() => createDataToView(data, allTimeEntries, monthEntries), [data, allTimeEntries, monthEntries])
    // const dataToView: any = concentrateData(data, dataToViewRaw)
    const all = dataToView.all;
    const goGainCenters = Object.keys(dataToView).filter((key) =>
        ["BOSQUET", "CORPORATE", "APP", "DIGITAL (GAIN ONE)"].includes(findNameWithId(data, key, "center")));
    const kpi = (label: string, month: number, accumulated: number, format: (v: number) => string, cls = '') => (
        <div className="pt-kpi">
            <div className="pt-kpi-label">{label} · this month</div>
            <div className={`pt-kpi-value ${cls}`}>{format(month)}</div>
            <div className="pt-kpi-sub">Accumulated: <b>{format(accumulated)}</b></div>
        </div>
    );
    const euro = (v: number) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(v || 0);
    const pct = (v: any) => `${Number(v || 0).toLocaleString('fr-FR', { maximumFractionDigits: 1 })}%`;

    return (
        <div className="pt-stack">
            <div className="pt-card">
                <div className="pt-card-head">
                    <div>
                        <h2>All centers</h2>
                        <div className="pt-muted pt-small">Amounts excluding taxes</div>
                    </div>
                    <img style={{ height: '90px', marginRight: '2vw' }} src={goGain} alt="GoGain" />
                </div>
                {all && (
                    <div className="pt-kpis">
                        {kpi('Revenue', all.month.income, all.accumulated.income, euro)}
                        {kpi('Costs', all.month.costs, all.accumulated.costs, euro)}
                        {kpi('Result', all.month.profit, all.accumulated.profit, euro, all.month.profit >= 0 ? 'pt-pos' : 'pt-neg')}
                        {kpi('Margin', all.month.margin, all.accumulated.margin, pct)}
                    </div>
                )}
            </div>

            <div className="pt-card">
                <div className="pt-card-head"><h2>GoGain</h2></div>
                <div className="pt-center-grid">
                    {goGainCenters.map((key) => <CenterDatasTable key={key} value={dataToView[key]} name={key} data={data} />)}
                </div>
            </div>

            <TopClients data={data} />
        </div>
    )
}