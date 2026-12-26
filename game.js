(() => {
  const canvas = document.querySelector("#game");
  const ctx = canvas.getContext("2d");
  const overlay = document.querySelector("#overlay");
  const bikeSelect = document.querySelector("#bike-select");
  const routeSelect = document.querySelector("#route-select");
  const speedDisplay = document.querySelector("#speed");
  const distanceDisplay = document.querySelector("#distance");
  const bestDisplay = document.querySelector("#best");
  const routeLabel = document.querySelector("#route-label");
  const landmark = document.querySelector("#landmark");
  const toast = document.querySelector("#toast");
  const pauseButton = document.querySelector("#pause-button");

  const routes = {
    central: ["Kanpur Central", "Ghantaghar", "Kidwai Nagar", "Govind Nagar", "Barra", "Kalyanpur"],
    barra: ["Barra", "Govind Nagar", "Kidwai Nagar", "Ghantaghar", "Kanpur Central"],
    kidwai: ["Kidwai Nagar", "Barra", "Govind Nagar", "Kanpur Central", "Kalyanpur"],
    kalyanpur: ["Kalyanpur", "Kanpur Central", "Ghantaghar", "Govind Nagar", "Kidwai Nagar"]
  };
  const bikes = {
    ns400z: { name: "Pulsar NS400Z", topSpeed: 178, color: "#d8f56a" },
    bullet350: { name: "Bullet 350", topSpeed: 132, color: "#d66c4e" },
    ns250: { name: "Pulsar NS250", topSpeed: 158, color: "#55b7ce" },
    gt650: { name: "Continental GT 650", topSpeed: 165, color: "#f0a94f" },
    zx10r: { name: "Ninja ZX-10R", topSpeed: 210, color: "#8bd85f" }
  };
  const keys = new Set();
  const held = { left: false, right: false, accelerate: false, brake: false };
  let width = 0;
  let height = 0;
  let running = false;
  let paused = false;
  let lastTime = 0;
  let distance = 0;
  let speed = 0;
  let riderX = 0;
  let roadOffset = 0;
  let spawnTimer = 0;
  let crashCount = 0;
  let obstacles = [];
  let toastTimer;
  let routeStops = routes.central;
  let lastStop = -1;
  let best = Number(localStorage.getItem("kanpur-rider-best") || 0);

  bestDisplay.textContent = best;
  document.querySelector("#year").textContent = new Date().getFullYear();

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = box.width;
    height = box.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }

  function roadBounds(y) {
    const horizon = height * 0.34;
    const progress = Math.max(0, Math.min(1, (y - horizon) / (height - horizon)));
    const half = width * (0.13 + progress * 0.32);
    return { left: width / 2 - half, right: width / 2 + half, progress };
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  }

  function drawBackground() {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, "#a9c5b0");
    sky.addColorStop(.36, "#91ad89");
    sky.addColorStop(.37, "#727f60");
    sky.addColorStop(1, "#556c4b");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    const horizon = height * .35;
    ctx.fillStyle = "#d4c38e";
    ctx.beginPath();
    ctx.arc(width * .78, height * .15, Math.min(width, height) * .045, 0, Math.PI * 2);
    ctx.fill();

    for (let i = 0; i < 13; i++) {
      const x = i * width / 12;
      const h = height * (.08 + ((i * 37) % 70) / 400);
      ctx.fillStyle = i % 2 ? "#6d8169" : "#7e8d70";
      ctx.fillRect(x, horizon - h, width / 16, h);
      ctx.fillStyle = "#b09c73";
      for (let j = 0; j < 3; j++) ctx.fillRect(x + 5 + j * 9, horizon - h + 8, 4, 6);
    }

    ctx.fillStyle = "#657e54";
    ctx.fillRect(0, horizon, width, height - horizon);
    const top = roadBounds(horizon);
    const bottom = roadBounds(height);
    ctx.fillStyle = "#3b4141";
    ctx.beginPath();
    ctx.moveTo(top.left, horizon);
    ctx.lineTo(top.right, horizon);
    ctx.lineTo(bottom.right, height);
    ctx.lineTo(bottom.left, height);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#e3d8b8";
    ctx.beginPath();
    ctx.moveTo(top.left - 4, horizon);
    ctx.lineTo(top.left, horizon);
    ctx.lineTo(bottom.left, height);
    ctx.lineTo(bottom.left - 9, height);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(top.right, horizon);
    ctx.lineTo(top.right + 4, horizon);
    ctx.lineTo(bottom.right + 9, height);
    ctx.lineTo(bottom.right, height);
    ctx.closePath();
    ctx.fill();

    const stripes = 11;
    for (let i = 0; i < stripes; i++) {
      const raw = ((i / stripes + roadOffset / 105) % 1);
      const t = raw * raw;
      const y = horizon + t * (height - horizon);
      const b = roadBounds(y);
      const stripeH = 2 + t * 11;
      ctx.fillStyle = "#e5e3d2";
      ctx.fillRect(width / 2 - 2 - t * 3, y, 4 + t * 6, stripeH);
      if (i % 2 === 0) {
        ctx.fillStyle = "#f4ca67";
        ctx.fillRect(b.left - 2 - t * 2, y, 2 + t * 4, stripeH);
        ctx.fillRect(b.right, y, 2 + t * 4, stripeH);
      }
    }

    for (let i = 0; i < 8; i++) {
      const t = ((i / 8 + roadOffset / 230) % 1);
      const y = horizon + t * t * (height - horizon);
      const b = roadBounds(y);
      const scale = .2 + t * 1.6;
      const side = i % 2 ? 1 : -1;
      const x = width / 2 + side * (b.right - b.left) * .62;
      ctx.fillStyle = "#405c3c";
      ctx.beginPath();
      ctx.arc(x, y - 10 * scale, 12 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#6b5039";
      ctx.fillRect(x - 2 * scale, y - 5 * scale, 4 * scale, 8 * scale);
    }
  }

  function drawBike(x, y, scale, color, lean = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    ctx.scale(scale, scale);
    ctx.fillStyle = "#111719";
    roundRect(-7, -27, 14, 21, 6);
    ctx.fill();
    roundRect(-7, 11, 14, 21, 6);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(10, -5);
    ctx.lineTo(7, 14);
    ctx.lineTo(0, 22);
    ctx.lineTo(-7, 14);
    ctx.lineTo(-10, -5);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#dbe6dd";
    ctx.fillRect(-10, -8, 20, 3);
    ctx.fillStyle = "#f8eab0";
    ctx.beginPath();
    ctx.ellipse(0, -20, 4, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#263237";
    roundRect(-5, -2, 10, 13, 4);
    ctx.fill();
    ctx.restore();
  }

  function drawObstacle(item) {
    const b = roadBounds(item.y);
    const x = b.left + (b.right - b.left) * item.lane;
    const scale = .3 + b.progress * .85;
    ctx.save();
    ctx.translate(x, item.y);
    ctx.scale(scale, scale);
    if (item.type === "cone") {
      ctx.fillStyle = "#f8754f";
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(12, 9);
      ctx.lineTo(-12, 9);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#f3eee0";
      ctx.fillRect(-8, -2, 16, 4);
      ctx.fillStyle = "#3a3129";
      ctx.fillRect(-14, 9, 28, 4);
    } else {
      ctx.fillStyle = item.type === "auto" ? "#ddb348" : "#729ca4";
      roundRect(-18, -23, 36, 34, 7);
      ctx.fill();
      ctx.fillStyle = "#263638";
      roundRect(-13, -17, 26, 11, 3);
      ctx.fill();
      ctx.fillStyle = "#fff1bd";
      ctx.fillRect(-14, 5, 5, 3);
      ctx.fillRect(9, 5, 5, 3);
      ctx.fillStyle = "#1c2526";
      ctx.fillRect(-17, 12, 8, 4);
      ctx.fillRect(9, 12, 8, 4);
    }
    ctx.restore();
    return { x, scale };
  }

  function draw() {
    if (!width || !height) return;
    drawBackground();
    for (const item of obstacles) drawObstacle(item);
    const selected = bikes[bikeSelect.value] || bikes.ns400z;
    drawBike(width / 2 + riderX * width * .27, height * .82, Math.max(.85, height / 390), selected.color, riderX * -.12);
  }

  function updateHud() {
    speedDisplay.textContent = Math.round(speed);
    distanceDisplay.textContent = Math.floor(distance);
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.add("visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("visible"), 1900);
  }

  function announceLandmark() {
    const stopIndex = Math.floor(distance / 260) % routeStops.length;
    if (stopIndex !== lastStop) {
      lastStop = stopIndex;
      const name = routeStops[stopIndex].toUpperCase();
      landmark.textContent = name;
      if (distance > 10) showToast(`NOW RIDING THROUGH ${name}`);
    }
  }

  function finishRide(message) {
    running = false;
    paused = false;
    pauseButton.disabled = true;
    pauseButton.innerHTML = 'Ⅱ <span>PAUSE</span>';
    if (distance > best) {
      best = Math.floor(distance);
      localStorage.setItem("kanpur-rider-best", best);
      bestDisplay.textContent = best;
    }
    overlay.querySelector(".card-kicker").textContent = message;
    overlay.querySelector("h2").textContent = "The road can wait.";
    overlay.querySelector(".start-card p").textContent = `You rode ${Math.floor(distance)} metres. Pick another route and go again.`;
    document.querySelector("#start-button").innerHTML = 'RIDE AGAIN <span aria-hidden="true">↗</span>';
    overlay.classList.remove("hidden");
  }

  function startRide() {
    routeStops = routes[routeSelect.value] || routes.central;
    const routeName = routeSelect.options[routeSelect.selectedIndex].text;
    routeLabel.innerHTML = `${routeName.split(" → ")[0]} <span aria-hidden="true">→</span> ${routeName.split(" → ")[1]}`;
    distance = 0;
    speed = 0;
    riderX = 0;
    roadOffset = 0;
    spawnTimer = 0;
    crashCount = 0;
    obstacles = [];
    lastStop = -1;
    announceLandmark();
    running = true;
    paused = false;
    lastTime = performance.now();
    pauseButton.disabled = false;
    overlay.classList.add("hidden");
    requestAnimationFrame(frame);
  }

  function update(delta) {
    const bike = bikes[bikeSelect.value] || bikes.ns400z;
    const accelerating = held.accelerate || keys.has("ArrowUp") || keys.has("w");
    const braking = held.brake || keys.has("ArrowDown") || keys.has("s");
    const left = held.left || keys.has("ArrowLeft") || keys.has("a");
    const right = held.right || keys.has("ArrowRight") || keys.has("d");
    const dt = Math.min(delta / 16.67, 2);

    if (accelerating) speed += .85 * dt;
    else speed -= .19 * dt;
    if (braking) speed -= 1.2 * dt;
    speed = Math.max(0, Math.min(bike.topSpeed, speed));
    if (left) riderX -= .045 * dt;
    if (right) riderX += .045 * dt;
    riderX = Math.max(-1, Math.min(1, riderX));
    distance += speed * delta / 3600;
    roadOffset = (roadOffset + speed * delta / 18) % 10000;
    spawnTimer += delta * (speed / 100);
    if (spawnTimer > 1650 && speed > 25) {
      spawnTimer = 0;
      obstacles.push({ y: height * .37, lane: .18 + Math.random() * .64, type: Math.random() < .32 ? "cone" : Math.random() < .5 ? "auto" : "car", hit: false });
    }

    const riderY = height * .82;
    obstacles = obstacles.filter(item => {
      item.y += speed * delta / 520;
      const position = drawObstacle(item);
      const riderScreenX = width / 2 + riderX * width * .27;
      if (!item.hit && item.y > riderY - 24 && item.y < riderY + 25 && Math.abs(position.x - riderScreenX) < 29 * position.scale + 15) {
        item.hit = true;
        crashCount++;
        speed *= .3;
        showToast(crashCount >= 3 ? "THREE HITS — RIDE OVER" : "WATCH THE ROAD! IMPACT!");
        if (crashCount >= 3) finishRide("RIDE OVER");
        return false;
      }
      return item.y < height + 40;
    });
    announceLandmark();
    updateHud();
  }

  function frame(now) {
    if (!running || paused) return;
    const delta = Math.min(now - lastTime, 50);
    lastTime = now;
    update(delta);
    draw();
    if (running) requestAnimationFrame(frame);
  }

  function togglePause() {
    if (!running) return;
    paused = !paused;
    pauseButton.innerHTML = paused ? '▶ <span>RESUME</span>' : 'Ⅱ <span>PAUSE</span>';
    if (paused) {
      overlay.querySelector(".card-kicker").textContent = "RIDE PAUSED";
      overlay.querySelector("h2").textContent = "Catch your breath.";
      overlay.querySelector(".start-card p").textContent = "Your ride is paused. Jump back in when you're ready.";
      document.querySelector("#start-button").innerHTML = 'RESUME RIDE <span aria-hidden="true">↗</span>';
      overlay.classList.remove("hidden");
    } else {
      overlay.classList.add("hidden");
      lastTime = performance.now();
      requestAnimationFrame(frame);
    }
  }

  document.querySelector("#start-button").addEventListener("click", () => {
    if (paused) togglePause();
    else startRide();
  });
  pauseButton.addEventListener("click", togglePause);
  routeSelect.addEventListener("change", () => {
    routeStops = routes[routeSelect.value];
    routeLabel.innerHTML = `${routeSelect.options[routeSelect.selectedIndex].text.split(" → ")[0]} <span aria-hidden="true">→</span> ${routeSelect.options[routeSelect.selectedIndex].text.split(" → ")[1]}`;
  });
  bikeSelect.addEventListener("change", draw);
  window.addEventListener("keydown", event => {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(event.key)) event.preventDefault();
    if (key === " " && !event.repeat) togglePause();
    keys.add(key);
  });
  window.addEventListener("keyup", event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
  window.addEventListener("blur", () => keys.clear());
  document.querySelectorAll("[data-control]").forEach(button => {
    const control = button.dataset.control;
    const set = value => { held[control] = value; };
    button.addEventListener("pointerdown", event => { event.preventDefault(); button.setPointerCapture(event.pointerId); set(true); });
    button.addEventListener("pointerup", () => set(false));
    button.addEventListener("pointercancel", () => set(false));
    button.addEventListener("lostpointercapture", () => set(false));
  });
  new ResizeObserver(resize).observe(canvas);
  resize();
  updateHud();
})();
