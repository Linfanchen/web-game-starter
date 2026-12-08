# ADR-0010: Fixed-Step Simulation Is Driven by the Runtime Frame

- Status: Accepted
- Version: V1.3.1

## Context

V1.3.0 provided FixedStepLoop but the Demo still passed variable Phaser frame delta into its Domain model. The infrastructure existed without being the actual simulation authority.

## Decision

The platform/engine frame delta is admitted by FixedStepLoop. The Application/Domain update is called only from fixed simulation steps. Presentation renders the latest Domain snapshot after the step loop. Input is sampled once per render frame; held action state is used by every fixed tick generated from that frame.

## Consequences

- Gameplay movement and collision progression no longer depend directly on variable render delta.
- Edge-triggered input commands must later use an input buffer or tick-stamped command queue; this Demo only uses held movement actions.
- Fixed step alone does not guarantee cross-device bitwise determinism; floating-point and external system behavior still need constraints.
