import { useEffect, useMemo, useState } from 'react';
import '../../styles/theme.css';
import { fetchPatientSummary, PatientSummary } from '../../services/patients';
import { formatDate, fullName, initials, PainBadge, SearchIcon } from './shared';
import { PatientFile } from './PatientFile';

const PAGE = 60;

// Accent- and case-insensitive text for searching ("Hélène" matches "helene")
const normalize = (s: any) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

type Sort = 'recent' | 'az';

export function Patients({ data, user }: { data: any, user: any }) {
    const [summary, setSummary] = useState<Map<string, PatientSummary>>(new Map());
    const [summaryError, setSummaryError] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const [sort, setSort] = useState<Sort>('recent');
    const [onlyWithFile, setOnlyWithFile] = useState(false);
    const [limit, setLimit] = useState(PAGE);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [summaryVersion, setSummaryVersion] = useState(0);

    useEffect(() => {
        let cancelled = false;
        fetchPatientSummary()
            .then((rows) => { if (!cancelled) { setSummary(new Map(rows.map((r) => [r.client, r]))); setSummaryError(null); } })
            .catch((e) => { if (!cancelled) setSummaryError(e.message); });
        return () => { cancelled = true; };
    }, [summaryVersion]);

    // Search index built once per client list
    const indexed = useMemo(() => (data?.client || []).map((c: any) => ({
        client: c,
        text: normalize(`${c.firstName} ${c.lastName} ${c.lastName} ${c.firstName} ${c.email} ${c.phoneNumber} ${c.secondaryPhoneNumber || ''}`),
        digits: String(c.phoneNumber || '').replace(/\D/g, ''),
    })), [data?.client]);

    const results = useMemo(() => {
        const terms = normalize(query).split(/\s+/).filter(Boolean);
        const queryDigits = query.replace(/\D/g, '');
        let list = indexed.filter(({ text, digits, client }: any) => {
            if (onlyWithFile && !(summary.get(client._id)?.sessions)) return false;
            if (terms.length === 0) return true;
            if (queryDigits.length >= 4 && digits.includes(queryDigits)) return true;
            return terms.every((t) => text.includes(t));
        }).map((x: any) => x.client);

        const lastActivity = (id: string) => {
            const s = summary.get(id);
            const a = s?.lastVisit ? new Date(s.lastVisit).getTime() : 0;
            const b = s?.lastSession ? new Date(s.lastSession).getTime() : 0;
            return Math.max(a, b);
        };
        list = [...list].sort((a: any, b: any) => sort === 'az'
            ? `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fr', { sensitivity: 'base' })
            : lastActivity(b._id) - lastActivity(a._id));
        return list;
    }, [indexed, query, sort, onlyWithFile, summary]);

    useEffect(() => { setLimit(PAGE); }, [query, sort, onlyWithFile]);

    if (selectedId) {
        return (
            <PatientFile
                clientId={selectedId}
                data={data}
                user={user}
                onBack={() => { setSelectedId(null); setSummaryVersion((v) => v + 1); }}
            />
        );
    }

    const withFile = [...summary.values()].filter((s) => s.sessions > 0).length;

    return (
        <div className="pt">
            <div className="pt-list-head">
                <div>
                    <h1>Patients</h1>
                    <div className="pt-muted" style={{ marginTop: 4 }}>
                        {(data?.client || []).length.toLocaleString('en-GB')} patients · {withFile} with a medical file
                    </div>
                </div>
                <div className="pt-search">
                    <SearchIcon />
                    <input
                        autoFocus
                        type="search"
                        placeholder="Search by name, email or phone…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        aria-label="Search patients"
                    />
                </div>
            </div>

            <div className="pt-toolbar">
                <div className="pt-seg" role="tablist" aria-label="Sort">
                    <button className={sort === 'recent' ? 'active' : ''} onClick={() => setSort('recent')}>Recent activity</button>
                    <button className={sort === 'az' ? 'active' : ''} onClick={() => setSort('az')}>A–Z</button>
                </div>
                <label className="pt-check pt-small">
                    <input type="checkbox" checked={onlyWithFile} onChange={(e) => setOnlyWithFile(e.target.checked)} />
                    Only patients with a medical file
                </label>
                <span className="pt-muted pt-small" style={{ marginLeft: 'auto' }}>
                    {results.length.toLocaleString('en-GB')} result{results.length === 1 ? '' : 's'}
                </span>
            </div>

            {summaryError && <div className="pt-alert pt-alert-amber">Visit history could not be loaded ({summaryError}). Search still works.</div>}

            {results.length === 0 ? (
                <div className="pt-card pt-empty">
                    <div style={{ fontSize: 17, fontWeight: 600, color: '#141414' }}>No patients found</div>
                    <div style={{ marginTop: 6 }}>Try another name, email or phone number. New clients are created from <b>Set up</b>.</div>
                </div>
            ) : (
                <>
                    <div className="pt-grid">
                        {results.slice(0, limit).map((client: any) => {
                            const s = summary.get(client._id);
                            return (
                                <button key={client._id} className="pt-patient" onClick={() => setSelectedId(client._id)}>
                                    <span className="pt-avatar">{initials(client)}</span>
                                    <span className="pt-patient-main">
                                        <div className="pt-patient-name">{fullName(client)}</div>
                                        <div className="pt-patient-sub">{client.phoneNumber || client.email || 'No contact details'}</div>
                                        <div className="pt-patient-meta">
                                            <span>Last visit: {formatDate(s?.lastSession && (!s.lastVisit || s.lastSession > s.lastVisit) ? s.lastSession : s?.lastVisit)}</span>
                                            {s?.sessions ? <span className="pt-badge pt-badge-orange">{s.sessions} session{s.sessions === 1 ? '' : 's'}</span> : null}
                                            {s?.lastPain !== undefined && s?.lastPain !== null ? <PainBadge level={s.lastPain} /> : null}
                                        </div>
                                    </span>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#A8A8A6" strokeWidth="2.2" strokeLinecap="round"><path d="m9 6 6 6-6 6" /></svg>
                                </button>
                            );
                        })}
                    </div>
                    {results.length > limit && (
                        <div style={{ textAlign: 'center', marginTop: 20 }}>
                            <button className="pt-btn pt-btn-ghost" onClick={() => setLimit((l) => l + PAGE)}>
                                Show more ({(results.length - limit).toLocaleString('en-GB')} remaining)
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
