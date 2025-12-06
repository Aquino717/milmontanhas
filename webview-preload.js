// Preload script for webviews - blocks native notifications
(function () {
    'use strict';

    // Override Notification API BEFORE any page scripts run
    const FakeNotification = function (title, options) {
        console.log('[BLOCKED] Native notification blocked:', title);
        this.title = title;
        this.body = options?.body || '';
        this.close = function () { };
        this.onclick = null;
        this.onerror = null;
        this.onclose = null;
        this.onshow = null;
    };

    FakeNotification.permission = 'denied';
    FakeNotification.requestPermission = function () {
        console.log('[BLOCKED] Notification permission request blocked');
        return Promise.resolve('denied');
    };
    FakeNotification.maxActions = 0;

    // Replace the global Notification
    Object.defineProperty(window, 'Notification', {
        value: FakeNotification,
        writable: false,
        configurable: false
    });

    // Also block ServiceWorkerRegistration.showNotification
    if (window.ServiceWorkerRegistration) {
        ServiceWorkerRegistration.prototype.showNotification = function () {
            console.log('[BLOCKED] ServiceWorker notification blocked');
            return Promise.resolve();
        };
    }

    // Block navigator.serviceWorker.ready notifications
    const originalReady = Object.getOwnPropertyDescriptor(ServiceWorkerContainer.prototype, 'ready');
    if (originalReady) {
        Object.defineProperty(ServiceWorkerContainer.prototype, 'ready', {
            get: function () {
                return originalReady.get.call(this).then(reg => {
                    reg.showNotification = function () {
                        console.log('[BLOCKED] ServiceWorker notification blocked via ready');
                        return Promise.resolve();
                    };
                    return reg;
                });
            }
        });
    }

    console.log('[NOTIFICATION BLOCKER] Installed successfully');
})();
