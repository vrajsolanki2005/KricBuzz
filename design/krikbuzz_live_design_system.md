---
name: "Krikbuzz Live - Night Stadium"
description: "Premium night-stadium dark design system for Krikbuzz Live, anchored by deep navy surfaces, a single vivid floodlight amber accent, 8px spacing, and large tabular numerals."
---

## Overview

Krikbuzz Live is a mobile-first, real-time cricket match centre engineered for rapid glanceability under night-stadium floodlights. Deep navy surfaces eliminate halation, a single vivid floodlight amber accent highlights live action and boundaries, clear card hierarchy separates the hero scoreboard from the ball-by-ball feed, and condensed tabular numerals keep scores, overs, and run rates locked in vertical alignment.

## Colors

The palette is strictly dark-mode, pairing deep night-stadium navy surfaces (`#081329` base, `#101B31`–`#2A344C` stepped containers) with crisp cool-white ink (`#EDF0FF`) and a single vivid **Floodlight Amber** (`#F59E0B`) accent. Semantic red is reserved exclusively for wickets and offline/error states.

- **Primary & Accent:** Vivid Floodlight Amber (`#F59E0B` container, `#FFC174` text/icon) signals active tabs, live match indicators, and boundary highlights.
- **Surfaces:** Stepped deep navy tiers (`#081329` base, `#101B31` low, `#151F36` container, `#1F2A41` high, `#2A344C` highest) establish clear card hierarchy without drop shadows.
- **Wicket & Error:** Reserved strictly for wicket badges, inline form errors, and offline connection alerts.

```yaml
colors:
  accent: "#F59E0B"
  on-accent: "#081329"
  primary: "#FFC174"
  on-primary: "#472A00"
  primary-container: "#F59E0B"
  on-primary-container: "#081329"
  secondary: "#BCC6E4"
  on-secondary: "#101B31"
  secondary-container: "#1F2A41"
  on-secondary-container: "#EDF0FF"
  error: "#FFB4AB"
  on-error: "#690005"
  error-container: "#93000A"
  on-error-container: "#FFDAD6"
  background: "#081329"
  on-background: "#EDF0FF"
  surface: "#081329"
  surface-container-lowest: "#030D23"
  surface-container-low: "#101B31"
  surface-container: "#151F36"
  surface-container-high: "#1F2A41"
  surface-container-highest: "#2A344C"
  on-surface: "#EDF0FF"
  on-surface-variant: "#A1ABC8"
  outline: "#6D7791"
  outline-variant: "#263047"
```

## Typography

A three-family pairing balances broadcast density with mobile reading comfort. **Barlow Condensed** delivers tall, high-impact tabular numerals for runs, wickets, and overs. **Commissioner** provides open-counter legibility for one-line commentary and interactive tabs. **Fragment Mono** anchors ball-by-ball `over.ball` timestamps and run-rate figures.

```yaml
typography:
  display-lg:
    fontFamily: "Barlow Condensed"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 48px
    letterSpacing: -0.5px
    fontFeature: "'tnum' 1"
  display-lg-mobile:
    fontFamily: "Barlow Condensed"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
    fontFeature: "'tnum' 1"
  headline-lg:
    fontFamily: "Barlow Condensed"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
    fontFeature: "'tnum' 1"
  headline-lg-mobile:
    fontFamily: "Barlow Condensed"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: 0px
    fontFeature: "'tnum' 1"
  headline-md:
    fontFamily: "Barlow Condensed"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 24px
    letterSpacing: 0.25px
  title-md:
    fontFamily: "Commissioner"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-md:
    fontFamily: "Commissioner"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Commissioner"
    fontSize: 13px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Commissioner"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.4px
  mono-sm:
    fontFamily: "Fragment Mono"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
    fontFeature: "'tnum' 1"
```

## Layout & Spacing

Designed mobile-first for a `390px` viewport on a strict `4px` base grid. The sticky scoreboard pins to the top of the viewport with `16px` horizontal padding, followed immediately by a horizontal tab bar (`Feed`, `Predict`, `Leaderboard`, `Chat`, `Ask`) where every interactive target is at least `44px` tall. Content below scrolls smoothly in a single-column feed with `12px`–`16px` row padding and zero horizontal overflow.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  touch-min: 44px
```

## Elevation & Depth

Hierarchy is established through tonal surface steps and crisp `1px` hairline borders (`outline-variant` `#2F3035`), with zero drop shadows or backdrop blur. The sticky scoreboard sits on `surface-container-low` (`#1A1C20`) separated from the scrolling feed (`surface` `#111317`) by a sharp `1px` bottom rule.

## Shapes

Sharp, broadcast-ticker corners (`4px` default) keep the interface disciplined and dense, while ball-by-ball outcome chips use `full` (`9999px`) pills so single-digit runs and wicket markers read instantly as scannable tokens.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 6px
  lg: 8px
  full: 9999px
```

## Motion & Micro-interaction

State transitions are immediate and mechanical. Tab switches and connection-state toggles resolve in `100ms` with zero decorative looping animations.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  feed-insert:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone:** Crisp, broadcast-concise, and factual. Commentary lines stay to one scannable sentence naming bowler, batter, shot or delivery, and outcome.
- **Capitalisation:** Sentence case for commentary and labels; uppercase 3-letter team codes (`IND`, `AUS`) and connection states (`Live`, `Reconnecting`, `Offline`).
- **Numbers & Units:** Overs use `overs.balls` notation (`17.2`); run rates use two decimals (`9.40`); scores use `runs/wickets` (`168/4`). All numeric readouts enforce `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **List** → `@components/list.html` — `list-single`, `list-two-line`, `list-leading-icon`, `list-trailing-action`, `list-interactive`, `list-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
