import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { findNameWithId } from '../../tools/tools';
import { ToggleChips } from '../../components/ui';

const colors = ["FF9D70", "FFDDCD", "E5AB90", "CA7852", "202864", "5461C7", "6CBDFF", "5396D4"]
const colorsStroke = ["D95213", "E9A98C", "BF8062", "934F30", "141940", "29358F", "3284C7", "2E6293"]

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 })

// "YYYY-MM" shifted by `delta` months
function shiftMonth(month: string, delta: number): string {
    const [year, m] = month.split('-').map(Number)
    const date = new Date(year, m - 1 + delta, 1)
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`
}

function monthLabel(month: string): string {
    const [year, m] = month.split('-').map(Number)
    const label = new Date(year, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })
    return label.charAt(0).toUpperCase() + label.slice(1)
}

// Revenue (excl. taxes) per employee for one month, as bars.
// `employes` = employees this user may see; `filterData` = the ticked ones;
// `dataFiltered` = [{ name: workerId, value }] for the ticked employees in `month` ("YYYY-MM").
export function RevenuePerEmploye({ data, employes, dataFiltered, funcFilter, filterData, month, setMonth } : { data: any, employes: string[], dataFiltered: any[], funcFilter: any, filterData: string[], month: string, setMonth: (month: string) => void }) {
    const allCheck = employes.length > 0 && employes.every((id) => filterData.includes(id))

    // One bar per employee with revenue that month, highest first; colour = the employee's checkbox colour
    const bars = dataFiltered
        .filter((item: any) => item.value !== 0)
        .map((item: any) => {
            const index = employes.indexOf(item.name)
            return {
                id: item.name,
                name: findNameWithId(data, item.name, "users"),
                value: item.value,
                fill: `#${colors[(index < 0 ? 0 : index) % 8]}`,
                stroke: `#${colorsStroke[(index < 0 ? 0 : index) % 8]}`,
            }
        })
        .sort((a: any, b: any) => b.value - a.value)
    const total = bars.reduce((sum: number, bar: any) => sum + bar.value, 0)

    return (
        <div className="pt-card">
            <div className="pt-card-head">
                <div className="pt-card-tools">
                    <h2>Revenue per employee</h2>
                    {/* Month picker: previous / month / next */}
                    <button type="button" aria-label="Previous month" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
                    <input className="pt-input" aria-label="Month" type="month" value={month} onChange={(e) => { if (e.target.value) setMonth(e.target.value) }} />
                    <button type="button" aria-label="Next month" className="pt-btn pt-btn-ghost pt-btn-sm" onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
                </div>
                <div className="pt-muted pt-small">{monthLabel(month)} · total <b style={{ color: '#2B2522' }}>{euro.format(total)}</b></div>
            </div>
            <ToggleChips
                items={employes.map((id, index) => ({ id, label: findNameWithId(data, id, "users"), color: `#${colors[index % 8]}` }))}
                selected={filterData}
                onToggle={(id) => funcFilter((prev: string[]) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])}
                onToggleAll={() => funcFilter(allCheck ? [] : employes)}
            />
            <div style={{ width: "100%", marginTop: 18 }}>
                    {bars.length === 0 ? (
                        <div style={{ color: "rgb(115, 106, 101)", padding: "2vw", textAlign: "center" }}>No revenue for the selected employees in {monthLabel(month)}.</div>
                    ) : (
                        // Vertical bars, one per employee; names are tilted when there are many
                        <ResponsiveContainer width="100%" height={360}>
                            <BarChart data={bars} margin={{ top: 25, right: 20, bottom: bars.length > 6 ? 50 : 10, left: 20 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                <XAxis
                                    dataKey="name"
                                    interval={0}
                                    fontSize={12}
                                    angle={bars.length > 6 ? -30 : 0}
                                    textAnchor={bars.length > 6 ? "end" : "middle"}
                                />
                                <YAxis tickFormatter={(v) => euro.format(v)} fontSize={11} width={80} />
                                <Tooltip formatter={(v: any) => [euro.format(Number(v)), "Revenue"]} cursor={{ fill: "#F5F5F5" }} />
                                <Bar dataKey="value" radius={[6, 6, 0, 0]} maxBarSize={70}>
                                    {bars.map((bar: any) => <Cell key={bar.id} fill={bar.fill} stroke={bar.stroke} />)}
                                    <LabelList dataKey="value" position="top" formatter={(v: any) => euro.format(Number(v))} fontSize={11} fill="#3D3D3D" stroke="none" />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    )}
            </div>
        </div>
    )
}
