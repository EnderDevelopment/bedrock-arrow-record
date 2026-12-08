import { world, system } from "@minecraft/server";

// Stores the last death location per player id: { x, y, z, dimensionId }
const deathPoints = new Map();

function dimensionName(id) {
  if (id === "minecraft:the_nether") return "Nether";
  if (id === "minecraft:the_end") return "The End";
  return "Overworld";
}

function sameDimension(a, b) {
  return a === b;
}

// Show the coordinates in chat when the player dies
world.afterEvents.entityDie.subscribe((event) => {
  const entity = event.deadEntity;
  if (!entity || entity.typeId !== "minecraft:player") return;

  const loc = entity.location;
  const dimId = entity.dimension.id;
  deathPoints.set(entity.id, { x: loc.x, y: loc.y, z: loc.z, dimensionId: dimId });

  entity.sendMessage(
    `§eYou died! §7Follow the arrow on screen to find your items.`
  );
});

// Arrow characters for the 8 compass directions
function arrowFor(dx, dz) {
  // atan2: 0 = east (+X), PI/2 = south (+Z) in Minecraft
  const angle = Math.atan2(dz, dx);
  const deg = ((angle * 180) / Math.PI + 360) % 360;
  const arrows = [
    "\u2191", // north (-Z)
    "\u2196", // north-west
    "\u2190", // west (-X)
    "\u2199", // south-west
    "\u2193", // south (+Z)
    "\u2198", // south-east
    "\u2192", // east (+X)
    "\u2197", // north-east
  ];
  // Convert to compass degrees where 0 = north
  const compass = (deg + 90 + 360) % 360;
  return arrows[Math.round(compass / 45) % 8];
}

function formatDistance(d) {
  if (d >= 1000) return `${(d / 1000).toFixed(1)}km`;
  return `${Math.round(d)}m`;
}

// Every 10 ticks show the guidance on the action bar
system.runInterval(() => {
  for (const player of world.getAllPlayers()) {
    const point = deathPoints.get(player.id);
    if (!point) continue;

    const dimId = player.dimension.id;
    if (!sameDimension(dimId, point.dimensionId)) {
      player.onScreenDisplay.setActionBar(
        `§7[Death Compass] §cYour items are in the ${dimensionName(point.dimensionId)}!`
      );
      continue;
    }

    const dx = point.x - player.location.x;
    const dy = point.y - player.location.y;
    const dz = point.z - player.location.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (dist < 3) {
      deathPoints.delete(player.id);
      player.onScreenDisplay.setActionBar(`§a[Death Compass] You have arrived at your death point!`);
      continue;
    }

    const arrow = arrowFor(dx, dz);
    player.onScreenDisplay.setActionBar(
      `§7[Death Compass] §e${arrow} §b${formatDistance(dist)}`
    );
  }
}, 10);

// Optional chat command: !deathcompass repeats the coordinates
world.beforeEvents.chatSend.subscribe((event) => {
  const message = event.message.trim().toLowerCase();
  if (message !== "!deathcompass" && message !== "!dc") return;
  event.cancel = true;
  const player = event.sender;
  const point = deathPoints.get(player.id);
  system.run(() => {
    if (!point) {
      player.sendMessage(`§7[Death Compass] §cNo death point recorded. Go get them!`);
      return;
    }
    player.sendMessage(`§7[Death Compass] §eYour items are in the ${dimensionName(point.dimensionId)}.`);
  });
});
