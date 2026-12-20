// Bat themes for the Home Run Derby: the normal wooden bat, a Mars bat (rusty red, dark craters, a little
// glow) and a Saturn bat (pale gold bands like the planet, with a ring round the barrel). Looks only: every
// bat hits the same. The home run trail takes the bat's colour.
import * as THREE from 'three';
import type { BatTheme } from '../sim/derby';

/** The colour of a hit ball's trail for each bat. */
export const TRAIL_COLOR: Record<BatTheme, string> = { wood: '#fff7d6', mars: '#ff3d12', saturn: '#ffb81f' };

function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A lathe's UVs: u goes round the bat, v along it (0 = knob end, 1 = barrel end).
const marsTex = () =>
  canvas(128, 256, (g) => {
    g.fillStyle = '#b5482a';
    g.fillRect(0, 0, 128, 256);
    let seed = 7;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      g.fillStyle = ['#8e2f1a', '#d0653a', '#7a2614', '#e07a48'][i % 4];
      g.globalAlpha = 0.35 + r() * 0.4;
      g.beginPath();
      g.ellipse(r() * 128, r() * 256, 3 + r() * 12, 2 + r() * 8, r() * 3, 0, Math.PI * 2);
      g.fill();
    }
    // Craters: a dark bowl with a light rim.
    g.globalAlpha = 1;
    for (let i = 0; i < 14; i++) {
      const x = r() * 128, y = 120 + r() * 136, s = 3 + r() * 6;
      g.fillStyle = '#5e1d0e';
      g.beginPath();
      g.arc(x, y, s, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = '#f09060';
      g.lineWidth = 1.5;
      g.beginPath();
      g.arc(x - 0.5, y - 0.5, s, Math.PI * 0.9, Math.PI * 1.9);
      g.stroke();
    }
  });

const saturnTex = () =>
  canvas(16, 256, (g) => {
    const bands = ['#e8d3a0', '#d9b878', '#f1e2b8', '#c99a5a', '#e3c98e', '#b8864a', '#efdcae', '#d4ad6c'];
    let y = 0, i = 0;
    while (y < 256) {
      const h = 8 + ((i * 37) % 22);
      g.fillStyle = bands[i % bands.length];
      g.fillRect(0, y, 16, h);
      y += h;
      i++;
    }
  });

/** Dress a Person's bat (its group from person.ts) in a theme. */
export function themeBat(bat: THREE.Group, theme: BatTheme) {
  const mesh = bat.children.find((c) => c instanceof THREE.Mesh && c.name !== 'rings') as THREE.Mesh;
  bat.getObjectByName('rings')?.removeFromParent();
  const old = mesh.material as THREE.MeshPhysicalMaterial;
  if (!mesh.userData.wood) mesh.userData.wood = old;
  if (old !== mesh.userData.wood) {
    old.map?.dispose();
    old.dispose();
  }
  if (theme === 'wood') {
    mesh.material = mesh.userData.wood;
    return;
  }
  if (theme === 'mars') {
    mesh.material = new THREE.MeshPhysicalMaterial({ map: marsTex(), roughness: 0.75, emissive: '#5a1606', emissiveIntensity: 0.6 });
    return;
  }
  mesh.material = new THREE.MeshPhysicalMaterial({ map: saturnTex(), roughness: 0.4, clearcoat: 0.5, emissive: '#3a2a0a', emissiveIntensity: 0.4 });
  // The rings: a flat disc with a hole, tipped over, round the barrel.
  const rings = new THREE.Group();
  rings.name = 'rings';
  const ringMat = new THREE.MeshBasicMaterial({ color: '#f3dca0', transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const inner = new THREE.MeshBasicMaterial({ color: '#c9a060', transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
  const a = new THREE.Mesh(new THREE.RingGeometry(0.06, 0.09, 40), ringMat);
  const b = new THREE.Mesh(new THREE.RingGeometry(0.095, 0.115, 40), inner);
  rings.add(a, b);
  rings.rotation.x = Math.PI / 2 - 0.45;
  rings.position.y = mesh.position.y + 0.66;
  bat.add(rings);
}
