#!/usr/bin/env node
import { Command, InvalidArgumentError, Option } from "commander";
import { readFileSync } from "node:fs";
import { lstat, realpath, stat, writeFile } from "node:fs/promises";
import * as path from "node:path";
import { listFiles, readFilesContent, formatFileTree } from "./scanner.js";
import { DEFAULT_EXTENSIONS, createFilterOptions, shouldExcludeFile } from "./filters.js";
import { PRESET_REGISTRY, presetKeys, type PresetKey } from "./presetRegistry.js";
import { configureInteractively, useRussianMenu } from "./interactive.js";

const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));

export interface ExportOptions {
  source: string;
  extensions: string;
  recursive: boolean;
  presets: PresetKey[];
  excludeDirs: string;
  tree: boolean;
  output: string;
  includeAllFiles: boolean;
}

export function commaList(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}

function collectPresets(value: string, previous: PresetKey[] = []): PresetKey[] {
  const keys = commaList(value);
  if (keys.length === 1 && keys[0] === "none") return [];
  if (!keys.length || keys.some((key) => !Object.hasOwn(PRESET_REGISTRY, key))) {
    throw new InvalidArgumentError(`Choose from ${presetKeys.join(", ")} or none.`);
  }
  return [...new Set([...previous, ...(keys as PresetKey[])])];
}

function includeExtensions(options: ExportOptions): string[] | null {
  const input = options.extensions.trim().toLowerCase();
  if (input === "*" || input === "all" || options.includeAllFiles) return null;
  if (input && input !== "default") {
    const extensions = commaList(input);
    if (!extensions.length) throw new Error("Specify at least one extension.");
    return extensions.map((extension) => extension.startsWith(".") ? extension : "." + extension);
  }
  const defaults = options.presets.flatMap((preset) => PRESET_REGISTRY[preset].defaultExtensions);
  if (!options.presets.length || options.presets.includes("node") || options.presets.includes("next")) {
    defaults.push(...DEFAULT_EXTENSIONS);
  }
  return [...new Set(defaults)];
}

async function exportFiles(options: ExportOptions, interactive: boolean, russianMenu: boolean) {
  const source = await realpath(options.source);
  const sourceStats = await stat(source);
  const singleFile = sourceStats.isFile();
  if (!singleFile && !sourceStats.isDirectory()) throw new Error("Choose a file or directory.");

  const output = options.output ? path.resolve(options.output) : null;
  const outputPath = output
    ? path.join(await realpath(path.dirname(output)), path.basename(output))
    : null;
  const outputStats = outputPath ? await lstat(outputPath).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    return undefined;
  }) : undefined;
  if (outputStats && (!outputStats.isFile() || outputStats.nlink > 1)) {
    throw new Error("Choose an output path that is a regular file without links.");
  }
  if (singleFile && source === outputPath) {
    throw new Error("The output path points to the source file.");
  }

  const root = singleFile ? path.dirname(source) : source;
  const filters = createFilterOptions(
    includeExtensions(options),
    options.recursive,
    options.presets,
    options.includeAllFiles,
    commaList(options.excludeDirs).map((dir) =>
      path.normalize(dir).replaceAll(path.sep, "/").replace(/\/$/, ""),
    ),
  );
  const filename = path.basename(source);
  if (singleFile && shouldExcludeFile(filename, filters)) {
    throw new Error(`The file "${filename}" is excluded by filters.`);
  }
  const files = singleFile ? [filename] : await listFiles(root, filters);
  const selected = files.filter((file) => path.join(root, file) !== outputPath);

  const result = options.tree
    ? { content: singleFile ? filename : formatFileTree(root, selected), count: selected.length }
    : await readFilesContent(root, selected, singleFile);
  if (!result.count) {
    console.error("No matching files.");
    if (!options.tree) {
      process.exitCode = 1;
      return;
    }
  }

  if (outputPath) {
    await writeFile(outputPath, result.content, { flag: outputStats ? "w" : "wx" });
    if (interactive) {
      const bytes = Buffer.byteLength(result.content);
      console.error(russianMenu
        ? `Сохранено в ${output} · файлов ${result.count} · ${bytes} Б`
        : `Saved ${output} · ${result.count} files · ${bytes} bytes`);
    }
  } else {
    process.stdout.write(result.content + (options.tree ? "\n" : ""));
  }
}

const program = new Command()
  .name("ttxt")
  .description("Merge project text files or print the filtered file tree.")
  .version(version)
  .allowExcessArguments(false)
  .argument("[path]", "File or directory to scan", ".")
  .option("-e, --ext <extensions>", 'Comma-separated extensions, or "*" for any extension')
  .option("-t, --tree", "Print the file tree")
  .option("-o, --output <file>", "Write to a file, or use - for stdout")
  .option("--no-recursive", "Skip subdirectories")
  .option("--no-filters", "Disable preset exclusions")
  .option("--preset <presets>", `Choose ${presetKeys.join(", ")} or none. Repeat or separate with commas.`, collectPresets)
  .option("-i, --interactive", "Open the settings menu")
  .addOption(new Option("--lang <language>", "Menu language. Choose ru or en. Defaults to the system locale.").choices(["ru", "en"]))
  .option("--include-all-files", "Ignore extensions and include binary names in tree mode")
  .option("-x, --exclude-dirs <directories>", "Comma-separated directory names or paths relative to the source")
  .action(async (source: string) => {
    const flags = program.opts<{
      ext?: string; recursive: boolean; preset?: PresetKey[]; filters: boolean;
      lang?: "ru" | "en"; tree?: boolean; output?: string; excludeDirs?: string; interactive?: boolean; includeAllFiles?: boolean;
    }>();
    const russianMenu = useRussianMenu(flags.lang);
    const options: ExportOptions = {
      source,
      extensions: flags.ext ?? "",
      recursive: flags.recursive,
      presets: flags.filters ? flags.preset ?? ["node"] : [],
      excludeDirs: flags.excludeDirs ?? "",
      tree: flags.tree ?? false,
      output: flags.output === "-" ? "" : flags.output ?? (flags.interactive ? "ttxt.txt" : ""),
      includeAllFiles: flags.includeAllFiles ?? false,
    };
    if (flags.interactive) {
      if (!process.stdin.isTTY || !process.stderr.isTTY) {
        throw new Error("Interactive mode requires a terminal on stdin and stderr.");
      }
      if (!await configureInteractively(options, russianMenu)) return;
    }
    await exportFiles(options, Boolean(flags.interactive), russianMenu);
  });

program.parseAsync().catch((error: Error) => {
  if (error.name === "ExitPromptError") {
    console.error(useRussianMenu(program.opts().lang) ? "Отменено." : "Cancelled.");
    process.exitCode = 130;
    return;
  }
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
