import { exec } from "child_process";
import { promisify } from "util";
import { describe, it, expect, beforeAll } from "vitest";
import * as path from "path";
import * as fs from "fs";

const execPromise = promisify(exec);

// Убедимся, что тестовая директория существует
const testDataDir = path.join(__dirname, "TestData");
const excludeDirsTestDir = path.join(testDataDir, "exclude-dirs");

// Создадим директорию для тестов, если она не существует
beforeAll(async () => {
  if (!fs.existsSync(excludeDirsTestDir)) {
    fs.mkdirSync(excludeDirsTestDir, { recursive: true });
  }

  // Создадим основные файлы
  fs.writeFileSync(
    path.join(excludeDirsTestDir, "main.js"),
    'console.log("Main file");',
  );
  fs.writeFileSync(
    path.join(excludeDirsTestDir, "config.json"),
    '{"name": "test"}',
  );

  // Создадим директорию с библиотеками
  const libDir = path.join(excludeDirsTestDir, "lib");
  if (!fs.existsSync(libDir)) {
    fs.mkdirSync(libDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(libDir, "helper.js"),
    "function helper() { return true; }",
  );

  // Создадим директорию с утилитами
  const utilsDir = path.join(excludeDirsTestDir, "utils");
  if (!fs.existsSync(utilsDir)) {
    fs.mkdirSync(utilsDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(utilsDir, "formatter.js"),
    'function format() { return "formatted"; }',
  );

  // Создадим директорию с документацией
  const docsDir = path.join(excludeDirsTestDir, "docs");
  if (!fs.existsSync(docsDir)) {
    fs.mkdirSync(docsDir, { recursive: true });
  }
  fs.writeFileSync(path.join(docsDir, "README.md"), "# Documentation");
});

describe("ttxt CLI exclude-dirs tests", () => {
  // Тест для проверки исключения одной директории
  it("should exclude single directory with --exclude-dirs flag", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --no-filters --exclude-dirs lib ${excludeDirsTestDir}`
    );

    // Должен включать основные файлы и файлы из неисключенных директорий
    expect(stdout).toContain("==== File: main.js ====");
    expect(stdout).toContain("==== File: config.json ====");
    expect(stdout).toContain("==== File: utils/formatter.js ====");
    expect(stdout).toContain("==== File: docs/README.md ====");

    // Не должен включать файлы из исключенной директории
    expect(stdout).not.toContain("==== File: lib/helper.js ====");
  });

  // Тест для проверки исключения нескольких директорий
  it("should exclude multiple directories with --exclude-dirs flag", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --no-filters --exclude-dirs lib,docs ${excludeDirsTestDir}`
    );

    // Должен включать основные файлы и файлы из неисключенных директорий
    expect(stdout).toContain("==== File: main.js ====");
    expect(stdout).toContain("==== File: config.json ====");
    expect(stdout).toContain("==== File: utils/formatter.js ====");

    // Не должен включать файлы из исключенных директорий
    expect(stdout).not.toContain("==== File: lib/helper.js ====");
    expect(stdout).not.toContain("==== File: docs/README.md ====");
  });

  // Тест для проверки исключения директорий с одинаковым именем на разных уровнях
  it("should exclude all directories with the same name at different levels", async () => {
    // Создаём вложенную папку lib внутри utils, если её нет
    const nestedLibDir = path.join(excludeDirsTestDir, "utils", "lib");
    if (!fs.existsSync(nestedLibDir)) {
      fs.mkdirSync(nestedLibDir, { recursive: true });
    }
    fs.writeFileSync(
      path.join(nestedLibDir, "nested-helper.js"),
      "function nestedHelper() { return false; }"
    );

    const { stdout } = await execPromise(
      `node dist/index.js --no-filters --exclude-dirs lib ${excludeDirsTestDir}`
    );

    // Должен включать основные файлы и файлы из неисключенных директорий
    expect(stdout).toContain("==== File: main.js ====");
    expect(stdout).toContain("==== File: config.json ====");
    expect(stdout).toContain("==== File: utils/formatter.js ====");
    expect(stdout).toContain("==== File: docs/README.md ====");

    // Не должен включать файлы из всех директорий с именем lib
    expect(stdout).not.toContain("==== File: lib/helper.js ====");
    expect(stdout).not.toContain("==== File: utils/lib/nested-helper.js ====");
  });
});
