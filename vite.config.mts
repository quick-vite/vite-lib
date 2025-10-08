import { libConfig } from "./src/vite-lib.mts";

export default libConfig({
    entries: {
        ".": "src/_module.mts"
    }
})