#!/usr/bin/env node
import { Command } from "commander";
import * as path from "node:path";
import * as fs from "node:fs";
import inquirer from "inquirer";
import { listFiles, readFilesContent, formatFileTree } from "./scanner.js";
import {
  DEFAULT_EXTENSIONS,
  createFilterOptions,
  FileFilterOptions,
} from "./filters.js";

// Читаем package.json напрямую вместо импорта
const packageJsonPath = new URL("../package.json", import.meta.url);
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, "utf-8"));

async function runCli() {
  const program = new Command();
  program
    .name("ToTXT")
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
    .option("--no-filters", "Do not use any exclude filters")
    .option(
      "--preset <preset>",
      "Use predefined preset for filters: node (default), next, or none",
      "node"
    )
    .option(
      "-i, --interactive",
      "Interactive mode to choose options via prompts"
    )
    .option("--include-all-files", "Process all files regardless of extensions") // Добавлено
    .option(
      "--exclude-dirs <directories>",
      "Comma-separated directories to exclude",
      ""
    );

  await program.parseAsync(process.argv);
  const opts = program.opts();

  program.action(async (dirPath: string, options: any) => {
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
          default: options.recursive !== false, // true, если не был указан --no-recursive
        },
        {
          type: "list",
          name: "preset",
          message: "Choose exclusion preset:",
          choices: [
            { name: "Node.js (exclude node_modules, etc.)", value: "node" },
            {
              name: "Next.js (exclude node_modules, .next, etc.)",
              value: "next",
            },
            { name: "No exclusions", value: "none" },
          ],
          default: options.preset || "node",
          when: () => options.filters !== false,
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
      options.recursive = answers.recursive;
      if (options.filters !== false) {
        options.preset = answers.preset;
      }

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

    // Создаем опции фильтрации в новом формате
    const filterOptions: FileFilterOptions = createFilterOptions(
      allowedExts,
      options.recursive !== false,
      options.filters === false ? "none" : options.preset || "node",
      options.includeAllFiles || false // Добавлено
    );

    // Добавляем пользовательские исключения директорий из опции --exclude-dirs
    if (options.excludeDirs) {
      filterOptions.excludeDirs = [
        ...filterOptions.excludeDirs,
        ...options.excludeDirs.split(",").map((dir: string) => dir.trim()).filter((dir: string) => dir),
      ];
    }

    try {
      if (stats.isFile()) {
        // Обработка случая, когда указанный путь – одиночный файл
        const fileName = path.basename(targetPath);

        // Проверяем файл по правилам фильтрации
        const fileShouldBeExcluded = (() => {
          // Если фильтры отключены, всегда включаем файл
          if (options.filters === false) return false;

          // Проверяем по расширению
          if (
            filterOptions.extensions &&
            filterOptions.extensions.length > 0
          ) {
            const ext = path.extname(fileName).toLowerCase();
            if (!filterOptions.extensions.includes(ext)) {
              return true;
            }
          }

          // Проверяем по шаблонам исключений
          return filterOptions.excludeFiles.some((pattern) =>
            pattern instanceof RegExp
              ? pattern.test(fileName)
              : pattern === fileName
          );
        })();

        if (fileShouldBeExcluded) {
          console.error(`The file "${fileName}" is excluded by filters.`);
          process.exit(1);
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
        // Обработка директории - используем унифицированную логику
        const fileList = await listFiles(
          targetPath,
          filterOptions,
          targetPath
        );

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
          const combinedContent = await readFilesContent(
            targetPath,
            fileList,
            filterOptions
          );
          if (options.output) {
            await fs.promises.writeFile(
              path.resolve(options.output),
              combinedContent,
              "utf-8"
            );
          } else {
            process.stdout.write(combinedContent);
          }
        }
      } else {
        console.error(
          `Error: Path "${dirPath}" is neither a file nor a directory.`
        );
        process.exit(1);
      }
    } catch (err) {
      console.error(`Error: ${(err as Error).message}`);
      process.exit(1);
    }
  });

  // Явно запускаем командный интерфейс с текущими аргументами
  await program.parseAsync(process.argv);
}

// Вызов основной функции
runCli().catch((err) => {
  console.error(`Critical error: ${err.message}`);
  process.exit(1);
});
