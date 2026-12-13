import { NODE_PRESET } from "./presets/node.js";
import { PYTHON_PRESET } from "./presets/python.js";

export const PRESET_REGISTRY = {
  node: { ...NODE_PRESET, label: "Node.js" },
  next: {
    ...NODE_PRESET,
    label: "Next.js",
    excludeDirs: [...NODE_PRESET.excludeDirs, ".output", ".netlify", /^\.next-/],
  },
  python: { ...PYTHON_PRESET, label: "Python" },
};

export type PresetKey = keyof typeof PRESET_REGISTRY;

export const presetKeys = Object.keys(PRESET_REGISTRY) as PresetKey[];
