import { useMemo, useState } from "react";
import { findNameWithId } from "../tools/tools";

const normalize = (s: any) => String(s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

// One filter box of the Transactions page: search, tick entries, selected entries shown as removable tags
export function MultiFilterInput({
    name,
    data,
    availableFilters,
    modifyFilter,
}: {
    name: string;
    data: any;
    availableFilters: string[];
    modifyFilter: any;
}) {
    const [filters, setFilters] = useState<string[]>([]);
    const [query, setQuery] = useState("");

    const collection = name === "Worker" ? "users" : name.charAt(0).toLowerCase() + name.slice(1);
    const labelOf = (id: string) => findNameWithId(data, id, collection);

    const toggleFilter = (filter: string) => {
        const updated = filters.includes(filter) ? filters.filter((f) => f !== filter) : [...filters, filter];
        setFilters(updated);
        modifyFilter(updated);
    };

    const shown = useMemo(() => {
        const q = normalize(query.trim());
        const list = q ? availableFilters.filter((id) => normalize(labelOf(id)).includes(q)) : availableFilters;
        return list.slice(0, 200); // long lists (clients) stay fast; search narrows them down
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [availableFilters, query, data]);

    return (
        <div className="pt-filter">
            <h4>{name}</h4>
            {availableFilters.length > 8 && (
                <input className="pt-input pt-filter-search" type="search" placeholder={`Search ${name.toLowerCase()}…`} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={`Search ${name}`} />
            )}
            <div className="pt-filter-list">
                {shown.map((filter) => (
                    <label key={filter}>
                        <input type="checkbox" checked={filters.includes(filter)} onChange={() => toggleFilter(filter)} />
                        {labelOf(filter)}
                    </label>
                ))}
                {shown.length === 0 && <div className="pt-muted pt-small" style={{ padding: 8 }}>No match</div>}
                {availableFilters.length > shown.length && !query && <div className="pt-muted pt-small" style={{ padding: 8 }}>Type to search all {availableFilters.length.toLocaleString('en-GB')}…</div>}
            </div>
            {filters.length > 0 && (
                <div className="pt-filter-tags">
                    {filters.map((filter) => (
                        <span key={filter} className="pt-filter-tag">
                            {labelOf(filter)}
                            <button type="button" aria-label={`Remove ${labelOf(filter)}`} onClick={() => toggleFilter(filter)}>×</button>
                        </span>
                    ))}
                </div>
            )}
        </div>
    );
}
