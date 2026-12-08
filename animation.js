(() => {
  const canvas = document.querySelector("#blur-canvas");
  const range = document.querySelector("#blur-range");
  const toggle = document.querySelector("#blur-toggle");
  const stageOutput = document.querySelector("#blur-stage");

  if (!(canvas instanceof HTMLCanvasElement) || !range || !toggle || !stageOutput) {
    return;
  }

  const context = canvas.getContext("2d");
  if (!context) return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let amount = reducedMotion.matches ? 0.45 : 0;
  let direction = 1;
  let playing = !reducedMotion.matches;
  let visible = true;
  let lastFrame = performance.now();
  let lastStage = "";

  const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));
  const lerp = (start, end, value) => start + (end - start) * value;
  const smoothstep = (value) => value * value * (3 - 2 * value);

  function curveValue(x, center, value) {
    const eased = smoothstep(value);
    const exponent = lerp(18, 2, smoothstep(clamp(value / 0.55, 0, 1)));
    const sigma = lerp(0.095, 0.46, eased);
    const amplitude = lerp(0.92, 0.66, eased);
    return amplitude * Math.exp(-0.5 * Math.abs((x - center) / sigma) ** exponent);
  }

  function stageFor(value) {
    if (value < 0.23) return "Sharp increments";
    if (value < 0.73) return "Challenging overlap";
    return "Nearly mixed";
  }

  function syncControls() {
    range.value = String(Math.round(amount * 100));
    const stage = stageFor(amount);
    if (stage !== lastStage) {
      stageOutput.value = stage;
      stageOutput.textContent = stage;
      lastStage = stage;
    }
    toggle.textContent = playing ? "Pause" : "Play";
    toggle.setAttribute("aria-pressed", String(!playing));
  }

  function resizeCanvas() {
    const bounds = canvas.getBoundingClientRect();
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(bounds.width * pixelRatio));
    const height = Math.max(1, Math.round(bounds.height * pixelRatio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    draw(bounds.width, bounds.height);
  }

  function makePath(width, height, center, value, closeToBaseline) {
    const left = 58;
    const right = 24;
    const top = 28;
    const bottom = 52;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const baseline = top + plotHeight;
    const path = new Path2D();
    path.moveTo(left, baseline - curveValue(0, center, value) * plotHeight);
    for (let pixel = 0; pixel <= Math.ceil(plotWidth); pixel += 2) {
      const x = pixel / plotWidth;
      const y = curveValue(x, center, value);
      path.lineTo(left + pixel, baseline - y * plotHeight);
    }
    if (closeToBaseline) {
      path.lineTo(left + plotWidth, baseline);
      path.lineTo(left, baseline);
      path.closePath();
    }
    return path;
  }

  function draw(width = canvas.getBoundingClientRect().width, height = canvas.getBoundingClientRect().height) {
    if (width <= 0 || height <= 0) return;

    const left = 58;
    const right = 24;
    const top = 28;
    const bottom = 52;
    const plotWidth = width - left - right;
    const plotHeight = height - top - bottom;
    const baseline = top + plotHeight;

    context.clearRect(0, 0, width, height);
    context.fillStyle = "#f9f8f3";
    context.fillRect(0, 0, width, height);

    context.strokeStyle = "#d9dbd4";
    context.lineWidth = 1;
    for (let index = 0; index <= 5; index += 1) {
      const x = left + (plotWidth * index) / 5;
      context.beginPath();
      context.moveTo(x, top);
      context.lineTo(x, baseline);
      context.stroke();
    }
    for (let index = 0; index <= 3; index += 1) {
      const y = top + (plotHeight * index) / 3;
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(left + plotWidth, y);
      context.stroke();
    }

    const boundaryAlpha = 1 - smoothstep(amount);
    if (boundaryAlpha > 0.03) {
      context.save();
      context.strokeStyle = `rgba(68, 74, 72, ${0.52 * boundaryAlpha})`;
      context.setLineDash([5, 6]);
      context.beginPath();
      context.moveTo(left + plotWidth / 2, top);
      context.lineTo(left + plotWidth / 2, baseline);
      context.stroke();
      context.restore();
    }

    const firstFill = makePath(width, height, 0.31, amount, true);
    const secondFill = makePath(width, height, 0.69, amount, true);
    const firstLine = makePath(width, height, 0.31, amount, false);
    const secondLine = makePath(width, height, 0.69, amount, false);

    context.fillStyle = "rgba(49, 94, 232, 0.16)";
    context.fill(firstFill);
    context.fillStyle = "rgba(240, 108, 82, 0.16)";
    context.fill(secondFill);

    context.lineWidth = Math.max(2.5, width / 330);
    context.lineJoin = "round";
    context.strokeStyle = "#315ee8";
    context.stroke(firstLine);
    context.strokeStyle = "#e8654d";
    context.stroke(secondLine);

    context.strokeStyle = "#777d7a";
    context.lineWidth = 1.25;
    context.beginPath();
    context.moveTo(left, top);
    context.lineTo(left, baseline);
    context.lineTo(left + plotWidth, baseline);
    context.stroke();

    context.fillStyle = "#565c59";
    context.font = "600 12px Inter, system-ui, sans-serif";
    context.textAlign = "center";
    context.fillText("stream position  →", left + plotWidth / 2, height - 17);
    context.save();
    context.translate(18, top + plotHeight / 2);
    context.rotate(-Math.PI / 2);
    context.fillText("class prevalence", 0, 0);
    context.restore();

    context.font = "700 12px Inter, system-ui, sans-serif";
    context.textAlign = "left";
    context.fillStyle = "#315ee8";
    context.fillText("Group A", left + 10, top + 18);
    context.fillStyle = "#d6523d";
    context.fillText("Group B", left + 82, top + 18);
  }

  function tick(now) {
    const elapsed = Math.min(now - lastFrame, 100);
    lastFrame = now;
    if (playing && visible) {
      amount += direction * (elapsed / 9000);
      if (amount >= 1) {
        amount = 1;
        direction = -1;
      } else if (amount <= 0) {
        amount = 0;
        direction = 1;
      }
      syncControls();
      draw();
    }
    requestAnimationFrame(tick);
  }

  range.addEventListener("input", () => {
    amount = Number(range.value) / 100;
    playing = false;
    syncControls();
    draw();
  });

  toggle.addEventListener("click", () => {
    playing = !playing;
    lastFrame = performance.now();
    syncControls();
  });

  reducedMotion.addEventListener("change", (event) => {
    if (event.matches) playing = false;
    syncControls();
  });

  if ("ResizeObserver" in window) {
    new ResizeObserver(resizeCanvas).observe(canvas);
  } else {
    window.addEventListener("resize", resizeCanvas);
  }

  if ("IntersectionObserver" in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      lastFrame = performance.now();
    }, { threshold: 0.05 }).observe(canvas);
  }

  syncControls();
  resizeCanvas();
  requestAnimationFrame(tick);
})();
