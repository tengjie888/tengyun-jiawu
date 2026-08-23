import * as THREE from 'three';
import './styles.css';
import {
  GameSimulation,
  GROUND_Y,
  TRACK_END,
  foodItems,
  obstacles,
  trackSegments,
} from './simulation/GameSimulation';
import type { FoodDefinition } from './simulation/GameSimulation';

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!;
const shell = document.querySelector<HTMLElement>('#game-shell')!;
const overlay = document.querySelector<HTMLElement>('#overlay')!;
const overlayCopy = document.querySelector<HTMLElement>('#overlay-copy')!;
const actionButton = document.querySelector<HTMLButtonElement>('#action-button')!;
const fuelValue = document.querySelector<HTMLElement>('#fuel-value')!;
const progressFill = document.querySelector<HTMLElement>('#progress-fill')!;
const multiplier = document.querySelector<HTMLElement>('#multiplier')!;
const soundButton = document.querySelector<HTMLButtonElement>('#sound-button')!;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x2db5ed);
scene.fog = new THREE.Fog(0x6bc8ec, 22, 66);

const camera = new THREE.PerspectiveCamera(51, 9 / 16, 0.1, 140);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

scene.add(new THREE.HemisphereLight(0xe7f8ff, 0x6763a1, 2.5));
const sun = new THREE.DirectionalLight(0xffffff, 2.8);
sun.position.set(-8, 18, 7);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.left = -8;
sun.shadow.camera.right = 8;
sun.shadow.camera.top = 12;
sun.shadow.camera.bottom = -3;
scene.add(sun);

const simulation = new GameSimulation();
const world = new THREE.Group();
scene.add(world);

const MAT = {
  road: new THREE.MeshStandardMaterial({ color: 0xfff5ff, roughness: 0.74 }),
  roadSide: new THREE.MeshStandardMaterial({ color: 0xd9c5ec, roughness: 0.8 }),
  obstacle: new THREE.MeshStandardMaterial({ color: 0xf13435, roughness: 0.45 }),
  skin: new THREE.MeshStandardMaterial({ color: 0xc66c54, roughness: 0.8 }),
  shirt: new THREE.MeshStandardMaterial({ color: 0x343146, roughness: 0.86 }),
  jeans: new THREE.MeshStandardMaterial({ color: 0x6678a8, roughness: 0.88 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x18141f, roughness: 0.92 }),
  belt: new THREE.MeshStandardMaterial({ color: 0xa83d36, roughness: 0.6 }),
  shoe: new THREE.MeshStandardMaterial({ color: 0x562d22, roughness: 0.9 }),
  cloud: new THREE.MeshStandardMaterial({ color: 0xffeefe, roughness: 0.95 }),
  vaporGreen: new THREE.MeshStandardMaterial({ color: 0x35c947, roughness: 0.86, transparent: true }),
  vaporBlack: new THREE.MeshStandardMaterial({ color: 0x201d24, roughness: 0.9, transparent: true }),
};

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, cast = true, receive = true): THREE.Mesh {
  const item = new THREE.Mesh(geometry, material);
  item.castShadow = cast;
  item.receiveShadow = receive;
  return item;
}

function makeWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#6f75ad';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#aeb0db';
  for (let y = 11; y < 128; y += 25) {
    for (let x = 10; x < 128; x += 24) ctx.fillRect(x, y, 11, 14);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.5, 5);
  return texture;
}

function seeded(index: number): number {
  const value = Math.sin(index * 9283.31 + 17.2) * 43758.5453;
  return value - Math.floor(value);
}

function trackPoint(progress: number): THREE.Vector3 {
  const x = Math.sin(progress * 0.073) * 3.9 + Math.sin(progress * 0.026) * 1.25;
  return new THREE.Vector3(x, 0, -progress);
}

function trackHeading(progress: number): number {
  const before = trackPoint(progress - 0.08);
  const after = trackPoint(progress + 0.08);
  return Math.atan2(-(after.x - before.x), -(after.z - before.z));
}

function alignToTrack(object: THREE.Object3D, progress: number, y: number): void {
  const point = trackPoint(progress);
  object.position.set(point.x, y, point.z);
  object.rotation.y = trackHeading(progress);
}

function createCity(): void {
  const texture = makeWindowTexture();
  const buildingMaterial = new THREE.MeshStandardMaterial({ map: texture, color: 0xa4a8dd, roughness: 0.95 });
  for (let i = 0; i < 46; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const width = 3.6 + seeded(i) * 4;
    const depth = 4 + seeded(i + 3) * 5;
    const height = 14 + seeded(i + 8) * 25;
    const top = 2 + seeded(i + 12) * 10;
    const building = mesh(new THREE.BoxGeometry(width, height, depth), buildingMaterial, false, true);
    const progress = i * 4 + seeded(i) * 5;
    const center = trackPoint(progress);
    building.position.set(center.x + side * (7.4 + seeded(i + 5) * 10), top - height / 2, center.z);
    building.rotation.y = (seeded(i + 18) - 0.5) * 0.24;
    world.add(building);
  }
}

function createCloud(x: number, y: number, progress: number, scale: number): void {
  const cloud = new THREE.Group();
  const blobs = [
    [-0.7, 0, 0, 0.85], [0.15, 0.18, 0, 1.05], [0.85, -0.02, 0.05, 0.72], [-0.05, -0.22, 0.12, 1.05],
  ];
  for (const [bx, by, bz, bs] of blobs) {
    const puff = mesh(new THREE.SphereGeometry(0.72 * bs, 12, 9), MAT.cloud, false, false);
    puff.position.set(bx, by, bz);
    cloud.add(puff);
  }
  const center = trackPoint(progress);
  cloud.position.set(center.x + x, y, center.z);
  cloud.scale.setScalar(scale);
  world.add(cloud);
}

function makeRoad(): void {
  for (const [start, end] of trackSegments) {
    for (let progress = start; progress < end; progress += 0.72) {
      const next = Math.min(end, progress + 0.78);
      const from = trackPoint(progress);
      const to = trackPoint(next);
      const length = from.distanceTo(to) + 0.05;
      const road = mesh(new THREE.BoxGeometry(3.25, 0.62, length), MAT.road);
      road.position.set((from.x + to.x) / 2, 0, (from.z + to.z) / 2);
      road.rotation.y = Math.atan2(to.x - from.x, to.z - from.z);
      world.add(road);
    }
  }
  for (const position of obstacles) {
    const block = mesh(new THREE.BoxGeometry(3.22, 1.72, 1.5, 2, 2, 2), MAT.obstacle);
    alignToTrack(block, position, 1.16);
    world.add(block);
  }
}

function makeBurger(progress: number): THREE.Group {
  const burger = new THREE.Group();
  const bunMat = new THREE.MeshStandardMaterial({ color: 0xf29b2f, roughness: 0.62 });
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xffd33d, roughness: 0.7 });
  const pattyMat = new THREE.MeshStandardMaterial({ color: 0x6c2f1f, roughness: 0.86 });
  const lettuceMat = new THREE.MeshStandardMaterial({ color: 0x65bd3c, roughness: 0.9 });
  const bottom = mesh(new THREE.CylinderGeometry(0.39, 0.42, 0.18, 20), bunMat);
  const patty = mesh(new THREE.CylinderGeometry(0.43, 0.43, 0.14, 20), pattyMat);
  const lettuce = mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.07, 12), lettuceMat);
  const cheese = mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.06, 4), cheeseMat);
  const top = mesh(new THREE.SphereGeometry(0.42, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), bunMat);
  bottom.position.y = 0.08;
  lettuce.position.y = 0.21;
  patty.position.y = 0.32;
  cheese.position.y = 0.43;
  top.position.y = 0.48;
  burger.add(bottom, lettuce, patty, cheese, top);
  alignToTrack(burger, progress, 0.62);
  burger.scale.setScalar(0.84);
  world.add(burger);
  return burger;
}

function placeFood(food: THREE.Group, progress: number, scale = 0.84): THREE.Group {
  alignToTrack(food, progress, 0.66);
  food.scale.setScalar(scale);
  world.add(food);
  return food;
}

function makeCucumber(progress: number): THREE.Group {
  const food = new THREE.Group();
  const green = new THREE.MeshStandardMaterial({ color: 0x39a844, roughness: 0.82 });
  const light = new THREE.MeshStandardMaterial({ color: 0x9be85c, roughness: 0.88 });
  const body = mesh(new THREE.CapsuleGeometry(0.2, 0.75, 6, 14), green);
  body.rotation.z = Math.PI / 2;
  food.add(body);
  for (let i = -2; i <= 2; i++) {
    const dot = mesh(new THREE.SphereGeometry(0.035, 7, 5), light, false, false);
    dot.position.set(i * 0.16, 0.17, 0.08 * (i % 2));
    food.add(dot);
  }
  return placeFood(food, progress, 1.12);
}

function makeTomato(progress: number): THREE.Group {
  const food = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: 0xef3936, roughness: 0.7 });
  const green = new THREE.MeshStandardMaterial({ color: 0x2f9d40, roughness: 0.82 });
  const fruit = mesh(new THREE.SphereGeometry(0.43, 18, 13), red);
  fruit.scale.y = 0.83;
  food.add(fruit);
  for (let i = 0; i < 5; i++) {
    const leaf = mesh(new THREE.ConeGeometry(0.12, 0.35, 5), green, false, false);
    leaf.rotation.z = Math.PI / 2;
    leaf.rotation.y = i * Math.PI * 0.4;
    leaf.position.y = 0.35;
    food.add(leaf);
  }
  return placeFood(food, progress, 0.98);
}

function makeBun(progress: number): THREE.Group {
  const food = new THREE.Group();
  const dough = new THREE.MeshStandardMaterial({ color: 0xfff3dc, roughness: 0.9 });
  const bun = mesh(new THREE.SphereGeometry(0.46, 18, 13), dough);
  bun.scale.y = 0.82;
  food.add(bun);
  for (let i = 0; i < 6; i++) {
    const pleat = mesh(new THREE.CapsuleGeometry(0.025, 0.22, 4, 6), new THREE.MeshStandardMaterial({ color: 0xe5cfb3, roughness: 1 }), false, false);
    pleat.position.set(Math.cos(i * Math.PI / 3) * 0.13, 0.35, Math.sin(i * Math.PI / 3) * 0.13);
    pleat.rotation.z = 0.45;
    food.add(pleat);
  }
  return placeFood(food, progress, 1.02);
}

function makeLuosifen(progress: number): THREE.Group {
  const food = new THREE.Group();
  const bowlMat = new THREE.MeshStandardMaterial({ color: 0xe94343, roughness: 0.72 });
  const soupMat = new THREE.MeshStandardMaterial({ color: 0x8b3d22, roughness: 0.8 });
  const noodleMat = new THREE.MeshStandardMaterial({ color: 0xffd982, roughness: 0.9 });
  const bowl = mesh(new THREE.CylinderGeometry(0.47, 0.3, 0.38, 20, 1, true), bowlMat);
  const soup = mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.045, 20), soupMat);
  soup.position.y = 0.19;
  food.add(bowl, soup);
  for (let i = 0; i < 3; i++) {
    const noodle = mesh(new THREE.TorusGeometry(0.2 + i * 0.055, 0.025, 6, 16, Math.PI * 1.5), noodleMat, false, false);
    noodle.rotation.x = Math.PI / 2;
    noodle.position.y = 0.23 + i * 0.018;
    food.add(noodle);
  }
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x6f321d, roughness: 0.9 });
  for (const x of [-0.12, 0.08]) {
    const stick = mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 8), stickMat);
    stick.position.set(x, 0.55, 0);
    stick.rotation.z = -0.28;
    food.add(stick);
  }
  return placeFood(food, progress, 0.96);
}

function makeFood(definition: FoodDefinition): THREE.Group {
  if (definition.kind === 'cucumber') return makeCucumber(definition.progress);
  if (definition.kind === 'tomato') return makeTomato(definition.progress);
  if (definition.kind === 'bun') return makeBun(definition.progress);
  if (definition.kind === 'luosifen') return makeLuosifen(definition.progress);
  return makeBurger(definition.progress);
}

interface CharacterRig {
  root: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  body: THREE.Group;
}

function createCharacter(): CharacterRig {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const hips = mesh(new THREE.SphereGeometry(0.68, 18, 14), MAT.jeans);
  hips.scale.set(1.18, 0.77, 0.84);
  hips.position.y = 1.28;
  body.add(hips);

  const torso = mesh(new THREE.SphereGeometry(0.72, 18, 14), MAT.shirt);
  torso.scale.set(1.15, 1.05, 0.75);
  torso.position.y = 2.05;
  body.add(torso);

  const belt = mesh(new THREE.TorusGeometry(0.72, 0.085, 8, 24), MAT.belt);
  belt.rotation.x = Math.PI / 2;
  belt.scale.x = 1.12;
  belt.position.y = 1.56;
  body.add(belt);

  const neck = mesh(new THREE.CylinderGeometry(0.2, 0.23, 0.3, 12), MAT.skin);
  neck.position.y = 2.67;
  body.add(neck);
  const head = mesh(new THREE.SphereGeometry(0.39, 18, 14), MAT.skin);
  head.scale.set(0.9, 1.08, 0.88);
  head.position.y = 3.05;
  body.add(head);
  const hair = mesh(new THREE.SphereGeometry(0.405, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), MAT.dark);
  hair.position.y = 3.1;
  body.add(hair);
  const bun = mesh(new THREE.SphereGeometry(0.2, 14, 10), MAT.dark);
  bun.position.set(0, 3.55, 0.03);
  body.add(bun);

  function limb(material: THREE.Material, radius: number, length: number): THREE.Mesh {
    return mesh(new THREE.CapsuleGeometry(radius, length, 6, 10), material);
  }

  const leftArm = new THREE.Group();
  const rightArm = new THREE.Group();
  for (const [arm, side] of [[leftArm, -1], [rightArm, 1]] as const) {
    arm.position.set(side * 0.72, 2.35, 0);
    const sleeve = limb(MAT.shirt, 0.17, 0.32);
    sleeve.position.y = -0.24;
    const forearm = limb(MAT.skin, 0.13, 0.56);
    forearm.position.y = -0.73;
    arm.add(sleeve, forearm);
    body.add(arm);
  }

  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();
  for (const [leg, side] of [[leftLeg, -1], [rightLeg, 1]] as const) {
    leg.position.set(side * 0.32, 1.16, 0);
    const jeans = limb(MAT.jeans, 0.23, 0.45);
    jeans.position.y = -0.36;
    const calf = limb(MAT.skin, 0.14, 0.4);
    calf.position.y = -0.85;
    const shoe = mesh(new THREE.SphereGeometry(0.18, 12, 8), MAT.shoe);
    shoe.scale.set(1.12, 0.7, 1.72);
    shoe.position.set(0, -1.15, -0.08);
    leg.add(jeans, calf, shoe);
    body.add(leg);
  }

  root.scale.setScalar(0.82);
  world.add(root);
  return { root, leftArm, rightArm, leftLeg, rightLeg, body };
}

function createRescueParty(): THREE.Group {
  const party = new THREE.Group();
  party.visible = false;

  const rainbow = [0xff405f, 0xff8c32, 0xffdb3d, 0x47cc62, 0x3eb9ed, 0x6671dc, 0xc94bca];
  rainbow.forEach((color, index) => {
    const puff = mesh(
      new THREE.SphereGeometry(0.58, 14, 10),
      new THREE.MeshStandardMaterial({ color, roughness: 0.82, emissive: color, emissiveIntensity: 0.08 }),
      false,
      false,
    );
    puff.position.set((index - 3) * 0.42, Math.sin(index * 1.7) * 0.12, (index % 2 - 0.5) * 0.32);
    puff.scale.set(1.25, 0.7, 1);
    party.add(puff);
  });

  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const pale = new THREE.MeshStandardMaterial({ color: 0xe8ecff, roughness: 0.86 });
  const hoof = new THREE.MeshStandardMaterial({ color: 0x4b3541, roughness: 0.9 });
  const horse = new THREE.Group();
  const horseBody = mesh(new THREE.SphereGeometry(0.72, 18, 13), white);
  horseBody.scale.set(1.55, 0.72, 0.72);
  horseBody.position.y = 1.25;
  horse.add(horseBody);
  const neck = mesh(new THREE.CapsuleGeometry(0.25, 0.82, 7, 12), white);
  neck.position.set(-0.9, 1.82, 0);
  neck.rotation.z = -0.48;
  horse.add(neck);
  const head = mesh(new THREE.SphereGeometry(0.34, 16, 11), white);
  head.scale.set(1.25, 0.8, 0.78);
  head.position.set(-1.38, 2.25, 0);
  horse.add(head);
  const mane = mesh(new THREE.CapsuleGeometry(0.13, 0.82, 5, 9), pale);
  mane.position.set(-0.72, 1.96, 0.18);
  mane.rotation.z = -0.55;
  horse.add(mane);
  for (const earZ of [-0.15, 0.15]) {
    const ear = mesh(new THREE.ConeGeometry(0.1, 0.35, 8), white);
    ear.position.set(-1.42, 2.57, earZ);
    horse.add(ear);
  }
  for (const [x, z] of [[-0.58, -0.28], [-0.58, 0.28], [0.62, -0.28], [0.62, 0.28]] as const) {
    const leg = mesh(new THREE.CapsuleGeometry(0.11, 0.72, 5, 8), white);
    leg.position.set(x, 0.48, z);
    leg.rotation.z = x < 0 ? -0.12 : 0.12;
    horse.add(leg);
    const foot = mesh(new THREE.SphereGeometry(0.14, 10, 7), hoof);
    foot.scale.set(1.35, 0.6, 1);
    foot.position.set(x + (x < 0 ? -0.08 : 0.08), 0.04, z);
    horse.add(foot);
  }
  const tail = mesh(new THREE.CapsuleGeometry(0.12, 0.85, 6, 10), pale);
  tail.position.set(1.2, 1.18, 0);
  tail.rotation.z = -1.02;
  horse.add(tail);
  party.add(horse);

  const prince = new THREE.Group();
  const coat = new THREE.MeshStandardMaterial({ color: 0x326ad5, roughness: 0.72 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xffd34c, roughness: 0.62 });
  const princeSkin = new THREE.MeshStandardMaterial({ color: 0xe0a078, roughness: 0.8 });
  const trousers = new THREE.MeshStandardMaterial({ color: 0xf7f4e9, roughness: 0.85 });
  const torso = mesh(new THREE.CapsuleGeometry(0.3, 0.62, 7, 11), coat);
  torso.position.y = 3.1;
  prince.add(torso);
  const princeHead = mesh(new THREE.SphereGeometry(0.28, 15, 11), princeSkin);
  princeHead.position.y = 3.86;
  prince.add(princeHead);
  const hair = mesh(new THREE.SphereGeometry(0.29, 15, 8, 0, Math.PI * 2, 0, Math.PI / 2), gold);
  hair.position.y = 3.92;
  prince.add(hair);
  const crown = mesh(new THREE.ConeGeometry(0.2, 0.38, 5), gold);
  crown.position.y = 4.25;
  prince.add(crown);
  for (const side of [-1, 1]) {
    const arm = mesh(new THREE.CapsuleGeometry(0.09, 0.5, 5, 8), coat);
    arm.position.set(side * 0.39, 3.08, 0);
    arm.rotation.z = side * -0.42;
    prince.add(arm);
    const riderLeg = mesh(new THREE.CapsuleGeometry(0.11, 0.62, 5, 8), trousers);
    riderLeg.position.set(side * 0.23, 2.35, side * 0.25);
    riderLeg.rotation.z = side * 0.24;
    prince.add(riderLeg);
  }
  party.add(prince);
  party.scale.setScalar(0.82);
  world.add(party);
  return party;
}

function labelTexture(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.font = '900 155px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 25;
  ctx.strokeStyle = '#27213d';
  ctx.strokeText(text, 256, 132);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, 256, 132);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFinish(): void {
  const colors = [0xffda3f, 0xffc83c, 0xffa235, 0xff7b38, 0xff514e, 0xf33d85, 0xdf2eb0, 0xc822ca];
  const check = document.createElement('canvas');
  check.width = check.height = 128;
  const ctx = check.getContext('2d')!;
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    ctx.fillStyle = (x + y) % 2 ? '#fff' : '#2a203d';
    ctx.fillRect(x * 16, y * 16, 16, 16);
  }
  const checkTexture = new THREE.CanvasTexture(check);
  checkTexture.wrapS = checkTexture.wrapT = THREE.RepeatWrapping;
  checkTexture.repeat.set(3, 2);
  const finishLine = mesh(new THREE.BoxGeometry(3.25, 0.035, 1.1), new THREE.MeshStandardMaterial({ map: checkTexture }));
  alignToTrack(finishLine, 114.8, 0.34);
  world.add(finishLine);

  for (let i = 1; i <= 8; i++) {
    const platform = mesh(
      new THREE.BoxGeometry(3.3, 1.15 * i, 3.3),
      new THREE.MeshStandardMaterial({ color: colors[i - 1], roughness: 0.72 }),
    );
    const stepProgress = TRACK_END + (i - 1) * 3.3;
    alignToTrack(platform, stepProgress, 0.3 + (1.15 * i) / 2);
    world.add(platform);
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTexture(`x${i}`), transparent: true, depthTest: false }));
    const labelPoint = trackPoint(stepProgress - 1.62);
    label.position.set(labelPoint.x, 1.25 + 1.15 * i, labelPoint.z);
    label.scale.set(3.2, 1.6, 1);
    world.add(label);
  }
}

createCity();
makeRoad();
createFinish();
for (let i = 0; i < 20; i++) createCloud((i % 2 ? -1 : 1) * (3.5 + seeded(i + 20) * 5), 5 + seeded(i + 42) * 8, i * 7 + 4, 0.7 + seeded(i + 55) * 0.65);

const foods = foodItems.map((food) => makeFood(food));
const character = createCharacter();
const rescueParty = createRescueParty();

interface VaporPuff { mesh: THREE.Mesh; life: number; maxLife: number; }
const vaporPool: VaporPuff[] = [];
for (let i = 0; i < 42; i++) {
  const puffMaterial = MAT.vaporBlack.clone();
  const puff = mesh(new THREE.SphereGeometry(0.32, 8, 6), puffMaterial, false, false);
  puff.visible = false;
  world.add(puff);
  vaporPool.push({ mesh: puff, life: 0, maxLife: 1 });
}
let vaporCursor = 0;
let vaporTimer = 0;

function emitVapor(): void {
  const puff = vaporPool[vaporCursor++ % vaporPool.length];
  puff.life = puff.maxLife = 0.72 + Math.random() * 0.38;
  puff.mesh.visible = true;
  (puff.mesh.material as THREE.MeshStandardMaterial).color.setHex(simulation.snapshot.gasColor === 'green' ? 0x35c947 : 0x201d24);
  const trailPoint = trackPoint(simulation.snapshot.progress - 0.55);
  puff.mesh.position.set(trailPoint.x + (Math.random() - 0.5) * 0.45, simulation.snapshot.y + 0.4, trailPoint.z);
  puff.mesh.scale.setScalar(0.55 + Math.random() * 0.45);
}

function updateVapor(delta: number): void {
  for (const puff of vaporPool) {
    if (puff.life <= 0) continue;
    puff.life -= delta;
    puff.mesh.position.y += delta * 0.38;
    puff.mesh.position.z += delta * 0.65;
    const t = Math.max(0, puff.life / puff.maxLife);
    puff.mesh.scale.multiplyScalar(1 + delta * 0.55);
    (puff.mesh.material as THREE.MeshStandardMaterial).opacity = t * 0.9;
    if (puff.life <= 0) puff.mesh.visible = false;
  }
}

let audioContext: AudioContext | null = null;
let soundEnabled = true;

function getAudioContext(): AudioContext | null {
  const AudioContextClass = window.AudioContext
    ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioContextClass) return null;
  audioContext ??= new AudioContextClass();
  if (audioContext.state === 'suspended') void audioContext.resume();
  return audioContext;
}

function tone(frequency: number, duration: number, type: OscillatorType = 'sine', volume = 0.045): void {
  if (!soundEnabled) return;
  const context = getAudioContext();
  if (!context) return;
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, context.currentTime);
  gain.gain.setValueAtTime(volume, context.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
  oscillator.connect(gain).connect(context.destination);
  oscillator.start();
  oscillator.stop(context.currentTime + duration);
}

function startOrRestart(): void {
  getAudioContext();
  if (simulation.snapshot.mode === 'lost' || simulation.snapshot.mode === 'won') {
    simulation.reset();
    for (const food of foods) food.visible = true;
    character.body.scale.set(1.04, 1, 1.04);
    character.root.scale.setScalar(0.82);
    character.root.visible = true;
    rescueParty.visible = false;
    rescueParty.scale.setScalar(0.82);
    rescueActive = false;
    rescueFinished = false;
    multiplier.classList.remove('visible');
  }
  overlayCopy.textContent = '';
  simulation.start();
  overlay.classList.remove('visible');
  tone(330, 0.12, 'triangle');
}

actionButton.addEventListener('pointerdown', (event) => event.stopPropagation());
actionButton.addEventListener('click', (event) => {
  event.stopPropagation();
  startOrRestart();
});

function holdStart(event: PointerEvent | KeyboardEvent): void {
  if (event instanceof KeyboardEvent && !['Space', 'ArrowUp', 'KeyW'].includes(event.code)) return;
  if (simulation.snapshot.mode === 'intro') startOrRestart();
  if (simulation.snapshot.mode === 'running') simulation.setInput(true);
  if (event.cancelable) event.preventDefault();
}

function holdEnd(event: PointerEvent | KeyboardEvent): void {
  if (event instanceof KeyboardEvent && !['Space', 'ArrowUp', 'KeyW'].includes(event.code)) return;
  simulation.setInput(false);
  if (event.cancelable) event.preventDefault();
}

shell.addEventListener('pointerdown', holdStart);
window.addEventListener('pointerup', holdEnd);
window.addEventListener('pointercancel', holdEnd);
window.addEventListener('keydown', holdStart);
window.addEventListener('keyup', holdEnd);
window.addEventListener('blur', () => simulation.setInput(false));

soundButton.addEventListener('pointerdown', (event) => event.stopPropagation());
soundButton.addEventListener('click', (event) => {
  event.stopPropagation();
  soundEnabled = !soundEnabled;
  if (soundEnabled) getAudioContext();
  soundButton.classList.toggle('muted', !soundEnabled);
  soundButton.textContent = soundEnabled ? '♫' : '×';
  if (soundEnabled) tone(520, 0.1);
});

function endGame(won: boolean): void {
  simulation.setInput(false);
  overlay.classList.add('visible');
  if (won) {
    overlayCopy.innerHTML = `<strong>x${simulation.snapshot.targetMultiplier} 通关</strong>`;
    actionButton.textContent = '再玩一次';
    tone(660, 0.16, 'triangle', 0.06);
    window.setTimeout(() => tone(880, 0.25, 'triangle', 0.06), 130);
  } else {
    overlayCopy.innerHTML = '<strong>失败</strong>';
    actionButton.textContent = '重新挑战';
    tone(125, 0.32, 'sawtooth', 0.045);
  }
}

let elapsed = 0;
let previousMode = simulation.snapshot.mode;
let bodyPulse = 0;
let rescueActive = false;
let rescueFinished = false;
let rescueTime = 0;
const clock = new THREE.Clock();

function beginRescue(): void {
  rescueActive = true;
  rescueFinished = false;
  rescueTime = 0;
  rescueParty.visible = true;
  rescueParty.scale.setScalar(0.82);
  character.root.visible = true;
  multiplier.classList.remove('visible');
}

function smooth01(value: number): number {
  const t = THREE.MathUtils.clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function updateRescueAnimation(delta: number): void {
  if (!rescueActive) return;
  rescueTime += delta;
  const state = simulation.snapshot;
  const destination = trackPoint(state.progress);
  const approach = smooth01(rescueTime / 2.35);
  const start = new THREE.Vector3(destination.x + 11, state.y + 5.5, destination.z + 4.5);
  const arrival = new THREE.Vector3(destination.x + 2.3, state.y + 0.18, destination.z + 0.45);
  rescueParty.position.lerpVectors(start, arrival, approach);
  rescueParty.position.y += Math.sin(rescueTime * 4.5) * 0.1;
  rescueParty.rotation.set(0, 0, Math.sin(rescueTime * 2.2) * 0.035);

  if (rescueTime >= 2.35) {
    character.root.position.set(rescueParty.position.x - 2.3, rescueParty.position.y + 0.06, rescueParty.position.z + 0.25);
    character.root.rotation.set(0, 0, 0);
  }

  if (rescueTime >= 3.15) {
    const depart = smooth01((rescueTime - 3.15) / 2.55);
    rescueParty.position.set(
      arrival.x + depart * 10,
      arrival.y + depart * 8.5,
      arrival.z - depart * 4.5,
    );
    const scale = 0.82 * (1 - depart * 0.84);
    rescueParty.scale.setScalar(scale);
    character.root.position.set(rescueParty.position.x - 2.3 * (scale / 0.82), rescueParty.position.y + 0.06, rescueParty.position.z + 0.25);
    character.root.scale.setScalar(scale);
  }

  if (rescueTime >= 5.8 && !rescueFinished) {
    rescueFinished = true;
    rescueActive = false;
    rescueParty.visible = false;
    character.root.visible = false;
    endGame(true);
  }
}

function animateCharacter(delta: number): void {
  const state = simulation.snapshot;
  elapsed += delta;
  const pathPosition = trackPoint(state.progress);
  character.root.position.set(pathPosition.x, state.y, pathPosition.z);
  character.root.rotation.y = trackHeading(state.progress);
  const running = state.mode === 'running' && state.y <= GROUND_Y + 0.12;
  const swing = Math.sin(elapsed * 12);

  if (state.flying || state.mode === 'bonus') {
    character.leftArm.rotation.z = THREE.MathUtils.lerp(character.leftArm.rotation.z, -1.33, delta * 9);
    character.rightArm.rotation.z = THREE.MathUtils.lerp(character.rightArm.rotation.z, 1.33, delta * 9);
    character.leftArm.rotation.x = 0.15;
    character.rightArm.rotation.x = 0.15;
    character.leftLeg.rotation.x = -0.25;
    character.rightLeg.rotation.x = 0.28;
  } else {
    character.leftArm.rotation.z = THREE.MathUtils.lerp(character.leftArm.rotation.z, -0.1, delta * 10);
    character.rightArm.rotation.z = THREE.MathUtils.lerp(character.rightArm.rotation.z, 0.1, delta * 10);
    character.leftArm.rotation.x = running ? swing * 0.55 : 0;
    character.rightArm.rotation.x = running ? -swing * 0.55 : 0;
    character.leftLeg.rotation.x = running ? -swing * 0.62 : 0;
    character.rightLeg.rotation.x = running ? swing * 0.62 : 0;
  }
  character.root.rotation.z = state.mode === 'lost' ? THREE.MathUtils.lerp(character.root.rotation.z, 1.2, delta * 3) : 0;

  if (state.mode === 'bonus' || state.mode === 'won') {
    const slim = THREE.MathUtils.lerp(character.body.scale.x, 0.58, delta * 1.45);
    character.body.scale.set(slim, 1.03, slim);
  } else {
    if (bodyPulse > 0) bodyPulse = Math.max(0, bodyPulse - delta * 1.3);
    if (bodyPulse < 0) bodyPulse = Math.min(0, bodyPulse + delta * 1.3);
    const targetWidth = 0.78 + Math.min(8, state.bodyMass) * 0.12 + bodyPulse;
    const width = THREE.MathUtils.lerp(character.body.scale.x, targetWidth, delta * 10);
    character.body.scale.set(width, 1, width);
  }
}

function updateCamera(delta: number): void {
  const state = simulation.snapshot;
  const bonus = state.mode === 'bonus' || state.mode === 'won';
  const targetY = state.y + (bonus ? 4.3 : 4.9);
  const cameraPoint = trackPoint(state.progress - (bonus ? 9.5 : 8.4));
  const lookPoint = trackPoint(state.progress + (bonus ? 1.8 : 5.5));
  camera.position.x = THREE.MathUtils.lerp(camera.position.x, cameraPoint.x, delta * 3.8);
  camera.position.y = THREE.MathUtils.lerp(camera.position.y, targetY, delta * 4);
  camera.position.z = THREE.MathUtils.lerp(camera.position.z, cameraPoint.z, delta * 4.6);
  camera.lookAt(lookPoint.x, state.y + (bonus ? 1.3 : 1.55), lookPoint.z);
}

function resize(): void {
  const rect = shell.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
const initialCameraPoint = trackPoint(-8.2);
camera.position.set(initialCameraPoint.x, 5.2, initialCameraPoint.z);

function loop(): void {
  const delta = Math.min(clock.getDelta(), 0.04);
  const events = simulation.update(delta);
  const state = simulation.snapshot;

  if (events.collected) {
    bodyPulse = events.collectedEffect === 'fat' ? 0.18 : -0.14;
    tone(720, 0.11, 'square', 0.035);
  }
  if (events.tookOff) tone(190, 0.13, 'sawtooth', 0.025);
  if (events.landed) tone(115, 0.07, 'sine', 0.03);
  if (events.bonusAdvanced) {
    multiplier.textContent = `x${state.bonusStep}`;
    multiplier.classList.remove('visible');
    requestAnimationFrame(() => multiplier.classList.add('visible'));
    tone(420 + state.bonusStep * 75, 0.12, 'triangle', 0.045);
  }

  if (state.flying) {
    vaporTimer -= delta;
    if (vaporTimer <= 0) {
      emitVapor();
      vaporTimer = 0.055;
    }
  }
  updateVapor(delta);
  animateCharacter(delta);
  updateCamera(delta);
  updateRescueAnimation(delta);

  foods.forEach((food, index) => {
    food.visible = !simulation.collectibles[index].collected;
    food.rotation.y += delta * 2.2;
    food.position.y = 0.66 + Math.sin(elapsed * 3 + index) * 0.08;
  });

  fuelValue.textContent = String(Math.max(0, Math.ceil(state.fuel)));
  progressFill.style.width = `${Math.min(100, state.progress / TRACK_END * 100)}%`;
  if (state.mode === 'bonus') {
    multiplier.textContent = `x${state.bonusStep}`;
    multiplier.classList.add('visible');
  }

  if (state.mode !== previousMode) {
    if (state.mode === 'bonus') {
      tone(520, 0.16, 'triangle', 0.05);
    } else if (state.mode === 'lost') {
      window.setTimeout(() => endGame(false), 550);
    } else if (state.mode === 'won') {
      beginRescue();
    }
    previousMode = state.mode;
  }

  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

renderer.domElement.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
});

if (new URLSearchParams(window.location.search).has('ending')) {
  simulation.snapshot.mode = 'won';
  simulation.snapshot.targetMultiplier = 8;
  simulation.snapshot.bonusStep = 8;
  simulation.snapshot.progress = TRACK_END + 7 * 3.3;
  simulation.snapshot.y = GROUND_Y + 8 * 1.15;
  simulation.snapshot.bodyMass = 0.5;
  previousMode = 'won';
  overlay.classList.remove('visible');
  const debugCamera = trackPoint(simulation.snapshot.progress - 9.5);
  const debugLook = trackPoint(simulation.snapshot.progress + 1.8);
  camera.position.set(debugCamera.x, simulation.snapshot.y + 4.3, debugCamera.z);
  camera.lookAt(debugLook.x, simulation.snapshot.y + 1.3, debugLook.z);
  beginRescue();
  rescueTime = 2.35;
}

loop();
