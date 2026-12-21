const path = require("path");

const DIST = "_site";

module.exports = {
  skipWaiting: true,
  clientsClaim: true,
  globDirectory: DIST,
  globPatterns: [
    "./js/additional.js",
    "./index.html",
    "./about/index.html",
    "./about/the-website.html",
    "./offline.html",
    "./offline-fallback.html",
    "./fr/offline.html",
    "./fr/offline-fallback.html",
    "./manifest.webmanifest",
    "./publications/*/202*/*.html",
    "./fr/publications/*/202*/*.html",
    "./assets/me/Montevil-192px.png",
    "./assets/me/Montevil-512px.png",
  ],
  runtimeCaching: [
    {
      // MUST be the same as "start_url" in manifest.json
      urlPattern: "/",
      handler: "NetworkFirst",
      options: {
        // don't change cache name
        cacheName: "start-url",
        expiration: {
          maxEntries: 1,
          maxAgeSeconds: 60 * 60, // 1 hour
        },
      },
    },
    {
      urlPattern: /\.(?:eot|otf|ttc|ttf|woff|woff2|font.css)$/i,
      handler: "StaleWhileRevalidate",
      options: {
        cacheName: "static-font-assets",
        expiration: {
          maxEntries: 10,
          maxAgeSeconds: 7 * 24 * 60 * 60, // 7 days
        },
      },
    },
    {
      urlPattern: /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      handler: "StaleWhileRevalidate",
      options: {
        cacheName: "static-image-assets",
        expiration: {
          maxEntries: 64,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
      },
    },
    {
      urlPattern: /\.(?:js)$/i,
      handler: "StaleWhileRevalidate",
      options: {
        cacheName: "static-js-assets",
        expiration: {
          maxEntries: 32,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
      },
    },
    {
      urlPattern: /\.(?:css|less)$/i,
      handler: "StaleWhileRevalidate",
      options: {
        cacheName: "static-style-assets",
        expiration: {
          maxEntries: 32,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
      },
    },
    {
      // French pages get the French offline fallback (registered before the generic HTML route)
      urlPattern: /^\/fr(?:\/|$)/i,
      handler: "NetworkFirst",
      options: {
        cacheName: "htmlpages-fr",
        expiration: {
          maxEntries: 64,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
        networkTimeoutSeconds: 10,
        precacheFallback: {
          fallbackURL: "/fr/offline.html",
        },
      },
    },
    {
      urlPattern: /(?:\.html|\/)$/i,
      handler: "NetworkFirst",
      options: {
        cacheName: "htmlpages",
        expiration: {
          maxEntries: 64,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
        networkTimeoutSeconds: 10,
        precacheFallback: {
          fallbackURL: "/offline.html",
        },
      },
    },
    {
      urlPattern: /^https:\/\/res\.cloudinary\.com\/.*/i,
      handler: "NetworkFirst",
      options: {
        cacheName: "cloudinary",
        expiration: {
          maxEntries: 64,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
        networkTimeoutSeconds: 10,
      },
    },
    {
      urlPattern: /^https:\/\/montevil\.goatcounter\.com\/.*/i,
      handler: "NetworkFirst",
      options: {
        cacheName: "goatcounter",
        expiration: {
          maxEntries: 5,
          maxAgeSeconds: 10, // 10 seconds
        },
        networkTimeoutSeconds: 10,
      },
    },
    {
      urlPattern: /.*/i,
      handler: "NetworkFirst",
      options: {
        cacheName: "others",
        expiration: {
          maxEntries: 64,
          maxAgeSeconds: 24 * 60 * 60, // 24 hours
        },
        networkTimeoutSeconds: 10,
      },
    },
  ],
  swDest: path.join(DIST, "service-worker.js"),
};
