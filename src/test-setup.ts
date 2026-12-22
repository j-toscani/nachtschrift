// Preloaded by `bun test` (bunfig.toml): local dates in tests must not depend
// on the machine running them.
process.env.TZ = "Europe/Berlin";
