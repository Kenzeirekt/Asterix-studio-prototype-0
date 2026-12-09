// Layer types for comic coloring workflow
export type LayerType =
  | 'lineart'
  | 'background'
  | 'objects'
  | 'characters'
  | 'effects'
  | 'mask';

export type BlendMode = 'normal' | 'multiply' | 'screen' | 'overlay' | 'erase';

export type ToolId = 'select' | 'pan' | 'picker' | 'fill' | 'brush' | 'eraser';

export interface PointerSample {
  x: number;
  y: number;
  pressure: number;
  tiltX: number;
  tiltY: number;
  pointerType: 'mouse' | 'pen' | 'touch';
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  type: LayerType;
  opacity: number;
  blendMode: BlendMode;
  sourceLayerId?: string;
  maskLayerId?: string;
  color?: string; // Preview color for mask layers
}

// Color palette entry
export interface PaletteColor {
  id: string;
  name: string;
  hex: string;
  layerId: string;
}

export type Color = PaletteColor;

// Selection state
export interface Selection {
  active: boolean;
  layerId: string | null;
  region?: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
}

// Canvas view state
export interface ViewState {
  zoom: number;
  panX: number;
  panY: number;
}

export interface BrushState {
  size: number;
  opacity: number;
  pressureSize: boolean;
  pressureOpacity: boolean;
  color: string;
}

export interface BrushPreset {
  id: string;
  name: string;
  size: number;
  opacity: number;
  pressureSize: boolean;
  pressureOpacity: boolean;
}

// AI analysis result (future use)
export interface AnalysisResult {
  objects: Array<{
    id: string;
    type: string;
    name: string;
    mask?: string; // Base64 or path to mask image
  }>;
  status: 'analyzing' | 'complete' | 'error';
}
