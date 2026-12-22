# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

delegated: Vite + React + TypeScript static SPA, because the brief required a GitHub → Vercel deploy with no backend and no API keys.

## Users

Primary user: a hiker and geology field companion, inferred from the brief as someone traveling and hiking, often on a phone, who wants peaks, rock notes, and mountain weather in one place. The brief addresses this user as “she.”

## Product Purpose

GeoPot is an interactive 3D hiking and geology atlas, live mountain weather dashboard, and field companion. Success means she can open it on her phone, see where she is or Slovenia by default, inspect a peak, check summit weather, and keep a personal log.

## Positioning

A field atlas that combines curated Slovenian geology with live global peak lookup, elevation-aware weather, and a local hiking log. Neighboring weather or map apps do not carry the geology cards, karst cheat sheet, and countries-visited tracker together.

## Operating Context

Used outdoors and while traveling, primarily on a phone added to the home screen, and on a laptop as a split-screen atlas. Data comes from browser geolocation, OpenStreetMap Overpass, Open-Meteo, and official Slovenian trail and weather links.

## Capabilities and Constraints

- English UI only.
- Three views: Globe, Weather, Field.
- Default fallback country: Slovenia.
- No accounts, no paid APIs, no backend.
- Personal data stays in localStorage, with JSON export/import.
- OSM peaks outside Slovenia have no curated difficulty or rock type.
- Inferred from the brief: TypeScript, react-globe.gl, safety thresholds of 40 km/h wind / 60 km/h gusts / 60% precipitation / 0°C.

## Brand Commitments

Name: GeoPot. Palette pinned by the brief: background `#0b0f17`, cards `#131a26`, accent `#d4a359`, white/slate type, topographic contour pattern.

## Evidence on Hand

Curated Slovenian place data gathered from OSM, hribi.net, GeoZS OGK100, park pages, and Wikipedia. Official links: stanje-poti.pzs.si, mapzs.pzs.si, meteo.arso.gov.si. No testimonials, photos, or usage metrics.

## Product Principles

- The globe and the selected peak stay the center of the work.
- Field use beats decoration: readable weather, honest fallbacks, large tap targets.
- Never invent geology or trail status the sources do not support.
- The interface should remain usable when location, Overpass, or weather fail.

## Accessibility & Inclusion

Mobile-first tap targets, visible focus, reduced-motion support, and English copy. No additional accessibility standard was specified beyond practical WCAG AA contrast.
