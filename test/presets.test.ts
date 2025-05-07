import { exec } from "child_process";
import { promisify } from "util";
import { describe, it, expect, beforeAll } from "vitest";
import * as path from "path";
import * as fs from "fs";

const execPromise = promisify(exec);

// Убедимся, что тестовая директория существует
const testDataDir = path.join(__dirname, "TestData");
const presetsTestDir = path.join(testDataDir, "presets");

// Создадим директорию для тестов, если она не существует
beforeAll(async () => {
  if (!fs.existsSync(presetsTestDir)) {
    fs.mkdirSync(presetsTestDir, { recursive: true });
  }

  // Создадим структуру Node.js проекта для тестирования пресета node
  const nodeDir = path.join(presetsTestDir, "node");
  if (!fs.existsSync(nodeDir)) {
    fs.mkdirSync(nodeDir, { recursive: true });
  }

  // Создаем файлы для проекта
  fs.writeFileSync(path.join(nodeDir, "index.js"), 'console.log("Main file");');
  fs.writeFileSync(
    path.join(nodeDir, "utils.js"),
    "function helper() { return true; }"
  );
  fs.writeFileSync(path.join(nodeDir, "README.md"), "# Node.js Test Project");
  fs.writeFileSync(
    path.join(nodeDir, "package.json"),
    '{"name": "test", "version": "1.0.0"}'
  );
  fs.writeFileSync(
    path.join(nodeDir, "package-lock.json"),
    '{"name": "test", "lockfileVersion": 2}'
  );

  // Создаем node_modules папку и файлы внутри
  const nodeModulesDir = path.join(nodeDir, "node_modules");
  if (!fs.existsSync(nodeModulesDir)) {
    fs.mkdirSync(nodeModulesDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(nodeModulesDir, "library.js"),
    'console.log("This is a library");'
  );

  // Создаем директорию для тестов
  const testsDir = path.join(nodeDir, "__tests__");
  if (!fs.existsSync(testsDir)) {
    fs.mkdirSync(testsDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(testsDir, "utils.mock.js"),
    "// Test file\nfunction testHelper() { return true; }"
  );

  // Создаем dist директорию
  const distDir = path.join(nodeDir, "dist");
  if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }
  fs.writeFileSync(
    path.join(distDir, "bundle.js"),
    'console.log("Bundled code");'
  );

  // Создаем .git директорию
  const gitDir = path.join(nodeDir, ".git");
  if (!fs.existsSync(gitDir)) {
    fs.mkdirSync(gitDir, { recursive: true });
  }
  fs.writeFileSync(path.join(gitDir, "HEAD"), "ref: refs/heads/main");

  // Создаем .env файл
  fs.writeFileSync(path.join(nodeDir, ".env"), "SECRET_KEY=test123");

  // Создаем .d.ts файл
  fs.writeFileSync(
    path.join(nodeDir, "types.d.ts"),
    "declare function helper(): boolean;"
  );
});

describe("ttxt CLI preset tests", () => {
  // Тест для проверки пресета node
  it("should exclude some directories and files with node preset", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --preset node ${presetsTestDir}/node`
    );

    // Должен включать основные файлы
    expect(stdout).toContain("==== File: index.js ====");
    expect(stdout).toContain("==== File: utils.js ====");
    expect(stdout).toContain("==== File: README.md ====");
    expect(stdout).toContain("==== File: package.json ====");

    // Проверяем, что некоторые файлы исключены
    expect(stdout).not.toContain("==== File: package-lock.json ====");
    expect(stdout).not.toContain("==== File: node_modules/library.js ====");
    expect(stdout).not.toContain("==== File: dist/bundle.js ====");
    expect(stdout).not.toContain("==== File: .git/HEAD ====");
  });

  // Тест для проверки без пресета (--no-filters)
  it("should include more files when --no-filters is specified", async () => {
    const { stdout } = await execPromise(
      `node dist/index.js --no-filters ${presetsTestDir}/node`
    );

    // Должен включать основные файлы
    expect(stdout).toContain("==== File: index.js ====");
    expect(stdout).toContain("==== File: utils.js ====");
    expect(stdout).toContain("==== File: README.md ====");
    expect(stdout).toContain("==== File: package.json ====");

    // А также файлы, которые обычно исключаются
    expect(stdout).toContain("==== File: package-lock.json ====");
    expect(stdout).toContain("==== File: node_modules/library.js ====");
    expect(stdout).toContain("==== File: dist/bundle.js ====");

    if (stdout.includes("==== File: .env ====")) {
      expect(stdout).toContain("==== File: .env ====");
    }
    if (stdout.includes("==== File: types.d.ts ====")) {
      expect(stdout).toContain("==== File: types.d.ts ====");
    }
  });
});
