// Traduce los errores que ocurren ANTES de llegar al servidor (no los devuelve la acción, se lanzan en el navegador).
// El más habitual: se ha publicado una versión nueva mientras el panel seguía abierto (Next.js cambia los
// identificadores de las acciones en cada despliegue) → hay que recargar la página.
export function describeClientError(e: unknown): { stale: boolean; message: string } {
  const msg = e instanceof Error ? e.message : String(e ?? "");
  if (/server action|failed-to-find|not found on the server|unexpected response|deployment/i.test(msg)) {
    return { stale: true, message: "El panel se ha actualizado a una versión nueva mientras lo tenías abierto. Recarga la página y vuelve a intentarlo: no se ha guardado ni borrado nada." };
  }
  if (/fetch|network|load failed|timeout|aborted/i.test(msg)) {
    return { stale: false, message: "No hay conexión con el servidor o ha tardado demasiado. Comprueba la conexión y vuelve a intentarlo." };
  }
  return { stale: true, message: "Ha ocurrido un error inesperado. Recarga la página y vuelve a intentarlo; si se repite, el archivo o la base de datos tienen algo raro." };
}
