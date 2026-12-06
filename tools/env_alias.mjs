// Preload for runs that load ../.env with --env-file: the user's .env names the key
// "openrouter_api". Expose it under the name the runner reads. Never prints the value.
// Usage: node --env-file=../.env --import ./tools/env_alias.mjs frozen/runner/eval.mjs ...
if (!process.env.OPENROUTER_API_KEY && process.env.openrouter_api) {
  process.env.OPENROUTER_API_KEY = process.env.openrouter_api.trim();
}
