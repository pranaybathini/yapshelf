import { expect, it } from 'vitest';
import { projectScene, spatialLayout } from '../src/views/graph-camera';

it('projects depth into screen coordinates and draws the closest node last', () => {
  const points = [{ id: 'left', x: -10, y: 0 }, { id: 'right', x: 10, y: 0 }];
  const scene = spatialLayout(points, []);
  expect(projectScene(scene).map(({ x }) => x)).toEqual([-10, 10]);
  const [far, near] = projectScene(scene, { yaw: Math.PI / 2, pitch: 0 });
  expect(near!.id).toBe('left');
  expect(near!.scale).toBeGreaterThan(far!.scale);
  expect(near!.x).toBeCloseTo(scene.points[0]!.z * near!.scale);
});
