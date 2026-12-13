import * as path from "node:path";
import { PRESET_REGISTRY, PresetKey } from "./presetRegistry.js";

/**
 * Интерфейс для настроек фильтрации файлов
 */
export interface FileFilterOptions {
  /** Список расширений файлов для включения (напр. ['.ts','.js']), либо null для включения всех типов */
  extensions: string[] | null;
  /** Список директорий, которые следует исключить из обработки */
  excludeDirs: (string | RegExp)[];
  /** Шаблоны имен файлов, которые следует исключить (строки или регулярные выражения) */
  excludeFiles: (string | RegExp)[];
  /** Нужно ли рекурсивно сканировать вложенные папки */
  recursive: boolean;
  /** Включать в дерево файлы любых типов. */
  includeAllFiles?: boolean;
}

/** Список расширений файлов по умолчанию, считающихся текстовыми кодовыми файлами */
export const DEFAULT_EXTENSIONS: string[] = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".json",
  ".prisma",
  ".md",
  ".mdx",
  ".txt",
  ".yml",
  ".yaml",
  ".html",
  ".css",
  ".scss",
];

/** Очевидно бинарные расширения файлов, которые всегда исключаются при options.extensions === null */
export const BINARY_EXTENSIONS: string[] = [
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".bmp",
  ".ico",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".exe",
  ".dll",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
  ".mp3",
  ".mp4",
  ".avi",
  ".mov",
  ".webm",
  ".iso",
  ".bin",
  ".dat",
  ".db",
  ".sqlite",
];

export function shouldExcludeFile(
  filePath: string,
  options: FileFilterOptions
): boolean {
  const fileName = path.basename(filePath);
  const ext = path.extname(fileName).toLowerCase();

  // Проверка по расширениям
  if (
    options.extensions &&
    options.extensions.length > 0 &&
    !options.includeAllFiles
  ) {
    // Исключаем, если расширение не в списке разрешённых
    if (!options.extensions.includes(ext)) {
      return true;
    }
  } else if (options.extensions === null && !options.includeAllFiles) {
    // Если все типы файлов разрешены (options.extensions === null),
    // всё равно исключаем бинарные, если не установлен includeAllFiles
    if (BINARY_EXTENSIONS.includes(ext)) {
      return true;
    }
  }

  // Проверка по шаблонам исключений
  const isExcluded = options.excludeFiles.some((pattern) => {
    return pattern instanceof RegExp
      ? pattern.test(fileName)
      : pattern === fileName;
  });

  return isExcluded;
}

/**
 * Функция для проверки, должна ли директория быть исключена
 *
 * @param dirPath - Путь к директории
 * @param options - Опции фильтрации
 * @returns true если директория должна быть исключена, false в противном случае
 */
export function shouldExcludeDir(
  dirPath: string,
  options: FileFilterOptions
): boolean {
  const dirName = path.basename(dirPath);
  const relativePath = dirPath.split(path.sep).join("/");

  // Проверка по шаблонам исключений
  const isExcluded = options.excludeDirs.some((pattern) => {
    return pattern instanceof RegExp
      ? pattern.test(dirName)
      : pattern === dirName || pattern === relativePath;
  });

  return isExcluded;
}


export function createFilterOptions(
  extensions: string[] | null,
  recursive: boolean,
  presets: PresetKey[],
  includeAllFiles: boolean,
  excludedDirectories: string[],
): FileFilterOptions {
  const selected = presets.map((key) => PRESET_REGISTRY[key]);
  return {
    extensions,
    excludeDirs: [...(selected.length ? [".git"] : []),
      ...selected.flatMap((preset) => preset.excludeDirs), ...excludedDirectories],
    excludeFiles: [...(selected.length ? [/^\.env/] : []),
      ...selected.flatMap((preset) => preset.excludeFiles)],
    recursive,
    includeAllFiles,
  };
}
