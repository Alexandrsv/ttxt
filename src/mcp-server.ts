#!/usr/bin/env node
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListToolsRequestSchema,
  CallToolRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { glob } from "glob"; // ← именованный экспорт glob :contentReference[oaicite:6]{index=6}
import * as fs from "fs/promises";
import * as path from "path";

// Читаем package.json для получения версии
const packageJsonPath = new URL("../package.json", import.meta.url);
const packageJson = JSON.parse(await fs.readFile(packageJsonPath, "utf-8"));

/**
 * Создает и запускает MCP сервер для проекта
 */
async function run() {
  // Используем текущий рабочий каталог
  const projectDir = process.cwd();

  console.log(`Starting TTXT MCP Server for path: ${projectDir}`);

  // Настраиваем сервер с подробными метаданными
  const server = new Server(
    {
      name: "TTXT - Text Tree Extractor",
      version: packageJson.version,
      description:
        "MCP сервер для анализа проектов и аггрегации кода. Позволяет извлекать, объединять и визуализировать структуру всех текстовых файлов проекта. Идеально подходит для анализа кодовой базы, создания документации и обучения языковых моделей на основе кода проекта.",
    },
    { capabilities: { resources: {}, tools: {} } }
  );

  // 1) Список ресурсов — файлы по паттерну
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    // По умолчанию используем стандартный набор расширений
    const extensions =
      "ts,js,tsx,jsx,json,md,prisma,html,css,scss,less,vue,svelte,php,py,rb,go,rs,java,c,cpp,h,hpp";

    // Если указано конкретное значение для ttxt, можно использовать его как часть паттерна
    const pattern = `${projectDir.replace(/\\/g, "/")}/**/*.{${extensions}}`;
    const files: string[] = await glob(pattern, { nodir: true });

    return {
      resources: files.map((f) => ({
        uri: `file://${path.relative(projectDir, f)}`,
        mimeType: "text/plain",
        name: path.relative(projectDir, f),
      })),
    };
  });

  // 2) Чтение ресурса — содержимое одного файла
  server.setRequestHandler(ReadResourceRequestSchema, async ({ params }) => {
    const rel = params.uri.replace(/^file:\/\//, "");
    const full = path.join(projectDir, rel);
    const text = await fs.readFile(full, "utf-8");
    return {
      contents: [
        {
          uri: params.uri,
          mimeType: "text/plain",
          text,
        },
      ],
    };
  });

  // 3) Инструменты — объявляем "aggregate"
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "aggregate",
        description: "Merge all project files into one text document",
        inputSchema: { type: "object", properties: {} },
      },
    ],
  }));

  // 4) Вызов инструмента — склеиваем всё в один текст
  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    if (req.params.name !== "aggregate") {
      throw new Error(`Unknown tool ${req.params.name}`);
    }

    // Стандартный набор расширений
    const extensions =
      "ts,js,tsx,jsx,json,md,prisma,html,css,scss,less,vue,svelte,php,py,rb,go,rs,java,c,cpp,h,hpp";
    const pattern = `${projectDir.replace(/\\/g, "/")}/**/*.{${extensions}}`;
    const files: string[] = await glob(pattern, { nodir: true });

    let combined = "";
    for (const f of files.sort()) {
      const rel = path.relative(projectDir, f);
      const content = await fs.readFile(f, "utf-8");
      combined += `\n==== File: ${rel} ====\n${content}\n`;
    }
    return {
      content: [{ type: "text", text: combined }],
      isError: false,
    };
  });

  // Подключаем сервер к стандартному вводу/выводу
  console.log(`MCP server is ready and waiting for requests...`);
  const transport = new StdioServerTransport();
  await server.connect(transport);

  return server;
}

export { run };

// Запуск только если файл вызывается напрямую
if (import.meta.url === `file://${process.argv[1]}`) {
  run().catch((err) => {
    console.error(`MCP server error: ${err.message}`);
    process.exit(1);
  });
}
