import { CustomBarChart } from "../../components/graphics/CustomBarChart"
import { CustomLineChart } from "../../components/graphics/CustomLineChart"
import { findNameWithId } from '../../tools/tools';
import { Segmented, ToggleChips } from '../../components/ui';
import goGain from '../../assets/Logo.png';

// Same palette as the chart series (index = position of the center in `centers`)
const COLORS = ["DA5214", "3B6FD0", "2E8B57", "9B51B0", "B07D12", "D0437F", "0F95A8", "6B8E23"]

export function FinancialTransaction({ data, centers, dataFiltered, funcFilter, filterData, dateBeg, dateEnd, setDateBeg, setDateEnd, isGraphicView, setIsGraphicView, idButtons, setIdButtons } : { data: any, centers: string[], dataFiltered: any, funcFilter: any, filterData: any, dateBeg: any, dateEnd: any, setDateBeg: any, setDateEnd: any, isGraphicView: any, setIsGraphicView: any, idButtons: any, setIdButtons: any }) {
    // `centers` = the centers this chart may show (passed by the Dashboard); `filterData` = the ticked ones
    const allCheck = centers.length > 0 && centers.every((id) => filterData.includes(id))

    const differenceInDays = Math.abs(new Date(dateBeg).getTime() - new Date(dateEnd).getTime()) / (1000 * 60 * 60 * 24);

    return (
        <div className="pt-card">
            <div className="pt-card-head">
                <div className="pt-card-tools">
                    <h2>Financial transactions</h2>
                    <input className="pt-input" aria-label="From" value={dateBeg.slice(0, 10)} type="date" onChange={(e) => setDateBeg(e.target.value)} />
                    <span className="pt-muted">→</span>
                    <input className="pt-input" aria-label="To" value={dateEnd.slice(0, 10)} type="date" onChange={(e) => setDateEnd(e.target.value)} />
                    <Segmented
                        value={isGraphicView ? 'year' : 'month'}
                        onChange={(v) => setIsGraphicView(v === 'year')}
                        options={[{ value: 'month', label: 'This month' }, { value: 'year', label: 'This year' }]}
                    />
                </div>
                <img style={{ height: '80px', marginRight: '2vw' }} src={goGain} alt="GoGain" />
            </div>

            <div style={{ marginBottom: 14 }}>
                <Segmented
                    large
                    value={Number(idButtons)}
                    onChange={(v) => setIdButtons(v)}
                    options={["Revenue", "Costs", "Result", "Margin"].map((label, i) => ({ value: i, label }))}
                    ariaLabel="Measure"
                />
            </div>

            <ToggleChips
                items={centers.map((id, index) => ({ id, label: findNameWithId(data, id, "center"), color: `#${COLORS[index % 8]}` }))}
                selected={filterData}
                onToggle={(id) => funcFilter((prev: string[]) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])}
                onToggleAll={() => funcFilter(allCheck ? [] : centers)}
            />

            <div style={{ marginTop: 18 }}>
                {differenceInDays <= 31
                    ? <CustomLineChart dataChart={dataFiltered} employes={centers} data={data} colName={"center"}/>
                    : <CustomBarChart dataChart={dataFiltered} centers={centers} data={data} typeOfUnity={idButtons == 3 ? '%' : '€'}/>}
            </div>
        </div>
    )
}
