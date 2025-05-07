# Тестирование ttxt CLI

Этот каталог содержит тесты для утилиты командной строки `ttxt`, написанные с использованием фреймворка `vitest`.

Основная идея тестирования заключается в проверке работоспособности `ttxt` при вызове из командной строки, имитируя действия пользователя. Для этого используется модуль `child_process` Node.js для выполнения команды `node dist/index.js` с различными параметрами и путями к тестовым данным.

Тесты разделены на несколько файлов:

- `general.test.ts`: Содержит общие тесты для `ttxt CLI`, проверяющие работу с базовыми флагами (`-h`, `-t`, `-e`, `--no-recursive`, `--no-filters`, `--include-all-files`, `--exclude-dirs`) без явного указания пресета.
- `node.test.ts`: Содержит тесты, специфичные для пресета `node`. Проверяется обработка файлов в папке `test/TestData/node` с явным указанием `--preset node` и в комбинации с другими флагами.
- `python.test.ts`: Содержит тесты, специфичные для пресета `python`. Проверяется обработка файлов в папке `test/TestData/python` с явным указанием `--preset python` и в комбинации с другими флагами.

Тестовые данные для пресетов находятся в подпапках `test/TestData/node` и `test/TestData/python`. Эти данные включают файлы различных типов и подпапки для проверки рекурсивной обработки и исключений.

## Особенности исключения файлов и директорий

В последней версии добавлена поддержка шаблонов для исключения директорий с использованием регулярных выражений. Теперь в параметре `excludeDirs` можно указывать как точные имена папок, так и регулярные выражения:

```typescript
const options: FileFilterOptions = {
  extensions: [".js", ".ts"],
  excludeDirs: [
    "node_modules", // Точное совпадение
    /\/generated\//, // Регулярное выражение - папки содержащие 'generated'
    /^_/, // Регулярное выражение - папки начинающиеся с '_'
  ],
  excludeFiles: [
    "package-lock.json", // Точное совпадение
    /\.test\./, // Регулярное выражение - файлы содержащие '.test.'
  ],
  recursive: true,
};
```

Каждый тест (`it` блок) выполняет команду `ttxt` с определенным набором параметров и затем проверяет стандартный вывод (`stdout`) на наличие ожидаемого содержимого или его отсутствие с помощью утверждений `expect` из `vitest`.

Примеры тестовых вызовов:

```typescript
import { exec } from "child_process";
import { promisify } from "util";
import { describe, it, expect } from "vitest";

const execPromise = promisify(exec);

describe("ttxt CLI general tests", () => {
  it("should list files in test/TestData/node", async () => {
    const { stdout } = await execPromise(
      "node dist/index.js test/TestData/node"
    );
    expect(stdout).toContain("script.py");
    expect(stdout).toContain("test.js");
    expect(stdout).toContain("subdir/another.js");
  });

  it("should filter files by extension with -e flag", async () => {
    const { stdout } = await execPromise(
      "node dist/index.js -e .js test/TestData/node"
    );
    expect(stdout).toContain("==== File: test.js ====");
    expect(stdout).toContain("console.log('hello node');");
    expect(stdout).not.toContain("==== File: script.py ====");
  });
});

describe("ttxt CLI with node preset", () => {
  it("should process .js file in test/TestData/node with --preset node", async () => {
    const { stdout } = await execPromise(
      "node dist/index.js --preset node test/TestData/node"
    );
    expect(stdout).toContain("==== File: test.js ====");
    expect(stdout).toContain("console.log('hello node');");
  });
});

describe("ttxt CLI with python preset", () => {
  it("should process .py file in test/TestData/python with --preset python", async () => {
    const { stdout } = await execPromise(
      "node dist/index.js --preset python test/TestData/python"
    );
    expect(stdout).toContain("==== File: test.py ====");
    expect(stdout).toContain("print('hello python')");
  });
});
```

Эти тесты обеспечивают проверку различных сценариев использования `ttxt` и комбинаций его параметров, гарантируя корректную работу утилиты.
