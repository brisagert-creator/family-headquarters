---
title: "I turned a Google Nest Hub into a family dashboard (and Kiro found the invisible overlay eating my taps)"
published: false
tags: kiro, googlecast, typescript, iot
---

*DRAFT. Not published.*

My kitchen has a Google Nest Hub that mostly shows photos. Dedicated family-calendar displays cost a few hundred dollars. The Hub already has a touchscreen and a speaker, so for Kiroween I built **Family HQ**, a self-hosted household dashboard that runs *on* the Hub as a real interactive app.

## Cast receivers are web apps
Google Cast lets you register a **Custom Web Receiver**: an HTTPS page the device loads when your app ID is launched. Point it at a React app and the Nest Hub runs it full screen at 1280x800, with touch and Web Audio.

There's a catch. The page comes from HTTPS (I used GitHub Pages), so it can't talk to a plain-HTTP server on your LAN, and the Hub won't trust a home-made certificate. Rather than tunnel my family's data through the internet, I relay it **over the Cast connection itself**. A small Python service (PyChromecast + FastAPI) holds that connection, and the Node server sends it snapshots over a local WebSocket. Taps come back the same way.

```
Node server --ws /bridge--> Cast Manager --Cast custom namespace--> Nest Hub
            <-- task.set ----            <-- tap ------------------
```

## Real hardware has opinions
I built everything against a simulated adapter first. The real device then produced, in order:
1. **`NOT_FOUND`**: the Hub hadn't loaded my newly registered app. A reboot fixed it.
2. **`CANCELLED`**: another Cast project on my network was relaunching itself over mine.
3. **Touch did nothing.** Kiro read the receiver's tap counter over the Cast channel (0), added per-event counters (touches reached the page, just not the button), then added a hit test. It reported `touch-controls` as the top element at the button's center. The Cast framework adds an invisible media-controls overlay. Hiding it was one line of CSS.

## Letting the AI touch the hardware
I wrote a tiny **MCP server** with nine tools (discover, status, launch, stop, test chime, receiver health, scheduler status, smoke test, app health). It talks only to the Cast Manager, requires an explicit device ID for anything that changes the Hub, and redacts addresses. Kiro used it to run a hardware smoke test: 6 passed, 1 "needs a human to look" (the display test pattern), which I then confirmed.

The MCP server's first real use also found a bug in itself. An unrelated app on my PC answered on the old default port, and the health tool happily reported "reachable". It now checks that the reply is really Family HQ.

## Properties over examples
A chime should never play twice: not on reconnect, not after a restart, not if the scheduler ticks twice in a second. That's a property, so I wrote it as one with fast-check, with random timelines of ticks, outages, and restarts. It passed. Its runtime exposed that each one-second tick was doing ~1,700 time-zone calculations, which a cache fixed.

## What I'd tell you
- Cast receivers are an underused way to give old smart displays a second life.
- Write down every hardware surprise as it happens. Mine are all in the repo.
- Let the AI touch the hardware through narrow, typed tools, and keep a human for "did you hear it?".

Code and the full development log: (repository link, once public).

#KiroweenHackathon26
