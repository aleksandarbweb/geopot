# Design

## World

GeoPot is a night alpine survey instrument. The globe is the map, gold is the only accent, and the interface stays quiet enough to read outdoors.

Pinned palette: background `#0b0f17`, cards `#131a26`, accent `#d4a359`, warm off-white type.

## Mode

Operate. Scanability, large tap targets, and honest fallbacks beat decoration.

## Type

Schibsted Grotesk for the whole UI. Peak names and weather readings use tabular figures.

## Layout

- Launch: full-screen 3D peak-to-globe splash, then a large world globe.
- Mobile: translucent top chrome, globe filling the view, iOS-style bottom tabs, country menu as a swipeable sheet.
- Country tap opens a country menu with Visited, Wishlist, notes, and a short notable-peak list. Swipe down returns to the globe.
- Locate control sits on the globe and flies the camera to the user.
- Weather leads with the summit reading and safety line.
- Field is a journal: visited countries, wishlist, peak notes, trip note, then the rock reference.

## Motion

Splash is the authored opening moment. Globe fly-to is the spatial motion. Sheets rise and can be dragged. Reduced motion skips the splash and uses short fades.
