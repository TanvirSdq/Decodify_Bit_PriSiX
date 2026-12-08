import { registerEntity } from '@/core/Registry';
import { ArchiveGuide } from '@/entities/ArchiveGuide';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { DataShard } from '@/entities/DataShard';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { PhaseBlock } from '@/entities/PhaseBlock';
import { PhaseHazard } from '@/entities/PhaseHazard';
import { ResonanceShard } from '@/entities/ResonanceShard';
import { SignalDrone } from '@/entities/enemies/SignalDrone';
import { Walker } from '@/entities/enemies/Walker';
import type { Phase } from '@/types';

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => {
  const id = typeof spec.id === 'string' ? spec.id : undefined;
  return new Coin(scene, spec.x, spec.y, undefined, id);
});

registerEntity('pickup.echo-shard', (scene, spec) => new ResonanceShard(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => {
  const id = typeof spec.id === 'string' ? spec.id : '';
  return new Walker(scene, spec.x, spec.y, id);
});

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

registerEntity('npc.archive-guide', (scene, spec) => {
  return new ArchiveGuide(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Aster'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
  });
});

/* ------------------------------------------------- DECODIFY CUSTOM ENTITIES */

registerEntity('phase.block', (scene, spec) => {
  const phase: Phase = spec.phase === 'beta' ? 'beta' : 'alpha';
  return new PhaseBlock(scene, spec.x, spec.y, phase);
});

registerEntity('phase.hazard', (scene, spec) => {
  const phase: Phase = spec.phase === 'beta' ? 'beta' : 'alpha';
  return new PhaseHazard(scene, spec.x, spec.y, phase);
});

registerEntity('checkpoint', (scene, spec) => {
  const cp = new Checkpoint(scene, spec.x, spec.y);
  if (scene.isCheckpointActive(cp.respawnX, cp.respawnY)) {
    cp.activate(true);
  }
  return cp;
});

registerEntity('collectible.datashard', (scene, spec) => {
  const shardId = `${Math.round(spec.x)}:${Math.round(spec.y)}`;
  const shard = new DataShard(scene, spec.x, spec.y, shardId);
  if (scene.isShardCollected(shardId)) {
    shard.markAlreadyCollected();
  }
  return shard;
});

registerEntity('enemy.drone', (scene, spec) => {
  const id = typeof spec.id === 'string' ? spec.id : '';
  return new SignalDrone(
    scene,
    spec.x,
    spec.y,
    {
      rangePx: typeof spec.range === 'number' ? spec.range * 32 : undefined,
      speed: typeof spec.speed === 'number' ? spec.speed : undefined,
    },
    id,
  );
});
