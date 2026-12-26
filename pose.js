// On-device pose guide: MediaPipe Pose Landmarker runs in the browser.
// Frames never leave the phone; only the model and runtime are downloaded once.
const MP_VERSION = '1.5.0';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

// Landmark indices
const N = 0, LEYE = 2, REYE = 5, LEAR = 7, REAR = 8, LS = 11, RS = 12, LE = 13, RE = 14, LW = 15, RW = 16, LH = 23, RH = 24, LK = 25, RK = 26, LA = 27, RA = 28;
const BONES = [[LS,RS],[LS,LE],[LE,LW],[RS,RE],[RE,RW],[LS,LH],[RS,RH],[LH,RH],[LH,LK],[LK,LA],[RH,RK],[RK,RA],[LEAR,LEYE],[LEYE,N],[N,REYE],[REYE,REAR]];

// ---------- Target outline: a simple 3D figure turned to the target angle ----------
// Body coordinates, height ≈ 1: x = person's left, y = down, z = person's front.
const FIG = {
  head:[0,-.42,0], nose:[0,-.41,.065], neck:[0,-.335,0],
  ls:[.12,-.30,0], rs:[-.12,-.30,0], le:[.165,-.15,0], re:[-.165,-.15,0], lw:[.205,-.01,.01], rw:[-.205,-.01,.01],
  lh:[.068,0,0], rh:[-.068,0,0], lk:[.072,.24,.01], rk:[-.072,.24,.01], la:[.072,.47,0], ra:[-.072,.47,0], lt:[.075,.495,.07], rt:[-.075,.495,.07]
};
const TPOSE = {...FIG, le:[.26,-.30,0], re:[-.26,-.30,0], lw:[.40,-.30,0], rw:[-.40,-.30,0]};
const HANDS = {...FIG, le:[.15,-.13,.06], re:[-.15,-.13,.06], lw:[.09,-.24,.22], rw:[-.09,-.24,.22]};
const LIMBS = [['ls','le',.07],['le','lw',.055],['rs','re',.07],['re','rw',.055],['lh','lk',.09],['lk','la',.07],['rh','rk',.09],['rk','ra',.07],['la','lt',.05],['ra','rt',.05]];
const HEAD_R = .062;

function turned(fig, yawDeg){
  const t = yawDeg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t), out = {};
  for(const [k, [x, y, z]] of Object.entries(fig)) out[k] = {x: x * c - z * s, y, d: x * s + z * c};
  return out;
}

// Where the outline sits in the frame for each framing type (fractions of frame size).
function placement(frame, W, H, wide){
  if(frame === 'head'){ // head top at 12%, shoulders at 70%
    const scale = Math.min(.58 * H / (.49 - .30), .78 * W / .30);
    return {scale, cx: W / 2, top: .12 * H, from: -.49};
  }
  if(frame === 'hands'){
    const scale = Math.min(.5 * H / .3, .7 * W / .34);
    return {scale, cx: W / 2, top: .1 * H, from: -.49};
  }
  const scale = Math.min(.86 * H / 1, .9 * W / (wide ? .88 : .46));
  return {scale, cx: W / 2, top: (H - scale) / 2, from: -.49};
}

export function ghostPoints(target, W, H){
  const armsOut = target.arms === 'out';
  const fig = turned(target.frame === 'hands' ? HANDS : armsOut ? TPOSE : FIG, target.yaw ?? 0);
  const p = placement(target.frame, W, H, armsOut);
  const map = k => ({x: p.cx + fig[k].x * p.scale, y: p.top + (fig[k].y - p.from) * p.scale, d: fig[k].d});
  const pts = {}; for(const k of Object.keys(fig)) pts[k] = map(k);
  return {pts, scale: p.scale};
}

const off = document.createElement('canvas');
function silhouette(c, target, pts, scale, grow){
  const body = target.frame === 'head' ? LIMBS.filter(([a]) => a === 'ls' || a === 'rs') : target.frame === 'hands' ? LIMBS.filter(([a, b]) => /[lr][se]/.test(a) && /[ew]/.test(b[1])) : LIMBS;
  c.lineCap = 'round'; c.lineJoin = 'round';
  for(const [a, b, w] of body){c.lineWidth = w * scale + grow * 2; c.beginPath(); c.moveTo(pts[a].x, pts[a].y); c.lineTo(pts[b].x, pts[b].y); c.stroke();}
  const torso = [pts.ls, pts.rs, pts.rh, pts.lh];
  c.lineWidth = .07 * scale + grow * 2; c.beginPath(); torso.forEach((q, i) => i ? c.lineTo(q.x, q.y) : c.moveTo(q.x, q.y)); c.closePath(); c.stroke(); c.fill();
  c.lineWidth = .055 * scale + grow * 2; c.beginPath(); c.moveTo((pts.ls.x + pts.rs.x) / 2, (pts.ls.y + pts.rs.y) / 2); c.lineTo(pts.neck.x, pts.neck.y); c.stroke();
  c.beginPath(); c.ellipse(pts.head.x, pts.head.y, HEAD_R * scale * .84 + grow, HEAD_R * scale + grow, 0, 0, Math.PI * 2); c.fill();
}
function drawGhost(ctx, target, W, H){
  const {pts, scale} = ghostPoints(target, W, H);
  if(off.width !== W || off.height !== H){off.width = W; off.height = H;}
  const c = off.getContext('2d');
  const edge = Math.max(2.5, W / 260);
  c.clearRect(0, 0, W, H);
  // Outline = silhouette grown by `edge`, minus the silhouette itself, plus a faint fill.
  c.globalCompositeOperation = 'source-over'; c.fillStyle = c.strokeStyle = 'rgba(213,250,131,.95)';
  silhouette(c, target, pts, scale, edge);
  c.globalCompositeOperation = 'destination-out'; c.fillStyle = c.strokeStyle = '#000';
  silhouette(c, target, pts, scale, 0);
  c.globalCompositeOperation = 'source-over'; c.fillStyle = c.strokeStyle = 'rgba(213,250,131,.10)';
  silhouette(c, target, pts, scale, 0);
  // Nose mark shows which way the face points (turned shots only).
  const yaw = target.yaw ?? 0;
  if(Math.abs(yaw) > 10 && Math.abs(yaw) < 150){
    c.strokeStyle = 'rgba(213,250,131,.95)'; c.lineWidth = edge; c.lineCap = 'round';
    const hx = pts.head.x, hy = pts.head.y, nx = pts.nose.x, ny = pts.nose.y, r = HEAD_R * scale;
    const dir = Math.sign(nx - hx) || 1, edgeX = hx + dir * r * .84 * Math.min(1, Math.abs(Math.sin(yaw * Math.PI / 180)));
    c.beginPath(); c.moveTo(edgeX, hy - r * .1); c.lineTo(edgeX + dir * r * .22, hy + r * .12); c.lineTo(edgeX, hy + r * .2); c.stroke();
  }
  ctx.drawImage(off, 0, 0);
}

function drawSkeleton(ctx, lm, W, H, ok){
  const col = ok ? '#7dffb0' : '#ffc46b';
  ctx.save(); ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 7;
  const seg = () => {ctx.beginPath(); for(const [a, b] of BONES){if(lm[a].visibility < .35 || lm[b].visibility < .35) continue; ctx.moveTo(lm[a].x * W, lm[a].y * H); ctx.lineTo(lm[b].x * W, lm[b].y * H);} ctx.stroke();};
  seg(); ctx.strokeStyle = col; ctx.lineWidth = 3.5; seg();
  ctx.fillStyle = col;
  for(const i of [N, LS, RS, LE, RE, LW, RW, LH, RH, LK, RK, LA, RA]){if(lm[i].visibility < .35) continue; ctx.beginPath(); ctx.arc(lm[i].x * W, lm[i].y * H, 4.5, 0, Math.PI * 2); ctx.fill();}
  ctx.restore();
}

// ---------- Pose analysis ----------
const deg = r => r * 180 / Math.PI;
const wrap = a => ((a + 540) % 360) - 180;
const vis = (lm, i, t = .5) => lm[i] && lm[i].visibility >= t;

// Body turn in degrees: 0 = facing camera, +90 = turned to own right (left side to camera),
// -90 = turned to own left, ±180 = back to camera.
export function bodyYaw(world){
  const a = deg(Math.atan2(world[RS].z - world[LS].z, world[LS].x - world[RS].x));
  const b = deg(Math.atan2(world[RH].z - world[LH].z, world[LH].x - world[RH].x));
  const x = Math.cos(a * Math.PI / 180) * 2 + Math.cos(b * Math.PI / 180), y = Math.sin(a * Math.PI / 180) * 2 + Math.sin(b * Math.PI / 180);
  return deg(Math.atan2(y, x));
}

function turnText(diff){
  const big = Math.abs(diff) > 40;
  return diff > 0 ? (big ? 'Turn further to your right' : 'Turn a little more to your right') : (big ? 'Turn further to your left' : 'Turn a little to your left');
}

export function analyse(res, target, W, H, motion){
  const issues = [];
  if(!res){issues.push({key: 'none', text: 'Step into the frame so I can see you'}); return {detected: false, ok: false, score: 0, issues};}
  const {lm, world, yaw} = res;
  if(!target || target.frame === 'free') return {detected: true, ok: true, score: 1, issues, yaw};

  const facing = Math.abs(yaw) < 45, away = Math.abs(yaw) > 135;
  const ghost = ghostPoints(target, W, H).pts;
  const shoulderY = (lm[LS].y + lm[RS].y) / 2, shoulderX = (lm[LS].x + lm[RS].x) / 2;
  const span = shoulderY - lm[N].y;                       // nose to shoulders, in frame heights
  const ghostSpan = ((ghost.ls.y + ghost.rs.y) / 2 - ghost.nose.y) / H;
  const ratio = span / ghostSpan;
  const centreX = target.frame === 'body' ? (lm[LH].x + lm[RH].x) / 2 : (lm[N].x + shoulderX) / 2;

  // 1. Framing and distance
  if(target.frame === 'body'){
    const headTop = lm[N].y - span * .9;
    const FEET = [LA, RA, 29, 30, 31, 32];
    const feetIn = FEET.every(i => vis(lm, i, .4)) && Math.max(...FEET.map(i => lm[i].y)) < .98;
    if(headTop < 0) issues.push({key: 'headcut', text: 'Your head is cut off. Step back a little'});
    else if(!feetIn) issues.push({key: 'feet', text: 'Step back until your shoes are in the picture'});
    else if(ratio < .62) issues.push({key: 'far', text: 'Come a little closer to the camera'});
  } else if(target.frame === 'head'){
    if(lm[N].y - span * 1.05 < 0) issues.push({key: 'headcut', text: 'Your head is cut off. Step back or tilt the phone up'});
    else if(ratio < .7 || (vis(lm, LH, .6) && vis(lm, RH, .6) && Math.max(lm[LH].y, lm[RH].y) < .82)) issues.push({key: 'far', text: 'Come closer, head and shoulders should fill the outline'});
    else if(ratio > 1.55 || shoulderY > .97) issues.push({key: 'near', text: 'Step back a little'});
  } else if(target.frame === 'hands'){
    if(!(vis(lm, LW, .5) && vis(lm, RW, .5) && lm[LW].y < .95 && lm[RW].y < .95)) issues.push({key: 'hands', text: 'Hold both hands up in front of the camera'});
  }
  if(!issues.length && Math.abs(centreX - .5) > .17){
    const left = centreX < .5;          // camera sees you on its left
    const text = facing ? `Step a little to your ${left ? 'left' : 'right'}` : away ? `Step a little to your ${left ? 'right' : 'left'}` : 'Move toward the middle of the frame';
    issues.push({key: 'centre', text});
  }

  // 2. Turn
  if(target.yaw !== undefined && target.frame !== 'hands'){
    if(target.yaw === 180){
      const clearlyFacing = Math.abs(yaw) < 40 && vis(lm, N, .9) && vis(lm, LEYE, .9) && vis(lm, REYE, .9);
      if(clearlyFacing) issues.push({key: 'turn', text: 'Turn all the way around, back to the camera'});
    } else {
      let want = target.yaw;
      if(target.eitherSide) want = Math.sign(yaw || 1) * Math.abs(want);
      const diff = wrap(want - yaw), side = Math.abs(want) >= 80, tol = side ? 20 : 18;
      if(Math.abs(diff) > tol){
        if(side){
          const shoulder = want > 0 ? 'left' : 'right';
          if(Math.abs(diff) > 110) issues.push({key: 'wrongside', text: `Wrong side. Turn the other way until your ${shoulder} shoulder points at the camera`});
          else if(Math.abs(yaw) < Math.abs(want)) issues.push({key: 'turn', text: `Keep turning until your ${shoulder} shoulder points at the camera`});
          else issues.push({key: 'turn', text: `Turn back a little. Your ${shoulder} shoulder should point at the camera`});
        } else issues.push({key: 'turn', text: turnText(diff)});
      }
    }
  }

  // 3. Head level and shoulders level when facing
  if(facing && target.frame === 'head' && vis(lm, LEYE, .7) && vis(lm, REYE, .7)){
    const tilt = deg(Math.atan2((lm[LEYE].y - lm[REYE].y) * H, (lm[LEYE].x - lm[REYE].x) * W));
    if(Math.abs(tilt) > 8) issues.push({key: 'tilt', text: 'Keep your head level, no tilt'});
  }
  if(facing && target.frame === 'body'){
    const tilt = deg(Math.atan2((lm[LS].y - lm[RS].y) * H, (lm[LS].x - lm[RS].x) * W));
    if(Math.abs(tilt) > 8) issues.push({key: 'shoulders', text: 'Level your shoulders'});
  }

  // 4. Arms slightly away from the body (front and back body shots)
  if(target.arms && (facing || away) && vis(lm, LW, .5) && vis(lm, RW, .5)){
    const armAngle = (s, w) => Math.abs(deg(Math.atan2((lm[w].x - lm[s].x) * W, (lm[w].y - lm[s].y) * H)));
    const a = Math.min(armAngle(LS, LW), armAngle(RS, RW)), b = Math.max(armAngle(LS, LW), armAngle(RS, RW));
    if(target.arms === 'out'){
      if(a < 65) issues.push({key: 'armsout', text: 'Raise both arms straight out to shoulder height'});
      else if(b > 115) issues.push({key: 'armsdown', text: 'Lower your arms to shoulder height'});
    } else if(a < 9) issues.push({key: 'arms', text: 'Move your arms slightly away from your body'});
    else if(b > 60) issues.push({key: 'armsup', text: 'Lower your arms a little'});
  }

  // 5. Stillness
  if(!issues.length && motion > .012) issues.push({key: 'still', text: 'Hold still'});

  const checks = 4;
  return {detected: true, ok: issues.length === 0, score: Math.max(0, 1 - issues.length / checks), issues, yaw};
}

// ---------- Runner ----------
export function createPoseGuide({video, canvas, onUpdate}){
  let landmarker = null, loading = null, running = false, target = null, timer = 0, last = null, motion = 0, smoothYaw = null, lastTs = 0, error = null;
  const small = document.createElement('canvas'), sctx = small.getContext('2d', {willReadFrequently: false});
  const ctx = canvas.getContext('2d');
  let state = {detected: false, ok: false, score: 0, issues: [], ready: false};

  async function load(){
    if(landmarker) return landmarker;
    if(loading) return loading;
    loading = (async () => {
      const {FilesetResolver, PoseLandmarker} = await import(`${MP_BASE}/vision_bundle.mjs`);
      const files = await FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      const opts = delegate => ({baseOptions: {modelAssetPath: MODEL, delegate}, runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5});
      try{landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU'));}
      catch{landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU'));}
      return landmarker;
    })();
    try{return await loading;}catch(e){error = e; loading = null; throw e;}
  }

  function fitCanvas(){
    const W = video.videoWidth, H = video.videoHeight;
    if(W && H && (canvas.width !== W || canvas.height !== H)){canvas.width = W; canvas.height = H;}
    // Match the video's object-fit: contain box.
    const box = video.getBoundingClientRect(), parent = canvas.parentElement.getBoundingClientRect();
    if(!W || !H || !box.width) return;
    const s = Math.min(box.width / W, box.height / H), w = W * s, h = H * s;
    Object.assign(canvas.style, {width: w + 'px', height: h + 'px', left: (box.left - parent.left + (box.width - w) / 2) + 'px', top: (box.top - parent.top + (box.height - h) / 2) + 'px'});
  }

  function frame(){
    if(!running) return;
    const W = video.videoWidth, H = video.videoHeight;
    let res = null;
    if(landmarker && W && H && video.readyState >= 2){
      const sw = 384, sh = Math.round(sw * H / W);
      if(small.width !== sw || small.height !== sh){small.width = sw; small.height = sh;}
      try{
        sctx.drawImage(video, 0, 0, sw, sh);
        const ts = Math.max(lastTs + 1, performance.now()); lastTs = ts;
        const r = landmarker.detectForVideo(small, ts);
        if(r.landmarks?.[0] && r.worldLandmarks?.[0]){
          const lm = r.landmarks[0], world = r.worldLandmarks[0];
          const y = bodyYaw(world);
          if(smoothYaw === null) smoothYaw = y; else smoothYaw = smoothYaw + wrap(y - smoothYaw) * .35;
          if(last){let d = 0; for(const i of [N, LS, RS, LH, RH]) d += Math.hypot(lm[i].x - last[i].x, lm[i].y - last[i].y); motion = motion * .7 + d / 5 * .3;}
          last = lm.map(p => ({x: p.x, y: p.y}));
          res = {lm, world, yaw: smoothYaw};
        } else {last = null; smoothYaw = null;}
      }catch(e){error = e;}
    }
    fitCanvas();
    if(canvas.width){
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if(target && target.frame !== 'free') drawGhost(ctx, target, canvas.width, canvas.height);
      state = {...analyse(res, target, canvas.width, canvas.height, motion), ready: !!landmarker};
      if(res) drawSkeleton(ctx, res.lm, canvas.width, canvas.height, state.ok);
      onUpdate?.(state);
    }
    timer = setTimeout(() => requestAnimationFrame(frame), 70);
  }

  return {
    load,
    get state(){return state;},
    get error(){return error;},
    get loaded(){return !!landmarker;},
    setTarget(t){target = t || null;},
    start(){if(running) return; running = true; frame();},
    stop(){running = false; clearTimeout(timer); ctx.clearRect(0, 0, canvas.width, canvas.height); state = {detected: false, ok: false, score: 0, issues: [], ready: !!landmarker};},
    // Draw only the outline (before the model has loaded, or with tracking off).
    drawOutlineOnly(){fitCanvas(); if(!canvas.width) return; ctx.clearRect(0, 0, canvas.width, canvas.height); if(target && target.frame !== 'free') drawGhost(ctx, target, canvas.width, canvas.height);}
  };
}
