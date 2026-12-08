# ADR-0007: Separate Audio Policy from Playback Backend

- Status: Accepted
- Date: 2026-12-08

## Context

Audio playback libraries and engine audio systems have different APIs and should not become mandatory dependencies of every game. Game code still needs a stable way to request playback, stop instances and control volume.

## Decision

`AudioManager` implements the framework `AudioPort` policy layer and wraps an injected backend that also implements `AudioPort`. The manager owns master volume, mute state, per-sound volume for new playback and backend disposal. A WebAudio, Howler or engine-specific adapter owns decoding and actual playback.

## Consequences

- Audio SDKs remain optional.
- Game code depends on `AudioPort`, not Howler or browser AudioContext.
- Per-sound volume changes apply to new play calls in V1.3.
- Voice limits, buses, music transitions, browser audio unlock and live voice-volume updates require future backend capabilities.
