'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Geom = require('../geometry.js');

function parseBinarySTL(buffer) {
  const view = new DataView(buffer);
  const count = view.getUint32(80, true);
  assert.equal(buffer.byteLength, 84 + 50 * count, 'Binary STL byte length must match triangle count');

  const triangles = [];
  let offset = 84;
  for (let i = 0; i < count; i++) {
    const normal = [
      view.getFloat32(offset, true),
      view.getFloat32(offset + 4, true),
      view.getFloat32(offset + 8, true)
    ];
    const v1 = [
      view.getFloat32(offset + 12, true),
      view.getFloat32(offset + 16, true),
      view.getFloat32(offset + 20, true)
    ];
    const v2 = [
      view.getFloat32(offset + 24, true),
      view.getFloat32(offset + 28, true),
      view.getFloat32(offset + 32, true)
    ];
    const v3 = [
      view.getFloat32(offset + 36, true),
      view.getFloat32(offset + 40, true),
      view.getFloat32(offset + 44, true)
    ];
    const attr = view.getUint16(offset + 48, true);
    assert.equal(attr, 0);
    triangles.push({ normal, v1, v2, v3 });
    offset += 50;
  }
  return triangles;
}

function parseAsciiSTL(text) {
  const lines = text.trim().split(/\r?\n/);
  assert.ok(lines[0].startsWith('solid '), 'ASCII STL must start with solid');
  assert.ok(lines[lines.length - 1].startsWith('endsolid '), 'ASCII STL must end with endsolid');

  const triangles = [];
  let currentNormal = null;
  let currentVerts = [];

  for (let i = 1; i < lines.length - 1; i++) {
    const line = lines[i].trim();
    if (line.startsWith('facet normal ')) {
      const parts = line.slice('facet normal '.length).trim().split(/\s+/).map(Number);
      assert.equal(parts.length, 3);
      currentNormal = parts;
      currentVerts = [];
    } else if (line.startsWith('vertex ')) {
      const parts = line.slice('vertex '.length).trim().split(/\s+/).map(Number);
      assert.equal(parts.length, 3);
      currentVerts.push(parts);
    } else if (line === 'endfacet') {
      assert.ok(currentNormal, 'endfacet without facet normal');
      assert.equal(currentVerts.length, 3, 'facet must have 3 vertices');
      triangles.push({
        normal: currentNormal,
        v1: currentVerts[0],
        v2: currentVerts[1],
        v3: currentVerts[2]
      });
      currentNormal = null;
    }
  }
  return triangles;
}

function vertexKey(v) {
  return `${v[0].toPrecision(7)},${v[1].toPrecision(7)},${v[2].toPrecision(7)}`;
}

function verifyManifoldAndNormals(triangles, expectedVolumeMm3, expectedMaxZMm, expectedMaxXYMm, tolMm3) {
  const directedEdges = new Map();
  let signedVolume6 = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;
  let maxXY = 0;

  for (const tri of triangles) {
    const { normal, v1, v2, v3 } = tri;

    for (const v of [v1, v2, v3]) {
      if (v[2] < minZ) minZ = v[2];
      if (v[2] > maxZ) maxZ = v[2];
      const r = Math.hypot(v[0], v[1]);
      if (r > maxXY) maxXY = r;
    }

    // Check normal against right-hand cross product
    const ux = v2[0] - v1[0];
    const uy = v2[1] - v1[1];
    const uz = v2[2] - v1[2];
    const vx = v3[0] - v1[0];
    const vy = v3[1] - v1[1];
    const vz = v3[2] - v1[2];

    const cx = uy * vz - uz * vy;
    const cy = uz * vx - ux * vz;
    const cz = ux * vy - uy * vx;
    const cLen = Math.hypot(cx, cy, cz);
    assert.ok(cLen > 1e-8, 'Triangle must be non-degenerate');

    const nLen = Math.hypot(normal[0], normal[1], normal[2]);
    assert.ok(Math.abs(nLen - 1) < 1e-5, `Normal must be unit length (got ${nLen})`);
    const dot = (normal[0] * cx + normal[1] * cy + normal[2] * cz) / cLen;
    assert.ok(dot > 0.99999, `Stored normal must match CCW cross product (dot=${dot})`);

    // Signed volume accumulation: v1 . (v2 x v3)
    const cross23x = v2[1] * v3[2] - v2[2] * v3[1];
    const cross23y = v2[2] * v3[0] - v2[0] * v3[2];
    const cross23z = v2[0] * v3[1] - v2[1] * v3[0];
    signedVolume6 += v1[0] * cross23x + v1[1] * cross23y + v1[2] * cross23z;

    // Half-edge tracking
    const k1 = vertexKey(v1);
    const k2 = vertexKey(v2);
    const k3 = vertexKey(v3);
    assert.notEqual(k1, k2);
    assert.notEqual(k2, k3);
    assert.notEqual(k3, k1);

    for (const [a, b] of [
      [k1, k2],
      [k2, k3],
      [k3, k1]
    ]) {
      const edgeKey = `${a}->${b}`;
      directedEdges.set(edgeKey, (directedEdges.get(edgeKey) || 0) + 1);
    }
  }

  // Every directed edge must appear exactly once and have exact opposite edge once
  for (const [edgeKey, count] of directedEdges.entries()) {
    assert.equal(count, 1, `Non-manifold duplicate directed edge: ${edgeKey}`);
    const [a, b] = edgeKey.split('->');
    const revKey = `${b}->${a}`;
    assert.equal(directedEdges.get(revKey), 1, `Naked or mismatched edge for ${edgeKey}`);
  }

  const volume = signedVolume6 / 6;
  const volDiff = Math.abs(volume - expectedVolumeMm3);
  assert.ok(
    volDiff <= tolMm3,
    `Signed volume ${volume} must match analytical ${expectedVolumeMm3} within ${tolMm3} (diff=${volDiff})`
  );

  assert.ok(Math.abs(minZ - 0) < 1e-4, `minZ=${minZ} expected 0`);
  assert.ok(Math.abs(maxZ - expectedMaxZMm) < 1e-3, `maxZ=${maxZ} expected ${expectedMaxZMm}`);
  assert.ok(Math.abs(maxXY - expectedMaxXYMm) < 1e-3, `maxXY=${maxXY} expected ${expectedMaxXYMm}`);
}

test('validateParams accepts valid inputs and rejects invalid inputs', () => {
  const ok = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.errors.length, 0);

  // Wall thickness >= apothem
  const tooThick = Geom.validateParams({
    diameterCm: 5,
    sides: 4,
    wallThicknessMm: 17.7,
    lengthCm: 10
  });
  assert.equal(tooThick.valid, false);
  assert.ok(tooThick.fieldErrors.wallThicknessMm);

  const exactApothem = Geom.validateParams({
    diameterCm: 5,
    sides: 4,
    wallThicknessMm: 25 * Math.cos(Math.PI / 4),
    lengthCm: 10
  });
  assert.equal(exactApothem.valid, false);

  // Invalid sides
  assert.equal(Geom.validateParams({ diameterCm: 5, sides: 2, wallThicknessMm: 1, lengthCm: 5 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: 5, sides: 129, wallThicknessMm: 1, lengthCm: 5 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: 5, sides: 4.5, wallThicknessMm: 1, lengthCm: 5 }).valid, false);

  // Negative / zero / NaN values
  assert.equal(Geom.validateParams({ diameterCm: 0, sides: 6, wallThicknessMm: 1, lengthCm: 5 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: -5, sides: 6, wallThicknessMm: 1, lengthCm: 5 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: 5, sides: 6, wallThicknessMm: 0, lengthCm: 5 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: 5, sides: 6, wallThicknessMm: 1, lengthCm: -1 }).valid, false);
  assert.equal(Geom.validateParams({ diameterCm: '', sides: 6, wallThicknessMm: 1, lengthCm: 5 }).valid, false);
});

test('validateParams validates peg width, height, and lip constraints', () => {
  // Valid peg config
  const validVertex = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 15, lipMm: 2 }
  });
  assert.equal(validVertex.valid, true);
  assert.ok(validVertex.maxPegWidthMm > 15);

  // Width exceeding maxPegWidthMm
  const wideVertex = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 25, heightMm: 15, lipMm: 2 }
  });
  assert.equal(wideVertex.valid, false);
  assert.ok(wideVertex.fieldErrors.pegWidthMm);

  // Edge mode allows slightly wider peg than vertex mode for same N
  const validEdge = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'edge', widthMm: 21, heightMm: 15, lipMm: 2 }
  });
  assert.equal(validEdge.valid, true);

  // Height < 2mm or lip > 20mm rejected
  const shortPeg = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 1, lipMm: 2 }
  });
  assert.equal(shortPeg.valid, false);
  assert.ok(shortPeg.fieldErrors.pegHeightMm);

  const hugeLip = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 15, lipMm: 25 }
  });
  assert.equal(hugeLip.valid, false);
  assert.ok(hugeLip.fieldErrors.pegLipMm);

  // Chamfer validation (D=5, N=6, T=2, W=5 => edge max=1.0, vertex max=min(2/cos(30)/2, 5/3.2)=1.1547)
  assert.ok(validVertex.maxPegChamferMm > 1.0);
  const zeroChamfer = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 15, lipMm: 2, chamferMm: 0 }
  });
  assert.equal(zeroChamfer.valid, true);

  const negChamfer = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 15, lipMm: 2, chamferMm: -0.1 }
  });
  assert.equal(negChamfer.valid, false);
  assert.ok(negChamfer.fieldErrors.pegChamferMm);

  const hugeChamferEdge = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'edge', widthMm: 5, heightMm: 15, lipMm: 2, chamferMm: 1.0 }
  });
  assert.equal(hugeChamferEdge.valid, false);
  assert.ok(hugeChamferEdge.fieldErrors.pegChamferMm);

  const hugeChamferVertex = Geom.validateParams({
    diameterCm: 5,
    sides: 6,
    wallThicknessMm: 2,
    lengthCm: 10,
    pegs: { enabled: true, placement: 'vertex', widthMm: 5, heightMm: 15, lipMm: 2, chamferMm: 1.2 }
  });
  assert.equal(hugeChamferVertex.valid, false);
  assert.ok(hugeChamferVertex.fieldErrors.pegChamferMm);
});

test('geometry precision, manifold topology, Binary & ASCII STL across polygon counts (no pegs)', () => {
  const polygonCounts = [3, 4, 5, 6, 8, 12, 32];
  const diameterCm = 5;
  const wallThicknessMm = 2;
  const lengthCm = 10;

  for (const sides of polygonCounts) {
    const params = { diameterCm, sides, wallThicknessMm, lengthCm };
    const mesh = Geom.generateTubeMesh(params);
    const expectedRadiusMm = diameterCm * 5;
    const expectedLengthMm = lengthCm * 10;

    assert.equal(mesh.triangles.length, 8 * sides);

    // Every outer vertex sits on circumscribing cylinder radius
    for (const v of mesh.vertices.outerBottom) {
      const r = Math.hypot(v[0], v[1]);
      assert.ok(Math.abs(r - expectedRadiusMm) < 1e-6, `N=${sides}: outer vertex radius ${r} != ${expectedRadiusMm}`);
    }

    // Perpendicular wall thickness at every flat face midpoint
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const ob0 = mesh.vertices.outerBottom[i];
      const ob1 = mesh.vertices.outerBottom[j];
      const ib0 = mesh.vertices.innerBottom[i];
      const ib1 = mesh.vertices.innerBottom[j];

      const outerMidX = (ob0[0] + ob1[0]) * 0.5;
      const outerMidY = (ob0[1] + ob1[1]) * 0.5;
      const innerMidX = (ib0[0] + ib1[0]) * 0.5;
      const innerMidY = (ib0[1] + ib1[1]) * 0.5;

      const dist = Math.hypot(outerMidX - innerMidX, outerMidY - innerMidY);
      assert.ok(
        Math.abs(dist - wallThicknessMm) < 1e-6,
        `N=${sides}: perpendicular wall thickness ${dist} != ${wallThicknessMm}`
      );
    }

    // Binary STL round-trip
    const binBuf = Geom.generateBinarySTL(mesh);
    assert.equal(binBuf.byteLength, 84 + 50 * 8 * sides);
    const binTris = parseBinarySTL(binBuf);
    assert.equal(binTris.length, 8 * sides);
    verifyManifoldAndNormals(binTris, mesh.metrics.volumeMm3, expectedLengthMm, expectedRadiusMm, 0.05);

    // ASCII STL round-trip
    const asciiText = Geom.generateAsciiSTL(mesh, `tube_${sides}`);
    const asciiTris = parseAsciiSTL(asciiText);
    assert.equal(asciiTris.length, 8 * sides);
    verifyManifoldAndNormals(asciiTris, mesh.metrics.volumeMm3, expectedLengthMm, expectedRadiusMm, 1e-3);
  }
});

test('pegs enabled (vertex & edge modes, chamfered & sharp) generate watertight manifold Binary & ASCII STL', () => {
  const polygonCounts = [3, 4, 6, 8, 12];
  const placements = ['vertex', 'edge'];
  const chamfers = [0.6, 0];
  const diameterCm = 5;
  const wallThicknessMm = 2;
  const lengthCm = 10;
  const widthMm = 5;
  const heightMm = 15;
  const lipMm = 2;

  for (const chamferMm of chamfers) {
    for (const placement of placements) {
      for (const sides of polygonCounts) {
        const plainMesh = Geom.generateTubeMesh({ diameterCm, sides, wallThicknessMm, lengthCm });
        const params = {
          diameterCm,
          sides,
          wallThicknessMm,
          lengthCm,
          pegs: { enabled: true, placement, widthMm, heightMm, lipMm, chamferMm }
        };

        const mesh = Geom.generateTubeMesh(params);
        const expectedTotalHeightMm = lengthCm * 10 + heightMm;
        const Ro = mesh.metrics.outerRadiusMm;
        const Ri = mesh.metrics.innerRadiusMm;
        const aOut = mesh.metrics.outerApothemMm;
        const hw = widthMm * 0.5;
        let expectedMaxXY;

        if (chamferMm === 0) {
          expectedMaxXY =
            placement === 'vertex'
              ? Ro + lipMm
              : Math.max(Ro, Math.hypot(aOut + lipMm, hw));
        } else if (placement === 'vertex') {
          const vcr = Math.min(chamferMm, (Ro + lipMm - Ri) * 0.45, hw / 1.65);
          const vca = vcr * 0.6;
          expectedMaxXY = Math.max(
            Ro,
            Math.hypot(Ro + lipMm - vca * Math.tan(Math.PI / sides), vca)
          );
        } else {
          const cr = Math.min(chamferMm, (aOut + lipMm - mesh.metrics.innerApothemMm) * 0.45, hw * 0.85);
          expectedMaxXY = Math.max(
            Ro,
            Math.hypot(aOut + lipMm, hw - cr),
            Math.hypot(aOut + lipMm - cr, hw)
          );
        }

        assert.equal(mesh.metrics.pegCount, sides);
        assert.equal(mesh.metrics.totalHeightMm, expectedTotalHeightMm);
        assert.equal(mesh.pegFootprints.length, sides);
        assert.ok(
          mesh.metrics.volumeMm3 > plainMesh.metrics.volumeMm3,
          `Pegged volume must exceed plain tube volume (${placement}, N=${sides}, chamfer=${chamferMm})`
        );

        // Binary STL round-trip
        const binBuf = Geom.generateBinarySTL(mesh);
        assert.equal(binBuf.byteLength, 84 + 50 * mesh.triangles.length);
        const binTris = parseBinarySTL(binBuf);
        assert.equal(binTris.length, mesh.triangles.length);
        verifyManifoldAndNormals(binTris, mesh.metrics.volumeMm3, expectedTotalHeightMm, expectedMaxXY, 0.12);

        // ASCII STL round-trip
        const asciiText = Geom.generateAsciiSTL(mesh, `tube_pegs_${placement}_${sides}`);
        const asciiTris = parseAsciiSTL(asciiText);
        assert.equal(asciiTris.length, mesh.triangles.length);
        verifyManifoldAndNormals(asciiTris, mesh.metrics.volumeMm3, expectedTotalHeightMm, expectedMaxXY, 1e-3);
      }
    }
  }
});

test('formatFilename produces clean descriptive STL filenames with and without pegs', () => {
  const binName = Geom.formatFilename(
    { diameterCm: 5.0, sides: 6, wallThicknessMm: 2.0, lengthCm: 10.0 },
    'binary'
  );
  assert.equal(binName, 'polygon_tube_D5cm_6gon_T2mm_L10cm.stl');

  const asciiName = Geom.formatFilename(
    { diameterCm: 7.5, sides: 8, wallThicknessMm: 1.25, lengthCm: 12.5 },
    'ascii'
  );
  assert.equal(asciiName, 'polygon_tube_D7.5cm_8gon_T1.25mm_L12.5cm_ascii.stl');

  const peggedName = Geom.formatFilename(
    {
      diameterCm: 5.0,
      sides: 6,
      wallThicknessMm: 2.0,
      lengthCm: 10.0,
      pegs: { enabled: true, placement: 'vertex', widthMm: 5.0, heightMm: 15.0, lipMm: 2.0 }
    },
    'binary'
  );
  assert.equal(peggedName, 'polygon_tube_D5cm_6gon_T2mm_L10cm_pegs_vertex_W5xH15mm.stl');
});
