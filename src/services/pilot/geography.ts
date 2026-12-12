import { z } from 'zod';

export const positionSchema = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]);

type Position = z.infer<typeof positionSchema>;

const ringSchema = z
  .array(positionSchema)
  .min(4)
  .refine((ring) => {
    const [longitude, latitude] = ring[0];
    const last = ring[ring.length - 1];
    if (longitude !== last[0] || latitude !== last[1]) return false;

    let area = 0;
    for (let index = 1; index < ring.length; index++) {
      const [x0, y0] = ring[index - 1];
      const [x1, y1] = ring[index];
      area += (x0 - longitude) * (y1 - latitude) - (x1 - longitude) * (y0 - latitude);
    }
    return area !== 0;
  });

const polygonSchema = z.array(ringSchema).min(1);
export const boundarySchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('Polygon'), coordinates: polygonSchema, crs: z.never().optional() }),
  z.object({
    type: z.literal('MultiPolygon'),
    coordinates: z.array(polygonSchema).min(1),
    crs: z.never().optional(),
  }),
]);

function ringLocation(ring: Position[], [longitude, latitude]: Position) {
  let inside = false;
  for (let index = 1; index < ring.length; index++) {
    const [x0, y0] = ring[index - 1];
    const [x1, y1] = ring[index];
    if (
      (longitude - x0) * (y1 - y0) === (latitude - y0) * (x1 - x0) &&
      longitude >= Math.min(x0, x1) &&
      longitude <= Math.max(x0, x1) &&
      latitude >= Math.min(y0, y1) &&
      latitude <= Math.max(y0, y1)
    )
      return 'edge';

    if (
      y0 > latitude !== y1 > latitude &&
      longitude < x0 + ((latitude - y0) * (x1 - x0)) / (y1 - y0)
    )
      inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

export function containsPosition(boundary: z.infer<typeof boundarySchema>, position: Position) {
  const polygons = boundary.type === 'Polygon' ? [boundary.coordinates] : boundary.coordinates;
  // An edge alone does not establish an interior location.
  return polygons.some(
    ([outer, ...holes]) =>
      ringLocation(outer, position) === 'inside' &&
      holes.every((hole) => ringLocation(hole, position) === 'outside'),
  );
}
