const PreloadUtils = (() => {
    // calls onFound once an element matching selector exists, or gives up after `timeout` ms
    function onElement(selector, onFound, timeout) {
        if (document.querySelector(selector)) return onFound()

        // only look at the nodes just added, so the many DOM changes Spotify makes stay cheap
        const observer = new MutationObserver((mutations) => {
            const found = mutations.some((m) => [...m.addedNodes].some((n) => n.nodeType === 1 && (n.matches(selector) || n.querySelector(selector))))
            if (!found) return
            observer.disconnect()
            onFound()
        })
        observer.observe(document.documentElement, { childList: true, subtree: true })
        setTimeout(() => observer.disconnect(), timeout)
    }

    return {
        onElement: onElement,
    }
})()

export default PreloadUtils
