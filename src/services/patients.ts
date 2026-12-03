// API calls for the Patients pages (medical profile, sessions, documents).
import { API_URL, apiFetch, handleUnauthorized } from './api';
import type { PainPoint } from '../components/BodyMap';

export interface PatientSummary {
    client: string;
    visits: number;            // revenue transactions (appointments billed)
    lastVisit: string | null;
    sessions: number;          // medical sessions recorded
    lastSession?: string | null;
    lastPain?: number | null;
}

export interface PatientProfile {
    occupation?: string;
    activityLevel?: string;
    sports?: string;
    dominantSide?: string;
    heightCm?: number | '';
    weightKg?: number | '';
    mainComplaint?: string;
    onsetDate?: string | null;
    goals?: string;
    conditions?: string[];
    medicalHistory?: string;
    surgeries?: string;
    medications?: string;
    allergies?: string;
    previousInjuries?: string;
    familyHistory?: string;
    redFlags?: string[];
    referredBy?: string;
    doctorName?: string;
    emergencyContactName?: string;
    emergencyContactPhone?: string;
    consentGiven?: boolean;
    consentDate?: string | null;
    generalNotes?: string;
    updatedAt?: string;
    updatedBy?: string;
}

export interface PatientSession {
    _id?: string;
    date: string;
    worker?: string;
    center?: string;
    reason?: string;
    painLevel?: number | null;
    painPoints: PainPoint[];
    painTypes: string[];
    evolution?: '' | 'better' | 'same' | 'worse';
    subjective?: string;
    objective?: string;
    diagnosis?: string;
    treatments: string[];
    treatmentNotes?: string;
    notes?: string;
    homeExercises?: string;
    plan?: string;
    nextAppointment?: string | null;
    createdBy?: string;
    createdAt?: string;
    updatedAt?: string;
}

export interface PatientFile {
    _id: string;
    filename: string;
    contentType: string;
    size: number;
    uploadDate: string;
    category: string;
    description: string;
    documentDate: string | null;
    uploadedBy: string;
    uploadedByName: string;
}

export interface PatientRecord {
    client: any;
    profile: PatientProfile | null;
    sessions: PatientSession[];
    files: PatientFile[];
}

async function json<T>(response: Response, what: string): Promise<T> {
    if (!response.ok) {
        let message = `${what} failed (${response.status})`;
        try { const body = await response.json(); if (body?.message) message = body.message; } catch { /* not JSON */ }
        throw new Error(message);
    }
    return response.json();
}

export async function fetchPatientSummary(): Promise<PatientSummary[]> {
    const body = await json<{ patients: PatientSummary[] }>(await apiFetch('patients/summary'), 'Loading patients');
    return body.patients || [];
}

export async function fetchPatient(clientId: string): Promise<PatientRecord> {
    return json<PatientRecord>(await apiFetch(`patients/${clientId}`), 'Loading patient');
}

export async function saveProfile(clientId: string, profile: PatientProfile): Promise<PatientProfile> {
    const body = await json<{ profile: PatientProfile }>(
        await apiFetch(`patients/${clientId}/profile`, { method: 'PUT', body: JSON.stringify(profile) }),
        'Saving medical profile'
    );
    return body.profile;
}

export async function saveSession(clientId: string, session: PatientSession): Promise<PatientSession> {
    const response = session._id
        ? await apiFetch(`patients/sessions/${session._id}`, { method: 'PUT', body: JSON.stringify(session) })
        : await apiFetch(`patients/${clientId}/sessions`, { method: 'POST', body: JSON.stringify(session) });
    const body = await json<{ session: PatientSession }>(response, 'Saving session');
    return body.session;
}

export async function deleteSession(id: string): Promise<void> {
    await json(await apiFetch(`patients/sessions/${id}`, { method: 'DELETE' }), 'Deleting session');
}

// Multipart upload: no JSON content type (the browser sets the multipart boundary)
export async function uploadFile(clientId: string, file: File, meta: { category: string, description: string, documentDate: string }): Promise<PatientFile> {
    const form = new FormData();
    form.append('category', meta.category);
    form.append('description', meta.description);
    if (meta.documentDate) form.append('documentDate', meta.documentDate);
    form.append('file', file);
    const token = localStorage.getItem('authToken');
    const response = await fetch(`${API_URL}patients/${clientId}/files`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
    }).then(handleUnauthorized);
    const body = await json<{ file: PatientFile }>(response, 'Uploading file');
    return body.file;
}

// Files need the auth header, so they're downloaded as a blob and shown through an object URL
export async function fetchFileBlob(id: string): Promise<Blob> {
    const token = localStorage.getItem('authToken');
    const response = await fetch(`${API_URL}patients/files/${id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then(handleUnauthorized);
    if (!response.ok) throw new Error(`Loading file failed (${response.status})`);
    return response.blob();
}

export async function deleteFile(id: string): Promise<void> {
    await json(await apiFetch(`patients/files/${id}`, { method: 'DELETE' }), 'Deleting file');
}

// ---- Option lists used by the forms ----
export const CONDITIONS = [
    'Hypertension', 'Diabetes', 'Heart condition', 'Osteoporosis', 'Arthritis / arthrosis', 'Asthma',
    'Thyroid disorder', 'Pregnancy', 'Cancer (current or past)', 'Pacemaker / implant', 'Anticoagulant therapy',
    'Epilepsy', 'Herniated disc', 'Scoliosis', 'Fibromyalgia', 'Migraine',
];

export const RED_FLAGS = [
    'Unexplained weight loss', 'Night pain / pain at rest', 'Fever', 'Recent trauma',
    'Numbness / loss of strength', 'Bladder or bowel changes', 'History of cancer', 'Saddle anaesthesia',
];

export const PAIN_TYPES = ['Sharp', 'Dull / aching', 'Burning', 'Stabbing', 'Throbbing', 'Tingling', 'Numbness', 'Stiffness', 'Radiating', 'Cramping'];

export const TREATMENTS = [
    'Manual therapy', 'Massage', 'Joint mobilisation', 'Manipulation', 'Myofascial release', 'Dry needling',
    'Stretching', 'Therapeutic exercise', 'Kinesio taping', 'Electrotherapy (TENS)', 'Ultrasound', 'Shockwave',
    'Heat / cold therapy', 'Radiofrequency / diathermy', 'Postural re-education', 'Advice / education',
];

export const ACTIVITY_LEVELS = [
    { value: 'sedentary', label: 'Sedentary' },
    { value: 'light', label: 'Light (1–2×/week)' },
    { value: 'moderate', label: 'Moderate (3–4×/week)' },
    { value: 'active', label: 'Very active (5+×/week)' },
    { value: 'athlete', label: 'Professional athlete' },
];

export const FILE_CATEGORIES = ['X-ray', 'MRI', 'CT scan', 'Ultrasound', 'Medical report', 'Prescription', 'Photo', 'Other'];

// ---- Dictation ----
// The recording is sent once for transcription; the server keeps it in memory only and discards it.
export interface DictatedSession {
    reason?: string; subjective?: string; objective?: string; diagnosis?: string; treatmentNotes?: string;
    notes?: string; homeExercises?: string; plan?: string;
    treatments?: string[]; painTypes?: string[]; painLevel?: number; evolution?: 'better' | 'same' | 'worse';
}

export async function transcribeAudio(audio: Blob, mode: 'field' | 'session'): Promise<{ text: string, fields?: DictatedSession }> {
    const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm';
    const form = new FormData();
    form.append('mode', mode);
    form.append('audio', audio, `dictation.${ext}`);
    const token = localStorage.getItem('authToken');
    const response = await fetch(`${API_URL}patients/transcribe`, {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: form,
    }).then(handleUnauthorized);
    return json(response, 'Transcription');
}
