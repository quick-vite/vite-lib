import { libConfig } from "./src/vite-lib.mts";

export default libConfig({
    entries: {
        ".": "src/_module.mts",
        "./lib": "src/folder/_module2.mts"
    }
})