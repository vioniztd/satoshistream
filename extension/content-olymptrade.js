// SatoshiStream Content Script for olymptrade.com
console.log("SatoshiStream Olymp Trade Linker Content Script Loaded.");

function findBuyButton() {
    // 1. Common data attributes
    let btn = document.querySelector('[data-test*="buy"], [data-test*="up"], [data-test*="call"]');
    if (btn) return btn;

    // 2. Common class combinations
    btn = document.querySelector('.button-buy, .btn-buy, .buy-button, .btn-up, .up-button, .call-button');
    if (btn) return btn;

    // 3. Search all buttons by text content
    const buttons = Array.from(document.querySelectorAll('button, div, span'));
    for (const b of buttons) {
        const text = b.textContent.trim().toLowerCase();
        if (text === 'up' || text === 'higher' || text === 'buy' || text === 'naik' || text.includes('call')) {
            return b;
        }
    }
    return null;
}

function findSellButton() {
    // 1. Common data attributes
    let btn = document.querySelector('[data-test*="sell"], [data-test*="down"], [data-test*="put"]');
    if (btn) return btn;

    // 2. Common class combinations
    btn = document.querySelector('.button-sell, .btn-sell, .sell-button, .btn-down, .down-button, .put-button');
    if (btn) return btn;

    // 3. Search all buttons by text content
    const buttons = Array.from(document.querySelectorAll('button, div, span'));
    for (const b of buttons) {
        const text = b.textContent.trim().toLowerCase();
        if (text === 'down' || text === 'lower' || text === 'sell' || text === 'turun' || text.includes('put')) {
            return b;
        }
    }
    return null;
}

function findBalance() {
    // 1. Common data attributes
    let el = document.querySelector('[data-test*="balance"]');
    if (el) return el.textContent.trim();

    // 2. Common classes
    el = document.querySelector('.balance, .account-balance, .user-balance');
    if (el) return el.textContent.trim();

    return 'Unknown';
}

function clearAllSessions() {
    try {
        localStorage.clear();
    } catch(e) {}
    try {
        sessionStorage.clear();
    } catch(e) {}
    try {
        // Clear non-HttpOnly cookies
        const cookies = document.cookie.split(";");
        for (let i = 0; i < cookies.length; i++) {
            const cookie = cookies[i];
            const eqPos = cookie.indexOf("=");
            const name = eqPos > -1 ? cookie.substr(0, eqPos).trim() : cookie.trim();
            document.cookie = name + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;path=/";
            document.cookie = name + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;domain=" + window.location.hostname + ";path=/";
            document.cookie = name + "=;expires=Thu, 01 Jan 1970 00:00:00 GMT;domain=.olymptrade.com;path=/";
        }
    } catch(e) {}
}

// Listen for commands forwarded by background service worker
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === 'SATOSHI_STREAM_CMD') {
        const action = message.action;
        console.log("Received SATOSHI_STREAM_CMD:", action);

        if (action === 'PING') {
            sendResponse({ status: 'PONG', url: window.location.href });
            return;
        }

        if (action === 'BUY' || action === 'UP') {
            const btn = findBuyButton();
            if (btn) {
                btn.click();
                sendResponse({ success: true, message: 'Buy executed' });
            } else {
                sendResponse({ error: 'Buy/Up button not found in DOM' });
            }
            return;
        }

        if (action === 'SELL' || action === 'DOWN') {
            const btn = findSellButton();
            if (btn) {
                btn.click();
                sendResponse({ success: true, message: 'Sell executed' });
            } else {
                sendResponse({ error: 'Sell/Down button not found in DOM' });
            }
            return;
        }

        if (action === 'GET_BALANCE') {
            const balance = findBalance();
            sendResponse({ success: true, balance: balance });
            return;
        }

        if (action === 'LOGOUT') {
            try {
                // Strategy 1: Find logout/sign-out button via data attributes
                let logoutBtn = document.querySelector(
                    '[data-test*="logout"], [data-test*="sign-out"], [data-test*="signout"], ' +
                    '[data-qa*="logout"], [data-qa*="sign-out"]'
                );

                // Strategy 2: Find by common class names
                if (!logoutBtn) {
                    logoutBtn = document.querySelector(
                        '.logout-button, .btn-logout, .sign-out, .signout-btn, ' +
                        '[class*="logout"], [class*="sign-out"]'
                    );
                }

                // Strategy 3: Look for menu items or links with logout text
                if (!logoutBtn) {
                    const candidates = Array.from(document.querySelectorAll(
                        'a, button, div, span, li'
                    ));
                    for (const el of candidates) {
                        const text = el.textContent.trim().toLowerCase();
                        if (
                            text === 'logout' || text === 'log out' ||
                            text === 'sign out' || text === 'sign-out' ||
                            text === 'keluar' || text === 'exit' ||
                            text === 'switch account'
                        ) {
                            logoutBtn = el;
                            break;
                        }
                    }
                }

                // Strategy 4: Try opening settings menu (or profile menu), then search after delay
                if (!logoutBtn) {
                    // Try to find a Settings or Setelan or Pengaturan trigger
                    let settingsTrigger = document.querySelector(
                        '[data-test*="settings"], [data-test*="setelan"], [class*="settings"], [class*="setelan"], [class*="gear"], [class*="config"]'
                    );

                    if (!settingsTrigger) {
                        const candidates = Array.from(document.querySelectorAll('a, button, div, span, li'));
                        for (const el of candidates) {
                            const text = el.textContent.trim().toLowerCase();
                            if (text === 'settings' || text === 'setelan' || text === 'pengaturan') {
                                settingsTrigger = el;
                                break;
                            }
                        }
                    }

                    // Fallback to profile trigger if settings trigger not found
                    if (!settingsTrigger) {
                        settingsTrigger = document.querySelector(
                            '[class*="profile"], [class*="avatar"], [class*="user-menu"], ' +
                            '[class*="account"], [data-test*="profile"], [data-test*="menu"]'
                        );
                    }

                    if (settingsTrigger) {
                        settingsTrigger.click();
                        console.log("Clicked settings/profile trigger:", settingsTrigger);

                        // Use setTimeout to wait for menu, then respond asynchronously
                        setTimeout(() => {
                            let delayedBtn = null;
                            
                            // Try common logout selectors first
                            delayedBtn = document.querySelector(
                                '[data-test*="logout"], [data-test*="sign-out"], [data-test*="signout"], ' +
                                '[data-qa*="logout"], [data-qa*="sign-out"], ' +
                                '.logout-button, .btn-logout, .sign-out, .signout-btn, ' +
                                '[class*="logout"], [class*="sign-out"]'
                            );

                            if (!delayedBtn) {
                                const candidates2 = Array.from(document.querySelectorAll(
                                    'a, button, div, span, li'
                                ));
                                for (const el of candidates2) {
                                    const text = el.textContent.trim().toLowerCase();
                                    if (
                                        text === 'logout' || text === 'log out' ||
                                        text === 'sign out' || text === 'keluar'
                                    ) {
                                        delayedBtn = el;
                                        break;
                                    }
                                }
                            }

                            if (delayedBtn) {
                                delayedBtn.click();
                                sendResponse({ success: true, message: 'Logout button clicked. Switching account...' });
                            } else {
                                clearAllSessions();
                                window.location.href = 'https://olymptrade.com/login';
                                sendResponse({ success: true, message: 'Navigating to login page to switch account...' });
                            }
                        }, 800);
                        return true; // Keep the message channel open for async sendResponse
                    }
                }

                if (logoutBtn) {
                    logoutBtn.click();
                    sendResponse({ success: true, message: 'Logout button clicked. Switching account...' });
                } else {
                    clearAllSessions();
                    window.location.href = 'https://olymptrade.com/login';
                    sendResponse({ success: true, message: 'Navigating to login page to switch account...' });
                }
            } catch (e) {
                sendResponse({ error: 'Logout failed: ' + e.message });
            }
            return;
        }

        sendResponse({ error: 'Action not supported: ' + action });
    }
});
