import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { RoomPlayer } from '../firebase/roomService';
import {
  buildBakeryKitchen,
  buildCakeMesh,
  buildChefCharacter,
  makeNameplateSprite,
  type CakeMeshBundle,
  type ChefRig,
} from '../game/kitchenBuilder';
import type { CakeItem } from '../game/types';

export interface ExplosionTrigger {
  id: string;
  cakeId: string;
  ownerUid: string;
}

export interface ReactionTrigger {
  id: string;
  kind: 'clean' | 'bomb' | 'sniff' | 'trade';
  actorUid: string;
  cakeId?: string;
}

interface GameScene3DProps {
  players: RoomPlayer[];
  currentUid: string;
  cakes: Record<string, CakeItem>;
  busyMap: Record<string, string | null>;
  selectedCakeId: string | null;
  explosionTrigger: ExplosionTrigger | null;
  reactionTrigger?: ReactionTrigger | null;
  onSelectCake: (cakeId: string) => void;
}

interface PooledParticle {
  mesh: THREE.Mesh;
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  isSmoke: boolean;
}

const POOL_SIZE = 28;
const _vec2 = new THREE.Vector2();
const _targetEuler = new THREE.Euler(0, 0, 0, 'YXZ');

function getSeatAngle(seatIndex: number, totalPlayers: number): number {
  return (seatIndex / Math.max(1, totalPlayers)) * Math.PI * 2;
}

function computeCakeWorldPos(
  seatAngle: number,
  cakeIdx: number,
  totalForOwner: number,
): { x: number; z: number } {
  const radius = 0.82;
  const cx = Math.sin(seatAngle) * radius;
  const cz = Math.cos(seatAngle) * radius;
  if (totalForOwner <= 1) return { x: cx, z: cz };

  const spacing = 0.36;
  const offset = (cakeIdx - (totalForOwner - 1) / 2) * spacing;
  const tx = Math.cos(seatAngle);
  const tz = -Math.sin(seatAngle);
  return {
    x: cx + tx * offset,
    z: cz + tz * offset,
  };
}

function disposeObjectSubtree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const asSprite = obj as THREE.Sprite;
    if (asSprite.isSprite && asSprite.material) {
      asSprite.material.map?.dispose();
      asSprite.material.dispose();
    }
    const asMesh = obj as THREE.Mesh;
    if (asMesh.isMesh) {
      asMesh.geometry?.dispose();
      if (Array.isArray(asMesh.material)) {
        asMesh.material.forEach((m) => m.dispose());
      } else {
        asMesh.material?.dispose();
      }
    }
  });
}

export const GameScene3D: React.FC<GameScene3DProps> = ({
  players,
  currentUid,
  cakes,
  busyMap,
  selectedCakeId,
  explosionTrigger,
  reactionTrigger = null,
  onSelectCake,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const propsRef = useRef({
    players,
    currentUid,
    cakes,
    busyMap,
    selectedCakeId,
    onSelectCake,
  });
  propsRef.current = {
    players,
    currentUid,
    cakes,
    busyMap,
    selectedCakeId,
    onSelectCake,
  };

  const lastExplosionIdRef = useRef<string | null>(null);
  const pendingExplosionRef = useRef<ExplosionTrigger | null>(null);
  const lastReactionIdRef = useRef<string | null>(null);
  const pendingReactionRef = useRef<ReactionTrigger | null>(null);

  useEffect(() => {
    if (explosionTrigger && explosionTrigger.id !== lastExplosionIdRef.current) {
      lastExplosionIdRef.current = explosionTrigger.id;
      pendingExplosionRef.current = explosionTrigger;
    }
  }, [explosionTrigger]);

  useEffect(() => {
    if (reactionTrigger && reactionTrigger.id !== lastReactionIdRef.current) {
      lastReactionIdRef.current = reactionTrigger.id;
      pendingReactionRef.current = reactionTrigger;
    }
  }, [reactionTrigger]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect software WebGL & low-RAM tablets strictly for rendering cost (pixelRatio/shadow size)
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    const deviceMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
    const isLowMemory = deviceMem <= 3;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf1c2b2);
    scene.fog = new THREE.Fog(0xf1c2b2, 6.5, 12.2);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const camera = new THREE.PerspectiveCamera(58, width / height, 0.08, 22);
    const BASE_CAM_X = 0;
    const BASE_CAM_Y = 1.48;
    const BASE_CAM_Z = 1.82;
    camera.position.set(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !isLowMemory,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(
      isSoftwareGl || isLowMemory ? 1 : Math.min(window.devicePixelRatio || 1, 1.5),
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isLowMemory ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // Zero-dependency procedural studio environment reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Lightweight 2-Directional + 1-Hemisphere lighting rig (very fast on Mali/Adreno tablet GPUs!)
    const hemi = new THREE.HemisphereLight(0xfff6e8, 0xb0825d, 1.0);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffe7c2, 1.38);
    keyLight.position.set(2.4, 4.2, 1.8);
    keyLight.castShadow = !isSoftwareGl;
    const shadowSize = isLowMemory ? 512 : 1024;
    keyLight.shadow.mapSize.width = shadowSize;
    keyLight.shadow.mapSize.height = shadowSize;
    keyLight.shadow.camera.near = 0.8;
    keyLight.shadow.camera.far = 11;
    keyLight.shadow.camera.left = -3.0;
    keyLight.shadow.camera.right = 3.0;
    keyLight.shadow.camera.top = 3.0;
    keyLight.shadow.camera.bottom = -3.0;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    const fillRim = new THREE.DirectionalLight(0xdceeff, 0.42);
    fillRim.position.set(-2.8, 2.2, -2.5);
    scene.add(fillRim);

    // Build closed warm bakery kitchen & shared low-RAM asset bank
    const maxAniso = isLowMemory ? 1 : Math.min(4, renderer.capabilities.getMaxAnisotropy());
    const kitchen = buildBakeryKitchen(maxAniso);
    scene.add(kitchen.group);

    const chefsGroup = new THREE.Group();
    const cakesGroup = new THREE.Group();
    const fxGroup = new THREE.Group();
    scene.add(chefsGroup, cakesGroup, fxGroup);

    interface ChefEntry {
      rig: ChefRig;
      color: string;
      name: string;
      busy: boolean;
      isBot: boolean;
      reactionKind: 'none' | 'clean' | 'bomb' | 'sniff';
      reactionTimer: number;
    }
    const chefEntries = new Map<string, ChefEntry>();
    const cakeEntries = new Map<string, CakeMeshBundle>();

    // Ultra-lightweight sunlit golden dust motes floating in the bakery (14 tiny meshes, 1 geo/mat)
    const moteGeo = new THREE.SphereGeometry(0.016, 4, 4);
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const motes = Array.from({ length: 14 }, (_, i) => {
      const m = new THREE.Mesh(moteGeo, moteMat);
      const bx = (Math.random() - 0.5) * 4.8;
      const by = 1.05 + Math.random() * 1.9;
      const bz = (Math.random() - 0.5) * 4.2;
      m.position.set(bx, by, bz);
      fxGroup.add(m);
      return { mesh: m, bx, by, bz, phase: i * 0.9, speed: 0.35 + (i % 4) * 0.14 };
    });

    // Fixed pre-allocated explosion particle pool (ZERO GC / allocations on BOOM!)
    const creamGeo = new THREE.SphereGeometry(0.055, 7, 5);
    const smokeGeo = new THREE.SphereGeometry(0.1, 7, 5);
    const creamPinkMat = new THREE.MeshStandardMaterial({ color: 0xff9db8, roughness: 0.55 });
    const creamWhiteMat = new THREE.MeshStandardMaterial({ color: 0xfff8ef, roughness: 0.55 });
    const sparkBurstMat = new THREE.MeshBasicMaterial({ color: 0xffd24a });
    const smokeMatBase = new THREE.MeshBasicMaterial({
      color: 0x625754,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });

    const particlePool: PooledParticle[] = Array.from({ length: POOL_SIZE }, (_, i) => {
      const isSmoke = i >= 18;
      const isSpark = i >= 13 && i < 18;
      const mat = isSmoke
        ? smokeMatBase
        : isSpark
          ? sparkBurstMat
          : i % 2 === 0
            ? creamPinkMat
            : creamWhiteMat;
      const mesh = new THREE.Mesh(isSmoke ? smokeGeo : creamGeo, mat);
      mesh.visible = false;
      fxGroup.add(mesh);
      return {
        mesh,
        active: false,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        isSmoke,
      };
    });

    const spawnExplosionAt = (x: number, y: number, z: number) => {
      for (let i = 0; i < particlePool.length; i++) {
        const p = particlePool[i];
        p.active = true;
        p.life = 0;
        p.maxLife = p.isSmoke ? 0.85 + Math.random() * 0.4 : 0.58 + Math.random() * 0.38;
        p.mesh.visible = true;
        p.mesh.position.set(x, y + 0.14, z);
        const angle = (i / particlePool.length) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
        const speed = p.isSmoke ? 0.45 + Math.random() * 0.95 : 1.0 + Math.random() * 2.1;
        p.vx = Math.cos(angle) * speed;
        p.vy = (p.isSmoke ? 1.15 : 1.7) + Math.random() * 2.1;
        p.vz = Math.sin(angle) * speed;
        const baseScale = p.isSmoke ? 0.72 + Math.random() * 0.6 : 0.65 + Math.random() * 0.75;
        p.mesh.scale.setScalar(baseScale);
      }
    };

    // Camera look & zoom state (smoothly damped yaw, pitch, fov)
    let targetYaw = 0;
    let targetPitch = -0.3;
    let currentYaw = 0;
    let currentPitch = -0.3;
    let targetFov = 58;
    let currentFov = 58;
    let shakeIntensity = 0;

    const pressedKeys = new Set<string>();
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const code = e.code;
      if (
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD'
      ) {
        pressedKeys.add(code);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    const handleBlur = () => {
      pressedKeys.clear();
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    let isDragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let lastX = 0;
    let lastY = 0;
    let totalDragDist = 0;

    const raycaster = new THREE.Raycaster();

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetFov = THREE.MathUtils.clamp(targetFov + e.deltaY * 0.03, 40, 68);
    };

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      lastX = e.clientX;
      lastY = e.clientY;
      totalDragDist = 0;
      renderer.domElement.setPointerCapture?.(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastX;
        const dy = e.clientY - lastY;
        lastX = e.clientX;
        lastY = e.clientY;
        totalDragDist += Math.hypot(dx, dy);

        const sens = 0.0052;
        targetYaw = THREE.MathUtils.clamp(targetYaw - dx * sens, -1.35, 1.35);
        targetPitch = THREE.MathUtils.clamp(targetPitch - dy * sens, -0.58, 0.48);
        return;
      }

      // Mouse hover cursor feedback over selectable own cakes
      const rect = renderer.domElement.getBoundingClientRect();
      _vec2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _vec2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_vec2, camera);
      const proxies: THREE.Object3D[] = [];
      const { cakes: liveCakes, currentUid: selfUid } = propsRef.current;
      cakeEntries.forEach((bundle, id) => {
        const item = liveCakes[id];
        if (item && item.ownerUid === selfUid && !item.exploded && item.bitesLeft > 0) {
          proxies.push(bundle.hitProxy);
        }
      });
      const hits = proxies.length > 0 ? raycaster.intersectObjects(proxies, false) : [];
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore if already released
      }

      const moveFromStart = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY);
      if (moveFromStart < 9 && totalDragDist < 12) {
        const rect = renderer.domElement.getBoundingClientRect();
        _vec2.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _vec2.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_vec2, camera);

        const proxies: THREE.Object3D[] = [];
        const { cakes: liveCakes, currentUid: selfUid, onSelectCake: pick } = propsRef.current;
        cakeEntries.forEach((bundle, id) => {
          const item = liveCakes[id];
          if (item && item.ownerUid === selfUid && !item.exploded && item.bitesLeft > 0) {
            proxies.push(bundle.hitProxy);
          }
        });

        const hits = raycaster.intersectObjects(proxies, false);
        if (hits.length > 0) {
          const pickedId = hits[0].object.userData.cakeId as string | undefined;
          if (pickedId) {
            pick(pickedId);
          }
        }
      }
    };

    const canvasEl = renderer.domElement;
    canvasEl.style.touchAction = 'none';
    canvasEl.addEventListener('pointerdown', handlePointerDown);
    canvasEl.addEventListener('pointermove', handlePointerMove);
    canvasEl.addEventListener('pointerup', handlePointerUp);
    canvasEl.addEventListener('pointercancel', handlePointerUp);
    canvasEl.addEventListener('wheel', handleWheel, { passive: false });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    const startTime = lastTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const syncDynamicEntities = (elapsed: number, dt: number) => {
      const {
        players: list,
        currentUid: selfUid,
        cakes: liveCakes,
        busyMap: liveBusy,
        selectedCakeId: activeCake,
      } = propsRef.current;

      const selfIdx = list.findIndex((p) => p.uid === selfUid);
      const ordered = selfIdx >= 0 ? [...list.slice(selfIdx), ...list.slice(0, selfIdx)] : list;
      const totalPlayers = ordered.length;

      const angleByUid = new Map<string, number>();
      const validOpponentUids = new Set<string>();

      // Consume pending reaction trigger (chef emote + cake squash-and-stretch)
      if (pendingReactionRef.current) {
        const react = pendingReactionRef.current;
        pendingReactionRef.current = null;
        if (react.cakeId) {
          const targetCake = cakeEntries.get(react.cakeId);
          if (targetCake) {
            targetCake.bounceAmount = react.kind === 'sniff' ? 0.16 : 0.28;
          }
        }
        if (react.kind === 'trade') {
          cakeEntries.forEach((b) => {
            b.bounceAmount = Math.max(b.bounceAmount, 0.22);
          });
        }
        const targetChef = chefEntries.get(react.actorUid);
        if (targetChef && react.kind !== 'trade') {
          targetChef.reactionKind = react.kind;
          targetChef.reactionTimer = react.kind === 'bomb' ? 1.1 : 0.9;
        }
      }

      ordered.forEach((player, idx) => {
        const angle = getSeatAngle(idx, totalPlayers);
        angleByUid.set(player.uid, angle);

        if (player.uid === selfUid) return;
        validOpponentUids.add(player.uid);

        const isBusy = Boolean(liveBusy[player.uid]);
        const isBot = Boolean(player.isBot);
        let entry = chefEntries.get(player.uid);
        if (
          !entry ||
          entry.color !== player.color ||
          entry.name !== player.name ||
          entry.busy !== isBusy ||
          entry.isBot !== isBot
        ) {
          if (entry) {
            chefsGroup.remove(entry.rig.group);
            disposeObjectSubtree(entry.rig.group);
          }
          const rig = buildChefCharacter(player.color);
          const sprite = makeNameplateSprite(player.name, player.color, isBusy, isBot);
          sprite.position.set(0, 1.84, 0);
          rig.group.add(sprite);
          chefsGroup.add(rig.group);
          entry = {
            rig,
            color: player.color,
            name: player.name,
            busy: isBusy,
            isBot,
            reactionKind: entry?.reactionKind ?? 'none',
            reactionTimer: entry?.reactionTimer ?? 0,
          };
          chefEntries.set(player.uid, entry);
        }

        const seatRadius = 1.66;
        entry.rig.group.position.set(
          Math.sin(angle) * seatRadius,
          0,
          Math.cos(angle) * seatRadius,
        );
        entry.rig.group.lookAt(0, 0, 0);

        // Animate breathing, idle curiosity glance, busy thinking tilt & reactions!
        const phase = elapsed * 2.1 + idx * 1.45;
        let bodyBounceY = 0;
        let bodyTiltX = 0;
        let headYaw = Math.sin(elapsed * 0.72 + idx * 2.1) * 0.16;
        let headTiltZ = isBusy ? 0.12 + Math.sin(elapsed * 3.0) * 0.04 : Math.sin(phase * 0.5) * 0.03;
        let handLY = 0.3 + Math.sin(phase) * 0.018;
        let handRY = 0.3 + Math.sin(phase + 1.0) * 0.018;
        let handLZ = 0.26;
        let handRZ = 0.26;

        if (isBusy) {
          handRY = 0.48 + Math.sin(elapsed * 4.5) * 0.03;
          handRZ = 0.2;
          bodyTiltX = 0.06;
        }

        if (entry.reactionTimer > 0) {
          entry.reactionTimer = Math.max(0, entry.reactionTimer - dt);
          const t = entry.reactionTimer;
          if (entry.reactionKind === 'clean') {
            bodyBounceY = Math.abs(Math.sin(t * 14)) * 0.075 * t;
            handLY = 0.5 + Math.sin(t * 14) * 0.08;
            handRY = 0.5 + Math.sin(t * 14) * 0.08;
            headTiltZ = Math.sin(t * 12) * 0.12;
          } else if (entry.reactionKind === 'bomb') {
            const shake = Math.sin(t * 36) * 0.14 * t;
            bodyTiltX = -0.22 * t;
            headTiltZ = shake;
            headYaw = shake * 1.4;
            bodyBounceY = Math.sin(t * Math.PI * 2) * 0.05 * t;
            handLY = 0.56;
            handRY = 0.56;
            handLZ = 0.18;
            handRZ = 0.18;
          } else if (entry.reactionKind === 'sniff') {
            bodyTiltX = 0.22 * Math.sin(t * Math.PI);
            headYaw = 0;
            handLZ = 0.32;
            handRZ = 0.32;
          }
          if (entry.reactionTimer === 0) {
            entry.reactionKind = 'none';
          }
        }

        const breath = 1 + Math.sin(phase) * 0.018;
        entry.rig.bodyGroup.scale.set(1, breath, 1);
        entry.rig.bodyGroup.position.y = 0.52 + bodyBounceY;
        entry.rig.bodyGroup.rotation.x = bodyTiltX;
        entry.rig.headGroup.rotation.set(isBusy ? 0.08 : Math.sin(phase * 0.7) * 0.03, headYaw, headTiltZ);
        entry.rig.handL.position.set(-0.2, handLY, handLZ);
        entry.rig.handR.position.set(0.2, handRY, handRZ);
      });

      chefEntries.forEach((entry, uid) => {
        if (!validOpponentUids.has(uid)) {
          chefsGroup.remove(entry.rig.group);
          disposeObjectSubtree(entry.rig.group);
          chefEntries.delete(uid);
        }
      });

      // Group cakes by owner
      const cakesByOwner = new Map<string, CakeItem[]>();
      const validCakeIds = new Set<string>();
      Object.values(liveCakes).forEach((cake) => {
        validCakeIds.add(cake.id);
        const arr = cakesByOwner.get(cake.ownerUid) ?? [];
        arr.push(cake);
        cakesByOwner.set(cake.ownerUid, arr);
      });

      cakesByOwner.forEach((ownerCakes, ownerUid) => {
        ownerCakes.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
        const seatAngle = angleByUid.get(ownerUid) ?? 0;

        ownerCakes.forEach((cake, idx) => {
          let bundle = cakeEntries.get(cake.id);
          if (!bundle) {
            bundle = buildCakeMesh(cake.id, kitchen.assets);
            cakesGroup.add(bundle.root);
            cakeEntries.set(cake.id, bundle);
          }

          const { x, z } = computeCakeWorldPos(seatAngle, idx, ownerCakes.length);
          bundle.root.position.set(x, 0.78, z);

          const isSelected = ownerUid === selfUid && cake.id === activeCake;
          bundle.updateVisualState(cake.bitesLeft, cake.exploded, isSelected);

          // Elastic squash-and-stretch cake bounce
          if (bundle.bodyGroup.visible) {
            bundle.bounceAmount = THREE.MathUtils.damp(bundle.bounceAmount, 0, 8.5, dt);
            const sq = Math.sin(elapsed * 22 + idx) * bundle.bounceAmount;
            const bs = bundle.baseScale;
            bundle.bodyGroup.scale.set(
              bs * (1 + sq * 0.45),
              (0.85 + bs * 0.15) * (1 - sq * 0.38),
              bs * (1 + sq * 0.45),
            );
          }

          if (bundle.glowRing.visible) {
            const pulse = 1 + Math.sin(elapsed * 5.2) * 0.05;
            bundle.glowRing.scale.set(pulse, pulse, 1);
          }
          if (bundle.sparkMesh.visible) {
            const sp = 0.74 + Math.sin(elapsed * 22 + idx) * 0.38;
            bundle.sparkMesh.scale.setScalar(sp);
            bundle.sparkMesh.rotation.y = elapsed * 6.2;
            bundle.fuseMesh.rotation.z = -0.22 + Math.sin(elapsed * 9 + idx) * 0.05;
          }
        });
      });

      cakeEntries.forEach((bundle, id) => {
        if (!validCakeIds.has(id)) {
          cakesGroup.remove(bundle.root);
          (bundle.hitProxy.material as THREE.Material).dispose();
          cakeEntries.delete(id);
        }
      });

      if (pendingExplosionRef.current) {
        const trigger = pendingExplosionRef.current;
        pendingExplosionRef.current = null;
        const targetBundle = cakeEntries.get(trigger.cakeId);
        if (targetBundle) {
          spawnExplosionAt(
            targetBundle.root.position.x,
            targetBundle.root.position.y,
            targetBundle.root.position.z,
          );
        } else {
          spawnExplosionAt(0, 0.86, 0.45);
        }
        shakeIntensity = trigger.ownerUid === selfUid ? 0.14 : 0.06;
      }

      // Gently float warm sunlit dust motes
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        m.mesh.position.x = m.bx + Math.sin(elapsed * m.speed + m.phase) * 0.18;
        m.mesh.position.y = m.by + Math.cos(elapsed * m.speed * 0.8 + m.phase) * 0.12;
        m.mesh.position.z = m.bz + Math.sin(elapsed * m.speed * 0.6 + m.phase * 1.3) * 0.14;
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      syncDynamicEntities(elapsed, dt);

      // Update pooled explosion particles (zero allocations!)
      for (let i = 0; i < particlePool.length; i++) {
        const p = particlePool[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          p.mesh.visible = false;
          continue;
        }
        const lr = p.life / p.maxLife;
        p.vy += (p.isSmoke ? 0.45 : -5.8) * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y += p.vy * dt;
        p.mesh.position.z += p.vz * dt;
        if (p.isSmoke) {
          p.mesh.scale.setScalar((1 - lr * 0.4) * (1 + lr * 0.85));
        } else if (p.mesh.position.y < 0.8 && p.vy < 0) {
          p.mesh.position.y = 0.8;
          p.vy *= -0.24;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
      }

      // Keyboard camera look (Arrow keys / WASD)
      const lookSpeed = 1.65 * dt;
      if (pressedKeys.has('ArrowLeft') || pressedKeys.has('KeyA')) {
        targetYaw = THREE.MathUtils.clamp(targetYaw + lookSpeed, -1.35, 1.35);
      }
      if (pressedKeys.has('ArrowRight') || pressedKeys.has('KeyD')) {
        targetYaw = THREE.MathUtils.clamp(targetYaw - lookSpeed, -1.35, 1.35);
      }
      if (pressedKeys.has('ArrowUp') || pressedKeys.has('KeyW')) {
        targetPitch = THREE.MathUtils.clamp(targetPitch + lookSpeed * 0.72, -0.58, 0.48);
      }
      if (pressedKeys.has('ArrowDown') || pressedKeys.has('KeyS')) {
        targetPitch = THREE.MathUtils.clamp(targetPitch - lookSpeed * 0.72, -0.58, 0.48);
      }

      currentYaw = THREE.MathUtils.damp(currentYaw, targetYaw, 10, dt);
      currentPitch = THREE.MathUtils.damp(currentPitch, targetPitch, 10, dt);
      currentFov = THREE.MathUtils.damp(currentFov, targetFov, 10, dt);
      if (Math.abs(camera.fov - currentFov) > 0.02) {
        camera.fov = currentFov;
        camera.updateProjectionMatrix();
      }

      _targetEuler.set(currentPitch, currentYaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_targetEuler);

      if (shakeIntensity > 0.002) {
        camera.position.set(
          BASE_CAM_X + (Math.random() - 0.5) * shakeIntensity,
          BASE_CAM_Y + (Math.random() - 0.5) * shakeIntensity,
          BASE_CAM_Z + (Math.random() - 0.5) * shakeIntensity * 0.5,
        );
        shakeIntensity = THREE.MathUtils.damp(shakeIntensity, 0, 7.5, dt);
      } else {
        camera.position.set(BASE_CAM_X, BASE_CAM_Y, BASE_CAM_Z);
        shakeIntensity = 0;
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
      canvasEl.removeEventListener('pointerdown', handlePointerDown);
      canvasEl.removeEventListener('pointermove', handlePointerMove);
      canvasEl.removeEventListener('pointerup', handlePointerUp);
      canvasEl.removeEventListener('pointercancel', handlePointerUp);
      canvasEl.removeEventListener('wheel', handleWheel);

      chefEntries.forEach((entry) => disposeObjectSubtree(entry.rig.group));
      cakeEntries.forEach((bundle) => (bundle.hitProxy.material as THREE.Material).dispose());
      kitchen.dispose();
      envTarget.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      creamGeo.dispose();
      smokeGeo.dispose();
      creamPinkMat.dispose();
      creamWhiteMat.dispose();
      sparkBurstMat.dispose();
      smokeMatBase.dispose();
      renderer.dispose();
      if (canvasEl.parentNode === container) {
        container.removeChild(canvasEl);
      }
    };
  }, []);

  return <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-grab active:cursor-grabbing" />;
};
