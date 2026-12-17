importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyAneicFg_5qvLeEdgEkX3Pg2jxsXyYx2CY",
  authDomain: "examtips-ec49e.firebaseapp.com",
  projectId: "examtips-ec49e",
  storageBucket: "examtips-ec49e.firebasestorage.app",
  messagingSenderId: "987226239042",
  appId: "1:987226239042:web:9500179ca0fe40775bbddb",
});

// Loading messaging is enough: FCM shows `notification` payloads in the background.
firebase.messaging();

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url =
    event.notification.data?.FCM_MSG?.notification?.click_action ||
    event.notification.data?.FCM_MSG?.fcmOptions?.link ||
    "/";
  event.waitUntil(clients.openWindow(url));
});