"use strict";

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

// Discourage casual saving; displayed media is still accessible to the browser.
document.addEventListener("contextmenu", (event) => event.preventDefault());
document.addEventListener("dragstart", (event) => {
  if (event.target instanceof Element && event.target.closest("img, video, canvas")) {
    event.preventDefault();
  }
});
$$("img, video, canvas").forEach((media) => {
  media.draggable = false;
});

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const mediaVersion = "20261130-3";
const mediaBase = new URL(
  document.currentScript?.dataset.mediaBase || "assets/",
  document.baseURI,
);
const mediaURL = (stem, extension) =>
  new URL(`${stem}.${extension}?v=${mediaVersion}`, mediaBase).href;
const posters = new Map();

function preparePoster(stem) {
  if (posters.has(stem)) return posters.get(stem);
  const image = new Image();
  image.decoding = "async";
  image.fetchPriority = "high";
  image.src = mediaURL(`${stem}-poster`, "webp");
  const ready = image.decode().then(() => image).catch(() => {
    posters.delete(stem);
    return null;
  });
  posters.set(stem, ready);
  if (posters.size > 8) posters.delete(posters.keys().next().value);
  return ready;
}

function prepareOnIntent(button, stem) {
  ["pointerenter", "focus"].forEach((event) =>
    button.addEventListener(event, () => preparePoster(stem())),
  );
}

const cameraNames = [
  "Front",
  "Tele",
  "Left",
  "Right",
  "Rear left",
  "Rear",
  "Rear right",
];
let showControl = true;
let generationTask = "image";
let generationScene = $("#generation [data-scene]").dataset.scene;
let comparisonCamera = null;
const sparseInputViews = [0, 2, 6];
const cameraLayout = [
  [1, 1],
  [1, 0],
  [0, 1],
  [2, 1],
  [0, 2],
  [1, 2],
  [2, 2],
];

function tile(context, source, camera, x, y, width, height, tileWidth = 576, tileHeight = 320) {
  context.drawImage(
    source,
    (camera % 4) * tileWidth,
    Math.floor(camera / 4) * tileHeight,
    tileWidth,
    tileHeight,
    x,
    y,
    width,
    height,
  );
}

const sceneCanvas = $("#scene-canvas");
const sceneContext = sceneCanvas.getContext("2d");
const controlContext = $("#control-canvas").getContext("2d");
const generationInputContext = $("#generation-input-canvas").getContext("2d");
const comparisonThumbnailContexts = $$(".comparison-thumbnail canvas")
  .map((canvas) => canvas.getContext("2d"));

function drawCameraGrid(
  context,
  source,
  tileWidth,
  tileHeight,
  rowOffset = 0,
  layout = cameraLayout,
  names = cameraNames,
  { inputViews = [], fontSize = 11 } = {},
) {
  context.fillStyle = "#eeefe8";
  context.fillRect(0, 0, 864, 480);
  layout.forEach(([column, row], index) => {
    const x = column * 288,
      y = row * 160;
    context.drawImage(
      source,
      (index % 4) * tileWidth,
      (Math.floor(index / 4) + rowOffset) * tileHeight,
      tileWidth,
      tileHeight,
      x,
      y,
      288,
      160,
    );
    const isInput = inputViews.includes(index);
    const label = inputViews.length
      ? `${names[index]} · ${isInput ? "input" : "generated"}`
      : names[index];
    if (isInput) {
      context.strokeStyle = "#386850";
      context.lineWidth = 4;
      context.strokeRect(x + 2, y + 2, 284, 156);
    }
    context.font = `${fontSize}px monospace`;
    const labelHeight = fontSize + 8;
    context.fillStyle = isInput ? "rgba(36,79,57,.92)" : "rgba(20,22,18,.65)";
    const labelWidth = fontSize === 11 ? label.length * 7 : context.measureText(label).width;
    context.fillRect(x + 7, y + 153 - labelHeight, labelWidth + 14, labelHeight);
    context.fillStyle = "#fff";
    context.fillText(label, x + 14, y + 147);
  });
}

function drawScene(source) {
  if (generationTask === "lowres") {
    const tileWidth = (source.videoWidth || source.naturalWidth) / 4;
    const tileHeight = (source.videoHeight || source.naturalHeight) / 4;
    if (comparisonCamera === null) {
      drawCameraGrid(generationInputContext, source, tileWidth, tileHeight, 0, cameraLayout, cameraNames, { fontSize: 17 });
      drawCameraGrid(sceneContext, source, tileWidth, tileHeight, 2, cameraLayout, cameraNames, { fontSize: 17 });
    } else {
      tile(generationInputContext, source, comparisonCamera, 0, 0, 864, 480, tileWidth, tileHeight);
      tile(sceneContext, source, comparisonCamera + 8, 0, 0, 864, 480, tileWidth, tileHeight);
      comparisonThumbnailContexts.forEach((context, camera) =>
        tile(context, source, camera + 8, 0, 0, 144, 80, tileWidth, tileHeight),
      );
    }
  } else {
    drawCameraGrid(sceneContext, source, 576, 320, 0, cameraLayout, cameraNames,
      generationTask === "sparse" ? { inputViews: sparseInputViews, fontSize: 17 } : {});
  }
  if (showControl) {
    const tileWidth = (source.videoWidth || source.naturalWidth) / 4;
    const tileHeight = (source.videoHeight || source.naturalHeight) / (generationTask === "lowres" ? 4 : 2);
    tile(controlContext, source, 7, 0, 0, 576, 320, tileWidth, tileHeight);
  }
}

function player({ prefix, section, draw, initial, autoplay = false }) {
  const playerLabel = {
    scene: "generated video",
    recon: "reconstruction",
    representation: "representation animation",
  }[prefix];
  const video = $(`#${prefix}-video`);
  const play = $(`#${prefix}-play`);
  const time = $(`#${prefix}-time`);
  const message = $(`#${prefix}-message`);
  let poster = null;
  let requested = null;
  let sourceLoaded = false;
  let hasVideo = false;
  let visible = false;
  let nearby = false;
  let wantsPlay = autoplay && !reducedMotion.matches;
  let version = 0;
  let maximum = Number(time.max);
  let pendingTime = null;

  function render() {
    const source = hasVideo && video.readyState >= 2 && video.currentSrc === mediaURL(requested, "mp4")
      ? video : poster;
    if (source) draw(source);
    if (hasVideo) {
      const current = Math.min(video.currentTime, maximum);
      time.value = current;
      time.setAttribute(
        "aria-valuetext",
        `${maximum ? Math.round((current / maximum) * 100) : 0}%`,
      );
    }
  }

  function updateButton() {
    const playing = !video.paused;
    play.textContent = playing ? "Pause" : "Play";
    play.classList.toggle("is-playing", playing);
    play.setAttribute(
      "aria-label",
      `${playing ? "Pause" : "Play"} ${playerLabel}`,
    );
  }

  function resume() {
    if (sourceLoaded && wantsPlay && visible && !document.hidden) {
      video.play().catch(() => updateButton());
    }
  }

  function ensureSource() {
    if (sourceLoaded) return;
    sourceLoaded = true;
    video.src = mediaURL(requested, "mp4");
    video.load();
  }

  function prepare() {
    const currentVersion = version;
    preparePoster(requested).then((image) => {
      if (currentVersion !== version) return;
      poster = image;
      render();
      if (visible) {
        ensureSource();
        resume();
      }
    });
  }

  function load(stem) {
    if (requested === stem) return;
    ++version;
    hasVideo = false;
    poster = null;
    video.pause();
    sourceLoaded = false;
    requested = stem;
    if (!visible && video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
    pendingTime = null;
    message.hidden = true;
    time.value = 0;
    time.setAttribute("aria-valuetext", "0%");
    if (visible || nearby) prepare();
    if (visible) {
      ensureSource();
      resume();
    }
  }

  function seek(seconds) {
    wantsPlay = false;
    video.pause();
    pendingTime = seconds;
    ensureSource();
    if (video.readyState >= 1) {
      video.currentTime = Math.min(seconds, video.duration - 0.1);
      pendingTime = null;
    }
  }

  video.addEventListener("loadedmetadata", () => {
    if (video.currentSrc !== mediaURL(requested, "mp4")) return;
    if (pendingTime !== null) seek(pendingTime);
  });
  video.addEventListener("loadeddata", () => {
    if (video.currentSrc !== mediaURL(requested, "mp4")) return;
    hasVideo = true;
    maximum = Math.max(0, video.duration - 0.1);
    time.max = maximum.toFixed(1);
    render();
    resume();
  });
  video.addEventListener("seeked", render);
  video.addEventListener("timeupdate", render);
  video.addEventListener("play", updateButton);
  video.addEventListener("pause", () => {
    updateButton();
    render();
  });
  video.addEventListener("error", () => {
    if (!sourceLoaded || video.currentSrc !== mediaURL(requested, "mp4")) return;
    message.textContent = "Video could not load. Reload the page to try again.";
    message.hidden = false;
    updateButton();
  });
  play.addEventListener("click", () => {
    ensureSource();
    wantsPlay = video.paused;
    if (wantsPlay) resume();
    else video.pause();
  });
  time.addEventListener("input", () => {
    seek(Number(time.value));
  });

  if ("requestVideoFrameCallback" in video) {
    const frame = () => {
      render();
      video.requestVideoFrameCallback(frame);
    };
    video.requestVideoFrameCallback(frame);
  }

  new IntersectionObserver(
    ([entry]) => {
      nearby = entry.isIntersecting;
      if (nearby) prepare();
    },
    { rootMargin: "250px 0px" },
  ).observe(section);
  new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible) {
        prepare();
        ensureSource();
        resume();
      } else video.pause();
    },
    { threshold: 0.08 },
  ).observe(section);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) video.pause();
    else resume();
  });
  reducedMotion.addEventListener("change", (event) => {
    if (event.matches) {
      wantsPlay = false;
      video.pause();
    }
  });
  load(initial);
  return { load, render, seek };
}

const scenePlayer = player({
  prefix: "scene",
  section: $("#generation"),
  draw: drawScene,
  initial: generationScene,
  autoplay: true,
});

function generationStem(task = generationTask, scene = generationScene) {
  if (task === "image") return scene;
  if (task === "lowres") return `lowres-${scene}-compare-control`;
  return `sparse-${scene}-control`;
}

function updateGenerationView() {
  const lowres = generationTask === "lowres";
  const sparse = generationTask === "sparse";
  const rig = $("#generation .rig");
  $(".generation-viewer").classList.toggle("is-comparison", lowres);
  const focused = lowres && comparisonCamera !== null;
  $(".generation-stage").classList.toggle("is-camera-focused", focused);
  $(".comparison-overview").hidden = !focused;
  updateComparison();
  $("#control-toggle").setAttribute("aria-pressed", String(showControl));
  rig.hidden = showControl;
  rig.setAttribute("aria-label", lowres
    ? "Select a camera to enlarge its input and output comparison"
    : "Seven-camera layout around the vehicle");
  $(".control-preview").hidden = !showControl;
  $("#generation .aside-heading > span").textContent = showControl
    ? "Object tracks" : lowres ? "Click to enlarge ↗" : "Camera rig";
  $$("[data-generation-camera]").forEach((button) => {
    const camera = Number(button.dataset.generationCamera);
    button.disabled = !lowres;
    button.classList.toggle("is-input", sparse && sparseInputViews.includes(camera));
    button.setAttribute("aria-pressed", String(lowres && comparisonCamera === camera));
    button.title = lowres ? `Compare ${cameraNames[camera]} view` : cameraNames[camera];
  });
  $("#generation-all-views").hidden = !lowres || showControl;
  $("#generation-all-views").setAttribute("aria-pressed", String(comparisonCamera === null));
  const view = comparisonCamera === null ? "All 7 views" : `${cameraNames[comparisonCamera]} view`;
  $("#generation-comparison-view").textContent = view;
  $("#generation-input-canvas").setAttribute("aria-label",
    `${view}, low-resolution input to the left of the comparison divider`);
  sceneCanvas.setAttribute("aria-label", sparse
    ? "Front, Left, and Rear right input videos with four generated camera views; green borders mark inputs"
    : lowres ? `${view}, high-resolution output to the right of the comparison divider`
      : "All seven synchronized generated camera views");
}

function updateGenerationTask() {
  const lowres = generationTask === "lowres";
  const sparse = generationTask === "sparse";
  $("#generation-comparison").hidden = !lowres;
  $("#generation-legend").hidden = !sparse;
  updateGenerationView();
  $("#generation-caption").textContent = {
    image: "Condition: first frames + object tracks.",
    lowres: "Click a camera for a closer comparison, with all seven views below. All views returns to the grid. Drag the divider to compare input (left) and output (right). Condition: low-resolution videos + object tracks.",
    sparse: "3 input views → 7-view video. Inputs: Front, Left, Rear right. Generated views: Tele, Right, Rear left, Rear. Condition also includes object tracks.",
  }[generationTask];
  sceneContext.clearRect(0, 0, 864, 480);
  generationInputContext.clearRect(0, 0, 864, 480);
  controlContext.clearRect(0, 0, 576, 320);
  scenePlayer.load(generationStem());
}

const comparisonRange = $("#generation-compare");
const generationStage = $(".generation-stage");
let comparisonPointer = null;

function updateComparison() {
  const value = Number(comparisonRange.value);
  generationStage.style.setProperty("--comparison-position", `${value}%`);
  const focused = generationTask === "lowres" && comparisonCamera !== null;
  generationStage.style.setProperty("--comparison-boundary",
    `${focused ? 100 / 6 + value * 2 / 3 : value}%`);
  comparisonRange.setAttribute("aria-valuetext", `${value}% input, ${100 - value}% output`);
}

function moveComparison(event) {
  const bounds = comparisonRange.getBoundingClientRect();
  comparisonRange.value = Math.round(Math.max(0, Math.min(100,
    ((event.clientX - bounds.left) / bounds.width) * 100)));
  updateComparison();
}

comparisonRange.addEventListener("input", updateComparison);
comparisonRange.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary || event.button !== 0) return;
  event.preventDefault();
  comparisonRange.focus({ preventScroll: true });
  comparisonPointer = event.pointerId;
  comparisonRange.setPointerCapture(event.pointerId);
  moveComparison(event);
});
comparisonRange.addEventListener("pointermove", (event) => {
  if (event.pointerId === comparisonPointer) moveComparison(event);
});
comparisonRange.addEventListener("pointerup", (event) => {
  if (event.pointerId !== comparisonPointer) return;
  moveComparison(event);
  comparisonRange.releasePointerCapture(event.pointerId);
  comparisonPointer = null;
});
comparisonRange.addEventListener("lostpointercapture", () => {
  comparisonPointer = null;
});

updateComparison();

$$("[data-generation-camera]").forEach((button) =>
  button.addEventListener("click", () => {
    if (generationTask !== "lowres") return;
    comparisonCamera = Number(button.dataset.generationCamera);
    updateGenerationView();
    scenePlayer.render();
  }),
);
$("#generation-all-views").addEventListener("click", () => {
  comparisonCamera = null;
  updateGenerationView();
  scenePlayer.render();
});

$$("[data-generation-task]").forEach((button) => {
  prepareOnIntent(button, () => generationStem(button.dataset.generationTask));
  button.addEventListener("click", () => {
    if (generationTask === button.dataset.generationTask) return;
    showControl = button.dataset.generationTask === "image";
    generationTask = button.dataset.generationTask;
    $$("[data-generation-task]").forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
    );
    updateGenerationTask();
  });
});

$$("[data-scene]").forEach((button) => {
  prepareOnIntent(button, () => generationStem(generationTask, button.dataset.scene));
  button.addEventListener("click", () => {
    if (generationScene === button.dataset.scene) return;
    $$("[data-scene]").forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
    );
    generationScene = button.dataset.scene;
    controlContext.clearRect(0, 0, 576, 320);
    scenePlayer.load(generationStem());
  });
});
$("#control-toggle").addEventListener("click", () => {
  showControl = !showControl;
  updateGenerationView();
  scenePlayer.render();
});

const representationCanvas = $("#representation-canvas");
const representationContext = representationCanvas.getContext("2d");
const methodStages = $$("[data-method-time]");
const representationPlayer = player({
  prefix: "representation",
  section: $(".representation-player"),
  draw: (source) => {
    representationContext.drawImage(source, 0, 0, 1840, 780);
    const time = $("#representation-video").currentTime;
    const stage = time < 1.2 ? 0 : time < 3.2 ? 1 : 2;
    methodStages.forEach((button, index) =>
      button.setAttribute("aria-pressed", String(index === stage)),
    );
  },
  initial: "representation",
  autoplay: true,
});
methodStages.forEach((button) =>
  button.addEventListener("click", () =>
    representationPlayer.seek(Number(button.dataset.methodTime)),
  ),
);

const timings = {
  sampling: [1754, 1622, 648, 169],
  total: [1892, 1869, 766, 215],
};
function updateMetric(metric) {
  const values = timings[metric];
  const maximum = Math.max(...values);
  $$("[data-metric]").forEach((button) =>
    button.setAttribute(
      "aria-pressed",
      String(button.dataset.metric === metric),
    ),
  );
  $$(".bar-row").forEach((row, index) => {
    row.querySelector("i").style.width = `${(values[index] / maximum) * 100}%`;
    row.querySelector("output").textContent =
      `${Math.floor(values[index] / 60)} min ${String(values[index] % 60).padStart(2, "0")} s`;
  });
  $("#speedup").innerHTML =
    `${(values[0] / values[3]).toFixed(1)}<span>×</span>`;
  $("#speedup-label").textContent =
    metric === "sampling" ? "faster sampling" : "faster end-to-end";
}
$$("[data-metric]").forEach((button) =>
  button.addEventListener("click", () => updateMetric(button.dataset.metric)),
);
updateMetric("sampling");

const reconstructionCanvas = $("#recon-canvas");
const reconstructionContext = reconstructionCanvas.getContext("2d");
let reconstructionKind = "recon";
let reconstructionDataset = "physicalai";
const reconstructionTokenRatios = {
  physicalai: ["0.25", "0.0625"],
  waymo: ["0.35", "0.0875"],
  argoverse: ["0.25", "0.0625"],
};
function drawReconstruction(source) {
  const rowOffset = reconstructionKind === "recon" ? 2 : 0;
  const cameras = reconstructionConfig.rigs[reconstructionDataset]?.cameras;
  drawCameraGrid(
    reconstructionContext,
    source,
    432,
    240,
    rowOffset,
    cameras?.map((camera) => camera.position),
    cameras?.map((camera) => camera.label),
  );
}
const reconPlayer = player({
  prefix: "recon",
  section: $("#reconstruction .main-view"),
  draw: drawReconstruction,
  initial: "recon-merge",
  autoplay: true,
});
function reconstructionSceneButtons() {
  const scenes = reconstructionConfig.scenes.filter(
    (scene) => scene.dataset === reconstructionDataset,
  );
  $(".recon-tabs").replaceChildren(
    ...scenes.map((scene, index) => {
      const button = document.createElement("button");
      button.dataset.recon = scene.name;
      button.textContent = scene.label;
      button.setAttribute("aria-pressed", String(index === 0));
      prepareOnIntent(button, () => `recon-${scene.name}`);
      button.addEventListener("click", () => {
        $$("[data-recon]").forEach((other) =>
          other.setAttribute("aria-pressed", String(other === button)),
        );
        reconPlayer.load(`recon-${scene.name}`);
      });
      return button;
    }),
  );
  return scenes[0].name;
}

function updateReconstructionLabel() {
  const cameras = reconstructionConfig.rigs[reconstructionDataset]?.cameras;
  const count = cameras?.length ?? cameraNames.length;
  reconstructionCanvas.setAttribute(
    "aria-label",
    `All ${count} synchronized ${reconstructionKind === "gt" ? "ground-truth" : "reconstructed"} camera views`,
  );
  const ratios = reconstructionTokenRatios[reconstructionDataset];
  ["#recon-wan22-ratio", "#recon-wan21-ratio"].forEach((selector, index) => {
    $(selector).firstChild.textContent = ratios[index];
  });
}

reconstructionSceneButtons();
$$("[data-recon-dataset]").forEach((button) =>
  button.addEventListener("click", () => {
    if (reconstructionDataset === button.dataset.reconDataset) return;
    reconstructionDataset = button.dataset.reconDataset;
    const physical = reconstructionDataset === "physicalai";
    $$("[data-recon-dataset]").forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
    );
    $("#recon-physical-rig").hidden = !physical;
    const diagram = $("#recon-rig-image");
    diagram.hidden = physical;
    if (!physical) diagram.src = mediaURL(`rig-${reconstructionDataset}`, "svg");
    $("#recon-rig").setAttribute(
      "aria-label",
      physical
        ? "Cosmos seven-camera layout around the vehicle"
        : `${reconstructionConfig.rigs[reconstructionDataset].label} ${reconstructionConfig.rigs[reconstructionDataset].cameras.length}-camera layout around the vehicle`,
    );
    $("#recon-note").hidden = physical;
    $("#recon-results").hidden = !physical;
    updateReconstructionLabel();
    reconstructionContext.clearRect(0, 0, 864, 480);
    reconPlayer.load(`recon-${reconstructionSceneButtons()}`);
  }),
);
$$("[data-recon-kind]").forEach((button) =>
  button.addEventListener("click", () => {
    reconstructionKind = button.dataset.reconKind;
    $$("[data-recon-kind]").forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
    );
    updateReconstructionLabel();
    reconPlayer.render();
  }),
);

$$("[data-recon-environment]").forEach((button) =>
  button.addEventListener("click", () => {
    const environment = button.dataset.reconEnvironment;
    $$("[data-recon-environment]").forEach((other) =>
      other.setAttribute("aria-pressed", String(other === button)),
    );
    $$("#recon-results [data-static]").forEach((cell) => {
      cell.textContent = cell.dataset[environment];
    });
    $("#recon-results-caption").textContent =
      `Cosmos ${environment}-scene reconstruction and multi-view consistency. Values from Tables 1 and 2 of the paper.`;
  }),
);
