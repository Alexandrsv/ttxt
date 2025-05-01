#!/usr/bin/env node
import { Command } from "commander";
import * as path from "node:path";
import * as fs from "node:fs";
import inquirer from "inquirer";
import {
  listFiles,
  readFilesContent,
  formatFileTree,
  DEFAULT_EXTENSIONS,
  type ScanOptions,
  DEFAULT_EXCLUDE_FILES,
} from "./scanner.js";

// Читаем package.json напрямую вместо импорта
const packageJsonPath = new URL("../package.json", import.meta.url);
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));

async function runCli() {
  const program = new Command();
  program
    .name("context")
    .description(
      "Merge text files from a project directory into one output or display the project file tree."
    )
    .version(packageJson.version);

  program
    .argument(
      "[path]",
      "Path to project directory (default: current directory)",
      "."
    )
    .option(
      "-e, --ext <extensions>",
      `Comma-separated extensions to include (default: "${DEFAULT_EXTENSIONS.join(",")}")`,
      ""
    )
    .option("-t, --tree", "Show project file tree instead of file contents")
    .option(
      "-o, --output <file>",
      "Output file path (if not set, prints to stdout)"
    )
    .option("--no-recursive", "Do not recurse into subdirectories")
    .option("--no-default-excludes", "Do not use default exclude presets")
    .option(
      "-i, --interactive",
      "Interactive mode to choose options via prompts"
    )
    .option("--mcp", "Start MCP server with TTXT capabilities");

  await program.parseAsync(process.argv);
  const opts = program.opts();
  console.log(opts);
  // Если указан параметр mcp, запускаем MCP сервер
  if (opts.mcp) {
    const { run } = await import("./mcp-server.js");
    await run().catch((err: any) => {
      console.error(`Failed to start MCP server: ${(err as Error).message}`);
      process.exit(1);
    });
  } else {
    // Без флага --mcp по умолчанию выполняем обработку файлов с текущими опциями
    const action = program.action(async (dirPath: string, options: any) => {
      // Интерактивный режим: запрос параметров у пользователя
      if (options.interactive) {
        const answers = await inquirer.prompt([
          {
            type: "input",
            name: "dir",
            message: "Directory to scan:",
            default: dirPath || ".",
          },
          {
            type: "input",
            name: "extensions",
            message:
              'File extensions to include (comma-separated, or "*" for all):',
            default: options.ext || DEFAULT_EXTENSIONS.join(","),
          },
          {
            type: "confirm",
            name: "recursive",
            message: "Include subdirectories?",
            default: options.recursive, // true, если не был указан --no-recursive
          },
          {
            type: "confirm",
            name: "useExcludes",
            message: "Use default exclude presets (node_modules, etc.)?",
            default: options.useDefaultExcludes, // true, если не был указан --no-default-excludes
          },
          {
            type: "confirm",
            name: "tree",
            message: "Show file tree instead of file contents?",
            default: options.tree || false,
          },
          {
            type: "input",
            name: "output",
            message: "Output file (leave blank to output to console):",
            default: options.output || "",
          },
        ]);
        // Применяем ответы к options
        dirPath = answers.dir;
        options.tree = answers.tree;
        options.output = answers.output || null;
        // Обработка ответа по расширениям
        const extAns: string = answers.extensions;
        if (extAns.trim() === "" || extAns.toLowerCase().trim() === "default") {
          options.extensions = DEFAULT_EXTENSIONS.slice();
        } else if (
          extAns.trim() === "*" ||
          extAns.toLowerCase().trim() === "all"
        ) {
          options.extensions = null;
        } else {
          options.extensions = extAns.split(",").map((ext) => {
            ext = ext.trim();
            return ext.startsWith(".")
              ? ext.toLowerCase()
              : "." + ext.toLowerCase();
          });
        }
        options.recursive = answers.recursive;
        options.useDefaultExcludes = answers.useExcludes;
      }

      // Вычисляем абсолютный путь к целевой директории/файлу
      const targetPath = path.resolve(dirPath);
      let stats: fs.Stats;
      try {
        stats = await fs.promises.lstat(targetPath);
      } catch (err) {
        console.error(`Error: Path "${dirPath}" not found or inaccessible.`);
        process.exit(1);
        return;
      }

      // Разбираем опцию --ext (если не интерактив, она приходит как строка)
      let allowedExts: string[] | null;
      if (
        typeof options.extensions === "string" &&
        options.extensions.length > 0
      ) {
        const extStr = options.extensions;
        if (extStr === "*" || extStr.toLowerCase() === "all") {
          allowedExts = null;
        } else {
          allowedExts = extStr
            .split(",")
            .map((e: string) => {
              e = e.trim();
              return e.startsWith(".")
                ? e.toLowerCase()
                : "." + e.toLowerCase();
            })
            .filter((e: string) => e);
        }
      } else if (options.extensions === "") {
        // Если опция не указана (пустая строка по умолчанию), используем дефолт
        allowedExts = DEFAULT_EXTENSIONS.slice();
      } else {
        // Если интерактивный режим уже установил options.extensions как массив или null
        allowedExts = options.extensions ?? DEFAULT_EXTENSIONS.slice();
      }

      const scanOptions: ScanOptions = {
        extensions: allowedExts,
        recursive: options.recursive !== false, // по умолчанию true, false если --no-recursive
        useDefaultExcludes: options.useDefaultExcludes !== false, // по умолчанию true, false если --no-default-excludes
      };

      try {
        if (stats.isFile()) {
          // Обработка случая, когда указанный путь – одиночный файл
          const fileName = path.basename(targetPath);
          // Проверяем файл по фильтрам расширений и исключений
          if (scanOptions.extensions && scanOptions.extensions.length > 0) {
            const ext = path.extname(fileName).toLowerCase();
            if (!scanOptions.extensions.includes(ext)) {
              console.error(
                `The file "${fileName}" does not match the allowed extensions filter.`
              );
              process.exit(1);
            }
          }
          if (scanOptions.useDefaultExcludes) {
            const isExcluded = DEFAULT_EXCLUDE_FILES.some((pattern) =>
              pattern instanceof RegExp
                ? pattern.test(fileName)
                : pattern === fileName
            );
            if (isExcluded) {
              console.error(
                `The file "${fileName}" is excluded by default presets.`
              );
              process.exit(1);
            }
          }
          // Если файл допущен, читаем его или показываем в дереве
          if (options.tree) {
            // Для одного файла дерево – это просто имя файла
            const treeOutput = fileName;
            if (options.output) {
              await fs.promises.writeFile(
                path.resolve(options.output),
                treeOutput,
                "utf-8"
              );
            } else {
              console.log(treeOutput);
            }
          } else {
            try {
              const content = await fs.promises.readFile(targetPath, "utf-8");
              const outputText = `==== File: ${fileName} ====\n` + content;
              if (options.output) {
                await fs.promises.writeFile(
                  path.resolve(options.output),
                  outputText,
                  "utf-8"
                );
              } else {
                process.stdout.write(outputText);
              }
            } catch (err) {
              console.error(
                `Error: Could not read file "${fileName}": ${(err as Error).message}`
              );
              process.exit(1);
            }
          }
        } else if (stats.isDirectory()) {
          // Обработка директории
          const fileList = await listFiles(targetPath, scanOptions, targetPath);
          if (options.tree) {
            const treeStr = formatFileTree(targetPath, fileList);
            if (options.output) {
              await fs.promises.writeFile(
                path.resolve(options.output),
                treeStr,
                "utf-8"
              );
            } else {
              console.log(treeStr);
            }
          } else {
            const combinedText = await readFilesContent(targetPath, fileList);
            if (options.output) {
              await fs.promises.writeFile(
                path.resolve(options.output),
                combinedText,
                "utf-8"
              );
            } else {
              process.stdout.write(combinedText);
            }
          }
        } else {
          console.error(
            `Error: Path "${dirPath}" is neither a file nor a directory.`
          );
          process.exit(1);
        }
      } catch (err) {
        console.error(`Unexpected error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

    // Запускаем действие с текущим рабочим каталогом и опциями по умолчанию
    await action.parseAsync(process.argv);
  }
}

void runCli();

export default runCli;
