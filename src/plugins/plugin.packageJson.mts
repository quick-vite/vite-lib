import { readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import type { OutputChunk } from "rollup"
import type { Plugin } from "vite"
import { normalizePath } from "vite"

type ImportSpecifier = {
    types: string,
    import: string,
    require: string,
    node: string,
    default: string,
}
type LegacyImportSpecifier = {
    types: string,
    module: string,
    main: string,
    type: 'module'
}

export function fixPackageJsonExportsPlugin(entries: Record<string, string>, packageJsonPath: string, declarationFilesPromise: Promise<string[]>, absoluteSourceRoot: string): Plugin {

    const packageExports = new Map<string, Partial<ImportSpecifier>>()
    const defaultExports: Partial<LegacyImportSpecifier> = { type: 'module' }

    const formatPath = (dir: string, fileName: string) =>
        "./" + normalizePath(path.relative(path.dirname(packageJsonPath), path.join(dir!, fileName)))

    return {
        name: 'vite-plugin-packageJson-autoFix',
        apply: 'build',
        enforce: 'post',
        async writeBundle(
            options,
            bundle
        ) {
            await declarationFilesPromise;
            for (const [exportPath, target] of Object.entries(entries)) {
                const filePath = exportPath.replace('./', '').replace('.', path.basename(target, path.extname(target)));
                const cjsFile = bundle[`${filePath}.cjs`] as OutputChunk;
                const esFile = bundle[`${filePath}.js`] as OutputChunk;
                if (!packageExports.has(exportPath)) packageExports.set(exportPath, {})
                if (cjsFile) {
                    packageExports.get(exportPath)!.require = formatPath(options.dir!, cjsFile.fileName)
                    packageExports.get(exportPath)!.default = formatPath(options.dir!, cjsFile.fileName)
                    if (exportPath === ".") {
                        defaultExports.main = packageExports.get(exportPath)!.require
                    }
                }
                if (esFile) {
                    packageExports.get(exportPath)!.import = formatPath(options.dir!, esFile.fileName)
                    packageExports.get(exportPath)!.node = formatPath(options.dir!, esFile.fileName)
                    const tsPath = esFile.facadeModuleId!
                        .replace(absoluteSourceRoot, options.dir!)
                        .replace('.mts', '.d.mts')
                        .replace('.cts', '.d.cts')
                        .replace('.tsx', '.d.ts')
                        .replace('.ts', '.d.ts')
                    packageExports.get(exportPath)!.types = "./" + normalizePath(path.relative(path.resolve(options.dir!, '../'), tsPath))
                    if (exportPath === ".") {
                        defaultExports.module = packageExports.get(exportPath)!.import
                        defaultExports.types = packageExports.get(exportPath)!.types
                    }
                }
            }
        },
        async closeBundle(_error) {
            console.log('Appending exports to package.json')
            const packageJsonRaw = await readFile(packageJsonPath, { encoding: 'utf-8' });
            const packageJson = {
                ...JSON.parse(packageJsonRaw),
                exports: Object.fromEntries([
                    ...packageExports.entries(),
                    ['./package.json', './package.json']
                ]),
                ...defaultExports
            }
            await writeFile(packageJsonPath, JSON.stringify(packageJson, null, 2))
        },
    }
}