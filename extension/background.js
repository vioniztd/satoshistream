// SatoshiStream background routing service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SATOSHI_STREAM_CMD' && sender.tab) {
        const tabId = sender.tab.id;
        
        chrome.webNavigation.getAllFrames({ tabId: tabId }, (frames) => {
            if (chrome.runtime.lastError || !frames) {
                sendResponse({ error: 'Failed to retrieve frames: ' + (chrome.runtime.lastError?.message || '') });
                return;
            }
            
            // Find the frame that has a URL containing olymptrade.com
            const targetFrame = frames.find(f => f.url && f.url.includes('olymptrade.com'));
            
            if (targetFrame) {
                chrome.tabs.sendMessage(tabId, message, { frameId: targetFrame.frameId }, (response) => {
                    if (chrome.runtime.lastError) {
                        sendResponse({ error: 'Iframe communication failed: ' + chrome.runtime.lastError.message });
                    } else {
                        sendResponse(response);
                    }
                });
            } else {
                sendResponse({ error: 'Olymp Trade iframe was not found in this tab.' });
            }
        });
        
        return true; // Indicates we will respond asynchronously
    }
});
