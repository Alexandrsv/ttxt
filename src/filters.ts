import * as path from "node:path";

/**
 * Интерфейс для настроек фильтрации файлов
 */
export interface FileFilterOptions {
  /** Список расширений файлов для включения (напр. ['.ts','.js']), либо null для включения всех типов */
  extensions: string[] | null;
  /** Список директорий, которые следует исключить из обработки */
  excludeDirs: string[];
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
  options: FileFilterOptions,
): boolean {
  const fileName = path.basename(filePath);
  const ext = path.extname(fileName).toLowerCase();

  // Проверка по шаблонам исключений
  const isExcluded = options.excludeFiles.some((pattern) => {
    return pattern instanceof RegExp
      ? pattern.test(fileName)
      : pattern === fileName;
  });

  if (isExcluded) {
    return true;
  }

  // Проверка по расширениям
  if (options.extensions && options.extensions.length > 0) {
    // Исключаем, если расширение не в списке разрешённых
    if (!options.extensions.includes(ext)) {
      return true;
    }
  } else if (options.extensions === null) {
    // Если все типы файлов разрешены, всё равно исключаем бинарные
    if (BINARY_EXTENSIONS.includes(ext)) {
      return true;
    }
  }

  return false;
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
  options: FileFilterOptions,
): boolean {
  const dirName = path.basename(dirPath);
  return options.excludeDirs.includes(dirName);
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
  preset: "node" | "next" | "none" = "node",
  includeAllFiles: boolean = false, // Добавлено
): FileFilterOptions {
  // Выбираем пресет исключений
  let excludeDirs: string[] = [];
  let excludeFiles: (string | RegExp)[] = [];

  if (preset === "node") {
    excludeDirs = [...NODE_PRESET.excludeDirs];
    excludeFiles = [...NODE_PRESET.excludeFiles];
  } else if (preset === "next") {
    excludeDirs = [...NEXT_PRESET.excludeDirs];
    excludeFiles = [...NEXT_PRESET.excludeFiles];
  }

  return {
    extensions,
    excludeDirs,
    excludeFiles,
    recursive,
    includeAllFiles, // Добавлено
  };
}
