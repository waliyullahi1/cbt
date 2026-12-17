import { initializeApp, getApps } from "firebase/app";
import {
    getMessaging,
    getToken,
    isSupported,
    onMessage,
    type Messaging,
} from "firebase/messaging";

let messaging: Messaging | null = null;

function getFirebaseApp() {
    const config = useRuntimeConfig();
    const firebaseConfig = {
        apiKey: config.public.firebaseApiKey,
        authDomain: config.public.firebaseAuthDomain,
        projectId: config.public.firebaseProjectId,
        storageBucket: config.public.firebaseStorageBucket,
        messagingSenderId: config.public.firebaseMessagingSenderId,
        appId: config.public.firebaseAppId,
    };
    const requiredFields = ["apiKey", "projectId", "messagingSenderId", "appId"] as const;
    const missingFields = requiredFields.filter((field) => !firebaseConfig[field]);

    if (missingFields.length) {
        throw new Error(`Missing Firebase web configuration: ${missingFields.join(", ")}.`);
    }

    return getApps().find((app) => app.name === "[DEFAULT]") || initializeApp(firebaseConfig);
}

function waitForActiveServiceWorker(
    registration: ServiceWorkerRegistration,
): Promise<void> {
    const worker =
        registration.active || registration.waiting || registration.installing;

    if (!worker) {
        return Promise.reject(
            new Error("The Firebase service worker did not start installing."),
        );
    }

    if (worker.state === "activated") return Promise.resolve();

    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            worker.removeEventListener("statechange", onStateChange);
            reject(new Error("Timed out while activating the Firebase service worker."));
        }, 15000);

        const onStateChange = () => {
            if (worker.state === "activated") {
                clearTimeout(timeout);
                worker.removeEventListener("statechange", onStateChange);
                resolve();
            } else if (worker.state === "redundant") {
                clearTimeout(timeout);
                worker.removeEventListener("statechange", onStateChange);
                reject(new Error("The Firebase service worker failed to activate."));
            }
        };

        worker.addEventListener("statechange", onStateChange);
        onStateChange();
    });
}

export async function getFirebaseMessaging() {
    if (typeof window === "undefined") return null;

    const supported = await isSupported();

    if (!supported) {
        console.warn("Firebase Messaging is not supported in this browser.");
        return null;
    }

    if (messaging) return messaging;

    const app = getFirebaseApp();
    messaging = getMessaging(app);

    return messaging;
}

export async function generateFCMToken() {
    try {
        if (typeof window === "undefined" || !("Notification" in window)) {
            throw new Error("This browser does not support web notifications.");
        }
        if (Notification.permission !== "granted") {
            throw new Error("Allow notifications in the browser before registering this device.");
        }

        const currentMessaging = await getFirebaseMessaging();

        if (!currentMessaging) {
            throw new Error(
                "Firebase Messaging is unsupported here. Use HTTPS and a browser with push support.",
            );
        }

        const config = useRuntimeConfig();
        const vapidKey = String(config.public.firebaseVapidKey || "").trim();
        if (!vapidKey) {
            throw new Error("Firebase VAPID public key is missing from the CBT app configuration.");
        }

        const registration = await navigator.serviceWorker.register(
            "/firebase-messaging-sw.js",
            { scope: "/firebase-cloud-messaging-push-scope" }
        );
        await waitForActiveServiceWorker(registration);
        const token = await getToken(currentMessaging, {
            vapidKey,
            serviceWorkerRegistration: registration,
        });

        if (!token) {
            throw new Error("Firebase returned an empty push token.");
        }

        return token;
    } catch (error) {
        console.error("FCM token generation failed:", error);
        throw error;
    }
}

export async function listenForForegroundMessages(
    callback: (payload: any) => void
) {
    const currentMessaging = await getFirebaseMessaging();

    if (!currentMessaging) return;

    return onMessage(currentMessaging, callback);
}