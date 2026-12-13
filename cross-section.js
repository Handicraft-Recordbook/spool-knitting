(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) {
      if (Object.prototype.hasOwnProperty.call(attrs, k)) {
        el.setAttribute(k, String(attrs[k]));
      }
    }
    return el;
  }

  function formatCompact(num, digits) {
    return Number(num.toFixed(digits === undefined ? 2 : digits)).toString();
  }

  function pointsToPath(pts, cx, cy, scale) {
    var d = '';
    for (var i = 0; i < pts.length; i++) {
      var x = cx + pts[i][0] * scale;
      var y = cy - pts[i][1] * scale;
      d += (i === 0 ? 'M ' : ' L ') + x.toFixed(2) + ' ' + y.toFixed(2);
    }
    return d + ' Z';
  }

  function renderCrossSection(svg, meshOrError) {
    if (!svg) return;
    while (svg.firstChild) {
      svg.removeChild(svg.firstChild);
    }

    var W = 260;
    var H = 220;
    var cx = W / 2;
    var cy = 104;
    var maxR = 72;

    if (!meshOrError || meshOrError.error) {
      var errText = createSvgEl('text', {
        x: cx,
        y: H / 2,
        'text-anchor': 'middle',
        fill: '#f87171',
        'font-size': '12',
        'font-family': 'sans-serif'
      });
      errText.textContent = (meshOrError && meshOrError.error) || 'パラメーターが無効です';
      svg.appendChild(errText);
      return;
    }

    var m = meshOrError.metrics;
    var hasPegs = Boolean(m.pegs && m.pegs.enabled && meshOrError.pegFootprints && meshOrError.pegFootprints.length);
    var extentRadius = m.outerRadiusMm + (hasPegs ? m.pegs.lipMm : 0);
    var scale = maxR / Math.max(extentRadius, m.outerRadiusMm);
    var rOut = m.outerRadiusMm * scale;
    var aOut = m.outerApothemMm * scale;
    var aIn = m.innerApothemMm * scale;

    // Crosshair axes
    svg.appendChild(
      createSvgEl('line', {
        x1: cx - rOut - 14,
        y1: cy,
        x2: cx + rOut + 14,
        y2: cy,
        stroke: 'rgba(148, 163, 184, 0.2)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3'
      })
    );
    svg.appendChild(
      createSvgEl('line', {
        x1: cx,
        y1: cy - rOut - 14,
        x2: cx,
        y2: cy + rOut + 14,
        stroke: 'rgba(148, 163, 184, 0.2)',
        'stroke-width': 1,
        'stroke-dasharray': '3 3'
      })
    );

    // Outer circumscribing cylinder circle
    svg.appendChild(
      createSvgEl('circle', {
        cx: cx,
        cy: cy,
        r: rOut,
        fill: 'rgba(56, 189, 248, 0.04)',
        stroke: '#38bdf8',
        'stroke-width': 1.4,
        'stroke-dasharray': '4 3'
      })
    );

    // Build outer & inner polygon path (flip Y so 3D -Y flat edge sits at SVG bottom)
    var ob = meshOrError.vertices.outerBottom;
    var ib = meshOrError.vertices.innerBottom;
    var outerD = pointsToPath(ob, cx, cy, scale);
    var innerD = pointsToPath(ib, cx, cy, scale);

    // Filled wall ring
    svg.appendChild(
      createSvgEl('path', {
        d: outerD + ' ' + innerD,
        fill: 'rgba(96, 165, 250, 0.34)',
        'fill-rule': 'evenodd',
        stroke: '#93c5fd',
        'stroke-width': 1.5,
        'stroke-linejoin': 'round'
      })
    );

    // Crisp inner polygon outline
    svg.appendChild(
      createSvgEl('path', {
        d: innerD,
        fill: 'none',
        stroke: '#e2e8f0',
        'stroke-width': 1.1,
        'stroke-linejoin': 'round'
      })
    );

    // Inner inscribed circle hint
    if (aIn > 2) {
      svg.appendChild(
        createSvgEl('circle', {
          cx: cx,
          cy: cy,
          r: aIn,
          fill: 'none',
          stroke: 'rgba(148, 163, 184, 0.35)',
          'stroke-width': 1,
          'stroke-dasharray': '2 2'
        })
      );
    }

    // Peg footprints & outward lip projection
    if (hasPegs) {
      var footprints = meshOrError.pegFootprints;
      for (var p = 0; p < footprints.length; p++) {
        var fp = footprints[p];
        if (fp.lip && fp.lip.length) {
          svg.appendChild(
            createSvgEl('path', {
              d: pointsToPath(fp.lip, cx, cy, scale),
              fill: 'rgba(251, 191, 36, 0.24)',
              stroke: '#fbbf24',
              'stroke-width': 1.1,
              'stroke-linejoin': 'round'
            })
          );
        }
        if (fp.base && fp.base.length) {
          svg.appendChild(
            createSvgEl('path', {
              d: pointsToPath(fp.base, cx, cy, scale),
              fill: 'rgba(251, 191, 36, 0.22)',
              stroke: '#fde68a',
              'stroke-width': 0.9,
              'stroke-linejoin': 'round'
            })
          );
        }
      }
    }

    // Outer diameter callout at top
    var diaExtent = extentRadius * scale;
    var diaY = cy - diaExtent - 12;
    svg.appendChild(
      createSvgEl('line', {
        x1: cx - rOut,
        y1: cy,
        x2: cx - rOut,
        y2: diaY - 3,
        stroke: 'rgba(56, 189, 248, 0.4)',
        'stroke-width': 1
      })
    );
    svg.appendChild(
      createSvgEl('line', {
        x1: cx + rOut,
        y1: cy,
        x2: cx + rOut,
        y2: diaY - 3,
        stroke: 'rgba(56, 189, 248, 0.4)',
        'stroke-width': 1
      })
    );
    svg.appendChild(
      createSvgEl('line', {
        x1: cx - rOut,
        y1: diaY,
        x2: cx + rOut,
        y2: diaY,
        stroke: '#38bdf8',
        'stroke-width': 1.2
      })
    );

    var diaLabel = createSvgEl('text', {
      x: cx,
      y: diaY - 4,
      'text-anchor': 'middle',
      fill: '#7dd3fc',
      'font-size': '11',
      'font-weight': '600',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
    });
    diaLabel.textContent = '外接円 ∅' + formatCompact(m.diameterCm, 2) + ' cm';
    svg.appendChild(diaLabel);

    // Perpendicular wall thickness callout at bottom flat face
    var yOuterEdge = cy + aOut;
    var yInnerEdge = cy + aIn;
    var calloutX = cx;

    svg.appendChild(
      createSvgEl('line', {
        x1: calloutX,
        y1: yInnerEdge,
        x2: calloutX,
        y2: yOuterEdge,
        stroke: '#fbbf24',
        'stroke-width': 2.2
      })
    );

    svg.appendChild(
      createSvgEl('line', {
        x1: calloutX - 6,
        y1: yInnerEdge,
        x2: calloutX + 6,
        y2: yInnerEdge,
        stroke: '#fbbf24',
        'stroke-width': 1.4
      })
    );
    svg.appendChild(
      createSvgEl('line', {
        x1: calloutX - 6,
        y1: yOuterEdge,
        x2: calloutX + 6,
        y2: yOuterEdge,
        stroke: '#fbbf24',
        'stroke-width': 1.4
      })
    );

    var labelY = Math.max(yOuterEdge + 22, cy + diaExtent + 22);
    svg.appendChild(
      createSvgEl('line', {
        x1: calloutX,
        y1: yOuterEdge,
        x2: calloutX,
        y2: labelY - 12,
        stroke: 'rgba(251, 191, 36, 0.65)',
        'stroke-width': 1,
        'stroke-dasharray': '2 2'
      })
    );

    var thickLabel = createSvgEl('text', {
      x: cx,
      y: labelY,
      'text-anchor': 'middle',
      fill: '#fcd34d',
      'font-size': '11',
      'font-weight': '600',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
    });
    thickLabel.textContent =
      '正' +
      m.sides +
      '角形 ・ 壁厚 ' +
      formatCompact(m.wallThicknessMm, 2) +
      ' mm' +
      (hasPegs ? ' ・ 突起 ' + m.pegCount + '本' : '');
    svg.appendChild(thickLabel);
  }

  root.PolygonTubeCrossSection = {
    render: renderCrossSection
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
