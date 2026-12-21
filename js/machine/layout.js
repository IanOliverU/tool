// Fixed measurements of the machine. The camera shots, the HTML screen and the tray objects all depend on
// these, so change them only together with js/street.js.
export const F = 0.35; // front face
export const SCREEN = { w: 1.24, h: 0.68, y: 1.47, z: F + 0.012 }; // the touchscreen glass
export const WINDOW = { x: -0.24, y: 0.6, w: 0.48, h: 0.44 };      // the window the file show plays in
export const TRAY = { x: -0.44, y: 0.215, w: 0.88, h: 0.31 };      // the opening the result drops into
