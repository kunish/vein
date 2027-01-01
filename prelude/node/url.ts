export const URL = globalThis.URL, URLSearchParams = globalThis.URLSearchParams
export const fileURLToPath = (u: any) => { const x = typeof u === "string" ? new URL(u) : u; if (x.protocol !== "file:") throw %%coded(new TypeError("The URL must be of scheme file"), "ERR_INVALID_URL_SCHEME"); return decodeURIComponent(x.pathname) }
export const pathToFileURL = (p: string) => new URL("file://" + encodeURI(p[0] === "/" ? p : %%cwd() + "/" + p).replaceAll("?", "%3F").replaceAll("#", "%23"))
export default { URL, URLSearchParams, fileURLToPath, pathToFileURL }
