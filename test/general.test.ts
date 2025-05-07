import { exec } from "child_process";
import { promisify } from "util";
import { describe, it, expect, beforeAll } from "vitest";
import * as path from "path";
import * as fs from "fs";

const execPromise = promisify(exec);

// Убедимся, что тестовая директория существует
const testDataDir = path.join(__dirname, "TestData");
const generalTestDir = path.join(testDataDir, "general");

// Создадим директорию для тестов, если она не существует
beforeAll(async () => {
  if (!fs.existsSync(generalTestDir)) {
    fs.mkdirSync(generalTestDir, { recursive: true });
  }

  // Создадим простую структуру файлов для тестирования
  fs.writeFileSync(
    path.join(generalTestDir, "test.js"),
    'console.log("hello world");'
  );
  fs.writeFileSync(
    path.join(generalTestDir, "test.ts"),
    'console.log("typescript");'
  );
  fs.writeFileSync(path.join(generalTestDir, "test.md"), "# Markdown file");
  fs.writeFileSync(path.join(generalTestDir, "test.txt"), "Plain text file");

  // Создадим поддиректорию с файлами
  const subDir = path.join(generalTestDir, "subdir");
  if (!fs.existsSync(subDir)) {
    fs.mkdirSync(subDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(subDir, "subfile.js"),
    'console.log("in subdirectory");'
  );
  fs.writeFileSync(
    path.join(subDir, "subfile.ts"),
    'console.log("ts in subdirectory");'
  );
});

describe("ttxt CLI general tests", () => {
  // Тест для проверки помощи
  it("should display help with -h flag", async () => {
    const { stdout } = await execPromise("node dist/index.js -h");
    expect(stdout).toContain("Usage");
    expect(stdout).toContain("Options");
    expect(stdout).toContain("-V, --version");
    expect(stdout).toContain("-e, --ext");
  });

  // Тест для версии
  it("should display version with -V flag", async () => {
    const { stdout } = await execPromise("node dist/index.js -V");
    // Проверяем формат версии (например, x.y.z)
    expect(stdout.trim()).toMatch(/^\d+\.\d+\.\d+$/);
  });

  // Базовый тест - чтение файлов без специальных опций
  it("should read all files by default", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --no-filters ${generalTestDir}`
    );

    // Должен включать все файлы
    expect(stdout).toContain("==== File: test.js ====");
    expect(stdout).toContain("==== File: test.ts ====");
    expect(stdout).toContain("==== File: test.md ====");
    expect(stdout).toContain("==== File: test.txt ====");
    expect(stdout).toContain("==== File: subdir/subfile.js ====");
    expect(stdout).toContain("==== File: subdir/subfile.ts ====");
  });

  // Тест для проверки опции --no-recursive
  it("should not include subdirectories with --no-recursive flag", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --no-recursive --no-filters ${generalTestDir}`
    );

    // Должен включать файлы из корневой директории
    expect(stdout).toContain("==== File: test.js ====");
    expect(stdout).toContain("==== File: test.ts ====");
    expect(stdout).toContain("==== File: test.md ====");
    expect(stdout).toContain("==== File: test.txt ====");

    // Не должен включать файлы из поддиректорий
    expect(stdout).not.toContain("==== File: subdir/subfile.js ====");
    expect(stdout).not.toContain("==== File: subdir/subfile.ts ====");
  });

  // Тест для проверки вывода дерева файлов
  it("should display file tree with -t flag", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js -t --no-filters ${generalTestDir}`
    );

    // В выводе должна быть корневая директория
    expect(stdout).toContain("general/");
    // В выводе должна быть поддиректория
    expect(stdout).toContain("subdir/");
    // В выводе должны быть файлы
    expect(stdout).toContain("test.js");
    expect(stdout).toContain("test.ts");
    expect(stdout).toContain("test.md");
    expect(stdout).toContain("test.txt");
    expect(stdout).toContain("subfile.js");
    expect(stdout).toContain("subfile.ts");

    // Не должно быть содержимого файлов
    expect(stdout).not.toContain('console.log("hello world")');
    expect(stdout).not.toContain('console.log("typescript")');
    expect(stdout).not.toContain("# Markdown file");
    expect(stdout).not.toContain("Plain text file");
  });
});
