(function () {
  "use strict";

  var canvas = document.getElementById("game");
  var ctx = canvas.getContext("2d");
  var scoreEl = document.getElementById("score");
  var bestEl = document.getElementById("best");
  var overlay = document.getElementById("overlay");
  var overlayText = document.getElementById("overlayText");
  var startButton = document.getElementById("startButton");
  var jumpButton = document.getElementById("jumpButton");
  var duckButton = document.getElementById("duckButton");

  // 防御性检查
  if (!canvas || !startButton || !jumpButton || !duckButton) {
    console.error("DOM元素缺失! canvas=" + !!canvas + " start=" + !!startButton + " jump=" + !!jumpButton + " duck=" + !!duckButton);
    return;
  }
  console.log("DOM ready. canvas=" + canvas.width + "x" + canvas.height);

  var W = canvas.width;
  var H = canvas.height;
  var groundY = 284;
  var gravity = 2350;
  var jumpVelocity = -820;
  var jumpHoldForce = -1450;
  var maxJumpHold = 0.18;
  var fastDropGravity = 3900;
  var bestScore = Number(localStorage.getItem("geek-runner-best") || 0);
  var lastTime = 0;
  var spawnTimer = 0;
  var state = "ready";
  var input = {
    jumpHeld: false,
    duckHeld: false
  };
  var bgm = new Audio("assets/bgm.m4a");
  bgm.loop = true;
  bgm.volume = 0.5;
  var deathSound = new Audio("assets/death.mp3");
  deathSound.volume = 0.9;

  var assets = {
    face: "assets/generated/face.png",
    qiaolezi: "assets/generated/qiaolezi.png",
    qiaoleziAlt: "assets/generated/qiaolezi-alt.png",
    spriteBottle: "assets/generated/sprite-bottle.png"
  };

  var images = {};
  var loadedCount = 0;
  var assetKeys = Object.keys(assets);
  var totalAssets = assetKeys.length;

  var player = {
    x: 106,
    y: groundY - 132,
    standW: 98,
    standH: 132,
    duckW: 104,
    duckH: 91,
    w: 98,
    h: 132,
    vy: 0,
    grounded: true,
    ducking: false,
    jumpHold: 0
  };

  var game = {
    speed: 410,
    distance: 0,
    score: 0,
    obstacles: [],
    dust: []
  };

  function loadAssets() {
    console.log("Loading " + totalAssets + " assets...");
    assetKeys.forEach(function (key) {
      var img = new Image();
      img.onload = function () {
        loadedCount += 1;
        console.log("Loaded: " + key + " (" + loadedCount + "/" + totalAssets + ")");
        if (loadedCount === totalAssets) {
          console.log("All assets loaded!");
          drawFrame(0);
        }
      };
      img.onerror = function () {
        loadedCount += 1;
        console.log("FAILED: " + key + " (" + loadedCount + "/" + totalAssets + ")");
        if (loadedCount === totalAssets) {
          console.log("All assets done (some failed)");
          drawFrame(0);
        }
      };
      img.src = assets[key];
      images[key] = img;
    });
  }

  function resetGame() {
    input.jumpHeld = false;
    input.duckHeld = false;
    player.w = player.standW;
    player.h = player.standH;
    player.y = groundY - player.h;
    player.vy = 0;
    player.grounded = true;
    player.ducking = false;
    player.jumpHold = 0;
    game.speed = 410;
    game.distance = 0;
    game.score = 0;
    game.obstacles = [];
    game.dust = [];
    spawnTimer = 0.65;
    lastTime = performance.now();
  }

  function startGame() {
    console.log("startGame called, loaded=" + loadedCount + "/" + totalAssets);
    if (loadedCount !== totalAssets) {
      overlayText.textContent = "素材还在加载，马上就能跑。";
      return;
    }

    playBgm();
    resetGame();
    state = "playing";
    console.log("Game started! state=" + state);
    overlay.classList.add("hidden");
    requestAnimationFrame(loop);
  }

  function playBgm() {
    if (!bgm.paused) {
      return;
    }
    bgm.play().catch(function () {});
  }

  function jump() {
    // 如果还没开始，先开始游戏
    if (state === "ready" || state === "gameover") {
      startGame();
      // 不return，让角色立刻起跳
    }

    if (state === "playing" && player.grounded) {
      input.duckHeld = false;
      player.ducking = false;
      player.vy = jumpVelocity;
      player.grounded = false;
      player.jumpHold = maxJumpHold;
      makeDust(player.x + 34, groundY - 8);
      console.log("JUMP! vy=" + player.vy + " y=" + player.y);
    }
  }

  function setDuck(ducking) {
    input.duckHeld = ducking;

    if (state !== "playing") {
      return;
    }

    if (!player.grounded && ducking && player.vy < 900) {
      player.vy += 420;
    }
  }

  function endGame() {
    if (state === "gameover") {
      return;
    }

    state = "gameover";
    playDeathSound();
    bestScore = Math.max(bestScore, game.score);
    localStorage.setItem("geek-runner-best", String(bestScore));
    updateScore();
    overlayText.textContent = "你跑不过我你信吗！按空格 / ↑ / 点击再跑一把。";
    startButton.textContent = "重来";
    overlay.classList.remove("hidden");
  }

  function playDeathSound() {
    deathSound.currentTime = 0;
    deathSound.play().catch(function () {});
  }

  function makeDust(x, y) {
    for (var i = 0; i < 6; i += 1) {
      game.dust.push({
        x: x - Math.random() * 18,
        y: y + Math.random() * 10,
        r: 2 + Math.random() * 4,
        vx: -80 - Math.random() * 120,
        life: 0.35 + Math.random() * 0.22
      });
    }
  }

  function spawnObstacle() {
    var flying = game.score > 220 && Math.random() < 0.35;
    var useAlt = Math.random() < 0.5;
    var obstacle;

    if (flying) {
      var heightRoll = Math.random();
      var lane;
      var speedMultiplier;

      if (heightRoll < 0.45) {
        lane = "duck";
      } else if (heightRoll < 0.78) {
        lane = "jump";
      } else {
        lane = "high";
      }

      if (lane === "duck") {
        speedMultiplier = 1.04 + Math.random() * 0.28;
      } else if (lane === "jump") {
        speedMultiplier = 0.94 + Math.random() * 0.22;
      } else {
        speedMultiplier = 1.12 + Math.random() * 0.38;
      }

      obstacle = {
        type: "spriteBottle",
        img: images.spriteBottle,
        x: W + 30,
        y: getFlyingY(lane),
        w: 134,
        h: 76,
        hitPad: 13,
        lane: lane,
        speedMultiplier: speedMultiplier
      };
    } else {
      obstacle = {
        type: useAlt ? "qiaoleziAlt" : "qiaolezi",
        img: useAlt ? images.qiaoleziAlt : images.qiaolezi,
        x: W + 30,
        y: groundY - (useAlt ? 112 : 118),
        w: useAlt ? 66 : 72,
        h: useAlt ? 134 : 144,
        hitPad: 9,
        speedMultiplier: 1
      };
    }

    game.obstacles.push(obstacle);
    spawnTimer = 0.92 + Math.random() * 0.78 - Math.min(game.score / 3200, 0.32);
  }

  function getFlyingY(lane) {
    if (lane === "duck") {
      return groundY - 166 - Math.random() * 12;
    }
    if (lane === "jump") {
      return groundY - 96 - Math.random() * 16;
    }
    return groundY - 222 - Math.random() * 26;
  }

  function update(dt) {
    updatePlayerShape();

    if (input.jumpHeld && player.jumpHold > 0 && player.vy < 0 && !input.duckHeld) {
      player.vy += jumpHoldForce * dt;
      player.jumpHold -= dt;
    } else {
      player.jumpHold = 0;
    }

    player.vy += (input.duckHeld && !player.grounded ? fastDropGravity : gravity) * dt;
    player.y += player.vy * dt;

    if (player.y >= groundY - player.h) {
      player.y = groundY - player.h;
      player.vy = 0;
      player.grounded = true;
      player.jumpHold = 0;
      updatePlayerShape();
    }

    game.speed = Math.min(720, game.speed + 7.5 * dt);
    game.distance += game.speed * dt;
    game.score = Math.floor(game.distance / 10);
    spawnTimer -= dt;

    if (spawnTimer <= 0) {
      spawnObstacle();
    }

    game.obstacles.forEach(function (obstacle) {
      obstacle.x -= game.speed * (obstacle.speedMultiplier || 1) * dt;
    });
    game.obstacles = game.obstacles.filter(function (obstacle) {
      return obstacle.x + obstacle.w > -40;
    });

    game.dust.forEach(function (dot) {
      dot.x += dot.vx * dt;
      dot.life -= dt;
    });
    game.dust = game.dust.filter(function (dot) {
      return dot.life > 0;
    });

    if (game.obstacles.some(collides)) {
      endGame();
    }
  }

  function updatePlayerShape() {
    var wasH = player.h;
    player.ducking = input.duckHeld && player.grounded;
    player.w = player.ducking ? player.duckW : player.standW;
    player.h = player.ducking ? player.duckH : player.standH;

    // 只有在地面上 或 高度发生变化时才重置Y坐标（原版逻辑）
    if (player.grounded || player.h !== wasH) {
      player.y = groundY - player.h;
    }
  }

  function collides(obstacle) {
    var playerBox = getPlayerHitBox();
    var obstacleBox = {
      x: obstacle.x + obstacle.hitPad,
      y: obstacle.y + obstacle.hitPad,
      w: obstacle.w - obstacle.hitPad * 2,
      h: obstacle.h - obstacle.hitPad * 2
    };

    return playerBox.x < obstacleBox.x + obstacleBox.w &&
      playerBox.x + playerBox.w > obstacleBox.x &&
      playerBox.y < obstacleBox.y + obstacleBox.h &&
      playerBox.y + playerBox.h > obstacleBox.y;
  }

  function getPlayerHitBox() {
    if (player.ducking) {
      return {
        x: player.x + 8,
        y: player.y + 10,
        w: player.w - 14,
        h: player.h - 22
      };
    }
    return {
      x: player.x + 12,
      y: player.y + 6,
      w: player.w - 22,
      h: player.h - 10
    };
  }

  // ---- 背景 ----
  function drawBackground() {
    ctx.fillStyle = "#f7fbff";
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = "#e8f3ec";
    for (var i = 0; i < 5; i += 1) {
      var cloudX = (W - ((game.distance * 0.12 + i * 245) % (W + 160))) + 24;
      var cloudY = 44 + (i % 3) * 28;
      ctx.beginPath();
      ctx.ellipse(cloudX, cloudY, 42, 13, 0, 0, Math.PI * 2);
      ctx.ellipse(cloudX + 34, cloudY - 4, 24, 10, 0, 0, Math.PI * 2);
      ctx.ellipse(cloudX - 34, cloudY + 3, 23, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    drawTreadmill();
  }

  function drawTreadmill() {
    var beltTop = groundY;
    var beltHeight = 34;
    var deckTop = beltTop + beltHeight;
    var stripeOffset = (game.distance * 1.1) % 46;

    ctx.fillStyle = "#dde7e1";
    ctx.fillRect(0, deckTop + 24, W, H - deckTop - 24);

    ctx.fillStyle = "#233129";
    roundedRect(26, beltTop - 6, W - 52, beltHeight + 16, 9);
    ctx.fill();

    ctx.fillStyle = "#3f4d44";
    roundedRect(42, beltTop + 2, W - 84, beltHeight, 7);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    roundedRect(42, beltTop + 2, W - 84, beltHeight, 7);
    ctx.clip();

    ctx.fillStyle = "#526158";
    for (var x = 42 - stripeOffset; x < W - 38; x += 46) {
      ctx.beginPath();
      ctx.moveTo(x, beltTop + 2);
      ctx.lineTo(x + 16, beltTop + 2);
      ctx.lineTo(x - 8, beltTop + beltHeight + 2);
      ctx.lineTo(x - 24, beltTop + beltHeight + 2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = "rgba(255, 255, 255, 0.16)";
    ctx.fillRect(42, beltTop + 5, W - 84, 5);
    ctx.restore();

    ctx.fillStyle = "#19231e";
    ctx.fillRect(0, beltTop - 2, W, 3);

    drawRoller(48, deckTop + 8, 22);
    drawRoller(W - 48, deckTop + 8, 22);

    ctx.fillStyle = "#8c9890";
    roundedRect(74, deckTop + 6, W - 148, 16, 5);
    ctx.fill();

    ctx.fillStyle = "#657067";
    ctx.fillRect(104, deckTop + 22, 18, 24);
    ctx.fillRect(W - 122, deckTop + 22, 18, 24);
  }

  function drawRoller(x, y, radius) {
    ctx.fillStyle = "#151f1a";
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#77847b";
    ctx.beginPath();
    ctx.arc(x, y, radius - 7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#26332c";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, radius - 13, 0, Math.PI * 2);
    ctx.stroke();
  }

  function roundedRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
    ctx.lineTo(x + radius, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  // ====================================================================
  //  火柴人 + 真实脸部
  // ====================================================================

  function drawPlayer() {
    var bob = player.grounded ? Math.sin(game.distance / 18) * 2 : 0;
    var runCycle = game.distance / 14;
    var bx = player.x;
    var by = player.y + bob;
    var bw = player.w;
    var bh = player.h;
    var inAir = !player.grounded;

    if (player.ducking) {
      drawStickDucking(bx, by, bw, bh);
    } else if (inAir) {
      drawStickJumping(bx, by, bw, bh);
    } else {
      drawStickRunning(bx, by, bw, bh, runCycle);
    }
  }

  // 站立/跑步火柴人
  function drawStickRunning(bx, by, bw, bh, cycle) {
    var cx = bx + bw / 2;
    var headY = by + 24;
    var headR = 16;
    var neckY = headY + headR + 2;
    var hipY = by + 95;
    var armSwing = Math.sin(cycle) * 0.5;
    var legSwing = Math.sin(cycle) * 0.45;

    // 阴影
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.beginPath();
    ctx.ellipse(cx, by + bh - 4, 18, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身体线 (从脖子到臀部)
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, neckY);
    ctx.lineTo(cx, hipY);
    ctx.stroke();

    // 左臂
    var lShoulderX = cx - 1;
    var lShoulderY = neckY + 10;
    var lHandX = lShoulderX - 14 + armSwing * 14;
    var lHandY = lShoulderY + 14 + armSwing * 10;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(lShoulderX, lShoulderY);
    ctx.lineTo(lHandX, lHandY);
    ctx.stroke();

    // 右臂
    var rShoulderX = cx + 1;
    var rShoulderY = neckY + 10;
    var rHandX = rShoulderX + 14 - armSwing * 14;
    var rHandY = rShoulderY + 14 - armSwing * 10;
    ctx.beginPath();
    ctx.moveTo(rShoulderX, rShoulderY);
    ctx.lineTo(rHandX, rHandY);
    ctx.stroke();

    // 左腿
    var lHipX = cx - 2;
    var lFootX = lHipX - 8 + legSwing * 10;
    var lFootY = by + bh - 6;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(lHipX, hipY);
    ctx.lineTo(lFootX, lFootY);
    ctx.stroke();

    // 右腿
    var rHipX = cx + 2;
    var rFootX = rHipX + 8 - legSwing * 10;
    var rFootY = by + bh - 6;
    ctx.beginPath();
    ctx.moveTo(rHipX, hipY);
    ctx.lineTo(rFootX, rFootY);
    ctx.stroke();

    // 鞋子小点
    ctx.fillStyle = "#333";
    ctx.beginPath();
    ctx.arc(lFootX, lFootY, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rFootX, rFootY, 3.5, 0, Math.PI * 2);
    ctx.fill();

    // 头部圆圈（火柴人风格）
    ctx.fillStyle = "#fdd9b5";
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 贴真实脸部照片
    drawFaceOnHead(cx, headY, headR);
  }

  // 跳跃火柴人
  function drawStickJumping(bx, by, bw, bh) {
    var cx = bx + bw / 2;
    var headY = by + 24;
    var headR = 16;
    var neckY = headY + headR + 2;
    var hipY = by + 88;

    // 阴影（离地较远，阴影小且淡）
    ctx.fillStyle = "rgba(0,0,0,0.05)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, by + bh + 10, 12, 2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身体
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, neckY);
    ctx.lineTo(cx, hipY);
    ctx.stroke();

    // 左臂 — 向上举起（跳跃姿势）
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - 1, neckY + 8);
    ctx.lineTo(cx - 16, neckY - 4);
    ctx.stroke();

    // 右臂 — 向上举起
    ctx.beginPath();
    ctx.moveTo(cx + 1, neckY + 8);
    ctx.lineTo(cx + 16, neckY - 4);
    ctx.stroke();

    // 左腿 — 收起
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(cx - 2, hipY);
    ctx.quadraticCurveTo(cx - 10, hipY + 16, cx - 8, hipY + 24);
    ctx.stroke();

    // 右腿 — 收起
    ctx.beginPath();
    ctx.moveTo(cx + 2, hipY);
    ctx.quadraticCurveTo(cx + 10, hipY + 16, cx + 8, hipY + 24);
    ctx.stroke();

    // 头部
    ctx.fillStyle = "#fdd9b5";
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 贴脸部
    drawFaceOnHead(cx, headY, headR);
  }

  // 下蹲火柴人
  function drawStickDucking(bx, by, bw, bh) {
    var cx = bx + bw / 2;
    var headY = by + 18;
    var headR = 15;

    // 阴影
    ctx.fillStyle = "rgba(0,0,0,0.10)";
    ctx.beginPath();
    ctx.ellipse(cx + 4, by + bh - 3, 20, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 弯曲身体
    ctx.strokeStyle = "#222";
    ctx.lineWidth = 3.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, headY + headR + 2);
    ctx.quadraticCurveTo(cx + 6, by + 48, cx + 4, by + 62);
    ctx.stroke();

    // 左腿弯折
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx + 4, by + 62);
    ctx.quadraticCurveTo(cx - 6, by + 74, cx - 10, by + bh - 4);
    ctx.stroke();

    // 右腿弯折
    ctx.beginPath();
    ctx.moveTo(cx + 4, by + 62);
    ctx.quadraticCurveTo(cx + 16, by + 74, cx + 20, by + bh - 4);
    ctx.stroke();

    // 手臂前伸
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx + 2, headY + headR + 6);
    ctx.quadraticCurveTo(cx - 12, by + 38, cx - 16, by + 52);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + 2, headY + headR + 6);
    ctx.quadraticCurveTo(cx + 16, by + 38, cx + 20, by + 52);
    ctx.stroke();

    // 头部
    ctx.fillStyle = "#fdd9b5";
    ctx.strokeStyle = "#333";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, headY, headR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 贴脸部
    drawFaceOnHead(cx, headY, headR);
  }

  // 将真实脸部照片贴到火柴人头部
  function drawFaceOnHead(cx, headY, headR) {
    var faceImg = images.face;
    if (!faceImg || !faceImg.complete || faceImg.naturalWidth === 0) {
      return;
    }

    // 脸部照片稍微比头部圆圈小一圈，看起来像嵌在圆圈里
    var faceSize = headR * 1.8;
    var fx = cx - faceSize / 2;
    var fy = headY - faceSize / 2;

    ctx.save();
    // 用圆形裁剪脸部
    ctx.beginPath();
    ctx.arc(cx, headY, headR - 1, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(faceImg, fx, fy, faceSize, faceSize);
    ctx.restore();
  }

  // ---- 障碍物 ----
  function drawObstacles() {
    game.obstacles.forEach(function (obstacle) {
      if (obstacle.img && obstacle.img.complete && obstacle.img.naturalWidth > 0) {
        ctx.drawImage(obstacle.img, obstacle.x, obstacle.y, obstacle.w, obstacle.h);
      }
    });
  }

  // ---- 尘土 ----
  function drawDust(dt) {
    ctx.fillStyle = "rgba(93, 104, 91, 0.35)";
    game.dust.forEach(function (dot) {
      ctx.globalAlpha = Math.max(0, dot.life / 0.55);
      ctx.beginPath();
      ctx.arc(dot.x, dot.y, dot.r + dt, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawFrame(dt) {
    drawBackground();
    drawDust(dt);
    drawObstacles();
    drawPlayer();
    updateScore();
  }

  function updateScore() {
    scoreEl.textContent = padScore(game.score || 0);
    bestEl.textContent = "HI " + padScore(bestScore);
  }

  function padScore(value) {
    return String(value).padStart(5, "0");
  }

  function loop(now) {
    if (state !== "playing") {
      return;
    }

    try {
      var dt = Math.min((now - lastTime) / 1000, 0.033);
      lastTime = now;
      update(dt);
      drawFrame(dt);
    } catch (e) {
      console.error("Loop error:", e);
    }

    if (state === "playing") {
      requestAnimationFrame(loop);
    }
  }

  // ---- 键盘 ----
  window.addEventListener("keydown", function (event) {
    if (event.code === "Space" || event.code === "ArrowUp") {
      event.preventDefault();
      playBgm();
      input.jumpHeld = true;
      jump();
    } else if (event.code === "ArrowDown") {
      event.preventDefault();
      playBgm();
      setDuck(true);
    }
  });

  window.addEventListener("keyup", function (event) {
    if (event.code === "Space" || event.code === "ArrowUp") {
      event.preventDefault();
      input.jumpHeld = false;
      player.jumpHold = 0;
    } else if (event.code === "ArrowDown") {
      event.preventDefault();
      setDuck(false);
    }
  });

  // ---- Canvas 触摸 ----
  canvas.addEventListener("pointerdown", function () {
    playBgm();
    input.jumpHeld = true;
    jump();
  });
  canvas.addEventListener("pointerup", function () {
    input.jumpHeld = false;
    player.jumpHold = 0;
  });
  canvas.addEventListener("pointercancel", function () {
    input.jumpHeld = false;
    player.jumpHold = 0;
  });

  // ---- 移动端按钮 ----
  function pressJumpButton(event) {
    if (event) event.preventDefault();
    console.log("JUMP pressed, state=" + state + " loaded=" + loadedCount + "/" + totalAssets);
    playBgm();
    input.jumpHeld = true;
    jump();
  }

  function releaseJumpButton(event) {
    if (event) event.preventDefault();
    input.jumpHeld = false;
    player.jumpHold = 0;
  }

  function pressDuckButton(event) {
    if (event) event.preventDefault();
    console.log("DUCK pressed, state=" + state);
    playBgm();
    setDuck(true);
  }

  function releaseDuckButton(event) {
    if (event) event.preventDefault();
    setDuck(false);
  }

  // 同时绑定 click 和 pointerdown，确保所有设备都能触发
  jumpButton.addEventListener("click", pressJumpButton);
  jumpButton.addEventListener("pointerdown", pressJumpButton);
  jumpButton.addEventListener("pointerup", releaseJumpButton);
  jumpButton.addEventListener("pointerleave", releaseJumpButton);
  jumpButton.addEventListener("pointercancel", releaseJumpButton);
  duckButton.addEventListener("click", pressDuckButton);
  duckButton.addEventListener("pointerdown", pressDuckButton);
  duckButton.addEventListener("pointerup", releaseDuckButton);
  duckButton.addEventListener("pointerleave", releaseDuckButton);
  duckButton.addEventListener("pointercancel", releaseDuckButton);

  startButton.addEventListener("click", function (event) {
    event.preventDefault();
    console.log("START clicked, loaded=" + loadedCount + "/" + totalAssets);
    playBgm();
    startGame();
  });

  // ---- 启动 ----
  updateScore();
  loadAssets();
}());
