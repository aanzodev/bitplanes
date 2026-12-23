window.BitOnlineServer = "wss://bitplanes-relay.onrender.com";

// Server regions and subregions for online skies (Settings -> Online). Players are put
// in their area automatically (from their time zone and ping), and can change it.
// A subregion with a "url" has its own sky server; one without uses the closest
// subregion that has one. Add a url once that server is live (see server/README.md,
// "Better ping around the world"). Accounts, friends and events always use
// BitOnlineServer above. lat/lon place each subregion so "closest" can be worked out.
window.BitRegions = [
    {id: "na", name: "North America", subs: [
        {id: "texas", name: "Texas", lat: 32.8, lon: -96.8},
        {id: "virginia", name: "Virginia", lat: 38.9, lon: -77.4},
        {id: "iowa", name: "Iowa", lat: 41.3, lon: -95.9},
        {id: "mexico", name: "Mexico", lat: 20.6, lon: -100.4},
        {id: "ncal", name: "Northern California", lat: 37.4, lon: -122.0},
        {id: "ohio", name: "Ohio", lat: 40.0, lon: -83.0},
        // The main server runs in Render's Oregon region.
        {id: "oregon", name: "Oregon", lat: 45.6, lon: -121.2, url: "wss://bitplanes-relay.onrender.com"},
    ]},
    {id: "eu", name: "Europe", subs: [
        {id: "france", name: "France", lat: 48.9, lon: 2.35},
        {id: "uk", name: "United Kingdom", lat: 51.5, lon: -0.1},
        {id: "germany", name: "Germany", lat: 50.1, lon: 8.7},
    ]},
    {id: "oc", name: "Oceania", subs: [
        {id: "sydney", name: "Sydney", lat: -33.9, lon: 151.2},
    ]},
    {id: "br", name: "Brazil", subs: [
        {id: "saopaulo", name: "São Paulo", lat: -23.5, lon: -46.6},
    ]},
    {id: "asia", name: "Asia", subs: [
        {id: "tokyo", name: "Tokyo", lat: 35.7, lon: 139.7},
        // Render's Singapore region (bitplanes-relay-asia in render.yaml).
        {id: "singapore", name: "Singapore", lat: 1.35, lon: 103.8},
    ]},
    {id: "me", name: "Middle East", subs: [
        {id: "israel", name: "Israel", lat: 32.1, lon: 34.8},
        {id: "bahrain", name: "Bahrain", lat: 26.1, lon: 50.6},
        {id: "mumbai", name: "Mumbai", lat: 19.1, lon: 72.9},
    ]},
];
