/** Runtime handle. The world and generation identify the lifetime of an index. */
export interface Entity {
  readonly worldId: symbol;
  readonly index: number;
  readonly generation: number;
}

export function sameEntity(left: Entity, right: Entity): boolean {
  return (
    left.worldId === right.worldId &&
    left.index === right.index &&
    left.generation === right.generation
  );
}
