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
  /** Флаг для обработки всех файлов, вне зависимости от расширения */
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

/**
 * Пресет исключений для Node.js проектов
 */
export const NODE_PRESET = {
  excludeDirs: [
    "node_modules",
    ".git",
    "coverage",
    ".turbo",
    "dist",
    "build",
    "__tests__",
    ".bun",
    ".idea",
    ".vscode",
    "out",
    ".yarn",
    /\/generated\//, // Директории, содержащие 'generated' в пути
  ],
  excludeFiles: [
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
    /^\.env/, // .env, .env.local и т.д. (файлы окружения)
    /\.d\.ts$/, // файлы с окончанием .d.ts (сгенерированные декларации)
    /\.map$/, // sourcemap файлы
    /\.test\./, // файлы, содержащие .test. в имени (тесты)
    /\.spec\./, // файлы, содержащие .spec. в имени (тесты)
  ],
};

/**
 * Пресет исключений для Next.js проектов (расширяет NODE_PRESET)
 */
export const NEXT_PRESET = {
  excludeDirs: [
    ...NODE_PRESET.excludeDirs,
    ".next",
    ".output",
    ".vercel",
    ".netlify",
    "public", // Статические ресурсы Next.js
    /^\.next-/, // Кеш и временные файлы Next.js
  ],
  excludeFiles: [
    ...NODE_PRESET.excludeFiles,
    "next-env.d.ts",
    "middleware.ts",
    /^next\.config\.js$/,
    /\.module\.css$/,
    /\.module\.scss$/,
  ],
};

/**
 * Функция для проверки, должен ли файл быть исключен на основе заданных фильтров
 *
 * @param filePath - Путь к файлу
 * @param options - Опции фильтрации
 * @returns true если файл должен быть исключен, false в противном случае
 */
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

  // Проверка по шаблонам исключений
  const isExcluded = options.excludeDirs.some((pattern) => {
    return pattern instanceof RegExp
      ? pattern.test(dirName)
      : pattern === dirName;
  });

  return isExcluded;
}

/**
 * Создаёт объект с опциями фильтрации с применением заданного пресета
 *
 * @param extensions - Список расширений или null для всех типов файлов
 * @param recursive - Включать ли поддиректории
 * @param preset - Пресет исключений: "node" (по умолчанию), "next" или "none"
 * @param includeAllFiles - Флаг для обработки всех файлов
 * @returns Объект с настройками фильтрации
 */
export function createFilterOptions(
  extensions: string[] | null = DEFAULT_EXTENSIONS,
  recursive: boolean = true,
  preset: PresetKey | "none" = "node",
  includeAllFiles: boolean = false // Добавлено
): FileFilterOptions {
  let excludeDirs: (string | RegExp)[] = [];
  let excludeFiles: (string | RegExp)[] = [];

  // Только если пресет не "none", используем значения из реестра пресетов
  if (preset !== "none" && preset in PRESET_REGISTRY) {
    excludeDirs = PRESET_REGISTRY[preset as PresetKey].excludeDirs;
    excludeFiles = PRESET_REGISTRY[preset as PresetKey].excludeFiles;
  }

  return {
    extensions,
    excludeDirs,
    excludeFiles,
    recursive,
    includeAllFiles, // Добавлено
  };
}
