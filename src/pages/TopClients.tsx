import { useState } from 'react';
import Modal from 'react-bootstrap/Modal';
import { findNameWithId } from '../tools/tools';
import { useTopClients } from '../services/serverData';

const euro = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Birthdates are saved as midnight French time, so show them in Paris time (DD/MM/YYYY)
const parisDate = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", day: "2-digit", month: "2-digit", year: "numeric" });
function formatBirthdate(value: any): string {
    if (!value) return "";
    const date = new Date(value);
    return isNaN(date.getTime()) ? "" : parisDate.format(date);
}

// "YYYY-MM" helpers
function currentMonth(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month: string, delta: number): string {
    const [year, m] = month.split('-').map(Number);
    const date = new Date(year, m - 1 + delta, 1);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthRange(month: string) {
    const [year, m] = month.split('-').map(Number);
    const lastDay = new Date(year, m, 0).getDate();
    return { from: `${month}-01`, to: `${month}-${String(lastDay).padStart(2, '0')}` };
}

function monthLabel(month: string): string {
    const [year, m] = month.split('-').map(Number);
    return new Date(year, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
}

// "Top 10 clients": patients who spent the most (amounts INCLUDING taxes), all time or for one month
export function TopClients({ data }: { data: any }) {
    const [tab, setTab] = useState<'historical' | 'month'>('historical');
    const [month, setMonth] = useState<string>(currentMonth());
    const params = tab === 'historical' ? { limit: 10 } : { ...monthRange(month), limit: 10 };
    const { clients, loading, error } = useTopClients(params);

    // Client whose details are shown in the popup (with their row of the table)
    const [selected, setSelected] = useState<{ row: any, client: any } | null>(null);
    const openClient = (row: any) => {
        const client = (data?.client || []).find((c: any) => c._id === row.client) || null;
        setSelected({ row, client });
    };

    const arrowStyle = { cursor: "pointer", border: "1px solid #DEDEDE", backgroundColor: "#FFFFFF", borderRadius: "8px", padding: "4px 12px", fontSize: "16px" };
    const tabStyle = (active: boolean) => ({
        cursor: "pointer",
        whiteSpace: "nowrap" as const,
        fontSize: "16px",
        backgroundColor: "#FFFFFF",
        border: active ? "1px solid #D95213" : "1px solid #DEDEDE",
        borderRadius: "8px",
        padding: "6px 14px",
    });

    return (
        <div style={{ marginTop: "1vh", marginLeft: "1vw", marginBottom: "3vw" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "1vw", flexWrap: "wrap" }}>
                <span style={{ fontSize: "2em", marginLeft: "2vw", fontWeight: "600" }}>Top 10 clients</span>
                <span style={tabStyle(tab === 'historical')} onClick={() => setTab('historical')}>Historical</span>
                <span style={tabStyle(tab === 'month')} onClick={() => setTab('month')}>Monthly</span>
                {tab === 'month' && (
                    <div style={{ display: "flex", alignItems: "center", gap: "0.5vw" }}>
                        <button type="button" aria-label="Previous month" style={arrowStyle} onClick={() => setMonth(shiftMonth(month, -1))}>‹</button>
                        <input
                            style={{ width: "11vw" }}
                            aria-label="Month"
                            type="month"
                            value={month}
                            onChange={(e) => { if (e.target.value) setMonth(e.target.value) }}
                            className="form-control"
                        />
                        <button type="button" aria-label="Next month" style={arrowStyle} onClick={() => setMonth(shiftMonth(month, 1))}>›</button>
                    </div>
                )}
                <span style={{ color: "rgb(115, 106, 101)", fontSize: "14px" }}>
                    {tab === 'historical' ? 'All time' : monthLabel(month)} · amounts including taxes
                </span>
            </div>

            <div className="table-container" style={{ maxWidth: "60vw" }}>
                {error ? (
                    <div className="alert alert-danger" style={{ margin: "1vw" }}>Could not load top clients: {error}</div>
                ) : (
                    <table>
                        <thead>
                            <tr>
                                <th style={{ width: "8%" }}>#</th>
                                <th style={{ textAlign: "left" }}>Client</th>
                                <th>Visits</th>
                                <th>Total spent</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading && clients.length === 0 ? (
                                <tr><td colSpan={4} style={{ color: "rgb(115, 106, 101)" }}>Loading…</td></tr>
                            ) : clients.length === 0 ? (
                                <tr><td colSpan={4} style={{ color: "rgb(115, 106, 101)" }}>No client revenue {tab === 'month' ? `in ${monthLabel(month)}` : 'yet'}.</td></tr>
                            ) : clients.map((row, index) => (
                                <tr key={row.client} onClick={() => openClient(row)} title="Show client details" style={{ opacity: loading ? 0.5 : 1, cursor: "pointer" }}>
                                    <td className="highlight">{index + 1}</td>
                                    <td style={{ textAlign: "left", color: "#D95213", textDecoration: "underline" }}>{findNameWithId(data, row.client, "client") || row.client}</td>
                                    <td>{row.count}</td>
                                    <td className="highlight">{euro.format(row.total)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>

            <Modal show={selected !== null} onHide={() => setSelected(null)} centered>
                <Modal.Header closeButton>
                    <Modal.Title>
                        {selected?.client ? `${selected.client.firstName ?? ""} ${selected.client.lastName ?? ""}`.trim() : "Client"}
                    </Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    {selected && !selected.client ? (
                        <div style={{ color: "rgb(115, 106, 101)" }}>This client's details could not be found.</div>
                    ) : selected && (
                        <table style={{ width: "100%" }}>
                            <tbody>
                                {([
                                    ["First name", selected.client.firstName],
                                    ["Last name", selected.client.lastName],
                                    ["Email", selected.client.email ? <a href={`mailto:${selected.client.email}`}>{selected.client.email}</a> : ""],
                                    ["Phone number", selected.client.phoneNumber ? <a href={`tel:${selected.client.phoneNumber}`}>{selected.client.phoneNumber}</a> : ""],
                                    ["Secondary phone", selected.client.secondaryPhoneNumber],
                                    ["Gender", selected.client.gender],
                                    ["Birthdate", formatBirthdate(selected.client.birthdate)],
                                    ["Address", selected.client.address],
                                    ["Zipcode", selected.client.zipcode],
                                    ["City", selected.client.city],
                                    [tab === 'historical' ? "Total spent (all time)" : `Total spent (${monthLabel(month)})`, euro.format(selected.row.total)],
                                    ["Visits", selected.row.count],
                                ] as [string, any][]).map(([label, value]) => (
                                    <tr key={label}>
                                        <td style={{ textAlign: "left", padding: "8px 10px", color: "rgb(115, 106, 101)", width: "45%" }}>{label}</td>
                                        <td style={{ textAlign: "left", padding: "8px 10px" }}>{value === undefined || value === null || value === "" ? "—" : value}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </Modal.Body>
            </Modal>
        </div>
    );
}
