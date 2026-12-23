window.BitOnlineServer = "wss://bitplanes-relay.onrender.com";

// Lower ping around the world: run more copies of the relay server in other regions
// (see server/README.md, "Better ping around the world") and list them here. Online
// skies then use the server with the lowest ping for each player (or the one picked in
// Settings). Accounts, friends and events always use BitOnlineServer above.
// Players only meet others on the same server, so add regions when there are enough
// players in each one.
window.BitSkyServers = [
    // {id: "us", name: "Americas", url: "wss://bitplanes-relay.onrender.com"},
    // {id: "eu", name: "Europe", url: "wss://bitplanes-relay-eu.onrender.com"},
    // {id: "asia", name: "Asia", url: "wss://bitplanes-relay-asia.onrender.com"},
];
