/**
 * All copy of the pharma explorer (single source of truth). Placeholders are marked TODO(client).
 * Figures are never typed here: they are counted from the model (lib/pharmaModel.ts, lib/program.ts,
 * lib/derived.ts) and put into the text where it is shown.
 */
import type { Mode, RouteId, ToolId, UtilityId } from "./store";

export const site = {
  name: "morph",
  title: "morph | Pharma plant in BIM, interactive",
  description:
    "Open a pharmaceutical plant modelled in Revit: cleanroom grades, pressure cascade, people and material flows, HVAC and the utility yard, straight from the project's IFC.",
  logo: { src: "/brand/morph-logo.png", alt: "morph", width: 600, height: 187 },
};

/** Renders of the campus, shown when the device has no WebGL. */
export const stills = { landscape: "/stills/campus-landscape.jpg", portrait: "/stills/campus-portrait.jpg" };

export const header = {
  eyebrow: "Pharma BIM",
  // TODO(client): confirm the project may be named publicly; until then it stays generic.
  project: "Pharmaceutical plant",
  meta: "Production block · service mezzanine · warehouse · utility yard",
  source: {
    label: "From the project's Revit IFC",
    detail:
      "Site, buildings, walls, doors, racking and utility plant come from the project's architectural IFC. Rooms are rebuilt from its walls. Grades, pressures, HVAC and process equipment are added for this demo.",
  },
  day: "Day",
  night: "Night",
  timeLabel: "Lighting",
  tour: "Guided tour",
  stopTour: "Stop tour",
};

export const controls = { reset: "Reset the view", full: "Full screen", exitFull: "Leave full screen" };

export const loading = "Opening the plant";

export const unsupported = {
  title: "This device cannot show the 3D model",
  body: "WebGL is turned off or not available. Open this page on a recent phone, tablet or computer.",
};

export const hint = { mouse: "Drag to orbit · Scroll to zoom · Right-drag to pan", touch: "Drag to orbit · Pinch to zoom", inside: "Drag to look around" };

export const intro = {
  line: "A pharma plant, opened from its Revit model",
  sub: "Every wall, door and machine below comes from the project IFC",
};

export const nav: { label: string; tabs: Record<Mode, { name: string; short: string }> } = {
  label: "Plant explorer",
  tabs: {
    overview: { name: "Campus", short: "Campus" },
    cleanrooms: { name: "Cleanrooms", short: "Rooms" },
    pressure: { name: "Pressure", short: "Pressure" },
    flows: { name: "Flows", short: "Flows" },
    hvac: { name: "HVAC", short: "HVAC" },
    tools: { name: "Morph tools", short: "Tools" },
    utilities: { name: "Utilities", short: "Utilities" },
  },
};

export const labels = {
  pins: {
    plant: "Production block",
    plantSub: "Open the cleanrooms",
    yard: "Utility yard",
    yardSub: "Chillers, towers, power",
  },
};

export const overview = {
  title: "Inside a pharmaceutical plant",
  body: "A whole campus from one Revit export. Lift the roof off the production block to see its cleanrooms, follow people and product through the real doors, lay the air side over the rooms, or walk the utility yard.",
  stats: { rooms: "rooms rebuilt", area: "m² of floor", doors: "doors", racks: "rack bays" },
  cta: "Open the production block",
  about: {
    title: "What is real, what is added",
    groups: [
      {
        tag: "From the IFC",
        tone: "#5FE3B0",
        text: "Campus, buildings, walls, cleanroom doors, view panels, racking, chillers, cooling towers, generators, transformers, the pipe rack.",
      },
      {
        tag: "Rebuilt from it",
        tone: "#6FE3FF",
        text: "Rooms and their areas, clear heights, which door joins which rooms, and walkable paths between doors. The model has no room objects.",
      },
      {
        tag: "Added for this demo",
        tone: "#FFB547",
        text: "Room names and grades, pressures and air changes, doors where a room had none, ceilings where a cleanroom had none, air handling units, ducts, chilled water and terminal filters, process equipment. Illustrative until the project's room schedule is loaded.",
      },
    ],
  },
};

export const cleanrooms = {
  title: "Cleanroom zoning",
  body: "Every room between the model's walls, coloured by cleanroom grade. Pick a grade to isolate it, or a room for its data sheet.",
  legend: "Grades",
  search: { label: "Find a room", placeholder: "Name or number, e.g. coating or R118", none: "No room matches" },
  all: "All grades",
  rooms: "rooms",
  checks: {
    title: "Model check",
    body: "Found while rebuilding the rooms. Pick one to see where.",
    none: "None found",
  },
  note: "Names and grades are an illustrative zoning over the real plan.",
  proposed: { title: "Proposed doors", body: "doors proposed where the model has none, drawn in amber" },
};

export const pressure = {
  title: "Pressure cascade",
  body: "Each room is held above the one it opens into, so air always leaks from clean to less clean. Blocks rise with design pressure, and an arrow crosses every real door, downhill.",
  scale: "Design pressure against outdoors",
  stats: { doors: "doors with a step", largest: "largest step", steep: "steps above 20 Pa" },
  note: "Pressures follow the illustrative grades. Airlocks sit halfway between the rooms they join.",
};

export const flows: {
  title: string;
  body: string;
  routes: Record<RouteId, string>;
  stats: { length: string; rooms: string; doors: string };
  journey: { start: string; exit: string; next: string; prev: string; title: string };
  gap: string;
  proposed: string;
  note: string;
} = {
  title: "People, material, product",
  body: "Routes run through the model's real doors, along paths that keep clear of its walls. Pick a route.",
  routes: { people: "People", material: "Material", product: "Product", waste: "Waste" },
  stats: { length: "m walked", rooms: "rooms", doors: "doors" },
  journey: { start: "Follow a batch", exit: "Whole route", next: "Next", prev: "Back", title: "A batch, room by room" },
  gap: "Some stops are not joined by any door.",
  proposed: "of them proposed, not in the model",
  note: "Which rooms a route visits follows the illustrative zoning. The path itself is measured in the model.",
};

export const hvac = {
  title: "Cleanroom HVAC",
  body: "The model is architecture only. From each room's volume and grade, the air side is laid over it: units on the service floor, supply and return ducts, a terminal filter in every ceiling.",
  run: "Lay out the air side",
  rerun: "Run again",
  running: "Laying out",
  views: { zones: "Zones", supply: "Supply", return: "Return", water: "Water" },
  stats: {
    ahus: "air handling units",
    hepa: "terminal filters",
    diffusers: "diffusers",
    risers: "return risers",
    supply: "m supply duct",
    ret: "m return duct",
    flow: "m³/h supply air",
    cfm: "cfm",
    water: "m chilled water pipe",
    tons: "tons of cooling",
  },
  zones: "Air by zone",
  note: "Sizing rules are sample values: 1,000 m³/h per terminal filter, 60,000 m³/h per unit, one ton of cooling per 400 cfm.",
};

export interface ToolCopy {
  name: string;
  /** What the tool does, from the MorphLab tool guide. */
  does: string;
  /** What it leaves on this plan (the figure is put in front). */
  result: string;
  run: string;
}

export const tools: {
  title: string;
  packageName: string;
  body: string;
  rerun: string;
  items: Record<ToolId, ToolCopy>;
  note: string;
} = {
  title: "Morph tools on this plan",
  packageName: "MorphLab-SmartDesign",
  body: "The same tools that run in Revit, shown on this plant. Pick one and run it.",
  rerun: "Run again",
  items: {
    spaces: {
      name: "Space Creation",
      does: "Creates MEP spaces from the rooms of the architectural model and copies their data across.",
      result: "spaces created from the model's walls",
      run: "Create spaces",
    },
    zoning: {
      name: "AHU Zoning",
      does: "Groups spaces into HVAC zones by their air handling unit, with consistent names.",
      result: "zones on {ahus} air handling units",
      run: "Create zones",
    },
    airflow: {
      name: "Airflow Validation",
      does: "Checks capacity, airflow balance and air changes per hour for every space, and writes a summary.",
      result: "rooms pass, {review} to review",
      run: "Run checks",
    },
    diagram: {
      name: "Airflow Diagram",
      does: "Draws the supply and return diagram with its terminals and connecting lines from the airflow data.",
      result: "terminals on {length} m of duct",
      run: "Generate diagram",
    },
    panels: {
      name: "Element No Assigner",
      does: "Gives every wall panel, door and view panel a structured number, with schedules to match.",
      result: "wall panel faces numbered at a 1.2 m module",
      run: "Assign numbers",
    },
    coving: {
      name: "Room Profile Placement",
      does: "Places 3D coving, suspension joints and L-angles along every room edge, continuous around corners.",
      result: "m of coving placed along room edges",
      run: "Place coving",
    },
    doors: {
      name: "Door tools",
      does: "Reads each door's orientation and shutter type, single or double, and writes them to its parameters.",
      result: "single and {double} double doors classified",
      run: "Classify doors",
    },
  },
  // TODO(client): confirm the panel module and the terminal ratings used in the demo.
  note: "Each figure is counted from this model.",
};

export const utilities: {
  title: string;
  body: string;
  items: Record<UtilityId, { name: string; short: string; body: string }>;
  count: string;
  note: string;
} = {
  title: "Utility yard",
  body: "What keeps the cleanrooms cold, dry and powered stands outside, east of the block. Everything here is modelled in the IFC. Pick one.",
  items: {
    chillers: {
      name: "Water-cooled chillers",
      short: "Chilled water for the air handling units",
      body: "Make the chilled water that the air handling units use to cool and dry the cleanroom air.",
    },
    towers: {
      name: "Cooling towers",
      short: "Reject the chillers' heat",
      body: "Carry the heat the chillers take out of the building away to the outside air.",
    },
    generators: {
      name: "Diesel generators",
      short: "Standby power",
      body: "Keep the plant, and above all its air handling, running through a power cut.",
    },
    transformers: {
      name: "Power transformers",
      short: "Incoming supply",
      body: "Step the incoming supply down for the plant's distribution boards.",
    },
    pumps: {
      name: "Pump sets",
      short: "Water circulation",
      body: "Circulate water around the site.",
    },
    piperack: {
      name: "Pipe rack",
      short: "Pipes from yard to block",
      body: "A steel bridge of columns and beams that carries pipes from the yard to the production block. Its pipes are in the model.",
    },
  },
  count: "in the model",
  note: "Capacities are not in the IFC export, so none are quoted.",
};

export const sheet = {
  close: "Close",
  enter: "Step inside",
  leave: "Back to the plan",
  proposedDoors: "proposed",
  modelled: "modelled",
  real: "Measured in the model",
  basis: "Design basis · illustrative",
  rows: {
    area: "Floor area",
    height: "Clear height",
    volume: "Volume",
    doors: "Doors",
    opens: "Opens to",
    grade: "Grade",
    pressure: "Room pressure",
    acph: "Air changes",
    supply: "Supply air",
    terminals: "Terminals",
    temp: "Temperature",
    rh: "Humidity",
    zone: "Air zone",
  },
  outdoors: "Outdoors",
  noDoor: "No door modelled",
  ceiling: { yes: "to the modelled ceiling", no: "to the mezzanine soffit", eaves: "to the eaves", proposed: "ceiling assumed, none modelled" },
  unnamed: "Named from its position: not in the illustrative schedule.",
};

export interface TourStep {
  caption: string;
  /** Seconds on screen. */
  hold: number;
}

/** The guided tour's captions; what each step sets up lives in components/ui/Tour.tsx. */
export const tour: TourStep[] = [
  { caption: "A pharma campus, straight from the project's Revit IFC.", hold: 7 },
  { caption: "Roof off. Every room between the walls, coloured by cleanroom grade.", hold: 8 },
  { caption: "The pressure cascade: air always moves from clean to less clean.", hold: 8 },
  { caption: "People come in through change rooms and an airlock.", hold: 8 },
  { caption: "A batch travels from dispensing to dispatch, through the real doors.", hold: 9 },
  { caption: "The air side, laid over the rooms: units, ducts and a filter in every ceiling.", hold: 11 },
  { caption: "The Morph tools run on the same rooms: here, AHU Zoning.", hold: 8 },
  { caption: "And the yard that keeps it cold, dry and powered.", hold: 8 },
];

export const kiosk = {
  attract: "Touch to explore",
  sub: "A pharma plant, opened from its Revit model",
};
