import chroma from "chroma-js"

import Shared from "../../../shared/shared"
import State from "../../../state/state"
import LocalStorage from "../../../localStorage/localStorage"
import Utils from "../../../utils/utils"
import ColorScheme from "../colorScheme"

const DynamicColors = (() => {
    // force: recompute even though the page/song image is unchanged (the user just picked Dynamic or a new mode)
    async function inject(force = false) {
        if (Shared.SpicetifyConfig.color_scheme === "Dynamic" && State.app.image && (force || State.app.shouldChangeProp)) {
            let colorPalette = await createDynamicColors()
            // the colour lookup failed: keep the current colours rather than wiping the scheme
            if (!colorPalette) return
            State.app.dynamicColorPalette = colorPalette
            updateDynamicColors(colorPalette)
        }
    }

    async function createDynamicColors() {
        try {
            let mainColors, colorMode, formatedImage, colorPalette
            let rawImage = State.app.image.split("/") // bug

            if (State.app.image.includes("mosaic.scdn.co")) {
                formatedImage = `spotify:mosaic:${rawImage
                    .pop()
                    .match(/.{1,40}/g)
                    .join(":")}`
            } else {
                if (1 < rawImage.length) {
                    formatedImage = `spotify:image:${rawImage.pop()}`
                } else {
                    formatedImage = rawImage.pop()
                }
            }

            if (State.app.islocal) {
                colorMode = "average"
            } else {
                colorMode = LocalStorage.config.dynamicColorMode
            }

            switch (colorMode) {
                case "atmos":
                    mainColors = await fetchDynamicColor(formatedImage)
                    if (!mainColors) return
                    colorPalette = singleColorToPalette(mainColors.dark)
                    break
                case "average":
                    let image = new Image()
                    image.src = formatedImage
                    colorPalette = await new Promise((resolve) => {
                        image.onload = () => {
                            let { R, G, B } = getAverageColor(image, 4)
                            let palette = singleColorToPalette(`rgb(${R},${G},${B})`)
                            resolve(palette)
                        }
                        // an image that never loads would otherwise leave the colours unchanged forever
                        image.onerror = () => resolve(null)
                    })
                    if (!colorPalette) {
                        mainColors = await fetchDynamicColor(formatedImage)
                        if (!mainColors) return
                        colorPalette = singleColorToPalette(mainColors.dark)
                    }
                    break
                case "DARK_VIBRANT":
                case "LIGHT_VIBRANT":
                    mainColors = await fetchVibrantColors(formatedImage)
                    if (!mainColors) return
                    colorPalette = singleColorToPalette(mainColors[LocalStorage.config.dynamicColorMode])
                    break
            }

            return colorPalette
        } catch (err) {
            console.error(`Nord:unexpected: Can't create dynamic colors > from: \`createDynamicColors()\` > error: ${err}`)
        }
    }

    function getAverageColor(imageElement, ratio) {
        let canvas = document.createElement("canvas")

        let height = (canvas.height = imageElement.naturalHeight)
        let width = (canvas.width = imageElement.naturalHeight)

        let context = canvas.getContext("2d")
        context.drawImage(imageElement, 0, 0, width, height)

        let data, length
        let i = -4
        let count = 0

        try {
            data = context.getImageData(0, 0, width, height)
            length = data.data.length
        } catch (err) {
            return {
                R: 0,
                G: 0,
                B: 0,
            }
        }
        let R, G, B
        R = G = B = 0

        while ((i += ratio * 4) < length) {
            ++count

            R += data.data[i]
            G += data.data[i + 1]
            B += data.data[i + 2]
        }

        R = ~~(R / count)
        G = ~~(G / count)
        B = ~~(B / count)

        /* eslint-disable object-shorthand */
        return {
            R,
            G,
            B,
        }
        /* eslint-enable object-shorthand */
    }

    async function fetchDynamicColor(dynamicImageUri) {
        try {
            // the old pathfinder URL and its query hash no longer work, so use the query Spotify ships with the client
            let rawData = await Spicetify.GraphQL.Request(Spicetify.GraphQL.Definitions.fetchExtractedColors, { imageUris: [dynamicImageUri] })

            let extractedColors = rawData.data.extractedColors[0]
            return { dark: extractedColors.colorDark.hex, light: extractedColors.colorLight.hex, raw: extractedColors.colorRaw.hex }
        } catch (err) {
            console.error(
                `Nord:unexpected: can't fetch dynamic color from Spotify API (atmosphere mode) > from: \`fetchDynamicColor()\` > error: ${err}`
            )
        }
    }

    // Spotify blocked the endpoint behind Spicetify.colorExtractor (spicetify/cli#3573), and the colours Spotify still
    // extracts have no vibrant preset, so pick the vibrant colours from the cover ourselves. Falls back to Spotify's
    // extracted colours if the cover can't be read.
    async function fetchVibrantColors(dynamicImageUri) {
        const vibrantColors = await pickVibrantColors(dynamicImageUri)
        if (vibrantColors) return vibrantColors

        const extractedColors = await fetchDynamicColor(dynamicImageUri)
        if (!extractedColors) return null
        return { DARK_VIBRANT: extractedColors.dark, LIGHT_VIBRANT: extractedColors.light }
    }

    function loadImage(src) {
        return new Promise((resolve) => {
            const image = new Image()
            image.onload = () => resolve(image)
            image.onerror = () => resolve(null)
            image.src = src
        })
    }

    // The usual vibrant-swatch scoring (as in Android's Palette / node-vibrant): group the cover's pixels into colours,
    // then prefer saturated colours close to the target lightness that cover a fair part of the image.
    const VIBRANT_TARGETS = {
        DARK_VIBRANT: { lightness: 0.26, minLightness: 0, maxLightness: 0.45 },
        LIGHT_VIBRANT: { lightness: 0.74, minLightness: 0.55, maxLightness: 1 },
    }

    async function pickVibrantColors(src) {
        const image = await loadImage(src)
        if (!image) return null

        const size = 64
        const canvas = document.createElement("canvas")
        canvas.width = canvas.height = size
        const context = canvas.getContext("2d")
        context.drawImage(image, 0, 0, size, size)

        let pixels
        try {
            pixels = context.getImageData(0, 0, size, size).data
        } catch (err) {
            return null // the image is cross-origin and the canvas can't be read
        }

        // 5 bits per channel; each bucket keeps a running sum so its colour is the average of its pixels
        const buckets = new Map()
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 125) continue
            const key = ((pixels[i] >> 3) << 10) | ((pixels[i + 1] >> 3) << 5) | (pixels[i + 2] >> 3)
            const bucket = buckets.get(key) || buckets.set(key, { r: 0, g: 0, b: 0, count: 0 }).get(key)
            bucket.r += pixels[i]
            bucket.g += pixels[i + 1]
            bucket.b += pixels[i + 2]
            bucket.count++
        }
        if (!buckets.size) return null

        const swatches = [...buckets.values()].map(({ r, g, b, count }) => {
            const color = chroma(r / count, g / count, b / count)
            const [, saturation, lightness] = color.hsl()
            return { color: color, saturation: saturation || 0, lightness: lightness, count: count }
        })
        const maxCount = Math.max(...swatches.map((swatch) => swatch.count))

        const result = {}
        for (const [preset, target] of Object.entries(VIBRANT_TARGETS)) {
            let best = null
            let bestScore = -Infinity
            for (const swatch of swatches) {
                if (swatch.saturation < 0.35 || swatch.lightness < target.minLightness || swatch.lightness > target.maxLightness) continue
                const score =
                    3 * (1 - Math.abs(swatch.saturation - 1)) +
                    6.5 * (1 - Math.abs(swatch.lightness - target.lightness)) +
                    0.5 * (swatch.count / maxCount)
                if (score > bestScore) {
                    bestScore = score
                    best = swatch
                }
            }
            if (!best) {
                // no colour in range (e.g. a near-greyscale cover): take the most colourful one at the target lightness
                const colourful = swatches.reduce((a, b) => (b.saturation * b.count > a.saturation * a.count ? b : a))
                result[preset] = colourful.color.set("hsl.l", target.lightness).hex()
            } else {
                result[preset] = best.color.hex()
            }
        }
        return result
    }

    function singleColorToPalette(mainColor) {
        let mixingColor = "#2A2A2A"
        let mixedMainColor = chroma.mix(mainColor, mixingColor, 0.57, "rgb")

        let colorPalette = {
            Name: "Dynamic",
            notificationError: "#A9555E",
            playbackBar: "#DEDEDE",
            selectedRow: "#DEDEDE",
            customSuccess: "#76BA99",
        }

        colorPalette.main = colorPalette.player = colorPalette.card = mixedMainColor.hex()
        colorPalette.customMainSoftSecondary = colorPalette.notification = colorPalette.tabActive = mixedMainColor.brighten(0.23).hex()
        colorPalette.customMainSecondary = mixedMainColor.brighten(0.38).hex()
        colorPalette.sidebar = chroma.mix(mainColor, "#1F1F1F", 0.6, "rgb").hex()
        colorPalette.button = mixedMainColor.brighten(1.5).hex()
        colorPalette.buttonActive = mixedMainColor.brighten(1.8).hex()
        colorPalette.buttonDisabled = colorPalette.misc = mixedMainColor.brighten(0.6).hex()
        colorPalette.shadow = chroma.mix(mixedMainColor, "#000000", 0.95).hex()
        colorPalette.text = colorPalette.subtext = mixedMainColor.brighten(2.3).hex()
        colorPalette.customSubdued = mixedMainColor.brighten(1.6).hex()
        colorPalette.customLinkHover = mixedMainColor.brighten(3).hex()
        colorPalette.customSelectedButton = colorPalette.customHighlight = mixedMainColor.brighten(1).hex()

        return colorPalette
    }

    function updateDynamicColors(colorPalette) {
        Utils.dom.removeInjectedElement("Dynamic")
        Utils.dom.injectCSS(ColorScheme.create(colorPalette), "Dynamic")
    }

    return {
        inject: inject,
    }
})()

export default DynamicColors
