(function () {
  "use strict";

  function isTypedArray(value) {
    return ArrayBuffer.isView(value) && !(value instanceof DataView);
  }

  function asArrayLikeNumbers(input, name) {
    if (!Array.isArray(input) && !isTypedArray(input)) {
      throw new TypeError(name + " must be a numeric array or typed array.");
    }
    return input;
  }

  function validateFiniteNumber(value, label) {
    if (typeof value !== "number" || !Number.isFinite(value)) {
      throw new TypeError(label + " must be a finite number.");
    }
  }

  function validateBounds(bounds) {
    if (!bounds || typeof bounds !== "object") {
      throw new TypeError("bounds must be an object with min and max arrays.");
    }
    var min = bounds.min;
    var max = bounds.max;
    if (!Array.isArray(min) || !Array.isArray(max) || min.length !== 3 || max.length !== 3) {
      throw new TypeError("bounds.min and bounds.max must be arrays of three finite numbers.");
    }
    var out = { min: [0, 0, 0], max: [0, 0, 0] };
    for (var i = 0; i < 3; i += 1) {
      validateFiniteNumber(min[i], "bounds.min[" + i + "]");
      validateFiniteNumber(max[i], "bounds.max[" + i + "]");
      if (min[i] > max[i]) {
        throw new RangeError("bounds.min[" + i + "] must be <= bounds.max[" + i + "].");
      }
      out.min[i] = min[i];
      out.max[i] = max[i];
    }
    return out;
  }

  function normalizeVerticesInternal(vertices, bounds, enforceBounds) {
    var source = asArrayLikeNumbers(vertices, "vertices");
    if (source.length === 0 || source.length % 3 !== 0) {
      throw new RangeError("vertices must be a non-empty flat array with length divisible by 3.");
    }

    var i;
    var minX;
    var minY;
    var minZ;
    var maxX;
    var maxY;
    var maxZ;
    var fixed = null;

    if (bounds !== undefined && bounds !== null) {
      fixed = validateBounds(bounds);
      minX = fixed.min[0];
      minY = fixed.min[1];
      minZ = fixed.min[2];
      maxX = fixed.max[0];
      maxY = fixed.max[1];
      maxZ = fixed.max[2];
    } else {
      minX = Infinity;
      minY = Infinity;
      minZ = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      maxZ = -Infinity;
      for (i = 0; i < source.length; i += 3) {
        var x = source[i];
        var y = source[i + 1];
        var z = source[i + 2];
        validateFiniteNumber(x, "vertices[" + i + "]");
        validateFiniteNumber(y, "vertices[" + (i + 1) + "]");
        validateFiniteNumber(z, "vertices[" + (i + 2) + "]");
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }
    }

    var centerX = 0.5 * (minX + maxX);
    var centerY = 0.5 * (minY + maxY);
    var centerZ = 0.5 * (minZ + maxZ);
    var extentX = maxX - minX;
    var extentY = maxY - minY;
    var extentZ = maxZ - minZ;
    var maxExtent = Math.max(extentX, extentY, extentZ);
    var scale = maxExtent > 0 ? 2 / maxExtent : 1;
    var out = new Float32Array(source.length);

    for (i = 0; i < source.length; i += 3) {
      var vx = source[i];
      var vy = source[i + 1];
      var vz = source[i + 2];
      validateFiniteNumber(vx, "vertices[" + i + "]");
      validateFiniteNumber(vy, "vertices[" + (i + 1) + "]");
      validateFiniteNumber(vz, "vertices[" + (i + 2) + "]");

      if (fixed && enforceBounds) {
        if (
          vx < minX || vx > maxX ||
          vy < minY || vy > maxY ||
          vz < minZ || vz > maxZ
        ) {
          throw new RangeError(
            "vertices contain coordinates outside fixed bounds at vertex " + (i / 3) + "."
          );
        }
      }

      out[i] = (vx - centerX) * scale;
      out[i + 1] = (vy - centerY) * scale;
      out[i + 2] = (vz - centerZ) * scale;
    }

    return {
      positions: out,
      center: [centerX, centerY, centerZ],
      scale: scale
    };
  }

  function normalizeVertices(vertices, bounds) {
    return normalizeVerticesInternal(vertices, bounds, false);
  }

  function copyAndValidateIndices(indices) {
    var input = asArrayLikeNumbers(indices, "indices");
    if (input.length === 0 || input.length % 3 !== 0) {
      throw new RangeError("indices must be a non-empty flat array with length divisible by 3.");
    }

    var maxIndex = -1;
    var i;
    for (i = 0; i < input.length; i += 1) {
      var idx = input[i];
      if (!Number.isInteger(idx)) {
        throw new TypeError("indices[" + i + "] must be an integer.");
      }
      if (idx < 0 || idx >= 4294967295) {
        throw new RangeError("indices[" + i + "] must be in [0, 4294967294].");
      }
      if (idx > maxIndex) {
        maxIndex = idx;
      }
    }

    var Typed = maxIndex < 65535 ? Uint16Array : Uint32Array;
    var copied = new Typed(input.length);
    for (i = 0; i < input.length; i += 1) {
      copied[i] = input[i];
    }

    return { indices: copied, maxIndex: maxIndex };
  }

  function createDefaultMaterial(wireframe) {
    return new THREE.MeshStandardMaterial({
      color: 0x7aa2ff,
      metalness: 0.1,
      roughness: 0.65,
      wireframe: !!wireframe
    });
  }

  function createViewScene(factory, container, normalizedPositions) {
    if (!(container instanceof Element)) {
      throw new TypeError("container must be a DOM element.");
    }

    var viewport = document.createElement("div");
    viewport.className = "scenemaker-viewport";
    viewport.style.width = "100%";
    viewport.style.aspectRatio = "1 / 1";
    viewport.style.position = "relative";
    viewport.style.overflow = "hidden";

    var renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(window.devicePixelRatio || 1);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    viewport.appendChild(renderer.domElement);
    container.appendChild(viewport);

    var scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf6f7fb);

    var ambient = new THREE.AmbientLight(0xffffff, 0.65);
    var key = new THREE.DirectionalLight(0xffffff, 0.8);
    key.position.set(1.2, 1.0, 1.5);
    var fill = new THREE.DirectionalLight(0xffffff, 0.35);
    fill.position.set(-1.0, -0.5, 0.4);
    scene.add(ambient);
    scene.add(key);
    scene.add(fill);

    var geometry = new THREE.BufferGeometry();
    var position = new THREE.BufferAttribute(normalizedPositions, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute("position", position);
    geometry.setIndex(new THREE.BufferAttribute(factory._indices, 1));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();

    var mesh = new THREE.Mesh(geometry, factory.material);
    scene.add(mesh);

    var controls = new THREE.OrbitControls(factory.camera, renderer.domElement);
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.enablePan = true;
    controls.enableDamping = false;
    controls.autoRotate = false;
    controls.target.copy(factory._orbitTarget);
    controls.update();

    var view = new ViewScene(
      factory,
      viewport,
      renderer,
      scene,
      geometry,
      normalizedPositions,
      mesh,
      controls
    );
    controls.addEventListener("change", function () {
      if (view._disposed) return;
      factory._onControlChange(view, controls);
    });

    if (typeof ResizeObserver === "undefined") {
      throw new Error("ResizeObserver is required by SceneMaker.");
    }
    var observer = new ResizeObserver(function () {
      if (!view._disposed) {
        factory._queueView(view);
      }
    });
    observer.observe(viewport);
    view._resizeObserver = observer;

    factory._views.add(view);
    factory._queueView(view);
    return view;
  }

  function ViewScene(factory, viewport, renderer, scene, geometry, vertexPositions, mesh, controls) {
    this._factory = factory;
    this._viewport = viewport;
    this.renderer = renderer;
    this.scene = scene;
    this.geometry = geometry;
    this.vertex_positions = vertexPositions;
    this.mesh = mesh;
    this.controls = controls;
    this._resizeObserver = null;
    this._disposed = false;
  }

  ViewScene.prototype.load = function (vertices) {
    if (this._disposed) {
      throw new Error("Cannot load vertices into a disposed view.");
    }
    var factory = this._factory;
    var normalized = factory._normalizeForFactory(vertices, "view.load");
    var position = this.geometry.getAttribute("position");
    position.array.set(normalized.positions);
    this.vertex_positions = position.array;
    position.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
    factory._queueView(this);
  };

  ViewScene.prototype.interpolate = function (fromScene, toScene, alpha) {
    if (this._disposed) {
      throw new Error("Cannot interpolate into a disposed view.");
    }
    if (!(fromScene instanceof ViewScene) || fromScene._disposed) {
      throw new TypeError("fromScene must be a live ViewScene instance.");
    }
    if (!(toScene instanceof ViewScene) || toScene._disposed) {
      throw new TypeError("toScene must be a live ViewScene instance.");
    }
    if (fromScene._factory !== this._factory || toScene._factory !== this._factory) {
      throw new RangeError("fromScene and toScene must belong to the same SceneMaker.");
    }
    validateFiniteNumber(alpha, "alpha");
    if (alpha < 0 || alpha > 1) {
      throw new RangeError("alpha must be between 0 and 1.");
    }

    var fromPositions = fromScene.vertex_positions;
    var toPositions = toScene.vertex_positions;
    if (!fromPositions || !toPositions) {
      throw new Error("fromScene and toScene must have vertex_positions.");
    }
    if (fromPositions.length !== toPositions.length) {
      throw new RangeError("fromScene and toScene must have matching vertex array lengths.");
    }

    var position = this.geometry.getAttribute("position");
    var target = position.array;
    if (target.length !== fromPositions.length) {
      throw new RangeError("Target view and source views must have matching vertex array lengths.");
    }

    var beta = 1 - alpha;
    for (var i = 0; i < target.length; i += 1) {
      target[i] = beta * fromPositions[i] + alpha * toPositions[i];
    }
    this.vertex_positions = target;
    position.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
    this._factory._queueView(this);
  };

  ViewScene.prototype.dispose = function () {
    if (this._disposed) return;
    this._disposed = true;

    this._factory._views.delete(this);
    this._factory._dirtyViews.delete(this);

    if (this._resizeObserver) {
      this._resizeObserver.disconnect();
      this._resizeObserver = null;
    }

    this.controls.dispose();
    this.geometry.dispose();
    this.renderer.dispose();

    if (this._viewport && this._viewport.parentNode) {
      this._viewport.parentNode.removeChild(this._viewport);
    }
  };

  function SceneMaker(indices, options) {
    if (!(this instanceof SceneMaker)) {
      return new SceneMaker(indices, options);
    }
    if (typeof THREE === "undefined" || !THREE.OrbitControls) {
      throw new Error("SceneMaker requires THREE and THREE.OrbitControls.");
    }

    options = options || {};
    var validated = copyAndValidateIndices(indices);
    this._indices = validated.indices;
    this._maxIndex = validated.maxIndex;
    this._bounds = options.bounds !== undefined ? validateBounds(options.bounds) : null;

    this._customMaterial = options.material || null;
    this._defaultMaterial = options.material || createDefaultMaterial(false);
    this._wireframeMaterial = createDefaultMaterial(true);
    this.material = this._defaultMaterial;
    this._wireframeEnabled = false;

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.01, 100);
    this._initialCameraPosition = new THREE.Vector3(2.3, 1.9, 2.5);
    this._initialCameraUp = new THREE.Vector3(0, 1, 0);
    this._initialTarget = new THREE.Vector3(0, 0, 0);
    this.camera.position.copy(this._initialCameraPosition);
    this.camera.up.copy(this._initialCameraUp);
    this.camera.lookAt(this._initialTarget);

    this._orbitTarget = this._initialTarget.clone();
    this._views = new Set();
    this._vertexCount = null;
    this._rafId = null;
    this._dirtyViews = new Set();
    this._redrawAll = false;
    this._suspendControlSync = false;
    this._disposed = false;
  }

  SceneMaker.prototype._ensureNotDisposed = function () {
    if (this._disposed) {
      throw new Error("SceneMaker has been disposed.");
    }
  };

  SceneMaker.prototype._normalizeForFactory = function (vertices, sourceName) {
    var normalized = normalizeVerticesInternal(vertices, this._bounds || undefined, !!this._bounds);
    var vertexCount = normalized.positions.length / 3;

    if (this._vertexCount === null) {
      this._vertexCount = vertexCount;
    } else if (vertexCount !== this._vertexCount) {
      throw new RangeError(
        sourceName +
          " requires exactly " +
          this._vertexCount +
          " vertices, but received " +
          vertexCount +
          "."
      );
    }

    if (this._maxIndex >= vertexCount) {
      throw new RangeError(
        "Index buffer references vertex " +
          this._maxIndex +
          ", but only " +
          vertexCount +
          " vertices were provided."
      );
    }
    return normalized;
  };

  SceneMaker.prototype._scheduleRender = function () {
    if (this._rafId !== null || this._disposed) return;
    var self = this;
    this._rafId = window.requestAnimationFrame(function () {
      self._rafId = null;
      self._renderQueued();
    });
  };

  SceneMaker.prototype._queueView = function (view) {
    if (this._disposed) return;
    if (view._disposed) return;
    this._dirtyViews.add(view);
    this._scheduleRender();
  };

  SceneMaker.prototype._queueAll = function () {
    if (this._disposed) return;
    this._redrawAll = true;
    this._scheduleRender();
  };

  SceneMaker.prototype._renderView = function (view) {
    if (view._disposed) return;
    var viewport = view._viewport;
    var width = viewport.clientWidth | 0;
    var height = viewport.clientHeight | 0;
    if (width <= 0 || height <= 0) return;

    var renderer = view.renderer;
    var currentSize = renderer.getSize(new THREE.Vector2());
    if (currentSize.x !== width || currentSize.y !== height) {
      renderer.setSize(width, height, false);
    }
    renderer.render(view.scene, this.camera);
  };

  SceneMaker.prototype._renderQueued = function () {
    if (this._disposed) return;
    if (this._redrawAll) {
      this._redrawAll = false;
      var all = Array.from(this._views);
      for (var i = 0; i < all.length; i += 1) {
        this._renderView(all[i]);
      }
      this._dirtyViews.clear();
      return;
    }

    var list = Array.from(this._dirtyViews);
    this._dirtyViews.clear();
    for (var j = 0; j < list.length; j += 1) {
      this._renderView(list[j]);
    }
  };

  SceneMaker.prototype._onControlChange = function (sourceView, sourceControl) {
    this._ensureNotDisposed();
    if (this._suspendControlSync) return;

    this._orbitTarget.copy(sourceControl.target);
    this._suspendControlSync = true;
    try {
      this._views.forEach(function (view) {
        if (view === sourceView || view._disposed) return;
        view.controls.target.copy(sourceControl.target);
      });
    } finally {
      this._suspendControlSync = false;
    }
    this._queueAll();
  };

  SceneMaker.prototype.view = function (container, vertices) {
    this._ensureNotDisposed();
    var normalized = this._normalizeForFactory(vertices, "maker.view");
    return createViewScene(this, container, normalized.positions);
  };

  SceneMaker.prototype.resetCamera = function () {
    this._ensureNotDisposed();
    this._suspendControlSync = true;
    try {
      this.camera.position.copy(this._initialCameraPosition);
      this.camera.up.copy(this._initialCameraUp);
      this._orbitTarget.copy(this._initialTarget);
      this.camera.lookAt(this._orbitTarget);

      this._views.forEach(
        function (view) {
          if (view._disposed) return;
          view.controls.target.copy(this._orbitTarget);
          view.controls.update();
        }.bind(this)
      );
    } finally {
      this._suspendControlSync = false;
    }
    this._queueAll();
  };

  SceneMaker.prototype.wireframe = function (enabled) {
    this._ensureNotDisposed();
    if (typeof enabled !== "boolean") {
      throw new TypeError("enabled must be a boolean.");
    }

    this._wireframeEnabled = enabled;
    this.material = enabled ? this._wireframeMaterial : this._defaultMaterial;
    this._views.forEach(
      function (view) {
        if (view._disposed) return;
        view.mesh.material = this.material;
      }.bind(this)
    );
    this._queueAll();
  };

  SceneMaker.prototype.dispose = function () {
    if (this._disposed) return;
    this._disposed = true;

    if (this._rafId !== null) {
      window.cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._dirtyViews.clear();
    this._redrawAll = false;

    var views = Array.from(this._views);
    for (var i = 0; i < views.length; i += 1) {
      views[i].dispose();
    }
    this._views.clear();

    if (this._defaultMaterial !== this._customMaterial && this._defaultMaterial) {
      this._defaultMaterial.dispose();
    }
    if (this._wireframeMaterial && this._wireframeMaterial !== this._defaultMaterial) {
      this._wireframeMaterial.dispose();
    }
  };

  window.normalizeVertices = normalizeVertices;
  window.SceneMaker = SceneMaker;
})();
