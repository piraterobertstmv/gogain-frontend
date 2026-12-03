import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from '../components/Header';
import { LeftButtonsRadio } from '../components/LeftButtonsRadio';
import { LoadingSpinner } from '../components/LoadingSpinner';
import { Dashboard } from './Dashboard';
import { CashFlow } from './CashFlow';
import { Setup } from './Setup';
import { Transactions } from './Transactions';
import { Reports } from './Reports';
import { Settings } from './Settings';
import { Patients } from './patients/Patients';
import { applyChangeToList, CollectionName, DataChange, fetchCollection, isTransactionCollection, REFERENCE_COLLECTIONS } from '../services/api';
import { TransactionsVersionContext } from '../services/serverData';

// Called by pages after something was saved or deleted.
// - With a `change`: the data is patched in memory (no network).
// - Without one: only that collection is downloaded again.
type PageName = "Dashboard" | "Cash Flow" | "Set up" | "Transactions" | "Patients" | "Reports" | "Settings";

export type OnDataChange = (collection: CollectionName, change?: DataChange) => void;

export function Application({ user, setUser }: { user: any, setUser: any }) {
    const [data, setData] = useState<any>({});
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);

    // Latest data, readable from callbacks without re-creating them
    const dataRef = useRef<any>(data);
    useEffect(() => { dataRef.current = data; }, [data]);

    // Bumped whenever a transaction or cost changes; the paged lists and report totals
    // (see services/serverData.ts) re-fetch when it changes.
    const [transactionsVersion, setTransactionsVersion] = useState(0);

    // Download the given reference collections (all of them on first load) and merge them into `data`.
    // Transactions are not downloaded here any more — they're paged / aggregated on the server.
    const refresh = useCallback(async (collections: CollectionName[] = REFERENCE_COLLECTIONS) => {
        try {
            const lists = await Promise.all(collections.map(fetchCollection));
            setData((prev: any) => {
                const next = { ...prev };
                collections.forEach((name, i) => { next[name] = lists[i]; });
                return next;
            });
            setLoadError(null);
        } catch (error: any) {
            console.error('Error fetching data:', error);
            setLoadError(error.message || 'Failed to load data');
        }
    }, []);

    useEffect(() => {
        refresh().finally(() => setIsLoading(false));
    }, [refresh]);

    const onDataChange: OnDataChange = useCallback((collection, change) => {
        // Transactions/costs live on the server: just tell the lists and reports to re-fetch
        if (isTransactionCollection(collection)) {
            setTransactionsVersion(v => v + 1);
        } else if (!change || (!change.upserted?.length && !change.deletedIds?.length)) {
            refresh([collection]);
            return;
        } else {
            setData((prev: any) => ({ ...prev, [collection]: applyChangeToList(collection, prev[collection], change) }));
        }

        // Saving a transaction with a new client name creates that client on the server.
        // Fetch clients only in that case.
        if (isTransactionCollection(collection) && change?.upserted?.length) {
            const known = new Set((dataRef.current.client || []).map((c: any) => c._id));
            const hasUnknownClient = change.upserted.some(doc =>
                doc && doc.typeOfClient !== 'supplier' && doc.client && !known.has(doc.client)
            );
            if (hasUnknownClient) refresh(['client']);
        }
    }, [refresh]);

    // Navigation by page name (the old version mapped button positions per role, which broke whenever a page was added)
    const isAdmin = user?.isAdmin === true;
    const userPercentage = parseFloat(user?.percentage) || 0;
    const userHasCenters = user?.centers && user.centers.length > 0;
    const canAccessDashboard = isAdmin || (userHasCenters && userPercentage >= 50);

    const navigationItems: PageName[] = isAdmin
        ? ["Dashboard", "Cash Flow", "Set up", "Transactions", "Patients", "Reports", "Settings"]
        : [...(canAccessDashboard ? ["Dashboard" as PageName] : []), "Set up", "Transactions", "Patients", "Settings"];

    const [page, setPage] = useState<PageName>("Set up");
    const currentPage: PageName = navigationItems.includes(page) ? page : "Transactions";

    return (
        <TransactionsVersionContext.Provider value={transactionsVersion}>
        <div style={{ height: "100vh", display: "flex", flexDirection: "column" }}>
            <Header 
                user={user} 
            />
            <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
                <LeftButtonsRadio
                    buttonsName={navigationItems}
                    activeName={currentPage}
                    onSelect={(name: string) => setPage(name as PageName)}
                    setUser={setUser}
                />
                <div style={{ flex: 1, overflow: "auto" }}>
                {loadError && (
                    <div className="alert alert-danger m-3 d-flex justify-content-between align-items-center" role="alert">
                        <span>Could not load data: {loadError}</span>
                        <button className="btn btn-sm btn-outline-danger" onClick={() => refresh()}>Retry</button>
                    </div>
                )}
                {isLoading ? (
                    <div className="d-flex justify-content-center align-items-center h-100">
                        <LoadingSpinner message="Loading data..." />
                    </div>
                ) : <>
                {currentPage === "Dashboard" && <Dashboard data={data} user={user} />}
                {currentPage === "Cash Flow" && <CashFlow data={data} user={user} />}
                {currentPage === "Set up" && <Setup data={data} onDataChange={onDataChange} user={user} />}
                {currentPage === "Transactions" && <Transactions data={data} onDataChange={onDataChange} user={user} />}
                {currentPage === "Patients" && <Patients data={data} user={user} />}
                {currentPage === "Reports" && <Reports data={data} />}
                {currentPage === "Settings" && <Settings user={user}/>}
                </>}
                </div>
            </div>
        </div>
        </TransactionsVersionContext.Provider>
    );
}
