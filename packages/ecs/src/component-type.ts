/** A typed, runtime-stable identity for a component kind. */
export interface ComponentType<TComponent> {
  readonly key: symbol;
  readonly name: string;
  /** Phantom member keeps component types invariant at the API boundary. */
  readonly __component?: TComponent;
}

export function defineComponent<TComponent extends object>(
  name: string,
): ComponentType<TComponent> {
  const normalizedName = name.trim();
  if (!normalizedName) throw new Error('Component name cannot be empty.');
  return Object.freeze({ key: Symbol(normalizedName), name: normalizedName });
}
