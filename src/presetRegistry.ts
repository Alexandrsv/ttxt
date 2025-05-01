import { NODE_PRESET } from "./presets/node.js";
import { PYTHON_PRESET } from "./presets/python.js";

export const PRESET_REGISTRY = {
  node: NODE_PRESET,
  python: PYTHON_PRESET,
} as const;

export type PresetKey = keyof typeof PRESET_REGISTRY;

export const presetKeys = Object.keys(PRESET_REGISTRY) as PresetKey[];
