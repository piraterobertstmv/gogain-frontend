import { useState, useMemo, useCallback } from 'react';
import { PageHeader } from "../components/ui";
import { SearchIcon } from "./patients/shared";
import { DatabaseForm } from "../components/popup/DatabaseForm";
import { Table } from "../components/table/Table"
import Modal from 'react-bootstrap/Modal';
import type { OnDataChange } from './Application';
import type { CollectionName, DataChange } from '../services/api';

const ALL_BUTTONS = ["users", "client", "center", "service", "costs"];
const NO_FILTERS = { center: [], client: [], worker: [], service: [] };
const NO_COLUMN_FILTERS: string[] = [];

export function Setup({ data, onDataChange, user } : { data: any, onDataChange: OnDataChange, user: any }) {
    const [show, setShow] = useState(false);
    const handleShow = () => setShow(true);

    const [idButtons, setIdButtons] = useState(0);
    const [searchTerm, setSearchTerm] = useState("");

    // Filter buttons based on user permissions
    const isAdmin = user?.isAdmin === true;
    const buttonsName: string[] = useMemo(
        () => isAdmin ? ALL_BUTTONS : ALL_BUTTONS.filter(button => button !== "users"),
        [isAdmin]
    );
    const currentColumn = buttonsName[idButtons] as CollectionName;

    // Called when a form closes. `change` is only set when something was saved/deleted,
    // so cancelling a form no longer reloads anything.
    const handleClose = useCallback((change?: DataChange) => {
        setShow(false)
        if (change) onDataChange(currentColumn, change);
    }, [onDataChange, currentColumn])

    // Filter data based on search term for users table
    const filteredData = useMemo(() => {
        if (buttonsName[idButtons] !== "users" || !searchTerm) {
            return data;
        }

        const filtered = { ...data };
        if (data.users) {
            filtered.users = data.users.filter((user: any) => {
                const searchLower = searchTerm.toLowerCase();
                return (
                    user.email?.toLowerCase().includes(searchLower) ||
                    user.firstName?.toLowerCase().includes(searchLower) ||
                    user.lastName?.toLowerCase().includes(searchLower) ||
                    (user.isAdmin ? "administrator" : "regular user").includes(searchLower)
                );
            });
        }
        return filtered;
    }, [data, searchTerm, idButtons, buttonsName]);

    const LABELS: Record<string, { plural: string, singular: string }> = {
        users: { plural: 'Users', singular: 'user' },
        client: { plural: 'Clients', singular: 'client' },
        center: { plural: 'Centers', singular: 'center' },
        service: { plural: 'Services', singular: 'service' },
        costs: { plural: 'Cost types', singular: 'cost type' },
    };
    const current = buttonsName[idButtons];
    const count = (filteredData?.[current] || []).length;
    const canAdd = isAdmin || current !== "users";

    return (
        <div className="pt pt-page">
            <PageHeader
                title="Set up"
                subtitle="Users, clients, centers, services and cost types used across the app"
                actions={canAdd && (
                    <button className="pt-btn pt-btn-primary" onClick={handleShow}>+ Add {LABELS[current]?.singular || current}</button>
                )}
            />

            <div className="pt-tabs" role="tablist">
                {buttonsName.map((name, index) => (
                    <button key={name} role="tab" aria-selected={idButtons === index} className={`pt-tab${idButtons === index ? ' active' : ''}`} onClick={() => { setIdButtons(index); setSearchTerm(""); }}>
                        {LABELS[name]?.plural || name}
                        <span className="pt-badge">{(data?.[name] || []).length}</span>
                    </button>
                ))}
            </div>

            {current === "users" && (
                <div className="pt-search" style={{ marginBottom: 16 }}>
                    <SearchIcon />
                    <input type="search" placeholder="Search users by name, email or role…" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} aria-label="Search users" />
                </div>
            )}
            {current === "users" && searchTerm && <div className="pt-muted pt-small" style={{ marginBottom: 10 }}>{count} result{count === 1 ? '' : 's'}</div>}

            <Modal show={show} onHide={() => handleClose()} className="pt-modal" centered>
                <Modal.Header closeButton>
                    <Modal.Title>Add {LABELS[current]?.singular || current}</Modal.Title>
                </Modal.Header>
                <DatabaseForm columnName={current} data={data} defaultValue={null} closePopupFunc={handleClose} user={user}/>
            </Modal>

            <div className="pt-table-card">
                <Table column={current} data={filteredData} resetDataFunc={handleClose} user={user} filters={NO_FILTERS} columnFilters={NO_COLUMN_FILTERS} deleteFunction={null} toggleAllLines={null} deleteLines={null}/>
            </div>
        </div>
    )
}