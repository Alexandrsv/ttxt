import { stat } from "node:fs/promises";
import * as path from "node:path";
import inquirer from "inquirer";
import type { ExportOptions } from "./index.js";
import { PRESET_REGISTRY, presetKeys, type PresetKey } from "./presetRegistry.js";

const formerSovietCountries = new Set("AM AZ BY EE GE KZ KG LV LT MD RU TJ TM UA UZ".split(" "));
const formerSovietLanguages = new Set("az be et hy ka kk ky lt lv ru tg tk uk uz".split(" "));

export function useRussianMenu(override?: "ru" | "en"): boolean {
  if (override) return override === "ru";
  const locale = process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG
    || Intl.DateTimeFormat().resolvedOptions().locale;
  try {
    const { language, region } = new Intl.Locale(locale.split(/[.@]/)[0].replaceAll("_", "-"));
    return formerSovietLanguages.has(language) || (region !== undefined && formerSovietCountries.has(region));
  } catch {
    return false;
  }
}

export async function configureInteractively(options: ExportOptions, russianMenu: boolean): Promise<boolean> {
  const label = (english: string, russian: string) => russianMenu ? russian : english;
  const prompt = inquirer.createPromptModule({ output: process.stderr });
  const input = async (
    message: string,
    initial: string,
    validate?: (value: string) => string | boolean | Promise<string | boolean>,
  ): Promise<string> => {
    const { value } = await prompt<{ value: string }>({
      type: "input", name: "value", message, default: initial, validate,
    });
    return value.trim();
  };

  const validateSource = async (value: string) => {
    try {
      const entry = await stat(value.trim());
      return entry.isFile() || entry.isDirectory() || label("Choose a file or directory.", "Выберите файл или папку.");
    } catch {
      return label("Path not found or inaccessible.", "Путь не найден или недоступен.");
    }
  };

  for (;;) {
    const format = options.tree ? label("File tree", "Дерево файлов") : label("File contents", "Содержимое файлов");
    const choices = [
      { name: options.tree ? label("Export tree", "Сохранить дерево") : label("Export context", "Собрать контекст"), value: "run" },
      { name: `${label("Source", "Источник").padEnd(19)}${options.source}`, value: "source" },
      { name: `${label("Presets", "Пресеты").padEnd(19)}${options.presets.map((key) => PRESET_REGISTRY[key].label).join(", ") || label("None", "Нет")}`, value: "presets" },
      { name: `${label("Extensions", "Расширения").padEnd(19)}${options.includeAllFiles ? label("Any", "Любые") : options.extensions || label("Default", "По умолчанию")}`, value: "extensions" },
      { name: `${label("Exclude folders", "Исключить папки").padEnd(19)}${options.excludeDirs || label("No additional exclusions", "Нет дополнительных исключений")}`, value: "exclude" },
      { name: `${label("Include subfolders", "Вложенные папки").padEnd(19)}${options.recursive ? label("Yes", "Да") : label("No", "Нет")}`, value: "recursive" },
      { name: `${label("Format", "Формат").padEnd(19)}${format}`, value: "tree" },
      { name: `${label("Output", "Куда сохранить").padEnd(19)}${options.output ? path.resolve(options.output) : label("stdout", "Стандартный вывод")}`, value: "output" },
      { name: label("Cancel", "Отмена"), value: "cancel" },
    ];
    const { action } = await prompt<{ action: string }>({
      type: "list", name: "action", message: label("Export settings", "Настройки экспорта"), choices, pageSize: choices.length,
      instructions: {
        navigation: label("Use arrow keys", "Используйте стрелки"),
        pager: label("Use arrow keys to see more", "Используйте стрелки для прокрутки"),
      },
    });

    switch (action) {
      case "run": {
        const validation = await validateSource(options.source);
        if (validation === true) return true;
        console.error(validation);
        options.source = await input(label("Source path", "Путь к файлу или папке"), options.source, validateSource);
        break;
      }
      case "source":
        options.source = await input(label("Source path", "Путь к файлу или папке"), options.source, validateSource);
        break;
      case "presets": {
        const { presets } = await prompt<{ presets: PresetKey[] }>({
          type: "checkbox", name: "presets",
          message: label("Presets", "Пресеты"),
          instructions: label("Space toggles, Enter applies", "Пробел выбирает, Enter применяет"),
          choices: presetKeys.map((key) => ({
            name: PRESET_REGISTRY[key].label,
            value: key,
            checked: options.presets.includes(key),
          })),
        });
        options.presets = presets;
        break;
      }
      case "extensions":
        options.extensions = await input(
          label("Extensions · comma-separated, * for any, default to reset", "Расширения через запятую · * для любых, default для сброса"),
          options.includeAllFiles ? "*" : options.extensions || "default",
          (value) => value.split(",").some((item) => item.trim()) || label("Enter an extension or default.", "Введите расширение или default."),
        );
        options.includeAllFiles = false;
        break;
      case "exclude": {
        const excluded = await input(label("Folder names or relative paths · comma-separated, - to clear", "Имена папок или относительные пути через запятую · - для очистки"), options.excludeDirs);
        options.excludeDirs = excluded === "-" ? "" : excluded;
        break;
      }
      case "recursive":
        options.recursive = !options.recursive;
        break;
      case "tree":
        options.tree = !options.tree;
        break;
      case "output": {
        const destination = await input(label("Output path · - for stdout", "Путь для сохранения · - для вывода в терминал"), options.output || "-");
        options.output = destination === "-" ? "" : destination;
        break;
      }
      case "cancel":
        return false;
    }
  }
}
