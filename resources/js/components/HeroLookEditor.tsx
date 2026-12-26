import clsx from 'clsx';
import { Dices, RotateCcw, Save, Sparkles } from 'lucide-react';
import { Suspense, lazy, useState, type ReactNode } from 'react';
import { RACE_SKIN, defaultLookFor, type Gear } from '@/components/CharacterModel';
import { act } from '@/lib/act';
import type { HeroLook } from '@/types';

const CharacterModel = lazy(() => import('@/components/CharacterModel'));

/*
 * Cosmetic hero look (characters.look). It only changes how the 3D hero is drawn in the preview and the
 * battle replay; stats and the simulation never read it. The server re-validates every field.
 */

const GENDERS: { id: HeroLook['gender']; label: string }[] = [
    { id: 'male', label: 'Male' },
    { id: 'female', label: 'Female' },
];
const RACES: { id: HeroLook['race']; label: string; hint: string }[] = [
    { id: 'human', label: 'Human', hint: 'The classic Lanternford adventurer.' },
    { id: 'elf', label: 'Elf', hint: 'Taller and slimmer, with pointed ears.' },
    { id: 'dwarf', label: 'Dwarf', hint: 'Short, stocky, with a stubborn brow.' },
    { id: 'orc', label: 'Orc', hint: 'Green skin, tusks, and small horns.' },
    { id: 'undead', label: 'Undead', hint: 'Pale, faintly glowing, hollow-eyed.' },
];
const OUTFITS: { id: HeroLook['outfit']; label: string; blurb: string }[] = [
    { id: 'peasant', label: 'Traveler', blurb: 'Simple cloth of the road.' },
    { id: 'ranger', label: 'Ranger', blurb: 'Leather and field kit.' },
    { id: 'ranger_hooded', label: 'Hooded', blurb: 'Ranger kit with the hood up.' },
];
const HAIRS: { id: HeroLook['hair']; label: string }[] = [
    { id: 'none', label: 'Bald' },
    { id: 'buzzed', label: 'Buzzed' },
    { id: 'buzzed_female', label: 'Cropped' },
    { id: 'simple_parted', label: 'Parted' },
    { id: 'long', label: 'Long' },
    { id: 'buns', label: 'Buns' },
];
const SKINS: { hex: string; label: string }[] = [
    { hex: '#ffffff', label: 'Natural' },
    { hex: '#f6eee6', label: 'Moonlit' },
    { hex: '#f1c9a5', label: 'Light' },
    { hex: '#d9a47a', label: 'Tan' },
    { hex: '#a8704a', label: 'Brown' },
    { hex: '#8a5a40', label: 'Deep' },
    { hex: '#9cc47a', label: 'Orc green' },
    { hex: '#7aa35a', label: 'Moss' },
    { hex: '#c8d0c4', label: 'Pale' },
    { hex: '#a9b8b0', label: 'Grave' },
    { hex: '#6a8f9a', label: 'Cold blue' },
    { hex: '#b07090', label: 'Rose ash' },
];
const HAIR_COLORS: { hex: string | null; label: string }[] = [
    { hex: null, label: 'Natural' },
    { hex: '#231a15', label: 'Black' },
    { hex: '#5a3a22', label: 'Brown' },
    { hex: '#8a3b1e', label: 'Auburn' },
    { hex: '#a8321e', label: 'Red' },
    { hex: '#d8b26a', label: 'Blonde' },
    { hex: '#e8e4da', label: 'Platinum' },
    { hex: '#9a9a9a', label: 'Grey' },
    { hex: '#5b6fd8', label: 'Arcane' },
    { hex: '#3d9a6a', label: 'Moss' },
    { hex: '#5eb8e0', label: 'Frost' },
    { hex: '#c45ad0', label: 'Violet' },
    { hex: '#e85a2a', label: 'Ember' },
];
const CLOTH_DYES: { hex: string | null; label: string }[] = [
    { hex: null, label: 'Natural' },
    { hex: '#6b4a2e', label: 'Leather' },
    { hex: '#3d5a3a', label: 'Forest' },
    { hex: '#2f4a6e', label: 'Night' },
    { hex: '#6e2f2f', label: 'Crimson' },
    { hex: '#4a3a6e', label: 'Plum' },
    { hex: '#2a5a5a', label: 'Teal' },
    { hex: '#7a6a3a', label: 'Mustard' },
    { hex: '#1e1e28', label: 'Ink' },
    { hex: '#c8b898', label: 'Linen' },
];
const EYE_COLORS: { hex: string; label: string }[] = [
    { hex: '#2a1a12', label: 'Brown' },
    { hex: '#1a3a6e', label: 'Blue' },
    { hex: '#2a5a28', label: 'Green' },
    { hex: '#5a3a18', label: 'Hazel' },
    { hex: '#3a3a3a', label: 'Grey' },
    { hex: '#6ec8b8', label: 'Glow' },
    { hex: '#a030d0', label: 'Violet' },
    { hex: '#d04030', label: 'Crimson' },
    { hex: '#e8c040', label: 'Gold' },
];

type Preset = { id: string; name: string; blurb: string; look: HeroLook };

const PRESETS: Preset[] = [
    {
        id: 'lantern_scout',
        name: 'Lantern Scout',
        blurb: 'Hood up, ready for Greenwood.',
        look: { gender: 'female', race: 'human', skin: '#f1c9a5', hair: 'buzzed_female', hair_color: '#5a3a22', beard: false, outfit: 'ranger_hooded', height: 100, build: 96, cloth: '#3d5a3a', eyes: '#2a5a28' },
    },
    {
        id: 'moss_witch',
        name: 'Moss Witch',
        blurb: 'Arcane hair, traveler robes.',
        look: { gender: 'female', race: 'elf', skin: '#f6eee6', hair: 'long', hair_color: '#5b6fd8', beard: false, outfit: 'peasant', height: 106, build: 90, cloth: '#4a3a6e', eyes: '#a030d0' },
    },
    {
        id: 'ash_orc',
        name: 'Ash Orc',
        blurb: 'Tusks, horns, ember mane.',
        look: { gender: 'male', race: 'orc', skin: '#7aa35a', hair: 'buzzed', hair_color: '#e85a2a', beard: true, outfit: 'ranger', height: 104, build: 112, cloth: '#6e2f2f', eyes: '#d04030' },
    },
    {
        id: 'grave_walker',
        name: 'Grave Walker',
        blurb: 'Pale glow from beyond the gate.',
        look: { gender: 'male', race: 'undead', skin: '#a9b8b0', hair: 'none', hair_color: null, beard: false, outfit: 'peasant', height: 102, build: 88, cloth: '#1e1e28', eyes: '#6ec8b8' },
    },
    {
        id: 'anvil_dwarf',
        name: 'Anvil Dwarf',
        blurb: 'Short, broad, and stubborn.',
        look: { gender: 'male', race: 'dwarf', skin: '#d9a47a', hair: 'simple_parted', hair_color: '#8a3b1e', beard: true, outfit: 'peasant', height: 92, build: 118, cloth: '#6b4a2e', eyes: '#5a3a18' },
    },
    {
        id: 'nightblade',
        name: 'Nightblade',
        blurb: 'Ink cloak and violet eyes.',
        look: { gender: 'female', race: 'human', skin: '#8a5a40', hair: 'buns', hair_color: '#231a15', beard: false, outfit: 'ranger', height: 98, build: 94, cloth: '#1e1e28', eyes: '#a030d0' },
    },
];

function swatchStyle(hex: string | null) {
    return { background: hex ?? 'linear-gradient(135deg,#8b6a4e,#3a2a1e)' };
}

function Choice<T extends string>({ value, options, onChange }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
    return (
        <div className="flex flex-wrap gap-1.5">
            {options.map((o) => (
                <button
                    key={o.id}
                    type="button"
                    onClick={() => onChange(o.id)}
                    className={clsx(
                        'rounded-lg border px-2.5 py-1 text-xs font-semibold transition',
                        value === o.id ? 'border-lantern-300 bg-lantern-300/15 text-lantern-100' : 'border-ink-700 text-ink-300 hover:border-ink-500',
                    )}
                >
                    {o.label}
                </button>
            ))}
        </div>
    );
}

function Swatches({
    value,
    options,
    onChange,
}: {
    value: string | null;
    options: { hex: string | null; label: string }[];
    onChange: (hex: string | null) => void;
}) {
    return (
        <div className="flex flex-wrap gap-1.5">
            {options.map((s) => (
                <button
                    key={s.label}
                    type="button"
                    title={s.label}
                    onClick={() => onChange(s.hex)}
                    style={swatchStyle(s.hex === '#ffffff' ? '#e9c2a6' : s.hex)}
                    className={clsx('size-7 rounded-full border-2', value === s.hex ? 'border-lantern-300' : 'border-ink-700')}
                />
            ))}
        </div>
    );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-ink-400">{label}</div>
            {children}
        </div>
    );
}

const pickOne = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)];

function withDefaults(look: HeroLook): HeroLook {
    return {
        ...look,
        cloth: look.cloth ?? null,
        eyes: look.eyes || '#2a1a12',
    };
}

export default function HeroLookEditor({ saved, equipment, rowVersion }: { saved: HeroLook | null; equipment: Record<string, Gear>; rowVersion: number }) {
    const start = withDefaults(saved ?? defaultLookFor(equipment));
    const [look, setLook] = useState<HeroLook>(start);
    const [busy, setBusy] = useState(false);
    const set = (patch: Partial<HeroLook>) => setLook((l) => {
        const next = { ...l, ...patch };
        if (next.gender === 'female') next.beard = false;
        return next;
    });
    const changeRace = (race: HeroLook['race']) => {
        const eyes = race === 'undead' ? '#6ec8b8' : race === 'orc' ? '#2a5a28' : look.eyes;
        set({
            race,
            skin: RACE_SKIN[race],
            height: race === 'dwarf' ? 92 : race === 'elf' ? 106 : 100,
            build: race === 'orc' ? 110 : race === 'dwarf' ? 114 : race === 'undead' ? 90 : 100,
            eyes,
        });
    };
    const randomize = () => {
        const race = pickOne(RACES).id;
        const gender = pickOne(GENDERS).id;
        const skins = race === 'orc'
            ? ['#9cc47a', '#7aa35a']
            : race === 'undead'
                ? ['#c8d0c4', '#a9b8b0', '#6a8f9a']
                : SKINS.slice(0, 6).map((s) => s.hex);
        set({
            gender,
            race,
            skin: pickOne(skins),
            outfit: pickOne(OUTFITS).id,
            hair: pickOne(HAIRS).id,
            hair_color: pickOne(HAIR_COLORS).hex,
            beard: gender === 'male' && Math.random() < 0.55,
            height: race === 'dwarf' ? 90 + Math.floor(Math.random() * 6) : 92 + Math.floor(Math.random() * 17),
            build: race === 'orc' || race === 'dwarf' ? 105 + Math.floor(Math.random() * 14) : 90 + Math.floor(Math.random() * 26),
            cloth: pickOne(CLOTH_DYES).hex,
            eyes: race === 'undead' ? pickOne(['#6ec8b8', '#a030d0', '#e8c040']) : pickOne(EYE_COLORS).hex,
        });
    };
    const save = () => {
        setBusy(true);
        act('/character/look', { ...look, beard: look.beard ? 1 : 0, row_version: rowVersion }, { onFinish: () => setBusy(false) });
    };
    const dirty = JSON.stringify(look) !== JSON.stringify(start);
    const race = RACES.find((r) => r.id === look.race);

    return (
        <div className="space-y-5">
            <div>
                <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
                    <Sparkles className="size-3.5 text-lantern-300" /> Quick looks
                </div>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {PRESETS.map((p) => (
                        <button
                            key={p.id}
                            type="button"
                            onClick={() => setLook(withDefaults(p.look))}
                            className="rounded-xl border border-ink-700 bg-ink-950/40 px-3 py-2.5 text-left transition hover:border-lantern-400/50 hover:bg-lantern-400/5"
                        >
                            <div className="text-sm font-semibold text-ink-100">{p.name}</div>
                            <div className="mt-0.5 text-[11px] leading-snug text-ink-400">{p.blurb}</div>
                        </button>
                    ))}
                </div>
            </div>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
                <Suspense fallback={<div className="h-96 animate-pulse rounded-xl bg-ink-900/40" />}>
                    <CharacterModel equipment={equipment} look={look} />
                </Suspense>
                <div className="space-y-4">
                    <Row label="Body"><Choice value={look.gender} options={GENDERS} onChange={(gender) => set({ gender })} /></Row>
                    <Row label="Race">
                        <Choice value={look.race} options={RACES} onChange={changeRace} />
                        <p className="mt-1 text-xs text-ink-400">{race?.hint} Purely cosmetic — race never changes stats.</p>
                    </Row>
                    <Row label="Skin"><Swatches value={look.skin} options={SKINS} onChange={(skin) => skin && set({ skin })} /></Row>
                    <Row label="Eyes"><Swatches value={look.eyes} options={EYE_COLORS} onChange={(eyes) => eyes && set({ eyes })} /></Row>
                    <Row label="Outfit">
                        <div className="grid gap-1.5 sm:grid-cols-3">
                            {OUTFITS.map((o) => (
                                <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => set({ outfit: o.id })}
                                    className={clsx(
                                        'rounded-lg border px-2.5 py-2 text-left transition',
                                        look.outfit === o.id ? 'border-lantern-300 bg-lantern-300/15' : 'border-ink-700 hover:border-ink-500',
                                    )}
                                >
                                    <div className="text-xs font-semibold text-ink-100">{o.label}</div>
                                    <div className="text-[10px] text-ink-400">{o.blurb}</div>
                                </button>
                            ))}
                        </div>
                    </Row>
                    <Row label="Outfit dye"><Swatches value={look.cloth} options={CLOTH_DYES} onChange={(cloth) => set({ cloth })} /></Row>
                    <Row label="Hair"><Choice value={look.hair} options={HAIRS} onChange={(hair) => set({ hair })} /></Row>
                    <Row label="Hair colour"><Swatches value={look.hair_color} options={HAIR_COLORS} onChange={(hair_color) => set({ hair_color })} /></Row>
                    {look.gender === 'male' && (
                        <label className="flex items-center gap-2 text-sm text-ink-200">
                            <input type="checkbox" checked={look.beard} onChange={(e) => set({ beard: e.target.checked })} /> Beard
                        </label>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <Row label={`Height ${look.height}%`}>
                            <input type="range" min={90} max={110} value={look.height} onChange={(e) => set({ height: Number(e.target.value) })} className="w-full" />
                        </Row>
                        <Row label={`Build ${look.build}%`}>
                            <input type="range" min={85} max={120} value={look.build} onChange={(e) => set({ build: Number(e.target.value) })} className="w-full" />
                        </Row>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                        <button type="button" className="btn-ghost" onClick={randomize}><Dices className="size-4" /> Randomize</button>
                        <button type="button" className="btn-ghost" onClick={() => setLook(start)} disabled={!dirty}><RotateCcw className="size-4" /> Undo changes</button>
                        <button type="button" className="btn-primary" onClick={save} disabled={busy || !dirty}>
                            <Save className="size-4" /> {busy ? 'Saving…' : 'Save look'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
