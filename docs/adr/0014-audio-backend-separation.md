# ADR-0014: WebAudio and Phaser Audio Backend Separation

- Status: Accepted
- Version: 1.4.0

## Context

Audio policy (mute, master/per-sound/bus volume) should not depend on the selected playback engine. Browser autoplay rules require an explicit user gesture before WebAudio playback.

## Decision

Retain AudioManager as policy and add concrete WebAudio and Phaser backends implementing AudioPort. WebAudioBackend exposes `unlock()`, buffer registration, named buses and voice IDs. PhaserAudioBackend is Scene SoundManager scoped.

## Consequences

- Audio backend is explicitly owned by AudioManager unless an external owner coordinates sharing.
- WebAudio playback returns null until unlocked.
- Phaser backend does not destroy its owning Scene SoundManager.
- Streaming music, spatial audio, voice stealing and advanced crossfade are future capabilities.
