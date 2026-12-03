import { useCallback, useEffect, useMemo, useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import '../../styles/theme.css';
import { BodyMap, painColor } from '../../components/BodyMap';
import { ACTIVITY_LEVELS, deleteSession, fetchPatient, PatientRecord, PatientSession } from '../../services/patients';
import { ageFrom, formatDate, fullName, initials, PainBadge, PainLegend, PAIN_SCALE_COLORS } from './shared';
import { SessionForm } from './SessionForm';
import { ProfileForm } from './ProfileForm';
import { Documents } from './Documents';

type Tab = 'overview' | 'sessions' | 'history' | 'documents';

const EVOLUTION: Record<string, { label: string, cls: string }> = {
    better: { label: '↗ Better', cls: 'pt-badge-green' },
    same: { label: '→ Same', cls: 'pt-badge-amber' },
    worse: { label: '↘ Worse', cls: 'pt-badge-red' },
};

function nameOf(list: any[] | undefined, id: string | undefined, kind: 'user' | 'center'): string {
    if (!id) return '';
    const item = (list || []).find((x: any) => x._id === id);
    if (!item) return '';
    return kind === 'user' ? `${item.firstName || ''} ${item.lastName || ''}`.trim() : item.name;
}

function SessionCard({ session, data, user, expanded, onToggle, onEdit, onDelete }: {
    session: PatientSession; data: any; user: any; expanded: boolean; onToggle: () => void; onEdit: () => void; onDelete: () => void;
}) {
    const d = new Date(session.date);
    const practitioner = nameOf(data?.users, session.worker, 'user');
    const canDelete = user?.isAdmin === true || session.createdBy === user?._id;
    const block = (title: string, value?: string) => (value ? <div><b>{title}</b><p>{value}</p></div> : null);

    return (
        <div className="pt-session">
            <div className="pt-session-date">
                <div className="pt-session-day">{d.getDate()}</div>
                <div className="pt-session-month">{d.toLocaleDateString('en-GB', { month: 'short' })} {d.getFullYear()}</div>
            </div>
            <div className="pt-session-card">
                <div className="pt-session-head">
                    <div className="pt-session-reason">{session.reason || 'Session'}</div>
                    <PainBadge level={session.painLevel} />
                    {session.evolution && EVOLUTION[session.evolution] && <span className={`pt-badge ${EVOLUTION[session.evolution].cls}`}>{EVOLUTION[session.evolution].label}</span>}
                    <button className="pt-link pt-small" onClick={onToggle}>{expanded ? 'Hide details' : 'Show details'}</button>
                </div>
                <div className="pt-muted pt-small" style={{ marginTop: 4 }}>
                    {d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    {practitioner && ` · ${practitioner}`}
                    {session.painPoints.length > 0 && ` · ${session.painPoints.map((p) => p.label).join(', ')}`}
                </div>

                {expanded && (
                    <>
                        <div className="pt-session-body">
                            <div className="pt-session-text">
                                {block('Patient reports', session.subjective)}
                                {block('Examination', session.objective)}
                                {block('Clinical impression', session.diagnosis)}
                                {session.treatments.length > 0 && (
                                    <div><b>Treatment</b><div className="pt-chips" style={{ marginTop: 4 }}>{session.treatments.map((t) => <span key={t} className="pt-chip pt-chip-static active">{t}</span>)}</div></div>
                                )}
                                {block('Treatment details', session.treatmentNotes)}
                                {block('Session notes', session.notes)}
                                {block('Home exercises & advice', session.homeExercises)}
                                {block('Plan', session.plan)}
                                {session.painTypes.length > 0 && <div><b>Type of pain</b><p>{session.painTypes.join(', ')}</p></div>}
                                {session.nextAppointment && <div><b>Next appointment</b><p>{formatDate(session.nextAppointment)}</p></div>}
                            </div>
                            {session.painPoints.length > 0 && (
                                <div>
                                    <BodyMap value={session.painPoints} readOnly compact />
                                    <div className="pt-points" style={{ marginTop: 8 }}>
                                        {session.painPoints.map((p) => (
                                            <div key={p.region} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                                                <span>{p.label}</span>
                                                <span style={{ fontWeight: 700, color: painColor(p.intensity) }}>{p.intensity}/10</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                        <div className="pt-session-actions">
                            {canDelete && <button className="pt-btn pt-btn-danger pt-btn-sm" onClick={onDelete}>Delete</button>}
                            <button className="pt-btn pt-btn-ghost pt-btn-sm" onClick={onEdit}>Edit</button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}

export function PatientFile({ clientId, data, user, onBack }: { clientId: string, data: any, user: any, onBack: () => void }) {
    const [record, setRecord] = useState<PatientRecord | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>('overview');
    const [editing, setEditing] = useState<PatientSession | null | undefined>(undefined); // undefined = closed, null = new
    const [expanded, setExpanded] = useState<Set<string>>(new Set());

    const load = useCallback(() => {
        setError(null);
        fetchPatient(clientId)
            .then((r) => {
                setRecord(r);
                if (r.sessions[0]?._id) setExpanded(new Set([r.sessions[0]._id]));
            })
            .catch((e) => setError(e.message));
    }, [clientId]);

    useEffect(() => { load(); }, [load]);

    const sessions = useMemo(() => record?.sessions || [], [record]);
    const last = sessions[0];
    const profile = record?.profile || null;
    const client = record?.client;

    const chartData = useMemo(() => [...sessions].reverse()
        .filter((s) => s.painLevel !== null && s.painLevel !== undefined)
        .map((s) => ({ date: new Date(s.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }), pain: s.painLevel, full: formatDate(s.date) })), [sessions]);

    const upcoming = sessions.map((s) => s.nextAppointment).filter((d) => d && new Date(d as string) >= new Date(new Date().toDateString())).sort()[0];

    const onSessionSaved = (saved: PatientSession) => {
        setRecord((r) => {
            if (!r) return r;
            const others = r.sessions.filter((s) => s._id !== saved._id);
            const list = [saved, ...others].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
            return { ...r, sessions: list };
        });
        if (saved._id) setExpanded((e) => new Set(e).add(saved._id as string));
        setEditing(undefined);
        setTab('sessions');
    };

    const removeSession = async (s: PatientSession) => {
        if (!s._id || !window.confirm(`Delete the session of ${formatDate(s.date)}? This cannot be undone.`)) return;
        try {
            await deleteSession(s._id);
            setRecord((r) => (r ? { ...r, sessions: r.sessions.filter((x) => x._id !== s._id) } : r));
        } catch (e: any) {
            alert(e.message);
        }
    };

    if (error) {
        return (
            <div className="pt">
                <button className="pt-btn pt-btn-ghost pt-back" onClick={onBack}>← All patients</button>
                <div className="pt-alert pt-alert-red">Could not load this patient: {error} <button className="pt-link" style={{ marginLeft: 8 }} onClick={load}>Retry</button></div>
            </div>
        );
    }
    if (!record) return <div className="pt"><div className="pt-spinner">Loading patient file…</div></div>;

    const age = ageFrom(client.birthdate);
    const activity = ACTIVITY_LEVELS.find((a) => a.value === profile?.activityLevel)?.label;

    return (
        <div className="pt">
            <button className="pt-btn pt-btn-ghost pt-back" onClick={onBack}>← All patients</button>

            {/* Header */}
            <div className="pt-card">
                <div className="pt-hero">
                    <span className="pt-avatar pt-avatar-lg">{initials(client)}</span>
                    <div className="pt-hero-main">
                        <div className="pt-hero-name">{fullName(client)}</div>
                        <div className="pt-hero-contact">
                            {age !== null && <span>{age} years</span>}
                            {client.gender && <span style={{ textTransform: 'capitalize' }}>{client.gender}</span>}
                            {client.phoneNumber && <a href={`tel:${client.phoneNumber}`}>📞 {client.phoneNumber}</a>}
                            {client.email && <a href={`mailto:${client.email}`}>✉️ {client.email}</a>}
                            {client.city && <span>📍 {client.city}</span>}
                        </div>
                        <div className="pt-hero-badges">
                            {profile?.consentGiven
                                ? <span className="pt-badge pt-badge-green">✓ Consent given</span>
                                : <span className="pt-badge pt-badge-amber">Consent not recorded</span>}
                            {profile?.occupation && <span className="pt-badge">{profile.occupation}</span>}
                            {activity && <span className="pt-badge">{activity}</span>}
                            {profile?.sports && <span className="pt-badge">{profile.sports}</span>}
                        </div>
                    </div>
                    <button className="pt-btn pt-btn-primary" onClick={() => setEditing(null)}>+ New session</button>
                </div>
            </div>

            {/* Alerts */}
            <div style={{ marginTop: 14 }}>
                {profile?.redFlags && profile.redFlags.length > 0 && (
                    <div className="pt-alert pt-alert-red"><b>Red flags:</b>&nbsp;{profile.redFlags.join(' · ')}</div>
                )}
                {profile?.allergies && <div className="pt-alert pt-alert-amber"><b>Allergies:</b>&nbsp;{profile.allergies}</div>}
            </div>

            {/* Stats */}
            <div className="pt-stats">
                <div className="pt-stat"><div className="pt-stat-label">Sessions</div><div className="pt-stat-value">{sessions.length}</div></div>
                <div className="pt-stat"><div className="pt-stat-label">Last session</div><div className="pt-stat-value" style={{ fontSize: 18 }}>{formatDate(last?.date)}</div></div>
                <div className="pt-stat">
                    <div className="pt-stat-label">Current pain</div>
                    <div className="pt-stat-value">
                        {last?.painLevel !== undefined && last?.painLevel !== null
                            ? <><span className="pt-pain-dot" style={{ width: 12, height: 12, background: PAIN_SCALE_COLORS[last.painLevel] }} />{last.painLevel}/10</>
                            : '—'}
                    </div>
                </div>
                <div className="pt-stat"><div className="pt-stat-label">Next appointment</div><div className="pt-stat-value" style={{ fontSize: 18 }}>{formatDate(upcoming)}</div></div>
            </div>

            {/* Tabs */}
            <div className="pt-tabs" role="tablist">
                {([['overview', 'Overview'], ['sessions', 'Sessions'], ['history', 'Medical history'], ['documents', 'Documents']] as [Tab, string][]).map(([id, label]) => (
                    <button key={id} role="tab" aria-selected={tab === id} className={`pt-tab${tab === id ? ' active' : ''}`} onClick={() => setTab(id)}>
                        {label}
                        {id === 'sessions' && sessions.length > 0 && <span className="pt-badge">{sessions.length}</span>}
                        {id === 'documents' && record.files.length > 0 && <span className="pt-badge">{record.files.length}</span>}
                    </button>
                ))}
            </div>

            {tab === 'overview' && (
                <div className="pt-two">
                    <div className="pt-stack">
                        <div className="pt-card">
                            <h2>Pain evolution</h2>
                            {chartData.length < 2 ? (
                                <div className="pt-muted pt-small" style={{ padding: '30px 0', textAlign: 'center' }}>
                                    {chartData.length === 0 ? 'No pain scores recorded yet.' : 'The chart appears after the second session with a pain score.'}
                                </div>
                            ) : (
                                <ResponsiveContainer width="100%" height={240}>
                                    <LineChart data={chartData} margin={{ top: 10, right: 16, bottom: 0, left: -18 }}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECE7E3" />
                                        <XAxis dataKey="date" fontSize={12} tickLine={false} />
                                        <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} fontSize={12} tickLine={false} />
                                        <Tooltip formatter={(v: any) => [`${v}/10`, 'Pain']} labelFormatter={(_, p: any) => p?.[0]?.payload?.full || ''} />
                                        <Line type="monotone" dataKey="pain" stroke="#D95213" strokeWidth={3} dot={{ r: 5, fill: '#D95213', stroke: '#fff', strokeWidth: 2 }} activeDot={{ r: 7 }} />
                                    </LineChart>
                                </ResponsiveContainer>
                            )}
                        </div>

                        <div className="pt-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h2>Latest session</h2>
                                {last && <button className="pt-link pt-small" onClick={() => setTab('sessions')}>All sessions →</button>}
                            </div>
                            {!last ? (
                                <div className="pt-empty" style={{ padding: '24px 0' }}>
                                    No sessions yet.<br />
                                    <button className="pt-btn pt-btn-soft" style={{ marginTop: 12 }} onClick={() => setEditing(null)}>+ Record the first session</button>
                                </div>
                            ) : (
                                <dl className="pt-kv">
                                    <dt>Date</dt><dd>{formatDate(last.date)}{nameOf(data?.users, last.worker, 'user') && ` · ${nameOf(data?.users, last.worker, 'user')}`}</dd>
                                    {last.reason && <><dt>Reason</dt><dd>{last.reason}</dd></>}
                                    {last.diagnosis && <><dt>Impression</dt><dd>{last.diagnosis}</dd></>}
                                    {last.treatments.length > 0 && <><dt>Treatment</dt><dd>{last.treatments.join(', ')}</dd></>}
                                    {last.notes && <><dt>Notes</dt><dd>{last.notes}</dd></>}
                                    {last.homeExercises && <><dt>Home exercises</dt><dd>{last.homeExercises}</dd></>}
                                    {last.plan && <><dt>Plan</dt><dd>{last.plan}</dd></>}
                                </dl>
                            )}
                        </div>
                    </div>

                    <div className="pt-stack">
                        <div className="pt-card">
                            <h2>Where it hurts</h2>
                            {last?.painPoints?.length ? (
                                <>
                                    <BodyMap value={last.painPoints} readOnly />
                                    <PainLegend />
                                    <div className="pt-muted pt-small" style={{ textAlign: 'center', marginTop: 6 }}>From the session of {formatDate(last.date)}</div>
                                </>
                            ) : <div className="pt-muted pt-small">No pain points recorded yet.</div>}
                        </div>
                        <div className="pt-card">
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                <h2>Medical summary</h2>
                                <button className="pt-link pt-small" onClick={() => setTab('history')}>Edit →</button>
                            </div>
                            {!profile ? (
                                <div className="pt-muted pt-small">No medical history recorded yet. <button className="pt-link" onClick={() => setTab('history')}>Add it now</button></div>
                            ) : (
                                <dl className="pt-kv">
                                    {profile.mainComplaint && <><dt>Main complaint</dt><dd>{profile.mainComplaint}</dd></>}
                                    {profile.goals && <><dt>Goals</dt><dd>{profile.goals}</dd></>}
                                    {profile.conditions && profile.conditions.length > 0 && <><dt>Conditions</dt><dd>{profile.conditions.join(', ')}</dd></>}
                                    {profile.medications && <><dt>Medication</dt><dd>{profile.medications}</dd></>}
                                    {profile.surgeries && <><dt>Surgeries</dt><dd>{profile.surgeries}</dd></>}
                                    {profile.previousInjuries && <><dt>Previous injuries</dt><dd>{profile.previousInjuries}</dd></>}
                                    {profile.emergencyContactName && <><dt>Emergency</dt><dd>{profile.emergencyContactName} {profile.emergencyContactPhone}</dd></>}
                                </dl>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {tab === 'sessions' && (
                <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                        <h2 style={{ margin: 0 }}>Treatment history</h2>
                        <button className="pt-btn pt-btn-primary" onClick={() => setEditing(null)}>+ New session</button>
                    </div>
                    {sessions.length === 0 ? (
                        <div className="pt-card pt-empty">No sessions recorded yet.</div>
                    ) : (
                        <div className="pt-timeline">
                            {sessions.map((s) => (
                                <SessionCard
                                    key={s._id}
                                    session={s}
                                    data={data}
                                    user={user}
                                    expanded={expanded.has(s._id as string)}
                                    onToggle={() => setExpanded((e) => { const n = new Set(e); if (n.has(s._id as string)) n.delete(s._id as string); else n.add(s._id as string); return n; })}
                                    onEdit={() => setEditing(s)}
                                    onDelete={() => removeSession(s)}
                                />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {tab === 'history' && (
                <ProfileForm clientId={clientId} profile={profile} onSaved={(p) => setRecord((r) => (r ? { ...r, profile: p } : r))} />
            )}

            {tab === 'documents' && (
                <Documents clientId={clientId} files={record.files} user={user} onChange={(files) => setRecord((r) => (r ? { ...r, files } : r))} />
            )}

            {editing !== undefined && (
                <SessionForm
                    clientId={clientId}
                    session={editing}
                    previous={last}
                    data={data}
                    user={user}
                    onClose={() => setEditing(undefined)}
                    onSaved={onSessionSaved}
                />
            )}
        </div>
    );
}
