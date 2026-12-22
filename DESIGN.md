# Design

## World

GeoPot is a night alpine survey instrument. The globe is the map, gold is the only accent, and the interface stays quiet enough to read outdoors.

Pinned palette: background `#0b0f17`, cards `#131a26`, accent `#d4a359`, warm off-white type, topographic contour field.

## Mode

Operate. Scanability, large tap targets, and honest fallbacks beat decoration.

## Type

Schibsted Grotesk for the whole UI. Peak names and weather readings use tabular figures. No display face in controls.

## Layout

- Mobile: compact header, globe filling the remaining view, atlas sheet peeking over the lower globe so peaks can be scanned without leaving the map.
- Desktop: header holds brand, primary tabs, and country. Globe and atlas panel split the remaining height. The peak list scrolls; selected peak details stay visible in the panel.
- Weather leads with the summit reading and safety line, then supporting values, hours, and the 3-day outlook.
- Field groups the cheat sheet by rocks, Mohs, and karst, then the personal log.

## Motion

150–250 ms state changes only. Globe fly-to is the one spatial motion. Reduced motion disables both.
