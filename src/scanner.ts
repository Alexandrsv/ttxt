import * as path from "node:path";
import { readdir, readFile } from "node:fs/promises";
import { isText } from "istextorbinary";
import { shouldExcludeDir, shouldExcludeFile, type FileFilterOptions } from "./filters.js";

export async function listFiles(
  root: string,
  filters: FileFilterOptions,
  directory = "",
): Promise<string[]> {
  const entries = await readdir(path.join(root, directory), { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const relative = path.join(directory, entry.name);
    if (entry.isDirectory() && filters.recursive && !shouldExcludeDir(relative, filters)) {
      for (const file of await listFiles(root, filters, relative)) files.push(file);
    } else if (entry.isFile() && !shouldExcludeFile(relative, filters)) {
      files.push(relative);
    }
  }
  return files;
}

export async function readFilesContent(
  root: string,
  files: string[],
  singleFile: boolean,
): Promise<{ content: string; count: number }> {
  let content = "";
  let count = 0;
  for (const file of files) {
    const buffer = await readFile(path.join(root, file));
    if (!isText(null, buffer)) {
      console.warn(`Skipping non-text file: ${file}`);
      continue;
    }
    const text = buffer.toString("utf8");
    content += (singleFile ? "" : "\n") + `==== File: ${file} ====\n` + text;
    if (!singleFile && !text.endsWith("\n")) content += "\n";
    count++;
  }
  return { content, count };
}

export function formatFileTree(baseDir: string, files: string[]): string {
  const lines: string[] = [];
  const rootName = path.basename(path.resolve(baseDir));
  // Добавляем корневую директорию
  lines.push(rootName ? `${rootName}/` : path.parse(baseDir).root);
  const printedDirs = new Set<string>();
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
