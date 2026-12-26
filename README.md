# morph: pharma plant explorer

An interactive 3D walkthrough of a pharmaceutical plant, built from the project's Revit IFC
export. It is the pharma counterpart of the hospital explorer in `../morphweb`, and lives in its
own folder with its own dependencies.

- `/` the explorer
- `/kiosk` the same, for the exhibition stand: touch only, attract loop, idle reset

## Run

```
npm install
npm run dev          # http://localhost:3100
npm run build        # production build
npm run lint
```

## What is on screen

| Tab | What it shows |
|---|---|
| Campus | The whole site from the IFC: buildings, roads, parking, pipe rack, utility yard |
| Cleanrooms | Roof off, walls cut at 1.2 m. Rooms coloured by grade, room search, a data sheet per room, model checks. "Step inside" stands you in the room at eye height |
| Pressure | Each room raised to its design pressure, an arrow through every real door |
| Flows | People, material, product and waste routes along walkable paths through the real doors |
| HVAC | Air handling units, supply and return ducts, terminal filters and chilled water, laid out over the rooms |
| Morph tools | Seven MorphLab-SmartDesign tools run on the plan, each with a counted result |
| Utilities | Chillers, cooling towers, generators, transformers, pumps, as modelled |

## Where the data comes from

Three kinds of data, kept apart in the code and labelled on the page:

1. **From the IFC**: geometry of the site and buildings, walls, doors, windows, racking, utility
   plant. Converted by `tools/ifc/pharma.mjs`.
2. **Rebuilt from the IFC**: the model has no room objects. The converter flood-fills between the
   walls of the production block to find its rooms, measures them, finds which door joins which
   rooms, and traces walkable paths between doors.
3. **Added for the demo**: room names and grades (`lib/program.ts`), pressures and air changes,
   the HVAC layout and chilled water (`lib/hvac.ts`), process equipment
   (`components/three/Equipment.tsx`). These are illustrative until the project's room schedule
   replaces them. See `CLIENT-TODO.md`.
4. **Proposed where the model has a gap**: a door for every room the model leaves closed on all
   sides (the converter picks a wall shared with a room that is already reachable, a corridor
   for preference), and a ceiling for every cleanroom without one. Both are drawn or labelled
   as proposed (amber), never as part of the model.

Every figure on the page is counted from this data. None is typed into the copy.

## Converting the model

The IFC is client data. It stays outside this folder and is never committed (`*.ifc` is in
`.gitignore`).

```
npm run model                       # reads ../HVAX_ARC_R0.ifc
npm run model -- path/to/file.ifc   # or another file
npm run model -- --fresh            # ignore the parse cache
```

The first run reads the 513 MB file (about two minutes) and caches the parse in
`tools/ifc/out/parse.v8`. Later runs take under a minute. It writes:

- `public/models/pharma/site.glb`, `plant.glb`, `props.glb`: about 1.3 MB together
- `public/models/pharma/props.json`: where each repeated family stands
- `public/models/pharma/rooms.json`: rooms, doors and walkable paths
- `lib/pharmaModel.ts`: frame, sizes and counts (generated, do not edit)

`python tools/ifc/rooms.py out.png` draws the rebuilt rooms with their numbers. Use it when
editing the room schedule in `lib/program.ts`.

Room numbers (`R001` ...) are assigned front to back, left to right. They stay the same for the
same IFC. After a new export, check the schedule in `lib/program.ts` against a fresh picture.

## Exhibition kiosk

```
npm run build:kiosk    # static export in out/
npm run kiosk:serve    # http://127.0.0.1:4174/kiosk/, works offline
```

On the stand PC, double-click `scripts/start-kiosk.bat`. Left alone for 70 seconds, the kiosk
returns to the campus view and plays the guided tour until someone touches the screen.

## Code map

```
app/                    layout, the two routes
components/PharmaApp    the page: stage, panels, tour, loader
components/three/       the 3D scene
  Stage, World          canvas, postprocessing
  Atmosphere            sky, sun or moon, fog, ground grid
  Model                 site.glb and plant.glb (roof lift, wall cut)
  ProposedDoors         doors proposed where the model has none (amber)
  Interior              ceiling, filters and light when standing in a room
  Props                 instanced families, racking, trees
  RoomsLayer            room floors, hover and click
  PressureLayer, FlowLayer, HvacLayer, ToolsLayer, Equipment
  Labels                HTML labels placed over the scene
  Rig                   camera
components/ui/          top bar, tabs, panels, room sheet, tour, kiosk
lib/content.ts          all copy
lib/program.ts          room schedule and design basis (illustrative)
lib/hvac.ts             HVAC layout generator
lib/routes.ts           routes and the product journey
lib/derived.ts          everything computed once from the rooms
tools/ifc/              the converter
```
