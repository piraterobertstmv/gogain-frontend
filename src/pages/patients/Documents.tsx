import { useEffect, useRef, useState } from 'react';
import Modal from 'react-bootstrap/Modal';
import { deleteFile, fetchFileBlob, FILE_CATEGORIES, PatientFile, uploadFile } from '../../services/patients';
import { formatDate, formatSize } from './shared';

const ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,application/pdf,application/dicom,.dcm';
const MAX_MB = 20;

const isImage = (f: PatientFile) => f.contentType.startsWith('image/') && !/heic|heif/.test(f.contentType);
const isPdf = (f: PatientFile) => f.contentType === 'application/pdf';

// Thumbnail: images are downloaded (with the auth header) and shown; other files get an icon
function Thumb({ file }: { file: PatientFile }) {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => {
        if (!isImage(file)) return;
        let objectUrl: string | null = null;
        let cancelled = false;
        fetchFileBlob(file._id).then((blob) => { if (!cancelled) { objectUrl = URL.createObjectURL(blob); setUrl(objectUrl); } }).catch(() => {});
        return () => { cancelled = true; if (objectUrl) URL.revokeObjectURL(objectUrl); };
    }, [file]);
    if (url) return <img src={url} alt={file.filename} />;
    return (
        <div style={{ textAlign: 'center', color: '#8A8A88' }}>
            <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></svg>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>{isPdf(file) ? 'PDF' : file.contentType.split('/')[1]?.toUpperCase() || 'FILE'}</div>
        </div>
    );
}

export function Documents({ clientId, files, user, onChange }: { clientId: string, files: PatientFile[], user: any, onChange: (files: PatientFile[]) => void }) {
    const inputRef = useRef<HTMLInputElement>(null);
    const [pending, setPending] = useState<File | null>(null);
    const [category, setCategory] = useState('X-ray');
    const [description, setDescription] = useState('');
    const [documentDate, setDocumentDate] = useState('');
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [drag, setDrag] = useState(false);
    const [filter, setFilter] = useState('All');
    const [viewer, setViewer] = useState<{ file: PatientFile, url: string } | null>(null);

    const pick = (file: File | undefined) => {
        setError(null);
        if (!file) return;
        if (file.size > MAX_MB * 1024 * 1024) { setError(`"${file.name}" is larger than ${MAX_MB} MB`); return; }
        setPending(file);
        if (file.type === 'application/pdf' && category === 'X-ray') setCategory('Medical report');
    };

    const upload = async () => {
        if (!pending) return;
        setUploading(true);
        setError(null);
        try {
            const saved = await uploadFile(clientId, pending, { category, description, documentDate });
            onChange([saved, ...files]);
            setPending(null); setDescription(''); setDocumentDate('');
            if (inputRef.current) inputRef.current.value = '';
        } catch (e: any) {
            setError(e.message || 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    const open = async (file: PatientFile) => {
        try {
            const blob = await fetchFileBlob(file._id);
            const url = URL.createObjectURL(blob);
            if (isImage(file) || isPdf(file)) setViewer({ file, url });
            else { const a = document.createElement('a'); a.href = url; a.download = file.filename; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
        } catch (e: any) {
            setError(e.message);
        }
    };

    const download = () => {
        if (!viewer) return;
        const a = document.createElement('a');
        a.href = viewer.url; a.download = viewer.file.filename; a.click();
    };

    const remove = async (file: PatientFile) => {
        if (!window.confirm(`Delete "${file.filename}"? This cannot be undone.`)) return;
        try {
            await deleteFile(file._id);
            onChange(files.filter((f) => f._id !== file._id));
        } catch (e: any) {
            setError(e.message);
        }
    };

    const canDelete = (file: PatientFile) => user?.isAdmin === true || file.uploadedBy === user?._id;
    const categories = ['All', ...FILE_CATEGORIES.filter((c) => files.some((f) => f.category === c))];
    const shown = filter === 'All' ? files : files.filter((f) => f.category === filter);

    return (
        <div className="pt-stack">
            <div className="pt-card">
                <h2>Upload a document</h2>
                <div
                    className={`pt-drop${drag ? ' drag' : ''}`}
                    onClick={() => inputRef.current?.click()}
                    onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => { e.preventDefault(); setDrag(false); pick(e.dataTransfer.files?.[0]); }}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => { if (e.key === 'Enter') inputRef.current?.click(); }}
                >
                    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#DA5214" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><path d="m17 8-5-5-5 5" /><path d="M12 3v12" /></svg>
                    <div style={{ fontWeight: 600, marginTop: 8 }}>{pending ? pending.name : 'Drop a file here or click to choose'}</div>
                    <div className="pt-muted pt-small">{pending ? formatSize(pending.size) : `X-rays, MRI, scans, reports, prescriptions · JPG, PNG, PDF, DICOM · max ${MAX_MB} MB`}</div>
                    <input ref={inputRef} type="file" accept={ACCEPT} hidden onChange={(e) => pick(e.target.files?.[0])} />
                </div>
                {pending && (
                    <div className="pt-fields" style={{ marginTop: 16 }}>
                        <div className="pt-field">
                            <label htmlFor="d-cat">Type</label>
                            <select id="d-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                                {FILE_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                            </select>
                        </div>
                        <div className="pt-field">
                            <label htmlFor="d-date">Date of the exam</label>
                            <input id="d-date" type="date" value={documentDate} onChange={(e) => setDocumentDate(e.target.value)} />
                        </div>
                        <div className="pt-field pt-field-wide">
                            <label htmlFor="d-desc">Description</label>
                            <input id="d-desc" placeholder="e.g. Lumbar spine X-ray, AP and lateral" value={description} onChange={(e) => setDescription(e.target.value)} />
                        </div>
                        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }} className="pt-field-wide">
                            <button className="pt-btn pt-btn-ghost" disabled={uploading} onClick={() => { setPending(null); if (inputRef.current) inputRef.current.value = ''; }}>Cancel</button>
                            <button className="pt-btn pt-btn-primary" disabled={uploading} onClick={upload}>{uploading ? 'Uploading…' : 'Upload'}</button>
                        </div>
                    </div>
                )}
                {error && <div className="pt-alert pt-alert-red" style={{ marginTop: 12, marginBottom: 0 }}>{error}</div>}
            </div>

            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0 }}>Documents</h2>
                    {files.length > 0 && (
                        <div className="pt-seg">
                            {categories.map((c) => <button key={c} className={filter === c ? 'active' : ''} onClick={() => setFilter(c)}>{c}</button>)}
                        </div>
                    )}
                </div>
                {shown.length === 0 ? (
                    <div className="pt-card pt-empty" style={{ marginTop: 14 }}>No documents yet.</div>
                ) : (
                    <div className="pt-files">
                        {shown.map((file) => (
                            <div key={file._id} className="pt-file">
                                <div className="pt-file-thumb" onClick={() => open(file)} title="Open"><Thumb file={file} /></div>
                                <div className="pt-file-info">
                                    <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                                        <span className="pt-badge pt-badge-orange">{file.category}</span>
                                        <span className="pt-muted" style={{ fontSize: 12 }}>{formatDate(file.documentDate || file.uploadDate)}</span>
                                    </div>
                                    <div className="pt-file-name" title={file.filename}>{file.description || file.filename}</div>
                                    <div className="pt-muted" style={{ fontSize: 12 }}>{formatSize(file.size)}{file.uploadedByName ? ` · by ${file.uploadedByName}` : ''}</div>
                                    <div className="pt-file-actions">
                                        <button className="pt-btn pt-btn-soft pt-btn-sm" onClick={() => open(file)}>Open</button>
                                        {canDelete(file) && <button className="pt-btn pt-btn-danger pt-btn-sm" onClick={() => remove(file)}>Delete</button>}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <Modal show={viewer !== null} onHide={() => { if (viewer) URL.revokeObjectURL(viewer.url); setViewer(null); }} size="xl" centered className="pt-modal">
                <Modal.Header closeButton>
                    <Modal.Title style={{ fontSize: 17 }}>{viewer?.file.description || viewer?.file.filename}</Modal.Title>
                </Modal.Header>
                <Modal.Body className="pt-viewer">
                    {viewer && (isImage(viewer.file) ? <img src={viewer.url} alt={viewer.file.filename} /> : <iframe src={viewer.url} title={viewer.file.filename} />)}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 0 4px' }}>
                        <span className="pt-muted pt-small">{viewer?.file.category} · {formatDate(viewer?.file.documentDate || viewer?.file.uploadDate)}</span>
                        <button className="pt-btn pt-btn-ghost pt-btn-sm" onClick={download}>Download</button>
                    </div>
                </Modal.Body>
            </Modal>
        </div>
    );
}
