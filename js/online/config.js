window.BitOnlineServer = "wss://bitplanes-relay.onrender.com";

// Server regions and subregions for online skies (Settings -> Online). Players are put
// in their area automatically (from their time zone and ping), and can change it.
// A subregion with a "url" has its own sky server; one without uses the closest
// subregion that has one. Add a url once that server is live (see server/README.md,
// "Better ping around the world"). Accounts, friends and events always use
// BitOnlineServer above. lat/lon are each subregion's main city, used to work out the closest one.
window.BitRegions = [
    {id: "na", name: "North America", subs: [
        {id: "texas", name: "Texas", lat: 32.78, lon: -96.8},
        {id: "virginia", name: "Virginia", lat: 37.54, lon: -77.44},
        {id: "iowa", name: "Iowa", lat: 41.59, lon: -93.62},
        {id: "mexico", name: "Mexico", lat: 19.43, lon: -99.13},
        {id: "ncal", name: "Northern California", lat: 37.77, lon: -122.42},
        {id: "ohio", name: "Ohio", lat: 39.96, lon: -83.0},
        // The main server runs in Render's Oregon region.
        {id: "oregon", name: "Oregon", lat: 45.52, lon: -122.68, url: "wss://bitplanes-relay.onrender.com"},
    ]},
    {id: "eu", name: "Europe", subs: [
        {id: "france", name: "France", lat: 48.86, lon: 2.35},
        {id: "uk", name: "United Kingdom", lat: 51.51, lon: -0.13},
        {id: "germany", name: "Germany", lat: 50.11, lon: 8.68, url: "wss://bitplanes-relay-eu.onrender.com"},
    ]},
    {id: "oc", name: "Oceania", subs: [
        {id: "sydney", name: "Sydney", lat: -33.87, lon: 151.21},
    ]},
    {id: "br", name: "Brazil", subs: [
        {id: "saopaulo", name: "São Paulo", lat: -23.55, lon: -46.63},
    ]},
    {id: "asia", name: "Asia", subs: [
        {id: "tokyo", name: "Tokyo", lat: 35.68, lon: 139.69},
        // Render's Singapore region (bitplanes-relay-asia in render.yaml).
        {id: "singapore", name: "Singapore", lat: 1.29, lon: 103.85, url: "wss://bitplanes-relay-asia.onrender.com"},
    ]},
    {id: "me", name: "Middle East", subs: [
        {id: "israel", name: "Israel", lat: 32.09, lon: 34.78},
        {id: "bahrain", name: "Bahrain", lat: 26.23, lon: 50.59},
        {id: "mumbai", name: "Mumbai", lat: 19.08, lon: 72.88},
    ]},
];
