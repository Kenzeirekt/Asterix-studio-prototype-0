import { create } from 'zustand';
import { devtools, persist } from 'zustand/middleware';
import type { BrushPreset, BrushState, Color, Layer, Selection, ToolId } from '../types';
export type { Color, Layer, Selection } from '../types';
type NewLayer = Omit<Layer, 'id' | 'blendMode'> & Partial<Pick<Layer, 'blendMode'>>;

interface AppState {
  // Image state
  currentImage: HTMLImageElement | null;
  currentImageSrc: string | null;
  setImage: (image: HTMLImageElement) => void;
  clearImage: () => void;

  // Canvas state
  zoom: number;
  panX: number;
  panY: number;
  setZoom: (zoom: number) => void;
  setPan: (x: number, y: number) => void;
  resetView: () => void;

  // Layers
  layers: Layer[];
  activeLayerId: string;
  setActiveLayer: (id: string) => void;
  setLayers: (layers: Layer[]) => void;
  addLayer: (layer: NewLayer) => void;
  duplicateLayer: (id: string) => void;
  moveLayer: (id: string, direction: 'up' | 'down') => void;
  setLayerBlendMode: (id: string, blendMode: Layer['blendMode']) => void;
  addMaskToLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  toggleLayerVisibility: (id: string) => void;
  toggleLayerLock: (id: string) => void;
  updateLayerOpacity: (id: string, opacity: number) => void;
  updateLayerColor: (id: string, color: string) => void;

  // Selection
  selection: Selection;
  selectRegion: (region: { x: number; y: number; width: number; height: number }) => void;
  clearSelection: () => void;

  // Palette
  palette: Color[];
  addColor: (color: Omit<Color, 'id'>) => void;
  removeColor: (id: string) => void;
  resetPalette: () => void;
  updateColor: (id: string, hex: string) => void;

  // History (basic undo/redo)
  historyIndex: number;
  pastActions: string[];
  futureActions: string[];
  undoHandler?: () => void;
  redoHandler?: () => void;
  undo: () => void;
  redo: () => void;
  addToHistory: (action: string) => void;
  registerHistoryHandlers: (undo: () => void, redo: () => void) => void;

  // Tool state
  tool: ToolId;
  setTool: (tool: ToolId) => void;
  brush: BrushState;
  setBrush: (brush: Partial<BrushState>) => void;
  brushPresets: BrushPreset[];
  applyBrushPreset: (id: string) => void;
  tabletStatus: 'native' | 'pointer-events';
  setTabletStatus: (status: AppState['tabletStatus']) => void;
}

export const useAppStore = create<AppState>()(
  devtools(
    persist(
      (set, _get) => ({
        // Image state
        currentImage: null,
        currentImageSrc: null,
        setImage: (image) => set({ currentImage: image, currentImageSrc: image.src }),
        clearImage: () => set({ currentImage: null, currentImageSrc: null }),

        // Canvas state - defaults to 100% zoom at center
        zoom: 1,
        panX: 0,
        panY: 0,
        setZoom: (zoom) => set({ zoom }),
        setPan: (x, y) => set({ panX: x, panY: y }),
        resetView: () => set({ zoom: 1, panX: 0, panY: 0 }),

        // Layers - default comic layers
        layers: [
          { id: 'lineart', name: 'Lineart', visible: true, locked: false, opacity: 1, blendMode: 'normal', type: 'lineart' },
          { id: 'background', name: 'Background', visible: true, locked: false, opacity: 1, blendMode: 'normal', type: 'background' },
          { id: 'objects', name: 'Objects', visible: true, locked: false, opacity: 1, blendMode: 'normal', type: 'objects' },
          { id: 'characters', name: 'Characters', visible: true, locked: false, opacity: 1, blendMode: 'normal', type: 'characters' },
          { id: 'effects', name: 'Effects', visible: true, locked: false, opacity: 1, blendMode: 'normal', type: 'effects' },
        ],
        activeLayerId: 'lineart',
        setActiveLayer: (id) => set((state) => (
          state.layers.some((layer) => layer.id === id) ? { activeLayerId: id } : state
        )),
        setLayers: (layers) => set((state) => ({
          layers,
          activeLayerId: layers.some((layer) => layer.id === state.activeLayerId)
            ? state.activeLayerId
            : layers[0]?.id ?? '',
        })),
        addLayer: (layer) => set((state) => ({
          layers: [...state.layers, { ...layer, id: `layer_${Date.now()}`, blendMode: layer.blendMode ?? 'normal' }]
        })),
        duplicateLayer: (id) => set((state) => {
          const index = state.layers.findIndex((layer) => layer.id === id);
          if (index < 0) return state;
          const source = state.layers[index];
          const copy = { ...source, id: `layer_${Date.now()}`, name: `${source.name} copy`, sourceLayerId: id };
          const layers = [...state.layers];
          layers.splice(index + 1, 0, copy);
          return { layers, activeLayerId: copy.id };
        }),
        moveLayer: (id, direction) => set((state) => {
          const index = state.layers.findIndex((layer) => layer.id === id);
          const nextIndex = direction === 'up' ? index + 1 : index - 1;
          if (index < 0 || nextIndex < 0 || nextIndex >= state.layers.length) return state;
          const layers = [...state.layers];
          [layers[index], layers[nextIndex]] = [layers[nextIndex], layers[index]];
          return { layers };
        }),
        setLayerBlendMode: (id, blendMode) => set((state) => ({
          layers: state.layers.map((layer) => layer.id === id ? { ...layer, blendMode } : layer),
        })),
        addMaskToLayer: (id) => set((state) => {
          const target = state.layers.find((layer) => layer.id === id);
          if (!target || target.maskLayerId) return state;
          const maskId = `mask_${Date.now()}`;
          const mask: Layer = {
            id: maskId,
            name: `${target.name} Mask`,
            visible: true,
            locked: false,
            opacity: 1,
            blendMode: 'normal',
            type: 'mask',
          };
          return {
            layers: [...state.layers.map((layer) => layer.id === id ? { ...layer, maskLayerId: maskId } : layer), mask],
            activeLayerId: maskId,
          };
        }),
        removeLayer: (id) => set((state) => {
          const layers = state.layers.filter(l => l.id !== id);
          return {
            layers,
            activeLayerId: state.activeLayerId === id ? (layers[0]?.id ?? '') : state.activeLayerId,
          };
        }),
        toggleLayerVisibility: (id) => set((state) => ({
          layers: state.layers.map(l => 
            l.id === id ? { ...l, visible: !l.visible } : l
          )
        })),
        toggleLayerLock: (id) => set((state) => ({
          layers: state.layers.map(l =>
            l.id === id ? { ...l, locked: !l.locked } : l
          )
        })),
        updateLayerOpacity: (id, opacity) => set((state) => ({
          layers: state.layers.map(l =>
            l.id === id ? { ...l, opacity: Math.min(Math.max(opacity, 0), 1) } : l
          )
        })),
        updateLayerColor: (id, color) => set((state) => ({
          layers: state.layers.map(l => 
            l.id === id ? { ...l, color } : l
          )
        })),

        // Selection - initially inactive
        selection: { active: false, layerId: null },
        selectRegion: (region) => set({ 
          selection: { active: true, layerId: region.width > 100 ? 'objects' : null, region }
        }),
        clearSelection: () => set({ selection: { active: false, layerId: null } }),

        // Palette - default comic colors
        palette: [
          { id: 'skin', name: 'Skin', hex: '#ffdbac', layerId: 'characters' },
          { id: 'hair-brown', name: 'Hair Brown', hex: '#6b4423', layerId: 'characters' },
          { id: 'hair-black', name: 'Hair Black', hex: '#1a1a1a', layerId: 'characters' },
          { id: 'sky-blue', name: 'Sky Blue', hex: '#87ceeb', layerId: 'background' },
          { id: 'ground-green', name: 'Ground Green', hex: '#4a6b3a', layerId: 'background' },
          { id: 'clothes-red', name: 'Clothes Red', hex: '#c91818', layerId: 'characters' },
        ],
        addColor: (color) => set((state) => ({
          palette: [...state.palette, { ...color, id: `color_${Date.now()}` }]
        })),
        removeColor: (id) => set((state) => ({
          palette: state.palette.filter((color) => color.id !== id)
        })),
        resetPalette: () => set({
          palette: [
            { id: 'skin', name: 'Skin', hex: '#ffdbac', layerId: 'characters' },
            { id: 'hair-brown', name: 'Hair Brown', hex: '#6b4423', layerId: 'characters' },
            { id: 'hair-black', name: 'Hair Black', hex: '#1a1a1a', layerId: 'characters' },
            { id: 'sky-blue', name: 'Sky Blue', hex: '#87ceeb', layerId: 'background' },
            { id: 'ground-green', name: 'Ground Green', hex: '#4a6b3a', layerId: 'background' },
            { id: 'clothes-red', name: 'Clothes Red', hex: '#c91818', layerId: 'characters' },
          ]
        }),
        updateColor: (id, hex) => set((state) => ({
          palette: state.palette.map(c => 
            c.id === id ? { ...c, hex } : c
          )
        })),

        // History for undo/redo
        historyIndex: -1,
        pastActions: [],
        futureActions: [],
        undoHandler: undefined,
        redoHandler: undefined,

        // Tool state - default to select
        tool: 'select',
        setTool: (tool) => set({ tool }),
        brush: {
          size: 24,
          opacity: 1,
          pressureSize: true,
          pressureOpacity: false,
          color: '#ff6b35',
        },
        setBrush: (brush) => set((state) => ({ brush: { ...state.brush, ...brush } })),
        brushPresets: [
          { id: 'ink', name: 'Ink', size: 8, opacity: 1, pressureSize: true, pressureOpacity: false },
          { id: 'marker', name: 'Marker', size: 32, opacity: 0.65, pressureSize: false, pressureOpacity: true },
          { id: 'soft', name: 'Soft', size: 80, opacity: 0.25, pressureSize: true, pressureOpacity: true },
        ],
        applyBrushPreset: (id) => set((state) => {
          const preset = state.brushPresets.find((item) => item.id === id);
          return preset ? {
            brush: {
              ...state.brush,
              size: preset.size,
              opacity: preset.opacity,
              pressureSize: preset.pressureSize,
              pressureOpacity: preset.pressureOpacity,
            },
          } : state;
        }),
        tabletStatus: 'pointer-events',
        setTabletStatus: (tabletStatus) => set({ tabletStatus }),
        undo: () => set((state) => {
          state.undoHandler?.();
          if (state.historyIndex < 0 || state.pastActions.length === 0) return state;
          const newIndex = state.historyIndex - 1;
          return {
            historyIndex: newIndex,
            futureActions: [...state.futureActions, state.pastActions[state.historyIndex]],
          };
        }),
        redo: () => set((state) => {
          state.redoHandler?.();
          if (state.historyIndex >= state.pastActions.length - 1 || state.futureActions.length === 0) return state;
          const newIndex = state.historyIndex + 1;
          return {
            historyIndex: newIndex,
            futureActions: state.futureActions.slice(0, -1),
          };
        }),
        addToHistory: (action) => set((state) => ({
          pastActions: [...state.pastActions.slice(0, state.historyIndex + 1), action],
          futureActions: [],
          historyIndex: state.historyIndex + 1
        })),
        registerHistoryHandlers: (undo, redo) => set({ undoHandler: undo, redoHandler: redo }),
      }),
      {
        name: 'comiccolor-storage',
        partialize: (state) => ({
          layers: state.layers,
          palette: state.palette,
          currentImageSrc: state.currentImageSrc,
          brush: state.brush,
        }),
        version: 2,
        migrate: (persistedState) => {
          const state = persistedState as Partial<AppState>;
          return {
            ...state,
            layers: state.layers?.map((layer) => ({
              ...layer,
              opacity: layer.opacity ?? 1,
              blendMode: layer.blendMode ?? 'normal',
            })),
          } as AppState;
        },
      }
    )
  )
);
