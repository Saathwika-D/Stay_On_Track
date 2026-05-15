importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.8.0/firebase-messaging-compat.js');

// You would inject the actual config during build or fetch it.
// For the service worker to receive background messages, it needs the config.
const firebaseConfig = {
  // Since we use Vite environment variables, we would typically dynamically generate this file 
  // or use a bundler plugin. For demonstration, we'll assume the messaging sender ID is passed correctly
  // or hardcoded if this was a purely static build.
};

try {
  firebase.initializeApp(firebaseConfig);
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    console.log('[firebase-messaging-sw.js] Received background message ', payload);
    const notificationTitle = payload.notification.title;
    const notificationOptions = {
      body: payload.notification.body,
      icon: '/vite.svg'
    };

    self.registration.showNotification(notificationTitle, notificationOptions);
  });
} catch (error) {
  console.log('Firebase messaging service worker config missing or invalid.', error);
}
