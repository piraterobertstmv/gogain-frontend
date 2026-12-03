// Small building blocks of the GoGain design system (styles in styles/theme.css, scoped under .pt).
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions }: { title: string, subtitle?: ReactNode, actions?: ReactNode }) {
    return (
        <div className="pt-page-head">
            <div>
                <h1>{title}</h1>
                {subtitle && <div className="pt-page-sub">{subtitle}</div>}
            </div>
            {actions && <div className="pt-actions">{actions}</div>}
        </div>
    );
}

export function Segmented<T extends string | number>({ options, value, onChange, large = false, ariaLabel }: {
    options: { value: T, label: ReactNode }[];
    value: T;
    onChange: (value: T) => void;
    large?: boolean;
    ariaLabel?: string;
}) {
    return (
        <div className={`pt-seg${large ? ' pt-seg-lg' : ''}`} role="tablist" aria-label={ariaLabel}>
            {options.map((o) => (
                <button key={String(o.value)} type="button" role="tab" aria-selected={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)}>
                    {o.label}
                </button>
            ))}
        </div>
    );
}

// Toggle chips with a colour dot, plus an "All" chip
export function ToggleChips({ items, selected, onToggle, onToggleAll }: {
    items: { id: string, label: string, color: string }[];
    selected: string[];
    onToggle: (id: string) => void;
    onToggleAll: () => void;
}) {
    const all = items.length > 0 && items.every((i) => selected.includes(i.id));
    return (
        <div className="pt-chips">
            <button type="button" className={`pt-dot-chip${all ? ' active' : ''}`} onClick={onToggleAll} aria-pressed={all}>
                <span className="dot" style={{ background: all ? '#141414' : undefined }} />All
            </button>
            {items.map((item) => {
                const on = selected.includes(item.id);
                return (
                    <button key={item.id} type="button" className={`pt-dot-chip${on ? ' active' : ''}`} onClick={() => onToggle(item.id)} aria-pressed={on}>
                        <span className="dot" style={{ background: on ? item.color : undefined }} />{item.label}
                    </button>
                );
            })}
        </div>
    );
}

export const euroFormat = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
