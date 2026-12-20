// SatoshiStream Content Script for Localhost:8000
window.addEventListener('message', (event) => {
    // Only accept messages from the page itself
    if (event.source !== window) return;

    if (event.data && event.data.type === 'SATOSHI_STREAM_CMD') {
        const payload = event.data;
        const requestId = payload.requestId;

        chrome.runtime.sendMessage(payload, (response) => {
            // Send the response back to the main webpage
            window.postMessage({
                type: 'SATOSHI_STREAM_RESP',
                requestId: requestId,
                response: response
            }, '*');
        });
    }
});
