import React from 'react';
import { useAppStore } from '../store/appStore';
import type { Color } from '../types';

type RGB = { r: number; g: number; b: number };
type HSV = { h: number; s: number; v: number };
type CMYK = { c: number; m: number; y: number; k: number };

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const toHex = ({ r, g, b }: RGB) => '#' + [r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('');
const fromHex = (hex: string): RGB | null => {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[\da-f]{3}$|^[\da-f]{6}$/i.test(clean)) return null;
  const full = clean.length === 3 ? clean.split('').map((v) => v + v).join('') : clean;
  return { r: parseInt(full.slice(0, 2), 16), g: parseInt(full.slice(2, 4), 16), b: parseInt(full.slice(4, 6), 16) };
};
const rgbToHsv = ({ r, g, b }: RGB): HSV => {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn), delta = max - min;
  let h = 0;
  if (delta) {
    if (max === rn) h = 60 * (((gn - bn) / delta) % 6);
    else if (max === gn) h = 60 * ((bn - rn) / delta + 2);
    else h = 60 * ((rn - gn) / delta + 4);
  }
  return { h: (h + 360) % 360, s: max === 0 ? 0 : delta / max * 100, v: max * 100 };
};
const hsvToRgb = ({ h, s, v }: HSV): RGB => {
  const sat = clamp(s, 0, 100) / 100, val = clamp(v, 0, 100) / 100;
  const chroma = val * sat, x = chroma * (1 - Math.abs((h / 60) % 2 - 1)), m = val - chroma;
  let rgb: number[] = [0, 0, 0];
  if (h < 60) rgb = [chroma, x, 0];
  else if (h < 120) rgb = [x, chroma, 0];
  else if (h < 180) rgb = [0, chroma, x];
  else if (h < 240) rgb = [0, x, chroma];
  else if (h < 300) rgb = [x, 0, chroma];
  else rgb = [chroma, 0, x];
  return { r: (rgb[0] + m) * 255, g: (rgb[1] + m) * 255, b: (rgb[2] + m) * 255 };
};
const rgbToCmyk = ({ r, g, b }: RGB): CMYK => {
  const rn = r / 255, gn = g / 255, bn = b / 255, k = 1 - Math.max(rn, gn, bn);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };
  return { c: (1 - rn - k) / (1 - k) * 100, m: (1 - gn - k) / (1 - k) * 100, y: (1 - bn - k) / (1 - k) * 100, k: k * 100 };
};
const cmykToRgb = ({ c, m, y, k }: CMYK): RGB => ({
  r: 255 * (1 - clamp(c, 0, 100) / 100) * (1 - clamp(k, 0, 100) / 100),
  g: 255 * (1 - clamp(m, 0, 100) / 100) * (1 - clamp(k, 0, 100) / 100),
  b: 255 * (1 - clamp(y, 0, 100) / 100) * (1 - clamp(k, 0, 100) / 100),
});
const srgbLinear = (n: number) => { const v = n / 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); };
const rgbToOklch = ({ r, g, b }: RGB) => {
  const R = srgbLinear(r), G = srgbLinear(g), B = srgbLinear(b);
  const l = Math.cbrt(.4122214708 * R + .5363325363 * G + .0514459929 * B);
  const m = Math.cbrt(.2119034982 * R + .6806995451 * G + .1073969566 * B);
  const s = Math.cbrt(.0883024619 * R + .2817188376 * G + .6299787005 * B);
  const L = .2104542553 * l + .793617785 * m - .0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s;
  const bb = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return { l: L, c: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360 };
};
const oklabToRgb = (L: number, C: number, hue: number): RGB => {
  const angle = hue * Math.PI / 180, a = C * Math.cos(angle), b = C * Math.sin(angle);
  const l = Math.pow(L + .3963377774 * a + .2158037573 * b, 3);
  const m = Math.pow(L - .1055613458 * a - .0638541728 * b, 3);
  const s = Math.pow(L - .0894841775 * a - 1.291485548 * b, 3);
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + .2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s,
    -.0041960863 * l - .7034186147 * m + 1.707614701 * s,
  ];
  const gamma = (v: number) => 255 * (v <= .0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - .055);
  return { r: clamp(gamma(linear[0]), 0, 255), g: clamp(gamma(linear[1]), 0, 255), b: clamp(gamma(linear[2]), 0, 255) };
};

const controlClass = 'w-full bg-[#202126] border border-[#383a42] rounded px-2 py-1 text-xs text-gray-200 outline-none focus:border-sky-500';
const labelClass = 'text-[10px] uppercase tracking-wider text-gray-500';
const tabClass = (active: boolean) => `flex-1 py-1.5 text-[10px] rounded transition-colors ${active ? 'bg-[#353943] text-white' : 'text-gray-500 hover:text-gray-200'}`;

function ColorWheel({ color, onChange }: { color: RGB; onChange: (color: RGB) => void }) {
  const wheelRef = React.useRef<HTMLCanvasElement>(null);
  const hsv = rgbToHsv(color);
  const hueColor = hsvToRgb({ h: hsv.h, s: 100, v: 100 });
  const logicalSize = 300;
  const scale = 3;
  const center = logicalSize / 2;
  const outer = 140;
  const inner = 111;
  const top = { x: center, y: 78 };
  const left = { x: 91, y: 205 };
  const right = { x: 209, y: 205 };

  React.useEffect(() => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    canvas.width = logicalSize * scale;
    canvas.height = logicalSize * scale;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, logicalSize, logicalSize);

    // Draw the hue ring at 3x backing resolution for smooth, circular edges.
    const ring = ctx.createImageData(canvas.width, canvas.height);
    for (let py = 0; py < canvas.height; py++) {
      for (let px = 0; px < canvas.width; px++) {
        const dx = (px + 0.5) / scale - center;
        const dy = (py + 0.5) / scale - center;
        const radius = Math.hypot(dx, dy);
        if (radius < inner || radius > outer) continue;
        const angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
        const rgb = hsvToRgb({ h: angle, s: 100, v: 100 });
        const i = (py * canvas.width + px) * 4;
        ring.data[i] = Math.round(rgb.r);
        ring.data[i + 1] = Math.round(rgb.g);
        ring.data[i + 2] = Math.round(rgb.b);
        ring.data[i + 3] = 255;
      }
    }
    ctx.putImageData(ring, 0, 0);

    // Saturation/value triangle: hue at top, white at lower-left, black at lower-right.
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(left.x, left.y);
    ctx.lineTo(right.x, right.y);
    ctx.closePath();
    ctx.save();
    ctx.clip();
    const image = ctx.createImageData(canvas.width, canvas.height);
    const ax = top.x, ay = top.y;
    const bx = left.x, by = left.y;
    const cx = right.x, cy = right.y;
    const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    for (let py = Math.floor(top.y * scale); py <= Math.ceil(left.y * scale); py++) {
      for (let px = Math.floor(left.x * scale); px <= Math.ceil(right.x * scale); px++) {
        const x = (px + 0.5) / scale, y = (py + 0.5) / scale;
        const wHue = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / denominator;
        const wWhite = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / denominator;
        const wBlack = 1 - wHue - wWhite;
        if (wHue < 0 || wWhite < 0 || wBlack < 0) continue;
        const i = (py * canvas.width + px) * 4;
        image.data[i] = Math.round(hueColor.r * wHue + 255 * wWhite);
        image.data[i + 1] = Math.round(hueColor.g * wHue + 255 * wWhite);
        image.data[i + 2] = Math.round(hueColor.b * wHue + 255 * wWhite);
        image.data[i + 3] = 255;
      }
    }
    const triangleCanvas = document.createElement('canvas');
    triangleCanvas.width = canvas.width;
    triangleCanvas.height = canvas.height;
    const triangleContext = triangleCanvas.getContext('2d');
    if (triangleContext) {
      triangleContext.putImageData(image, 0, 0);
      ctx.drawImage(triangleCanvas, 0, 0, logicalSize, logicalSize);
    }
    ctx.restore();

    // High-contrast selection marker.
    const value = hsv.v / 100;
    const sat = hsv.s / 100;
    const wHue = value * sat;
    const wWhite = value * (1 - sat);
    const wBlack = 1 - value;
    const markerX = wHue * top.x + wWhite * left.x + wBlack * right.x;
    const markerY = wHue * top.y + wWhite * left.y + wBlack * right.y;
    ctx.beginPath();
    ctx.arc(markerX, markerY, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#17181c';
    ctx.stroke();

    // Hue marker on the outside ring.
    const angle = hsv.h * Math.PI / 180;
    ctx.beginPath();
    ctx.arc(center + Math.cos(angle) * ((outer + inner) / 2), center + Math.sin(angle) * ((outer + inner) / 2), 7, 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#17181c';
    ctx.stroke();
  }, [hsv.h, hsv.s, hsv.v, hueColor.r, hueColor.g, hueColor.b]);

  const pick = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = wheelRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width * logicalSize;
    const y = (event.clientY - rect.top) / rect.height * logicalSize;
    const dx = x - center, dy = y - center;
    const radius = Math.hypot(dx, dy);
    if (radius >= inner - 5 && radius <= outer + 5) {
      const hue = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
      onChange(hsvToRgb({ h: hue, s: hsv.s, v: hsv.v }));
      return;
    }

    const denominator = (left.y - right.y) * (top.x - right.x) + (right.x - left.x) * (top.y - right.y);
    const wHue = ((left.y - right.y) * (x - right.x) + (right.x - left.x) * (y - right.y)) / denominator;
    const wWhite = ((right.y - top.y) * (x - right.x) + (top.x - right.x) * (y - right.y)) / denominator;
    const wBlack = 1 - wHue - wWhite;
    if (wHue >= -0.02 && wWhite >= -0.02 && wBlack >= -0.02) {
      const value = clamp(wHue + wWhite, 0, 1) * 100;
      const saturation = wHue + wWhite <= 0.0001 ? 0 : clamp(wHue / (wHue + wWhite), 0, 1) * 100;
      onChange(hsvToRgb({ h: hsv.h, s: saturation, v: value }));
    }
  };

  return <canvas
    ref={wheelRef}
    onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); pick(event); }}
    onPointerMove={(event) => { if (event.buttons) pick(event); }}
    className="w-full max-w-[260px] mx-auto aspect-square cursor-crosshair touch-none"
    style={{ imageRendering: 'auto' }}
    aria-label="Hue ring and saturation brightness triangle"
  />;
}

function ColorPicker() {
  const brush = useAppStore((state) => state.brush);
  const setBrush = useAppStore((state) => state.setBrush);
  const palette = useAppStore((state) => state.palette);
  const addColor = useAppStore((state) => state.addColor);
  const [tab, setTab] = React.useState<'wheel' | 'sliders' | 'oklch'>('wheel');
  const [mode, setMode] = React.useState<'HSV' | 'RGB' | 'CMYK'>('HSV');
  const [hexInput, setHexInput] = React.useState(brush.color);
  const rgb = fromHex(brush.color) ?? { r: 255, g: 107, b: 53 };
  const hsv = rgbToHsv(rgb), cmyk = rgbToCmyk(rgb), oklch = rgbToOklch(rgb);

  React.useEffect(() => setHexInput(brush.color), [brush.color]);
  const setColor = (next: RGB) => setBrush({ color: toHex(next) });
  const setChannel = (channel: keyof RGB, value: number) => setColor({ ...rgb, [channel]: value });
  const setHSV = (key: keyof HSV, value: number) => setColor(hsvToRgb({ ...hsv, [key]: value }));
  const setCMYK = (key: keyof CMYK, value: number) => setColor(cmykToRgb({ ...cmyk, [key]: value }));
  const saveSwatch = () => addColor({ name: `Color ${palette.length + 1}`, hex: brush.color, layerId: 'custom' });

  return <section className="flex flex-col border-b border-studio-border min-h-0">
    <div className="px-3 py-2 border-b border-studio-border flex items-center justify-between">
      <div><h2 className="text-xs font-semibold tracking-wide text-gray-200">COLOR PICKER</h2><p className="text-[10px] text-gray-500 mt-0.5">Foreground color</p></div>
      <span className="w-7 h-7 rounded-md border border-white/20 shadow-inner" style={{ backgroundColor: brush.color }} title={brush.color} />
    </div>
    <div className="p-2 space-y-2">
      <div className="flex gap-1 p-1 bg-[#1b1c21] rounded">
        <button className={tabClass(tab === 'wheel')} onClick={() => setTab('wheel')}>WHEEL</button>
        <button className={tabClass(tab === 'sliders')} onClick={() => setTab('sliders')}>SLIDERS</button>
        <button className={tabClass(tab === 'oklch')} onClick={() => setTab('oklch')}>OKLCH</button>
      </div>
      {tab === 'wheel' && <div className="space-y-2">
        <ColorWheel color={rgb} onChange={setColor} />
        <div className="h-3 rounded-full border border-white/10" style={{ background: 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f,#f00)' }} />
        <input aria-label="Hue" type="range" min="0" max="360" value={Math.round(hsv.h)} onChange={(e) => setHSV('h', Number(e.target.value))} className="w-full accent-sky-500" />
        <div className="flex justify-between text-[10px] text-gray-500"><span>HUE</span><span>{Math.round(hsv.h)}°</span></div>
      </div>}
      {tab === 'sliders' && <div className="space-y-2">
        <div className="grid grid-cols-3 gap-1">
          {(['HSV', 'RGB', 'CMYK'] as const).map((item) => <button key={item} onClick={() => setMode(item)} className={tabClass(mode === item)}>{item}</button>)}
        </div>
        {mode === 'HSV' && <Slider label="Hue" value={hsv.h} max={360} suffix="°" onChange={(v) => setHSV('h', v)} />}
        {mode === 'HSV' && <Slider label="Saturation" value={hsv.s} max={100} suffix="%" onChange={(v) => setHSV('s', v)} />}
        {mode === 'HSV' && <Slider label="Value" value={hsv.v} max={100} suffix="%" onChange={(v) => setHSV('v', v)} />}
        {mode === 'RGB' && <><Slider label="Red" value={rgb.r} max={255} onChange={(v) => setChannel('r', v)} /><Slider label="Green" value={rgb.g} max={255} onChange={(v) => setChannel('g', v)} /><Slider label="Blue" value={rgb.b} max={255} onChange={(v) => setChannel('b', v)} /></>}
        {mode === 'CMYK' && <><Slider label="Cyan" value={cmyk.c} max={100} suffix="%" onChange={(v) => setCMYK('c', v)} /><Slider label="Magenta" value={cmyk.m} max={100} suffix="%" onChange={(v) => setCMYK('m', v)} /><Slider label="Yellow" value={cmyk.y} max={100} suffix="%" onChange={(v) => setCMYK('y', v)} /><Slider label="Black" value={cmyk.k} max={100} suffix="%" onChange={(v) => setCMYK('k', v)} /></>}
      </div>}
      {tab === 'oklch' && <div className="space-y-3">
        <p className="text-[10px] text-gray-500">Perceptual controls • sRGB output is gamut-clipped</p>
        <Slider label="Lightness" value={oklch.l * 100} max={100} suffix="%" onChange={(v) => setColor(oklabToRgb(v / 100, oklch.c, oklch.h))} />
        <Slider label="Chroma" value={oklch.c * 100} max={40} suffix="%" onChange={(v) => setColor(oklabToRgb(oklch.l, v / 100, oklch.h))} />
        <Slider label="Hue" value={oklch.h} max={360} suffix="°" onChange={(v) => setColor(oklabToRgb(oklch.l, oklch.c, v))} />
      </div>}
      <div className="flex gap-2 items-center">
        <input type="color" value={brush.color} onChange={(e) => setBrush({ color: e.target.value })} className="h-8 w-9 bg-transparent rounded cursor-pointer border-0 p-0" aria-label="Native color input" />
        <div className="flex-1 min-w-0">
          <label className={labelClass}>HEX</label>
          <input value={hexInput} onChange={(e) => setHexInput(e.target.value)} onBlur={() => { const parsed = fromHex(hexInput); if (parsed) setBrush({ color: toHex(parsed) }); else setHexInput(brush.color); }} onKeyDown={(e) => { if (e.key === 'Enter') { const parsed = fromHex(hexInput); if (parsed) setBrush({ color: toHex(parsed) }); } }} className={controlClass} spellCheck={false} />
        </div>
        <button onClick={() => navigator.clipboard?.writeText(brush.color)} title="Copy HEX" className="mt-4 px-2 py-1.5 text-[10px] rounded border border-studio-border text-gray-400 hover:text-white">Copy</button>
      </div>
      <button onClick={saveSwatch} className="w-full py-1.5 text-[11px] rounded bg-sky-600/90 hover:bg-sky-500 text-white">＋ Add current color to palette</button>
    </div>
  </section>;
}

function Slider({ label, value, max, suffix = '', onChange }: { label: string; value: number; max: number; suffix?: string; onChange: (value: number) => void }) {
  return <div className="space-y-1">
    <div className="flex justify-between"><span className={labelClass}>{label}</span><span className="text-[10px] text-gray-400 tabular-nums">{Number(value.toFixed(1))}{suffix}</span></div>
    <input type="range" min="0" max={max} step={max === 360 ? 1 : 0.1} value={clamp(value, 0, max)} onChange={(e) => onChange(Number(e.target.value))} className="w-full h-1.5 accent-sky-500 cursor-pointer" />
  </div>;
}

function ColorSwatch({ color }: { color: Color }) {
  const removeColor = useAppStore((state) => state.removeColor);
  const setBrush = useAppStore((state) => state.setBrush);
  const [editing, setEditing] = React.useState(false);
  return <div className="relative group">
    <button onClick={() => setBrush({ color: color.hex })} onDoubleClick={() => setEditing(true)} title={`${color.name} • ${color.hex} • click to use, double-click to edit`} className="w-7 h-7 rounded border border-white/10 shadow-sm hover:scale-110 transition-transform" style={{ backgroundColor: color.hex }} />
    {editing && <input autoFocus type="color" value={color.hex} onChange={(e) => { useAppStore.getState().updateColor(color.id, e.target.value); setEditing(false); }} onBlur={() => setEditing(false)} className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />}
    <button onClick={() => removeColor(color.id)} title={`Remove ${color.name}`} className="absolute -top-1 -right-1 hidden group-hover:flex w-3.5 h-3.5 items-center justify-center rounded-full bg-red-600 text-white text-[10px]">×</button>
  </div>;
}

function PalettePanel() {
  const palette = useAppStore((state) => state.palette);
  const resetPalette = useAppStore((state) => state.resetPalette);
  const importInput = React.useRef<HTMLInputElement>(null);
  const groupedColors = React.useMemo(() => palette.reduce<Record<string, Color[]>>((groups, color) => {
    (groups[color.layerId] ??= []).push(color); return groups;
  }, {}), [palette]);

  return <section className="flex flex-col flex-1 min-h-0">
    <div className="px-3 py-2 border-b border-studio-border flex justify-between items-center">
      <div><h2 className="text-xs font-semibold tracking-wide text-gray-200">SWATCH PALETTE</h2><p className="text-[10px] text-gray-500 mt-0.5">{palette.length} saved colors</p></div>
      <button title="Reset palette" onClick={resetPalette} className="text-[10px] text-gray-500 hover:text-white">Reset</button>
    </div>
    <div className="flex-1 overflow-y-auto p-3 space-y-3">
      {Object.entries(groupedColors).map(([group, colors]) => <div key={group}>
        <h3 className="text-[10px] uppercase tracking-wider text-gray-500 mb-2">{group}</h3>
        <div className="grid grid-cols-6 gap-x-2 gap-y-3">{colors.map((color) => <ColorSwatch key={color.id} color={color} />)}</div>
      </div>)}
      {palette.length === 0 && <p className="text-xs text-gray-600">Add colors from the picker to build a palette.</p>}
    </div>
    <div className="p-2 border-t border-studio-border flex gap-1">
      <button onClick={() => { const blob = new Blob([JSON.stringify(palette, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob); const link = document.createElement('a'); link.href = url; link.download = 'asterix-palette.json'; link.click(); URL.revokeObjectURL(url); }} className="flex-1 py-1.5 text-[10px] text-gray-400 hover:text-white hover:bg-[#30323a] rounded">Export</button>
      <button onClick={() => importInput.current?.click()} className="flex-1 py-1.5 text-[10px] text-gray-400 hover:text-white hover:bg-[#30323a] rounded">Import</button>
      <input ref={importInput} type="file" accept="application/json,.json" className="hidden" onChange={async (e) => { const file = e.target.files?.[0]; if (!file) return; try { const parsed = JSON.parse(await file.text()); if (!Array.isArray(parsed)) throw new Error('Palette must be a JSON array'); parsed.forEach((item) => { if (typeof item?.hex === 'string' && fromHex(item.hex)) useAppStore.getState().addColor({ name: String(item.name ?? 'Imported'), hex: toHex(fromHex(item.hex)!), layerId: String(item.layerId ?? 'imported') }); }); } catch { window.alert('Could not import this palette. Please select a valid Asterix palette JSON file.'); } e.target.value = ''; }} />
    </div>
  </section>;
}

export default function PaletteWorkspace() {
  return <div className="flex flex-col flex-1 min-h-0 overflow-hidden"><ColorPicker /><PalettePanel /></div>;
}
