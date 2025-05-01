import * as path from "node:path";
import * as fs from "node:fs";
import { isText } from "istextorbinary"; // Добавлено для проверки текстовых файлов
import {
  FileFilterOptions,
  DEFAULT_EXTENSIONS,
  shouldExcludeDir,
  shouldExcludeFile,
  createFilterOptions,
} from "./filters.js";

/**
 * Опции сканирования файлов (устаревший интерфейс для обратной совместимости).
 * @deprecated Используйте FileFilterOptions из filters.ts
 */
export interface ScanOptions {
  /** Список расширений файлов для включения (напр. ['.ts','.js']), либо null для включения всех типов. */
  extensions: string[] | null;
  /** Нужно ли рекурсивно сканировать вложенные папки. */
  recursive: boolean;
  /** Использовать ли пресет исключений по умолчанию. */
  useDefaultExcludes: boolean;
  /** Опциональный пресет исключений, по умолчанию "node" */
  preset?: "node" | "next" | "none";
  /** Флаг для обработки всех файлов, вне зависимости от расширения */
  includeAllFiles?: boolean; // Добавлено
}

// Реэкспортируем константы и типы из filters.ts для обратной совместимости
export { DEFAULT_EXTENSIONS } from "./filters.js";

// Оставляем для обратной совместимости, но отмечаем как устаревшие
/** @deprecated Используйте NODE_PRESET.excludeDirs из filters.ts */
export const DEFAULT_EXCLUDE_DIRS = [
  "node_modules",
  ".git",
  ".next",
  "coverage",
  ".turbo",
  "dist",
  ".output",
  ".vercel",
  "build",
  "__tests__",
  ".bun",
  ".idea",
  ".vscode",
];

/** @deprecated Используйте NODE_PRESET.excludeFiles из filters.ts */
export const DEFAULT_EXCLUDE_FILES: (string | RegExp)[] = [
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  /^\.env/, // .env, .env.local и т.д. (файлы окружения)
  /\.d\.ts$/, // файлы с окончанием .d.ts (сгенерированные декларации)
  /\.map$/, // sourcemap файлы
  /\.test\./, // файлы, содержащие .test. в имени (тесты)
  /\.spec\./, // файлы, содержащие .spec. в имени (тесты)
];

/**
 * Конвертирует устаревший формат ScanOptions в новый FileFilterOptions.
 *
 * @param options - Старый формат опций
 * @returns Опции в новом формате
 */
function convertOptions(options: ScanOptions): FileFilterOptions {
  if (!options.useDefaultExcludes) {
    return {
      extensions: options.extensions,
      excludeDirs: [],
      excludeFiles: [],
      recursive: options.recursive,
      includeAllFiles: options.includeAllFiles, // Добавлено
    };
  }

  return createFilterOptions(
    options.extensions,
    options.recursive,
    options.preset || "node",
    options.includeAllFiles, // Добавлено
  );
}

/**
 * Рекурсивно собирает список файлов в директории по заданным критериям.
 *
 * @param dir - Путь к директории, которую нужно сканировать.
 * @param options - Опции фильтрации (можно использовать старый или новый формат).
 * @param baseDir - Внутренний параметр, базовая директория для вычисления относительных путей.
 * @returns Промис, возвращающий массив путей файлов (относительно baseDir), удовлетворяющих критериям.
 */
async function listFiles(
  dir: string,
  options: ScanOptions | FileFilterOptions,
  baseDir: string = dir,
): Promise<string[]> {
  // Конвертируем опции в новый формат, если они в старом формате
  const filterOptions =
    "useDefaultExcludes" in options ? convertOptions(options) : options;

  const results: string[] = [];
  try {
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    // Сортируем, чтобы обеспечить детерминированный порядок обхода (по алфавиту)
    entries.sort((a, b) => a.name.localeCompare(b.name));

    for (const entry of entries) {
      const name = entry.name;
      const fullPath = path.join(dir, name);

      if (entry.isDirectory()) {
        // Обработка директории
        if (!filterOptions.recursive) {
          continue; // если рекурсия отключена, пропускаем все поддиректории
        }

        if (shouldExcludeDir(fullPath, filterOptions)) {
          continue; // пропускаем эту папку, если она в списке исключений
        }

        // Рекурсивно обходим вложенную папку
        const subFiles = await listFiles(fullPath, filterOptions, baseDir);
        results.push(...subFiles);
      } else if (entry.isFile()) {
        // Проверяем файл по правилам фильтрации
        if (!shouldExcludeFile(fullPath, filterOptions)) {
          // Добавляем файл в результаты (относительный путь от baseDir)
          const relPath = path.relative(baseDir, fullPath);
          results.push(relPath);
        }
      } else if (entry.isSymbolicLink()) {
        // Символические ссылки пропускаем, чтобы избежать циклов
      }
    }
  } catch (err) {
    console.error(
      `Warning: Could not read directory ${dir}: ${(err as Error).message}`,
    );
    // Если нет доступа к папке, выводим предупреждение и продолжаем
  }
  return results;
}

/**
 * Прочитать содержимое всех указанных файлов и объединить его в одну строку.
 * Перед содержимым каждого файла добавляется заголовок с именем файла.
 *
 * @param baseDir - Базовая директория, относительно которой указаны пути файлов.
 * @param files - Массив путей файлов (относительно baseDir) для чтения.
 * @returns Объединённый текст всех файлов.
 */
async function readFilesContent(
  baseDir: string,
  files: string[],
  options: ScanOptions | FileFilterOptions,
): Promise<string> {
  let combined = "";
  for (const file of files) {
    const fullPath = path.join(baseDir, file);
    try {
      if (!("includeAllFiles" in options) || !options.includeAllFiles) {
        const buffer = await fs.promises.readFile(fullPath);
        if (!isText(null, buffer)) { // Исправлено: добавлен первый аргумент null
          console.warn(`Skipping non-text file: ${file}`);
          continue;
        }
      }
      const content = await fs.promises.readFile(fullPath, "utf-8");
      // Добавляем заголовок с именем файла
      combined += `\n==== File: ${file} ====\n`;
      combined += content;
      // Гарантируем перевод строки в конце файла
      if (!content.endsWith("\n")) {
        combined += "\n";
      }
    } catch (err) {
      console.error(
        `Warning: Could not read file ${fullPath}: ${(err as Error).message}`,
      );
      // При ошибке чтения файла – предупреждение, файл пропускается
    }
  }
  return combined;
}

/**
 * Сформировать строку, представляющую дерево файловой структуры.
 * Включаются только директории и файлы, прошедшие фильтры.
 *
 * @param baseDir - Путь базовой директории (корень дерева).
 * @param files - Массив путей файлов (относительно baseDir), которые должны быть отображены.
 * @returns Многострочная строка с древовидным представлением структуры файлов.
 */
function formatFileTree(baseDir: string, files: string[]): string {
  const lines: string[] = [];
  const rootName = path.basename(path.resolve(baseDir));
  // Добавляем корневую директорию
  lines.push(`${rootName}/`);
  const printedDirs = new Set<string>();
  // Сортируем список файлов
  files.sort((a, b) => a.localeCompare(b));
  for (const filePath of files) {
    const segments = filePath.split(path.sep);
    // Выводим промежуточные директории, если еще не выведены
    let currentPath = "";
    for (let i = 0; i < segments.length - 1; i++) {
      currentPath = currentPath
        ? path.join(currentPath, segments[i])
        : segments[i];
      if (!printedDirs.has(currentPath)) {
        printedDirs.add(currentPath);
        const indent = "  ".repeat(i + 1); // отступ для уровня поддиректории
        lines.push(`${indent}${segments[i]}/`);
      }
    }
    // Выводим файл
    const fileName = segments[segments.length - 1];
    const fileIndent = "  ".repeat(segments.length);
    lines.push(`${fileIndent}${fileName}`);
  }
  return lines.join("\n");
}

// Экспортируем функции, чтобы их можно было использовать программно при импорте модуля
export { listFiles, readFilesContent, formatFileTree };
