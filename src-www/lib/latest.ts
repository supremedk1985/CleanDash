/**
 * Only the answer to the latest question counts.
 *
 * A window loads a history, someone taps "7 days" and a moment later "24 hours": both answers are on their way, and the
 * long one may well arrive last. Every load takes a ticket; a ticket is void as soon as a newer one was drawn.
 *
 *   const ticket = latest();
 *   async function load() {
 *     const valid = ticket();
 *     const answer = await …;
 *     if (!valid()) return;      // chosen something else meanwhile
 */
export function latest(): () => () => boolean {
  let newest = 0;
  return () => {
    const mine = ++newest;
    return () => mine === newest;
  };
}
