import { useState } from 'react';
import { BACK_SHAPES, BACK_VIEWBOX, BodyShape, FRONT_SHAPES, FRONT_VIEWBOX } from './bodyMapShapes';

// Interactive body map (front + back) drawn as an anatomy chart: grey muscle groups separated by
// white gaps. Each muscle group is selectable per side; selected groups are coloured by pain intensity.
// Artwork: see bodyMapShapes.ts (MIT licensed).

export interface PainPoint {
    region: string;      // e.g. "back-lower-back-L"
    label: string;       // e.g. "Left lower back (lumbar)"
    intensity: number;   // 0–10
}

type View = 'front' | 'back';

export interface Region {
    id: string;
    label: string;
    view: View;
    paths: string[];
}

// Clinical names per muscle group and view ("side" groups get "Left"/"Right" in front)
const NAMES: Record<View, Record<string, string>> = {
    front: {
        head: 'Head / face',
        neck: 'neck (front)',
        trapezius: 'upper trapezius',
        deltoids: 'shoulder (front deltoid)',
        chest: 'chest (pectoral)',
        biceps: 'biceps',
        triceps: 'triceps',
        forearm: 'forearm',
        hands: 'wrist / hand',
        abs: 'abdominals',
        obliques: 'side / obliques',
        adductors: 'groin / inner thigh (adductors)',
        quadriceps: 'thigh (quadriceps)',
        knees: 'knee',
        tibialis: 'shin (tibialis)',
        calves: 'calf (inner)',
        ankles: 'ankle',
        feet: 'foot',
    },
    back: {
        head: 'Head (back)',
        neck: 'neck (back)',
        trapezius: 'trapezius',
        deltoids: 'shoulder (rear deltoid)',
        'upper-back': 'upper back (lats / rhomboids)',
        triceps: 'triceps',
        forearm: 'forearm',
        hands: 'hand',
        'lower-back': 'lower back (lumbar)',
        gluteal: 'glute',
        adductors: 'inner thigh (adductors)',
        hamstring: 'back of thigh (hamstring)',
        calves: 'calf',
        ankles: 'Achilles / ankle',
        feet: 'heel / foot',
    },
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function buildRegions(view: View, shapes: BodyShape[]): Region[] {
    const out: Region[] = [];
    const names = NAMES[view];
    // Hair is drawn as part of the head
    const hair = shapes.find((s) => s.slug === 'hair');
    for (const shape of shapes) {
        if (shape.slug === 'hair') continue;
        const name = names[shape.slug] || shape.slug;
        const common = shape.slug === 'head' && hair ? [...shape.common, ...hair.common] : shape.common;
        if (common.length) {
            out.push({ id: `${view}-${shape.slug}`, label: cap(shape.left.length ? `${name} (centre)` : name), view, paths: common });
        }
        // Viewer-left = patient's right on the front, patient's left on the back
        const viewerLeftSide = view === 'front' ? 'R' : 'L';
        const viewerRightSide = viewerLeftSide === 'R' ? 'L' : 'R';
        const word = (side: string) => (side === 'R' ? 'Right' : 'Left');
        if (shape.left.length) out.push({ id: `${view}-${shape.slug}-${viewerLeftSide}`, label: cap(`${word(viewerLeftSide)} ${name}`), view, paths: shape.left });
        if (shape.right.length) out.push({ id: `${view}-${shape.slug}-${viewerRightSide}`, label: cap(`${word(viewerRightSide)} ${name}`), view, paths: shape.right });
    }
    return out;
}

export const REGIONS: Region[] = [...buildRegions('front', FRONT_SHAPES), ...buildRegions('back', BACK_SHAPES)];
export const REGION_LABELS: Record<string, string> = Object.fromEntries(REGIONS.map((r) => [r.id, r.label]));

// Pain colour scale shared by the map and the pain chips
export function painColor(intensity: number): string {
    if (intensity >= 8) return '#E5484D';   // severe
    if (intensity >= 6) return '#F07B2E';   // strong
    if (intensity >= 4) return '#F5A524';   // moderate
    return '#F5C842';                       // mild (anatomy-chart yellow)
}

const BASE = '#A5AAB2';
const HOVER = '#C6CAD0';

function Figure({ view, selected, readOnly, onToggle, title }: {
    view: View; selected: Map<string, number>; readOnly: boolean; onToggle: (region: Region) => void; title: string;
}) {
    const [hover, setHover] = useState<string | null>(null);
    const regions = REGIONS.filter((r) => r.view === view);
    const hovered = regions.find((r) => r.id === hover);

    return (
        <div className="bodymap-figure">
            <div className="bodymap-title">{title}</div>
            <svg viewBox={view === 'front' ? FRONT_VIEWBOX : BACK_VIEWBOX} role="group" aria-label={`Body ${view}`}>
                {regions.map((r) => {
                    const intensity = selected.get(r.id);
                    const isSelected = intensity !== undefined;
                    const fill = isSelected ? painColor(intensity) : (!readOnly && hover === r.id ? HOVER : BASE);
                    return (
                        <g
                            key={r.id}
                            fill={fill}
                            stroke="#FFFFFF"
                            strokeWidth={2.5}
                            strokeLinejoin="round"
                            style={{ cursor: readOnly ? 'default' : 'pointer', transition: 'fill 120ms ease' }}
                            onMouseEnter={() => setHover(r.id)}
                            onMouseLeave={() => setHover((h) => (h === r.id ? null : h))}
                            onClick={readOnly ? undefined : () => onToggle(r)}
                            tabIndex={readOnly ? -1 : 0}
                            onKeyDown={readOnly ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(r); } }}
                            role={readOnly ? undefined : 'button'}
                            aria-label={r.label}
                            aria-pressed={readOnly ? undefined : isSelected}
                        >
                            <title>{r.label}{isSelected ? ` · pain ${intensity}/10` : ''}</title>
                            {r.paths.map((d, i) => <path key={i} d={d} />)}
                        </g>
                    );
                })}
            </svg>
            <div className="bodymap-hover">{hovered ? hovered.label : ' '}</div>
        </div>
    );
}

// value/onChange: the selected pain points. readOnly: display only (history).
export function BodyMap({ value, onChange, readOnly = false, compact = false, defaultIntensity = 5 }: {
    value: PainPoint[];
    onChange?: (points: PainPoint[]) => void;
    readOnly?: boolean;
    compact?: boolean;
    defaultIntensity?: number;
}) {
    const selected = new Map(value.map((p) => [p.region, p.intensity]));

    const toggle = (region: Region) => {
        if (!onChange) return;
        if (selected.has(region.id)) onChange(value.filter((p) => p.region !== region.id));
        else onChange([...value, { region: region.id, label: region.label, intensity: defaultIntensity }]);
    };

    return (
        <div className={`bodymap${compact ? ' bodymap-compact' : ''}`}>
            <Figure view="front" title="Front" selected={selected} readOnly={readOnly} onToggle={toggle} />
            <Figure view="back" title="Back" selected={selected} readOnly={readOnly} onToggle={toggle} />
        </div>
    );
}
