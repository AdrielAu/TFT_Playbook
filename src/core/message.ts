/** The text of anything thrown, for showing to the maintainer. */
export const errorMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));
