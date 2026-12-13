(function (root) {
  'use strict';

  var VERTEX_SHADER_SOLID =
    'attribute vec3 aPosition;\n' +
    'attribute vec3 aNormal;\n' +
    'uniform mat4 uViewProj;\n' +
    'varying vec3 vNormal;\n' +
    'varying vec3 vWorldPos;\n' +
    'void main() {\n' +
    '  vNormal = aNormal;\n' +
    '  vWorldPos = aPosition;\n' +
    '  gl_Position = uViewProj * vec4(aPosition, 1.0);\n' +
    '}\n';

  var FRAGMENT_SHADER_SOLID =
    'precision mediump float;\n' +
    'varying vec3 vNormal;\n' +
    'varying vec3 vWorldPos;\n' +
    'uniform vec3 uBaseColor;\n' +
    'uniform vec3 uCameraPos;\n' +
    'uniform float uAlpha;\n' +
    'void main() {\n' +
    '  vec3 n = normalize(vNormal);\n' +
    '  if (!gl_FrontFacing) {\n' +
    '    n = -n;\n' +
    '  }\n' +
    '  vec3 viewDir = normalize(uCameraPos - vWorldPos);\n' +
    '  vec3 keyDir = normalize(vec3(0.58, -0.45, 0.68));\n' +
    '  vec3 fillDir = normalize(vec3(-0.65, 0.55, 0.35));\n' +
    '  vec3 rimDir = normalize(vec3(-0.20, -0.80, -0.40));\n' +
    '  float keyDiff = max(dot(n, keyDir), 0.0);\n' +
    '  float fillDiff = max(dot(n, fillDir), 0.0);\n' +
    '  float rimDiff = max(dot(n, rimDir), 0.0);\n' +
    '  vec3 halfVec = normalize(keyDir + viewDir);\n' +
    '  float spec = pow(max(dot(n, halfVec), 0.0), 36.0) * 0.24;\n' +
    '  float light = 0.24 + keyDiff * 0.68 + fillDiff * 0.26 + rimDiff * 0.14;\n' +
    '  vec3 color = uBaseColor * light + vec3(spec);\n' +
    '  gl_FragColor = vec4(clamp(color, 0.0, 1.0), uAlpha);\n' +
    '}\n';

  var VERTEX_SHADER_LINE =
    'attribute vec3 aPosition;\n' +
    'attribute vec4 aColor;\n' +
    'uniform mat4 uViewProj;\n' +
    'varying vec4 vColor;\n' +
    'void main() {\n' +
    '  vColor = aColor;\n' +
    '  gl_Position = uViewProj * vec4(aPosition, 1.0);\n' +
    '}\n';

  var FRAGMENT_SHADER_LINE =
    'precision mediump float;\n' +
    'varying vec4 vColor;\n' +
    'uniform float uUseUniformColor;\n' +
    'uniform vec4 uColor;\n' +
    'void main() {\n' +
    '  gl_FragColor = mix(vColor, uColor, uUseUniformColor);\n' +
    '}\n';

  function compileShader(gl, type, source) {
    var shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      var info = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('Shader compile failed: ' + info);
    }
    return shader;
  }

  function createProgram(gl, vsSrc, fsSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      var info = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed: ' + info);
    }
    return prog;
  }

  function createPerspectiveMatrix(fovyRad, aspect, near, far) {
    var f = 1.0 / Math.tan(fovyRad / 2);
    var nf = 1 / (near - far);
    var out = new Float32Array(16);
    out[0] = f / aspect;
    out[5] = f;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[14] = 2 * far * near * nf;
    return out;
  }

  function createLookAtMatrix(eye, target, up) {
    var zx = eye[0] - target[0];
    var zy = eye[1] - target[1];
    var zz = eye[2] - target[2];
    var zLen = Math.hypot(zx, zy, zz) || 1;
    zx /= zLen;
    zy /= zLen;
    zz /= zLen;

    var xx = up[1] * zz - up[2] * zy;
    var xy = up[2] * zx - up[0] * zz;
    var xz = up[0] * zy - up[1] * zx;
    var xLen = Math.hypot(xx, xy, xz) || 1;
    xx /= xLen;
    xy /= xLen;
    xz /= xLen;

    var yx = zy * xz - zz * xy;
    var yy = zz * xx - zx * xz;
    var yz = zx * xy - zy * xx;

    var out = new Float32Array(16);
    out[0] = xx;
    out[1] = yx;
    out[2] = zx;
    out[3] = 0;

    out[4] = xy;
    out[5] = yy;
    out[6] = zy;
    out[7] = 0;

    out[8] = xz;
    out[9] = yz;
    out[10] = zz;
    out[11] = 0;

    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  }

  function multiplyMat4(a, b) {
    var out = new Float32Array(16);
    for (var col = 0; col < 4; col++) {
      var b0 = b[col * 4];
      var b1 = b[col * 4 + 1];
      var b2 = b[col * 4 + 2];
      var b3 = b[col * 4 + 3];
      out[col * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      out[col * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      out[col * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      out[col * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return out;
  }

  function buildReferenceCylinderGeometry(radiusMm, lengthMm, segments) {
    var segs = segments || 64;
    var triPositions = new Float32Array(segs * 2 * 9);
    var triNormals = new Float32Array(segs * 2 * 9);
    var linePositions = new Float32Array((segs * 2 + 8) * 6);

    var tp = 0;
    var tn = 0;
    var lp = 0;

    for (var i = 0; i < segs; i++) {
      var a0 = (2 * Math.PI * i) / segs;
      var a1 = (2 * Math.PI * ((i + 1) % segs)) / segs;
      var c0 = Math.cos(a0);
      var s0 = Math.sin(a0);
      var c1 = Math.cos(a1);
      var s1 = Math.sin(a1);

      var x0 = radiusMm * c0;
      var y0 = radiusMm * s0;
      var x1 = radiusMm * c1;
      var y1 = radiusMm * s1;

      var nx = Math.cos((a0 + a1) * 0.5);
      var ny = Math.sin((a0 + a1) * 0.5);

      // Triangle 1
      triPositions[tp++] = x0; triPositions[tp++] = y0; triPositions[tp++] = 0;
      triPositions[tp++] = x1; triPositions[tp++] = y1; triPositions[tp++] = 0;
      triPositions[tp++] = x1; triPositions[tp++] = y1; triPositions[tp++] = lengthMm;

      // Triangle 2
      triPositions[tp++] = x0; triPositions[tp++] = y0; triPositions[tp++] = 0;
      triPositions[tp++] = x1; triPositions[tp++] = y1; triPositions[tp++] = lengthMm;
      triPositions[tp++] = x0; triPositions[tp++] = y0; triPositions[tp++] = lengthMm;

      for (var k = 0; k < 6; k++) {
        triNormals[tn++] = nx;
        triNormals[tn++] = ny;
        triNormals[tn++] = 0;
      }

      // Bottom & top circle lines
      linePositions[lp++] = x0; linePositions[lp++] = y0; linePositions[lp++] = 0;
      linePositions[lp++] = x1; linePositions[lp++] = y1; linePositions[lp++] = 0;

      linePositions[lp++] = x0; linePositions[lp++] = y0; linePositions[lp++] = lengthMm;
      linePositions[lp++] = x1; linePositions[lp++] = y1; linePositions[lp++] = lengthMm;
    }

    for (var v = 0; v < 8; v++) {
      var av = (2 * Math.PI * v) / 8;
      var vx = radiusMm * Math.cos(av);
      var vy = radiusMm * Math.sin(av);
      linePositions[lp++] = vx; linePositions[lp++] = vy; linePositions[lp++] = 0;
      linePositions[lp++] = vx; linePositions[lp++] = vy; linePositions[lp++] = lengthMm;
    }

    return {
      triPositions: triPositions,
      triNormals: triNormals,
      triVertexCount: segs * 6,
      linePositions: linePositions,
      lineVertexCount: (segs * 2 + 8) * 2
    };
  }

  function buildGridAndAxesGeometry(radiusMm) {
    var extent = Math.max(Math.ceil((radiusMm * 2.2) / 10) * 10, 40);
    var step = 10;
    if (extent > 200) step = 20;
    if (extent > 500) step = 50;

    var lines = [];
    function pushLine(x1, y1, z1, x2, y2, z2, r, g, b, a) {
      lines.push(x1, y1, z1, r, g, b, a, x2, y2, z2, r, g, b, a);
    }

    for (var coord = -extent; coord <= extent + 1e-6; coord += step) {
      var isMajor = Math.abs(Math.round(coord / (step * 5)) * (step * 5) - coord) < 1e-3;
      var isCenter = Math.abs(coord) < 1e-3;
      if (isCenter) continue;
      var c = isMajor ? 0.24 : 0.16;
      var alpha = isMajor ? 0.75 : 0.48;
      pushLine(coord, -extent, 0, coord, extent, 0, c, c + 0.04, c + 0.1, alpha);
      pushLine(-extent, coord, 0, extent, coord, 0, c, c + 0.04, c + 0.1, alpha);
    }

    var axisLen = extent * 1.05;
    // X axis (red)
    pushLine(-extent, 0, 0, 0, 0, 0, 0.28, 0.2, 0.22, 0.65);
    pushLine(0, 0, 0, axisLen, 0, 0, 0.94, 0.32, 0.32, 0.95);
    // Y axis (green)
    pushLine(0, -extent, 0, 0, 0, 0, 0.2, 0.28, 0.22, 0.65);
    pushLine(0, 0, 0, 0, axisLen, 0, 0.22, 0.85, 0.48, 0.95);
    // Z axis (blue)
    pushLine(0, 0, 0, 0, 0, Math.max(axisLen * 0.6, 30), 0.3, 0.62, 0.98, 0.95);

    var pos = new Float32Array((lines.length / 7) * 3);
    var col = new Float32Array((lines.length / 7) * 4);
    for (var i = 0, vi = 0; i < lines.length; i += 7, vi++) {
      pos[vi * 3] = lines[i];
      pos[vi * 3 + 1] = lines[i + 1];
      pos[vi * 3 + 2] = lines[i + 2];
      col[vi * 4] = lines[i + 3];
      col[vi * 4 + 1] = lines[i + 4];
      col[vi * 4 + 2] = lines[i + 5];
      col[vi * 4 + 3] = lines[i + 6];
    }

    return {
      positions: pos,
      colors: col,
      vertexCount: lines.length / 7
    };
  }

  function PolygonTubeViewer(canvas) {
    this.canvas = canvas;
    this.mesh = null;
    this.cylGeom = null;
    this.gridGeom = null;

    this.options = {
      showCylinder: true,
      showEdges: true,
      showWireframe: false,
      showGrid: true
    };

    this.camera = {
      azimuth: -Math.PI * 0.28,
      elevation: Math.PI * 0.19,
      distance: 220,
      target: [0, 0, 50],
      fovyRad: (38 * Math.PI) / 180
    };

    this.hasAutoFitted = false;
    this.rafPending = false;
    this.pointerState = {
      activePointers: {},
      mode: null,
      lastX: 0,
      lastY: 0,
      lastPinchDist: 0
    };

    this.initRenderer();
    this.bindEvents();
  }

  PolygonTubeViewer.prototype.initRenderer = function () {
    var opts = { antialias: true, alpha: false, preserveDrawingBuffer: true };
    var gl = null;
    try {
      gl = this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
    } catch (err) {
      gl = null;
    }

    if (gl) {
      this.mode = 'webgl';
      this.gl = gl;
      this.solidProg = createProgram(gl, VERTEX_SHADER_SOLID, FRAGMENT_SHADER_SOLID);
      this.lineProg = createProgram(gl, VERTEX_SHADER_LINE, FRAGMENT_SHADER_LINE);

      this.solidLocs = {
        aPosition: gl.getAttribLocation(this.solidProg, 'aPosition'),
        aNormal: gl.getAttribLocation(this.solidProg, 'aNormal'),
        uViewProj: gl.getUniformLocation(this.solidProg, 'uViewProj'),
        uBaseColor: gl.getUniformLocation(this.solidProg, 'uBaseColor'),
        uCameraPos: gl.getUniformLocation(this.solidProg, 'uCameraPos'),
        uAlpha: gl.getUniformLocation(this.solidProg, 'uAlpha')
      };

      this.lineLocs = {
        aPosition: gl.getAttribLocation(this.lineProg, 'aPosition'),
        aColor: gl.getAttribLocation(this.lineProg, 'aColor'),
        uViewProj: gl.getUniformLocation(this.lineProg, 'uViewProj'),
        uUseUniformColor: gl.getUniformLocation(this.lineProg, 'uUseUniformColor'),
        uColor: gl.getUniformLocation(this.lineProg, 'uColor')
      };

      this.buffers = {
        tubePos: gl.createBuffer(),
        tubeNorm: gl.createBuffer(),
        featPos: gl.createBuffer(),
        wirePos: gl.createBuffer(),
        cylPos: gl.createBuffer(),
        cylNorm: gl.createBuffer(),
        cylLinePos: gl.createBuffer(),
        gridPos: gl.createBuffer(),
        gridCol: gl.createBuffer()
      };
    } else {
      this.mode = '2d';
      this.ctx = this.canvas.getContext('2d');
    }
  };

  PolygonTubeViewer.prototype.bindEvents = function () {
    var self = this;
    var canvas = this.canvas;

    canvas.addEventListener('contextmenu', function (e) {
      e.preventDefault();
    });

    canvas.addEventListener('pointerdown', function (e) {
      canvas.setPointerCapture(e.pointerId);
      self.pointerState.activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(self.pointerState.activePointers);
      if (ids.length === 1) {
        self.pointerState.mode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
        self.pointerState.lastX = e.clientX;
        self.pointerState.lastY = e.clientY;
      } else if (ids.length === 2) {
        self.pointerState.mode = 'pinch';
        var p1 = self.pointerState.activePointers[ids[0]];
        var p2 = self.pointerState.activePointers[ids[1]];
        self.pointerState.lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      }
    });

    canvas.addEventListener('pointermove', function (e) {
      if (!self.pointerState.activePointers[e.pointerId]) return;
      self.pointerState.activePointers[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(self.pointerState.activePointers);

      if (ids.length === 2 && self.pointerState.mode === 'pinch') {
        var p1 = self.pointerState.activePointers[ids[0]];
        var p2 = self.pointerState.activePointers[ids[1]];
        var dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
        if (self.pointerState.lastPinchDist > 0 && dist > 0) {
          var factor = self.pointerState.lastPinchDist / dist;
          self.zoomBy(factor);
        }
        self.pointerState.lastPinchDist = dist;
        return;
      }

      var dx = e.clientX - self.pointerState.lastX;
      var dy = e.clientY - self.pointerState.lastY;
      self.pointerState.lastX = e.clientX;
      self.pointerState.lastY = e.clientY;

      if (self.pointerState.mode === 'orbit') {
        self.camera.azimuth -= dx * 0.0085;
        self.camera.elevation += dy * 0.0085;
        var limit = Math.PI / 2 - 0.008;
        if (self.camera.elevation > limit) self.camera.elevation = limit;
        if (self.camera.elevation < -limit) self.camera.elevation = -limit;
        self.requestRender();
      } else if (self.pointerState.mode === 'pan') {
        self.panScreen(dx, dy);
      }
    });

    function endPointer(e) {
      delete self.pointerState.activePointers[e.pointerId];
      var ids = Object.keys(self.pointerState.activePointers);
      if (ids.length === 1) {
        var remaining = self.pointerState.activePointers[ids[0]];
        self.pointerState.mode = 'orbit';
        self.pointerState.lastX = remaining.x;
        self.pointerState.lastY = remaining.y;
      } else if (ids.length === 0) {
        self.pointerState.mode = null;
      }
    }

    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);

    canvas.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        var scale = Math.exp(e.deltaY * 0.0012);
        self.zoomBy(scale);
      },
      { passive: false }
    );

    canvas.addEventListener('dblclick', function () {
      self.setViewPreset('reset');
    });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(function () {
        self.resize();
      });
      this.resizeObserver.observe(canvas.parentElement || canvas);
    } else {
      window.addEventListener('resize', function () {
        self.resize();
      });
    }
  };

  PolygonTubeViewer.prototype.panScreen = function (dx, dy) {
    var eye = this.getEyePosition();
    var target = this.camera.target;
    var fx = target[0] - eye[0];
    var fy = target[1] - eye[1];
    var fz = target[2] - eye[2];
    var fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen;
    fy /= fLen;
    fz /= fLen;

    // right = normalize(forward x worldUp)
    var rx = fy * 1 - fz * 0;
    var ry = fz * 0 - fx * 1;
    var rz = fx * 0 - fy * 0;
    var rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen;
    ry /= rLen;
    rz /= rLen;

    // camUp = right x forward
    var ux = ry * fz - rz * fy;
    var uy = rz * fx - rx * fz;
    var uz = rx * fy - ry * fx;

    var rect = this.canvas.getBoundingClientRect();
    var height = rect.height || 500;
    var worldPerPx = (2 * this.camera.distance * Math.tan(this.camera.fovyRad * 0.5)) / height;

    this.camera.target[0] += (-rx * dx + ux * dy) * worldPerPx;
    this.camera.target[1] += (-ry * dx + uy * dy) * worldPerPx;
    this.camera.target[2] += (-rz * dx + uz * dy) * worldPerPx;
    this.requestRender();
  };

  PolygonTubeViewer.prototype.zoomBy = function (factor) {
    var minDist = this.mesh ? Math.max(this.mesh.bounds.boundingRadius * 0.25, 5) : 5;
    var maxDist = this.mesh ? Math.max(this.mesh.bounds.boundingRadius * 20, 4000) : 4000;
    this.camera.distance = Math.min(maxDist, Math.max(minDist, this.camera.distance * factor));
    this.requestRender();
  };

  PolygonTubeViewer.prototype.getEyePosition = function () {
    var cosE = Math.cos(this.camera.elevation);
    var sinE = Math.sin(this.camera.elevation);
    var cosA = Math.cos(this.camera.azimuth);
    var sinA = Math.sin(this.camera.azimuth);
    return [
      this.camera.target[0] + this.camera.distance * cosE * cosA,
      this.camera.target[1] + this.camera.distance * cosE * sinA,
      this.camera.target[2] + this.camera.distance * sinE
    ];
  };

  PolygonTubeViewer.prototype.fitToModel = function () {
    if (!this.mesh) return;
    var b = this.mesh.bounds;
    this.camera.target = [b.center[0], b.center[1], b.center[2]];
    var r = Math.max(b.boundingRadius, 10);
    this.camera.distance = (r / Math.sin(this.camera.fovyRad * 0.5)) * 1.15;
  };

  PolygonTubeViewer.prototype.setViewPreset = function (preset) {
    if (preset === 'iso' || preset === 'reset') {
      this.camera.azimuth = -Math.PI * 0.28;
      this.camera.elevation = Math.PI * 0.19;
      if (preset === 'reset') {
        this.fitToModel();
      }
    } else if (preset === 'top') {
      this.camera.azimuth = -Math.PI * 0.5;
      this.camera.elevation = Math.PI / 2 - 0.008;
      this.fitToModel();
    } else if (preset === 'front') {
      this.camera.azimuth = -Math.PI * 0.5;
      this.camera.elevation = 0.0;
      this.fitToModel();
    } else if (preset === 'side') {
      this.camera.azimuth = 0.0;
      this.camera.elevation = 0.0;
      this.fitToModel();
    }
    this.requestRender();
  };

  PolygonTubeViewer.prototype.setOptions = function (partial) {
    for (var key in partial) {
      if (Object.prototype.hasOwnProperty.call(partial, key)) {
        this.options[key] = Boolean(partial[key]);
      }
    }
    this.requestRender();
  };

  PolygonTubeViewer.prototype.setMesh = function (mesh, autoFit) {
    var prevZ = this.mesh ? this.mesh.bounds.center[2] : null;
    this.mesh = mesh;
    this.cylGeom = buildReferenceCylinderGeometry(
      mesh.metrics.outerRadiusMm,
      mesh.metrics.lengthMm,
      64
    );
    this.gridGeom = buildGridAndAxesGeometry(mesh.metrics.outerRadiusMm);

    if (this.mode === 'webgl') {
      var gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.tubePos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.tubeNorm);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.featPos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.featureEdges, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.wirePos);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.wireframeEdges, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylPos);
      gl.bufferData(gl.ARRAY_BUFFER, this.cylGeom.triPositions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylNorm);
      gl.bufferData(gl.ARRAY_BUFFER, this.cylGeom.triNormals, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylLinePos);
      gl.bufferData(gl.ARRAY_BUFFER, this.cylGeom.linePositions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gridPos);
      gl.bufferData(gl.ARRAY_BUFFER, this.gridGeom.positions, gl.STATIC_DRAW);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gridCol);
      gl.bufferData(gl.ARRAY_BUFFER, this.gridGeom.colors, gl.STATIC_DRAW);
    }

    if (!this.hasAutoFitted || autoFit) {
      this.fitToModel();
      this.hasAutoFitted = true;
    } else if (prevZ !== null) {
      // Keep camera centered vertically as tube length changes
      this.camera.target[2] += mesh.bounds.center[2] - prevZ;
    }

    this.resize();
    this.requestRender();
  };

  PolygonTubeViewer.prototype.resize = function () {
    var parent = this.canvas.parentElement;
    var w = parent ? parent.clientWidth : this.canvas.clientWidth || 800;
    var h = parent ? parent.clientHeight : this.canvas.clientHeight || 600;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var pw = Math.max(1, Math.floor(w * dpr));
    var ph = Math.max(1, Math.floor(h * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.requestRender();
  };

  PolygonTubeViewer.prototype.requestRender = function () {
    if (this.rafPending) return;
    var self = this;
    this.rafPending = true;
    requestAnimationFrame(function () {
      self.rafPending = false;
      self.render();
    });
  };

  PolygonTubeViewer.prototype.render = function () {
    if (this.mode === 'webgl') {
      this.renderWebGL();
    } else {
      this.renderCanvas2D();
    }
  };

  PolygonTubeViewer.prototype.computeMatrices = function () {
    var w = this.canvas.width || 1;
    var h = this.canvas.height || 1;
    var aspect = w / h;
    var r = this.mesh ? this.mesh.bounds.boundingRadius : 100;
    var dist = this.camera.distance;
    var near = Math.max(0.2, dist - r * 3.0);
    var far = Math.max(near + 100, dist + r * 5.0 + 1000);
    var proj = createPerspectiveMatrix(this.camera.fovyRad, aspect, near, far);
    var eye = this.getEyePosition();
    var view = createLookAtMatrix(eye, this.camera.target, [0, 0, 1]);
    var viewProj = multiplyMat4(proj, view);
    return { eye: eye, viewProj: viewProj, view: view };
  };

  PolygonTubeViewer.prototype.renderWebGL = function () {
    var gl = this.gl;
    var w = this.canvas.width;
    var h = this.canvas.height;
    gl.viewport(0, 0, w, h);

    gl.clearColor(0.043, 0.067, 0.125, 1.0); // #0b1120
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    if (!this.mesh) return;

    var mats = this.computeMatrices();
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);

    // 1. Grid & origin axes
    if (this.options.showGrid && this.gridGeom) {
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLocs.uViewProj, false, mats.viewProj);
      gl.uniform1f(this.lineLocs.uUseUniformColor, 0.0);

      gl.enableVertexAttribArray(this.lineLocs.aPosition);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gridPos);
      gl.vertexAttribPointer(this.lineLocs.aPosition, 3, gl.FLOAT, false, 0, 0);

      gl.enableVertexAttribArray(this.lineLocs.aColor);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gridCol);
      gl.vertexAttribPointer(this.lineLocs.aColor, 4, gl.FLOAT, false, 0, 0);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.LINES, 0, this.gridGeom.vertexCount);
      gl.disable(gl.BLEND);
    }

    // 2. Solid tube mesh with polygon offset
    gl.useProgram(this.solidProg);
    gl.uniformMatrix4fv(this.solidLocs.uViewProj, false, mats.viewProj);
    gl.uniform3f(this.solidLocs.uBaseColor, 0.36, 0.68, 0.94);
    gl.uniform3fv(this.solidLocs.uCameraPos, mats.eye);
    gl.uniform1f(this.solidLocs.uAlpha, 1.0);

    gl.enableVertexAttribArray(this.solidLocs.aPosition);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.tubePos);
    gl.vertexAttribPointer(this.solidLocs.aPosition, 3, gl.FLOAT, false, 0, 0);

    gl.enableVertexAttribArray(this.solidLocs.aNormal);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.tubeNorm);
    gl.vertexAttribPointer(this.solidLocs.aNormal, 3, gl.FLOAT, false, 0, 0);

    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.0, 1.0);
    gl.drawArrays(gl.TRIANGLES, 0, this.mesh.triangles.length * 3);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 3. CAD feature edges
    if (this.options.showEdges) {
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLocs.uViewProj, false, mats.viewProj);
      gl.uniform1f(this.lineLocs.uUseUniformColor, 1.0);
      gl.uniform4f(this.lineLocs.uColor, 0.04, 0.08, 0.16, 0.92);

      gl.disableVertexAttribArray(this.lineLocs.aColor);
      gl.enableVertexAttribArray(this.lineLocs.aPosition);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.featPos);
      gl.vertexAttribPointer(this.lineLocs.aPosition, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, this.mesh.featureEdges.length / 3);
    }

    // 4. Optional triangle wireframe overlay
    if (this.options.showWireframe) {
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLocs.uViewProj, false, mats.viewProj);
      gl.uniform1f(this.lineLocs.uUseUniformColor, 1.0);
      gl.uniform4f(this.lineLocs.uColor, 0.92, 0.96, 1.0, 0.35);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.disableVertexAttribArray(this.lineLocs.aColor);
      gl.enableVertexAttribArray(this.lineLocs.aPosition);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.wirePos);
      gl.vertexAttribPointer(this.lineLocs.aPosition, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, this.mesh.wireframeEdges.length / 3);
      gl.disable(gl.BLEND);
    }

    // 5. Reference circumscribing cylinder
    if (this.options.showCylinder && this.cylGeom) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

      // Guide rings + vertical struts
      gl.useProgram(this.lineProg);
      gl.uniformMatrix4fv(this.lineLocs.uViewProj, false, mats.viewProj);
      gl.uniform1f(this.lineLocs.uUseUniformColor, 1.0);
      gl.uniform4f(this.lineLocs.uColor, 0.22, 0.74, 0.97, 0.58);

      gl.disableVertexAttribArray(this.lineLocs.aColor);
      gl.enableVertexAttribArray(this.lineLocs.aPosition);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylLinePos);
      gl.vertexAttribPointer(this.lineLocs.aPosition, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, this.cylGeom.lineVertexCount);

      // Translucent cylinder shell
      gl.depthMask(false);
      gl.useProgram(this.solidProg);
      gl.uniformMatrix4fv(this.solidLocs.uViewProj, false, mats.viewProj);
      gl.uniform3f(this.solidLocs.uBaseColor, 0.22, 0.74, 0.97);
      gl.uniform3fv(this.solidLocs.uCameraPos, mats.eye);
      gl.uniform1f(this.solidLocs.uAlpha, 0.12);

      gl.enableVertexAttribArray(this.solidLocs.aPosition);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylPos);
      gl.vertexAttribPointer(this.solidLocs.aPosition, 3, gl.FLOAT, false, 0, 0);

      gl.enableVertexAttribArray(this.solidLocs.aNormal);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.cylNorm);
      gl.vertexAttribPointer(this.solidLocs.aNormal, 3, gl.FLOAT, false, 0, 0);

      gl.drawArrays(gl.TRIANGLES, 0, this.cylGeom.triVertexCount);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  };

  PolygonTubeViewer.prototype.renderCanvas2D = function () {
    var ctx = this.ctx;
    if (!ctx) return;
    var w = this.canvas.width;
    var h = this.canvas.height;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(0, 0, w, h);
    if (!this.mesh) return;

    var mats = this.computeMatrices();
    var m = mats.viewProj;

    function project(p) {
      var x = p[0], y = p[1], z = p[2];
      var cx = m[0] * x + m[4] * y + m[8] * z + m[12];
      var cy = m[1] * x + m[5] * y + m[9] * z + m[13];
      var cz = m[2] * x + m[6] * y + m[10] * z + m[14];
      var cw = m[3] * x + m[7] * y + m[11] * z + m[15];
      if (cw <= 0.001) return null;
      return {
        x: (cx / cw * 0.5 + 0.5) * w,
        y: (1 - (cy / cw * 0.5 + 0.5)) * h,
        depth: cz / cw
      };
    }

    var tris = this.mesh.triangles;
    var projectedTris = [];
    for (var i = 0; i < tris.length; i++) {
      var tri = tris[i];
      var p1 = project(tri.v1);
      var p2 = project(tri.v2);
      var p3 = project(tri.v3);
      if (!p1 || !p2 || !p3) continue;
      var n = tri.normal;
      var diff = Math.max(0, n[0] * 0.58 - n[1] * 0.45 + n[2] * 0.68);
      var shade = 0.28 + diff * 0.68;
      projectedTris.push({
        p1: p1,
        p2: p2,
        p3: p3,
        depth: (p1.depth + p2.depth + p3.depth) / 3,
        color:
          'rgb(' +
          Math.round(92 * shade) +
          ',' +
          Math.round(174 * shade) +
          ',' +
          Math.round(240 * shade) +
          ')'
      });
    }

    projectedTris.sort(function (a, b) {
      return b.depth - a.depth;
    });

    for (var j = 0; j < projectedTris.length; j++) {
      var pt = projectedTris[j];
      ctx.beginPath();
      ctx.moveTo(pt.p1.x, pt.p1.y);
      ctx.lineTo(pt.p2.x, pt.p2.y);
      ctx.lineTo(pt.p3.x, pt.p3.y);
      ctx.closePath();
      ctx.fillStyle = pt.color;
      ctx.fill();
      if (this.options.showWireframe) {
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    if (this.options.showCylinder && this.cylGeom) {
      var lp = this.cylGeom.linePositions;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (var k = 0; k < lp.length; k += 6) {
        var a = project([lp[k], lp[k + 1], lp[k + 2]]);
        var b = project([lp[k + 3], lp[k + 4], lp[k + 5]]);
        if (a && b) {
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
        }
      }
      ctx.stroke();
    }
  };

  root.PolygonTubeViewer = PolygonTubeViewer;
})(typeof globalThis !== 'undefined' ? globalThis : this);
