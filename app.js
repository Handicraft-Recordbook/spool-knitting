(function () {
  'use strict';

  var Geom = window.PolygonTubeGeometry;
  var Viewer = window.PolygonTubeViewer;
  var CrossSection = window.PolygonTubeCrossSection;

  var els = {
    inputDiameter: document.getElementById('input-diameter'),
    sliderDiameter: document.getElementById('slider-diameter'),
    hintDiameter: document.getElementById('hint-diameter'),

    inputSides: document.getElementById('input-sides'),
    sliderSides: document.getElementById('slider-sides'),
    hintSides: document.getElementById('hint-sides'),
    sidesPresets: document.getElementById('sides-presets'),

    inputThickness: document.getElementById('input-thickness'),
    sliderThickness: document.getElementById('slider-thickness'),
    hintThickness: document.getElementById('hint-thickness'),

    inputLength: document.getElementById('input-length'),
    sliderLength: document.getElementById('slider-length'),
    hintLength: document.getElementById('hint-length'),

    inputPegsEnabled: document.getElementById('input-pegs-enabled'),
    pegsControls: document.getElementById('pegs-controls'),
    optPegVertex: document.getElementById('opt-peg-vertex'),
    optPegEdge: document.getElementById('opt-peg-edge'),

    inputPegWidth: document.getElementById('input-peg-width'),
    sliderPegWidth: document.getElementById('slider-peg-width'),
    hintPegWidth: document.getElementById('hint-peg-width'),

    inputPegHeight: document.getElementById('input-peg-height'),
    sliderPegHeight: document.getElementById('slider-peg-height'),

    inputPegLip: document.getElementById('input-peg-lip'),
    sliderPegLip: document.getElementById('slider-peg-lip'),

    inputPegChamfer: document.getElementById('input-peg-chamfer'),
    sliderPegChamfer: document.getElementById('slider-peg-chamfer'),
    hintPegChamfer: document.getElementById('hint-peg-chamfer'),

    validationBanner: document.getElementById('validation-banner'),
    crossSectionSvg: document.getElementById('cross-section-svg'),

    mOuterDia: document.getElementById('m-outer-dia'),
    mOuterSide: document.getElementById('m-outer-side'),
    mOuterSpanLabel: document.getElementById('m-outer-span-label'),
    mOuterSpan: document.getElementById('m-outer-span'),
    mCornerThick: document.getElementById('m-corner-thick'),
    mInnerInscribed: document.getElementById('m-inner-inscribed'),
    mInnerCircum: document.getElementById('m-inner-circum'),
    mArea: document.getElementById('m-area'),
    mVolume: document.getElementById('m-volume'),
    mTotalHeight: document.getElementById('m-total-height'),
    mPegCount: document.getElementById('m-peg-count'),
    metricMeshInfo: document.getElementById('metric-mesh-info'),

    exportSizeHint: document.getElementById('export-size-hint'),
    optBinary: document.getElementById('opt-binary'),
    optAscii: document.getElementById('opt-ascii'),
    btnDownload: document.getElementById('btn-download'),
    exportStatus: document.getElementById('export-status'),

    canvas: document.getElementById('viewport-canvas'),
    rendererModeBadge: document.getElementById('renderer-mode-badge')
  };

  var viewer = new Viewer(els.canvas);
  var currentMesh = null;
  var currentParams = null;

  if (els.rendererModeBadge) {
    els.rendererModeBadge.textContent = viewer.mode === 'webgl' ? 'WebGL' : '2D投影';
  }

  function formatByteSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getSelectedPegPlacement() {
    var checked = document.querySelector('input[name="peg-placement"]:checked');
    return checked ? checked.value : 'vertex';
  }

  function readParamsFromInputs() {
    return {
      diameterCm: els.inputDiameter.value,
      sides: els.inputSides.value,
      wallThicknessMm: els.inputThickness.value,
      lengthCm: els.inputLength.value,
      pegs: {
        enabled: els.inputPegsEnabled.checked,
        placement: getSelectedPegPlacement(),
        widthMm: els.inputPegWidth.value,
        heightMm: els.inputPegHeight.value,
        lipMm: els.inputPegLip.value,
        chamferMm: els.inputPegChamfer.value
      }
    };
  }

  function updatePresetButtons(sidesVal) {
    var buttons = els.sidesPresets.querySelectorAll('.preset-btn');
    for (var i = 0; i < buttons.length; i++) {
      var btn = buttons[i];
      var s = Number(btn.getAttribute('data-sides'));
      btn.classList.toggle('is-active', s === sidesVal);
    }
  }

  function syncSlidersAndHints(validation) {
    var d = validation.normalized.diameterCm;
    var n = validation.normalized.sides;
    var t = validation.normalized.wallThicknessMm;
    var l = validation.normalized.lengthCm;
    var pegs = validation.normalized.pegs;

    els.pegsControls.hidden = !pegs.enabled;
    els.optPegVertex.classList.toggle('is-active', pegs.placement === 'vertex');
    els.optPegEdge.classList.toggle('is-active', pegs.placement === 'edge');

    if (d > 0) {
      els.hintDiameter.textContent = '= ' + (d * 10).toFixed(1) + ' mm';
      if (d <= Number(els.sliderDiameter.max) && d >= Number(els.sliderDiameter.min)) {
        els.sliderDiameter.value = String(d);
      }
    } else {
      els.hintDiameter.textContent = '無効な値';
    }

    if (Number.isInteger(n) && n >= Geom.MIN_SIDES && n <= Geom.MAX_SIDES) {
      updatePresetButtons(n);
      if (n <= Number(els.sliderSides.max)) {
        els.sliderSides.value = String(n);
      } else {
        els.sliderSides.value = els.sliderSides.max;
      }
    } else {
      updatePresetButtons(-1);
    }

    if (Number.isFinite(validation.outerApothemMm)) {
      var safeMax = Math.max(0.1, Math.floor((validation.outerApothemMm - 0.05) * 100) / 100);
      els.sliderThickness.max = String(safeMax);
      els.hintThickness.textContent = '上限 < ' + validation.outerApothemMm.toFixed(2) + ' mm';
      if (t > 0 && t <= safeMax) {
        els.sliderThickness.value = String(t);
      }
    } else {
      els.hintThickness.textContent = '上限 —';
    }

    if (l > 0) {
      els.hintLength.textContent = '= ' + (l * 10).toFixed(1) + ' mm';
      if (l <= Number(els.sliderLength.max) && l >= Number(els.sliderLength.min)) {
        els.sliderLength.value = String(l);
      }
    } else {
      els.hintLength.textContent = '無効な値';
    }

    if (Number.isFinite(validation.maxPegWidthMm)) {
      var safePegMax = Math.max(0.5, Math.floor((validation.maxPegWidthMm - 0.06) * 10) / 10);
      els.sliderPegWidth.max = String(safePegMax);
      els.hintPegWidth.textContent = '上限 < ' + validation.maxPegWidthMm.toFixed(2) + ' mm';
      if (pegs.widthMm > 0 && pegs.widthMm <= safePegMax) {
        els.sliderPegWidth.value = String(pegs.widthMm);
      }
    } else {
      els.hintPegWidth.textContent = '上限 —';
    }

    if (pegs.heightMm >= 2 && pegs.heightMm <= Number(els.sliderPegHeight.max)) {
      els.sliderPegHeight.value = String(pegs.heightMm);
    }
    if (pegs.lipMm >= 0 && pegs.lipMm <= Number(els.sliderPegLip.max)) {
      els.sliderPegLip.value = String(pegs.lipMm);
    }

    if (Number.isFinite(validation.maxPegChamferMm)) {
      var safeChamferMax = Math.max(
        0.05,
        Math.floor((validation.maxPegChamferMm - 0.025) * 20) / 20
      );
      els.sliderPegChamfer.max = String(safeChamferMax);
      els.hintPegChamfer.textContent =
        '上限 < ' + validation.maxPegChamferMm.toFixed(2) + ' mm (0で面取りなし)';
      if (pegs.chamferMm >= 0 && pegs.chamferMm <= safeChamferMax) {
        els.sliderPegChamfer.value = String(pegs.chamferMm);
      }
    } else {
      els.hintPegChamfer.textContent = '上限 —';
    }
  }

  function applyFieldErrorStyles(fieldErrors) {
    els.inputDiameter.classList.toggle('is-invalid', Boolean(fieldErrors.diameterCm));
    els.inputSides.classList.toggle('is-invalid', Boolean(fieldErrors.sides));
    els.inputThickness.classList.toggle('is-invalid', Boolean(fieldErrors.wallThicknessMm));
    els.inputLength.classList.toggle('is-invalid', Boolean(fieldErrors.lengthCm));
    els.inputPegWidth.classList.toggle('is-invalid', Boolean(fieldErrors.pegWidthMm));
    els.inputPegHeight.classList.toggle('is-invalid', Boolean(fieldErrors.pegHeightMm));
    els.inputPegLip.classList.toggle('is-invalid', Boolean(fieldErrors.pegLipMm));
    els.inputPegChamfer.classList.toggle('is-invalid', Boolean(fieldErrors.pegChamferMm));
  }

  function getSelectedFormat() {
    var checked = document.querySelector('input[name="stl-format"]:checked');
    return checked ? checked.value : 'binary';
  }

  function updateMetricsDisplay(m) {
    els.mOuterDia.textContent = m.outerDiameterMm.toFixed(2) + ' mm';
    els.mOuterSide.textContent = m.outerSideLengthMm.toFixed(2) + ' mm';
    els.mOuterSpanLabel.textContent = m.sides % 2 === 0 ? '外周の対辺距離' : '外周の高さ(頂点-辺)';
    els.mOuterSpan.textContent = m.outerSpanMm.toFixed(2) + ' mm';
    els.mCornerThick.textContent = m.cornerThicknessMm.toFixed(2) + ' mm';
    els.mInnerInscribed.textContent = m.innerInscribedDiameterMm.toFixed(2) + ' mm';
    els.mInnerCircum.textContent = m.innerCircumscribedDiameterMm.toFixed(2) + ' mm';
    els.mArea.textContent = (m.crossSectionAreaMm2 / 100).toFixed(2) + ' cm²';
    els.mVolume.textContent = m.volumeCm3.toFixed(2) + ' cm³';
    els.mTotalHeight.textContent = m.totalHeightMm.toFixed(1) + ' mm';
    els.mPegCount.textContent = m.pegCount > 0 ? m.pegCount + ' 本' : 'なし';
    els.metricMeshInfo.textContent = m.triangleCount + ' 三角形';

    var format = getSelectedFormat();
    if (format === 'binary') {
      els.exportSizeHint.textContent = formatByteSize(m.binaryByteLength);
    } else {
      els.exportSizeHint.textContent = '約 ' + formatByteSize(m.triangleCount * 220);
    }
  }

  function clearMetricsDisplay() {
    var dashes = [
      els.mOuterDia,
      els.mOuterSide,
      els.mOuterSpan,
      els.mCornerThick,
      els.mInnerInscribed,
      els.mInnerCircum,
      els.mArea,
      els.mVolume,
      els.mTotalHeight,
      els.mPegCount
    ];
    for (var i = 0; i < dashes.length; i++) {
      dashes[i].textContent = '—';
    }
    els.metricMeshInfo.textContent = '—';
    els.exportSizeHint.textContent = '—';
  }

  function refresh(autoFit) {
    var raw = readParamsFromInputs();
    var validation = Geom.validateParams(raw);
    syncSlidersAndHints(validation);
    applyFieldErrorStyles(validation.fieldErrors);

    if (!validation.valid) {
      currentMesh = null;
      currentParams = null;
      els.validationBanner.textContent = validation.errors.join(' ');
      els.validationBanner.hidden = false;
      els.btnDownload.disabled = true;
      clearMetricsDisplay();
      CrossSection.render(els.crossSectionSvg, { error: validation.errors[0] });
      return;
    }

    els.validationBanner.hidden = true;
    els.validationBanner.textContent = '';
    els.btnDownload.disabled = false;

    currentParams = validation.normalized;
    currentMesh = Geom.generateTubeMesh(currentParams);
    updateMetricsDisplay(currentMesh.metrics);
    CrossSection.render(els.crossSectionSvg, currentMesh);
    viewer.setMesh(currentMesh, Boolean(autoFit));
  }

  function bindInputPair(numInput, sliderInput, isInteger) {
    numInput.addEventListener('input', function () {
      refresh(false);
    });
    sliderInput.addEventListener('input', function () {
      numInput.value = isInteger ? String(Math.round(Number(sliderInput.value))) : sliderInput.value;
      refresh(false);
    });
  }

  bindInputPair(els.inputDiameter, els.sliderDiameter, false);
  bindInputPair(els.inputSides, els.sliderSides, true);
  bindInputPair(els.inputThickness, els.sliderThickness, false);
  bindInputPair(els.inputLength, els.sliderLength, false);
  bindInputPair(els.inputPegWidth, els.sliderPegWidth, false);
  bindInputPair(els.inputPegHeight, els.sliderPegHeight, false);
  bindInputPair(els.inputPegLip, els.sliderPegLip, false);
  bindInputPair(els.inputPegChamfer, els.sliderPegChamfer, false);

  els.inputPegsEnabled.addEventListener('change', function () {
    refresh(false);
  });

  var placementRadios = document.querySelectorAll('input[name="peg-placement"]');
  for (var p = 0; p < placementRadios.length; p++) {
    placementRadios[p].addEventListener('change', function () {
      refresh(false);
    });
  }

  els.sidesPresets.addEventListener('click', function (e) {
    var btn = e.target.closest('.preset-btn');
    if (!btn) return;
    var val = btn.getAttribute('data-sides');
    els.inputSides.value = val;
    els.sliderSides.value = val;
    refresh(false);
  });

  var formatRadios = document.querySelectorAll('input[name="stl-format"]');
  for (var i = 0; i < formatRadios.length; i++) {
    formatRadios[i].addEventListener('change', function () {
      var fmt = getSelectedFormat();
      els.optBinary.classList.toggle('is-active', fmt === 'binary');
      els.optAscii.classList.toggle('is-active', fmt === 'ascii');
      if (currentMesh) {
        updateMetricsDisplay(currentMesh.metrics);
      }
    });
  }

  // Viewport camera presets
  var viewButtons = document.querySelectorAll('[data-view]');
  for (var j = 0; j < viewButtons.length; j++) {
    viewButtons[j].addEventListener('click', function () {
      var view = this.getAttribute('data-view');
      viewer.setViewPreset(view);
      if (view !== 'reset') {
        for (var k = 0; k < viewButtons.length; k++) {
          var b = viewButtons[k];
          if (b.getAttribute('data-view') !== 'reset') {
            b.classList.toggle('is-active', b === this);
          }
        }
      } else {
        for (var k2 = 0; k2 < viewButtons.length; k2++) {
          viewButtons[k2].classList.toggle(
            'is-active',
            viewButtons[k2].getAttribute('data-view') === 'iso'
          );
        }
      }
    });
  }

  // Viewport display toggles
  var toggleButtons = document.querySelectorAll('[data-toggle]');
  for (var t = 0; t < toggleButtons.length; t++) {
    toggleButtons[t].addEventListener('click', function () {
      var key = this.getAttribute('data-toggle');
      var next = !this.classList.contains('is-active');
      this.classList.toggle('is-active', next);
      var update = {};
      update[key] = next;
      viewer.setOptions(update);
    });
  }

  // STL Download
  els.btnDownload.addEventListener('click', function () {
    if (!currentMesh || !currentParams) return;

    try {
      var format = getSelectedFormat();
      var filename = Geom.formatFilename(currentParams, format);
      var blob;
      var byteSize;

      if (format === 'binary') {
        var buffer = Geom.generateBinarySTL(currentMesh);
        byteSize = buffer.byteLength;
        blob = new Blob([buffer], { type: 'model/stl' });
      } else {
        var text = Geom.generateAsciiSTL(currentMesh, 'polygon_tube');
        byteSize = new Blob([text]).size;
        blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      }

      var url = URL.createObjectURL(blob);
      var link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(function () {
        URL.revokeObjectURL(url);
      }, 1000);

      els.exportStatus.classList.remove('is-error');
      els.exportStatus.textContent =
        '出力完了: ' + filename + ' (' + formatByteSize(byteSize) + ')';
    } catch (err) {
      els.exportStatus.classList.add('is-error');
      els.exportStatus.textContent = '出力エラー: ' + (err && err.message ? err.message : String(err));
    }
  });

  // Initial render
  refresh(true);
})();
