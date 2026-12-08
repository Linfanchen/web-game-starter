/** Generation prevents a recycled entity index from validating stale handles. */
export interface Entity {
  readonly index: number;
  readonly generation: number;
}

export function sameEntity(left: Entity, right: Entity): boolean {
  return left.index === right.index && left.generation === right.generation;
}
