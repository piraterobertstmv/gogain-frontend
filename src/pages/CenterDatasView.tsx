import "./CenterDatasView.css"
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
    return <>
    <div style={{ display: "flex", flexWrap: "wrap", flexDirection: "column" }}>
        <div style={{ marginTop: "1vh", marginLeft: "1vw" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between"}}>
                <span style={{ fontSize: "2em", marginLeft: "2vw", fontWeight: "600" }}>All</span>

            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                {Object.entries(dataToView).map(([key, value]: any) => (
                    key === "all" && <CenterDatasTable value={value} name={key} data={data} />
                ))}
                <div style={{ width: "-webkit-fill-available", display: "flex", justifyContent: "center" }}>
                    <img style={{ height: '130px' }} src={goGain} alt="GoGain" />
                </div>
            </div>
        </div>

        <div style={{ marginTop: "1vh", marginLeft: "1vw" }}>
            <span style={{ fontSize: "2em", marginLeft: "2vw", fontWeight: "600" }}>GoGain</span>
            <div style={{ display: "flex", flexWrap: "wrap" }}>
            {Object.entries(dataToView).map(([key, value]: any) => (
                (findNameWithId(data, key, "center") === "BOSQUET" || findNameWithId(data, key, "center") === "CORPORATE" || findNameWithId(data, key, "center") === "APP" || findNameWithId(data, key, "center") === "DIGITAL (GAIN ONE)") && <CenterDatasTable value={value} name={key} data={data} />
            ))}
            </div>
        </div>

        <TopClients data={data} />
    </div>
    </>
}