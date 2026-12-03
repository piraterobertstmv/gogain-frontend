import './Settings.css'
import { findNameWithId } from '../tools/tools';
import { getAllEntries } from '../tools/finance';
import { fetchCollection } from '../services/api';
import { useState } from 'react';

export function Reports({ data } : { data: any }) {
    const names = [
        "index",
        "date",
        "center",
        "client",
        "amount with taxes",
        "amount without taxes",
        "worker",
        "taxes",
        "type of transaction",
        "type of movement",
        "frequency",
        "type of client",
        "service",
    ]

    const [buttonStates, setButtonStates] = useState<Record<string, boolean>>(
        Object.fromEntries(names.map((name) => [name, true]))
    )

    const toggleButton = (name: string) => {
        setButtonStates((prevState) => ({
            ...prevState,
            [name]: !prevState[name],
        }))
    }


    function modifyData(data: any, allData: any) {
        let res: any[] = []

        for (let i = 0; i < data.length; i++) {
            let obj: any = {}

            for (let j = 0; j < names.length; j++) {
                if (buttonStates[names[j]]) {
                    let value: string = ""

                    if (names[j] == "index")
                        value = i.toString()

                    if (names[j] == "center")
                        value = findNameWithId(allData, data[i][names[j]], "center")

                    if (names[j] == "client") {
                        if (data[i]["typeOfClient"] == "client")
                            value = findNameWithId(allData, data[i][names[j]], "client")
                        else
                            value = data[i][names[j]]
                    }

                    if (names[j] == "worker")
                        value = findNameWithId(allData, data[i][names[j]], "users")       

                    if (names[j] == "service") {
                        if (data[i]["typeOfTransaction"] == "cost")
                            value = findNameWithId(allData, data[i][names[j]], "costs")
                        else
                            value = findNameWithId(allData, data[i][names[j]], "service")
                    }

                    if (names[j] == "amount without taxes")
                        value = (data[i]["cost"] / (1 + (data[i]["taxes"] / 100))).toFixed(2).replace('.', ',').toString()

                    if (names[j] == "amount with taxes")
                        value = data[i]["cost"]

                    if (names[j] == "type of transaction")
                        value = data[i]["typeOfTransaction"]

                    if (names[j] == "type of movement")
                        value = data[i]["typeOfMovement"]

                    if (names[j] == "type of client")
                        value = data[i]["typeOfClient"]

                    if (names[j] == "date")
                        value = data[i]["date"].slice(0, 10)

                    if (value === "")
                        value = data[i][names[j]]
                    
                    obj[names[j]] = value
                }
            }

            res.push(obj)
        }

        return res
    }

    function convertArrayToCSV(data: any[]) {
        if (data.length === 0) return "";

        const headers = Object.keys(data[0]);
        const csvRows = data.map((row) => {
            const csvRow = headers.map((header) => {
                // `??` keeps 0 (the old `||` exported zero amounts as empty cells)
                return JSON.stringify(row[header] ?? "")
            })

            return csvRow.join(",")
        }
        );

        return [headers.join(","), ...csvRows].join("\n");
    }
  
    function downloadCSV(data: any[], filename: string = "transactions.csv", allData: any) {
        const csvContent = convertArrayToCSV(modifyData(data, allData));
        // BOM so Excel opens the file as UTF-8 (accents like "OSTÉOPATHIE" display correctly)
        const blob = new Blob(["﻿" + csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.setAttribute("download", filename);
        link.style.visibility = "hidden";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    const [isExporting, setIsExporting] = useState(false)
    const [exportError, setExportError] = useState<string | null>(null)

    async function exportCSV() {
        setIsExporting(true)
        setExportError(null)
        try {
            const [transaction, costTransactions] = await Promise.all([
                fetchCollection('transaction'),
                fetchCollection('costTransactions'),
            ])
            const entries = getAllEntries({ transaction, costTransactions })
                .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
            downloadCSV(entries, "transactions.csv", data)
        } catch (error: any) {
            setExportError(error.message || 'Unknown error')
        } finally {
            setIsExporting(false)
        }
    }

    // ---- Clients export: the stored client details only (no transactions) ----
    const CLIENT_COLUMNS: [string, string][] = [
        ["First Name", "firstName"],
        ["Last Name", "lastName"],
        ["Email", "email"],
        ["Phone Number", "phoneNumber"],
        ["Gender", "gender"],
        ["Birthdate", "birthdate"],
        ["Zipcode", "zipcode"],
        ["City", "city"],
        ["Address", "address"],
    ]

    // Birthdates are saved as midnight French time (22:00/23:00 UTC the day before),
    // so format them in Paris time to get the right day. Output: YYYY-MM-DD.
    const parisDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" })
    function formatBirthdate(value: any): string {
        if (!value) return ""
        const date = new Date(value)
        return isNaN(date.getTime()) ? "" : parisDate.format(date)
    }

    // Standard CSV quoting: wrap in quotes, double any quote inside
    const csvCell = (value: any) => `"${String(value ?? "").replace(/"/g, '""')}"`

    // Placeholder addresses (e.g. "noemail@example.com") mark clients without real contact details: skip them
    const isPlaceholderEmail = (email: any) => String(email ?? "").trim().toLowerCase().endsWith("@example.com")
    const exportableClients: any[] = (data?.client || []).filter((client: any) => !isPlaceholderEmail(client.email))

    function exportClientsCSV() {
        const clients = [...exportableClients].sort((a: any, b: any) =>
            `${a.lastName ?? ""} ${a.firstName ?? ""}`.localeCompare(`${b.lastName ?? ""} ${b.firstName ?? ""}`, "fr", { sensitivity: "base" })
        )
        const header = CLIENT_COLUMNS.map(([label]) => csvCell(label)).join(",")
        const rows = clients.map((client: any) =>
            CLIENT_COLUMNS.map(([, key]) => csvCell(key === "birthdate" ? formatBirthdate(client[key]) : client[key])).join(",")
        )
        const blob = new Blob(["﻿" + [header, ...rows].join("\n")], { type: "text/csv;charset=utf-8;" })
        const url = URL.createObjectURL(blob)
        const link = document.createElement("a")
        link.href = url
        link.setAttribute("download", "clients.csv")
        link.style.visibility = "hidden"
        document.body.appendChild(link)
        link.click()
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
    }

    const clientCount = exportableClients.length

    return <>
        <div style={{ margin: "1vw 2vw 0vw 2vw", paddingBottom: "1.5vw", borderBottom: "1px solid #DEDEDE" }}>
            <div style={{ color: "rgb(115, 106, 101)", marginBottom: "0.5vw" }}>
                Clients list: First Name, Last Name, Email, Phone Number, Gender, Birthdate, Zipcode, City and Address ({clientCount} clients; clients with an "@example.com" email are left out)
            </div>
            <button className="logout-button" style={{ margin: 0 }} disabled={clientCount === 0} onClick={exportClientsCSV}>
                Export clients
            </button>
        </div>
        <div style={{ margin: "1vw 0vw 0vw 0vw"}}>
            <span style={{ margin: "0vw 0vw 0vw 2vw", color: "rgb(115, 106, 101)"}}>
                Select the filters you need in your csv
            </span>
        </div>
        <div style={{ margin: "2vw" }}>
            {names.map((name) => (
                <button
                    key={name}
                    onClick={() => toggleButton(name)}
                    style={{
                        margin: "5px",
                        backgroundColor: buttonStates[name] ? "#C0FEC2" : "rgb(242, 242, 242)",
                        color: "black",
                        padding: "10px 15px",
                        border: "none",
                        borderRadius: "5px",
                        cursor: "pointer",
                    }}
                >
                    {name}
                </button>
            ))}
        </div>
        {/* Revenues and costs from both collections, oldest first. Transactions aren't kept
            in memory any more, so the full lists are downloaded only when exporting. */}
        <button className="logout-button" disabled={isExporting} onClick={exportCSV}>
            {isExporting ? 'Preparing export…' : 'Export'}
        </button>
        {exportError && <div className="alert alert-danger" style={{ margin: "0 2vw" }}>Export failed: {exportError}</div>}
    </>
}