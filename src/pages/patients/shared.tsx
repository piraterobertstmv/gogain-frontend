// Small helpers and building blocks shared by the Patients pages.
import { painColor } from '../../components/BodyMap';

export const PAIN_SCALE_COLORS = ['#3DAA6D', '#5DB65F', '#86C04F', '#AFC941', '#D6C735', '#F5C842', '#F5A524', '#F07B2E', '#EA5E36', '#E5484D', '#C9342F'];

export function painLabel(level: number): string {
    if (level === 0) return 'No pain';
    if (level <= 3) return 'Mild';
    if (level <= 6) return 'Moderate';
    if (level <= 8) return 'Severe';
    return 'Worst possible';
}

export function initials(client: any): string {
    const a = (client?.firstName || '').trim().charAt(0);
    const b = (client?.lastName || '').trim().charAt(0);
    return (a + b).toUpperCase() || '?';
}

export function fullName(client: any): string {
    return `${client?.firstName || ''} ${client?.lastName || ''}`.trim() || 'Unnamed client';
}

const dateFmt = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
export function formatDate(value: any): string {
    if (!value) return '—';
    const d = new Date(value);
    return isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

// Birthdates are stored as midnight Paris time
export function ageFrom(birthdate: any): number | null {
    if (!birthdate) return null;
    const d = new Date(birthdate);
    if (isNaN(d.getTime())) return null;
    const [y, m, day] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(d).split('-').map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < day)) age--;
    return age >= 0 && age < 130 ? age : null;
}

// "YYYY-MM-DD" for <input type="date"> from a stored date (local day)
export function toDateInput(value: any): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// "YYYY-MM-DDTHH:mm" for <input type="datetime-local">
export function toDateTimeInput(value: any): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(d.getTime())) return '';
    return `${toDateInput(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function PainBadge({ level }: { level?: number | null }) {
    if (level === undefined || level === null) return <span className="pt-badge">No pain score</span>;
    return (
        <span className="pt-badge" style={{ background: `${PAIN_SCALE_COLORS[level]}22`, color: level >= 5 ? '#9F2A26' : '#3B5D22' }}>
            <span className="pt-pain-dot" style={{ background: PAIN_SCALE_COLORS[level] }} />
            Pain {level}/10
        </span>
    );
}

export function PainScale({ value, onChange }: { value: number | null | undefined, onChange: (level: number | null) => void }) {
    return (
        <div>
            <div className="pt-scale" role="radiogroup" aria-label="Pain level from 0 to 10">
                {PAIN_SCALE_COLORS.map((color, level) => (
                    <button
                        key={level}
                        type="button"
                        role="radio"
                        aria-checked={value === level}
                        className={value === level ? 'active' : ''}
                        style={{ background: color }}
                        onClick={() => onChange(value === level ? null : level)}
                        title={painLabel(level)}
                    >
                        {level}
                    </button>
                ))}
            </div>
            <div className="pt-scale-labels">
                <span>No pain</span>
                <span style={{ fontWeight: 700, color: value === null || value === undefined ? undefined : PAIN_SCALE_COLORS[value] }}>
                    {value === null || value === undefined ? 'Select a level' : `${value} · ${painLabel(value)}`}
                </span>
                <span>Worst possible</span>
            </div>
        </div>
    );
}

export function PainLegend() {
    return (
        <div className="pt-legend">
            {[[2, 'Mild'], [5, 'Moderate'], [7, 'Strong'], [9, 'Severe']].map(([level, label]) => (
                <span key={label}><span className="pt-pain-dot" style={{ background: painColor(level as number) }} />{label}</span>
            ))}
        </div>
    );
}

export function Chips({ options, value, onChange, tone = 'orange' }: { options: string[], value: string[], onChange: (v: string[]) => void, tone?: 'orange' | 'red' }) {
    const toggle = (option: string) => onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
    return (
        <div className="pt-chips">
            {options.map((option) => (
                <button
                    key={option}
                    type="button"
                    className={`pt-chip${value.includes(option) ? (tone === 'red' ? ' active-red' : ' active') : ''}`}
                    onClick={() => toggle(option)}
                    aria-pressed={value.includes(option)}
                >
                    {option}
                </button>
            ))}
        </div>
    );
}

export const SearchIcon = () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
);
