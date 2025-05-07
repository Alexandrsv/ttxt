import { exec } from "child_process";
import { promisify } from "util";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import * as path from "path";
import * as fs from "fs";

const execPromise = promisify(exec);

// Убедимся, что тестовая директория существует
const testDataDir = path.join(__dirname, "TestData");
const outputTestDir = path.join(testDataDir, "output");
const outputFile = path.join(outputTestDir, "result.txt");

// Создадим директорию для тестов, если она не существует
beforeAll(async () => {
  if (!fs.existsSync(outputTestDir)) {
    fs.mkdirSync(outputTestDir, { recursive: true });
  }

  // Создадим тестовые файлы
  fs.writeFileSync(path.join(outputTestDir, "file1.txt"), "Content of file 1");
  fs.writeFileSync(path.join(outputTestDir, "file2.txt"), "Content of file 2");
  fs.writeFileSync(
    path.join(outputTestDir, "file3.js"),
    'console.log("Hello from JS");',
  );
});

// Удалим выходной файл после тестов
afterAll(() => {
  if (fs.existsSync(outputFile)) {
    fs.unlinkSync(outputFile);
  }
});

describe("ttxt CLI output tests", () => {
  // Тест для проверки вывода в файл
  it("should write output to file with -o flag", async () => {
    // Убедимся, что выходного файла еще нет
    if (fs.existsSync(outputFile)) {
      fs.unlinkSync(outputFile);
    }

    // Запускаем команду с выводом в файл
    await execPromise(
      `node dist/index.js --no-filters -o ${outputFile} ${outputTestDir}`,
    );

    // Проверяем, что файл был создан
    expect(fs.existsSync(outputFile)).toBe(true);

    // Читаем содержимое файла
    const content = fs.readFileSync(outputFile, "utf-8");

    // Проверяем, что в файле есть нужный контент
    expect(content).toContain("==== File: file1.txt ====");
    expect(content).toContain("Content of file 1");
    expect(content).toContain("==== File: file2.txt ====");
    expect(content).toContain("Content of file 2");
    expect(content).toContain("==== File: file3.js ====");
    expect(content).toContain('console.log("Hello from JS")');
  });

  // Тест для проверки вывода дерева файлов в файл
  it("should write tree output to file with -t and -o flags", async () => {
    // Убедимся, что выходного файла еще нет
    if (fs.existsSync(outputFile)) {
      fs.unlinkSync(outputFile);
    }

    // Запускаем команду с выводом дерева в файл
    await execPromise(
      `node dist/index.js --no-filters -t -o ${outputFile} ${outputTestDir}`,
    );

    // Проверяем, что файл был создан
    expect(fs.existsSync(outputFile)).toBe(true);

    // Читаем содержимое файла
    const content = fs.readFileSync(outputFile, "utf-8");

    // Проверяем, что в файле есть структура дерева
    expect(content).toContain("output/");
    expect(content).toContain("file1.txt");
    expect(content).toContain("file2.txt");
    expect(content).toContain("file3.js");

    // Проверяем, что в файле нет содержимого файлов
    expect(content).not.toContain("Content of file 1");
    expect(content).not.toContain("Content of file 2");
    expect(content).not.toContain('console.log("Hello from JS")');
  });
});
