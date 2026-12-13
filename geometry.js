(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PolygonTubeGeometry = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var MIN_SIDES = 3;
  var MAX_SIDES = 128;
  var THICKNESS_EPSILON_MM = 1e-4;
  var PEG_WIDTH_EPSILON_MM = 0.05;
  var PEG_CHAMFER_EPSILON_MM = 0.02;
  var DEFAULT_PEGS = {
    enabled: false,
    placement: 'vertex',
    widthMm: 5.0,
    heightMm: 15.0,
    lipMm: 2.0,
    chamferMm: 0.6
  };

  function toFiniteNumber(value) {
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : NaN;
    }
    if (typeof value === 'string' && value.trim() !== '') {
      var parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : NaN;
    }
    return NaN;
  }

  function normalizePegInput(rawPegs) {
    var p = rawPegs || {};
    var enabled = Boolean(p.enabled);
    var placement = p.placement === 'edge' ? 'edge' : 'vertex';
    var widthMm = p.widthMm !== undefined ? toFiniteNumber(p.widthMm) : DEFAULT_PEGS.widthMm;
    var heightMm = p.heightMm !== undefined ? toFiniteNumber(p.heightMm) : DEFAULT_PEGS.heightMm;
    var lipMm = p.lipMm !== undefined ? toFiniteNumber(p.lipMm) : DEFAULT_PEGS.lipMm;
    var chamferMm =
      p.chamferMm !== undefined ? toFiniteNumber(p.chamferMm) : DEFAULT_PEGS.chamferMm;

    return {
      enabled: enabled,
      placement: placement,
      widthMm: widthMm,
      heightMm: heightMm,
      lipMm: lipMm,
      chamferMm: chamferMm
    };
  }

  function validateParams(rawParams) {
    var params = rawParams || {};
    var errors = [];
    var fieldErrors = {};

    var diameterCm = toFiniteNumber(params.diameterCm);
    var sidesRaw = toFiniteNumber(params.sides);
    var wallThicknessMm = toFiniteNumber(params.wallThicknessMm);
    var lengthCm = toFiniteNumber(params.lengthCm);
    var pegs = normalizePegInput(params.pegs);

    if (!(diameterCm > 0)) {
      var dMsg = '直径は 0 より大きい数値を入力してください。';
      errors.push(dMsg);
      fieldErrors.diameterCm = dMsg;
    }

    if (!Number.isInteger(sidesRaw) || sidesRaw < MIN_SIDES || sidesRaw > MAX_SIDES) {
      var sMsg = '角数は ' + MIN_SIDES + '〜' + MAX_SIDES + ' の整数を入力してください。';
      errors.push(sMsg);
      fieldErrors.sides = sMsg;
    }

    if (!(wallThicknessMm > 0)) {
      var wMsg = '壁厚みは 0 より大きい数値を入力してください。';
      errors.push(wMsg);
      fieldErrors.wallThicknessMm = wMsg;
    }

    if (!(lengthCm > 0)) {
      var lMsg = '長さは 0 より大きい数値を入力してください。';
      errors.push(lMsg);
      fieldErrors.lengthCm = lMsg;
    }

    var maxWallThicknessMm = NaN;
    var outerApothemMm = NaN;
    var maxPegWidthMm = NaN;
    var maxPegChamferMm = NaN;

    var hasValidTubeBase =
      diameterCm > 0 &&
      Number.isInteger(sidesRaw) &&
      sidesRaw >= MIN_SIDES &&
      sidesRaw <= MAX_SIDES;

    if (hasValidTubeBase) {
      var outerRadiusMm = (diameterCm * 10) / 2;
      var halfAngle = Math.PI / sidesRaw;
      var cosHalf = Math.cos(halfAngle);
      var sinHalf = Math.sin(halfAngle);
      outerApothemMm = outerRadiusMm * cosHalf;
      maxWallThicknessMm = outerApothemMm;

      if (wallThicknessMm > 0 && wallThicknessMm >= outerApothemMm - THICKNESS_EPSILON_MM) {
        var maxMsg =
          '壁厚みが大きすぎます（内接円半径 ' +
          outerApothemMm.toFixed(2) +
          ' mm 未満にしてください）。';
        errors.push(maxMsg);
        fieldErrors.wallThicknessMm = maxMsg;
      } else if (wallThicknessMm > 0) {
        var innerApothemMm = outerApothemMm - wallThicknessMm;
        var innerRadiusMm = innerApothemMm / cosHalf;
        var innerSideLengthMm = 2 * innerRadiusMm * sinHalf;
        maxPegWidthMm =
          pegs.placement === 'edge' ? innerSideLengthMm : innerSideLengthMm * cosHalf;

        if (pegs.widthMm > 0) {
          if (pegs.placement === 'edge') {
            maxPegChamferMm = Math.min(wallThicknessMm / 2, pegs.widthMm / 2);
          } else {
            var dR = wallThicknessMm / cosHalf;
            maxPegChamferMm = Math.min(dR / 2, pegs.widthMm / 3.2);
          }
        }
      }
    }

    if (pegs.enabled) {
      if (params.pegs && params.pegs.placement !== undefined && params.pegs.placement !== 'vertex' && params.pegs.placement !== 'edge') {
        var plMsg = '突起の配置位置は vertex または edge を指定してください。';
        errors.push(plMsg);
        fieldErrors.pegPlacement = plMsg;
      }

      if (!(pegs.widthMm > 0)) {
        var pwMsg = '突起の幅は 0 より大きい数値を入力してください。';
        errors.push(pwMsg);
        fieldErrors.pegWidthMm = pwMsg;
      } else if (Number.isFinite(maxPegWidthMm) && pegs.widthMm >= maxPegWidthMm - PEG_WIDTH_EPSILON_MM) {
        var pwMaxMsg =
          '突起の幅が大きすぎて隣接する突起または内壁と干渉します（' +
          maxPegWidthMm.toFixed(2) +
          ' mm 未満にしてください）。';
        errors.push(pwMaxMsg);
        fieldErrors.pegWidthMm = pwMaxMsg;
      }

      if (!(pegs.heightMm >= 2)) {
        var phMsg = '突起の高さは 2 mm 以上を入力してください。';
        errors.push(phMsg);
        fieldErrors.pegHeightMm = phMsg;
      }

      if (!(pegs.lipMm >= 0 && pegs.lipMm <= 20)) {
        var plipMsg = '先端の返しは 0〜20 mm の範囲で入力してください。';
        errors.push(plipMsg);
        fieldErrors.pegLipMm = plipMsg;
      }

      if (!(pegs.chamferMm >= 0)) {
        var pcMsg = '面取り量は 0 以上の数値を入力してください。';
        errors.push(pcMsg);
        fieldErrors.pegChamferMm = pcMsg;
      } else if (
        Number.isFinite(maxPegChamferMm) &&
        pegs.chamferMm >= maxPegChamferMm - PEG_CHAMFER_EPSILON_MM
      ) {
        var pcMaxMsg =
          '面取り量が大きすぎます（' +
          maxPegChamferMm.toFixed(2) +
          ' mm 未満にしてください）。';
        errors.push(pcMaxMsg);
        fieldErrors.pegChamferMm = pcMaxMsg;
      }
    }

    return {
      valid: errors.length === 0,
      errors: errors,
      fieldErrors: fieldErrors,
      maxWallThicknessMm: maxWallThicknessMm,
      outerApothemMm: outerApothemMm,
      maxPegWidthMm: maxPegWidthMm,
      maxPegChamferMm: maxPegChamferMm,
      normalized: {
        diameterCm: diameterCm,
        sides: sidesRaw,
        wallThicknessMm: wallThicknessMm,
        lengthCm: lengthCm,
        pegs: pegs
      }
    };
  }

  function computeMetrics(params) {
    var validation = validateParams(params);
    if (!validation.valid) {
      throw new Error(validation.errors[0]);
    }
    var p = validation.normalized;
    var N = p.sides;
    var outerDiameterMm = p.diameterCm * 10;
    var outerRadiusMm = outerDiameterMm / 2;
    var lengthMm = p.lengthCm * 10;
    var halfAngle = Math.PI / N;
    var cosHalf = Math.cos(halfAngle);
    var sinHalf = Math.sin(halfAngle);

    var outerApothemMm = outerRadiusMm * cosHalf;
    var innerApothemMm = outerApothemMm - p.wallThicknessMm;
    var innerRadiusMm = innerApothemMm / cosHalf;
    var cornerThicknessMm = p.wallThicknessMm / cosHalf;

    var outerSideLengthMm = 2 * outerRadiusMm * sinHalf;
    var innerSideLengthMm = 2 * innerRadiusMm * sinHalf;
    var innerInscribedDiameterMm = 2 * innerApothemMm;
    var innerCircumscribedDiameterMm = 2 * innerRadiusMm;
    var outerSpanMm = N % 2 === 0 ? 2 * outerApothemMm : outerRadiusMm + outerApothemMm;

    var sinFull = Math.sin((2 * Math.PI) / N);
    var outerAreaMm2 = 0.5 * N * sinFull * outerRadiusMm * outerRadiusMm;
    var innerAreaMm2 = 0.5 * N * sinFull * innerRadiusMm * innerRadiusMm;
    var crossSectionAreaMm2 = outerAreaMm2 - innerAreaMm2;
    var volumeMm3 = crossSectionAreaMm2 * lengthMm;
    var volumeCm3 = volumeMm3 / 1000;

    var triangleCount = 8 * N;
    var binaryByteLength = 84 + 50 * triangleCount;
    var totalHeightMm = lengthMm + (p.pegs.enabled ? p.pegs.heightMm : 0);
    var pegCount = p.pegs.enabled ? N : 0;

    return {
      diameterCm: p.diameterCm,
      sides: N,
      wallThicknessMm: p.wallThicknessMm,
      lengthCm: p.lengthCm,
      pegs: {
        enabled: p.pegs.enabled,
        placement: p.pegs.placement,
        widthMm: p.pegs.widthMm,
        heightMm: p.pegs.heightMm,
        lipMm: p.pegs.lipMm,
        chamferMm: p.pegs.chamferMm
      },
      outerDiameterMm: outerDiameterMm,
      outerRadiusMm: outerRadiusMm,
      lengthMm: lengthMm,
      totalHeightMm: totalHeightMm,
      pegCount: pegCount,
      maxPegWidthMm: validation.maxPegWidthMm,
      maxPegChamferMm: validation.maxPegChamferMm,
      outerApothemMm: outerApothemMm,
      maxWallThicknessMm: outerApothemMm,
      innerApothemMm: innerApothemMm,
      innerRadiusMm: innerRadiusMm,
      cornerThicknessMm: cornerThicknessMm,
      outerSideLengthMm: outerSideLengthMm,
      innerSideLengthMm: innerSideLengthMm,
      innerInscribedDiameterMm: innerInscribedDiameterMm,
      innerCircumscribedDiameterMm: innerCircumscribedDiameterMm,
      outerSpanMm: outerSpanMm,
      crossSectionAreaMm2: crossSectionAreaMm2,
      volumeMm3: volumeMm3,
      volumeCm3: volumeCm3,
      triangleCount: triangleCount,
      binaryByteLength: binaryByteLength
    };
  }

  function computeFaceNormal(v1, v2, v3) {
    var ux = v2[0] - v1[0];
    var uy = v2[1] - v1[1];
    var uz = v2[2] - v1[2];

    var vx = v3[0] - v1[0];
    var vy = v3[1] - v1[1];
    var vz = v3[2] - v1[2];

    var nx = uy * vz - uz * vy;
    var ny = uz * vx - ux * vz;
    var nz = ux * vy - uy * vx;

    var len = Math.hypot(nx, ny, nz);
    if (len === 0) {
      return [0, 0, 1];
    }
    return [nx / len, ny / len, nz / len];
  }

  function buildPegProfileRings(heightMm, lipMm, wallThicknessMm, pegWidthMm, chamferMm) {
    var tipCapH =
      chamferMm > 0
        ? Math.min(Math.max(1.2, chamferMm * 1.4), heightMm * 0.2)
        : Math.min(1.4, heightMm * 0.15);
    var lipFlatH = Math.min(2.0, heightMm * 0.18);
    var lipRampH = Math.min(Math.max(lipMm * 1.05, 1.0), heightMm * 0.35);
    var shaftH = heightMm - tipCapH - lipFlatH - lipRampH;
    if (shaftH < 0.2) {
      var scale = (heightMm - 0.2) / (tipCapH + lipFlatH + lipRampH);
      tipCapH *= scale;
      lipFlatH *= scale;
      lipRampH *= scale;
      shaftH = 0.2;
    }
    var topInnerInset =
      chamferMm > 0
        ? Math.min(Math.max(chamferMm * 0.7, 0.35), wallThicknessMm * 0.32)
        : Math.min(wallThicknessMm * 0.22, 0.6);
    var topWidthScale =
      chamferMm > 0
        ? Math.max(
            0.68,
            Math.min(0.9, 1.0 - (2 * Math.max(chamferMm * 0.6, 0.35)) / Math.max(pegWidthMm, 1.0))
          )
        : 0.84;

    return [
      { dz: 0, outerOffset: 0, innerOffset: 0, widthScale: 1.0 },
      { dz: shaftH, outerOffset: 0, innerOffset: 0, widthScale: 1.0 },
      { dz: shaftH + lipRampH, outerOffset: lipMm, innerOffset: 0, widthScale: 1.0 },
      { dz: shaftH + lipRampH + lipFlatH, outerOffset: lipMm, innerOffset: 0, widthScale: 1.0 },
      { dz: heightMm, outerOffset: lipMm * 0.45, innerOffset: topInnerInset, widthScale: topWidthScale }
    ];
  }

  function generateTubeMesh(params) {
    var metrics = computeMetrics(params);
    var N = metrics.sides;
    var Ro = metrics.outerRadiusMm;
    var Ri = metrics.innerRadiusMm;
    var aOut = metrics.outerApothemMm;
    var aIn = metrics.innerApothemMm;
    var H = metrics.lengthMm;
    var pegs = metrics.pegs;

    var outerBottom = new Array(N);
    var outerTop = new Array(N);
    var innerBottom = new Array(N);
    var innerTop = new Array(N);

    for (var k = 0; k < N; k++) {
      var theta = -Math.PI / 2 + Math.PI / N + (2 * Math.PI * k) / N;
      var cosT = Math.cos(theta);
      var sinT = Math.sin(theta);

      outerBottom[k] = [Ro * cosT, Ro * sinT, 0];
      outerTop[k] = [Ro * cosT, Ro * sinT, H];
      innerBottom[k] = [Ri * cosT, Ri * sinT, 0];
      innerTop[k] = [Ri * cosT, Ri * sinT, H];
    }

    var triangles = [];
    var featureList = [];
    var wireList = [];
    var pegFootprints = [];

    function pushFeatureEdge(a, b) {
      featureList.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }

    function pushWireEdge(a, b) {
      wireList.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    }

    function pushTriangle(v1, v2, v3) {
      var n = computeFaceNormal(v1, v2, v3);
      triangles.push({
        normal: n,
        v1: v1,
        v2: v2,
        v3: v3
      });
      pushWireEdge(v1, v2);
      pushWireEdge(v2, v3);
      pushWireEdge(v3, v1);
    }

    function pushQuad(a, b, c, d) {
      pushTriangle(a, b, c);
      pushTriangle(a, c, d);
    }

    function emitRingSideQuads(ringA, ringB) {
      var m = ringA.length;
      for (var s = 0; s < m; s++) {
        var s1 = (s + 1) % m;
        pushQuad(ringA[s], ringA[s1], ringB[s1], ringB[s]);
      }
    }

    function emitPegFeatureEdges(rings) {
      var m = rings[0].length;
      // Vertical edges across all rings
      for (var s = 0; s < m; s++) {
        for (var r = 0; r < rings.length - 1; r++) {
          pushFeatureEdge(rings[r][s], rings[r + 1][s]);
        }
      }
      // Horizontal outline at shaft top, lip crest bottom, lip crest top, and tip cap
      for (var hr = 1; hr < rings.length; hr++) {
        var ring = rings[hr];
        for (var hs = 0; hs < m; hs++) {
          pushFeatureEdge(ring[hs], ring[(hs + 1) % m]);
        }
      }
      // Base perimeter on rim
      for (var bs = 0; bs < m; bs++) {
        pushFeatureEdge(rings[0][bs], rings[0][(bs + 1) % m]);
      }
    }

    if (!pegs.enabled) {
      for (var i = 0; i < N; i++) {
        var j = (i + 1) % N;
        var ob0 = outerBottom[i];
        var ob1 = outerBottom[j];
        var ot0 = outerTop[i];
        var ot1 = outerTop[j];
        var ib0 = innerBottom[i];
        var ib1 = innerBottom[j];
        var it0 = innerTop[i];
        var it1 = innerTop[j];

        // Outer wall (+radial)
        pushTriangle(ob0, ob1, ot1);
        pushTriangle(ob0, ot1, ot0);

        // Inner wall (-radial)
        pushTriangle(ib0, it1, ib1);
        pushTriangle(ib0, it0, it1);

        // Top rim (+Z)
        pushTriangle(ot0, ot1, it1);
        pushTriangle(ot0, it1, it0);

        // Bottom rim (-Z)
        pushTriangle(ob0, ib1, ob1);
        pushTriangle(ob0, ib0, ib1);

        pushFeatureEdge(ob0, ob1);
        pushFeatureEdge(ot0, ot1);
        pushFeatureEdge(ib0, ib1);
        pushFeatureEdge(it0, it1);
        pushFeatureEdge(ob0, ot0);
        pushFeatureEdge(ib0, it0);
      }
    } else {
      var chamfer = pegs.chamferMm;
      var profile = buildPegProfileRings(
        pegs.heightMm,
        pegs.lipMm,
        metrics.wallThicknessMm,
        pegs.widthMm,
        chamfer
      );
      var W = pegs.widthMm;
      var w0 = W * 0.5;

      if (pegs.placement === 'edge') {
        if (chamfer === 0) {
          for (var ei = 0; ei < N; ei++) {
            var ej = (ei + 1) % N;
            var eob0 = outerBottom[ei];
            var eob1 = outerBottom[ej];
            var eot0 = outerTop[ei];
            var eot1 = outerTop[ej];
            var eib0 = innerBottom[ei];
            var eib1 = innerBottom[ej];
            var eit0 = innerTop[ei];
            var eit1 = innerTop[ej];

            // Bottom rim (-Z)
            pushTriangle(eob0, eib1, eob1);
            pushTriangle(eob0, eib0, eib1);

            // Segment unit tangent & outward normal
            var tx = eot1[0] - eot0[0];
            var ty = eot1[1] - eot0[1];
            var tLen = Math.hypot(tx, ty);
            tx /= tLen;
            ty /= tLen;
            var nx = ty;
            var ny = -tx;

            // 4 shared base vertices at z = H
            var poL = [aOut * nx - w0 * tx, aOut * ny - w0 * ty, H];
            var poR = [aOut * nx + w0 * tx, aOut * ny + w0 * ty, H];
            var piR = [aIn * nx + w0 * tx, aIn * ny + w0 * ty, H];
            var piL = [aIn * nx - w0 * tx, aIn * ny - w0 * ty, H];

            // Outer wall (4 coplanar triangles)
            pushTriangle(eob0, poL, eot0);
            pushTriangle(eob0, poR, poL);
            pushTriangle(eob0, eob1, poR);
            pushTriangle(eob1, eot1, poR);

            // Inner wall (4 coplanar triangles)
            pushTriangle(eib0, eit0, piL);
            pushTriangle(eib0, piL, piR);
            pushTriangle(eib0, piR, eib1);
            pushTriangle(eib1, piR, eit1);

            // Top rim left & right patches (+Z)
            pushTriangle(eot0, poL, piL);
            pushTriangle(eot0, piL, eit0);
            pushTriangle(poR, eot1, eit1);
            pushTriangle(poR, eit1, piR);

            // Build 5 peg rings
            var eRings = new Array(profile.length);
            eRings[0] = [poL, poR, piR, piL];
            for (var er = 1; er < profile.length; er++) {
              var specE = profile[er];
              var wr = w0 * specE.widthScale;
              var roE = aOut + specE.outerOffset;
              var riE = aIn + specE.innerOffset;
              var zE = H + specE.dz;
              eRings[er] = [
                [roE * nx - wr * tx, roE * ny - wr * ty, zE],
                [roE * nx + wr * tx, roE * ny + wr * ty, zE],
                [riE * nx + wr * tx, riE * ny + wr * ty, zE],
                [riE * nx - wr * tx, riE * ny - wr * ty, zE]
              ];
            }

            for (var er2 = 0; er2 < eRings.length - 1; er2++) {
              emitRingSideQuads(eRings[er2], eRings[er2 + 1]);
            }
            // Top cap (ring 4)
            pushQuad(eRings[4][0], eRings[4][1], eRings[4][2], eRings[4][3]);

            // Tube feature edges
            pushFeatureEdge(eob0, eob1);
            pushFeatureEdge(eib0, eib1);
            pushFeatureEdge(eob0, eot0);
            pushFeatureEdge(eib0, eit0);
            pushFeatureEdge(eot0, poL);
            pushFeatureEdge(poR, eot1);
            pushFeatureEdge(eit0, piL);
            pushFeatureEdge(piR, eit1);
            emitPegFeatureEdges(eRings);

            pegFootprints.push({
              base: eRings[0].map(function (pt) { return [pt[0], pt[1]]; }),
              lip: eRings[2].map(function (pt) { return [pt[0], pt[1]]; })
            });
          }
        } else {
          // Chamfered edge mode (8-vertex convex octagon per peg)
          for (var cei = 0; cei < N; cei++) {
            var cej = (cei + 1) % N;
            var ceob0 = outerBottom[cei];
            var ceob1 = outerBottom[cej];
            var ceot0 = outerTop[cei];
            var ceot1 = outerTop[cej];
            var ceib0 = innerBottom[cei];
            var ceib1 = innerBottom[cej];
            var ceit0 = innerTop[cei];
            var ceit1 = innerTop[cej];

            // Bottom rim (-Z)
            pushTriangle(ceob0, ceib1, ceob1);
            pushTriangle(ceob0, ceib0, ceib1);

            var ctx = ceot1[0] - ceot0[0];
            var cty = ceot1[1] - ceot0[1];
            var ctLen = Math.hypot(ctx, cty);
            ctx /= ctLen;
            cty /= ctLen;
            var cnx = cty;
            var cny = -ctx;

            function makeEdgeOctagon(ro, ri, hw, cr, z) {
              return [
                [ro * cnx - (hw - cr) * ctx, ro * cny - (hw - cr) * cty, z],
                [ro * cnx + (hw - cr) * ctx, ro * cny + (hw - cr) * cty, z],
                [(ro - cr) * cnx + hw * ctx, (ro - cr) * cny + hw * cty, z],
                [(ri + cr) * cnx + hw * ctx, (ri + cr) * cny + hw * cty, z],
                [ri * cnx + (hw - cr) * ctx, ri * cny + (hw - cr) * cty, z],
                [ri * cnx - (hw - cr) * ctx, ri * cny - (hw - cr) * cty, z],
                [(ri + cr) * cnx - hw * ctx, (ri + cr) * cny - hw * cty, z],
                [(ro - cr) * cnx - hw * ctx, (ro - cr) * cny - hw * cty, z]
              ];
            }

            var ceR0 = makeEdgeOctagon(aOut, aIn, w0, chamfer, H);

            // Outer wall (4 coplanar triangles)
            pushTriangle(ceob0, ceR0[0], ceot0);
            pushTriangle(ceob0, ceR0[1], ceR0[0]);
            pushTriangle(ceob0, ceob1, ceR0[1]);
            pushTriangle(ceob1, ceot1, ceR0[1]);

            // Inner wall (4 coplanar triangles)
            pushTriangle(ceib0, ceit0, ceR0[5]);
            pushTriangle(ceib0, ceR0[5], ceR0[4]);
            pushTriangle(ceib0, ceR0[4], ceib1);
            pushTriangle(ceib1, ceR0[4], ceit1);

            // Top rim left patch (+Z)
            pushTriangle(ceot0, ceR0[0], ceR0[7]);
            pushTriangle(ceot0, ceR0[7], ceR0[6]);
            pushTriangle(ceot0, ceR0[6], ceit0);
            pushTriangle(ceit0, ceR0[6], ceR0[5]);

            // Top rim right patch (+Z)
            pushTriangle(ceR0[1], ceot1, ceR0[2]);
            pushTriangle(ceR0[2], ceot1, ceR0[3]);
            pushTriangle(ceR0[3], ceot1, ceit1);
            pushTriangle(ceR0[3], ceit1, ceR0[4]);

            var ceRings = new Array(profile.length);
            ceRings[0] = ceR0;
            for (var cer = 1; cer < profile.length; cer++) {
              var specCE = profile[cer];
              var wrCE = w0 * specCE.widthScale;
              var roCE = aOut + specCE.outerOffset;
              var riCE = aIn + specCE.innerOffset;
              var crCE = Math.min(chamfer * specCE.widthScale, (roCE - riCE) * 0.45, wrCE * 0.85);
              ceRings[cer] = makeEdgeOctagon(roCE, riCE, wrCE, crCE, H + specCE.dz);
            }

            for (var cer2 = 0; cer2 < ceRings.length - 1; cer2++) {
              emitRingSideQuads(ceRings[cer2], ceRings[cer2 + 1]);
            }

            // Convex 8-gon top cap fan from q[0]
            var ceCap = ceRings[4];
            for (var cem = 1; cem <= 6; cem++) {
              pushTriangle(ceCap[0], ceCap[cem], ceCap[cem + 1]);
            }

            // Tube feature edges
            pushFeatureEdge(ceob0, ceob1);
            pushFeatureEdge(ceib0, ceib1);
            pushFeatureEdge(ceob0, ceot0);
            pushFeatureEdge(ceib0, ceit0);
            pushFeatureEdge(ceot0, ceR0[0]);
            pushFeatureEdge(ceR0[1], ceot1);
            pushFeatureEdge(ceit0, ceR0[5]);
            pushFeatureEdge(ceR0[4], ceit1);
            emitPegFeatureEdges(ceRings);

            pegFootprints.push({
              base: ceRings[0].map(function (pt) { return [pt[0], pt[1]]; }),
              lip: ceRings[2].map(function (pt) { return [pt[0], pt[1]]; })
            });
          }
        }
      } else {
        // placement === 'vertex'
        var tanHalf = Math.tan(Math.PI / N);
        var unitR = new Array(N);
        var unitU = new Array(N);

        for (var vk = 0; vk < N; vk++) {
          var vTheta = -Math.PI / 2 + Math.PI / N + (2 * Math.PI * vk) / N;
          var rx = Math.cos(vTheta);
          var ry = Math.sin(vTheta);
          unitR[vk] = [rx, ry];
          unitU[vk] = [-ry, rx];
        }

        if (chamfer === 0) {
          var dr0 = w0 * tanHalf;
          var vPoL = new Array(N);
          var vPoR = new Array(N);
          var vPiR = new Array(N);
          var vPiL = new Array(N);

          for (var vk0 = 0; vk0 < N; vk0++) {
            var rk0 = unitR[vk0];
            var uk0 = unitU[vk0];
            vPoL[vk0] = [(Ro - dr0) * rk0[0] - w0 * uk0[0], (Ro - dr0) * rk0[1] - w0 * uk0[1], H];
            vPoR[vk0] = [(Ro - dr0) * rk0[0] + w0 * uk0[0], (Ro - dr0) * rk0[1] + w0 * uk0[1], H];
            vPiR[vk0] = [(Ri - dr0) * rk0[0] + w0 * uk0[0], (Ri - dr0) * rk0[1] + w0 * uk0[1], H];
            vPiL[vk0] = [(Ri - dr0) * rk0[0] - w0 * uk0[0], (Ri - dr0) * rk0[1] - w0 * uk0[1], H];
          }

          for (var vi = 0; vi < N; vi++) {
            var vj = (vi + 1) % N;
            var vob0 = outerBottom[vi];
            var vob1 = outerBottom[vj];
            var vot0 = outerTop[vi];
            var vot1 = outerTop[vj];
            var vib0 = innerBottom[vi];
            var vib1 = innerBottom[vj];
            var vit0 = innerTop[vi];
            var vit1 = innerTop[vj];

            // Bottom rim (-Z)
            pushTriangle(vob0, vib1, vob1);
            pushTriangle(vob0, vib0, vib1);

            // Outer wall (4 coplanar triangles)
            pushTriangle(vob0, vPoR[vi], vot0);
            pushTriangle(vob0, vPoL[vj], vPoR[vi]);
            pushTriangle(vob0, vob1, vPoL[vj]);
            pushTriangle(vob1, vot1, vPoL[vj]);

            // Inner wall (4 coplanar triangles)
            pushTriangle(vib0, vit0, vPiR[vi]);
            pushTriangle(vib0, vPiR[vi], vPiL[vj]);
            pushTriangle(vib0, vPiL[vj], vib1);
            pushTriangle(vib1, vPiL[vj], vit1);

            // Top rim middle patch (+Z)
            pushTriangle(vPoR[vi], vPoL[vj], vPiL[vj]);
            pushTriangle(vPoR[vi], vPiL[vj], vPiR[vi]);
          }

          for (var pk = 0; pk < N; pk++) {
            var pkNext = (pk + 1) % N;
            var rVec = unitR[pk];
            var uVec = unitU[pk];
            var vRings = new Array(profile.length);

            vRings[0] = [
              vPoL[pk],
              outerTop[pk],
              vPoR[pk],
              vPiR[pk],
              innerTop[pk],
              vPiL[pk]
            ];

            for (var vr = 1; vr < profile.length; vr++) {
              var specV = profile[vr];
              var vwr = w0 * specV.widthScale;
              var vdr = vwr * tanHalf;
              var vrO = Ro + specV.outerOffset;
              var vrI = Ri + specV.innerOffset;
              var zV = H + specV.dz;

              vRings[vr] = [
                [(vrO - vdr) * rVec[0] - vwr * uVec[0], (vrO - vdr) * rVec[1] - vwr * uVec[1], zV],
                [vrO * rVec[0], vrO * rVec[1], zV],
                [(vrO - vdr) * rVec[0] + vwr * uVec[0], (vrO - vdr) * rVec[1] + vwr * uVec[1], zV],
                [(vrI - vdr) * rVec[0] + vwr * uVec[0], (vrI - vdr) * rVec[1] + vwr * uVec[1], zV],
                [vrI * rVec[0], vrI * rVec[1], zV],
                [(vrI - vdr) * rVec[0] - vwr * uVec[0], (vrI - vdr) * rVec[1] - vwr * uVec[1], zV]
              ];
            }

            for (var vr2 = 0; vr2 < vRings.length - 1; vr2++) {
              emitRingSideQuads(vRings[vr2], vRings[vr2 + 1]);
            }

            // Non-convex chevron top cap split along (p1, p4)
            var topCap = vRings[4];
            pushQuad(topCap[0], topCap[1], topCap[4], topCap[5]);
            pushQuad(topCap[1], topCap[2], topCap[3], topCap[4]);

            // Tube feature edges
            pushFeatureEdge(outerBottom[pk], outerBottom[pkNext]);
            pushFeatureEdge(innerBottom[pk], innerBottom[pkNext]);
            pushFeatureEdge(outerBottom[pk], outerTop[pk]);
            pushFeatureEdge(innerBottom[pk], innerTop[pk]);
            pushFeatureEdge(vPoR[pk], vPoL[pkNext]);
            pushFeatureEdge(vPiR[pk], vPiL[pkNext]);
            emitPegFeatureEdges(vRings);

            pegFootprints.push({
              base: vRings[0].map(function (pt) { return [pt[0], pt[1]]; }),
              lip: vRings[2].map(function (pt) { return [pt[0], pt[1]]; })
            });
          }
        } else {
          // Chamfered vertex mode (11-vertex chamfered chevron per peg)
          function makeVertexRing11(rVec, uVec, rO, rI, hw, cr, z, apexVert) {
            var ca = cr * 0.6;
            function ptVR(u, r) {
              return [r * rVec[0] + u * uVec[0], r * rVec[1] + u * uVec[1], z];
            }
            return [
              ptVR(-(hw - cr), rO - (hw - cr) * tanHalf),
              ptVR(-ca, rO - ca * tanHalf),
              ptVR(ca, rO - ca * tanHalf),
              ptVR(hw - cr, rO - (hw - cr) * tanHalf),
              ptVR(hw, rO - hw * tanHalf - cr),
              ptVR(hw, rI - hw * tanHalf + cr),
              ptVR(hw - cr, rI - (hw - cr) * tanHalf),
              apexVert || ptVR(0, rI),
              ptVR(-(hw - cr), rI - (hw - cr) * tanHalf),
              ptVR(-hw, rI - hw * tanHalf + cr),
              ptVR(-hw, rO - hw * tanHalf - cr)
            ];
          }

          var vR0 = new Array(N);
          for (var cvk = 0; cvk < N; cvk++) {
            vR0[cvk] = makeVertexRing11(
              unitR[cvk],
              unitU[cvk],
              Ro,
              Ri,
              w0,
              chamfer,
              H,
              innerTop[cvk]
            );
          }

          for (var cvi = 0; cvi < N; cvi++) {
            var cvj = (cvi + 1) % N;
            var cvob0 = outerBottom[cvi];
            var cvob1 = outerBottom[cvj];
            var cvot0 = outerTop[cvi];
            var cvot1 = outerTop[cvj];
            var cvib0 = innerBottom[cvi];
            var cvib1 = innerBottom[cvj];
            var cvit0 = innerTop[cvi];
            var cvit1 = innerTop[cvj];

            // Bottom rim (-Z)
            pushTriangle(cvob0, cvib1, cvob1);
            pushTriangle(cvob0, cvib0, cvib1);

            // Outer wall (6 coplanar triangles)
            pushTriangle(cvob0, vR0[cvi][2], cvot0);
            pushTriangle(cvob0, vR0[cvi][3], vR0[cvi][2]);
            pushTriangle(cvob0, vR0[cvj][0], vR0[cvi][3]);
            pushTriangle(cvob0, cvob1, vR0[cvj][0]);
            pushTriangle(cvob1, vR0[cvj][1], vR0[cvj][0]);
            pushTriangle(cvob1, cvot1, vR0[cvj][1]);

            // Inner wall (4 coplanar triangles)
            pushTriangle(cvib0, cvit0, vR0[cvi][6]);
            pushTriangle(cvib0, vR0[cvi][6], vR0[cvj][8]);
            pushTriangle(cvib0, vR0[cvj][8], cvib1);
            pushTriangle(cvib1, vR0[cvj][8], cvit1);

            // Top rim middle patch (3 strictly convex quads = 6 +Z triangles)
            pushQuad(vR0[cvi][3], vR0[cvj][0], vR0[cvj][10], vR0[cvi][4]);
            pushQuad(vR0[cvi][4], vR0[cvj][10], vR0[cvj][9], vR0[cvi][5]);
            pushQuad(vR0[cvi][5], vR0[cvj][9], vR0[cvj][8], vR0[cvi][6]);
          }

          for (var cpk = 0; cpk < N; cpk++) {
            var cpkNext = (cpk + 1) % N;
            var crVec = unitR[cpk];
            var cuVec = unitU[cpk];

            // Outer apex corner ledge triangle (+Z)
            pushTriangle(vR0[cpk][1], outerTop[cpk], vR0[cpk][2]);

            var cvRings = new Array(profile.length);
            cvRings[0] = vR0[cpk];

            for (var cvr = 1; cvr < profile.length; cvr++) {
              var specCV = profile[cvr];
              var vwrCV = w0 * specCV.widthScale;
              var vrOCV = Ro + specCV.outerOffset;
              var vrICV = Ri + specCV.innerOffset;
              var vcrCV = Math.min(chamfer * specCV.widthScale, (vrOCV - vrICV) * 0.45, vwrCV / 1.65);
              cvRings[cvr] = makeVertexRing11(
                crVec,
                cuVec,
                vrOCV,
                vrICV,
                vwrCV,
                vcrCV,
                H + specCV.dz,
                null
              );
            }

            for (var cvr2 = 0; cvr2 < cvRings.length - 1; cvr2++) {
              emitRingSideQuads(cvRings[cvr2], cvRings[cvr2 + 1]);
            }

            // Top cap on Ring 4 fanned from inner apex q[7]
            var q = cvRings[4];
            pushTriangle(q[7], q[8], q[9]);
            pushTriangle(q[7], q[9], q[10]);
            pushTriangle(q[7], q[10], q[0]);
            pushTriangle(q[7], q[0], q[1]);
            pushTriangle(q[7], q[1], q[2]);
            pushTriangle(q[7], q[2], q[3]);
            pushTriangle(q[7], q[3], q[4]);
            pushTriangle(q[7], q[4], q[5]);
            pushTriangle(q[7], q[5], q[6]);

            // Tube feature edges
            pushFeatureEdge(outerBottom[cpk], outerBottom[cpkNext]);
            pushFeatureEdge(innerBottom[cpk], innerBottom[cpkNext]);
            pushFeatureEdge(outerBottom[cpk], outerTop[cpk]);
            pushFeatureEdge(innerBottom[cpk], innerTop[cpk]);
            pushFeatureEdge(vR0[cpk][1], outerTop[cpk]);
            pushFeatureEdge(outerTop[cpk], vR0[cpk][2]);
            pushFeatureEdge(vR0[cpk][3], vR0[cpkNext][0]);
            pushFeatureEdge(vR0[cpk][6], vR0[cpkNext][8]);
            emitPegFeatureEdges(cvRings);

            pegFootprints.push({
              base: cvRings[0].map(function (pt) { return [pt[0], pt[1]]; }),
              lip: cvRings[2].map(function (pt) { return [pt[0], pt[1]]; })
            });
          }
        }
      }
    }

    // Pack TypedArrays & compute exact bounds and signed mesh volume
    var triCount = triangles.length;
    var positions = new Float32Array(triCount * 9);
    var normals = new Float32Array(triCount * 9);
    var featureEdges = new Float32Array(featureList);
    var wireframeEdges = new Float32Array(wireList);

    var minX = Infinity;
    var minY = Infinity;
    var minZ = Infinity;
    var maxX = -Infinity;
    var maxY = -Infinity;
    var maxZ = -Infinity;
    var maxXY = 0;
    var signedVolume6 = 0;

    for (var t = 0; t < triCount; t++) {
      var tri = triangles[t];
      var v1 = tri.v1;
      var v2 = tri.v2;
      var v3 = tri.v3;
      var n = tri.normal;

      var base = t * 9;
      positions[base] = v1[0];
      positions[base + 1] = v1[1];
      positions[base + 2] = v1[2];
      positions[base + 3] = v2[0];
      positions[base + 4] = v2[1];
      positions[base + 5] = v2[2];
      positions[base + 6] = v3[0];
      positions[base + 7] = v3[1];
      positions[base + 8] = v3[2];

      normals[base] = n[0];
      normals[base + 1] = n[1];
      normals[base + 2] = n[2];
      normals[base + 3] = n[0];
      normals[base + 4] = n[1];
      normals[base + 5] = n[2];
      normals[base + 6] = n[0];
      normals[base + 7] = n[1];
      normals[base + 8] = n[2];

      var verts = [v1, v2, v3];
      for (var vi2 = 0; vi2 < 3; vi2++) {
        var pt = verts[vi2];
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
        if (pt[2] < minZ) minZ = pt[2];
        if (pt[2] > maxZ) maxZ = pt[2];
        var r = Math.hypot(pt[0], pt[1]);
        if (r > maxXY) maxXY = r;
      }

      var c23x = v2[1] * v3[2] - v2[2] * v3[1];
      var c23y = v2[2] * v3[0] - v2[0] * v3[2];
      var c23z = v2[0] * v3[1] - v2[1] * v3[0];
      signedVolume6 += v1[0] * c23x + v1[1] * c23y + v1[2] * c23z;
    }

    var meshVolumeMm3 = signedVolume6 / 6;
    if (pegs.enabled) {
      metrics.volumeMm3 = meshVolumeMm3;
      metrics.volumeCm3 = meshVolumeMm3 / 1000;
    }
    metrics.triangleCount = triCount;
    metrics.binaryByteLength = 84 + 50 * triCount;

    var centerZ = (minZ + maxZ) * 0.5;
    var boundingRadius = Math.hypot(maxXY, (maxZ - minZ) * 0.5);

    return {
      triangles: triangles,
      positions: positions,
      normals: normals,
      featureEdges: featureEdges,
      wireframeEdges: wireframeEdges,
      vertices: {
        outerBottom: outerBottom,
        outerTop: outerTop,
        innerBottom: innerBottom,
        innerTop: innerTop
      },
      pegFootprints: pegFootprints,
      metrics: metrics,
      bounds: {
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
        center: [0, 0, centerZ],
        boundingRadius: boundingRadius
      }
    };
  }

  function generateBinarySTL(mesh, headerText) {
    if (!mesh || !Array.isArray(mesh.triangles)) {
      throw new Error('Invalid mesh object');
    }
    var tris = mesh.triangles;
    var buffer = new ArrayBuffer(84 + 50 * tris.length);
    var view = new DataView(buffer);
    var bytes = new Uint8Array(buffer);

    var header =
      headerText ||
      'Polygon Tube STL (units: mm) D=' +
        mesh.metrics.diameterCm +
        'cm N=' +
        mesh.metrics.sides +
        ' T=' +
        mesh.metrics.wallThicknessMm +
        'mm L=' +
        mesh.metrics.lengthCm +
        'cm';

    for (var i = 0; i < 80 && i < header.length; i++) {
      var code = header.charCodeAt(i);
      bytes[i] = code < 128 ? code : 63;
    }

    view.setUint32(80, tris.length, true);

    var offset = 84;
    for (var t = 0; t < tris.length; t++) {
      var tri = tris[t];
      view.setFloat32(offset, tri.normal[0], true);
      view.setFloat32(offset + 4, tri.normal[1], true);
      view.setFloat32(offset + 8, tri.normal[2], true);

      view.setFloat32(offset + 12, tri.v1[0], true);
      view.setFloat32(offset + 16, tri.v1[1], true);
      view.setFloat32(offset + 20, tri.v1[2], true);

      view.setFloat32(offset + 24, tri.v2[0], true);
      view.setFloat32(offset + 28, tri.v2[1], true);
      view.setFloat32(offset + 32, tri.v2[2], true);

      view.setFloat32(offset + 36, tri.v3[0], true);
      view.setFloat32(offset + 40, tri.v3[1], true);
      view.setFloat32(offset + 44, tri.v3[2], true);

      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }

    return buffer;
  }

  function formatFloat(num) {
    if (Object.is(num, -0) || Math.abs(num) < 1e-12) {
      return '0';
    }
    return Number(num.toPrecision(12)).toString();
  }

  function generateAsciiSTL(mesh, solidName) {
    if (!mesh || !Array.isArray(mesh.triangles)) {
      throw new Error('Invalid mesh object');
    }
    var name = (solidName || 'polygon_tube').replace(/\s+/g, '_');
    var lines = ['solid ' + name];
    var tris = mesh.triangles;

    for (var t = 0; t < tris.length; t++) {
      var tri = tris[t];
      lines.push(
        '  facet normal ' +
          formatFloat(tri.normal[0]) +
          ' ' +
          formatFloat(tri.normal[1]) +
          ' ' +
          formatFloat(tri.normal[2])
      );
      lines.push('    outer loop');
      lines.push(
        '      vertex ' +
          formatFloat(tri.v1[0]) +
          ' ' +
          formatFloat(tri.v1[1]) +
          ' ' +
          formatFloat(tri.v1[2])
      );
      lines.push(
        '      vertex ' +
          formatFloat(tri.v2[0]) +
          ' ' +
          formatFloat(tri.v2[1]) +
          ' ' +
          formatFloat(tri.v2[2])
      );
      lines.push(
        '      vertex ' +
          formatFloat(tri.v3[0]) +
          ' ' +
          formatFloat(tri.v3[1]) +
          ' ' +
          formatFloat(tri.v3[2])
      );
      lines.push('    endloop');
      lines.push('  endfacet');
    }

    lines.push('endsolid ' + name);
    return lines.join('\n') + '\n';
  }

  function trimNumericString(num) {
    return Number(num.toFixed(4)).toString();
  }

  function formatFilename(params, format) {
    var d = trimNumericString(Number(params.diameterCm));
    var n = Math.round(Number(params.sides));
    var t = trimNumericString(Number(params.wallThicknessMm));
    var l = trimNumericString(Number(params.lengthCm));
    var pegs = normalizePegInput(params.pegs);
    var pegPart = '';
    if (pegs.enabled) {
      var pw = trimNumericString(Number(pegs.widthMm));
      var ph = trimNumericString(Number(pegs.heightMm));
      pegPart = '_pegs_' + pegs.placement + '_W' + pw + 'xH' + ph + 'mm';
    }
    var suffix = format === 'ascii' ? '_ascii' : '';
    return 'polygon_tube_D' + d + 'cm_' + n + 'gon_T' + t + 'mm_L' + l + 'cm' + pegPart + suffix + '.stl';
  }

  return {
    MIN_SIDES: MIN_SIDES,
    MAX_SIDES: MAX_SIDES,
    DEFAULT_PEGS: DEFAULT_PEGS,
    validateParams: validateParams,
    computeMetrics: computeMetrics,
    generateTubeMesh: generateTubeMesh,
    generateBinarySTL: generateBinarySTL,
    generateAsciiSTL: generateAsciiSTL,
    formatFilename: formatFilename
  };
});
