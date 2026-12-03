import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts"
import { findNameWithId } from '../../tools/tools';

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

    const handleCheckboxChange = (item: string) => {
        funcFilter((prev: string[]) => prev.includes(item) ? prev.filter((id) => id !== item) : [...prev, item])
    }

    const handleAllCheckboxChange = () => {
        funcFilter(allCheck ? [] : employes)
    }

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

    const arrowStyle = { cursor: "pointer", border: "1px solid #DEDEDE", backgroundColor: "#FFFFFF", borderRadius: "8px", padding: "6px 12px", fontSize: "16px" }

    return <>
        <div style={{ display: "flex", width:"80vw" , flexDirection: "column", alignItems: "flex-start", margin:"1vw 3vw 3vw 3vw", backgroundColor: "#FFFFFF", borderRadius: "8px", height: "max-content", boxShadow: "0px 0px 4px 0px #00000040"}}>
            <div style={{ display: "flex", marginBottom: "1vh", marginTop: "1vh", flexDirection: "column", width: "100%" }}>
                <div style={{ display: "flex", alignItems: "center" }}>
                    <div style={{ margin: "2vw 2vw 1vh 2vw" }}>
                        <strong style={{ fontSize: "18px" }} >Revenue per employe</strong>
                    </div>

                </div>
                {/* Month picker: previous / month / next */}
                <div style={{ display: "flex", alignItems: "center", padding: "1vw 2vw", gap: "0.6vw" }}>
                    <button type="button" aria-label="Previous month" style={arrowStyle} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
                    <input
                        style={{ width: "12vw" }}
                        aria-label="Month"
                        type="month"
                        value={month}
                        onChange={(e) => { if (e.target.value) setMonth(e.target.value) }}
                        className="form-control"
                    />
                    <button type="button" aria-label="Next month" style={arrowStyle} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
                    <span style={{ marginLeft: "1vw", color: "rgb(115, 106, 101)", fontSize: "14px" }}>
                        {monthLabel(month)} · total {euro.format(total)}
                    </span>
                </div>
            </div>
            {/* Employee checkboxes (they wrap across the card), then the chart below at full width */}
            <div style={{ margin: "0 1vw 0 1vw " }}>
                    <label style={{ padding: "0vw 0vw 1vw 1vw" }} className="custom-checkbox">
                        <input
                            type="checkbox"
                            checked={allCheck}
                            onChange={handleAllCheckboxChange}
                            style={{ marginRight: "5px" }}
                        />
                        <span style={{ backgroundColor: allCheck ? `#C0FEC2` : "transparent", borderColor: allCheck ? `#67D46A`  : "black", borderWidth: "1px" }} className="checkmark"></span>
                        <span style={{ fontSize: "14px" }}>All</span>
                    </label>

                    {employes.map((employe: string, index: number) => (
                        <label key={employe} style={{ padding: "0vw 0vw 1vw 1vw" }} className="custom-checkbox">
                            <input
                                type="checkbox"
                                checked={filterData.includes(employe)}
                                onChange={() => handleCheckboxChange(employe)}
                                style={{ marginRight: "5px" }}
                            />
                            <span style={{ backgroundColor: filterData.includes(employe) ? `#${colors[index % 8]}` : "transparent", borderColor: filterData.includes(employe) ? `#${colorsStroke[index % 8]}`  : "black", borderWidth: "1px" }} className="checkmark"></span>
                            <span style={{ fontSize: "14px" }} >{findNameWithId(data, employe, "users")}</span>
                        </label>
                    ))}
            </div>
            <div style={{ width: "100%", padding: "1vw 2vw 2vw 1vw", boxSizing: "border-box" }}>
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
    </>
}
