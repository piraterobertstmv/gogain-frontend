// Dictation for session notes: record in the browser, transcribe on the server, fill the boxes.
// The recording stays in memory in the browser until it is sent, and the server discards it after
// transcription — only the text is kept (in the form, and in the session once saved).
import { useEffect, useRef, useState } from 'react';
import { DictatedSession, transcribeAudio } from '../../services/patients';

const MAX_SECONDS = 15 * 60; // stays well under the 25 MB transcription limit

function pickMimeType(): string {
    if (typeof MediaRecorder === 'undefined') return '';
    for (const type of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
        if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return '';
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

type Phase = 'idle' | 'recording' | 'transcribing';

// Microphone recording; `onAudio` receives the finished recording
function useRecorder(onAudio: (audio: Blob) => void) {
    const [phase, setPhase] = useState<Phase>('idle');
    const [seconds, setSeconds] = useState(0);
    const [error, setError] = useState<string | null>(null);
    const recorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const timerRef = useRef<number | null>(null);
    const onAudioRef = useRef(onAudio);
    onAudioRef.current = onAudio;

    const cleanup = () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        recorderRef.current?.stream.getTracks().forEach((t) => t.stop()); // release the microphone
        recorderRef.current = null;
    };
    useEffect(() => () => { if (recorderRef.current?.state === 'recording') recorderRef.current.stop(); cleanup(); }, []);

    const start = async () => {
        setError(null);
        if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
            setError('This browser cannot record audio.');
            return;
        }
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            const mimeType = pickMimeType();
            const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            chunksRef.current = [];
            recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
            recorder.onstop = () => {
                const audio = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' });
                chunksRef.current = [];
                cleanup();
                if (audio.size > 0) onAudioRef.current(audio);
                else setPhase('idle');
            };
            recorderRef.current = recorder;
            recorder.start(1000);
            setSeconds(0);
            setPhase('recording');
            timerRef.current = window.setInterval(() => {
                setSeconds((s) => {
                    if (s + 1 >= MAX_SECONDS) recorderRef.current?.stop();
                    return s + 1;
                });
            }, 1000);
        } catch (e: any) {
            cleanup();
            setError(e?.name === 'NotAllowedError' ? 'Microphone access was refused. Allow it in the browser to dictate.' : 'Could not start the microphone.');
        }
    };

    const stop = () => {
        if (recorderRef.current?.state === 'recording') {
            setPhase('transcribing');
            recorderRef.current.stop();
        }
    };

    return { phase, setPhase, seconds, error, setError, start, stop };
}

// Small microphone button next to a text box: the transcription is added to that box
export function MicButton({ onText, label = 'Dictate' }: { onText: (text: string) => void, label?: string }) {
    const rec = useRecorder(async (audio) => {
        try {
            const { text } = await transcribeAudio(audio, 'field');
            if (text) onText(text);
            else rec.setError('No speech was recognised.');
        } catch (e: any) {
            rec.setError(e?.message || 'Transcription failed');
        } finally {
            rec.setPhase('idle');
        }
    });

    return (
        <span style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            {rec.phase === 'recording' ? (
                <button type="button" className="pt-mic recording" onClick={rec.stop} title="Stop and transcribe">
                    <span className="pt-rec-dot" /> {fmt(rec.seconds)} · Stop
                </button>
            ) : (
                <button type="button" className="pt-mic" onClick={rec.start} disabled={rec.phase === 'transcribing'} title="Record audio and transcribe it into this box">
                    {rec.phase === 'transcribing' ? 'Transcribing…' : (<><MicIcon /> {label}</>)}
                </button>
            )}
            {rec.error && <span className="pt-mic-error">{rec.error}</span>}
        </span>
    );
}

// One recording for the whole session: transcribed and split into the session boxes
export function SessionDictation({ onFields }: { onFields: (fields: DictatedSession, transcript: string) => void }) {
    const [transcript, setTranscript] = useState('');
    const [showTranscript, setShowTranscript] = useState(false);
    const rec = useRecorder(async (audio) => {
        try {
            const { text, fields } = await transcribeAudio(audio, 'session');
            if (!text) { rec.setError('No speech was recognised.'); return; }
            setTranscript(text);
            onFields(fields || {}, text);
        } catch (e: any) {
            rec.setError(e?.message || 'Transcription failed');
        } finally {
            rec.setPhase('idle');
        }
    });

    return (
        <div>
            <div className="pt-dictate">
                <div className="pt-dictate-text">
                    <div style={{ fontWeight: 700 }}>Dictate the whole session</div>
                    <div className="pt-muted pt-small">
                        {rec.phase === 'recording' ? 'Recording… talk about the visit, then press Stop.'
                            : rec.phase === 'transcribing' ? 'Transcribing and filling in the boxes…'
                                : 'Talk naturally about the visit; the text is added to the right boxes for you to review. The audio is deleted right after transcription.'}
                    </div>
                </div>
                {rec.phase === 'recording' ? (
                    <button type="button" className="pt-btn pt-btn-danger" onClick={rec.stop}><span className="pt-rec-dot" /> {fmt(rec.seconds)} · Stop</button>
                ) : (
                    <button type="button" className="pt-btn pt-btn-primary" onClick={rec.start} disabled={rec.phase === 'transcribing'}>
                        {rec.phase === 'transcribing' ? 'Transcribing…' : (<><MicIcon /> Record</>)}
                    </button>
                )}
            </div>
            {rec.error && <div className="pt-mic-error" style={{ marginTop: 6 }}>{rec.error}</div>}
            {transcript && rec.phase === 'idle' && (
                <div className="pt-small" style={{ marginTop: 8 }}>
                    <span style={{ color: '#1F7A45', fontWeight: 600 }}>✓ Added to the boxes below — please review.</span>{' '}
                    <button type="button" className="pt-link pt-small" onClick={() => setShowTranscript((v) => !v)}>{showTranscript ? 'Hide transcript' : 'Show transcript'}</button>
                    {showTranscript && <div className="pt-muted" style={{ marginTop: 6, whiteSpace: 'pre-wrap', background: '#F8F8F7', borderRadius: 8, padding: '8px 10px' }}>{transcript}</div>}
                </div>
            )}
        </div>
    );
}

const MicIcon = () => (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0" /><path d="M12 17v4" />
    </svg>
);
