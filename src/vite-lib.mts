import { type UserConfig as ViteUserConfig, type UserConfigFnPromise as ViteUserConfigFnPromise, ConfigEnv, defineConfig } from 'vite'

import dts from 'vite-plugin-dts';
import path from 'node:path';

type AdditionalConfig = {
    entries: Record<string, string>
}

// const possibleJsonDir = [
//         process.env.PNPM_SCRIPT_SRC_DIR,
//         process.cwd()
//     ]

//     const packageJsonPath = path.resolve(parentDirName, "package.json");
//     const packageJsonRaw = await readFile(packageJsonPath, { encoding: 'utf-8' });
//     const _packageJson = JSON.parse(packageJsonRaw);

const appendConfig = async (userConfig: UserConfig & AdditionalConfig, env: ConfigEnv) => {




    // const manualChunks = [
    //     ...Object.fromEntries(packageJson.dependencies).map(([dependency, _version]: [string, string]) => dependency)[0]
    // ]

    const entry = Object.fromEntries(Object.entries(userConfig.entries)
        .map(([key, value]) => {
            if (key === ".") return ["default", value]
            return [key, value]
        })
    );
    const typeDefinitionPlugin = dts({
        tsconfigPath: "./tsconfig.json",
        // This doesn't seem to work when the entries have the same filename
        rollupTypes: false,
        include: [
            './src/**'
        ],
        exclude: [
            'vite.config.*',
            'vitest.config.*'
        ]
    });

    return Object.assign(userConfig, {
        appType: 'custom',
        define: {
            // This is so we can use the import.meta stuff from library context
            'import_meta': 'import.meta',
        },
        resolve: {
            preserveSymlinks: true,
        },
        plugins: [
            typeDefinitionPlugin,
            ...userConfig.plugins ?? [],
        ],
        esbuild: {
            minifyIdentifiers: env.command === 'build',
            keepNames: env.command !== 'build',
            treeShaking: true
        },
        build: {
            target: 'esnext',
            ssr: true,
            sourcemap: true,
            rollupOptions: {
                treeshake: true,
                output: {
                    esModule: true,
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
        return defineConfig(async (...c) => {
            const userConfig = await config(...c) as UserConfig;
            const env = c[0];
            console.log('userConfig', userConfig)
            console.log('env', env)
            return await appendConfig(userConfig, env)
        })

    }
    return defineConfig(async env =>
        await appendConfig(await config, env)
    )
}