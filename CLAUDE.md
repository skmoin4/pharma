# CLAUDE.md: morph pharma explorer

Read `README.md` first: it has the run commands, the data sources and the code map.

## Rules

- Three kinds of data, never mixed: from the IFC, rebuilt from the IFC, added for the demo.
  Anything added must be labelled illustrative on the page.
- Every figure on the page is counted from the model or computed from it. Never type a number
  into `lib/content.ts`.
- No maker or family names from the IFC on the page. Labels are generic ("Cooling tower").
- All copy lives in `lib/content.ts`. Mark placeholders `// TODO(client):` and list them in
  `CLIENT-TODO.md`.
- Never invent testimonials, clients, awards or performance claims.
- The IFC is client data: it stays outside this folder and is never committed.
- Next.js 16 differs from older versions. Read `node_modules/next/dist/docs/` before using an
  API you are unsure of (see `AGENTS.md`).

## 3D

- One `<Canvas>` (`components/three/Stage.tsx`). Per-frame values live in `lib/sceneState.ts`
  and are eased inside `useFrame`, never through React state.
- HTML labels are rendered in the page, not in the canvas tree: react-three-fiber rejects DOM
  elements. `Labels.tsx` shares its items with a projector component inside the canvas.
- The model files are quantised. Keep each mesh's own transform: lift a part by adding to its
  stored `baseY`, and multiply instance matrices by the mesh's local matrix.
- Normals of length zero become NaN in the shader and turn the whole frame black once bloom
  spreads them. The converter replaces them.
- `react-hooks/immutability` is off for `components/three/**` only, because mutating three.js
  objects each frame is the point.

## Before calling work done

`npm run lint` and `npm run build` both pass. Check 1600 x 900 and 390 x 844, day and night.
