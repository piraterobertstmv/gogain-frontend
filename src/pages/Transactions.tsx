import { useState } from "react";
import { DatabaseForm } from "../components/popup/DatabaseForm";
import { Table } from "../components/table/Table"
import Modal from 'react-bootstrap/Modal';
import { MultiFilterInput } from './MultipleFilterInput';
import { PageHeader, Segmented } from '../components/ui';
import { BatchTransactionForm } from '../components/BatchTransactionForm';
import { Toast, ToastContainer } from "react-bootstrap";
import React from 'react';
import { FaArrowUp, FaArrowDown } from 'react-icons/fa';
import type { OnDataChange } from './Application';
import { apiFetch, CollectionName, DataChange, fetchPage } from '../services/api';
import { usePagedList } from '../services/serverData';

// function toCamelCaseArray(names: string[]): string[] {
//     return names.map(name =>
//         name
//             .toLowerCase()
//             .split(' ')
//             .map((word, index) => 
//                 index === 0 
//                     ? word
//                     : word.charAt(0).toUpperCase() + word.slice(1)
//             )
//             .join('')
//     );
// }

const NO_COLUMN_FILTERS: string[] = [];
const PAGE_SIZE = 100;

export function Transactions({ data, onDataChange, user } : { data: any, onDataChange: OnDataChange, user: any }) {
    // (Removed: a mount-time "connection check" that downloaded every transaction a
    // second time only to log it, plus several console.logs that ran on every render.)

    const [show, setShow] = useState(false);
    const handleShow = () => setShow(true);

    const [subNavigation, setSubNavigation] = useState(0); // 0 = transactions, 1 = costs
    const currentCollection: CollectionName = subNavigation === 0 ? "transaction" : "costTransactions";

    // Called when a form closes; `change` is only set after a successful save/delete,
    // and only that record is updated in memory (no reload).
    const handleClose = React.useCallback((change?: DataChange) => {
        setShow(false)
        if (change) onDataChange(currentCollection, change);
    }, [onDataChange, currentCollection])

    const subNavigationNames: string[] = [
        "Transactions",
        "Costs"
    ];

    // Filter available options based on user permissions
    const isAdmin = user?.isAdmin === true;
    
    // Filter sub-navigation based on user permissions - only admins can see Costs
    const filteredSubNavigationNames = isAdmin ? subNavigationNames : ["Transactions"];
    const userCenterIds: string[] = user?.centers || NO_COLUMN_FILTERS; // stable fallback (a new [] each render would loop the filter effect)
    
    // Determine user's permission level
    const canFilter = isAdmin; // Only admins can filter
    const canSeeAllData = isAdmin;
    
    // Center IDs: Admins see all, regular users see only assigned centers
    const centerIds = Array.isArray(data.center) ? 
        (canSeeAllData ? data.center.map((item: any) => item._id) : 
         data.center.filter((item: any) => userCenterIds.includes(item._id)).map((item: any) => item._id)) : [];
    
    // Client IDs: Only admins can filter by client
    const clientIds = Array.isArray(data.client) ? 
        (canSeeAllData ? data.client.map((item: any) => item._id) : []) : [];
    
    // Worker IDs: Only admins can filter by worker
    const workerIds = Array.isArray(data.users) ? 
        (canSeeAllData ? data.users.map((item: any) => item._id) : []) : [];
    
    // Service IDs: Only admins can filter by service
    const serviceIds = Array.isArray(data.service) ? 
        (canSeeAllData ? data.service.map((item: any) => item._id) : []) : [];
    
    const [filtersCenter, setFiltersCenter] = useState<string[]>([]);
    const [filtersClient, setFiltersClient] = useState<string[]>([]);
    const [filtersWorker, setFiltersWorker] = useState<string[]>([]);
    const [filtersService, setFiltersService] = useState<string[]>([]);
    const [filterResetKey, setFilterResetKey] = useState(0); // remounts the filter boxes after "Clear all"
    
    // Stable object so the table doesn't recompute its rows on unrelated re-renders
    const tableFilters = React.useMemo(
        () => ({ center: filtersCenter, client: filtersClient, worker: filtersWorker, service: filtersService }),
        [filtersCenter, filtersClient, filtersWorker, filtersService]
    );

    // Server-side paging: only the current page is downloaded, filtered on the server.
    // It re-fetches automatically after any save/delete (see services/serverData.ts).
    const [page, setPage] = useState(0);
    const [newestFirst, setNewestFirst] = useState(true); // table order by date
    React.useEffect(() => { setPage(0); }, [subNavigation, filtersCenter, filtersClient, filtersWorker, filtersService, newestFirst]);
    const list = usePagedList(currentCollection, {
        page,
        limit: PAGE_SIZE,
        center: filtersCenter,
        client: filtersClient,
        worker: filtersWorker,
        service: filtersService,
        sort: newestFirst ? 'desc' : 'asc',
    });
    const tableData = React.useMemo(() => ({ ...data, [currentCollection]: list.items }), [data, currentCollection, list.items]);
    const serverPaging = React.useMemo(
        () => ({ page, pageSize: PAGE_SIZE, total: list.total, loading: list.loading, onPageChange: setPage }),
        [page, list.total, list.loading]
    );

    // Initialize filters based on user permissions
    React.useEffect(() => {
        if (!canFilter) {
            // For regular users (any percentage), automatically set center filter to their assigned centers
            setFiltersCenter(userCenterIds);
            setFiltersClient([]);
            setFiltersWorker([]);
            setFiltersService([]);
        }
    }, [canFilter, userCenterIds]);

    const [deleteLines, setDeleteLines] = useState<string[]>([])
    const [isDeleting, setIsDeleting] = useState(false);
    const [notification, setNotification] = useState<{show: boolean, message: string, type: 'success'|'danger'}>({
        show: false,
        message: '',
        type: 'success'
    });

    // Stable callback so memoized rows don't all re-render when one checkbox changes
    const toggleLine = React.useCallback((line: string) => {
        setDeleteLines((prev) => prev.includes(line)
            ? prev.filter((item) => item !== line)
            : [...prev, line]
        );
    }, []);

    const toggleAllLines = () => {
        // Selects every row on the current page
        const allIds = list.items.map((item: any) => item._id);

        setDeleteLines((prev) => {
            const isAllPresent = allIds.every((id :any) => prev.includes(id));

            if (isAllPresent) {
                return [];
            } else {
                return [...new Set([...prev, ...allIds])];
            }
        });
    };

    // Selected rows belong to the current tab; don't carry them over to the other one
    React.useEffect(() => { setDeleteLines([]); }, [subNavigation]);

    async function deleteSelectedTransaction(selectedId: string) {
        const endpoint = subNavigation === 0 ? 'transaction' : 'cost-transactions';
        const itemType = subNavigation === 0 ? 'transaction' : 'cost transaction';
        try {
            const response = await apiFetch(`${endpoint}/${selectedId}`, { method: 'DELETE' });
    
            if (!response.ok) {
                const errorData = await response.json().catch(() => null);
                console.error('Delete failed:', errorData || response.statusText);
                setNotification({
                    show: true,
                    message: `Failed to delete ${itemType}: ${errorData?.message || errorData?.error || response.statusText}`,
                    type: 'danger'
                });
                return false;
            }
            return true;
        } catch (error) {
            console.error(`Error deleting ${itemType}:`, error);
            return false;
        }
    }

    async function deleteSelectedTransactions(selectedId: string[]) {
        const itemType = subNavigation === 0 ? 'transaction' : 'cost';
        const itemTypePlural = subNavigation === 0 ? 'transactions' : 'costs';
        
        if (selectedId.length === 0) {
            setNotification({
                show: true,
                message: `No ${itemTypePlural} selected for deletion`,
                type: 'danger'
            });
            return;
        }
        
        const isConfirmed = window.confirm(`Are you sure you want to delete ${selectedId.length} ${itemType}(s)?`);

        if (isConfirmed) {
            setIsDeleting(true);
            const deletedIds: string[] = [];
            
            for (const id of selectedId) {
                if (await deleteSelectedTransaction(id)) deletedIds.push(id);
            }
            
            setIsDeleting(false);
            
            if (deletedIds.length > 0) {
                setDeleteLines([]);
                setNotification({
                    show: true,
                    message: `Successfully deleted ${deletedIds.length} ${itemType}(s)`,
                    type: 'success'
                });
                // Remove the deleted rows locally instead of reloading everything
                onDataChange(currentCollection, { deletedIds });
            }
            
            if (deletedIds.length < selectedId.length) {
                setNotification({
                    show: true,
                    message: `Deleted ${deletedIds.length} of ${selectedId.length} selected ${itemTypePlural}. Some ${itemTypePlural} could not be deleted.`,
                    type: 'danger'
                });
            }
        }
    }

    const [showBatchModal, setShowBatchModal] = useState(false);
    const [pdfImportStatus, setPdfImportStatus] = useState<string | null>(null);
    const [isPollingForImports, setIsPollingForImports] = useState(false);
    
    // Center selection for PDF import
    const [selectedCenterId, setSelectedCenterId] = useState<string>('');
    
    // Helper function to get available centers for the current user
    const getUserAvailableCenters = () => {
        if (!data?.center || !Array.isArray(data.center)) return [];
        
        if (user?.isAdmin) {
            return data.center;
        } else {
            // Filter centers based on user's assigned centers
            return data.center.filter((center: any) => 
                user?.centers?.includes(center._id)
            );
        }
    };
    
    // Auto-select center if user has only one center available
    React.useEffect(() => {
        const availableCenters = getUserAvailableCenters();
        if (availableCenters.length === 1 && !selectedCenterId) {
            setSelectedCenterId(availableCenters[0]._id);
        }
    }, [data?.center, user?.centers, selectedCenterId]);
    
    // Prevent regular users from accessing costs tab
    React.useEffect(() => {
        if (!isAdmin && subNavigation === 1) {
            setSubNavigation(0); // Force back to transactions tab
        }
    }, [isAdmin, subNavigation]);


    // `change` is only set when the batch was saved
    const handleCloseBatchForm = (change?: DataChange) => {
        setShowBatchModal(false);
        if (change) onDataChange("transaction", change);
    };

    // PDF import polling: the interval lives in a ref so it can be cleared on unmount.
    // It asks the server how many cost transactions exist (a 1-row page) instead of
    // downloading them.
    const pollRef = React.useRef<number | null>(null);
    React.useEffect(() => () => { if (pollRef.current) window.clearInterval(pollRef.current); }, []);
    const countCosts = async () => (await fetchPage('costTransactions', { page: 0, limit: 1 })).total;

    // Handle PDF import by opening external PDF extractor with JWT token
    const handlePdfImport = () => {
        try {
            // Get the JWT token from localStorage
            const authToken = localStorage.getItem('authToken');
            
            if (!authToken) {
                console.error('No auth token found');
                alert('Authentication required. Please log in again.');
                return;
            }

            // Get available centers and validate selection
            const availableCenters = getUserAvailableCenters();
            let centerToUse = selectedCenterId;
            
            // Auto-select if only one center available
            if (!centerToUse && availableCenters.length === 1) {
                centerToUse = availableCenters[0]._id;
                setSelectedCenterId(centerToUse);
            }
            
            // Require center selection for multi-center users
            if (!centerToUse && availableCenters.length > 1) {
                alert('Please select a center before importing PDF transactions.');
                return;
            }
            
            // If no centers available, show error
            if (!centerToUse) {
                alert('No centers available for PDF import. Please contact your administrator.');
                return;
            }

            // PDF imports are saved as cost transactions, so watch that collection
            const countBeforePromise = countCosts().catch(() => null);

            // Construct the PDF extractor URL with center selection
            const backendUrl = 'https://gogain-backend.onrender.com';
            const pdfExtractorUrl = `https://pdf-expense-tracker.vercel.app/expense-tracker.html?token=${encodeURIComponent(authToken)}&backend=${encodeURIComponent(backendUrl)}&center=${encodeURIComponent(centerToUse)}`;
            
            // Open in new tab
            const newWindow = window.open(pdfExtractorUrl, '_blank');
            
            if (!newWindow) {
                alert('Please allow pop-ups for this site to use the PDF import feature.');
                return;
            }

            // Start polling for new transactions
            setPdfImportStatus('PDF extractor opened. Waiting for import...');
            setIsPollingForImports(true);
            
            // Poll every 5 seconds for up to 5 minutes, re-downloading only the cost
            // transactions (previously: all 7 collections every 3 seconds).
            if (pollRef.current) window.clearInterval(pollRef.current);
            let pollCount = 0;
            const maxPolls = 60;

            pollRef.current = window.setInterval(async () => {
                pollCount++;

                const countBefore = await countBeforePromise;
                const countNow = await countCosts().catch(() => null);
                if (countBefore !== null && countNow !== null && countNow > countBefore) {
                    onDataChange("costTransactions");
                    if (pollRef.current) window.clearInterval(pollRef.current);
                    pollRef.current = null;
                    setIsPollingForImports(false);
                    setPdfImportStatus(`Successfully imported ${countNow - countBefore} cost(s) from PDF!`);
                    setTimeout(() => setPdfImportStatus(null), 5000);
                    return;
                }

                if (pollCount >= maxPolls) {
                    if (pollRef.current) window.clearInterval(pollRef.current);
                    pollRef.current = null;
                    setIsPollingForImports(false);
                    setPdfImportStatus(null);
                    return;
                }

            }, 5000);

        } catch (error) {
            console.error('Error opening PDF extractor:', error);
            alert('Failed to open PDF extractor. Please try again.');
            setIsPollingForImports(false);
            setPdfImportStatus(null);
        }
    };

    // Floating scroll buttons state
    const [showScrollUp, setShowScrollUp] = useState(false);
    const [showScrollDown, setShowScrollDown] = useState(false);
    const scrollDivRef = React.useRef<HTMLDivElement>(null);

    React.useEffect(() => {
        const handleScroll = () => {
            const div = scrollDivRef.current;
            if (!div) return;
            const scrollTop = div.scrollTop;
            const clientHeight = div.clientHeight;
            const scrollHeight = div.scrollHeight;
            setShowScrollUp(scrollTop > 100);
            setShowScrollDown(scrollTop + clientHeight < scrollHeight - 100);
        };
        const div = scrollDivRef.current;
        if (div) {
            div.addEventListener('scroll', handleScroll);
            handleScroll();
        }
        return () => {
            if (div) div.removeEventListener('scroll', handleScroll);
        };
    }, []);

    const handleScrollToTop = () => {
        if (scrollDivRef.current) {
            scrollDivRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        }
    };
    const handleScrollToBottom = () => {
        if (scrollDivRef.current) {
            scrollDivRef.current.scrollTo({ top: scrollDivRef.current.scrollHeight, behavior: 'smooth' });
        }
    };
    const handleKeyDownUp = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') handleScrollToTop();
    };
    const handleKeyDownDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') handleScrollToBottom();
    };

    const hasFilters = filtersCenter.length > 0 || filtersClient.length > 0 || filtersWorker.length > 0 || filtersService.length > 0;
    const isCosts = subNavigation === 1;

    return <>
    <div ref={scrollDivRef} className="pt pt-page">
        <PageHeader
            title="Transactions"
            subtitle={`${(list.total || 0).toLocaleString('en-GB')} ${isCosts ? 'costs' : 'transactions'}${hasFilters ? ' matching the filters' : ''}`}
            actions={<>
                <button
                    className="pt-btn pt-btn-danger"
                    onClick={() => deleteSelectedTransactions(deleteLines)}
                    disabled={isDeleting || deleteLines.length === 0}
                >
                    {isDeleting ? 'Deleting…' : `Delete${deleteLines.length > 0 ? ` (${deleteLines.length})` : ''}`}
                </button>
                {isAdmin && (
                    <>
                        {getUserAvailableCenters().length > 1 && (
                            <select className="pt-input" value={selectedCenterId} onChange={(e) => setSelectedCenterId(e.target.value)} aria-label="Center for PDF import">
                                <option value="">Center for PDF import…</option>
                                {getUserAvailableCenters().map((center: any) => (
                                    <option key={center._id} value={center._id}>{center.name}</option>
                                ))}
                            </select>
                        )}
                        <button className="pt-btn pt-btn-ghost" onClick={handlePdfImport}>
                            Import from PDF
                            {getUserAvailableCenters().length === 1 && <span className="pt-muted" style={{ fontSize: 12 }}>({getUserAvailableCenters()[0]?.name})</span>}
                        </button>
                    </>
                )}
                <button className="pt-btn pt-btn-soft" onClick={() => setShowBatchModal(true)}>Add multiple</button>
                <button className="pt-btn pt-btn-primary" onClick={handleShow}>+ New {isCosts ? 'cost' : 'transaction'}</button>
            </>}
        />

        <div className="pt-tabs" role="tablist">
            {filteredSubNavigationNames.map((name, index) => (
                <button key={name} role="tab" aria-selected={subNavigation === index} className={`pt-tab${subNavigation === index ? ' active' : ''}`} onClick={() => setSubNavigation(index)}>
                    {name}
                </button>
            ))}
        </div>

        {canFilter && (
            <div className="pt-card" style={{ marginBottom: 18 }}>
                <div className="pt-card-head">
                    <h2>Filters</h2>
                    {hasFilters && (
                        <button className="pt-link pt-small" onClick={() => { setFiltersCenter([]); setFiltersClient([]); setFiltersWorker([]); setFiltersService([]); setFilterResetKey((k) => k + 1); }}>
                            Clear all filters
                        </button>
                    )}
                </div>
                <div className="pt-filters" key={filterResetKey}>
                    <MultiFilterInput name='Center' data={data} availableFilters={centerIds} modifyFilter={setFiltersCenter}/>
                    <MultiFilterInput name='Client' data={data} availableFilters={clientIds} modifyFilter={setFiltersClient}/>
                    <MultiFilterInput name='Worker' data={data} availableFilters={workerIds} modifyFilter={setFiltersWorker}/>
                    <MultiFilterInput name='Service' data={data} availableFilters={serviceIds} modifyFilter={setFiltersService}/>
                </div>
            </div>
        )}

        <div className="pt-toolbar">
            <Segmented
                value={newestFirst ? 'new' : 'old'}
                onChange={(v) => setNewestFirst(v === 'new')}
                options={[{ value: 'new', label: 'Newest first' }, { value: 'old', label: 'Oldest first' }]}
                ariaLabel="Date order"
            />
            <div style={{ flex: 1 }}></div>
            {showScrollDown && (
                <button className="pt-btn pt-btn-ghost pt-btn-sm" aria-label="Scroll to bottom" onClick={handleScrollToBottom} onKeyDown={handleKeyDownDown}>
                    <FaArrowDown /> Bottom
                </button>
            )}
        </div>
        <ToastContainer position="top-end" className="p-3 mt-5" style={{ zIndex: 1050 }}>
            <Toast 
                show={notification.show} 
                onClose={() => setNotification({...notification, show: false})} 
                delay={5000} 
                autohide 
                bg={notification.type}
            >
                <Toast.Header>
                    <strong className="me-auto">{notification.type === 'success' ? 'Success' : 'Error'}</strong>
                </Toast.Header>
                <Toast.Body className={notification.type === 'success' ? '' : 'text-white'}>
                    {notification.message}
                </Toast.Body>
            </Toast>
            
            {/* PDF Import Status Toast */}
            <Toast 
                show={!!pdfImportStatus} 
                onClose={() => setPdfImportStatus(null)} 
                delay={isPollingForImports ? 0 : 5000} 
                autohide={!isPollingForImports}
                bg={pdfImportStatus?.includes('Successfully') ? 'success' : 'info'}
            >
                <Toast.Header>
                    <strong className="me-auto">
                        {isPollingForImports ? (
                            <>
                                <i className="fas fa-spinner fa-spin me-2"></i>
                                PDF Import
                            </>
                        ) : (
                            <>
                                <i className="fas fa-check-circle me-2"></i>
                                PDF Import Success
                            </>
                        )}
                    </strong>
                </Toast.Header>
                <Toast.Body className={pdfImportStatus?.includes('Successfully') ? '' : 'text-white'}>
                    {pdfImportStatus}
                </Toast.Body>
            </Toast>
        </ToastContainer>

        <Modal show={show} onHide={() => handleClose()} className="pt-modal" centered>
            <Modal.Header closeButton>
                <Modal.Title>Add {subNavigation === 0 ? "Transaction" : "Cost"}</Modal.Title>
            </Modal.Header>
            <DatabaseForm columnName={subNavigation === 0 ? "transaction" : "costTransactions"} data={data} defaultValue={null} closePopupFunc={handleClose} user={user} />
        </Modal>
        <Modal show={showBatchModal} onHide={() => handleCloseBatchForm()} size="lg" className="pt-modal">
            <Modal.Header closeButton>
                <Modal.Title>Add Multiple Transactions</Modal.Title>
            </Modal.Header>
            <BatchTransactionForm 
                data={data} 
                closePopupFunc={handleCloseBatchForm} 
                user={user}
            />
        </Modal>
        
        {list.error && (
            <div className="pt-alert pt-alert-red">Could not load {subNavigation === 0 ? "transactions" : "costs"}: {list.error}</div>
        )}
        <div className="pt-table-card">
        <Table
            key={subNavigation === 0 ? "transactions" : "costs"}
            column={subNavigation === 0 ? "transaction" : "costTransactions"} 
            data={tableData} 
            serverPaging={serverPaging}
            resetDataFunc={handleClose} 
            user={user} 
            filters={tableFilters} 
            columnFilters={NO_COLUMN_FILTERS} 
            deleteFunction={toggleLine} 
            toggleAllLines={toggleAllLines} 
            deleteLines={deleteLines}
        />
        </div>

        {/* Floating Scroll Buttons */}
        {showScrollUp && (
            <button
                className="pt-btn pt-btn-ghost"
                style={{ position: 'fixed', bottom: 24, right: 28, zIndex: 50, borderRadius: '50%', width: 44, height: 44, justifyContent: 'center', boxShadow: '0 4px 16px rgba(43,37,34,.15)' }}
                aria-label="Scroll to top"
                tabIndex={0}
                onClick={handleScrollToTop}
                onKeyDown={handleKeyDownUp}
            >
                <FaArrowUp />
            </button>
        )}
    </div>
    </>
}