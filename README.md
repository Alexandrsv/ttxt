# ttxt

[Русская документация](https://github.com/Alexandrsv/ttxt/blob/HEAD/README.ru.md)

Merge selected project files into a single text document or print a filtered file tree.

## Installation

```bash
npm install -g ttxt
```

## Usage

```bash
ttxt -i
ttxt -i --lang ru
ttxt -i --lang en
ttxt ./src --preset node,python -e ts,tsx,py -x generated,src/vendor -o ttxt.txt
ttxt ./src --tree
```

In the interactive menu, press Enter to export with the settings on screen.
The menu language follows your system locale. Use `--lang ru` or `--lang en` to override it.

Press Space to toggle presets. Selecting multiple presets combines their exclusions and default extensions.
In the extension field, enter a comma-separated list, `*` to accept any extension, or `default` to restore the defaults.
Use the separate folder exclusion option to skip additional directories.

Interactive mode saves to `ttxt.txt` in your current working directory by default.
An existing output file is excluded from the scan and overwritten.
Enter `-` in the output field to write to stdout.

| Option | Description |
| --- | --- |
| `[path]` | File or directory to scan. Defaults to the current directory |
| `-i, --interactive` | Open the settings menu |
| `--lang <language>` | Menu language. Accepts `ru` or `en` |
| `-e, --ext <extensions>` | Set a comma-separated list of extensions |
| `--preset <presets>` | Select one or more of `node`, `next`, and `python`. Use `--preset node,python` or `--preset node --preset python`. Use `none` to clear the selection. Defaults to `node` |
| `--no-filters` | Disable preset exclusions |
| `-x, --exclude-dirs <directories>` | Exclude directories by name or by path relative to the scanned directory |
| `--no-recursive` | Skip subdirectories |
| `-t, --tree` | Print the file tree |
| `-o, --output <file>` | Write to a file. Use `-` for stdout, the default in non-interactive mode |
| `--include-all-files` | Ignore extension filters. Tree mode also lists binary files |
| `-V, --version` | Show the version |
| `-h, --help` | Show help |
