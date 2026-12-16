import PreloadUtils from "./preloadUtils"
import { injectSnippetClass } from "../features/snippets/snippetsUtils"

// Beautiful Lyrics' Marketplace script is only a loader: it fetches the real extension from its own server and adds
// that version's stylesheet (…/beautiful-lyrics@<version>.css) once it loads. Wait for the stylesheet rather than the
// loader, so Nord's Beautiful Lyrics mode only turns on when the extension is actually running. The loader retries
// every second until its server answers, so keep watching for a while.
const BEAUTIFUL_LYRICS_STYLESHEET = 'link[rel="stylesheet"][href*="beautiful-lyrics"]'

export default async function preload() {
    window.Nord = window.Nord ?? {}
    window.Nord.shared = window.Nord.shared ?? {}
    window.Nord.shared.extensionList = window.Nord.shared.extensionList ?? {}

    // installed extensions
    window.Nord.shared.extensionList.beautifulLyrics = false
    PreloadUtils.onElement(
        BEAUTIFUL_LYRICS_STYLESHEET,
        () => {
            window.Nord.shared.extensionList.beautifulLyrics = true
            injectSnippetClass("beautifulLyrics")
            window.dispatchEvent(new Event("nord:beautifulLyrics"))
        },
        5 * 60 * 1000
    )
}
