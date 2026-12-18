import * as THREE from 'three';

const flavors = [
  { name: 'Strawberry', color: '#A73540', bg: '#E5A7AD', texture: 'assets/wraps/strawberry.png' },
  { name: 'Apricot', color: '#C87843', bg: '#EDBA8C', texture: 'assets/wraps/apricot.png' },
  { name: 'Raspberry', color: '#9D3B55', bg: '#DDA4B5', texture: 'assets/wraps/raspberry.png' },
  { name: 'Blueberry', color: '#4D587E', bg: '#A6B0D0', texture: 'assets/wraps/blueberry.png' },
  { name: 'Peach', color: '#D58B68', bg: '#EDB39D', texture: 'assets/wraps/peach.png' },
  { name: 'Fig', color: '#6A5068', bg: '#BDA6BC', texture: 'assets/wraps/fig.png' },
];
// Illustrative values only, never presented as actual product nutrition.
const sampleNutrition = [
  { energy: '48 kcal', carbs: '12 g', sugar: '11 g' },
  { energy: '46 kcal', carbs: '11 g', sugar: '10 g' },
  { energy: '47 kcal', carbs: '12 g', sugar: '10 g' },
  { energy: '45 kcal', carbs: '11 g', sugar: '9 g' },
  { energy: '49 kcal', carbs: '12 g', sugar: '11 g' },
  { energy: '50 kcal', carbs: '13 g', sugar: '11 g' },
];
const $ = id => document.getElementById(id);
const stage = $('jar-stage');
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, .1, 100);
camera.position.set(0, .15, 6.9);
camera.lookAt(0, 0, 0);
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
stage.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffffff, 0xe3cdb7, 2.2));
const key = new THREE.DirectionalLight(0xffffff, 2); key.position.set(-3, 5, 7); scene.add(key);
const edge = new THREE.DirectionalLight(0xffffff, .8); edge.position.set(4, 2, -4); scene.add(edge);

const profile = [
  [0, -.99], [.38, -.99], [.46, -.985], [.52, -.96], [.56, -.92],
  [.585, -.87], [.60, -.79], [.60, .32], [.595, .39], [.58, .46],
  [.55, .52], [.50, .59], [.47, .65], [.46, .70], [0, .70]
].map(([radius, y]) => new THREE.Vector2(radius, y));
const bodyGeometry = new THREE.LatheGeometry(profile, 96);
// LatheGeometry spaces UV rows by profile point index. Our shoulder uses more
// points than the straight body, so remap V by physical height instead.
const bodyPositions = bodyGeometry.getAttribute('position');
const bodyUVs = bodyGeometry.getAttribute('uv');
for (let i = 0; i < bodyPositions.count; i++) bodyUVs.setY(i, (bodyPositions.getY(i) + .99) / 1.72);
bodyUVs.needsUpdate = true;
const lidGeometry = new THREE.LatheGeometry([
  [0, .68], [.46, .68], [.51, .685], [.54, .70], [.56, .73],
  [.56, .85], [.55, .89], [.52, .91], [.47, .92], [0, .92]
].map(([radius, y]) => new THREE.Vector2(radius, y)), 96);
const lidEdgeGeometry = new THREE.TorusGeometry(.53, .013, 8, 96);
const lidMaterial = new THREE.MeshStandardMaterial({ color: '#747a59', roughness: .68, metalness: .08 });
const rimMaterial = new THREE.MeshStandardMaterial({ color: '#55583f', roughness: .7 });

const shadowCanvas = document.createElement('canvas'); shadowCanvas.width = 128; shadowCanvas.height = 128;
const sc = shadowCanvas.getContext('2d');
const shadowGradient = sc.createRadialGradient(64, 64, 4, 64, 64, 62);
shadowGradient.addColorStop(0, '#4a322e55'); shadowGradient.addColorStop(1, '#4a322e00');
sc.fillStyle = shadowGradient; sc.fillRect(0, 0, 128, 128);
const shadowTexture = new THREE.CanvasTexture(shadowCanvas);

let selected = 0, cartCount = 0, jars = [], dragStart = null, dragOffset = 0, cartTimer, wipeAnimation, lastWheel = 0, wheelAccum = 0;
let storyJar, backLabelMesh, storyRotation = 0;
let switchProgress = 1, switchDirection = 0;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const fruitArt = [];
const fruitSheet = new Image();
fruitSheet.src = 'assets/fruit-sheet-proposal.png';
fruitSheet.onload = () => {
  const cellWidth = fruitSheet.naturalWidth / 6;
  const rows = [[0, .305], [.305, .57], [.57, .82], [.82, 1]];
  for (let column = 0; column < 6; column++) {
    fruitArt[column] = rows.map(([top, bottom]) => {
      const canvas = document.createElement('canvas');
      canvas.width = 320; canvas.height = 300;
      const context = canvas.getContext('2d');
      const sourceY = Math.round(top * fruitSheet.naturalHeight);
      const sourceHeight = Math.round((bottom - top) * fruitSheet.naturalHeight);
      context.drawImage(fruitSheet, column * cellWidth, sourceY, cellWidth, sourceHeight, 0, 0, 320, 300);
      return canvas.toDataURL('image/png');
    });
  }
  updateFruit();
};

function updateFruit(animate = false) {
  if (!fruitArt[selected]) return;
  document.querySelectorAll('.fruit').forEach((fruit, index) => {
    fruit.style.backgroundImage = `url("${fruitArt[selected][index]}")`;
    fruit.getAnimations().forEach(animation => animation.cancel());
    if (animate && !reducedMotion.matches) {
      const target = fruit.getBoundingClientRect();
      const center = stage.getBoundingClientRect();
      const dx = center.left + center.width / 2 - (target.left + target.width / 2);
      const dy = center.top + center.height / 2 - (target.top + target.height / 2);
      fruit.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(.15) rotate(var(--tilt))`, opacity: 0 },
        { transform: 'translate(0, 0) scale(1) rotate(var(--tilt))', opacity: index === 3 ? .65 : 1 }
      ], { duration: 850, delay: index * 75, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    }
  });
}

function createJar(flavor, index, texture) {
  const group = new THREE.Group();
  // One wide image covers the whole jar body, including the jam and label.
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.offset.x = .5;
  texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 16);
  const body = new THREE.Mesh(bodyGeometry, new THREE.MeshStandardMaterial({ map: texture, roughness: .47, metalness: 0, side: THREE.DoubleSide }));
  group.add(body);
  const lid = new THREE.Mesh(lidGeometry, lidMaterial); group.add(lid);
  const lidEdge = new THREE.Mesh(lidEdgeGeometry, rimMaterial); lidEdge.rotation.x = Math.PI / 2; lidEdge.position.y = .68; group.add(lidEdge);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 1.15), new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = -1.04; group.add(shadow);
  group.position.x = (index - selected) * 2;
  scene.add(group);
  return group;
}

const storyStage = $('story-jar-stage');
const travelStage = $('travel-jar-stage');
const storyScene = new THREE.Scene();
const storyCamera = new THREE.PerspectiveCamera(35, 1, .1, 100);
storyCamera.position.set(0, .15, 5.5);
storyCamera.lookAt(0, 0, 0);
const storyRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
storyRenderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
storyRenderer.setSize(1280, 800, false);
storyRenderer.outputColorSpace = THREE.SRGBColorSpace;
storyRenderer.toneMapping = THREE.ACESFilmicToneMapping;
storyRenderer.toneMappingExposure = 1.12;
travelStage.appendChild(storyRenderer.domElement);
storyScene.add(new THREE.HemisphereLight(0xffffff, 0xe3cdb7, 2.2));
const storyKey = new THREE.DirectionalLight(0xffffff, 2); storyKey.position.set(-3, 5, 7); storyScene.add(storyKey);

function makeBackLabel(index) {
  const canvas = document.createElement('canvas'); canvas.width = 1024; canvas.height = 768;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f7eedb'; ctx.fillRect(0, 0, 1024, 768);
  ctx.strokeStyle = '#b9ad8c'; ctx.lineWidth = 4; ctx.strokeRect(25, 25, 974, 718);
  ctx.fillStyle = '#4c5339'; ctx.textAlign = 'center';
  ctx.font = '600 45px Inter, sans-serif'; ctx.fillText('M E L L O W', 512, 110);
  ctx.font = '58px Georgia, serif'; ctx.fillText(`${flavors[index].name} Preserve`, 512, 210);
  ctx.fillRect(100, 245, 824, 3);
  ctx.font = '600 32px Inter, sans-serif'; ctx.fillText('NUTRITION · SAMPLE', 512, 315);
  ctx.font = '28px Inter, sans-serif';
  ctx.textAlign = 'left'; ctx.fillText('Per 20 g serving', 110, 370);
  const rows = [['Energy', sampleNutrition[index].energy], ['Carbohydrate', sampleNutrition[index].carbs], ['of which sugars', sampleNutrition[index].sugar]];
  rows.forEach(([label, value], row) => {
    const y = 445 + row * 68;
    ctx.fillStyle = '#cabfa9'; ctx.fillRect(105, y + 18, 814, 2);
    ctx.fillStyle = '#4c5339'; ctx.textAlign = 'left'; ctx.fillText(label, 110, y);
    ctx.textAlign = 'right'; ctx.fillText(value, 910, y);
  });
  ctx.textAlign = 'center'; ctx.font = '22px Inter, sans-serif';
  ctx.fillText('FICTIONAL DESIGN VALUES', 512, 704);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.CylinderGeometry(.61, .61, .95, 64, 1, true, Math.PI * .69, Math.PI * .62);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map: texture, roughness: .83, side: THREE.DoubleSide }));
  mesh.position.y = -.12;
  return mesh;
}

function updateStoryJar(direction = 0) {
  if (!jars.length) return;
  if (storyJar) {
    storyJar.remove(backLabelMesh);
    scene.add(storyJar);
  }
  storyJar = jars[selected];
  storyScene.add(storyJar);
  storyJar.position.set(0, 0, 0);
  storyJar.scale.setScalar(1.3);
  storyJar.visible = true;
  backLabelMesh = makeBackLabel(selected);
  storyJar.add(backLabelMesh);
  switchDirection = direction;
  switchProgress = direction ? 0 : 1;
}

function mix(a, b, progress) { return a + (b - a) * progress; }
function clamp01(value) { return Math.max(0, Math.min(1, value)); }
function updateTravelPlacement() {
  if (!storyJar) return;
  const hero = document.querySelector('.hero-display').getBoundingClientRect();
  const journey = $('journey').getBoundingClientRect();
  const story = storyStage.getBoundingClientRect();
  const range = $('range').getBoundingClientRect();
  const cardImage = document.querySelector(`[data-card-image="${selected}"]`);
  const card = cardImage.getBoundingClientRect();
  const mobile = innerWidth < 600;
  const heroBox = { left: hero.left, top: hero.top, width: hero.width, height: hero.height };
  const entry = clamp01((innerHeight * .85 - journey.top) / (innerHeight * .85));
  // The card transition begins only when the selected card itself is visible.
  // This keeps second-row flavors with the reader until their row arrives.
  const exit = clamp01((innerHeight * .82 - card.top) / (innerHeight * .62));
  const arrival = clamp01(exit / .82);
  const storyTop = Math.max(0, story.top);
  const box = {
    left: mix(heroBox.left, story.left, entry),
    top: mix(heroBox.top, storyTop, entry),
    width: mix(heroBox.width, story.width, entry),
    height: mix(heroBox.height, story.height, entry)
  };
  if (exit > 0) {
    box.left = mix(box.left, card.left, arrival);
    box.top = mix(box.top, card.top, arrival);
    box.width = mix(box.width, card.width, arrival);
    box.height = mix(box.height, card.height, arrival);
  }
  const overlayVisible = exit < .99 && range.bottom > 0;
  travelStage.style.visibility = overlayVisible ? 'visible' : 'hidden';
  travelStage.style.opacity = exit > .82 ? String((1 - exit) / .18) : '1';
  travelStage.style.transform = `translate3d(${box.left}px, ${box.top}px, 0)`;
  travelStage.style.width = `${Math.max(box.width, 1)}px`;
  travelStage.style.height = `${Math.max(box.height, 1)}px`;
  const switchRemaining = 1 - switchProgress;
  const heroCameraZ = mobile ? 7.8 : 6.9;
  const travelCameraZ = mobile ? 6.6 : 5.9;
  const sideOffset = (mobile ? 1.8 : 3.45) * travelCameraZ / heroCameraZ;
  storyJar.position.x = switchDirection * sideOffset * switchRemaining;
  storyJar.position.y = mix(.25, -.06, entry) - .58 * switchRemaining;
  // Fixed apparent size through the hero and story, then gently fit the card.
  const screenSize = 1.3 * heroBox.height / Math.max(box.height, 1);
  storyJar.scale.setScalar(screenSize * (1 - .4 * arrival) * (1 - .38 * switchRemaining));
  document.querySelectorAll('.flavor-card-image').forEach((image, index) => {
    image.style.opacity = index === selected && exit > 0 && exit < 1 ? String(clamp01((exit - .82) / .18)) : '1';
  });
  const aspect = box.width / Math.max(box.height, 1);
  const cameraZ = mobile ? 6.6 : 5.9;
  if (Math.abs(storyCamera.aspect - aspect) > .001 || storyCamera.position.z !== cameraZ) {
    storyCamera.aspect = aspect;
    storyCamera.position.z = cameraZ;
    storyCamera.updateProjectionMatrix();
  }
}

function updateStoryTarget() {
  const storyTop = $('story').getBoundingClientRect().top;
  const nutritionTop = $('nutrition').getBoundingClientRect().top;
  const nutritionTurn = clamp01((innerHeight - nutritionTop) / innerHeight);
  const storyTurn = clamp01((innerHeight - storyTop) / innerHeight);
  storyRotation = Math.PI * (nutritionTurn + storyTurn);
}
addEventListener('scroll', updateStoryTarget, { passive: true });

function renderCardImages() {
  const imageRenderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  imageRenderer.setSize(500, 620);
  imageRenderer.outputColorSpace = THREE.SRGBColorSpace;
  imageRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  imageRenderer.toneMappingExposure = 1.12;
  const imageScene = new THREE.Scene();
  imageScene.add(new THREE.HemisphereLight(0xffffff, 0xe3cdb7, 2.2));
  const light = new THREE.DirectionalLight(0xffffff, 2); light.position.set(-3, 5, 7); imageScene.add(light);
  const imageCamera = new THREE.PerspectiveCamera(35, 500 / 620, .1, 100);
  imageCamera.position.set(0, .1, 5.2); imageCamera.lookAt(0, 0, 0);
  jars.forEach((jar, index) => {
    const preview = jar.clone(); preview.visible = true; preview.position.set(0, 0, 0); preview.scale.setScalar(1.2);
    imageScene.add(preview); imageRenderer.render(imageScene, imageCamera);
    document.querySelector(`[data-card-image="${index}"]`).src = imageRenderer.domElement.toDataURL('image/png');
    imageScene.remove(preview);
  });
  imageRenderer.dispose();
}

function buildCards() {
  const grid = $('flavor-grid');
  flavors.forEach((flavor, index) => {
    const card = document.createElement('article'); card.className = 'flavor-card';
    card.style.setProperty('--card-bg', flavor.bg);
    card.innerHTML = `<div class="flavor-card-top"><span>MELLOW PRESERVES</span><span>0${index + 1} / 06</span></div><button class="card-focus" type="button" aria-label="View ${flavor.name} Preserve in the carousel"><img class="flavor-card-image" data-card-image="${index}" alt="${flavor.name} Preserve jar"></button><div class="flavor-card-footer"><h3>${flavor.name}<br>Preserve</h3><button class="card-add" type="button" aria-label="Add ${flavor.name} Preserve to cart">+</button></div>`;
    card.querySelector('.card-add').addEventListener('click', () => addToCart(index));
    card.querySelector('.card-focus').addEventListener('click', () => { choose(index); $('top').scrollIntoView({ behavior: reducedMotion.matches ? 'instant' : 'smooth' }); });
    grid.appendChild(card);
  });
}
buildCards();

function offsetFor(index) {
  let d = index - selected;
  if (d > 3) d -= flavors.length;
  if (d < -3) d += flavors.length;
  return d;
}

function poseJars(instant = false) {
  const w = stage.clientWidth;
  const spacing = w < 600 ? 1.8 : 3.45;
  jars.forEach((jar, index) => {
    if (index === selected) return;
    const d = offsetFor(index);
    const amount = instant ? 1 : .13;
    jar.position.x = THREE.MathUtils.lerp(jar.position.x, d * spacing + dragOffset, amount);
    jar.position.y = THREE.MathUtils.lerp(jar.position.y, d === 0 ? .38 : -.2, amount);
    jar.scale.setScalar(THREE.MathUtils.lerp(jar.scale.x, d === 0 ? 1.66 : 1.03, amount));
    jar.rotation.y = THREE.MathUtils.lerp(jar.rotation.y, d === 0 ? 0 : d < 0 ? .17 : -.17, amount);
    jar.visible = Math.abs(d) === 1;
  });
}

function changeBackground(color, instant = false) {
  wipeAnimation?.cancel();
  const wipe = $('color-wipe');
  if (instant || reducedMotion.matches) {
    document.documentElement.style.setProperty('--paper', color);
    wipe.hidden = true;
    return;
  }
  wipe.hidden = false;
  wipe.style.backgroundColor = color;
  const animation = wipe.animate([
    { clipPath: 'circle(0 at 50% 50%)' },
    { clipPath: 'circle(75vmax at 50% 50%)' }
  ], { duration: 1100, easing: 'cubic-bezier(.42,0,.58,1)', fill: 'forwards' });
  wipeAnimation = animation;
  animation.finished.then(() => {
    if (wipeAnimation === animation) {
      document.documentElement.style.setProperty('--paper', color);
      wipe.hidden = true;
    }
  }).catch(() => {});
}

function updateSelected(instant = false, direction = 0) {
  const flavor = flavors[selected];
  $('backdrop-flavor').textContent = flavor.name.toUpperCase();
  $('add-button').setAttribute('aria-label', `Add ${flavor.name} Preserve to cart`);
  $('jar-stage').setAttribute('aria-label', `Three jam jars; ${flavor.name} selected in the center`);
  $('site-shell').style.setProperty('--accent', flavor.color);
  document.querySelectorAll('.selected-flavor').forEach(node => node.textContent = flavor.name);
  $('nutrition-flavor').textContent = `${flavor.name} Preserve`;
  $('nutrition-energy').textContent = sampleNutrition[selected].energy;
  $('nutrition-carbs').textContent = sampleNutrition[selected].carbs;
  $('nutrition-sugar').textContent = sampleNutrition[selected].sugar;
  updateStoryJar(direction);
  updateFruit(!instant);
  changeBackground(flavor.bg, instant);
}
function choose(index) {
  const next = (index + flavors.length) % flavors.length;
  if (next === selected) return;
  const forward = (next - selected + flavors.length) % flavors.length;
  const direction = forward <= flavors.length / 2 ? 1 : -1;
  selected = next;
  dragOffset = 0;
  updateSelected(false, direction);
  if (reducedMotion.matches) { switchProgress = 1; poseJars(true); }
}
$('prev').addEventListener('click', () => choose(selected - 1));
$('next').addEventListener('click', () => choose(selected + 1));
function addToCart(index) {
  cartCount++;
  $('cart-count').textContent = cartCount;
  $('cart-button').setAttribute('aria-label', `Cart, ${cartCount} item${cartCount === 1 ? '' : 's'}`);
  $('cart-message').textContent = `${flavors[index].name} Preserve · ${cartCount} item${cartCount === 1 ? '' : 's'}`;
  $('cart-popover').hidden = false;
  clearTimeout(cartTimer); cartTimer = setTimeout(() => $('cart-popover').hidden = true, 4500);
}
$('add-button').addEventListener('click', () => addToCart(selected));
$('cart-button').addEventListener('click', () => { if (cartCount) $('cart-popover').hidden = !$('cart-popover').hidden; });
stage.addEventListener('pointerdown', event => { dragStart = { x: event.clientX, y: event.clientY }; stage.setPointerCapture(event.pointerId); });
stage.addEventListener('pointermove', event => {
  if (!dragStart) return;
  dragOffset = THREE.MathUtils.clamp((event.clientX - dragStart.x) / stage.clientWidth * 8, -1.35, 1.35);
});
stage.addEventListener('pointerup', event => {
  if (!dragStart) return;
  const dx = event.clientX - dragStart.x, dy = event.clientY - dragStart.y;
  dragStart = null;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy)) choose(selected + (dx < 0 ? 1 : -1));
  else dragOffset = 0;
});
stage.addEventListener('pointercancel', () => { dragStart = null; dragOffset = 0; });
window.addEventListener('wheel', event => {
  const bounds = stage.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) return;
  event.preventDefault();
  const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
  wheelAccum += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
  if (Math.abs(wheelAccum) < 35) return;
  const direction = wheelAccum > 0 ? 1 : -1;
  wheelAccum = 0;
  const now = performance.now();
  if (now - lastWheel < 680) return;
  lastWheel = now;
  choose(selected + direction);
}, { passive: false, capture: true });
document.addEventListener('keydown', event => { if (event.key === 'ArrowLeft') choose(selected - 1); if (event.key === 'ArrowRight') choose(selected + 1); });

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  camera.aspect = w / h;
  camera.position.z = w < 600 ? 7.8 : 6.9;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  poseJars(true);
}
new ResizeObserver(resize).observe(stage);

const loader = new THREE.TextureLoader();
Promise.all(flavors.map(flavor => new Promise((resolve, reject) => loader.load(flavor.texture, resolve, undefined, reject))))
  .then(textures => {
    jars = flavors.map((flavor, index) => createJar(flavor, index, textures[index]));
    renderCardImages();
    updateStoryJar();
    resize();
    const frame = () => {
      poseJars(reducedMotion.matches);
      renderer.render(scene, camera);
      if (storyJar) {
        updateTravelPlacement();
        updateStoryTarget();
        switchProgress = reducedMotion.matches ? 1 : Math.min(1, switchProgress + (1 - switchProgress) * .12 + .002);
        storyJar.rotation.y = storyRotation - switchDirection * .17 * (1 - switchProgress);
        storyRenderer.render(storyScene, storyCamera);
      }
      requestAnimationFrame(frame);
    };
    frame();
  })
  .catch(error => { console.error('Jar texture failed to load', error); $('stage-fallback').hidden = false; });

updateSelected(true);
updateStoryTarget();
