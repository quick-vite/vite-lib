import { type UserConfig as ViteUserConfig, type UserConfigFnPromise as ViteUserConfigFnPromise, ConfigEnv, defineConfig, normalizePath } from 'vite'

import dts from 'vite-plugin-dts';
import path from 'node:path';

import { fixPackageJsonExportsPlugin } from './plugins/plugin.packageJson.mts'
 
type AdditionalConfig = {
    /** Defaults to true */
    fixPackageJson?: boolean,
    entries: Record<string, string>,
    srcRoot?: string,
}

const appendConfig = async (userConfig: UserConfig & AdditionalConfig, _env: ConfigEnv) => {

    const fixPackageJson = userConfig.fixPackageJson ?? true;
    const sourceRoot = userConfig.srcRoot ?? './src/';

    const possibleJsonDir =
        process.env.PNPM_SCRIPT_SRC_DIR ??
        process.cwd();
    const packageJsonPath = path.resolve(possibleJsonDir, "package.json");
    const absoluteSourceRoot = normalizePath(path.resolve(possibleJsonDir, sourceRoot));

    const entry = Object.fromEntries(Object.entries(userConfig.entries)
        .map(([key, value]) => {
            if (key === ".") return [path.basename(value, path.extname(value)), value]
            return [key.replace("./", ''), value]
        })
    );

    let writtenDts: (files: string[]) => void = () => { }
    const declarationFiles = new Promise<string[]>(res => {
        writtenDts = res;
    })
    const typeDefinitionPlugin = dts({
        tsconfigPath: "./tsconfig.json",
        // This doesn't seem to work when the entries have the same filename
        rollupTypes: false,
        afterBuild(emittedFiles) {
            writtenDts(Array.from(emittedFiles.keys()))
        },
        include: [
            path.join('./', sourceRoot, '/**')
        ],
        exclude: [
            'vite.config.*',
            'vitest.config.*'
        ]
    });

    return Object.assign(userConfig, {
        appType: 'custom',
        resolve: {
            preserveSymlinks: true,
        },
        plugins: [
            typeDefinitionPlugin,
            ...userConfig.plugins ?? [],
            fixPackageJson ? fixPackageJsonExportsPlugin(userConfig.entries, packageJsonPath, declarationFiles, absoluteSourceRoot) : undefined
        ],
        esbuild: {
            minifyIdentifiers: false,
            keepNames: true,
            treeShaking: true,
            legalComments: 'inline',
            minifySyntax: true,
            platform: 'neutral',
            sourcemap: 'both',
            define: {
                'import.meta': 'import.meta'
            },
            minifyWhitespace: false
        },
        build: {
            target: 'esnext',
            ssr: true,
            sourcemap: 'inline',
            minify: 'esbuild',
            commonjsOptions: {
                sourceMap: true,
                transformMixedEsModules: true,
            },
            rollupOptions: {
                treeshake: true,
                shimMissingExports: true,
                makeAbsoluteExternalsRelative: true,
                output: {
                    esModule: true,
                    compact: false,
                    dynamicImportInCjs: true,
                    inlineDynamicImports: false,
                    interop: 'compat',
                    minifyInternalExports: false,
                    manualChunks: (id, _meta) => {
                        if (Object.values(entry).includes(id)) return null;
                        return path.basename(id);
                    }
                },
                external: (source, _importer, _isResolved) => {
                    if (Object.values(entry).includes(source)) return false;
                    if (source.includes('node_modules')) return true;
                    return false;
                }
            },
            lib: {
                formats: ['es', 'cjs'],
                entry
            }
        }
    } as ViteUserConfig)
}

/** @inheritdoc ViteUserConfig */
type UserConfig = AdditionalConfig & Omit<ViteUserConfig, 'appType' | 'build'>
/** @inheritdoc ViteUserConfig */
type UserConfigFnObject = (env: ConfigEnv) => UserConfig
/** @inheritdoc ViteUserConfig */
type UserConfigFnPromise = (env: ConfigEnv) => Promise<UserConfig>
/** @inheritdoc ViteUserConfig */
type UserConfigFn = (env: ConfigEnv) => UserConfig | Promise<UserConfig>;
/** @inheritdoc ViteUserConfig */
type UserConfigExport = UserConfig | Promise<UserConfig> | UserConfigFnObject | UserConfigFnPromise | UserConfigFn;

/**
 * Create a pre-configured {@link ViteUserConfig vite configuration} for Libraries.
 */
export function libConfig(config: UserConfig): ViteUserConfigFnPromise;
export function libConfig(config: Promise<UserConfig>): ViteUserConfigFnPromise;
export function libConfig(config: UserConfigFnObject): ViteUserConfigFnPromise;
export function libConfig(config: UserConfigFnPromise): ViteUserConfigFnPromise;
export function libConfig(config: UserConfigFn): ViteUserConfigFnPromise;
export function libConfig(config: UserConfigExport): ViteUserConfigFnPromise;
export function libConfig(config: UserConfigExport) {

    if (typeof config === 'function') {
        return defineConfig(async (env) => {
            const userConfig = await config(env) as UserConfig;
            return await appendConfig(userConfig, env)
        })

    }
    return defineConfig(async env =>
        await appendConfig(await config, env)
    )
}