/**
 * Body catalog for 3D scenes. Radius is in Earth radii (Earth = 1), so sizes stay true to scale.
 * Textures: NASA 3D Resources (github.com/nasa/NASA-3D-Resources), free and without copyright.
 * Sources for radii: NASA planetary fact sheets (nssdc.gsfc.nasa.gov/planetary/factsheet).
 */
export type BodyDef = {
  name: string;
  /** Radius in Earth radii. */
  radius: number;
  /** File in public/textures/ (planets). Omit for stars. */
  texture?: string;
  /** Stars are drawn with an animated surface shader in this colour. */
  star?: boolean;
  color?: string;
  /** Draw a ring system (Saturn-like). */
  ring?: boolean;
  /** Axial tilt in degrees. */
  tilt?: number;
};

export const BODIES: Record<string, BodyDef> = {
  moon: { name: "Moon", radius: 0.273, texture: "moon.jpg", tilt: 6.7 },
  pluto: { name: "Pluto", radius: 0.186, texture: "pluto.jpg", tilt: 0 },
  mars: { name: "Mars", radius: 0.532, texture: "mars.jpg", tilt: 25 },
  venus: { name: "Venus", radius: 0.95, texture: "venus.jpg", tilt: 3 },
  earth: { name: "Earth", radius: 1, texture: "earth.jpg", tilt: 23.4 },
  neptune: { name: "Neptune", radius: 3.88, texture: "neptune.jpg", tilt: 28 },
  saturn: { name: "Saturn", radius: 9.45, texture: "saturn.jpg", ring: true, tilt: 26.7 },
  jupiter: { name: "Jupiter", radius: 11.2, texture: "jupiter.jpg", tilt: 3 },
  sun: { name: "Sun", radius: 109, star: true, color: "#ffc45e" },
};

/** A scene may name a catalog body ("earth") or define its own (e.g. a star with radius and colour). */
export type BodyRef = string | BodyDef;

export const resolveBody = (b: BodyRef): BodyDef => {
  if (typeof b !== "string") return b;
  const found = BODIES[b.toLowerCase()];
  if (!found) throw new Error(`Unknown body "${b}". Add it to src/three/bodies.ts or define it inline.`);
  return found;
};
