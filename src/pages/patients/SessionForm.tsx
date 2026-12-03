import { useState } from 'react';
import Modal from 'react-bootstrap/Modal';
import { BodyMap, PainPoint, painColor } from '../../components/BodyMap';
import { DictatedSession, PAIN_TYPES, PatientSession, saveSession, TREATMENTS } from '../../services/patients';
import { MicButton, SessionDictation } from './Dictation';
import { Chips, PainLegend, PainScale, toDateInput, toDateTimeInput } from './shared';

function emptySession(user: any, previous?: PatientSession): PatientSession {
    return {
        date: toDateTimeInput(new Date()),
        worker: user?._id || '',
        center: '',
        reason: previous?.reason || '',
        painLevel: null,
        painPoints: [],
        painTypes: [],
        evolution: '',
        subjective: '', objective: '', diagnosis: '',
        treatments: [], treatmentNotes: '',
        notes: '', homeExercises: '', plan: '',
        nextAppointment: '',
    };
}

// Create or edit a treatment session. `previous` = the latest session, used to pre-fill and copy pain points.
export function SessionForm({ clientId, session, previous, data, user, onClose, onSaved }: {
    clientId: string;
    session: PatientSession | null;      // null = new session
    previous?: PatientSession;
    data: any;
    user: any;
    onClose: () => void;
    onSaved: (session: PatientSession) => void;
}) {
    const [form, setForm] = useState<PatientSession>(() => session
        ? { ...session, date: toDateTimeInput(session.date), nextAppointment: toDateInput(session.nextAppointment) }
        : emptySession(user, previous));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const set = <K extends keyof PatientSession>(key: K, value: PatientSession[K]) => setForm((f) => ({ ...f, [key]: value }));
    // Dictated text is added after what is already written
    const appendText = (key: keyof PatientSession, text: string) => setForm((f) => {
        const current = String((f[key] as string) || '').trim();
        return { ...f, [key]: current ? `${current}\n${text}` : text };
    });
    // Whole-session dictation: text boxes get the new text appended, lists are merged,
    // pain level / evolution are only filled if still empty
    const applyDictation = (fields: DictatedSession) => setForm((f) => {
        const next: PatientSession = { ...f };
        (['reason', 'subjective', 'objective', 'diagnosis', 'treatmentNotes', 'notes', 'homeExercises', 'plan'] as const).forEach((key) => {
            const text = fields[key];
            if (!text) return;
            const current = String(next[key] || '').trim();
            (next as any)[key] = key === 'reason' && current ? current : current ? `${current}\n${text}` : text;
        });
        if (fields.treatments?.length) next.treatments = [...new Set([...(next.treatments || []), ...fields.treatments])];
        if (fields.painTypes?.length) next.painTypes = [...new Set([...(next.painTypes || []), ...fields.painTypes])];
        if (fields.painLevel !== undefined && (next.painLevel === null || next.painLevel === undefined)) next.painLevel = fields.painLevel;
        if (fields.evolution && !next.evolution) next.evolution = fields.evolution;
        return next;
    });
    const setPoint = (region: string, intensity: number) =>
        set('painPoints', form.painPoints.map((p) => (p.region === region ? { ...p, intensity } : p)));

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            const payload: PatientSession = {
                ...form,
                // All treatments take place at BOSQUET
                center: bosquetId || form.center || '',
                date: form.date ? new Date(form.date).toISOString() : new Date().toISOString(),
                nextAppointment: form.nextAppointment ? new Date(`${form.nextAppointment}T12:00:00`).toISOString() : '',
            };
            onSaved(await saveSession(clientId, payload));
        } catch (e: any) {
            setError(e.message || 'Could not save the session');
            setSaving(false);
        }
    };

    const field = (key: keyof PatientSession, label: string, placeholder = '', wide = true, rows = 3) => (
        <div className={`pt-field${wide ? ' pt-field-wide' : ''}`}>
            <div className="pt-field-label">
                <label htmlFor={`s-${String(key)}`}>{label}</label>
                <MicButton onText={(text) => appendText(key, text)} />
            </div>
            <textarea id={`s-${String(key)}`} rows={rows} placeholder={placeholder} value={(form[key] as string) || ''} onChange={(e) => set(key, e.target.value as any)} />
        </div>
    );

    const users = (data?.users || []) as any[];
    const bosquetId: string = ((data?.center || []) as any[]).find((c) => String(c.name || '').trim().toUpperCase() === 'BOSQUET')?._id || '';

    return (
        <Modal show onHide={saving ? undefined : onClose} size="xl" centered scrollable className="pt-modal" backdrop="static">
            <Modal.Header closeButton={!saving}>
                <Modal.Title>{session ? 'Edit session' : 'New session'}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="pt" style={{ background: '#fff', padding: '18px 24px 0', minHeight: 'auto' }}>
                {/* 0. Dictation */}
                <div className="pt-form-section">
                    <SessionDictation onFields={(fields) => applyDictation(fields)} />
                </div>

                {/* 1. Visit */}
                <div className="pt-form-section">
                    <div className="pt-form-section-title">Visit</div>
                    <div className="pt-fields">
                        <div className="pt-field">
                            <label htmlFor="s-date">Date & time</label>
                            <input id="s-date" type="datetime-local" value={form.date} onChange={(e) => set('date', e.target.value)} />
                        </div>
                        <div className="pt-field">
                            <label htmlFor="s-worker">Practitioner</label>
                            <select id="s-worker" value={form.worker || ''} onChange={(e) => set('worker', e.target.value)}>
                                <option value="">—</option>
                                {users.filter((u) => u.active !== false || u._id === form.worker).map((u) => <option key={u._id} value={u._id}>{`${u.firstName || ''} ${u.lastName || ''}`.trim()}</option>)}
                            </select>
                        </div>
                        <div className="pt-field pt-field-wide">
                            <div className="pt-field-label">
                                <label htmlFor="s-reason">Reason for consultation</label>
                                <MicButton onText={(text) => appendText('reason', text)} />
                            </div>
                            <input id="s-reason" placeholder="e.g. Lower back pain after lifting, follow-up of knee sprain…" value={form.reason || ''} onChange={(e) => set('reason', e.target.value)} />
                        </div>
                    </div>
                </div>

                {/* 2. Pain */}
                <div className="pt-form-section">
                    <div className="pt-form-section-title">Pain</div>
                    <div className="pt-pain-layout">
                        <div>
                            <BodyMap value={form.painPoints} onChange={(points) => set('painPoints', points)} />
                            <PainLegend />
                        </div>
                        <div className="pt-stack" style={{ gap: 16 }}>
                            <div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                                    <h3 style={{ margin: 0 }}>Pain points</h3>
                                    {!session && previous?.painPoints?.length ? (
                                        <button type="button" className="pt-link pt-small" onClick={() => set('painPoints', previous.painPoints.map((p) => ({ ...p })))}>
                                            Copy from last session
                                        </button>
                                    ) : null}
                                </div>
                                {form.painPoints.length === 0 ? (
                                    <div className="pt-muted pt-small">Click on the body to mark where it hurts. Adjust the intensity of each point below.</div>
                                ) : (
                                    <div className="pt-points">
                                        {form.painPoints.map((p: PainPoint) => (
                                            <div key={p.region} className="pt-point">
                                                <span>{p.label}</span>
                                                <input type="range" min={0} max={10} value={p.intensity} onChange={(e) => setPoint(p.region, Number(e.target.value))} aria-label={`${p.label} intensity`} />
                                                <span className="pt-point-value" style={{ background: painColor(p.intensity) }}>{p.intensity}</span>
                                                <button type="button" className="pt-point-remove" aria-label={`Remove ${p.label}`} onClick={() => set('painPoints', form.painPoints.filter((x) => x.region !== p.region))}>×</button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                            <div>
                                <h3>Overall pain today</h3>
                                <PainScale value={form.painLevel} onChange={(v) => set('painLevel', v)} />
                            </div>
                            <div>
                                <h3>Type of pain</h3>
                                <Chips options={PAIN_TYPES} value={form.painTypes} onChange={(v) => set('painTypes', v)} />
                            </div>
                            <div>
                                <h3>Since the last session</h3>
                                <div className="pt-seg">
                                    {([['better', 'Better'], ['same', 'Same'], ['worse', 'Worse'], ['', 'First visit / n.a.']] as const).map(([value, label]) => (
                                        <button key={value} type="button" className={form.evolution === value ? 'active' : ''} onClick={() => set('evolution', value)}>{label}</button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* 3. Assessment */}
                <div className="pt-form-section">
                    <div className="pt-form-section-title">Assessment</div>
                    <div className="pt-fields">
                        {field('subjective', 'What the patient reports', 'Symptoms, when it started, what makes it better or worse, sleep, work…', false)}
                        {field('objective', 'Examination findings', 'Posture, range of motion, strength, palpation, orthopaedic tests…', false)}
                        {field('diagnosis', 'Clinical impression / diagnosis', 'e.g. Mechanical low back pain with muscle contracture of the left QL', true, 2)}
                    </div>
                </div>

                {/* 4. Treatment */}
                <div className="pt-form-section">
                    <div className="pt-form-section-title">Treatment</div>
                    <Chips options={TREATMENTS} value={form.treatments} onChange={(v) => set('treatments', v)} />
                    <div className="pt-fields" style={{ marginTop: 14 }}>
                        {field('treatmentNotes', 'Treatment details', 'Areas treated, techniques, parameters, patient response…', true, 2)}
                    </div>
                </div>

                {/* 5. Notes & plan */}
                <div className="pt-form-section">
                    <div className="pt-form-section-title">Notes & plan</div>
                    <div className="pt-fields">
                        {field('notes', 'Session notes', 'Anything worth remembering for the next visit', true, 4)}
                        {field('homeExercises', 'Home exercises & advice', 'Exercises, sets/reps, ergonomics, ice/heat…', false)}
                        {field('plan', 'Plan for next sessions', 'Objectives, frequency, when to re-evaluate…', false)}
                        <div className="pt-field">
                            <label htmlFor="s-next">Next appointment</label>
                            <input id="s-next" type="date" value={(form.nextAppointment as string) || ''} onChange={(e) => set('nextAppointment', e.target.value)} />
                        </div>
                    </div>
                </div>

                <div className="pt-form-footer">
                    {error ? <span style={{ color: '#C9342F', marginRight: 'auto', fontSize: 14 }}>{error}</span> : <span className="pt-muted pt-small">Everything is saved to the patient's medical file.</span>}
                    <button type="button" className="pt-btn pt-btn-ghost" onClick={onClose} disabled={saving}>Cancel</button>
                    <button type="button" className="pt-btn pt-btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving…' : session ? 'Save changes' : 'Save session'}</button>
                </div>
            </Modal.Body>
        </Modal>
    );
}
