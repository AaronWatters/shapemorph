# Copilot instructions for the SceneMaker widget

Create two files, `scenemaker.js` and `scenemaker-demo.html`. The widget displays meshes that share one triangle topology but have different vertex coordinates. A camera gesture on any canvas must move all views together.

## Script setup

- Write the widget in vanilla JavaScript in one classic browser script. Use an IIFE with private implementation details and expose `window.SceneMaker` and `window.normalizeVertices`. Have `SceneMaker.view()` return a `ViewScene` instance.
- Use classic `<script>` tags in the demo. Load matching versions of Three.js and its classic OrbitControls add-on before `scenemaker.js`, then run the inline demo setup. Use the Three.js r146 classic build for this no-build demo, pinned to `three@0.146.0` on jsDelivr. Its paths are `build/three.min.js` and `examples/js/controls/OrbitControls.js`. The scripts provide `window.THREE` and `THREE.OrbitControls`. The demo needs an internet connection for these dependencies.
- Keep all demo data, layout, and setup in the HTML. Use plain script tags, CSS, and DOM APIs.

## API and ownership

| API | Behavior |
| --- | --- |
| `new SceneMaker(indices, { bounds, material } = {})` | Copies and validates the packed triangle indices. Creates one perspective camera and a default lit material. Retains a caller-supplied material by reference. Optional bounds define a fixed normalization frame for the entire factory. |
| `maker.view(container, vertices)` | Appends a square viewport with a canvas to the supplied DOM element. Creates and returns a view with its own renderer, scene, mesh, and geometry. A container can also hold other DOM content. |
| `view.load(vertices)` | Normalizes new coordinates, updates the existing mesh in that view, and schedules a redraw. Preserves the camera pose, triangle connectivity, and canvas. |
| `maker.resetCamera()` | Restores the initial camera pose and orbit target, then redraws all views. |
| `view.dispose()` | Unregisters the view, disposes its controls, geometry, and renderer, disconnects resize observation, and removes the viewport it added. The remaining views continue to work. |
| `maker.dispose()` | Disposes all remaining views, cancels pending redraws, and disposes the default material if the factory created it. The caller owns a supplied material. |

Accept a flat numeric array or typed array of indices with three zero-based vertex indices per triangle. Require a nonempty length divisible by three and nonnegative integers below 4,294,967,295. Use `Uint16Array` when the maximum index is below 65,535, and use `Uint32Array` for larger meshes. Keep the all-ones index reserved for WebGL 2 primitive restart. Record the maximum index and check that it is less than the vertex count of every view before creating its mesh. The first view establishes the vertex count for the factory. Require every later view and load to use that count. The caller must keep vertex ordering consistent across datasets and loads.

## Standalone normalization

Implement `normalizeVertices(vertices, bounds?) → { positions, center, scale }`. Accept a flat numeric array or typed array packed as `[x0, y0, z0, x1, y1, z1, …]`. Require a nonempty multiple of three and finite coordinates. Return a new packed `Float32Array` and leave the input array untouched.

- With no bounds supplied, compute the axis-aligned bounding box of the input. With bounds supplied, use `{ min: [xmin, ymin, zmin], max: [xmax, ymax, zmax] }` and validate that the corners are finite and ordered.
- Compute the bounding-box midpoint as `center`. Let `scale = 2 / maxExtent`, where `maxExtent` is the longest side of the box. Use scale `1` when all extents are zero. Apply the same scale on all axes using `normalized = (original - center) * scale`. The inverse is `original = normalized / scale + center`.
- Use the factory's fixed bounds for every initial mesh and every load when supplied. Reject coordinates outside those bounds with a clear error. When bounds are omitted, normalize each dataset independently on each load. Fixed bounds preserve visible differences in size and position across views.

## Geometry and rendering

- Give each view its own indexed `THREE.BufferGeometry`. Set its `position` attribute to a `THREE.BufferAttribute` with the normalized `Float32Array` and item size `3`. Set its index to a separate `THREE.BufferAttribute(sharedIndices, 1)` that wraps the factory's common typed array. Treat the indices as read-only. Each renderer manages its own GPU resources.
- Use `THREE.DynamicDrawUsage` for the position attribute before the first render. At creation and after a successful load, compute vertex normals for the lit mesh and refresh the bounding sphere for frustum culling. On load, validate and normalize before modifying the live geometry. Then copy the new positions into the existing position array and set `position.needsUpdate = true`.
- Use the shared material in every mesh. Add matching lighting to each scene so shape comparisons are consistent.
- Use the exact same `THREE.PerspectiveCamera` object for every render. Start with the camera looking at the origin from an oblique angle far enough away to frame the entire normalized cube. Use a square CSS viewport in every container and leave the camera aspect at `1`. Observe the viewport size with `ResizeObserver` and resize its canvas drawing buffer when needed. Skip rendering while a viewport has zero size.
- Attach a `THREE.OrbitControls` instance to each canvas with the shared camera. Enable orbit, dolly, and pan. Keep damping and auto-rotation disabled. Store the canonical orbit target in the factory. On a controls change, copy the active control's target to the factory and the other controls, and queue a redraw of all views. Copy targets without invoking other controls' change handlers. Initialize each new control from the current target and camera pose. During reset, synchronize all targets and update the camera under a guard so reset does not propagate intermediate changes.
- Coalesce redraws with `requestAnimationFrame`. A camera change redraws every live view. A mesh load or viewport resize only needs to redraw the affected view. Rendering should stop when the widget is idle.

## Sample page and checks

Show three labeled, responsive, square views of an asymmetric mesh and two coordinate variants. Define one packed triangle index array and derive the variants by changing coordinates while preserving vertex order. Compute the union bounds of all initial and replacement datasets in the demo. Pass those bounds to the factory so shifts and changes in size remain visible.

Add a button that toggles one view between two coordinate sets using `view.load()`, and a button that calls `maker.resetCamera()`. Show short instructions for drag to orbit, wheel to zoom, and right-drag to pan. Keep the example small enough that the factory construction, three `view()` calls, and `load()` call are easy to find in the HTML.

Open the demo in a browser and verify the following.

1. Orbit, pan, and zoom from each canvas. Pan in one canvas and immediately orbit in another. All views should stay aligned and the pivot should carry over.
2. Toggle the replacement mesh several times after moving the camera. Only the selected mesh should change, and its canvas and camera pose should remain stable.
3. Resize the page across the layout breakpoint. Canvases should stay square and display the same perspective.
4. Try an invalid vertex count and an out-of-bounds coordinate. A failed load should report the problem and preserve the currently displayed mesh.
5. Dispose one view and continue interacting with the others. Dispose the factory and confirm its canvases and event handlers are cleaned up.
