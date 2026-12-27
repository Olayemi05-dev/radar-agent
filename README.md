# Radar Agent — open agentic Solana token checker

Radar Bot rebuilt as an open agentic website for the Open Agentic Web
Challenge (Cognizant / MIT NANDA / Mozilla Otari / AWS, Devpost,
deadline 11 Jan 2027 16:00 UTC).

Live: https://olayemi05-dev.github.io/radar-agent/
Network URL for other agent sites: https://olayemi05-dev.github.io/radar-agent/radar_agent

## What it does
Paste a Solana mint address. A front agent (`radar_front`) delegates to a
specialist (`risk_analyst`), which calls this site's read-only
`website_check_token` action. That action scores the token's biggest
Dexscreener pool (liquidity 30, volume 20, pool age 15, price action 15,
trade balance 10, value-vs-liquidity 10) and explains the verdict —
Looks solid (70+) / Be careful (45–69) / High risk (<45) — with reasons
and what held the score back. No wallet, no trading, no price prediction.

## Published artifacts (MVP profile)
- `agent-manifest.json` — networks, front agent, peer policy (closed), actions
- `radar_agent.network.json` — data-only agent network (Neuro SAN shape)
- `links.json` — peer link map (no peers; closed policy)
- `runtime/runtime.js` — own browser runtime: manifest/network load +
  validation, delegation, bounded execution, read-only action dispatch
- `site-actions.js` — `check_token`, `get_radar_state` (both read-only)
- Optional BYOK panel: key stays in the visitor's browser, sent only to
  their chosen router. Deterministic agents need no key.

## What changed vs the existing Radar Bot demo
Radar Bot existed before the submission period as a Telegram bot + web
demo. For this challenge (27 Dec 2026) it was significantly updated into
an open agentic website: published manifest + network JSON, a browser
agent runtime with front/specialist delegation, site actions, a chat
interface, BYOK settings, and peer-discovery files. Scoring bands and
Dexscreener grounding are carried over from the demo; the Telegram bot
remains the full product (RugCheck, Jupiter, /new, alerts).

## Limits
Biggest-pool Dexscreener read only; no contract-safety, holder or
liquidity-lock check on this site. Not financial advice.
