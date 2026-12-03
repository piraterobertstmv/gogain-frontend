import { useEffect, useState } from 'react';
import { ACTIVITY_LEVELS, CONDITIONS, PatientProfile, RED_FLAGS, saveProfile } from '../../services/patients';
import { Chips, formatDate, toDateInput } from './shared';

// The patient's medical history (anamnesis). Edited in place, saved with one button.
export function ProfileForm({ clientId, profile, onSaved }: { clientId: string, profile: PatientProfile | null, onSaved: (p: PatientProfile) => void }) {
    const toForm = (p: PatientProfile | null): PatientProfile => ({
        ...(p || {}),
        conditions: p?.conditions || [],
        redFlags: p?.redFlags || [],
        onsetDate: toDateInput(p?.onsetDate),
        heightCm: p?.heightCm ?? '',
        weightKg: p?.weightKg ?? '',
    });
    const [form, setForm] = useState<PatientProfile>(() => toForm(profile));
    const [dirty, setDirty] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean, text: string } | null>(null);

    useEffect(() => { setForm(toForm(profile)); setDirty(false); }, [profile]);

    const set = <K extends keyof PatientProfile>(key: K, value: PatientProfile[K]) => {
        setForm((f) => ({ ...f, [key]: value }));
        setDirty(true);
        setMessage(null);
    };

    const save = async () => {
        setSaving(true);
        try {
            const saved = await saveProfile(clientId, {
                ...form,
                onsetDate: form.onsetDate ? new Date(`${form.onsetDate}T12:00:00`).toISOString() : '',
            } as PatientProfile);
            onSaved(saved);
            setDirty(false);
            setMessage({ ok: true, text: 'Medical history saved' });
        } catch (e: any) {
            setMessage({ ok: false, text: e.message || 'Could not save' });
        } finally {
            setSaving(false);
        }
    };

    const text = (key: keyof PatientProfile, label: string, placeholder = '', wide = false) => (
        <div className={`pt-field${wide ? ' pt-field-wide' : ''}`}>
            <label htmlFor={`p-${String(key)}`}>{label}</label>
            <textarea id={`p-${String(key)}`} rows={wide ? 3 : 2} placeholder={placeholder} value={(form[key] as string) || ''} onChange={(e) => set(key, e.target.value as any)} />
        </div>
    );
    const input = (key: keyof PatientProfile, label: string, placeholder = '', type = 'text') => (
        <div className="pt-field">
            <label htmlFor={`p-${String(key)}`}>{label}</label>
            <input id={`p-${String(key)}`} type={type} placeholder={placeholder} value={(form[key] as any) ?? ''} onChange={(e) => set(key, (type === 'number' ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value) as any)} />
        </div>
    );

    const bmi = form.heightCm && form.weightKg ? (Number(form.weightKg) / Math.pow(Number(form.heightCm) / 100, 2)) : null;

    return (
        <div className="pt-card">
            <div className="pt-form-section">
                <div className="pt-form-section-title">Consent</div>
                <label className="pt-check">
                    <input type="checkbox" checked={!!form.consentGiven} onChange={(e) => set('consentGiven', e.target.checked)} />
                    The patient has given consent to store and process their health data
                </label>
                {profile?.consentGiven && profile.consentDate && <div className="pt-muted pt-small" style={{ marginTop: 6 }}>Consent recorded on {formatDate(profile.consentDate)}</div>}
            </div>

            <div className="pt-form-section">
                <div className="pt-form-section-title">Reason for coming & goals</div>
                <div className="pt-fields">
                    {text('mainComplaint', 'Main complaint', 'What brings the patient to the clinic', true)}
                    {input('onsetDate', 'Since when', '', 'date')}
                    {text('goals', 'Patient goals', 'e.g. Run a half-marathon in April, sleep without pain…')}
                    {input('referredBy', 'Referred by', 'Doctor, friend, Instagram…')}
                    {input('doctorName', 'GP / specialist')}
                </div>
            </div>

            <div className="pt-form-section">
                <div className="pt-form-section-title">Lifestyle</div>
                <div className="pt-fields">
                    {input('occupation', 'Occupation', 'e.g. Office work, nurse, builder')}
                    <div className="pt-field">
                        <label htmlFor="p-activity">Physical activity</label>
                        <select id="p-activity" value={form.activityLevel || ''} onChange={(e) => set('activityLevel', e.target.value)}>
                            <option value="">—</option>
                            {ACTIVITY_LEVELS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                        </select>
                    </div>
                    {input('sports', 'Sports', 'e.g. Padel, running, gym')}
                    <div className="pt-field">
                        <label htmlFor="p-side">Dominant side</label>
                        <select id="p-side" value={form.dominantSide || ''} onChange={(e) => set('dominantSide', e.target.value)}>
                            <option value="">—</option>
                            <option value="right">Right</option>
                            <option value="left">Left</option>
                            <option value="ambidextrous">Ambidextrous</option>
                        </select>
                    </div>
                    {input('heightCm', 'Height (cm)', '', 'number')}
                    {input('weightKg', 'Weight (kg)', '', 'number')}
                    {bmi && isFinite(bmi) ? <div className="pt-field"><label>BMI</label><div style={{ padding: '9px 0', fontWeight: 700 }}>{bmi.toFixed(1)}</div></div> : null}
                </div>
            </div>

            <div className="pt-form-section">
                <div className="pt-form-section-title">Medical history</div>
                <h3>Conditions</h3>
                <Chips options={CONDITIONS} value={form.conditions || []} onChange={(v) => set('conditions', v)} />
                <div className="pt-fields" style={{ marginTop: 16 }}>
                    {text('medicalHistory', 'Other conditions / history', '', true)}
                    {text('surgeries', 'Surgeries', 'Type and year')}
                    {text('previousInjuries', 'Previous injuries', 'Fractures, sprains, tears…')}
                    {text('medications', 'Current medication')}
                    {text('allergies', 'Allergies', 'Medication, latex, creams…')}
                    {text('familyHistory', 'Family history')}
                </div>
            </div>

            <div className="pt-form-section">
                <div className="pt-form-section-title">Red flags</div>
                <div className="pt-muted pt-small" style={{ marginBottom: 10 }}>Warning signs that may need a medical referral. They are shown at the top of the patient's file.</div>
                <Chips options={RED_FLAGS} value={form.redFlags || []} onChange={(v) => set('redFlags', v)} tone="red" />
            </div>

            <div className="pt-form-section">
                <div className="pt-form-section-title">Emergency contact & notes</div>
                <div className="pt-fields">
                    {input('emergencyContactName', 'Emergency contact')}
                    {input('emergencyContactPhone', 'Emergency phone', '', 'tel')}
                    {text('generalNotes', 'General notes', '', true)}
                </div>
            </div>

            <div className="pt-form-footer">
                {message
                    ? <span style={{ marginRight: 'auto', fontSize: 14, color: message.ok ? '#1F7A45' : '#C9342F' }}>{message.text}</span>
                    : <span className="pt-muted pt-small">{dirty ? 'You have unsaved changes' : profile?.updatedAt ? `Last updated ${formatDate(profile.updatedAt)}` : 'No medical history recorded yet'}</span>}
                <button className="pt-btn pt-btn-ghost" disabled={!dirty || saving} onClick={() => { setForm(toForm(profile)); setDirty(false); }}>Discard</button>
                <button className="pt-btn pt-btn-primary" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save medical history'}</button>
            </div>
        </div>
    );
}
